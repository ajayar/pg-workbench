import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { validateConnection, Connection } from '@pg-workbench/shared';
import { db } from '../services/metadata/db.js';
import { CredentialManager } from '../services/metadata/credential-manager.js';
import { connectionManager } from '../services/postgres/connection-manager.js';

const router = Router();

// Helper to map DB row to Connection interface (excluding password)
function mapRowToConnection(row: any): Omit<Connection, 'password'> {
  return {
    id: row.id,
    name: row.name,
    host: row.host,
    port: row.port,
    database: row.database_name,
    username: row.username,
    sslMode: row.ssl_mode as Connection['sslMode'],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// 1. GET /api/connections — List all connections (passwords omitted)
router.get('/', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT id, name, host, port, database_name, username, ssl_mode, created_at, updated_at
      FROM connections
      ORDER BY created_at DESC
    `).all();
    
    const connections = rows.map(mapRowToConnection);
    res.json(connections);
  } catch (err: any) {
    console.error('Failed to list connections:', err);
    res.status(500).json({ error: 'Failed to retrieve connections' });
  }
});

// 2. POST /api/connections — Create a new connection
router.post('/', async (req, res) => {
  const { name, host, port, database, username, password, sslMode } = req.body;
  const actualDatabase = database || 'postgres';
  
  const validation = validateConnection({ name, host, port, database: actualDatabase, username, sslMode });
  if (!validation.success) {
    return res.status(400).json({ errors: validation.errors });
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  try {
    // Save password securely in CredentialManager
    const passwordRef = CredentialManager.savePassword(id, password);

    db.prepare(`
      INSERT INTO connections (id, name, host, port, database_name, username, password_ref, ssl_mode, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name, host, port, actualDatabase, username, passwordRef || null, sslMode || 'disable', now, now);

    const createdRow = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
    if (!createdRow) {
      throw new Error('Connection could not be verified after insert');
    }

    res.status(201).json(mapRowToConnection(createdRow));
  } catch (err: any) {
    console.error('Failed to create connection:', err);
    res.status(500).json({ error: err.message || 'Failed to create connection' });
  }
});

// 3. PUT /api/connections/:id — Update a connection
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, host, port, database, username, password, sslMode } = req.body;

  try {
    const existing = db.prepare('SELECT * FROM connections WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    const actualDatabase = database || existing.database_name || 'postgres';
    const validation = validateConnection({ name, host, port, database: actualDatabase, username, sslMode });
    if (!validation.success) {
      return res.status(400).json({ errors: validation.errors });
    }

    const now = new Date().toISOString();
    let passwordRef = existing.password_ref;

    // Only update the password if a value is passed in the update payload
    if (password !== undefined) {
      passwordRef = CredentialManager.savePassword(id, password);
    }

    db.prepare(`
      UPDATE connections
      SET name = ?, host = ?, port = ?, database_name = ?, username = ?, password_ref = ?, ssl_mode = ?, updated_at = ?
      WHERE id = ?
    `).run(name, host, port, actualDatabase, username, passwordRef, sslMode || 'disable', now, id);

    // Close existing connection pool so the next query uses updated details
    await connectionManager.closePool(id);

    const updatedRow = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
    res.json(mapRowToConnection(updatedRow));
  } catch (err: any) {
    console.error('Failed to update connection:', err);
    res.status(500).json({ error: err.message || 'Failed to update connection' });
  }
});

// 4. DELETE /api/connections/:id — Delete a connection
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const existing = db.prepare('SELECT * FROM connections WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    // Delete password and metadata
    CredentialManager.deletePassword(id);
    db.prepare('DELETE FROM connections WHERE id = ?').run(id);

    // Close the connection pool
    await connectionManager.closePool(id);

    res.status(204).send();
  } catch (err: any) {
    console.error('Failed to delete connection:', err);
    res.status(500).json({ error: 'Failed to delete connection' });
  }
});

// 5. POST /api/connections/test — Test a connection configuration BEFORE saving
router.post('/test', async (req, res) => {
  const { host, port, database, username, password, sslMode } = req.body;
  
  // Validation for testing can be slightly looser, but we check core parameters
  if (!host || !port || !username) {
    return res.status(400).json({ error: 'Missing required connection details (host, port, username)' });
  }

  const actualDatabase = database || 'postgres';

  try {
    const result = await connectionManager.testConnection({
      host,
      port: Number(port),
      database: actualDatabase,
      username,
      sslMode: sslMode || 'disable',
    }, password);

    if (result.success) {
      res.json({ success: true, message: 'Connection test succeeded!' });
    } else {
      res.status(400).json({ success: false, error: result.error });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Connection test failed' });
  }
});

// 6. POST /api/connections/:id/test — Test an existing saved connection
router.post('/:id/test', async (req, res) => {
  const { id } = req.params;

  try {
    const row = db.prepare('SELECT * FROM connections WHERE id = ?').get(id) as any;
    if (!row) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    const conn = mapRowToConnection(row) as Connection;
    const result = await connectionManager.testConnection(conn);

    if (result.success) {
      res.json({ success: true, message: 'Connection test succeeded!' });
    } else {
      res.status(400).json({ success: false, error: result.error });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Connection test failed' });
  }
});

export default router;
