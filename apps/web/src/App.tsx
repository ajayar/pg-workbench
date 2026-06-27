import { useState, useEffect } from 'react';
import { 
  Database, Terminal, HelpCircle, Server, 
  Activity, CheckCircle2, AlertCircle, Plus, 
  Trash2, Edit3, RefreshCw, X, ShieldAlert,
  Play, History, FileText, LayoutGrid,
  Filter, ArrowUpDown, ChevronUp, ChevronDown,
  ChevronLeft, ChevronRight, Link as LinkIcon, Copy, Eye,
  Columns, Star, Bookmark, Sparkles, Send, Settings
} from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { sql as sqlLanguage } from '@codemirror/lang-sql';
import { Connection, TableMetadata, ColumnMetadata, QueryHistory, QueryExecutionResult, SavedQuery, Bookmark as BookmarkType } from '@pg-workbench/shared';

interface HealthData {
  status: string;
  timestamp: string;
  service: string;
}

const API_BASE = 'http://localhost:5057/api';

// Example templates for easy testing
const QUERY_TEMPLATES = [
  {
    name: 'List Users (Limit 20)',
    sql: 'SELECT * FROM users LIMIT 20;'
  },
  {
    name: 'Users count by Organization',
    sql: `SELECT
  o.name AS organization,
  COUNT(*) AS user_count
FROM organizations o
JOIN users u ON u.organization_id = o.id
GROUP BY o.name
ORDER BY user_count DESC;`
  },
  {
    name: 'Monthly Revenue',
    sql: `SELECT
  DATE_TRUNC('month', created_at) AS month,
  SUM(total_cents) / 100.0 AS revenue
FROM orders
GROUP BY month
ORDER BY month;`
  },
  {
    name: 'Top Events by Type',
    sql: `SELECT
  event_type,
  COUNT(*) AS count
FROM events
GROUP BY event_type
ORDER BY count DESC;`
  }
];

function formatSqlText(sql: string): string {
  if (!sql) return '';
  
  let formatted = sql.replace(/\s+/g, ' ').trim();
  
  const keywords = [
    'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 
    'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'LEFT JOIN', 
    'RIGHT JOIN', 'INNER JOIN', 'JOIN', 'VALUES', 
    'INSERT INTO', 'UPDATE', 'SET', 'DELETE FROM', 'WITH'
  ];
  
  for (const keyword of keywords) {
    const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
    formatted = formatted.replace(regex, `\n${keyword}`);
  }
  
  const lines = formatted.split('\n');
  const processedLines: string[] = [];
  
  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    
    for (const keyword of keywords) {
      const regex = new RegExp(`^${keyword}\\b`, 'i');
      if (regex.test(line)) {
        line = line.replace(regex, keyword);
        break;
      }
    }
    processedLines.push(line);
  }
  
  let result = processedLines.join('\n');
  result = result.replace(/\b(AND|OR)\b/gi, '\n  $1');
  
  return result.split('\n').map(l => l.trimRight()).filter(Boolean).join('\n');
}

