import { Router } from 'express';
import { db } from '../services/metadata/db.js';
import { v4 as uuidv4 } from 'uuid';
import { connectionManager } from '../services/postgres/connection-manager.js';
import { getSchemaContext } from '../services/postgres/introspection.js';
import { generateSQL } from '../services/ai/openrouter.js';
import { classifySQL } from '../services/safety/sql-safety.js';

const router = Router();

router.get('/config', (req, res) => {
  let savedApiKey = '';
  let savedModel = '';
  try {
    const row = db.prepare("SELECT value_json FROM settings WHERE key = 'openrouter_config'").get() as any;
    if (row) {
      const config = JSON.parse(row.value_json);
      savedApiKey = config.apiKey || '';
      savedModel = config.model || '';
    }
  } catch (err) {
    // ignore
  }

  const apiKey = savedApiKey || process.env.OPENROUTER_API_KEY;
  const model = savedModel || process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';

  res.json({
    hasKey: !!(apiKey && apiKey.trim() !== ''),
    model
  });
});

router.post('/generate-sql', async (req, res) => {
  const { connectionId, database, prompt, history, lastQuery, lastError, selectedTable } = req.body;

  if (!connectionId) {
    return res.status(400).json({ error: 'connectionId is required' });
  }
  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: 'prompt is required' });
  }

  try {
    // 1. Get active PG connection pool
    const pool = await connectionManager.getPoolById(connectionId, database);

    // 2. Fetch schema context metadata
    const schemaContext = await getSchemaContext(pool);

    // 3. Format compact schema context string
    let schemaText = '';
    for (const schemaName of Object.keys(schemaContext)) {
      schemaText += `Schema: ${schemaName}\n`;
      const tables = schemaContext[schemaName].tables;
      for (const tableName of Object.keys(tables)) {
        schemaText += `  Table: ${tableName}\n`;
        schemaText += `    Columns:\n`;
        const columns = tables[tableName].columns;
        for (const col of columns) {
          let colInfo = `      - ${col.name} (${col.dataType || col.udtName}`;
          if (col.isPrimaryKey) colInfo += ', PRIMARY KEY';
          if (col.isForeignKey && col.foreignKeyTarget) {
            colInfo += `, FOREIGN KEY references ${col.foreignKeyTarget.schema}.${col.foreignKeyTarget.table}(${col.foreignKeyTarget.column})`;
          }
          colInfo += ')';
          schemaText += colInfo + '\n';
        }
      }
    }

    // 4. Generate SQL from OpenRouter (or mock)
    const aiResult = await generateSQL(prompt, schemaText, history, lastQuery, lastError, selectedTable);

    // 5. Double check safety using backend safety classifier
    if (aiResult.sql && aiResult.sql.trim() !== '') {
      const safetyCheck = classifySQL(aiResult.sql);
      if (safetyCheck.safetyLevel === 'dangerous') {
        aiResult.safety_level = 'destructive_blocked';
      } else if (safetyCheck.safetyLevel === 'needs_confirmation') {
        aiResult.safety_level = 'needs_confirmation';
      } else {
        aiResult.safety_level = 'safe_read_only';
      }
    }

    // 6. Save AI Conversation to SQLite database
    const conversationId = uuidv4();
    const now = new Date().toISOString();
    const schemaContextJson = JSON.stringify(schemaContext);
    const aiResponseJson = JSON.stringify(aiResult);

    db.prepare(`
      INSERT INTO ai_conversations (id, connection_id, user_prompt, schema_context_json, ai_response_json, generated_sql, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      conversationId,
      connectionId,
      prompt,
      schemaContextJson,
      aiResponseJson,
      aiResult.sql || null,
      now
    );

    res.json(aiResult);
  } catch (err: any) {
    console.error('Failed to generate SQL via AI:', err);
    res.status(500).json({ error: err.message || 'Failed to generate SQL query' });
  }
});

export default router;
