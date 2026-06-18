import { Router } from 'express';
import { connectionManager } from '../services/postgres/connection-manager.js';
import { runQuery } from '../services/postgres/query-runner.js';
import { classifySQL } from '../services/safety/sql-safety.js';
import { db } from '../services/metadata/db.js';
import { QueryHistory } from '@pg-workbench/shared';

const router = Router();

// 1. POST /api/connections/:id/query — Run query
router.post('/connections/:id/query', async (req, res) => {
  const { id } = req.params;
  const { sql, database } = req.body;

  if (!sql || !sql.trim()) {
    return res.status(400).json({ error: 'SQL query body is required' });
  }

  try {
    const pool = await connectionManager.getPoolById(id, database as string);
    const result = await runQuery(pool, id, sql);
    res.json(result);
  } catch (err: any) {
    console.error(`Failed to run query for connection ${id}:`, err);
    res.status(500).json({ error: err.message || 'Failed to execute query' });
  }
});

// 2. POST /api/connections/:id/query/safety-check — Safety check query
router.post('/connections/:id/query/safety-check', (req, res) => {
  const { sql } = req.body;
  if (sql === undefined) {
    return res.status(400).json({ error: 'SQL query is required' });
  }

  try {
    const classification = classifySQL(sql);
    res.json(classification);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to perform SQL safety check' });
  }
});

// 3. GET /api/query-history — Fetch recent query history
router.get('/query-history', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT id, connection_id, sql_body, status, error_message, duration_ms, row_count, created_at
      FROM query_history
      ORDER BY created_at DESC
      LIMIT 100
    `).all() as any[];

    const history: QueryHistory[] = rows.map(r => ({
      id: r.id,
      connectionId: r.connection_id,
      sql: r.sql_body,
      status: r.status as QueryHistory['status'],
      errorMessage: r.error_message,
      durationMs: r.duration_ms,
      rowCount: r.row_count,
      createdAt: r.created_at,
    }));

    res.json(history);
  } catch (err: any) {
    console.error('Failed to retrieve query history:', err);
    res.status(500).json({ error: 'Failed to retrieve query history' });
  }
});

export default router;
