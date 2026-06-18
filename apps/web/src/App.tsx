import { useState, useEffect } from 'react';
import { 
  Database, Terminal, HelpCircle, Server, 
  Activity, CheckCircle2, AlertCircle, Plus, 
  Trash2, Edit3, RefreshCw, X, ShieldAlert,
  Play, History, FileText, LayoutGrid
} from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { sql as sqlLanguage } from '@codemirror/lang-sql';
import { Connection, TableMetadata, ColumnMetadata, QueryHistory, QueryExecutionResult } from '@pg-workbench/shared';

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

function App() {
  // Connections and health states
  const [connections, setConnections] = useState<Connection[]>([]);
  const [activeConnId, setActiveConnId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  
  // Introspection states
  const [schemas, setSchemas] = useState<string[]>([]);
  const [expandedSchemas, setExpandedSchemas] = useState<Record<string, boolean>>({});
  const [tablesBySchema, setTablesBySchema] = useState<Record<string, TableMetadata[]>>({});
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});
  const [columnsByTable, setColumnsByTable] = useState<Record<string, ColumnMetadata[]>>({});
  const [schemaLoading, setSchemaLoading] = useState(false);

  // SQL Editor & Query execution states
  const [sql, setSql] = useState('SELECT * FROM users LIMIT 10;');
  const [queryExecuting, setQueryExecuting] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryExecutionResult | null>(null);
  const [queryHistory, setQueryHistory] = useState<QueryHistory[]>([]);
  const [activeTab, setActiveTab] = useState<'results' | 'history'>('results');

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
    
    // Poll API Health
    const interval = setInterval(fetchHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  // Fetch schema when active connection changes
  useEffect(() => {
    if (activeConnId) {
      fetchSchemas(activeConnId);
    } else {
      setSchemas([]);
      setTablesBySchema({});
      setColumnsByTable({});
      setQueryResult(null);
    }
  }, [activeConnId]);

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

  const fetchSchemas = async (connId: string) => {
    setSchemaLoading(true);
    try {
      const response = await fetch(`${API_BASE}/connections/${connId}/schemas`);
      if (!response.ok) throw new Error('Failed to load schemas');
      const data = await response.json();
      setSchemas(data);
      
      // Auto expand public schema if available
      if (data.includes('public')) {
        setExpandedSchemas(prev => ({ ...prev, public: true }));
        fetchTables(connId, 'public');
      } else if (data.length > 0) {
        setExpandedSchemas(prev => ({ ...prev, [data[0]]: true }));
        fetchTables(connId, data[0]);
      }
    } catch (err) {
      console.error('Failed to fetch schemas:', err);
    } finally {
      setSchemaLoading(false);
    }
  };

  const fetchTables = async (connId: string, schema: string) => {
    try {
      const response = await fetch(`${API_BASE}/connections/${connId}/schemas/${schema}/tables`);
      if (!response.ok) throw new Error('Failed to load tables');
      const data = await response.json();
      setTablesBySchema(prev => ({ ...prev, [schema]: data }));
    } catch (err) {
      console.error(`Failed to fetch tables for ${schema}:`, err);
    }
  };

  const fetchColumns = async (connId: string, schema: string, tableName: string) => {
    const key = `${schema}.${tableName}`;
    try {
      const response = await fetch(`${API_BASE}/connections/${connId}/schemas/${schema}/tables/${tableName}/columns`);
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

  const handleRunQuery = async () => {
    if (!activeConnId || !sql.trim()) return;
    setQueryExecuting(true);
    setActiveTab('results');
    setQueryResult(null);

    try {
      const response = await fetch(`${API_BASE}/connections/${activeConnId}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql }),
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
      database: 'pgworkbench_agent_test',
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
      database: conn.database,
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
    if (!formData.database.trim()) return setSubmitError('Database name is required');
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
  };

  const activeConnection = connections.find(c => c.id === activeConnId);

  return (
    <div className="min-h-screen bg-[#070a13] bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-indigo-950/20 via-[#070a13] to-[#070a13] text-slate-100 flex flex-col font-sans">
      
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
              Active: {activeConnection.name} ({activeConnection.database})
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
        </div>
      </header>

      {/* Workspace Area */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        
        {/* Sidebar: Connections & Introspection Panel */}
        <aside className="w-full lg:w-80 border-r border-slate-900/80 bg-[#080d1a]/40 p-4 flex flex-col gap-4 min-h-0 shrink-0 overflow-y-auto">
          {/* Connections Header */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[10px] font-bold text-slate-500 tracking-wider uppercase">Connections</h2>
              <button 
                onClick={handleOpenCreateModal}
                className="p-1 bg-indigo-600/90 hover:bg-indigo-600 active:scale-95 text-white rounded-lg flex items-center justify-center shadow transition-all"
                title="Add Connection"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Connection List */}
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

                      <div className="flex items-center justify-between border-t border-slate-900/40 pt-1.5 mt-0.5">
                        <span className="text-[9px] text-slate-500 font-mono truncate max-w-[100px]">
                          db: {conn.database}
                        </span>
                        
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
          </div>

          {/* Schema Explorer */}
          {activeConnId && (
            <div className="border-t border-slate-800/60 pt-3 flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center gap-1.5">
                  <LayoutGrid className="h-3.5 w-3.5 text-indigo-400" /> Schema Explorer
                </h3>
                <button 
                  onClick={() => fetchSchemas(activeConnId)}
                  disabled={schemaLoading}
                  className="p-1 text-slate-500 hover:text-slate-300 rounded hover:bg-slate-900"
                  title="Refresh Explorer"
                >
                  <RefreshCw className={`h-3 w-3 ${schemaLoading ? 'animate-spin' : ''}`} />
                </button>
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
                    
                    return (
                      <div key={schema} className="space-y-0.5">
                        {/* Schema Node */}
                        <div 
                          onClick={() => {
                            setExpandedSchemas(prev => {
                              const next = { ...prev, [schema]: !prev[schema] };
                              if (next[schema] && !tablesBySchema[schema]) {
                                fetchTables(activeConnId, schema);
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
                            {tables.length === 0 ? (
                              <div className="text-[10px] text-slate-600 italic py-0.5 px-2">No tables</div>
                            ) : (
                              tables.map(table => {
                                const key = `${schema}.${table.name}`;
                                const isTableExpanded = !!expandedTables[key];
                                const columns = columnsByTable[key] || [];
                                
                                return (
                                  <div key={table.name} className="space-y-0.5">
                                    {/* Table Node */}
                                    <div 
                                      onClick={() => {
                                        setExpandedTables(prev => {
                                          const next = { ...prev, [key]: !prev[key] };
                                          if (next[key] && !columnsByTable[key]) {
                                            fetchColumns(activeConnId, schema, table.name);
                                          }
                                          return next;
                                        });
                                      }}
                                      className="flex items-center gap-1.5 py-0.5 px-1.5 hover:bg-slate-950/60 rounded cursor-pointer text-slate-300 hover:text-slate-100 transition-colors"
                                    >
                                      <span className={`text-[8px] text-slate-500 transform transition-transform duration-100 w-2 text-center ${isTableExpanded ? 'rotate-90' : ''}`}>
                                        ▶
                                      </span>
                                      <span className="truncate" title={table.name}>{table.name}</span>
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
            </div>
          )}
        </aside>

        {/* Main SQL Editor Workspace */}
        <main className="flex-1 flex flex-col min-h-0 bg-[#06080e] overflow-hidden">
          {activeConnection ? (
            <div className="flex-1 flex flex-col min-h-0">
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
                    onClick={() => setSql('')}
                    className="px-2.5 py-1 text-slate-400 hover:text-slate-200 hover:bg-slate-900 rounded border border-transparent text-xs font-semibold transition-all"
                  >
                    Clear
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
                        <div className="h-full w-full overflow-auto p-1">
                          <table className="w-full text-left border-collapse text-xs font-mono select-text relative">
                            <thead>
                              <tr className="border-b border-slate-800 bg-[#080d17] sticky top-0 z-10">
                                <th className="py-2.5 px-3 text-slate-500 font-bold border-r border-slate-900/60 w-12 text-center">#</th>
                                {queryResult.fields.map((field, idx) => (
                                  <th key={idx} className="py-2.5 px-3 text-slate-300 font-bold border-r border-slate-900/60 font-semibold">
                                    {field.name}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {queryResult.rows.map((row, rowIdx) => (
                                <tr key={rowIdx} className="border-b border-slate-900/40 hover:bg-slate-900/30 transition-colors">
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
                  ) : (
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
                  )}
                </div>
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

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Database *
                </label>
                <input 
                  type="text" 
                  name="database" 
                  value={formData.database} 
                  onChange={handleFormChange}
                  required
                  className="w-full bg-slate-900/50 border border-slate-800/80 focus:border-indigo-500/80 text-sm rounded-xl py-2 px-3 focus:outline-none transition-all"
                />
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
    </div>
  );
}

export default App;
