import pg from 'pg';
import { Connection } from '@pg-workbench/shared';
import { CredentialManager } from '../metadata/credential-manager.js';
import { db } from '../metadata/db.js';

class ConnectionManager {
  private pools: Map<string, pg.Pool> = new Map();

  async getPool(conn: Connection): Promise<pg.Pool> {
    const existing = this.pools.get(conn.id);
    if (existing) {
      return existing;
    }

    const password = CredentialManager.getPassword(conn.id);
    const pool = new pg.Pool({
      host: conn.host,
      port: conn.port,
      database: conn.database,
      user: conn.username,
      password: password,
      ssl: conn.sslMode === 'disable' ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    this.pools.set(conn.id, pool);
    return pool;
  }

  async getPoolById(connectionId: string): Promise<pg.Pool> {
    const existing = this.pools.get(connectionId);
    if (existing) {
      return existing;
    }

    const row = db.prepare('SELECT * FROM connections WHERE id = ?').get(connectionId) as any;
    if (!row) {
      throw new Error(`Connection not found: ${connectionId}`);
    }

    const conn: Connection = {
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

    return this.getPool(conn);
  }


  async testConnection(conn: Omit<Connection, 'id' | 'name' | 'createdAt' | 'updatedAt'> & { id?: string; name?: string }, password?: string): Promise<{ success: boolean; error?: string }> {
    // If testing an unsaved connection, use a client directly
    const actualPassword = password !== undefined ? password : (conn.id ? CredentialManager.getPassword(conn.id) : '');
    
    const client = new pg.Client({
      host: conn.host,
      port: conn.port,
      database: conn.database,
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
    const pool = this.pools.get(connectionId);
    if (pool) {
      this.pools.delete(connectionId);
      await pool.end();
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
