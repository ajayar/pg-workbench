import pg from 'pg';
import { v4 as uuidv4 } from 'uuid';
import { QueryExecutionResult } from '@pg-workbench/shared';
import { db } from '../metadata/db.js';

export async function runQuery(
  pool: pg.Pool,
  connectionId: string,
  sql: string
): Promise<QueryExecutionResult> {
  const start = performance.now();
  let rowCount = 0;
  let rows: any[] = [];
  let fields: { name: string; dataTypeId: number }[] = [];
  let errorMessage: string | null = null;
  let status: 'success' | 'error' = 'success';

  try {
    const res = await pool.query(sql);
    // Handle SELECT vs INSERT/UPDATE rowCount
    rowCount = res.rowCount !== null ? res.rowCount : (Array.isArray(res.rows) ? res.rows.length : 0);
    rows = Array.isArray(res) ? (res[res.length - 1]?.rows || []) : (res.rows || []);
    const fieldsSource = Array.isArray(res) ? (res[res.length - 1]?.fields || []) : (res.fields || []);
    fields = fieldsSource.map((f: any) => ({
      name: f.name,
      dataTypeId: f.dataTypeID,
    }));
  } catch (err: any) {
    status = 'error';
    errorMessage = err.message || 'Unknown database error';
  }

  const end = performance.now();
  const durationMs = Math.round(end - start);

  // Log to query_history SQLite DB
  try {
    const historyId = uuidv4();
    db.prepare(`
      INSERT INTO query_history (id, connection_id, sql_body, status, error_message, duration_ms, row_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      historyId,
      connectionId,
      sql,
      status,
      errorMessage,
      status === 'success' ? durationMs : null,
      status === 'success' ? rowCount : null,
      new Date().toISOString()
    );
  } catch (historyErr) {
    console.error('Failed to log query execution history to metadata DB:', historyErr);
  }

  if (status === 'error') {
    return {
      rows: [],
      fields: [],
      rowCount: 0,
      durationMs,
      error: errorMessage,
    };
  }

  return {
    rows,
    fields,
    rowCount,
    durationMs,
    error: null,
  };
}
