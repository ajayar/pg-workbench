export interface Connection {
  id: string;
  name: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  sslMode: 'disable' | 'require' | 'prefer' | 'allow';
  createdAt: string;
  updatedAt: string;
}

export interface SavedQuery {
  id: string;
  name: string;
  description: string | null;
  sql: string;
  tags: string[];
  connectionId: string | null;
  isFavorite: boolean;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QueryHistory {
  id: string;
  connectionId: string;
  sql: string;
  status: 'success' | 'error';
  errorMessage: string | null;
  durationMs: number | null;
  rowCount: number | null;
  createdAt: string;
}

export interface Bookmark {
  id: string;
  type: 'table' | 'query';
  label: string;
  connectionId: string;
  schemaName: string | null;
  tableName: string | null;
  savedQueryId: string | null;
  createdAt: string;
  databaseName?: string | null;
}

export interface TableMetadata {
  schema: string;
  name: string;
  type: string;
}

export interface ColumnMetadata {
  name: string;
  dataType: string;
  udtName: string;
  isNullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  foreignKeyTarget?: {
    schema: string;
    table: string;
    column: string;
  } | null;
}

export interface QueryExecutionResult {
  rows: any[];
  fields: { name: string; dataTypeId: number }[];
  rowCount: number;
  durationMs: number;
  error?: string | null;
}

