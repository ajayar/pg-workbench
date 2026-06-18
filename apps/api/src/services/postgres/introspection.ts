import pg from 'pg';
import { TableMetadata, ColumnMetadata } from '@pg-workbench/shared';

export async function getDatabases(pool: pg.Pool): Promise<string[]> {
  const query = `
    SELECT datname
    FROM pg_database
    WHERE datistemplate = false
      AND datallowconn = true
    ORDER BY datname;
  `;
  const res = await pool.query(query);
  return res.rows.map(r => r.datname);
}

export async function getSchemas(pool: pg.Pool): Promise<string[]> {
  const query = `
    SELECT schema_name
    FROM information_schema.schemata
    WHERE schema_name NOT IN ('pg_catalog', 'information_schema')
      AND schema_name NOT LIKE 'pg_toast%'
      AND schema_name NOT LIKE 'pg_temp%'
    ORDER BY schema_name;
  `;
  const res = await pool.query(query);
  return res.rows.map(r => r.schema_name);
}

export async function getTables(pool: pg.Pool, schema: string): Promise<TableMetadata[]> {
  const query = `
    SELECT table_schema as schema, table_name as name, table_type as type
    FROM information_schema.tables
    WHERE table_schema = $1
    ORDER BY table_name;
  `;
  const res = await pool.query(query, [schema]);
  return res.rows;
}

export async function getColumns(pool: pg.Pool, schema: string, table: string): Promise<ColumnMetadata[]> {
  // 1. Get raw column information
  const colsQuery = `
    SELECT
      column_name,
      data_type,
      udt_name,
      is_nullable,
      column_default
    FROM information_schema.columns
    WHERE table_schema = $1
      AND table_name = $2
    ORDER BY ordinal_position;
  `;
  
  // 2. Get Primary Keys
  const pkQuery = `
    SELECT
      kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND kcu.table_schema = $1
      AND kcu.table_name = $2;
  `;

  // 3. Get Foreign Keys
  const fkQuery = `
    SELECT
      kcu.column_name,
      ccu.table_schema AS foreign_table_schema,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name
     AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND kcu.table_schema = $1
      AND kcu.table_name = $2;
  `;

  const [colsRes, pksRes, fksRes] = await Promise.all([
    pool.query(colsQuery, [schema, table]),
    pool.query(pkQuery, [schema, table]),
    pool.query(fkQuery, [schema, table]),
  ]);

  const pks = new Set(pksRes.rows.map(r => r.column_name));
  const fksMap = new Map<string, { schema: string; table: string; column: string }>();
  
  fksRes.rows.forEach(r => {
    fksMap.set(r.column_name, {
      schema: r.foreign_table_schema,
      table: r.foreign_table_name,
      column: r.foreign_column_name,
    });
  });

  return colsRes.rows.map(col => {
    const isPk = pks.has(col.column_name);
    const fkTarget = fksMap.get(col.column_name);
    return {
      name: col.column_name,
      dataType: col.data_type,
      udtName: col.udt_name,
      isNullable: col.is_nullable === 'YES',
      defaultValue: col.column_default,
      isPrimaryKey: isPk,
      isForeignKey: !!fkTarget,
      foreignKeyTarget: fkTarget || null,
    };
  });
}

export async function getSchemaContext(pool: pg.Pool): Promise<Record<string, { tables: Record<string, { columns: ColumnMetadata[] }> }>> {
  const schemas = await getSchemas(pool);
  const context: any = {};

  for (const schema of schemas) {
    context[schema] = { tables: {} };
    const tables = await getTables(pool, schema);
    
    // We can fetch columns in parallel to speed it up
    await Promise.all(
      tables.map(async (table) => {
        const columns = await getColumns(pool, schema, table.name);
        context[schema].tables[table.name] = { columns };
      })
    );
  }

  return context;
}

export interface TableRowsRequest {
  schema: string;
  table: string;
  limit: number;
  offset: number;
  sortBy?: string;
  sortDir?: 'ASC' | 'DESC';
  filters?: {
    column: string;
    operator: string;
    value: any;
  }[];
}

export interface TableRowsResponse {
  rows: any[];
  fields: { name: string; dataTypeId: number }[];
  total: number;
  limit: number;
  offset: number;
}

const escapeIdentifier = (id: string) => `"${id.replace(/"/g, '""')}"`;

export async function getTableRows(
  pool: pg.Pool,
  params: TableRowsRequest
): Promise<TableRowsResponse> {
  const { schema, table, limit, offset, sortBy, sortDir, filters } = params;

  const escapedSchema = escapeIdentifier(schema);
  const escapedTable = escapeIdentifier(table);

  let whereClauses: string[] = [];
  let queryValues: any[] = [];
  let valIdx = 1;

  if (filters && filters.length > 0) {
    for (const filter of filters) {
      const col = escapeIdentifier(filter.column);
      const op = filter.operator.toUpperCase();
      const val = filter.value;

      if (op === 'IS NULL') {
        whereClauses.push(`${col} IS NULL`);
      } else if (op === 'IS NOT NULL') {
        whereClauses.push(`${col} IS NOT NULL`);
      } else if (op === 'IN') {
        const parts = String(val)
          .split(',')
          .map(s => s.trim())
          .filter(s => s !== '');
        if (parts.length > 0) {
          const placeholders = parts.map(() => `$${valIdx++}`);
          whereClauses.push(`${col} IN (${placeholders.join(', ')})`);
          queryValues.push(...parts);
        } else {
          whereClauses.push('FALSE');
        }
      } else if (['=', '!=', '>', '<', '>=', '<=', 'LIKE', 'ILIKE'].includes(op)) {
        whereClauses.push(`${col} ${op} $${valIdx++}`);
        queryValues.push(val);
      }
    }
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  // 1. Get total count
  const countQuery = `SELECT COUNT(*) AS total FROM ${escapedSchema}.${escapedTable} ${whereSql}`;
  const countRes = await pool.query(countQuery, queryValues);
  const total = parseInt(countRes.rows[0].total, 10);

  // 2. Get rows with sorting and pagination
  let orderSql = '';
  if (sortBy) {
    const escapedSortBy = escapeIdentifier(sortBy);
    const dir = sortDir === 'DESC' ? 'DESC' : 'ASC';
    orderSql = `ORDER BY ${escapedSortBy} ${dir}`;
  }

  const rowsQuery = `
    SELECT * FROM ${escapedSchema}.${escapedTable}
    ${whereSql}
    ${orderSql}
    LIMIT $${valIdx++} OFFSET $${valIdx++}
  `;

  const finalValues = [...queryValues, limit, offset];
  const rowsRes = await pool.query(rowsQuery, finalValues);

  const fields = (rowsRes.fields || []).map((f: any) => ({
    name: f.name,
    dataTypeId: f.dataTypeID,
  }));

  return {
    rows: rowsRes.rows,
    fields,
    total,
    limit,
    offset,
  };
}

