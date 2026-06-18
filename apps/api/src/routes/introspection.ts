import { Router } from 'express';
import { connectionManager } from '../services/postgres/connection-manager.js';
import { getSchemas, getTables, getColumns, getSchemaContext } from '../services/postgres/introspection.js';

const router = Router();

// 1. GET /api/connections/:id/schemas
router.get('/connections/:id/schemas', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await connectionManager.getPoolById(id);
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
  try {
    const pool = await connectionManager.getPoolById(id);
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
  try {
    const pool = await connectionManager.getPoolById(id);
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
  try {
    const pool = await connectionManager.getPoolById(id);
    const context = await getSchemaContext(pool);
    res.json(context);
  } catch (err: any) {
    console.error(`Failed to get schema context for connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve schema context' });
  }
});

export default router;
