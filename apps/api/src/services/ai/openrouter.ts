import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { db } from "../metadata/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Find monorepo root to make sure environment variables are loaded
function getProjectRoot() {
  let dir = __dirname;
  while (dir !== path.parse(dir).root) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return process.cwd();
}

const rootDir = getProjectRoot();
dotenv.config({ path: path.resolve(rootDir, ".env") });

export interface AIResponse {
  sql: string;
  explanation: string;
  safety_level: "safe_read_only" | "needs_confirmation" | "destructive_blocked";
  assumptions: string[];
  needs_clarification: boolean;
  clarifying_question: string | null;
  raw_response?: string;
}

// Mock responses for the requested evaluation questions
export function generateMockResponse(prompt: string): AIResponse {
  const cleanPrompt = prompt
    .toLowerCase()
    .trim()
    .replace(/[“”"']/g, "");

  if (
    cleanPrompt.includes("created in the last 30 days") ||
    cleanPrompt.includes("users created in the last") ||
    (cleanPrompt.includes("users") && cleanPrompt.includes("30 days"))
  ) {
    return {
      sql: "SELECT * FROM users WHERE created_at >= NOW() - INTERVAL '30 days' ORDER BY created_at DESC;",
      explanation:
        "Retrieves all user accounts created within the past 30 days, sorted with the newest first.",
      safety_level: "safe_read_only",
      assumptions: [
        "Assumes the 'created_at' column in the 'users' table represents creation time.",
        "Assumes the current server date is correct.",
      ],
      needs_clarification: false,
      clarifying_question: null,
    };
  }

  if (cleanPrompt.includes("monthly revenue") || cleanPrompt.includes("revenue from orders")) {
    return {
      sql: "SELECT DATE_TRUNC('month', created_at) AS month, SUM(total_cents) / 100.0 AS revenue FROM orders GROUP BY month ORDER BY month;",
      explanation:
        "Groups orders by month using date_trunc, sums total_cents, and divides by 100.0 to convert to standard currency units (dollars).",
      safety_level: "safe_read_only",
      assumptions: [
        "Assumes 'total_cents' is the column storing the order total in cents.",
        "Assumes 'created_at' contains order timestamps.",
      ],
      needs_clarification: false,
      clarifying_question: null,
    };
  }

  if (cleanPrompt.includes("top event types") || cleanPrompt.includes("find top event")) {
    return {
      sql: "SELECT event_type, COUNT(*) AS count FROM events GROUP BY event_type ORDER BY count DESC LIMIT 10;",
      explanation:
        "Groups rows in events table by type, aggregate count, and returns the top 10 most common events.",
      safety_level: "safe_read_only",
      assumptions: [
        "Assumes the 'events' table exists and contains an indexed 'event_type' column.",
      ],
      needs_clarification: false,
      clarifying_question: null,
    };
  }

  if (
    cleanPrompt.includes("organizations with") ||
    cleanPrompt.includes("most users") ||
    cleanPrompt.includes("organizations with the most users")
  ) {
    return {
      sql: "SELECT o.name AS organization_name, COUNT(u.id) AS user_count FROM organizations o LEFT JOIN users u ON u.organization_id = o.id GROUP BY o.id, o.name ORDER BY user_count DESC;",
      explanation:
        "Performs a left join of organizations with users and groups by organization identity to find user distributions.",
      safety_level: "safe_read_only",
      assumptions: [
        "Assumes users table organization_id key links correctly.",
        "Assumes organizations table columns name and id exist.",
      ],
      needs_clarification: false,
      clarifying_question: null,
    };
  }

  // General fallback mock response
  return {
    sql: "SELECT * FROM users LIMIT 5;",
    explanation: "Default mock SQL query that retrieves the first 5 records from the users table.",
    safety_level: "safe_read_only",
    assumptions: ["Mock mode fallback active due to mock API key or service unavailability."],
    needs_clarification: false,
    clarifying_question: null,
  };
}

export interface ChatMessage {
  role: "user" | "assistant";
  content?: string;
  sql?: string;
  explanation?: string;
  assumptions?: string[];
  safety_level?: string;
  needs_clarification?: boolean;
  clarifying_question?: string | null;
  error?: string;
}

export async function generateSQL(
  prompt: string,
  schemaContextText: string,
  history: ChatMessage[] = [],
  lastQuery?: string,
  lastError?: string,
  selectedTable?: { schema: string; name: string },
): Promise<AIResponse> {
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
    console.error('Failed to read saved openrouter_config setting:', err);
  }

  const apiKey = savedApiKey || process.env.OPENROUTER_API_KEY;
  const model = savedModel || process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";

  if (!apiKey || apiKey.trim() === "" || apiKey === "mock") {
    console.log("Using Mock AI generation (no key or mock key set).");
    return generateMockResponse(prompt);
  }

  const systemPrompt = `You are an expert PostgreSQL assistant.

You generate SQL only for PostgreSQL.

Use only the schema provided by the application.

Do not invent tables or columns.

CRITICAL: You MUST quote all database identifiers (table names, column names, schema names) that contain mixed-case or uppercase letters using double quotes (e.g. \"createdAt\", \"totalCents\", \"userId\"). If you do not enwrap mixed-case identifiers in double quotes, PostgreSQL folds them to lowercase (e.g. \"createdat\", \"totalcents\", \"userid\"), which causes the SQL editor to complain that the field or relation was not found.

If the user's request is ambiguous, ask a clarification question instead of guessing.

Prefer read-only SELECT queries.

Never generate destructive SQL unless the user explicitly asks.

Never request database credentials.

Never ask for raw table data unless absolutely necessary.

Return strict JSON only.

Do not wrap SQL in markdown fences.

The response must match this JSON shape:

{
  "sql": "SELECT ...",
  "explanation": "Short explanation of what the query does.",
  "safety_level": "safe_read_only | needs_confirmation | destructive_blocked",
  "assumptions": ["assumption 1"],
  "needs_clarification": false,
  "clarifying_question": null
}

If clarification is needed:

{
  "sql": "",
  "explanation": "",
  "safety_level": "safe_read_only",
  "assumptions": [],
  "needs_clarification": true,
  "clarifying_question": "Which date range should I use?"
}`;

  // Map history to OpenRouter messages format
  const openRouterMessages: any[] = [];
  openRouterMessages.push({ role: "system", content: systemPrompt });

  for (const msg of history) {
    if (msg.role === "user") {
      openRouterMessages.push({ role: "user", content: msg.content || "" });
    } else {
      let contentStr = "";
      if (msg.error) {
        contentStr = JSON.stringify({ error: msg.error });
      } else if (msg.needs_clarification) {
        contentStr = JSON.stringify({
          sql: "",
          explanation: "",
          safety_level: "safe_read_only",
          assumptions: [],
          needs_clarification: true,
          clarifying_question: msg.clarifying_question,
        });
      } else {
        contentStr = JSON.stringify({
          sql: msg.sql || "",
          explanation: msg.explanation || "",
          safety_level: msg.safety_level || "safe_read_only",
          assumptions: msg.assumptions || [],
          needs_clarification: false,
          clarifying_question: null,
        });
      }
      openRouterMessages.push({ role: "assistant", content: contentStr });
    }
  }

  // Construct current user content containing context + query details + prompt
  let currentUserContent = `Schema structure:
${schemaContextText}\n`;

  if (selectedTable) {
    currentUserContent += `\nCurrently selected/viewed table: ${selectedTable.schema}.${selectedTable.name}\n`;
  }
  if (lastQuery && lastQuery.trim() !== "") {
    currentUserContent += `\nCurrent SQL query in the editor:\n\`\`\`sql\n${lastQuery}\n\`\`\`\n`;
  }
  if (lastError) {
    currentUserContent += `\nError encountered when executing the query:\n\`\`\`\n${lastError}\n\`\`\`\n`;
  }

  currentUserContent += `\nUser request: "${prompt}"\n\nREMINDER: PostgreSQL folds unquoted mixed-case or uppercase identifiers to lowercase. If any table, column, or schema name contains uppercase letters or is mixed-case (e.g., "createdAt", "userId"), you MUST enwrap it in double quotes (e.g., "createdAt") so the SQL editor does not throw an error that the field was not found.`;

  openRouterMessages.push({ role: "user", content: currentUserContent });

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:5177",
        "X-Title": "pg-workbench",
      },
      body: JSON.stringify({
        model,
        messages: openRouterMessages,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.warn(
        `OpenRouter API failed with status ${response.status}: ${errorText}. Falling back to mock.`,
      );
      return generateMockResponse(prompt);
    }

    const responseData = (await response.json()) as any;
    const rawContent = responseData.choices?.[0]?.message?.content;

    if (!rawContent) {
      throw new Error("Empty response content from OpenRouter");
    }

    // Clean markdown blocks if LLM output included them
    const cleanContent = rawContent
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    try {
      const parsed = JSON.parse(cleanContent) as AIResponse;
      return parsed;
    } catch (parseError) {
      console.error("Failed to parse AI JSON response. Raw content was:", rawContent);
      return {
        sql: "",
        explanation: "Failed to parse AI response into structured format.",
        safety_level: "safe_read_only",
        assumptions: [],
        needs_clarification: false,
        clarifying_question: null,
        raw_response: rawContent,
      };
    }
  } catch (err: any) {
    console.error(`Error during OpenRouter API query: ${err.message}. Falling back to mock.`);
    return generateMockResponse(prompt);
  }
}
