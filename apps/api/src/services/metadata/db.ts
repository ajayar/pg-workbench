import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Find monorepo root
function getProjectRoot() {
  let dir = __dirname;
  while (dir !== path.parse(dir).root) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return process.cwd();
}

const rootDir = getProjectRoot();

// Load env vars from root
dotenv.config({ path: path.resolve(rootDir, '.env') });

const dbPath = process.env.LOCAL_METADATA_DB || './data/metadata.sqlite';
const resolvedDbPath = path.isAbsolute(dbPath)
  ? dbPath
  : path.resolve(rootDir, dbPath);

// Ensure the directory exists
const dbDir = path.dirname(resolvedDbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(resolvedDbPath);
db.pragma('journal_mode = WAL');

// Initialize schema
export function initMetadataSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      database_name TEXT NOT NULL,
      username TEXT NOT NULL,
      password_ref TEXT,
      ssl_mode TEXT DEFAULT 'disable',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connection_credentials (
      connection_id TEXT PRIMARY KEY,
      encrypted_password TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_queries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      sql_body TEXT NOT NULL,
      tags_json TEXT,
      connection_id TEXT,
      is_favorite INTEGER DEFAULT 0,
      last_run_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS query_history (
      id TEXT PRIMARY KEY,
      connection_id TEXT NOT NULL,
      sql_body TEXT NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT,
      duration_ms INTEGER,
      row_count INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      label TEXT NOT NULL,
      connection_id TEXT,
      schema_name TEXT,
      table_name TEXT,
      saved_query_id TEXT,
      created_at TEXT NOT NULL,
      database_name TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      connection_id TEXT,
      user_prompt TEXT NOT NULL,
      schema_context_json TEXT,
      ai_response_json TEXT,
      generated_sql TEXT,
      created_at TEXT NOT NULL
    );
  `);

  try {
    db.exec(`ALTER TABLE bookmarks ADD COLUMN database_name TEXT;`);
  } catch (err) {
    // Ignore error if column already exists
  }
}
