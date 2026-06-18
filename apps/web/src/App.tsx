import { useState, useEffect } from 'react';
import { 
  Database, Terminal, HelpCircle, Server, 
  Activity, CheckCircle2, AlertCircle, Plus, 
  Trash2, Edit3, RefreshCw, X, ShieldAlert 
} from 'lucide-react';
import { Connection } from '@pg-workbench/shared';

interface HealthData {
  status: string;
  timestamp: string;
  service: string;
}

const API_BASE = 'http://localhost:5057/api';

function App() {
  // Connections and health states
  const [connections, setConnections] = useState<Connection[]>([]);
  const [activeConnId, setActiveConnId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  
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
    
    // Poll API Health
    const interval = setInterval(fetchHealth, 5000);
    return () => clearInterval(interval);
  }, []);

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
      password: '', // blank password field unless changing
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

      // For existing connection, if password is empty, test using backend saved pass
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
    // Temporary loading state for this ID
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

    // Simple local validation
    if (!formData.name.trim()) return setSubmitError('Connection Name is required');
    if (!formData.host.trim()) return setSubmitError('Host is required');
    if (!formData.database.trim()) return setSubmitError('Database name is required');
    if (!formData.username.trim()) return setSubmitError('Username is required');

    const method = editingConn ? 'PUT' : 'POST';
    const url = editingConn ? `${API_BASE}/connections/${editingConn.id}` : `${API_BASE}/connections`;
    
    // Omit password on PUT if user left it blank (meaning no change)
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

      // Refresh connection list
      await fetchConnections();
      
      // Auto-select connection if creating the first one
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
      <header className="border-b border-slate-800/50 bg-[#080d1a]/70 backdrop-blur-md sticky top-0 z-40 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/20 animate-pulse">
            <Database className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
              pg-workbench
            </h1>
            <span className="text-[10px] text-indigo-400 font-mono tracking-wider">MVP ENVIRONMENT</span>
          </div>
        </div>
        
        {/* Active connection display */}
        <div className="flex items-center gap-4">
          {activeConnection ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800/80 text-xs font-mono text-emerald-400 shadow-sm shadow-emerald-500/5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping"></span>
              Active: {activeConnection.name} ({activeConnection.database})
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800/80 text-xs font-mono text-slate-400">
              <span className="h-2 w-2 rounded-full bg-amber-400"></span>
              No Connection Selected
            </div>
          )}
          
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800/80 text-xs font-mono">
            <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse"></span>
            LOCAL-FIRST MODE
          </div>
        </div>
      </header>

      {/* Workspace Area */}
      <div className="flex-1 flex flex-col lg:flex-row">
        
        {/* Sidebar: Connections Panel */}
        <aside className="w-full lg:w-80 border-r border-slate-900/80 bg-[#080d1a]/40 p-5 flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-400 tracking-wider uppercase">Connections</h2>
            <button 
              onClick={handleOpenCreateModal}
              className="p-1.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white rounded-lg flex items-center justify-center shadow-lg shadow-indigo-600/10 transition-all"
              title="Add Database Connection"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Connection List */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {uiLoading ? (
              <div className="text-center py-8 px-4 text-slate-500">
                <RefreshCw className="h-6 w-6 mx-auto mb-2 text-indigo-400 animate-spin" />
                <p className="text-xs">Loading connections...</p>
              </div>
            ) : connections.length === 0 ? (
              <div className="text-center py-8 px-4 rounded-2xl border border-dashed border-slate-800/80 text-slate-500">
                <Database className="h-8 w-8 mx-auto mb-2 text-slate-600" />
                <p className="text-xs">No saved connections.</p>
                <button
                  onClick={handleOpenCreateModal}
                  className="mt-3 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                >
                  Create Connection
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
                    className={`group relative overflow-hidden rounded-xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      isActive 
                        ? 'border-indigo-500/50 bg-indigo-950/10 shadow-lg shadow-indigo-500/5' 
                        : 'border-slate-800/80 hover:border-slate-700/80 bg-slate-950/20'
                    }`}
                  >
                    {/* Visual glow indicator */}
                    {isActive && (
                      <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
                    )}
                    
                    <div className="flex items-start justify-between">
                      <div className="flex gap-2.5">
                        <Database className={`h-4.5 w-4.5 mt-0.5 ${isActive ? 'text-indigo-400' : 'text-slate-400'}`} />
                        <div>
                          <h4 className="text-sm font-semibold text-slate-200 group-hover:text-white transition-colors leading-tight">
                            {conn.name}
                          </h4>
                          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {conn.host}:{conn.port}
                          </p>
                        </div>
                      </div>
                      
                      {/* Interactive indicator */}
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        isActive 
                          ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/25' 
                          : 'bg-slate-900 text-slate-500'
                      }`}>
                        {conn.sslMode !== 'disable' ? 'SSL' : 'TCP'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-900/60 pt-2 mt-1">
                      <span className="text-[10px] text-slate-500 font-mono truncate max-w-[110px]">
                        db: {conn.database}
                      </span>
                      
                      <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => handleTestSavedConnection(conn.id, e)}
                          disabled={isTesting}
                          className="p-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-300 rounded border border-slate-800/80"
                          title="Test Connection"
                        >
                          <RefreshCw className={`h-3 w-3 ${isTesting ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditModal(conn);
                          }}
                          className="p-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-300 rounded border border-slate-800/80"
                          title="Edit Connection"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          onClick={(e) => handleDeleteConnection(conn.id, e)}
                          className="p-1 bg-slate-900 hover:bg-red-950 hover:text-red-400 text-slate-400 rounded border border-slate-800/80"
                          title="Delete Connection"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Placeholders for subsequent phases */}
          <div className="border-t border-slate-900/80 pt-4 space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2 px-2 py-1.5 opacity-50 cursor-not-allowed">
              <Terminal className="h-4 w-4" /> Schema Explorer (Phase 2)
            </div>
            <div className="flex items-center gap-2 px-2 py-1.5 opacity-50 cursor-not-allowed">
              <Terminal className="h-4 w-4" /> SQL Editor (Phase 3)
            </div>
          </div>
        </aside>

        {/* Main Workspace Dashboard */}
        <main className="flex-1 p-8 overflow-y-auto">
          {activeConnection ? (
            <div className="max-w-4xl space-y-8">
              
              {/* Active Connection Dashboard Banner */}
              <div className="relative overflow-hidden rounded-3xl border border-indigo-500/20 bg-indigo-950/5 p-8 shadow-2xl backdrop-blur-sm">
                <div className="absolute top-0 right-0 -mt-10 -mr-10 h-40 w-40 rounded-full bg-indigo-500/5 blur-3xl"></div>
                
                <span className="px-2.5 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-[10px] font-bold text-indigo-400 uppercase tracking-wider">
                  Connected Database
                </span>
                <h2 className="text-3xl font-extrabold text-white mt-3">
                  {activeConnection.name}
                </h2>
                <p className="text-sm text-slate-400 mt-2 max-w-xl">
                  You are currently connected to database <strong className="text-slate-200 font-semibold">{activeConnection.database}</strong> as user <strong className="text-slate-200 font-semibold">{activeConnection.username}</strong>. Schema browsing and query running will be enabled in the upcoming phases.
                </p>

                <div className="mt-6 flex flex-wrap gap-4">
                  <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs font-mono">
                    <span className="text-slate-500">Host:</span>
                    <span className="text-slate-300 font-semibold">{activeConnection.host}</span>
                  </div>
                  <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs font-mono">
                    <span className="text-slate-500">Port:</span>
                    <span className="text-slate-300 font-semibold">{activeConnection.port}</span>
                  </div>
                  <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs font-mono">
                    <span className="text-slate-500">SSL Mode:</span>
                    <span className="text-slate-300 font-semibold uppercase">{activeConnection.sslMode}</span>
                  </div>
                </div>
              </div>

              {/* Service Health Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* API Health */}
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/20 p-6 flex flex-col justify-between shadow-xl">
                  <div className="flex items-start justify-between">
                    <div className="h-12 w-12 rounded-xl bg-slate-900 border border-slate-800/80 flex items-center justify-center">
                      <Server className="h-6 w-6 text-indigo-400" />
                    </div>
                    {healthError ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-950/40 text-red-400 border border-red-900/30 flex items-center gap-1">
                        <AlertCircle className="h-3.5 w-3.5" /> Disconnected
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950/40 text-emerald-400 border border-emerald-900/30 flex items-center gap-1 shadow-sm shadow-emerald-500/10">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Healthy
                      </span>
                    )}
                  </div>
                  
                  <div className="mt-4">
                    <h3 className="text-lg font-bold text-white">Express Backend API</h3>
                    <p className="text-sm text-slate-400 mt-1">
                      Runs the metadata storage engine, connection management, SQL processing, and AI integrations.
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-900/80 space-y-3">
                    {healthError ? (
                      <div className="bg-red-950/20 border border-red-900/20 rounded-lg p-3 text-xs text-red-400 font-mono">
                        Error: {healthError}
                      </div>
                    ) : health ? (
                      <div className="space-y-2 text-xs font-mono">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Service:</span>
                          <span className="text-slate-300 font-semibold">{health.service}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">API Status:</span>
                          <span className="text-emerald-400 font-semibold">{health.status}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Reported Time:</span>
                          <span className="text-slate-400">{new Date(health.timestamp).toLocaleTimeString()}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 italic">No health data retrieved</div>
                    )}
                    
                    <button 
                      onClick={fetchHealth}
                      className="w-full mt-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl border border-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      Test Endpoint
                    </button>
                  </div>
                </div>

                {/* PG Test Tool */}
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/20 p-6 flex flex-col justify-between shadow-xl">
                  <div className="flex items-start justify-between">
                    <div className="h-12 w-12 rounded-xl bg-slate-900 border border-slate-800/80 flex items-center justify-center">
                      <Database className="h-6 w-6 text-indigo-400" />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950/40 text-emerald-400 border border-emerald-900/30 flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Tested
                    </span>
                  </div>

                  <div className="mt-4">
                    <h3 className="text-lg font-bold text-white">Database Verification</h3>
                    <p className="text-sm text-slate-400 mt-1">
                      Run a validation check on your current credentials to verify active read-write authorization.
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-900/80">
                    <button 
                      onClick={(e) => handleTestSavedConnection(activeConnection.id, e)}
                      className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-lg shadow-indigo-600/10"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Test Connection Live
                    </button>
                  </div>
                </div>

              </div>

            </div>
          ) : (
            <div className="h-full flex items-center justify-center">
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

      {/* Form Modal (Glassmorphism Overlay) */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm transition-all animate-fade-in">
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

              {/* Live test results in modal */}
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

              {/* Modal Actions */}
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
      <footer className="border-t border-slate-800/30 bg-[#080d1a]/30 px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500 mt-auto">
        <p>© 2026 pg-workbench. Local MVP Environment.</p>
        <div className="flex items-center gap-6 font-mono text-[10px]">
          <span className="flex items-center gap-1">
            <Terminal className="h-3.5 w-3.5" /> CLI Scripts
          </span>
          <span className="flex items-center gap-1">
            <HelpCircle className="h-3.5 w-3.5" /> Phase 1 Live
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
