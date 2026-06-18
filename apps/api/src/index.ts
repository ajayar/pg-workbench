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

// Start server
app.listen(port, () => {
  console.log(`Backend API running at http://localhost:${port}`);
});
