import { Router } from 'express';
import { db } from '../services/metadata/db.js';

const router = Router();

// 1. GET /api/settings/:key
router.get('/settings/:key', (req, res) => {
  const { key } = req.params;
  try {
    const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get(key) as any;
    if (!row) {
      return res.json({ value: null });
    }
    res.json({ value: JSON.parse(row.value_json) });
  } catch (err: any) {
    console.error(`Failed to get setting ${key}:`, err);
    res.status(500).json({ error: err.message || 'Failed to retrieve setting' });
  }
});

// 2. POST /api/settings/:key
router.post('/settings/:key', (req, res) => {
  const { key } = req.params;
  const { value } = req.body;
  try {
    db.prepare(`
      INSERT INTO settings (key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `).run(key, JSON.stringify(value), new Date().toISOString());
    res.json({ success: true });
  } catch (err: any) {
    console.error(`Failed to save setting ${key}:`, err);
    res.status(500).json({ error: err.message || 'Failed to save setting' });
  }
});

export default router;
