import pg from 'pg';
import { Connection } from '@pg-workbench/shared';
import { CredentialManager } from '../metadata/credential-manager.js';
import { db } from '../metadata/db.js';

class ConnectionManager {
  private pools: Map<string, pg.Pool> = new Map();

  async getPool(conn: Connection, databaseOverride?: string): Promise<pg.Pool> {
    const dbName = databaseOverride || conn.database || 'postgres';
    const poolKey = `${conn.id}:${dbName}`;
    const existing = this.pools.get(poolKey);
    if (existing) {
      return existing;
    }

    const password = CredentialManager.getPassword(conn.id);
    const pool = new pg.Pool({
      host: conn.host,
      port: conn.port,
      database: dbName,
      user: conn.username,
      password: password,
      ssl: conn.sslMode === 'disable' ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    this.pools.set(poolKey, pool);
    return pool;
  }

  async getPoolById(connectionId: string, databaseOverride?: string): Promise<pg.Pool> {
    const row = db.prepare('SELECT * FROM connections WHERE id = ?').get(connectionId) as any;
    if (!row) {
      throw new Error(`Connection not found: ${connectionId}`);
    }

    const conn: Connection = {
      id: row.id,
      name: row.name,
      host: row.host,
      port: row.port,
      database: row.database_name || 'postgres',
      username: row.username,
      sslMode: row.ssl_mode as Connection['sslMode'],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };

    const targetDb = databaseOverride || conn.database;
    return this.getPool(conn, targetDb);
  }


  async testConnection(conn: Omit<Connection, 'id' | 'name' | 'createdAt' | 'updatedAt'> & { id?: string; name?: string }, password?: string): Promise<{ success: boolean; error?: string }> {
    // If testing an unsaved connection, use a client directly
    const actualPassword = password !== undefined ? password : (conn.id ? CredentialManager.getPassword(conn.id) : '');
    
    const client = new pg.Client({
      host: conn.host,
      port: conn.port,
      database: conn.database || 'postgres',
      user: conn.username,
      password: actualPassword,
      ssl: conn.sslMode === 'disable' ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 5000,
    });

    try {
      await client.connect();
      await client.query('SELECT 1');
      return { success: true };
    } catch (err: any) {
      console.error('Database connection test failed:', err);
      return { success: false, error: err.message || 'Unknown database connection error' };
    } finally {
      try {
        await client.end();
      } catch (e) {
        // ignore
      }
    }
  }

  async closePool(connectionId: string): Promise<void> {
    const prefix = `${connectionId}:`;
    for (const [key, pool] of this.pools.entries()) {
      if (key.startsWith(prefix) || key === connectionId) {
        this.pools.delete(key);
        try {
          await pool.end();
        } catch (e) {
          // ignore
        }
      }
    }
  }

  async closeAll(): Promise<void> {
    for (const [id, pool] of this.pools.entries()) {
      await pool.end();
    }
    this.pools.clear();
  }
}

export const connectionManager = new ConnectionManager();
export default connectionManager;