function App() {
  // Connections and health states
  const [connections, setConnections] = useState<Connection[]>([]);
  const [activeConnId, setActiveConnId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  
  // Databases state
  const [databases, setDatabases] = useState<string[]>([]);
  const [selectedDatabase, setSelectedDatabase] = useState<string>('');
  const [tableFilterQuery, setTableFilterQuery] = useState('');

  // Introspection states
  const [schemas, setSchemas] = useState<string[]>([]);
  const [expandedSchemas, setExpandedSchemas] = useState<Record<string, boolean>>({});
  const [tablesBySchema, setTablesBySchema] = useState<Record<string, TableMetadata[]>>({});
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});
  const [columnsByTable, setColumnsByTable] = useState<Record<string, ColumnMetadata[]>>({});
  const [schemaLoading, setSchemaLoading] = useState(false);

  const handleDatabaseChange = (dbName: string) => {
    setSelectedDatabase(dbName);
    setSchemas([]);
    setTablesBySchema({});
    setColumnsByTable({});
    fetchSchemas(activeConnId!, dbName);
  };

  // SQL Editor & Query execution states
  const [sql, setSql] = useState('SELECT * FROM users LIMIT 10;');
  const [queryExecuting, setQueryExecuting] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryExecutionResult | null>(null);
  const [queryHistory, setQueryHistory] = useState<QueryHistory[]>([]);
  const [activeTab, setActiveTab] = useState<'results' | 'history' | 'saved-queries'>('results');

  // Saved queries & bookmarks states
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkType[]>([]);
  const [showSaveQueryModal, setShowSaveQueryModal] = useState(false);
  const [editingQuery, setEditingQuery] = useState<SavedQuery | null>(null);
  
  // Save query form state
  const [queryFormData, setQueryFormData] = useState({
    name: '',
    description: '',
    tags: ''
  });
  
  // AI SQL Shell states
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiConfig, setAiConfig] = useState<{ hasKey: boolean; model: string } | null>(null);
  const [aiMessages, setAiMessages] = useState<{
    role: 'user' | 'assistant';
    content?: string;
    sql?: string;
    explanation?: string;
    assumptions?: string[];
    safety_level?: string;
    needs_clarification?: boolean;
    clarifying_question?: string | null;
    error?: string;
    raw_response?: string;
  }[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInput, setAiInput] = useState('');

  // Application Settings states
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsFormData, setSettingsFormData] = useState({
    apiKey: '',
    model: ''
  });

  // Tab & Multi-Tab States
  const [tabs, setTabs] = useState<any[]>([
    { id: 'query-editor', title: 'SQL Editor', type: 'query' }
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('query-editor');
  const [tabContextMenu, setTabContextMenu] = useState<{
    tabId: string;
    x: number;
    y: number;
  } | null>(null);
  const [tableInitialFilters, setTableInitialFilters] = useState<Record<string, any>>({});
  
  // Selected Row State for JSON Sidebar
  const [selectedRow, setSelectedRow] = useState<any | null>(null);

  // Sidebar Collapsible States
  const [connectionsCollapsed, setConnectionsCollapsed] = useState(false);
  const [bookmarksCollapsed, setBookmarksCollapsed] = useState(false);
  const [schemaExplorerCollapsed, setSchemaExplorerCollapsed] = useState(false);
  const [expandedBookmarkDbs, setExpandedBookmarkDbs] = useState<Record<string, boolean>>({});

  const handleOpenTableTab = (schema: string, tableName: string, initialFilter?: any, databaseName?: string) => {
    const dbName = databaseName || selectedDatabase;
    const tabId = `table-${dbName}-${schema}.${tableName}`;
    const existingTab = tabs.find(t => t.id === tabId);
    
    if (initialFilter) {
      setTableInitialFilters(prev => ({
        ...prev,
        [tabId]: [...(prev[tabId] || []), initialFilter]
      }));
    }
    
    if (existingTab) {
      setActiveTabId(tabId);
    } else {
      const title = schema === 'public' ? tableName : `${schema}.${tableName}`;
      const newTab = {
        id: tabId,
        title: title,
        type: 'table',
        schemaName: schema,
        tableName: tableName,
        databaseName: dbName
      };
      setTabs(prev => [...prev, newTab]);
      setActiveTabId(tabId);
    }
  };

  const handleCloseTab = (tabId: string) => {
    if (tabId === 'query-editor') return; // SQL Editor tab is pinned and cannot be closed
    const index = tabs.findIndex(t => t.id === tabId);
    if (index === -1) return;
    const newTabs = tabs.filter(t => t.id !== tabId);
    setTabs(newTabs);
    if (activeTabId === tabId) {
      const nextActiveTab = newTabs[index - 1] || newTabs[0];
      setActiveTabId(nextActiveTab.id);
    }
  };

  const handleCloseOtherTabs = (tabId: string) => {
    const newTabs = tabs.filter(t => t.id === 'query-editor' || t.id === tabId);
    setTabs(newTabs);
    const isStillOpen = newTabs.some(t => t.id === activeTabId);
    if (!isStillOpen) {
      setActiveTabId(tabId);
    }
  };

  const handleOpenForeignTable = (foreignSchema: string, foreignTable: string, foreignColumn: string, value: string) => {
    handleOpenTableTab(foreignSchema, foreignTable, {
      column: foreignColumn,
      operator: '=',
      value: value
    });
  };

  // UI states
  const [showModal, setShowModal] = useState(false);
  const [editingConn, setEditingConn] = useState<Connection | null>(null);
  const [testStatus, setTestStatus] = useState<{ success?: boolean; loading?: boolean; message?: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uiLoading, setUiLoading] = useState(false);

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    host: 'localhost',
    port: 55432,
    database: 'pgworkbench_agent_test',
    username: 'postgres',
    password: '',
    sslMode: 'disable' as Connection['sslMode']
  });

  // Load active connection and connections list on startup
  useEffect(() => {
    const savedActiveId = localStorage.getItem('pg-workbench-active-conn');
    if (savedActiveId) {
      setActiveConnId(savedActiveId);
    }
    fetchConnections();
    fetchHealth();
    fetchQueryHistory();
    fetchSavedQueries();
    fetchBookmarks();
    fetchAiConfig();
    
    // Poll API Health
    const interval = setInterval(fetchHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  // Fetch databases when active connection changes
  useEffect(() => {
    if (activeConnId) {
      fetchDatabases(activeConnId);
    } else {
      setDatabases([]);
      setSelectedDatabase('');
      setSchemas([]);
      setTablesBySchema({});
      setColumnsByTable({});
      setQueryResult(null);
    }
  }, [activeConnId]);

  const fetchAiConfig = async () => {
    try {
      const response = await fetch(`${API_BASE}/ai/config`);
      if (response.ok) {
        const data = await response.json();
        setAiConfig(data);
      }
    } catch (err) {
      console.error('Failed to load AI config:', err);
    }
  };

  const handleOpenSettingsModal = async () => {
    try {
      const response = await fetch(`${API_BASE}/settings/openrouter_config`);
      if (response.ok) {
        const data = await response.json();
        if (data.value) {
          setSettingsFormData({
            apiKey: data.value.apiKey || '',
            model: data.value.model || ''
          });
        } else {
          setSettingsFormData({
            apiKey: '',
            model: ''
          });
        }
      }
    } catch (err) {
      console.error('Failed to load openrouter settings:', err);
    }
    setShowSettingsModal(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch(`${API_BASE}/settings/openrouter_config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          value: {
            apiKey: settingsFormData.apiKey.trim(),
            model: settingsFormData.model.trim()
          }
        })
      });

      if (!response.ok) {
        throw new Error('Failed to save settings');
      }

      await fetchAiConfig();
      setShowSettingsModal(false);
    } catch (err: any) {
      alert(`Failed to save settings: ${err.message}`);
    }
  };

  const handleSendAiMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiInput.trim() || aiLoading || !activeConnId) return;

    const userPrompt = aiInput.trim();
    setAiInput('');
    setAiMessages(prev => [...prev, { role: 'user', content: userPrompt }]);
    setAiLoading(true);

    const activeTab = tabs.find(t => t.id === activeTabId);
    const selectedTable = activeTab && activeTab.type === 'table'
      ? { schema: activeTab.schemaName, name: activeTab.tableName }
      : null;

    try {
      const response = await fetch(`${API_BASE}/ai/generate-sql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectionId: activeConnId,
          database: selectedDatabase,
          prompt: userPrompt,
          history: aiMessages.map(msg => ({
            role: msg.role,
            content: msg.content,
            sql: msg.sql,
            explanation: msg.explanation,
            assumptions: msg.assumptions,
            safety_level: msg.safety_level,
            needs_clarification: msg.needs_clarification,
            clarifying_question: msg.clarifying_question,
            error: msg.error
          })),
          lastQuery: sql,
          lastError: queryResult?.error || undefined,
          selectedTable
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate SQL');
      }

      setAiMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          sql: data.sql,
          explanation: data.explanation,
          safety_level: data.safety_level,
          assumptions: data.assumptions,
          needs_clarification: data.needs_clarification,
          clarifying_question: data.clarifying_question,
          raw_response: data.raw_response
        }
      ]);
    } catch (err: any) {
      setAiMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          error: err.message || 'Failed to connect to AI service'
        }
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSuggestionClick = async (suggestion: string) => {
    if (aiLoading || !activeConnId) return;
    setAiInput('');
    setAiMessages(prev => [...prev, { role: 'user', content: suggestion }]);
    setAiLoading(true);

    const activeTab = tabs.find(t => t.id === activeTabId);
    const selectedTable = activeTab && activeTab.type === 'table'
      ? { schema: activeTab.schemaName, name: activeTab.tableName }
      : null;

    try {
      const response = await fetch(`${API_BASE}/ai/generate-sql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectionId: activeConnId,
          database: selectedDatabase,
          prompt: suggestion,
          history: aiMessages.map(msg => ({
            role: msg.role,
            content: msg.content,
            sql: msg.sql,
            explanation: msg.explanation,
            assumptions: msg.assumptions,
            safety_level: msg.safety_level,
            needs_clarification: msg.needs_clarification,
            clarifying_question: msg.clarifying_question,
            error: msg.error
          })),
          lastQuery: sql,
          lastError: queryResult?.error || undefined,
          selectedTable
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate SQL');
      }

      setAiMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          sql: data.sql,
          explanation: data.explanation,
          safety_level: data.safety_level,
          assumptions: data.assumptions,
          needs_clarification: data.needs_clarification,
          clarifying_question: data.clarifying_question,
          raw_response: data.raw_response
        }
      ]);
    } catch (err: any) {
      setAiMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          error: err.message || 'Failed to connect to AI service'
        }
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const fetchHealth = async () => {
    try {
      const response = await fetch(`${API_BASE}/health`);
      if (!response.ok) throw new Error();
      const data = await response.json();
      setHealth(data);
      setHealthError(null);
    } catch (err) {
      setHealthError('Failed to connect to backend API');
    }
  };

  const fetchConnections = async () => {
    setUiLoading(true);
    try {
      const response = await fetch(`${API_BASE}/connections`);
      if (!response.ok) throw new Error('Failed to load connections');
      const data = await response.json();
      setConnections(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setUiLoading(false);
    }
  };

  const fetchDatabases = async (connId: string) => {
    try {
      const response = await fetch(`${API_BASE}/connections/${connId}/databases`);
      if (!response.ok) throw new Error('Failed to load databases');
      const data = await response.json();
      setDatabases(data);
      const defaultDb = data.includes('postgres') ? 'postgres' : (data[0] || '');
      setSelectedDatabase(defaultDb);
      fetchSchemas(connId, defaultDb);
    } catch (err) {
      console.error('Failed to fetch databases:', err);
    }
  };

  const fetchSchemas = async (connId: string, databaseName?: string) => {
    setSchemaLoading(true);
    try {
      const dbParam = databaseName ? `?database=${encodeURIComponent(databaseName)}` : '';
      const response = await fetch(`${API_BASE}/connections/${connId}/schemas${dbParam}`);
      if (!response.ok) throw new Error('Failed to load schemas');
      const data = await response.json();
      setSchemas(data);
      
      // Auto expand public schema if available
      if (data.includes('public')) {
        setExpandedSchemas(prev => ({ ...prev, public: true }));
        fetchTables(connId, 'public', databaseName);
      } else if (data.length > 0) {
        setExpandedSchemas(prev => ({ ...prev, [data[0]]: true }));
        fetchTables(connId, data[0], databaseName);
      }
    } catch (err) {
      console.error('Failed to fetch schemas:', err);
    } finally {
      setSchemaLoading(false);
    }
  };

  const fetchTables = async (connId: string, schema: string, databaseName?: string) => {
    try {
      const dbParam = databaseName ? `?database=${encodeURIComponent(databaseName)}` : '';
      const response = await fetch(`${API_BASE}/connections/${connId}/schemas/${schema}/tables${dbParam}`);
      if (!response.ok) throw new Error('Failed to load tables');
      const data = await response.json();
      setTablesBySchema(prev => ({ ...prev, [schema]: data }));
    } catch (err) {
      console.error(`Failed to fetch tables for ${schema}:`, err);
    }
  };

  const fetchColumns = async (connId: string, schema: string, tableName: string, databaseName?: string) => {
    const key = `${schema}.${tableName}`;
    try {
      const dbParam = databaseName ? `?database=${encodeURIComponent(databaseName)}` : '';
      const response = await fetch(`${API_BASE}/connections/${connId}/schemas/${schema}/tables/${tableName}/columns${dbParam}`);
      if (!response.ok) throw new Error('Failed to load columns');
      const data = await response.json();
      setColumnsByTable(prev => ({ ...prev, [key]: data }));
    } catch (err) {
      console.error(`Failed to fetch columns for ${key}:`, err);
    }
  };

  const fetchQueryHistory = async () => {
    try {
      const response = await fetch(`${API_BASE}/query-history`);
      if (!response.ok) throw new Error('Failed to load history');
      const data = await response.json();
      setQueryHistory(data);
    } catch (err) {
      console.error('Failed to load query history:', err);
    }
  };

  const fetchSavedQueries = async () => {
    try {
      const response = await fetch(`${API_BASE}/saved-queries`);
      if (!response.ok) throw new Error('Failed to load saved queries');
      const data = await response.json();
      setSavedQueries(data);
    } catch (err) {
      console.error('Failed to load saved queries:', err);
    }
  };

  const fetchBookmarks = async () => {
    try {
      const response = await fetch(`${API_BASE}/bookmarks`);
      if (!response.ok) throw new Error('Failed to load bookmarks');
      const data = await response.json();
      setBookmarks(data);
    } catch (err) {
      console.error('Failed to load bookmarks:', err);
    }
  };

  const handleOpenSaveQueryModal = (query?: SavedQuery) => {
    if (query) {
      setEditingQuery(query);
      setQueryFormData({
        name: query.name,
        description: query.description || '',
        tags: query.tags.join(', ')
      });
    } else {
      setEditingQuery(null);
      setQueryFormData({
        name: '',
        description: '',
        tags: ''
      });
    }
    setShowSaveQueryModal(true);
  };

  const handleSaveQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryFormData.name.trim()) {
      alert('Query name is required');
      return;
    }

    const tagsArray = queryFormData.tags
      ? queryFormData.tags.split(',').map(t => t.trim()).filter(Boolean)
      : [];

    const payload = {
      name: queryFormData.name.trim(),
      description: queryFormData.description.trim() || null,
      sql: sql.trim(),
      tags: tagsArray,
      connectionId: activeConnId,
      isFavorite: editingQuery ? editingQuery.isFavorite : false
    };

    try {
      let response;
      if (editingQuery) {
        response = await fetch(`${API_BASE}/saved-queries/${editingQuery.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        response = await fetch(`${API_BASE}/saved-queries`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to save query');
      }

      await fetchSavedQueries();
      setShowSaveQueryModal(false);
      setEditingQuery(null);
    } catch (err: any) {
      alert(`Failed to save query: ${err.message}`);
    }
  };

  const handleToggleFavoriteQuery = async (query: SavedQuery, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const response = await fetch(`${API_BASE}/saved-queries/${query.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isFavorite: !query.isFavorite
        })
      });

      if (!response.ok) throw new Error('Failed to toggle favorite');
      await fetchSavedQueries();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteSavedQuery = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this saved query?')) return;
    try {
      const response = await fetch(`${API_BASE}/saved-queries/${id}`, {
        method: 'DELETE'
      });
      if (!response.ok) throw new Error('Failed to delete query');
      await fetchSavedQueries();
      await fetchBookmarks();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleToggleTableBookmark = async (schema: string, tableName: string, dbOverride?: string) => {
    if (!activeConnId) return;
    const dbName = dbOverride || selectedDatabase;
    
    const existing = bookmarks.find(
      b => b.type === 'table' && 
           b.connectionId === activeConnId && 
           b.databaseName === dbName &&
           b.schemaName === schema && 
           b.tableName === tableName
    );

    try {
      if (existing) {
        const response = await fetch(`${API_BASE}/bookmarks/${existing.id}`, {
          method: 'DELETE'
        });
        if (!response.ok) throw new Error('Failed to delete bookmark');
      } else {
        const label = schema === 'public' ? tableName : `${schema}.${tableName}`;
        const response = await fetch(`${API_BASE}/bookmarks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'table',
            label,
            connectionId: activeConnId,
            schemaName: schema,
            tableName,
            databaseName: dbName
          })
        });
        if (!response.ok) throw new Error('Failed to create bookmark');
      }
      await fetchBookmarks();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleToggleQueryBookmark = async (query: SavedQuery, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeConnId) return;

    const existing = bookmarks.find(
      b => b.type === 'query' && b.savedQueryId === query.id
    );

    try {
      if (existing) {
        const response = await fetch(`${API_BASE}/bookmarks/${existing.id}`, {
          method: 'DELETE'
        });
        if (!response.ok) throw new Error('Failed to delete bookmark');
      } else {
        const response = await fetch(`${API_BASE}/bookmarks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'query',
            label: query.name,
            connectionId: activeConnId,
            savedQueryId: query.id
          })
        });
        if (!response.ok) throw new Error('Failed to create bookmark');
      }
      await fetchBookmarks();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleRunQuery = async () => {
    if (!activeConnId || !sql.trim()) return;
    setQueryExecuting(true);
    setActiveTab('results');
    setQueryResult(null);

    try {
      const response = await fetch(`${API_BASE}/connections/${activeConnId}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql, database: selectedDatabase }),
      });
      
      const data = await response.json();
      setQueryResult(data);
      fetchQueryHistory();
    } catch (err: any) {
      setQueryResult({
        rows: [],
        fields: [],
        rowCount: 0,
        durationMs: 0,
        error: err.message || 'Failed to connect to API server'
      });
    } finally {
      setQueryExecuting(false);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingConn(null);
    setFormData({
      name: '',
      host: 'localhost',
      port: 55432,
      database: 'postgres',
      username: 'postgres',
      password: '',
      sslMode: 'disable'
    });
    setTestStatus(null);
    setSubmitError(null);
    setShowModal(true);
  };

  const handleOpenEditModal = (conn: Connection) => {
    setEditingConn(conn);
    setFormData({
      name: conn.name,
      host: conn.host,
      port: conn.port,
      database: conn.database || 'postgres',
      username: conn.username,
      password: '',
      sslMode: conn.sslMode
    });
    setTestStatus(null);
    setSubmitError(null);
    setShowModal(true);
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'port' ? parseInt(value) || 0 : value
    }));
  };

  const handleTestConnection = async (e: React.MouseEvent) => {
    e.preventDefault();
    setTestStatus({ loading: true });
    
    try {
      const body = {
        host: formData.host,
        port: formData.port,
        database: formData.database,
        username: formData.username,
        password: formData.password,
        sslMode: formData.sslMode
      };
      
      const url = editingConn 
        ? `${API_BASE}/connections/${editingConn.id}/test`
        : `${API_BASE}/connections/test`;

      const testBody = editingConn && !formData.password ? {} : body;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testBody)
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setTestStatus({ success: true, message: data.message });
      } else {
        setTestStatus({ success: false, message: data.error || 'Connection failed' });
      }
    } catch (err: any) {
      setTestStatus({ success: false, message: err.message || 'Network error' });
    }
  };

  const handleTestSavedConnection = async (connId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConnections(prev => prev.map(c => c.id === connId ? { ...c, isTesting: true } as any : c));
    try {
      const response = await fetch(`${API_BASE}/connections/${connId}/test`, { method: 'POST' });
      const data = await response.json();
      if (response.ok && data.success) {
        alert(`Connection test to "${connections.find(c => c.id === connId)?.name}" succeeded!`);
      } else {
        alert(`Connection test failed: ${data.error}`);
      }
    } catch (err: any) {
      alert(`Test failed: ${err.message}`);
    } finally {
      setConnections(prev => prev.map(c => c.id === connId ? { ...c, isTesting: false } as any : c));
    }
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!formData.name.trim()) return setSubmitError('Connection Name is required');
    if (!formData.host.trim()) return setSubmitError('Host is required');
    if (!formData.username.trim()) return setSubmitError('Username is required');

    const method = editingConn ? 'PUT' : 'POST';
    const url = editingConn ? `${API_BASE}/connections/${editingConn.id}` : `${API_BASE}/connections`;
    
    const payload: any = { ...formData };
    if (editingConn && !formData.password) {
      delete payload.password;
    }

    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || data.errors?.join(', ') || 'Failed to save connection');
      }

      await fetchConnections();
      
      if (!editingConn && connections.length === 0) {
        handleSelectConnection(data.id);
      }

      setShowModal(false);
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to save');
    }
  };

  const handleDeleteConnection = async (connId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this connection?')) return;

    try {
      const response = await fetch(`${API_BASE}/connections/${connId}`, {
        method: 'DELETE'
      });

      if (!response.ok) throw new Error('Delete failed');

      if (activeConnId === connId) {
        localStorage.removeItem('pg-workbench-active-conn');
        setActiveConnId(null);
      }

      await fetchConnections();
    } catch (err: any) {
      alert(`Delete failed: ${err.message}`);
    }
  };

  const handleSelectConnection = (connId: string) => {
    setActiveConnId(connId);
    localStorage.setItem('pg-workbench-active-conn', connId);
    // Reset tabs on connection switch
    setTabs([{ id: 'query-editor', title: 'SQL Editor', type: 'query' }]);
    setActiveTabId('query-editor');
    setSelectedRow(null);
  };

  const activeConnection = connections.find(c => c.id === activeConnId);

  return (
    <div className="h-screen overflow-hidden bg-[#070a13] bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-indigo-950/20 via-[#070a13] to-[#070a13] text-slate-100 flex flex-col font-sans">
      
      {/* Header */}
      <header className="border-b border-slate-800/50 bg-[#080d1a]/70 backdrop-blur-md sticky top-0 z-40 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Database className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
              pg-workbench
            </h1>
            <span className="text-[9px] text-indigo-400 font-mono tracking-wider">MVP ENVIRONMENT</span>
          </div>
        </div>
        
        {/* Active connection display */}
        <div className="flex items-center gap-4">
          {healthError ? (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-950/20 border border-red-900/30 text-xs text-red-400 font-mono">
              <AlertCircle className="h-3 w-3" /> API Offline
            </div>
          ) : health ? (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800/80 text-xs font-mono text-indigo-400" title={health.service}>
              <Server className="h-3 w-3" /> API Online
            </div>
          ) : null}

          {activeConnection ? (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800/80 text-xs font-mono text-emerald-400 shadow-sm shadow-emerald-500/5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Active: {activeConnection.name} ({selectedDatabase || 'postgres'})
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800/80 text-xs font-mono text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400"></span>
              No Connection Selected
            </div>
          )}
          
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800/80 text-xs font-mono">
            <span className="h-1.5 w-1.5 rounded-full bg-green-400"></span>
            LOCAL-FIRST
          </div>

          <button
            onClick={handleOpenSettingsModal}
            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-lg flex items-center gap-1.5 text-xs font-semibold border border-slate-800 bg-[#0e1424]/40 transition-all active:scale-95 shadow-sm shadow-indigo-500/5 cursor-pointer"
            title="Configure OpenRouter settings"
          >
            <Settings className="h-3.5 w-3.5" />
            Settings
          </button>
        </div>
      </header>

      {/* Workspace Area */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        
        {/* Sidebar: Connections & Introspection Panel */}
        <aside className="w-full lg:w-80 border-r border-slate-900/80 bg-[#080d1a]/40 p-4 flex flex-col gap-4 min-h-0 shrink-0 overflow-y-auto">
          {/* Connections Header */}
          <div className="space-y-3">
            <div 
              onClick={() => setConnectionsCollapsed(!connectionsCollapsed)}
              className="flex items-center justify-between cursor-pointer select-none group/conn-header"
            >
              <h2 className="text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center gap-1.5 hover:text-slate-350 transition-colors">
                <span className={`text-[9px] text-slate-500 transform transition-transform duration-100 w-2.5 text-center ${!connectionsCollapsed ? 'rotate-90' : ''}`}>
                  ▶
                </span>
                Connections
              </h2>
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenCreateModal();
                }}
                className="p-1 bg-indigo-600/90 hover:bg-indigo-600 active:scale-95 text-white rounded-lg flex items-center justify-center shadow transition-all shrink-0"
                title="Add Connection"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Connection List */}
            {!connectionsCollapsed && (
              <div className="max-h-[220px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {uiLoading ? (
                <div className="text-center py-4 text-slate-500">
                  <RefreshCw className="h-4 w-4 mx-auto mb-1 text-indigo-400 animate-spin" />
                  <p className="text-[10px]">Loading...</p>
                </div>
              ) : connections.length === 0 ? (
                <div className="text-center py-4 rounded-xl border border-dashed border-slate-800/60 text-slate-500">
                  <p className="text-[10px]">No saved connections.</p>
                  <button
                    onClick={handleOpenCreateModal}
                    className="mt-1 text-[10px] font-bold text-indigo-400 hover:text-indigo-300"
                  >
                    Add Now
                  </button>
                </div>
              ) : (
                connections.map(conn => {
                  const isActive = conn.id === activeConnId;
                  const isTesting = (conn as any).isTesting;
                  
                  return (
                    <div 
                      key={conn.id}
                      onClick={() => handleSelectConnection(conn.id)}
                      className={`group relative overflow-hidden rounded-xl border px-3 py-2 transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                        isActive 
                          ? 'border-indigo-500/40 bg-indigo-950/10' 
                          : 'border-slate-800/60 hover:border-slate-700/60 bg-slate-950/20'
                      }`}
                    >
                      {isActive && (
                        <div className="absolute top-0 left-0 w-0.5 h-full bg-indigo-500"></div>
                      )}
                      
                      <div className="flex items-start justify-between">
                        <div className="flex gap-2">
                          <Database className={`h-4 w-4 mt-0.5 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                          <div className="min-w-0">
                            <h4 className="text-xs font-semibold text-slate-200 group-hover:text-white transition-colors truncate max-w-[140px]">
                              {conn.name}
                            </h4>
                            <p className="text-[9px] text-slate-500 font-mono">
                              {conn.host}:{conn.port}
                            </p>
                          </div>
                        </div>
                        
                        <span className={`text-[8px] font-mono px-1.5 py-0.2 rounded-full ${
                          isActive 
                            ? 'bg-indigo-500/10 text-indigo-400' 
                            : 'bg-slate-900 text-slate-500'
                        }`}>
                          {conn.sslMode !== 'disable' ? 'SSL' : 'TCP'}
                        </span>
                      </div>

                      <div className="flex items-center justify-end border-t border-slate-900/40 pt-1.5 mt-0.5">
                        
                        <div className="flex items-center gap-1 opacity-20 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => handleTestSavedConnection(conn.id, e)}
                            disabled={isTesting}
                            className="p-0.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded border border-slate-800"
                            title="Test"
                          >
                            <RefreshCw className={`h-2.5 w-2.5 ${isTesting ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditModal(conn);
                            }}
                            className="p-0.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded border border-slate-800"
                            title="Edit"
                          >
                            <Edit3 className="h-2.5 w-2.5" />
                          </button>
                          <button
                            onClick={(e) => handleDeleteConnection(conn.id, e)}
                            className="p-0.5 bg-slate-900 hover:bg-red-950 hover:text-red-400 text-slate-400 rounded border border-slate-800"
                            title="Delete"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            )}
          </div>

          {/* Bookmarks Section */}
          {activeConnId && bookmarks.length > 0 && (() => {
            const connBookmarks = bookmarks.filter(b => b.connectionId === activeConnId);
            if (connBookmarks.length === 0) return null;
            
            // Group bookmarks by database name
            const groupedBookmarks: Record<string, BookmarkType[]> = {};
            connBookmarks.forEach(b => {
              const dbName = b.databaseName || activeConnection?.database || 'postgres';
              if (!groupedBookmarks[dbName]) {
                groupedBookmarks[dbName] = [];
              }
              groupedBookmarks[dbName].push(b);
            });

            return (
              <div className="border-t border-slate-800/60 pt-3 shrink-0">
                <div 
                  onClick={() => setBookmarksCollapsed(!bookmarksCollapsed)}
                  className="flex items-center justify-between mb-2 cursor-pointer select-none"
                >
                  <h3 className="text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center gap-1.5 hover:text-slate-350 transition-colors">
                    <span className={`text-[9px] text-slate-500 transform transition-transform duration-100 w-2.5 text-center ${!bookmarksCollapsed ? 'rotate-90' : ''}`}>
                      ▶
                    </span>
                    <Bookmark className="h-3.5 w-3.5 text-indigo-400" /> Bookmarks
                  </h3>
                </div>
                
                {!bookmarksCollapsed && (
                  <div className="space-y-1.5 max-h-[200px] overflow-y-auto custom-scrollbar text-xs font-mono select-none mb-3 pr-1">
                    {Object.entries(groupedBookmarks).map(([dbName, dbBookmarks]) => {
                      const isDbExpanded = expandedBookmarkDbs[dbName] !== false;
                      const firstBookmark = dbBookmarks[0];
                      const conn = firstBookmark ? connections.find(c => c.id === firstBookmark.connectionId) : null;
                      const connName = conn ? conn.name : '';
                      return (
                        <div key={dbName} className="space-y-0.5">
                          {/* Database Node */}
                          <div 
                            onClick={() => {
                              setExpandedBookmarkDbs(prev => ({
                                ...prev,
                                [dbName]: !prev[dbName]
                              }));
                            }}
                            className="flex items-center gap-1.5 py-1 px-1.5 hover:bg-slate-900/60 rounded-lg cursor-pointer text-indigo-300 hover:text-indigo-200 transition-colors"
                          >
                            <span className={`text-[10px] text-slate-500 transform transition-transform duration-100 w-2.5 text-center ${isDbExpanded ? 'rotate-90' : ''}`}>
                              ▶
                            </span>
                            <div className="flex items-baseline gap-1.5 truncate">
                              <span className="font-semibold truncate">{dbName}</span>
                              {connName && (
                                <span className="text-[9px] text-indigo-400/70 font-normal shrink-0 font-sans" title={`Connection: ${connName}`}>
                                  ({connName})
                                </span>
                              )}
                            </div>
                          </div>
                          
                          {/* Bookmarks List in Database */}
                          {isDbExpanded && (
                            <div className="pl-3.5 border-l border-slate-800/80 ml-2 space-y-0.5">
                              {dbBookmarks.map(b => {
                                const isTable = b.type === 'table';
                                return (
                                  <div 
                                    key={b.id}
                                    onClick={() => {
                                      if (isTable) {
                                        handleOpenTableTab(b.schemaName!, b.tableName!, undefined, b.databaseName || undefined);
                                      } else {
                                        const q = savedQueries.find(sq => sq.id === b.savedQueryId);
                                        if (q) {
                                          setSql(q.sql);
                                          setActiveTabId('query-editor');
                                        }
                                      }
                                    }}
                                    className="flex items-center justify-between py-1 px-1.5 hover:bg-slate-900/60 rounded-lg cursor-pointer text-slate-350 hover:text-white transition-colors animate-fade-in"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {isTable ? (
                                        <span className="text-blue-400 text-[10px]" title="Table Bookmark">📁</span>
                                      ) : (
                                        <span className="text-amber-400 text-[10px]" title="Query Bookmark">⚡</span>
                                      )}
                                      <div className="flex flex-col min-w-0">
                                        <span className="truncate font-semibold text-slate-300 group-hover:text-white" title={b.label}>{b.label}</span>
                                      </div>
                                    </div>
                                    <button
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        try {
                                          const response = await fetch(`${API_BASE}/bookmarks/${b.id}`, { method: 'DELETE' });
                                          if (!response.ok) throw new Error();
                                          await fetchBookmarks();
                                        } catch (err) {
                                          alert('Failed to remove bookmark');
                                        }
                                      }}
                                      className="p-0.5 text-slate-500 hover:text-red-400 rounded hover:bg-slate-955 shrink-0"
                                      title="Remove bookmark"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Schema Explorer */}
          {activeConnId && (
            <div className="border-t border-slate-800/60 pt-3 flex-1 flex flex-col min-h-0 overflow-hidden animate-fade-in">
              <div 
                onClick={() => setSchemaExplorerCollapsed(!schemaExplorerCollapsed)}
                className="flex items-center justify-between mb-2 cursor-pointer select-none"
              >
                <h3 className="text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center gap-1.5 hover:text-slate-350 transition-colors">
                  <span className={`text-[9px] text-slate-500 transform transition-transform duration-100 w-2.5 text-center ${!schemaExplorerCollapsed ? 'rotate-90' : ''}`}>
                    ▶
                  </span>
                  <LayoutGrid className="h-3.5 w-3.5 text-indigo-400" /> Schema Explorer
                </h3>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    if (selectedDatabase) {
                      fetchSchemas(activeConnId, selectedDatabase);
                    } else {
                      fetchDatabases(activeConnId);
                    }
                  }}
                  disabled={schemaLoading}
                  className="p-1 text-slate-500 hover:text-slate-300 rounded hover:bg-slate-900 shrink-0"
                  title="Refresh Explorer"
                >
                  <RefreshCw className={`h-3 w-3 ${schemaLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {!schemaExplorerCollapsed && (
                <>

              {/* Database selection dropdown */}
              {databases.length > 0 && (
                <div className="mb-2 shrink-0">
                  <select
                    value={selectedDatabase}
                    onChange={(e) => handleDatabaseChange(e.target.value)}
                    className="w-full bg-slate-900/60 border border-slate-800/80 focus:border-indigo-500/80 text-xs rounded-lg py-1.5 px-2.5 focus:outline-none text-indigo-300 transition-all font-mono"
                  >
                    {databases.map(dbName => (
                      <option key={dbName} value={dbName} className="bg-[#070b13] text-slate-200">
                        {dbName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Filter tables text box */}
              <div className="mb-3 shrink-0">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Filter tables..."
                    value={tableFilterQuery}
                    onChange={(e) => setTableFilterQuery(e.target.value)}
                    className="w-full bg-slate-900/40 border border-slate-800/80 focus:border-indigo-500/80 text-[11px] rounded-lg py-1.5 pl-7 pr-6 text-slate-200 focus:outline-none transition-all font-mono"
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-xs pointer-events-none">🔍</span>
                  {tableFilterQuery && (
                    <button
                      onClick={() => setTableFilterQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-[10px]"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
              
              {schemaLoading && schemas.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">
                  <RefreshCw className="h-4 w-4 mx-auto mb-1 animate-spin text-slate-600" />
                  Loading database structure...
                </div>
              ) : schemas.length === 0 ? (
                <div className="text-center py-4 text-xs text-slate-500 italic">No schemas found</div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-1.5 text-xs font-mono select-none pr-1 custom-scrollbar">
                  {schemas.map(schema => {
                    const isSchemaExpanded = !!expandedSchemas[schema];
                    const tables = tablesBySchema[schema] || [];
                    
                    const filteredTables = tables.filter(table =>
                      table.name.toLowerCase().includes(tableFilterQuery.toLowerCase())
                    );
                    
                    return (
                      <div key={schema} className="space-y-0.5">
                        {/* Schema Node */}
                        <div 
                          onClick={() => {
                            setExpandedSchemas(prev => {
                              const next = { ...prev, [schema]: !prev[schema] };
                              if (next[schema] && !tablesBySchema[schema]) {
                                fetchTables(activeConnId, schema, selectedDatabase);
                              }
                              return next;
                            });
                          }}
                          className="flex items-center gap-1.5 py-1 px-1.5 hover:bg-slate-900/60 rounded-lg cursor-pointer text-indigo-300 hover:text-indigo-200 transition-colors"
                        >
                          <span className={`text-[10px] text-slate-500 transform transition-transform duration-100 w-2.5 text-center ${isSchemaExpanded ? 'rotate-90' : ''}`}>
                            ▶
                          </span>
                          <span className="font-semibold">{schema}</span>
                        </div>
                        
                        {/* Tables List */}
                        {isSchemaExpanded && (
                          <div className="pl-3.5 border-l border-slate-800/80 ml-2 space-y-0.5">
                            {filteredTables.length === 0 ? (
                              <div className="text-[10px] text-slate-600 italic py-0.5 px-2">
                                {tables.length === 0 ? 'No tables' : 'No matching tables'}
                              </div>
                            ) : (
                              filteredTables.map(table => {
                                const key = `${schema}.${table.name}`;
                                const isTableExpanded = !!expandedTables[key];
                                const columns = columnsByTable[key] || [];
                                
                                return (
                                  <div key={table.name} className="space-y-0.5">
                                    {/* Table Node */}
                                    <div className="flex items-center justify-between py-0.5 px-1.5 hover:bg-slate-955/60 rounded cursor-pointer text-slate-350 hover:text-slate-100 group/table-node animate-fade-in">
                                      <div 
                                        onClick={() => handleOpenTableTab(schema, table.name, undefined, selectedDatabase)}
                                        className="flex-1 flex items-center gap-1.5 truncate"
                                      >
                                        <span className="truncate text-indigo-100 hover:text-white" title={table.name}>{table.name}</span>
                                      </div>
                                      
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setExpandedTables(prev => {
                                            const next = { ...prev, [key]: !prev[key] };
                                            if (next[key] && !columnsByTable[key]) {
                                              fetchColumns(activeConnId, schema, table.name, selectedDatabase);
                                            }
                                            return next;
                                          });
                                        }}
                                        className="p-0.5 text-slate-500 hover:text-slate-300 shrink-0"
                                        title="Show Columns"
                                      >
                                        <span className={`text-[8px] block transform transition-transform duration-100 w-2.5 text-center ${isTableExpanded ? 'rotate-90' : ''}`}>
                                          ▶
                                        </span>
                                      </button>
                                    </div>
                                    
                                    {/* Columns List */}
                                    {isTableExpanded && (
                                      <div className="pl-3.5 border-l border-slate-800/40 ml-1.5 space-y-0.5">
                                        {columns.length === 0 ? (
                                          <div className="text-[9px] text-slate-600 italic py-0.5">Loading...</div>
                                        ) : (
                                          columns.map(col => (
                                            <div 
                                              key={col.name} 
                                              className="flex items-center justify-between py-0.5 px-1 hover:bg-slate-900/30 rounded text-slate-400 group text-[11px]"
                                            >
                                              <span className="truncate mr-1 flex items-center gap-0.5">
                                                {col.isPrimaryKey && <span className="text-amber-400 text-[9px] scale-90" title="Primary Key">🔑</span>}
                                                {col.isForeignKey && <span className="text-blue-400 text-[9px] scale-90" title="Foreign Key">🔗</span>}
                                                <span className="group-hover:text-slate-200 truncate" title={col.name}>{col.name}</span>
                                              </span>
                                              <span className="text-[9px] text-slate-600 font-normal shrink-0" title={col.dataType}>
                                                {col.udtName}
                                              </span>
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              </>
              )}
            </div>
          )}
        </aside>

        {/* Main SQL Editor Workspace */}
        <main className="flex-1 flex flex-col min-h-0 bg-[#06080e] overflow-hidden">
          {activeConnection ? (
            <div className="flex-1 flex flex-col min-h-0">
              
              {/* Tabs Bar */}
              <div className="flex items-center bg-[#070b13] border-b border-slate-900/60 px-4 shrink-0 overflow-x-auto gap-0.5 select-none custom-scrollbar py-0.5">
                {tabs.map(tab => (
                  <div 
                    key={tab.id}
                    onClick={() => {
                      setActiveTabId(tab.id);
                      setSelectedRow(null); // Clear active row selections when switching tabs
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setTabContextMenu({
                        tabId: tab.id,
                        x: e.clientX,
                        y: e.clientY
                      });
                    }}
                    className={`flex items-center gap-2 px-4 py-2.5 text-xs font-mono border-t-2 border-r border-slate-900/60 cursor-pointer select-none transition-all ${
                      activeTabId === tab.id
                        ? 'border-t-indigo-500 bg-[#06080e] text-white font-bold'
                        : 'border-t-transparent bg-slate-950/20 text-slate-500 hover:text-slate-350'
                    }`}
                  >
                    <span>{tab.title}</span>
                    {tab.id !== 'query-editor' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCloseTab(tab.id);
                        }}
                        className="p-0.5 rounded hover:bg-slate-800 text-slate-600 hover:text-slate-300 transition-colors"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Workspace Container */}
              <div className="flex-1 flex min-h-0 relative overflow-hidden">
                
                {/* SQL Editor Tab View */}
                <div className={`flex-1 flex min-h-0 min-w-0 ${activeTabId === 'query-editor' ? '' : 'hidden'}`}>
                  {/* Left Column: Editor & Results */}
                  <div className="flex-1 flex flex-col min-h-0 min-w-0 border-r border-slate-900">
                    {/* Toolbar */}
                  <div className="px-4 py-2 border-b border-slate-900 bg-[#080c16]/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <Terminal className="h-4 w-4 text-indigo-400" />
                        <span className="text-xs font-bold text-slate-300">SQL Editor</span>
                      </div>
                      
                      {/* Examples Template Dropdown */}
                      <select 
                        onChange={(e) => {
                          if (e.target.value) {
                            setSql(e.target.value);
                            e.target.value = ''; // Reset select
                          }
                        }}
                        className="bg-slate-900 text-xs text-slate-300 border border-slate-800 rounded px-2.5 py-1 focus:outline-none focus:border-indigo-500/50 cursor-pointer"
                      >
                        <option value="">-- Load Example Query --</option>
                        {QUERY_TEMPLATES.map((t, idx) => (
                          <option key={idx} value={t.sql}>{t.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowAiPanel(prev => !prev)}
                        className={`px-3 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 ${
                          showAiPanel 
                            ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-300'
                            : 'bg-[#0e1424] border-slate-800 text-slate-350 hover:bg-slate-800'
                        }`}
                        title="Toggle AI SQL Assistant"
                      >
                        <Sparkles className={`h-3.5 w-3.5 ${showAiPanel ? 'text-indigo-400 animate-pulse' : 'text-slate-400'}`} />
                        AI Assistant
                      </button>
                      <button
                        onClick={() => setSql('')}
                        className="px-2.5 py-1 text-slate-400 hover:text-slate-200 hover:bg-slate-900 rounded border border-transparent text-xs font-semibold transition-all"
                      >
                        Clear
                      </button>
                      <button
                        onClick={() => setSql(formatSqlText(sql))}
                        disabled={!sql.trim()}
                        className="px-2.5 py-1 text-slate-400 hover:text-slate-200 hover:bg-slate-900 disabled:opacity-30 rounded border border-transparent text-xs font-semibold transition-all"
                        title="Format SQL query (splits into multiple lines)"
                      >
                        Format
                      </button>
                      <button
                        onClick={() => handleOpenSaveQueryModal()}
                        disabled={!sql.trim()}
                        className="px-3 py-1 bg-[#0e1424] hover:bg-slate-800 disabled:opacity-50 text-slate-300 rounded-lg border border-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
                        title="Save current SQL query"
                      >
                        <Star className="h-3.5 w-3.5 text-amber-400" />
                        Save Query
                      </button>
                      <button
                        onClick={handleRunQuery}
                        disabled={queryExecuting || !sql.trim()}
                        className="px-4 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/10"
                        title="Execute SQL (Cmd+Enter)"
                      >
                        {queryExecuting ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3 fill-white" />
                        )}
                        Run Query
                      </button>
                    </div>
                  </div>

                  {/* Code Editor Pane (Takes about 40% height) */}
                  <div className="h-[300px] lg:h-[320px] shrink-0 border-b border-slate-900 overflow-y-auto">
                    <CodeMirror
                      value={sql}
                      height="100%"
                      theme="dark"
                      extensions={[sqlLanguage()]}
                      onChange={(val) => setSql(val)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault();
                          handleRunQuery();
                        }
                      }}
                      className="text-sm font-mono h-full"
                    />
                  </div>

                  {/* Results & History Panel (Tabs) */}
                  <div className="flex-1 flex flex-col min-h-0 bg-[#05070c]">
                    {/* Tabs Selector */}
                    <div className="px-4 border-b border-slate-900 bg-[#070b13]/80 flex items-center justify-between shrink-0">
                      <div className="flex gap-4">
                        <button
                          onClick={() => setActiveTab('results')}
                          className={`py-2 text-xs font-bold border-b-2 px-1 transition-all ${
                            activeTab === 'results' 
                              ? 'border-indigo-500 text-white' 
                              : 'border-transparent text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Results
                        </button>
                        <button
                          onClick={() => {
                            setActiveTab('history');
                            fetchQueryHistory();
                          }}
                          className={`py-2 text-xs font-bold border-b-2 px-1 transition-all flex items-center gap-1.5 ${
                            activeTab === 'history' 
                              ? 'border-indigo-500 text-white' 
                              : 'border-transparent text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <History className="h-3.5 w-3.5" /> History
                        </button>
                        <button
                          onClick={() => {
                            setActiveTab('saved-queries');
                            fetchSavedQueries();
                          }}
                          className={`py-2 text-xs font-bold border-b-2 px-1 transition-all flex items-center gap-1.5 ${
                            activeTab === 'saved-queries' 
                              ? 'border-indigo-500 text-white' 
                              : 'border-transparent text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5 text-indigo-400" /> Saved Queries
                        </button>
                      </div>

                      {/* Quick stats on right of tab bar */}
                      {activeTab === 'results' && queryResult && !queryResult.error && (
                        <div className="text-[10px] font-mono text-slate-500 flex gap-4">
                          <span>Rows: <strong className="text-slate-300 font-semibold">{queryResult.rowCount}</strong></span>
                          <span>Time: <strong className="text-slate-300 font-semibold">{queryResult.durationMs}ms</strong></span>
                        </div>
                      )}
                    </div>

                    {/* Tab content area */}
                    <div className="flex-1 overflow-auto min-h-0 relative">
                      {activeTab === 'results' ? (
                        queryExecuting ? (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#05070c]/50 backdrop-blur-sm z-10">
                            <RefreshCw className="h-8 w-8 text-indigo-400 animate-spin mb-2" />
                            <p className="text-xs text-indigo-300 font-mono">Running transaction queries...</p>
                          </div>
                        ) : queryResult ? (
                          queryResult.error ? (
                            <div className="p-5">
                              <div className="rounded-xl border border-red-900/30 bg-red-950/20 p-4 text-xs font-mono text-red-400 space-y-2 max-w-3xl">
                                <div className="flex items-center gap-2 font-semibold">
                                  <AlertCircle className="h-4.5 w-4.5" />
                                  <span>Database query error:</span>
                                </div>
                                <pre className="whitespace-pre-wrap pl-6 text-red-300 leading-relaxed font-sans">{queryResult.error}</pre>
                              </div>
                            </div>
                          ) : queryResult.rows.length === 0 ? (
                            <div className="h-full flex items-center justify-center p-6 text-center text-slate-500 font-mono text-xs">
                              <CheckCircle2 className="h-5 w-5 text-emerald-400 mx-auto mb-1.5" />
                              Query completed successfully. No rows returned.
                            </div>
                          ) : (
                            // Results Table Grid
                            <div className="h-full w-full overflow-auto p-1 custom-scrollbar">
                              <table className="min-w-full text-left border-collapse text-xs font-mono select-text relative">
                                <thead>
                                  <tr className="border-b border-slate-800 bg-[#080d17] sticky top-0 z-10">
                                    <th className="py-2.5 px-3 text-slate-500 font-bold border-r border-slate-900/60 w-12 text-center whitespace-nowrap">#</th>
                                    {queryResult.fields.map((field, idx) => (
                                      <th key={idx} className="py-2.5 px-3 text-slate-300 font-bold border-r border-slate-900/60 font-semibold whitespace-nowrap">
                                        {field.name}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {queryResult.rows.map((row, rowIdx) => (
                                    <tr 
                                      key={rowIdx} 
                                      onClick={() => setSelectedRow(row)}
                                      className="border-b border-slate-900/40 hover:bg-slate-900/30 transition-colors cursor-pointer"
                                    >
                                      <td className="py-2 px-3 text-slate-600 text-center border-r border-slate-900/20 select-none bg-slate-950/20">
                                        {rowIdx + 1}
                                      </td>
                                      {queryResult.fields.map((field, colIdx) => {
                                        const val = row[field.name];
                                        let displayVal = '';
                                        if (val === null) displayVal = 'NULL';
                                        else if (typeof val === 'object') displayVal = JSON.stringify(val);
                                        else displayVal = String(val);
                                        
                                        const isNull = val === null;
                                        
                                        return (
                                          <td key={colIdx} className="py-2 px-3 border-r border-slate-900/20 max-w-sm truncate whitespace-nowrap">
                                            <span className={isNull ? 'text-slate-600 italic font-semibold' : 'text-slate-300'} title={displayVal}>
                                              {displayVal}
                                            </span>
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-500 space-y-2">
                            <Terminal className="h-8 w-8 text-slate-600" />
                            <div className="space-y-1">
                              <h4 className="text-xs font-bold text-slate-400">Ready to execute</h4>
                              <p className="text-[11px] max-w-xs leading-normal">
                                Enter a query in the editor and click Run, or select one of the templates above.
                              </p>
                            </div>
                          </div>
                        )
                      ) : activeTab === 'history' ? (
                        // Query History Panel
                        <div className="p-4 space-y-2 font-mono text-xs max-w-5xl">
                          <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Recent Executions</h3>
                          {queryHistory.length === 0 ? (
                            <div className="text-center py-8 text-slate-600 italic">No query history records found.</div>
                          ) : (
                            <div className="space-y-2">
                              {queryHistory.map((h) => {
                                const isErr = h.status === 'error';
                                return (
                                  <div 
                                    key={h.id}
                                    onClick={() => setSql(h.sql)}
                                    className="group p-3 rounded-xl border border-slate-900/60 bg-slate-950/20 hover:border-slate-800 hover:bg-slate-900/20 cursor-pointer transition-all flex items-start justify-between gap-4"
                                    title="Click to copy SQL query into editor"
                                  >
                                    <div className="space-y-1.5 min-w-0 flex-1">
                                      <pre className="text-slate-300 font-mono text-[11px] truncate max-w-2xl bg-slate-900/30 p-1.5 rounded-lg border border-slate-900">{h.sql}</pre>
                                      <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500 font-mono">
                                        <span className="flex items-center gap-1">
                                          <FileText className="h-3 w-3" />
                                          {new Date(h.createdAt).toLocaleTimeString()}
                                        </span>
                                        {h.durationMs !== null && (
                                          <span>Duration: {h.durationMs}ms</span>
                                        )}
                                        {h.rowCount !== null && (
                                          <span>Rows: {h.rowCount}</span>
                                        )}
                                      </div>
                                    </div>
                                    <span className={`shrink-0 px-2 py-0.5 rounded text-[9px] font-bold ${
                                      isErr 
                                        ? 'bg-red-950/30 text-red-400 border border-red-900/20' 
                                        : 'bg-emerald-950/30 text-emerald-400 border border-emerald-900/20'
                                    }`}>
                                      {h.status.toUpperCase()}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-4 space-y-2 font-mono text-xs max-w-5xl">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Saved Queries</h3>
                          </div>
                          {savedQueries.length === 0 ? (
                            <div className="text-center py-8 text-slate-600 italic">No saved queries found. Use "Save Query" to save one.</div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {savedQueries.map((q) => {
                                const isBookmarked = bookmarks.some(b => b.type === 'query' && b.savedQueryId === q.id);
                                return (
                                  <div 
                                    key={q.id}
                                    onClick={() => setSql(q.sql)}
                                    className="group p-3 rounded-xl border border-slate-900/60 bg-slate-950/20 hover:border-slate-800 hover:bg-slate-900/20 cursor-pointer transition-all flex flex-col justify-between gap-3 relative"
                                    title="Click to copy SQL query into editor"
                                  >
                                    <div className="space-y-1.5">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                          <h4 className="text-xs font-bold text-slate-200 truncate group-hover:text-indigo-300 transition-colors">
                                            {q.name}
                                          </h4>
                                          {q.description && (
                                            <p className="text-[10px] text-slate-500 truncate mt-0.5 font-sans leading-normal">{q.description}</p>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            onClick={(e) => handleToggleFavoriteQuery(q, e)}
                                            className="p-1 text-slate-500 hover:text-amber-400 rounded hover:bg-slate-900 transition-colors"
                                            title={q.isFavorite ? 'Unfavorite' : 'Favorite'}
                                          >
                                            <Star className={`h-3.5 w-3.5 ${q.isFavorite ? 'text-amber-400 fill-amber-400' : ''}`} />
                                          </button>
                                          <button
                                            onClick={(e) => handleToggleQueryBookmark(q, e)}
                                            className="p-1 text-slate-500 hover:text-indigo-400 rounded hover:bg-slate-900 transition-colors"
                                            title={isBookmarked ? 'Remove Bookmark' : 'Add Bookmark'}
                                          >
                                            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'text-indigo-400 fill-indigo-400' : ''}`} />
                                          </button>
                                        </div>
                                      </div>
                                      
                                      <pre className="text-slate-350 font-mono text-[10px] truncate max-w-full bg-slate-900/30 p-1.5 rounded border border-slate-900/60">{q.sql}</pre>
                                      
                                      {q.tags && q.tags.length > 0 && (
                                        <div className="flex flex-wrap gap-1 mt-1">
                                          {q.tags.map(tag => (
                                            <span key={tag} className="text-[8px] bg-slate-900/80 text-slate-400 px-1.5 py-0.5 rounded-full border border-slate-800/60 font-sans">
                                              {tag}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>

                                    <div className="flex items-center justify-between border-t border-slate-900/40 pt-2 text-[9px] text-slate-500">
                                      <span>Updated: {new Date(q.updatedAt).toLocaleDateString()}</span>
                                      
                                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleOpenSaveQueryModal(q);
                                          }}
                                          className="p-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded border border-slate-800"
                                          title="Edit details"
                                        >
                                          <Edit3 className="h-3 w-3" />
                                        </button>
                                        <button
                                          onClick={(e) => handleDeleteSavedQuery(q.id, e)}
                                          className="p-1 bg-slate-900 hover:bg-red-950 hover:text-red-400 text-slate-400 rounded border border-slate-800"
                                          title="Delete"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: AI SQL Shell side panel */}
                {showAiPanel && (
                  <div className="w-80 lg:w-96 border-l border-slate-900 bg-[#080d1a]/30 backdrop-blur-md flex flex-col shrink-0 min-h-0 overflow-hidden select-none">
                    {/* AI Panel Header */}
                    <div className="px-4 py-3 border-b border-slate-900 bg-[#090f20]/80 flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
                        <span className="text-xs font-bold text-slate-200">AI SQL Assistant</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setAiMessages([])}
                          className="p-1 hover:bg-slate-800 text-slate-500 hover:text-slate-355 rounded transition-colors text-[10px] font-semibold font-mono"
                          title="Clear Conversation"
                        >
                          Clear
                        </button>
                        <button
                          onClick={() => setShowAiPanel(false)}
                          className="p-1 hover:bg-slate-800 text-slate-500 hover:text-slate-300 rounded transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* AI Panel Body */}
                    {!aiConfig || !aiConfig.hasKey ? (
                      /* Disabled state */
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
                        <div className="h-10 w-10 rounded-xl bg-slate-900 border border-slate-800/80 flex items-center justify-center text-slate-500">
                          <Sparkles className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-xs font-bold text-slate-300">AI Assistant Disabled</h3>
                          <p className="text-[11px] text-slate-500 max-w-[220px] leading-relaxed">
                            Add <code className="text-slate-400 font-mono">OPENROUTER_API_KEY</code> to enable AI SQL generation.
                          </p>
                        </div>
                      </div>
                    ) : (
                      /* Enabled state */
                      <div className="flex-1 flex flex-col min-h-0">
                        
                        {/* Messages Scroll Area */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar select-text">
                          {aiMessages.length === 0 ? (
                            /* Welcome state & suggestions */
                            <div className="space-y-4 py-2">
                              <div className="p-3.5 rounded-xl border border-slate-800/60 bg-slate-950/20 text-slate-450 space-y-2">
                                <p className="text-xs leading-relaxed text-slate-400">
                                  Welcome! Type a question in natural language to generate PostgreSQL queries based on your active schema.
                                </p>
                                <div className="text-[10px] text-indigo-400 font-mono font-bold tracking-wider">ACTIVE SCHEMA CONTEXT: ON</div>
                              </div>
                              
                              <div className="space-y-2">
                                <span className="text-[10px] font-bold text-slate-500 tracking-wider uppercase">Suggested Prompts</span>
                                <div className="flex flex-col gap-2">
                                  {[
                                    "Show users created in the last 30 days",
                                    "Show monthly revenue from orders",
                                    "Find top event types",
                                    "Show organizations with the most users"
                                  ].map((suggestion, idx) => (
                                    <button
                                      key={idx}
                                      onClick={() => handleSuggestionClick(suggestion)}
                                      disabled={aiLoading}
                                      className="w-full text-left p-2.5 rounded-xl border border-slate-900 hover:border-indigo-500/30 hover:bg-indigo-950/10 text-[11px] text-slate-300 transition-all active:scale-[0.98]"
                                    >
                                      {suggestion}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          ) : (
                            /* Chat history */
                            aiMessages.map((msg, idx) => (
                              <div 
                                key={idx} 
                                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-1`}
                              >
                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider px-1">
                                  {msg.role === 'user' ? 'You' : 'AI Assistant'}
                                </span>
                                
                                {msg.role === 'user' ? (
                                  /* User Message */
                                  <div className="px-3 py-2 rounded-2xl bg-indigo-600 text-white text-xs max-w-[95%] break-words">
                                    {msg.content}
                                  </div>
                                ) : (
                                  /* Assistant Message */
                                  <div className="w-full space-y-3 p-3.5 rounded-2xl bg-[#0b101f] border border-slate-900/60 text-xs text-slate-300">
                                    {msg.error ? (
                                      <div className="flex items-center gap-1.5 text-red-400">
                                        <AlertCircle className="h-4 w-4 shrink-0" />
                                        <span>{msg.error}</span>
                                      </div>
                                    ) : msg.needs_clarification ? (
                                      <div className="space-y-2">
                                        <div className="flex items-start gap-1.5 text-amber-400 bg-amber-950/10 border border-amber-900/25 p-2 rounded-lg">
                                          <HelpCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                          <span className="font-semibold text-[11px] leading-relaxed">Clarification Needed:</span>
                                        </div>
                                        <p className="text-slate-300 italic pl-1 leading-relaxed">{msg.clarifying_question}</p>
                                      </div>
                                    ) : (
                                      /* SQL and details */
                                      <div className="space-y-3">
                                        {msg.sql && (
                                          <div className="space-y-2">
                                            <div className="relative group/code rounded-lg border border-slate-800/80 bg-slate-950 overflow-hidden">
                                              <pre className="p-3 font-mono text-[11px] text-indigo-200 overflow-x-auto whitespace-pre-wrap leading-relaxed select-all">
                                                {msg.sql}
                                              </pre>
                                              
                                              {/* Copy button */}
                                              <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-0 group-hover/code:opacity-100 transition-opacity">
                                                <button
                                                  onClick={() => {
                                                    navigator.clipboard.writeText(msg.sql!);
                                                  }}
                                                  className="p-1.5 bg-slate-900/95 border border-slate-800 text-slate-400 hover:text-slate-200 rounded transition-all"
                                                  title="Copy SQL"
                                                >
                                                  <Copy className="h-3 w-3" />
                                                </button>
                                              </div>
                                            </div>

                                            <div className="flex flex-wrap gap-2 items-center">
                                              <button
                                                onClick={() => {
                                                  setSql(formatSqlText(msg.sql!));
                                                }}
                                                className="px-2.5 py-1 bg-indigo-600/90 hover:bg-indigo-500 active:scale-95 text-white font-semibold rounded text-[10px] transition-all flex items-center gap-1"
                                              >
                                                Insert into Editor
                                              </button>
                                              
                                              {/* Safety Badge */}
                                              {msg.safety_level === 'safe_read_only' && (
                                                <span className="px-2 py-0.5 rounded bg-emerald-950/20 border border-emerald-900/30 text-emerald-400 text-[9px] font-bold tracking-wide">
                                                  Safe (Read-Only)
                                                </span>
                                              )}
                                              {msg.safety_level === 'needs_confirmation' && (
                                                <span className="px-2 py-0.5 rounded bg-amber-950/20 border border-amber-900/30 text-amber-400 text-[9px] font-bold tracking-wide">
                                                  Needs Confirmation
                                                </span>
                                              )}
                                              {msg.safety_level === 'destructive_blocked' && (
                                                <span className="px-2 py-0.5 rounded bg-red-950/20 border border-red-900/30 text-red-400 text-[9px] font-bold tracking-wide">
                                                  Blocked (Destructive)
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        )}

                                        {msg.explanation && (
                                          <div className="space-y-1">
                                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Explanation</span>
                                            <p className="text-slate-350 leading-relaxed text-[11px]">{msg.explanation}</p>
                                          </div>
                                        )}

                                        {msg.assumptions && msg.assumptions.length > 0 && (
                                          <div className="space-y-1">
                                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Assumptions</span>
                                            <ul className="list-disc list-inside space-y-0.5 text-slate-400 pl-1 text-[10px]">
                                              {msg.assumptions.map((asm, aIdx) => (
                                                <li key={aIdx} className="leading-relaxed">{asm}</li>
                                              ))}
                                            </ul>
                                          </div>
                                        )}

                                        {msg.raw_response && (
                                          <div className="space-y-1 border-t border-slate-900 pt-2">
                                            <details className="cursor-pointer group/raw">
                                              <summary className="text-[10px] font-mono text-slate-600 hover:text-slate-400 select-none">
                                                View raw response
                                              </summary>
                                              <pre className="mt-2 p-2 bg-slate-950/80 rounded border border-slate-900 text-[9px] font-mono text-slate-500 overflow-x-auto whitespace-pre-wrap leading-relaxed select-all">
                                                {msg.raw_response}
                                              </pre>
                                            </details>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))
                          )}

                          {/* Typing loading indicator */}
                          {aiLoading && (
                            <div className="flex flex-col items-start space-y-1 animate-pulse">
                              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider px-1">
                                AI Assistant
                              </span>
                              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#0b101f] border border-slate-900/60 text-xs text-slate-400 font-mono">
                                <RefreshCw className="h-3 w-3 animate-spin text-indigo-400" />
                                <span>Generating query...</span>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Input Message Form */}
                        <form 
                          onSubmit={handleSendAiMessage}
                          className="p-3 border-t border-slate-900 bg-[#080d19]/90 flex gap-2 shrink-0 select-text"
                        >
                          <input
                            type="text"
                            value={aiInput}
                            onChange={(e) => setAiInput(e.target.value)}
                            placeholder="Ask a question..."
                            disabled={aiLoading}
                            className="flex-1 bg-slate-900 text-xs text-slate-200 border border-slate-800 focus:border-indigo-500/50 rounded-xl px-3 py-2.5 focus:outline-none transition-all placeholder-slate-500"
                          />
                          <button
                            type="submit"
                            disabled={aiLoading || !aiInput.trim()}
                            className="p-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl flex items-center justify-center transition-all active:scale-95 shadow shadow-indigo-600/10"
                          >
                            <Send className="h-4 w-4" />
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                )}
              </div>

                {/* Table Browser Tabs Views */}
                {tabs.map(tab => {
                  if (tab.type !== 'table') return null;
                  const tabDb = tab.databaseName || selectedDatabase;
                  const isBookmarked = bookmarks.some(
                    b => b.type === 'table' && 
                         b.connectionId === activeConnId && 
                         b.databaseName === tabDb &&
                         b.schemaName === tab.schemaName && 
                         b.tableName === tab.tableName
                  );
                  return (
                    <div key={tab.id} className={`flex-1 flex min-h-0 min-w-0 ${activeTabId === tab.id ? '' : 'hidden'}`}>
                      <TableBrowser 
                        connectionId={activeConnId!} 
                        databaseName={tabDb}
                        schema={tab.schemaName!} 
                        table={tab.tableName!} 
                        onOpenForeignTable={handleOpenForeignTable}
                        onSelectRow={setSelectedRow}
                        initialFilters={tableInitialFilters[tab.id] || []}
                        clearInitialFilters={() => {
                          setTableInitialFilters(prev => {
                            const copy = { ...prev };
                            delete copy[tab.id];
                            return copy;
                          });
                        }}
                        isBookmarked={isBookmarked}
                        onToggleBookmark={() => handleToggleTableBookmark(tab.schemaName!, tab.tableName!, tabDb)}
                      />
                    </div>
                  );
                })}

                {/* Collapsible JSON Sidebar */}
                <JsonSidebar rowData={selectedRow} onClose={() => setSelectedRow(null)} />
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center bg-[#070a13]">
              <div className="max-w-md text-center space-y-6 p-8 rounded-3xl border border-slate-800/80 bg-slate-950/20 shadow-2xl backdrop-blur-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 -mt-10 -mr-10 h-32 w-32 rounded-full bg-indigo-500/5 blur-2xl"></div>
                
                <div className="h-16 w-16 mx-auto rounded-2xl bg-slate-900 border border-slate-800/80 flex items-center justify-center shadow-lg">
                  <Database className="h-8 w-8 text-indigo-400" />
                </div>
                
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-white">Get Started</h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Select a connection from the sidebar list, or add a new Postgres database connection to start inspecting schemas and executing queries.
                  </p>
                </div>

                <button
                  onClick={handleOpenCreateModal}
                  className="py-2.5 px-5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-indigo-600/10 flex items-center gap-1.5 mx-auto"
                >
                  <Plus className="h-4 w-4" /> Add Connection
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Form Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm transition-all">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-800 bg-[#080d1a]/90 shadow-2xl relative">
            
            {/* Modal Header */}
            <div className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Database className="h-5 w-5 text-indigo-400" />
                {editingConn ? 'Edit Postgres Connection' : 'Add Postgres Connection'}
              </h3>
              <button 
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-500 hover:text-slate-300 rounded-lg hover:bg-slate-900 transition-all"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveConnection} className="p-6 space-y-4">
              
              {submitError && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-950/30 border border-red-900/30 text-xs text-red-400">
                  <ShieldAlert className="h-4.5 w-4.5 mt-0.5 flex-shrink-0" />
                  <div>{submitError}</div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  Connection Name <span className="text-indigo-500 font-normal">*</span>
                </label>
                <input 
                  type="text" 
                  name="name" 
                  value={formData.name} 
                  onChange={handleFormChange}
                  placeholder="e.g. Local Agent Test"
                  required
                  className="w-full bg-slate-900/50 border border-slate-800/80 focus:border-indigo-500/80 text-sm rounded-xl py-2 px-3 focus:outline-none transition-all placeholder:text-slate-600"
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Host *
                  </label>
                  <input 
                     type="text" 
                     name="host" 
                     value={formData.host} 
                     onChange={handleFormChange}
                     required
                     className="w-full bg-slate-900/50 border border-slate-800/80 focus:border-indigo-500/80 text-sm rounded-xl py-2 px-3 focus:outline-none transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Port *
                  </label>
                  <input 
                    type="number" 
                    name="port" 
                    value={formData.port} 
                    onChange={handleFormChange}
                    required
                    min="1"
                    max="65535"
                    className="w-full bg-slate-900/50 border border-slate-800/80 focus:border-indigo-500/80 text-sm rounded-xl py-2 px-3 focus:outline-none transition-all"
                  />
                </div>
              </div>



              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Username *
                  </label>
                  <input 
                    type="text" 
                    name="username" 
                    value={formData.username} 
                    onChange={handleFormChange}
                    required
                    className="w-full bg-slate-900/50 border border-slate-800/80 focus:border-indigo-500/80 text-sm rounded-xl py-2 px-3 focus:outline-none transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Password {editingConn && <span className="text-[10px] text-slate-500">(Leave blank to keep)</span>}
                  </label>
                  <input 
                    type="password" 
                    name="password" 
                    value={formData.password} 
                    onChange={handleFormChange}
                    placeholder={editingConn ? '••••••••' : 'Password'}
                    className="w-full bg-slate-900/50 border border-slate-800/80 focus:border-indigo-500/80 text-sm rounded-xl py-2 px-3 focus:outline-none transition-all placeholder:text-slate-600"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  SSL Mode
                </label>
                <select 
                  name="sslMode" 
                  value={formData.sslMode} 
                  onChange={handleFormChange}
                  className="w-full bg-slate-900 border border-slate-800/80 focus:border-indigo-500/80 text-sm rounded-xl py-2 px-3 focus:outline-none transition-all"
                >
                  <option value="disable">Disable</option>
                  <option value="require">Require</option>
                  <option value="prefer">Prefer</option>
                  <option value="allow">Allow</option>
                </select>
              </div>

              {testStatus && (
                <div className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
                  testStatus.loading 
                    ? 'bg-slate-900/50 text-slate-400' 
                    : testStatus.success 
                      ? 'bg-emerald-950/20 border border-emerald-900/30 text-emerald-400' 
                      : 'bg-red-950/20 border border-red-900/30 text-red-400'
                }`}>
                  {testStatus.loading ? (
                    <RefreshCw className="h-4 w-4 animate-spin flex-shrink-0 mt-0.5" />
                  ) : testStatus.success ? (
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-4.5 w-4.5 text-red-400 flex-shrink-0 mt-0.5" />
                  )}
                  <div>
                    {testStatus.loading ? 'Testing connection...' : testStatus.message}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="border-t border-slate-900/80 pt-4 flex justify-between gap-3">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testStatus?.loading}
                  className="py-2 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-slate-300 font-semibold rounded-xl text-xs flex items-center gap-1.5 border border-slate-800/80 transition-all"
                >
                  <Activity className="h-3.5 w-3.5" /> Test Connection
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-300 font-semibold rounded-xl text-xs transition-all border border-transparent"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs shadow-lg shadow-indigo-600/10 transition-all"
                  >
                    Save Connection
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Application Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm transition-all animate-fade-in">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-800 bg-[#080d1a]/95 shadow-2xl relative animate-scale-up">
            {/* Modal Header */}
            <div className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Settings className="h-5 w-5 text-indigo-400" />
                Application Settings
              </h3>
              <button 
                onClick={() => setShowSettingsModal(false)}
                className="p-1 text-slate-500 hover:text-slate-300 rounded-lg hover:bg-slate-900 transition-all"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveSettings}>
              <div className="p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-400">OpenRouter API Key</label>
                  <input
                    type="password"
                    value={settingsFormData.apiKey}
                    onChange={(e) => setSettingsFormData(prev => ({ ...prev, apiKey: e.target.value }))}
                    placeholder="sk-or-v1-..."
                    className="w-full bg-slate-900/90 text-xs text-slate-200 border border-slate-800 focus:border-indigo-500/50 rounded-xl px-3 py-2.5 focus:outline-none transition-all placeholder-slate-650"
                  />
                  <p className="text-[10px] text-slate-500 leading-normal">
                    Leave blank to default to the environment variable key configured on the server.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-400">OpenRouter Model String</label>
                  <input
                    type="text"
                    value={settingsFormData.model}
                    onChange={(e) => setSettingsFormData(prev => ({ ...prev, model: e.target.value }))}
                    placeholder="openai/gpt-4o-mini"
                    className="w-full bg-slate-900/90 text-xs text-slate-200 border border-slate-800 focus:border-indigo-500/50 rounded-xl px-3 py-2.5 focus:outline-none transition-all placeholder-slate-650"
                  />
                  <p className="text-[10px] text-slate-500 leading-normal">
                    Enter the model name (e.g. <code className="text-slate-400">openai/gpt-4o-mini</code> or <code className="text-slate-400">google/gemini-flash-1.5</code>).
                  </p>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="border-t border-slate-800/80 px-6 py-4 bg-slate-950/20 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="py-2 px-4 bg-slate-900 border border-slate-800 text-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-800 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs shadow-lg shadow-indigo-600/10 transition-all"
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Save Query Modal */}
      {showSaveQueryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm transition-all animate-fade-in">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-800 bg-[#080d1a]/95 shadow-2xl relative">
            {/* Modal Header */}
            <div className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-400" />
                {editingQuery ? 'Edit Saved Query' : 'Save SQL Query'}
              </h3>
              <button
                onClick={() => setShowSaveQueryModal(false)}
                className="p-1.5 hover:bg-slate-800/80 text-slate-400 hover:text-slate-200 rounded-xl transition-all"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveQuery}>
              <div className="p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Query Name *</label>
                  <input
                    type="text"
                    required
                    value={queryFormData.name}
                    onChange={e => setQueryFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Monthly Active Users"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 px-3.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Description</label>
                  <textarea
                    value={queryFormData.description}
                    onChange={e => setQueryFormData(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="What does this query retrieve?"
                    rows={3}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 px-3.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={queryFormData.tags}
                    onChange={e => setQueryFormData(prev => ({ ...prev, tags: e.target.value }))}
                    placeholder="e.g. reporting, users"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 px-3.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="border-t border-slate-800/80 px-6 py-4 bg-[#080c16]/30 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSaveQueryModal(false)}
                  className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-350 font-semibold rounded-xl text-xs transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2 px-5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs shadow-lg shadow-indigo-600/10 transition-all"
                >
                  {editingQuery ? 'Update Query' : 'Save Query'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-800/30 bg-[#080d1a]/30 px-6 py-3 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500 mt-auto">
        <p>© 2026 pg-workbench. Local MVP Environment.</p>
        <div className="flex items-center gap-6 font-mono text-[10px]">
          <span className="flex items-center gap-1">
            <Terminal className="h-3.5 w-3.5" /> CLI Scripts
          </span>
          <span className="flex items-center gap-1">
            <HelpCircle className="h-3.5 w-3.5" /> Phase 2 & 3 Live
          </span>
        </div>
      </footer>

      {tabContextMenu && (
        <>
          {/* Transparent backdrop to close the menu on click */}
          <div 
            className="fixed inset-0 z-50 cursor-default"
            onClick={() => setTabContextMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setTabContextMenu(null);
            }}
          />
          <div 
            className="fixed bg-slate-955/95 border border-slate-800/80 rounded-xl py-1 w-44 shadow-2xl z-50 text-xs font-mono animate-fade-in backdrop-blur-sm"
            style={{ left: tabContextMenu.x, top: tabContextMenu.y }}
          >
            <button
              onClick={() => {
                handleCloseOtherTabs(tabContextMenu.tabId);
                setTabContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 text-slate-300 hover:text-white hover:bg-[#6366f1]/20 transition-colors flex items-center gap-2"
            >
              <span>❌</span> Close Other Tabs
            </button>
            {tabContextMenu.tabId !== 'query-editor' && (
              <button
                onClick={() => {
                  handleCloseTab(tabContextMenu.tabId);
                  setTabContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-slate-400 hover:text-white hover:bg-slate-900 transition-colors flex items-center gap-2 border-t border-slate-900/60"
              >
                <span>✕</span> Close Tab
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// TableBrowser, JsonSidebar, JsonViewer, and JsonTreeNode Components

interface FilterItem {
  id: string;
  column: string;
  operator: string;
  value: string;
}

interface TableBrowserProps {
  connectionId: string;
  databaseName?: string;
  schema: string;
  table: string;
  onOpenForeignTable: (schema: string, table: string, column: string, value: string) => void;
  onSelectRow: (row: any) => void;
  initialFilters: any[];
  clearInitialFilters: () => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
}

function TableBrowser({
  connectionId,
  databaseName,
  schema,
  table,
  onOpenForeignTable,
  onSelectRow,
  initialFilters,
  clearInitialFilters,
  isBookmarked,
  onToggleBookmark
}: TableBrowserProps) {
  const [rows, setRows] = useState<any[]>([]);
  const [fields, setFields] = useState<any[]>([]);
  const [columns, setColumns] = useState<ColumnMetadata[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [limit, setLimit] = useState(100);
  const [offset, setOffset] = useState(0);
  const [sortBy, setSortBy] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('ASC');
  const [filters, setFilters] = useState<FilterItem[]>([]);

  // Filter form states
  const [showFilterForm, setShowFilterForm] = useState(false);
  const [filterCol, setFilterCol] = useState('');
  const [filterOp, setFilterOp] = useState('=');
  const [filterVal, setFilterVal] = useState('');
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [showColumnDropdown, setShowColumnDropdown] = useState(false);

  // Fetch columns metadata & load visibility settings
  useEffect(() => {
    const fetchTableColumns = async () => {
      try {
        const dbParam = databaseName ? `?database=${encodeURIComponent(databaseName)}` : '';
        const res = await fetch(`${API_BASE}/connections/${connectionId}/schemas/${schema}/tables/${table}/columns${dbParam}`);
        if (!res.ok) throw new Error('Failed to fetch column metadata');
        const data = await res.json();
        setColumns(data);
        if (data.length > 0) {
          setFilterCol(data[0].name);
        }
      } catch (err) {
        console.error('Error fetching table columns:', err);
      }
    };
    fetchTableColumns();

    const loadColumnSettings = async () => {
      try {
        const key = `column_visibility:${connectionId}:${schema}:${table}`;
        const res = await fetch(`${API_BASE}/settings/${key}`);
        if (res.ok) {
          const data = await res.json();
          if (data.value && Array.isArray(data.value)) {
            setHiddenColumns(data.value);
          } else {
            setHiddenColumns([]);
          }
        }
      } catch (err) {
        console.error('Error loading column visibility settings:', err);
      }
    };
    loadColumnSettings();

    // Reset offset, sorting, filters when table changes
    setOffset(0);
    setSortBy(null);
    setSortDir('ASC');
    setFilters([]);
    setShowFilterForm(false);
    setShowColumnDropdown(false);
  }, [connectionId, schema, table, databaseName]);

  const saveColumnSettings = async (updatedHidden: string[]) => {
    try {
      const key = `column_visibility:${connectionId}:${schema}:${table}`;
      await fetch(`${API_BASE}/settings/${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: updatedHidden })
      });
    } catch (err) {
      console.error('Error saving column settings:', err);
    }
  };

  const toggleColumnVisibility = (colName: string) => {
    const isHidden = hiddenColumns.includes(colName);
    let nextHidden: string[];
    if (isHidden) {
      nextHidden = hiddenColumns.filter(c => c !== colName);
    } else {
      nextHidden = [...hiddenColumns, colName];
    }
    setHiddenColumns(nextHidden);
    saveColumnSettings(nextHidden);
  };

  // Handle initial filter changes (foreign key navigation)
  useEffect(() => {
    if (initialFilters && initialFilters.length > 0) {
      const newFilters = initialFilters.map((f: any) => ({
        id: Math.random().toString(36).substring(2, 9),
        column: f.column,
        operator: f.operator,
        value: f.value
      }));
      setFilters(newFilters);
      setOffset(0);
      clearInitialFilters();
    }
  }, [initialFilters, schema, table]);

  // Fetch row data
  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const filterQueryParam = JSON.stringify(
        filters.map(f => ({ column: f.column, operator: f.operator, value: f.value }))
      );
      
      let url = `${API_BASE}/connections/${connectionId}/table-rows?schema=${encodeURIComponent(schema)}&table=${encodeURIComponent(table)}&limit=${limit}&offset=${offset}`;
      if (databaseName) {
        url += `&database=${encodeURIComponent(databaseName)}`;
      }
      if (sortBy) {
        url += `&sortBy=${encodeURIComponent(sortBy)}&sortDir=${sortDir}`;
      }
      if (filters.length > 0) {
        url += `&filters=${encodeURIComponent(filterQueryParam)}`;
      }

      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load table rows');
      }
      setRows(data.rows);
      setFields(data.fields);
      setTotal(data.total);
    } catch (err: any) {
      setError(err.message || 'Error loading table data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [connectionId, schema, table, limit, offset, sortBy, sortDir, filters, databaseName]);

  const handleSort = (colName: string) => {
    if (sortBy === colName) {
      if (sortDir === 'ASC') {
        setSortDir('DESC');
      } else {
        setSortBy(null);
        setSortDir('ASC');
      }
    } else {
      setSortBy(colName);
      setSortDir('ASC');
    }
    setOffset(0);
  };

  const handleAddFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!filterCol) return;
    const newFilter: FilterItem = {
      id: Math.random().toString(36).substring(2, 9),
      column: filterCol,
      operator: filterOp,
      value: filterOp === 'IS NULL' || filterOp === 'IS NOT NULL' ? '' : filterVal
    };
    setFilters(prev => [...prev, newFilter]);
    setOffset(0);
    setFilterVal('');
    setShowFilterForm(false);
  };

  const pageCount = Math.ceil(total / limit);
  const currentPage = Math.floor(offset / limit) + 1;

  const handlePrevPage = () => {
    if (offset > 0) {
      setOffset(prev => Math.max(0, prev - limit));
    }
  };

  const handleNextPage = () => {
    if (offset + limit < total) {
      setOffset(prev => prev + limit);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[#05070c]">
      
      {/* Table Browser Toolbar */}
      <div className="relative z-30 px-4 py-2.5 border-b border-slate-900 bg-[#080c16]/30 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <span className="text-slate-400 font-bold text-xs">{schema}.</span>
            <span className="text-white font-bold text-xs">{table}</span>
            <button
              onClick={onToggleBookmark}
              className={`p-1 rounded transition-colors ml-1 ${
                isBookmarked 
                  ? 'text-amber-400 hover:text-amber-350' 
                  : 'text-slate-500 hover:text-slate-350'
              }`}
              title={isBookmarked ? 'Remove Bookmark' : 'Bookmark Table'}
            >
              <Star className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-amber-400' : ''}`} />
            </button>
          </div>

          {/* Add Filter Button */}
          <div className="relative">
            <button
              onClick={() => {
                setShowFilterForm(!showFilterForm);
                setShowColumnDropdown(false);
              }}
              className="py-1 px-2.5 bg-[#0e1424] hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
            >
              <Filter className="h-3.5 w-3.5 text-indigo-400" />
              Filter
            </button>

            {showFilterForm && (
              <form 
                onSubmit={handleAddFilter}
                className="absolute left-0 mt-2 z-35 w-72 p-4 rounded-2xl border border-slate-800 bg-[#080d1a] shadow-2xl space-y-3"
              >
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Column</label>
                  <select
                    value={filterCol}
                    onChange={e => setFilterCol(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-1.5 px-2.5 text-xs text-slate-350 focus:outline-none focus:border-indigo-500"
                  >
                    {columns.map(c => (
                      <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Operator</label>
                  <select
                    value={filterOp}
                    onChange={e => setFilterOp(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-1.5 px-2.5 text-xs text-slate-355 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="=">=</option>
                    <option value="!=">!=</option>
                    <option value=">">&gt;</option>
                    <option value="<">&lt;</option>
                    <option value=">=">&gt;=</option>
                    <option value="<=">&lt;=</option>
                    <option value="LIKE">LIKE (case-sensitive)</option>
                    <option value="ILIKE">ILIKE (case-insensitive)</option>
                    <option value="IS NULL">IS NULL</option>
                    <option value="IS NOT NULL">IS NOT NULL</option>
                    <option value="IN">IN (comma-separated)</option>
                  </select>
                </div>

                {filterOp !== 'IS NULL' && filterOp !== 'IS NOT NULL' && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Value</label>
                    <input
                      type="text"
                      value={filterVal}
                      onChange={e => setFilterVal(e.target.value)}
                      placeholder={filterOp === 'IN' ? 'e.g. admin, member' : 'Value'}
                      required
                      className="w-full bg-slate-955 border border-slate-800 rounded-xl py-1.5 px-2.5 text-xs text-slate-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2 border-t border-slate-900 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowFilterForm(false)}
                    className="py-1 px-2.5 bg-slate-950 hover:bg-slate-900 text-slate-400 rounded-lg text-[11px] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-1 px-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg text-[11px] transition-colors"
                  >
                    Apply Filter
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Columns Visibility Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setShowColumnDropdown(!showColumnDropdown);
                setShowFilterForm(false);
              }}
              className="py-1 px-2.5 bg-[#0e1424] hover:bg-slate-800 text-slate-300 rounded-lg border border-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
              title="Show/Hide Columns"
            >
              <Columns className="h-3.5 w-3.5 text-indigo-400" />
              Columns
            </button>

            {showColumnDropdown && (
              <div className="absolute left-0 mt-2 z-35 w-56 p-3 rounded-2xl border border-slate-800 bg-[#080d1a] shadow-2xl space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar animate-fade-in">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-1 mb-1 select-none">Show/Hide Columns</div>
                {columns.map(c => {
                  const isVisible = !hiddenColumns.includes(c.name);
                  return (
                    <label 
                      key={c.name} 
                      className="flex items-center gap-2 px-1 py-1 hover:bg-slate-900/40 rounded-lg cursor-pointer text-slate-350 hover:text-white transition-colors"
                    >
                      <input 
                        type="checkbox" 
                        checked={isVisible}
                        onChange={() => toggleColumnVisibility(c.name)}
                        className="rounded border-slate-800 bg-slate-950 text-indigo-650 focus:ring-indigo-500 h-3.5 w-3.5 cursor-pointer animate-fade-in"
                      />
                      <span className="text-xs font-mono truncate">{c.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <button
            onClick={fetchData}
            disabled={loading}
            className="p-1 bg-[#0e1424] hover:bg-slate-855 text-slate-400 hover:text-slate-200 rounded border border-slate-800 transition-colors"
            title="Refresh Table"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Pagination & Limit controls */}
        <div className="flex items-center gap-4 text-xs select-none">
          {total > 0 && (
            <span className="text-slate-500 font-mono text-[11px]">
              Showing {offset + 1} - {Math.min(offset + limit, total)} of {total} rows
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 text-[11px]">Limit:</span>
            <select
              value={limit}
              onChange={e => {
                setLimit(parseInt(e.target.value, 10));
                setOffset(0);
              }}
              className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-[11px] text-slate-350 focus:outline-none"
            >
              <option value="50">50</option>
              <option value="100">100</option>
              <option value="250">250</option>
              <option value="500">500</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevPage}
              disabled={currentPage <= 1 || loading}
              className="p-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed border border-slate-800 rounded text-slate-400 hover:text-slate-250 transition-colors"
              title="Previous Page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono text-[11px] text-slate-400">
              Page {currentPage} of {Math.max(1, pageCount)}
            </span>
            <button
              onClick={handleNextPage}
              disabled={currentPage >= pageCount || loading}
              className="p-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed border border-slate-800 rounded text-slate-400 hover:text-slate-250 transition-colors"
              title="Next Page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Dynamic Filter Badges */}
      {filters.length > 0 && (
        <div className="px-4 py-1.5 bg-slate-950/20 border-b border-slate-900/40 flex flex-wrap items-center gap-2 shrink-0 select-none animate-fade-in">
          {filters.map(f => (
            <div 
              key={f.id}
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-950/30 border border-indigo-900/20 text-[10px] font-mono text-indigo-400"
            >
              <span className="font-semibold text-slate-300">{f.column}</span>
              <span className="text-slate-500">{f.operator.toLowerCase()}</span>
              {f.operator !== 'IS NULL' && f.operator !== 'IS NOT NULL' && (
                <span className="text-indigo-200">"{f.value}"</span>
              )}
              <button 
                onClick={() => {
                  setFilters(prev => prev.filter(x => x.id !== f.id));
                  setOffset(0);
                }}
                className="p-0.5 rounded-full hover:bg-indigo-900/40 text-indigo-400 hover:text-indigo-200"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
          <button
            onClick={() => {
              setFilters([]);
              setOffset(0);
            }}
            className="text-[10px] text-slate-500 hover:text-slate-300 underline underline-offset-2 ml-1"
          >
            Clear All
          </button>
        </div>
      )}

      {/* Main Grid View */}
      <div className="flex-1 overflow-auto min-w-0 relative custom-scrollbar">
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#05070c]/50 backdrop-blur-sm z-10">
            <RefreshCw className="h-6 w-6 text-indigo-400 animate-spin mb-1" />
            <span className="text-[11px] text-indigo-300 font-mono">Loading records...</span>
          </div>
        ) : error ? (
          <div className="p-5">
            <div className="rounded-xl border border-red-900/30 bg-red-950/20 p-4 text-xs font-mono text-red-400 space-y-2 max-w-3xl animate-fade-in">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4.5 w-4.5" />
                <span>Error loading table rows:</span>
              </div>
              <pre className="whitespace-pre-wrap pl-6 text-red-300 leading-relaxed font-sans">{error}</pre>
            </div>
          </div>
        ) : rows.length === 0 ? (
          <div className="h-full flex items-center justify-center p-6 text-center text-slate-500 font-mono text-xs animate-fade-in">
            <CheckCircle2 className="h-5 w-5 text-indigo-500 mx-auto mb-1.5" />
            No rows found matching active filters.
          </div>
        ) : (
          <table className="min-w-full text-left border-collapse text-xs font-mono select-text relative">
            <thead>
              <tr className="border-b border-slate-800 bg-[#080d17] sticky top-0 z-10 select-none">
                <th className="py-2.5 px-3 text-slate-500 font-bold border-r border-slate-900/60 w-12 text-center whitespace-nowrap">#</th>
                {fields.map((field, idx) => {
                  const isHidden = hiddenColumns.includes(field.name);
                  if (isHidden) return null;
                  const colMeta = columns.find(c => c.name === field.name);
                  const isSorted = sortBy === field.name;
                  
                  return (
                    <th 
                      key={idx} 
                      onClick={() => handleSort(field.name)}
                      className="py-2.5 px-3 border-r border-slate-900/60 font-semibold cursor-pointer hover:bg-slate-900/40 transition-all group/header animate-fade-in whitespace-nowrap"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="flex items-center gap-1 text-slate-200 group-hover/header:text-white truncate">
                          {colMeta?.isPrimaryKey && <span className="text-amber-400 text-[10px]" title="Primary Key">🔑</span>}
                          {colMeta?.isForeignKey && <span className="text-blue-400 text-[10px]" title="Foreign Key">🔗</span>}
                          {field.name}
                        </span>
                        
                        <div className="flex items-center text-slate-500">
                          {isSorted ? (
                            sortDir === 'ASC' ? <ChevronUp className="h-3.5 w-3.5 text-indigo-400" /> : <ChevronDown className="h-3.5 w-3.5 text-indigo-400" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-0 group-hover/header:opacity-100 transition-opacity" />
                          )}
                          {colMeta && (
                            <span className="text-[9px] text-slate-650 font-normal ml-1.5 group-hover/header:text-slate-500 font-sans">
                              {colMeta.udtName}
                            </span>
                          )}
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIdx) => (
                <tr 
                  key={rowIdx} 
                  onClick={() => onSelectRow(row)}
                  className="border-b border-slate-900/40 hover:bg-slate-900/30 transition-all cursor-pointer"
                >
                  <td className="py-2 px-3 text-slate-600 text-center border-r border-slate-900/20 select-none bg-slate-950/20">
                    {offset + rowIdx + 1}
                  </td>
                  {fields.map((field, colIdx) => {
                    const isHidden = hiddenColumns.includes(field.name);
                    if (isHidden) return null;
                    const val = row[field.name];
                    let displayVal = '';
                    if (val === null) displayVal = 'NULL';
                    else if (typeof val === 'object') displayVal = JSON.stringify(val);
                    else displayVal = String(val);

                    const isNull = val === null;
                    const colMeta = columns.find(c => c.name === field.name);
                    const isFk = colMeta?.isForeignKey && colMeta?.foreignKeyTarget && val !== null;

                    return (
                      <td key={colIdx} className="py-2 px-3 border-r border-slate-900/20 max-w-sm truncate whitespace-nowrap">
                        {isFk ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const target = colMeta.foreignKeyTarget!;
                              onOpenForeignTable(
                                target.schema,
                                target.table,
                                target.column,
                                String(val)
                              );
                            }}
                            className="text-indigo-400 hover:text-indigo-300 hover:underline flex items-center gap-1 text-left font-mono truncate"
                            title={`Go to referenced row in ${colMeta.foreignKeyTarget!.schema}.${colMeta.foreignKeyTarget!.table}`}
                          >
                            <span className="truncate">{displayVal}</span>
                            <LinkIcon className="h-3 w-3 text-indigo-400 shrink-0" />
                          </button>
                        ) : (
                          <span className={isNull ? 'text-slate-600 italic font-semibold' : 'text-slate-350'} title={displayVal}>
                            {displayVal}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

interface JsonSidebarProps {
  rowData: any | null;
  onClose: () => void;
}

function JsonSidebar({ rowData, onClose }: JsonSidebarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!rowData) return;
    navigator.clipboard.writeText(JSON.stringify(rowData, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div 
      className={`absolute right-0 top-0 bottom-0 bg-[#080d1a]/95 backdrop-blur-md flex flex-col min-h-0 transition-all duration-300 z-[45] border-l border-slate-800 shadow-2xl ${
        rowData ? 'w-96 translate-x-0' : 'w-0 translate-x-full overflow-hidden border-none'
      }`}
      style={{ height: '100%' }}
    >
      {rowData && (
        <div className="flex-1 flex flex-col min-h-0">
          
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-800 bg-[#0b1224]/80 flex items-center justify-between shrink-0 select-none">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-indigo-400" />
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">Row Details</h3>
            </div>
            
            <div className="flex items-center gap-1">
              <button
                onClick={handleCopy}
                className="p-1 text-slate-500 hover:text-slate-300 rounded hover:bg-slate-900 transition-colors"
                title="Copy Row JSON"
              >
                {copied ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
              <button
                onClick={onClose}
                className="p-1 text-slate-500 hover:text-slate-300 rounded hover:bg-slate-900 transition-colors"
                title="Close Sidebar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Collapsible JSON tree viewer */}
          <div className="flex-1 overflow-y-auto p-2 bg-[#05070c]/20 custom-scrollbar select-text">
            <JsonViewer data={rowData} />
          </div>
        </div>
      )}
    </div>
  );
}

function JsonViewer({ data }: { data: any }) {
  return (
    <div className="text-[11px] font-mono text-slate-350 p-2 overflow-y-auto max-h-full leading-relaxed">
      <JsonTreeNode value={data} depth={0} />
    </div>
  );
}

function JsonTreeNode({ keyName, value, depth = 0 }: { keyName?: string; value: any; depth: number }) {
  const [expanded, setExpanded] = useState(depth < 2);
  
  if (value === null) {
    return (
      <div className="py-0.5" style={{ paddingLeft: `${depth * 16}px` }}>
        {keyName && <span className="text-indigo-400 mr-1.5 select-none">{keyName}:</span>}
        <span className="text-slate-500 italic font-semibold">null</span>
      </div>
    );
  }
  
  const type = typeof value;
  
  if (type === 'object') {
    const isArray = Array.isArray(value);
    const keys = isArray ? null : Object.keys(value);
    const length = isArray ? value.length : keys!.length;
    
    const openingBracket = isArray ? '[' : '{';
    const closingBracket = isArray ? ']' : '}';
    
    if (length === 0) {
      return (
        <div className="py-0.5" style={{ paddingLeft: `${depth * 16}px` }}>
          {keyName && <span className="text-indigo-400 mr-1.5 select-none">{keyName}:</span>}
          <span className="text-slate-500">{openingBracket}{closingBracket}</span>
        </div>
      );
    }
    
    return (
      <div className="py-0.5" style={{ paddingLeft: `${depth * 16}px` }}>
        <div 
          className="flex items-center gap-1 cursor-pointer select-none hover:bg-slate-900/40 py-0.5 rounded transition-all group/node"
          onClick={() => setExpanded(!expanded)}
        >
          <span className={`text-[7px] text-slate-500 transform transition-transform duration-100 w-2 text-center group-hover/node:text-slate-350 ${expanded ? 'rotate-90' : ''}`}>
            ▶
          </span>
          {keyName && <span className="text-indigo-400 mr-1 group-hover/node:text-indigo-300">{keyName}:</span>}
          <span className="text-slate-500">{openingBracket}</span>
          {!expanded && (
            <span className="text-slate-650 text-[10px] italic px-1 bg-slate-950/40 rounded border border-slate-900/40 font-sans ml-1">
              {isArray ? `${length} items` : `${length} keys`}
            </span>
          )}
          {!expanded && <span className="text-slate-550 ml-1">{closingBracket}</span>}
        </div>
        
        {expanded && (
          <div className="space-y-0.5 border-l border-slate-800/80 ml-1.5 pl-2">
            {isArray ? (
              value.map((item: any, idx: number) => (
                <JsonTreeNode key={idx} keyName={String(idx)} value={item} depth={depth + 1} />
              ))
            ) : (
              keys!.map((k) => (
                <JsonTreeNode key={k} keyName={k} value={value[k]} depth={depth + 1} />
              ))
            )}
          </div>
        )}
        
        {expanded && (
          <div className="text-slate-550 pl-2.5 select-none">
            {closingBracket}
          </div>
        )}
      </div>
    );
  }
  
  // Primitives
  let displayValue = '';
  let valueColor = 'text-slate-355';
  
  if (type === 'string') {
    displayValue = `"${value}"`;
    valueColor = 'text-emerald-400';
  } else if (type === 'number') {
    displayValue = String(value);
    valueColor = 'text-amber-400';
  } else if (type === 'boolean') {
    displayValue = String(value);
    valueColor = 'text-blue-400';
  } else {
    displayValue = String(value);
  }
  
  return (
    <div className="py-0.5 flex flex-wrap items-start" style={{ paddingLeft: `${depth * 16}px` }}>
      {keyName && <span className="text-indigo-400 mr-1.5 shrink-0 select-none">{keyName}:</span>}
      <span className={`${valueColor} break-all`}>{displayValue}</span>
    </div>
  );
}

export default App;
