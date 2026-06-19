import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import healthRouter from './routes/health.js';
import connectionsRouter from './routes/connections.js';
import introspectionRouter from './routes/introspection.js';
import queryRouter from './routes/query.js';
import settingsRouter from './routes/settings.js';
import savedQueriesRouter from './routes/saved-queries.js';
import bookmarksRouter from './routes/bookmarks.js';
import aiRouter from './routes/ai.js';
import { initMetadataSchema } from './services/metadata/db.js';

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

// Load environment variables from root
dotenv.config({ path: path.resolve(rootDir, '.env') });

const app = express();
const port = process.env.API_PORT || 5057;

// Initialize SQLite database
initMetadataSchema();

app.use(cors());
app.use(express.json());

// Routes
app.use('/api', healthRouter);
app.use('/api/connections', connectionsRouter);
app.use('/api', introspectionRouter);
app.use('/api', queryRouter);
app.use('/api', settingsRouter);
app.use('/api/saved-queries', savedQueriesRouter);
app.use('/api/bookmarks', bookmarksRouter);
app.use('/api/ai', aiRouter);

// Start server
app.listen(port, () => {
  console.log(`Backend API running at http://localhost:${port}`);
});
