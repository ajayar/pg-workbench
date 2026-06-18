export interface SQLSafetyResult {
  safetyLevel: 'safe_read_only' | 'needs_confirmation' | 'dangerous';
  message: string;
  hasWhereClause: boolean;
}

export function classifySQL(sql: string): SQLSafetyResult {
  // 1. Remove comments: -- and /* */
  const blockCommentsRemoved = sql.replace(/\/\*[\s\S]*?\*\//g, '');
  const lines = blockCommentsRemoved.split('\n');
  const cleanLines = lines.map(line => {
    const doubleDashIndex = line.indexOf('--');
    if (doubleDashIndex !== -1) {
      return line.slice(0, doubleDashIndex);
    }
    return line;
  });
  
  const cleanSql = cleanLines.join(' ').trim();
  const lowerSql = cleanSql.toLowerCase();

  if (!cleanSql) {
    return {
      safetyLevel: 'safe_read_only',
      message: 'Empty query',
      hasWhereClause: true,
    };
  }

  // 2. Identify the action (first word)
  const firstWordMatch = cleanSql.match(/^\w+/);
  const firstWord = firstWordMatch ? firstWordMatch[0].toLowerCase() : '';

  // Helpers for checking other mutations in the query (like CTEs or subqueries with write operations)
  const containsMutation = /\b(insert|update|delete|drop|truncate|alter|create|grant|revoke)\b/i.test(cleanSql);

  // 3. Classify based on action
  if ((firstWord === 'select' || firstWord === 'explain' || firstWord === 'show' || firstWord === 'with') && !containsMutation) {
    return {
      safetyLevel: 'safe_read_only',
      message: 'Query is read-only.',
      hasWhereClause: true,
    };
  }

  if (firstWord === 'drop' || lowerSql.includes(' drop ')) {
    return {
      safetyLevel: 'dangerous',
      message: 'DROP operations are dangerous and modify/delete database structures.',
      hasWhereClause: true,
    };
  }

  if (firstWord === 'truncate' || lowerSql.includes(' truncate ')) {
    return {
      safetyLevel: 'dangerous',
      message: 'TRUNCATE operations instantly delete all rows from a table and cannot be rolled back.',
      hasWhereClause: true,
    };
  }

  if (firstWord === 'delete') {
    const hasWhere = /\bwhere\b/i.test(cleanSql);
    return {
      safetyLevel: hasWhere ? 'needs_confirmation' : 'dangerous',
      message: hasWhere 
        ? 'DELETE operations modify database state.' 
        : 'CRITICAL WARNING: Running DELETE without a WHERE clause will delete all rows in the table.',
      hasWhereClause: hasWhere,
    };
  }

  if (firstWord === 'update') {
    const hasWhere = /\bwhere\b/i.test(cleanSql);
    return {
      safetyLevel: hasWhere ? 'needs_confirmation' : 'dangerous',
      message: hasWhere
        ? 'UPDATE operations modify database state.'
        : 'CRITICAL WARNING: Running UPDATE without a WHERE clause will update all rows in the table.',
      hasWhereClause: hasWhere,
    };
  }

  if (['insert', 'create', 'alter', 'grant', 'revoke'].includes(firstWord) || containsMutation) {
    return {
      safetyLevel: 'needs_confirmation',
      message: `${firstWord.toUpperCase()} operation modifies database schema, state, or permissions.`,
      hasWhereClause: true,
    };
  }

  return {
    safetyLevel: 'needs_confirmation',
    message: 'Unknown statement type. Please run with caution.',
    hasWhereClause: true,
  };
}
