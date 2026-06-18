import { Router } from 'express';
import { connectionManager } from '../services/postgres/connection-manager.js';
import { getDatabases, getSchemas, getTables, getColumns, getSchemaContext, getTableRows } from '../services/postgres/introspection.js';

const router = Router();

// 0. GET /api/connections/:id/databases
router.get('/connections/:id/databases', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await connectionManager.getPoolById(id);
    const databases = await getDatabases(pool);
    res.json(databases);
  } catch (err: any) {
    console.error(`Failed to get databases for connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve databases' });
  }
});

// 1. GET /api/connections/:id/schemas
router.get('/connections/:id/schemas', async (req, res) => {
  const { id } = req.params;
  const { database } = req.query;
  try {
    const pool = await connectionManager.getPoolById(id, database as string);
    const schemas = await getSchemas(pool);
    res.json(schemas);
  } catch (err: any) {
    console.error(`Failed to get schemas for connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve schemas' });
  }
});

// 2. GET /api/connections/:id/schemas/:schema/tables
router.get('/connections/:id/schemas/:schema/tables', async (req, res) => {
  const { id, schema } = req.params;
  const { database } = req.query;
  try {
    const pool = await connectionManager.getPoolById(id, database as string);
    const tables = await getTables(pool, schema);
    res.json(tables);
  } catch (err: any) {
    console.error(`Failed to get tables for schema ${schema} in connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve tables' });
  }
});

// 3. GET /api/connections/:id/schemas/:schema/tables/:table/columns
router.get('/connections/:id/schemas/:schema/tables/:table/columns', async (req, res) => {
  const { id, schema, table } = req.params;
  const { database } = req.query;
  try {
    const pool = await connectionManager.getPoolById(id, database as string);
    const columns = await getColumns(pool, schema, table);
    res.json(columns);
  } catch (err: any) {
    console.error(`Failed to get columns for table ${schema}.${table} in connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve columns' });
  }
});

// 4. GET /api/connections/:id/schema-context
router.get('/connections/:id/schema-context', async (req, res) => {
  const { id } = req.params;
  const { database } = req.query;
  try {
    const pool = await connectionManager.getPoolById(id, database as string);
    const context = await getSchemaContext(pool);
    res.json(context);
  } catch (err: any) {
    console.error(`Failed to get schema context for connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve schema context' });
  }
});

// 5. GET /api/connections/:id/table-rows
router.get('/connections/:id/table-rows', async (req, res) => {
  const { id } = req.params;
  const { schema, table, limit, offset, sortBy, sortDir, filters, database } = req.query;

  if (!table) {
    return res.status(400).json({ error: 'Table name is required' });
  }

  try {
    const pool = await connectionManager.getPoolById(id, database as string);
    const parsedLimit = parseInt(limit as string, 10) || 100;
    const parsedOffset = parseInt(offset as string, 10) || 0;
    const cleanSchema = (schema as string) || 'public';

    let parsedFilters = [];
    if (filters) {
      try {
        parsedFilters = JSON.parse(filters as string);
      } catch (err) {
        return res.status(400).json({ error: 'Invalid filters format. Must be a JSON array string.' });
      }
    }

    const result = await getTableRows(pool, {
      schema: cleanSchema,
      table: table as string,
      limit: parsedLimit,
      offset: parsedOffset,
      sortBy: sortBy as string,
      sortDir: (sortDir as string)?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC',
      filters: parsedFilters,
    });

    res.json(result);
  } catch (err: any) {
    console.error(`Failed to get table rows for table ${schema}.${table} in connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve table rows' });
  }
});

export default router;

