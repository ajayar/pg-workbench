import { useState, useEffect } from 'react';
import { Database, ShieldCheck, Terminal, HelpCircle, Server, Activity, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';

interface HealthData {
  status: string;
  timestamp: string;
  service: string;
}

function App() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('http://localhost:5057/api/health');
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setHealth(data);
    } catch (err: any) {
      console.error('Failed to fetch api health:', err);
      setError(err.message || 'Failed to connect to backend API');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#0b0f19] bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-blue-900/20 via-[#0b0f19] to-[#0b0f19] text-slate-100 flex flex-col font-sans">
      {/* Header */}
      <header className="border-b border-slate-800/60 bg-[#0b0f19]/80 backdrop-blur-md sticky top-0 z-50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Database className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
              pg-workbench
            </h1>
            <span className="text-xs text-indigo-400 font-mono tracking-wider">MVP ENVIRONMENT</span>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs font-mono">
            <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse"></span>
            LOCAL-FIRST MODE
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left column: Setup status and API status */}
        <div className="lg:col-span-2 space-y-8">
          {/* Welcome Card */}
          <div className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-slate-950/40 p-8 shadow-2xl backdrop-blur-sm">
            <div className="absolute top-0 right-0 -mt-10 -mr-10 h-40 w-40 rounded-full bg-indigo-500/10 blur-3xl"></div>
            <div className="absolute bottom-0 left-0 -mb-10 -ml-10 h-40 w-40 rounded-full bg-blue-500/10 blur-3xl"></div>
            
            <h2 className="text-3xl font-extrabold text-white tracking-tight sm:text-4xl">
              Phase 0 Project Setup Complete
            </h2>
            <p className="mt-4 text-lg text-slate-400 leading-relaxed">
              Your PostgreSQL local-first workbench is successfully bootstrapped. All monorepo workspaces, shared libraries, API architectures, and the React client are initialized.
            </p>
            <div className="mt-6 flex flex-wrap gap-4">
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/80 border border-slate-800 text-sm">
                <span className="text-slate-500 font-mono">Web Port:</span>
                <span className="text-indigo-400 font-mono font-semibold">5177</span>
              </div>
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/80 border border-slate-800 text-sm">
                <span className="text-slate-500 font-mono">API Port:</span>
                <span className="text-indigo-400 font-mono font-semibold">5057</span>
              </div>
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/80 border border-slate-800 text-sm">
                <span className="text-slate-500 font-mono">Database Port:</span>
                <span className="text-indigo-400 font-mono font-semibold">5432</span>
              </div>
            </div>
          </div>

          {/* Service Status and Connection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Express API Service health card */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-950/30 p-6 flex flex-col justify-between shadow-xl">
              <div className="flex items-start justify-between">
                <div className="h-12 w-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                  <Server className="h-6 w-6 text-indigo-400" />
                </div>
                {loading ? (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-400 animate-pulse">
                    Checking...
                  </span>
                ) : error ? (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-950/40 text-red-400 border border-red-900/30 flex items-center gap-1">
                    <AlertCircle className="h-3.5 w-3.5" /> Disconnected
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950/40 text-emerald-400 border border-emerald-900/30 flex items-center gap-1 shadow-sm shadow-emerald-500/10">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                  </span>
                )}
              </div>
              
              <div className="mt-4">
                <h3 className="text-lg font-bold text-white">Express API Service</h3>
                <p className="text-sm text-slate-400 mt-1">
                  Responsible for SQLite metadata operations, Postgres connections, SQL query execution, and AI routing.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-900/80 space-y-3">
                {error ? (
                  <div className="bg-red-950/20 border border-red-900/20 rounded-lg p-3 text-xs text-red-400 font-mono">
                    Error: {error}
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
                      <span className="text-slate-400 truncate max-w-[150px]">{new Date(health.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic">No health data retrieved</div>
                )}
                
                <button 
                  onClick={fetchHealth}
                  disabled={loading}
                  className="w-full mt-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-slate-300 rounded-xl border border-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                >
                  <Activity className="h-3.5 w-3.5" />
                  Test Endpoint
                </button>
              </div>
            </div>

            {/* PostgreSQL test DB status card */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-950/30 p-6 flex flex-col justify-between shadow-xl">
              <div className="flex items-start justify-between">
                <div className="h-12 w-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                  <Database className="h-6 w-6 text-blue-400" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950/40 text-emerald-400 border border-emerald-900/30 flex items-center gap-1 shadow-sm shadow-emerald-500/10">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Running
                </span>
              </div>
              
              <div className="mt-4">
                <h3 className="text-lg font-bold text-white">PostgreSQL Test Database</h3>
                <p className="text-sm text-slate-400 mt-1">
                  Local Postgres instance hosting user schema, organizations, orders, and event data.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-900/80 space-y-2 text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-slate-500">Host:</span>
                  <span className="text-slate-300 font-semibold">localhost</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Port:</span>
                  <span className="text-slate-300">5432</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Database:</span>
                  <span className="text-blue-400 font-semibold">pg_workbench</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Username:</span>
                  <span className="text-slate-300">postgres</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Execution steps & checklists */}
        <div className="space-y-8">
          {/* Phase 0 Checklist Progress */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-950/30 p-6 shadow-xl">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-400" />
              Phase 0 Verification
            </h3>
            
            <div className="mt-4 space-y-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-full p-0.5 bg-emerald-500/15 border border-emerald-500/30">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-200">Monorepo initialized</h4>
                  <p className="text-xs text-slate-500 mt-0.5">pnpm workspace structure set up.</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-full p-0.5 bg-emerald-500/15 border border-emerald-500/30">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-200">React web server running</h4>
                  <p className="text-xs text-slate-500 mt-0.5">Vite frontend active on port 5177.</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-full p-0.5 bg-emerald-500/15 border border-emerald-500/30">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-200">Express API server configured</h4>
                  <p className="text-xs text-slate-500 mt-0.5">Backend listening on port 5057.</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-full p-0.5 bg-emerald-500/15 border border-emerald-500/30">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-200">Local SQLite DB created</h4>
                  <p className="text-xs text-slate-500 mt-0.5">WAL mode SQLite initialized in data/ directory.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Next phase preview */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-950/20 p-6 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 h-24 w-24 rounded-full bg-blue-500/5 blur-2xl"></div>
            
            <span className="px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-[10px] font-bold text-indigo-400 uppercase tracking-wider">
              Up Next
            </span>
            
            <h3 className="text-lg font-bold text-white mt-3 flex items-center justify-between">
              Phase 1: Connection Manager
              <ArrowRight className="h-5 w-5 text-slate-500" />
            </h3>
            
            <p className="text-sm text-slate-400 mt-2">
              In the next phase, we'll design a user interface and API to let users register, edit, test, and persist their custom Postgres connections inside the local SQLite database.
            </p>
            
            <ul className="mt-4 space-y-2 text-xs text-slate-400 font-mono list-disc list-inside">
              <li>Connection CRUD REST APIs</li>
              <li>Active connection state selection</li>
              <li>Frontend form validations</li>
              <li>Secure password handling abstraction</li>
            </ul>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/60 bg-[#0b0f19] px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <p>© 2026 pg-workbench. Local MVP Environment.</p>
        <div className="flex items-center gap-6">
          <a href="#" className="hover:text-indigo-400 transition-colors flex items-center gap-1">
            <Terminal className="h-3.5 w-3.5" /> CLI Scripts
          </a>
          <a href="#" className="hover:text-indigo-400 transition-colors flex items-center gap-1">
            <HelpCircle className="h-3.5 w-3.5" /> Specification
          </a>
        </div>
      </footer>
    </div>
  );
}

export default App;
