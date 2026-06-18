import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../services/metadata/db.js';
import { SavedQuery } from '@pg-workbench/shared';

const router = Router();

// Helper to map DB row to SavedQuery interface
function mapRowToSavedQuery(row: any): SavedQuery {
  return {
    id: row.id,
    name: row.name,
    description: row.description || null,
    sql: row.sql_body,
    tags: row.tags_json ? JSON.parse(row.tags_json) : [],
    connectionId: row.connection_id || null,
    isFavorite: row.is_favorite === 1,
    lastRunAt: row.last_run_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// 1. GET /api/saved-queries — List all saved queries
router.get('/', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT id, name, description, sql_body, tags_json, connection_id, is_favorite, last_run_at, created_at, updated_at
      FROM saved_queries
      ORDER BY is_favorite DESC, created_at DESC
    `).all();
    
    res.json(rows.map(mapRowToSavedQuery));
  } catch (err: any) {
    console.error('Failed to list saved queries:', err);
    res.status(500).json({ error: 'Failed to retrieve saved queries' });
  }
});

// 2. POST /api/saved-queries — Save a new query
router.post('/', (req, res) => {
  const { name, description, sql, tags, connectionId, isFavorite } = req.body;

  if (!name?.trim()) {
    return res.status(400).json({ error: 'Name is required' });
  }
  if (!sql?.trim()) {
    return res.status(400).json({ error: 'SQL query is required' });
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  try {
    db.prepare(`
      INSERT INTO saved_queries (id, name, description, sql_body, tags_json, connection_id, is_favorite, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name.trim(),
      description || null,
      sql.trim(),
      tags ? JSON.stringify(tags) : JSON.stringify([]),
      connectionId || null,
      isFavorite ? 1 : 0,
      now,
      now
    );

    const row = db.prepare('SELECT * FROM saved_queries WHERE id = ?').get(id);
    res.status(201).json(mapRowToSavedQuery(row));
  } catch (err: any) {
    console.error('Failed to save query:', err);
    res.status(500).json({ error: err.message || 'Failed to save query' });
  }
});

// 3. PUT /api/saved-queries/:id — Update a saved query
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { name, description, sql, tags, connectionId, isFavorite, lastRunAt } = req.body;

  try {
    const existing = db.prepare('SELECT * FROM saved_queries WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Saved query not found' });
    }

    const now = new Date().toISOString();

    const updatedName = name !== undefined ? name.trim() : existing.name;
    const updatedDescription = description !== undefined ? description : existing.description;
    const updatedSql = sql !== undefined ? sql.trim() : existing.sql_body;
    const updatedTags = tags !== undefined ? JSON.stringify(tags) : existing.tags_json;
    const updatedConnectionId = connectionId !== undefined ? connectionId : existing.connection_id;
    const updatedIsFavorite = isFavorite !== undefined ? (isFavorite ? 1 : 0) : existing.is_favorite;
    const updatedLastRunAt = lastRunAt !== undefined ? lastRunAt : existing.last_run_at;

    db.prepare(`
      UPDATE saved_queries
      SET name = ?, description = ?, sql_body = ?, tags_json = ?, connection_id = ?, is_favorite = ?, last_run_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updatedName,
      updatedDescription,
      updatedSql,
      updatedTags,
      updatedConnectionId,
      updatedIsFavorite,
      updatedLastRunAt,
      now,
      id
    );

    const updatedRow = db.prepare('SELECT * FROM saved_queries WHERE id = ?').get(id);
    res.json(mapRowToSavedQuery(updatedRow));
  } catch (err: any) {
    console.error('Failed to update saved query:', err);
    res.status(500).json({ error: err.message || 'Failed to update saved query' });
  }
});

// 4. DELETE /api/saved-queries/:id — Delete a saved query
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  try {
    const existing = db.prepare('SELECT * FROM saved_queries WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Saved query not found' });
    }

    // Wrap in a transaction to cascade deletions cleanly
    db.transaction(() => {
      db.prepare('DELETE FROM bookmarks WHERE saved_query_id = ?').run(id);
      db.prepare('DELETE FROM saved_queries WHERE id = ?').run(id);
    })();

    res.status(204).send();
  } catch (err: any) {
    console.error('Failed to delete saved query:', err);
    res.status(500).json({ error: 'Failed to delete saved query' });
  }
});

export default router;
