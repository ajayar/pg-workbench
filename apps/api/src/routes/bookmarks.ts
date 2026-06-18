import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../services/metadata/db.js';
import { Bookmark } from '@pg-workbench/shared';

const router = Router();

// Helper to map DB row to Bookmark interface
function mapRowToBookmark(row: any): Bookmark {
  return {
    id: row.id,
    type: row.type as Bookmark['type'],
    label: row.label,
    connectionId: row.connection_id,
    schemaName: row.schema_name || null,
    tableName: row.table_name || null,
    savedQueryId: row.saved_query_id || null,
    createdAt: row.created_at,
    databaseName: row.database_name || null,
  };
}

// 1. GET /api/bookmarks — List all bookmarks
router.get('/', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT id, type, label, connection_id, schema_name, table_name, saved_query_id, created_at, database_name
      FROM bookmarks
      ORDER BY created_at DESC
    `).all();
    
    res.json(rows.map(mapRowToBookmark));
  } catch (err: any) {
    console.error('Failed to list bookmarks:', err);
    res.status(500).json({ error: 'Failed to retrieve bookmarks' });
  }
});

// 2. POST /api/bookmarks — Create a new bookmark
router.post('/', (req, res) => {
  const { type, label, connectionId, schemaName, tableName, savedQueryId, databaseName } = req.body;

  if (!type || !label || !connectionId) {
    return res.status(400).json({ error: 'Type, label, and connectionId are required' });
  }

  if (type === 'table' && (!schemaName || !tableName)) {
    return res.status(400).json({ error: 'schemaName and tableName are required for table bookmarks' });
  }

  if (type === 'query' && !savedQueryId) {
    return res.status(400).json({ error: 'savedQueryId is required for query bookmarks' });
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  try {
    db.prepare(`
      INSERT INTO bookmarks (id, type, label, connection_id, schema_name, table_name, saved_query_id, created_at, database_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      type,
      label.trim(),
      connectionId,
      schemaName || null,
      tableName || null,
      savedQueryId || null,
      now,
      databaseName || null
    );

    const row = db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(id);
    res.status(201).json(mapRowToBookmark(row));
  } catch (err: any) {
    console.error('Failed to create bookmark:', err);
    res.status(500).json({ error: err.message || 'Failed to create bookmark' });
  }
});

// 3. DELETE /api/bookmarks/:id — Remove a bookmark
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  try {
    const existing = db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Bookmark not found' });
    }

    db.prepare('DELETE FROM bookmarks WHERE id = ?').run(id);
    res.status(204).send();
  } catch (err: any) {
    console.error('Failed to delete bookmark:', err);
    res.status(500).json({ error: 'Failed to delete bookmark' });
  }
});

export default router;
