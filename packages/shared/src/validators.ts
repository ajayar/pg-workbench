import { Connection } from './types.js';

export function validateConnection(conn: Partial<Connection>): { success: boolean; errors?: string[] } {
  const errors: string[] = [];
  if (!conn.name?.trim()) errors.push('Name is required');
  if (!conn.host?.trim()) errors.push('Host is required');
  if (!conn.port || conn.port <= 0 || conn.port > 65535) errors.push('Port must be between 1 and 65535');
  if (!conn.database?.trim()) errors.push('Database name is required');
  if (!conn.username?.trim()) errors.push('Username is required');
  
  return {
    success: errors.length === 0,
    errors: errors.length > 0 ? errors : undefined,
  };
}
