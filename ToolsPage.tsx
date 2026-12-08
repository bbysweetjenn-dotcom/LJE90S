import { useMemo, useState } from 'react';
import { Search, Lock, Wrench } from 'lucide-react';
import { TOOL_CATEGORIES, type Tool } from './tools';
import type { PageId } from './Navbar';
import { useAuth } from './AuthContext';

interface ToolsPageProps {
  onNavigate: (page: PageId) => void;
}

function slugifyToolName(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function ToolsPage({ onNavigate }: ToolsPageProps) {
  const [query, setQuery] = useState('');
  const { user } = useAuth();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOOL_CATEGORIES;
    return TOOL_CATEGORIES.map((cat) => ({
      ...cat,
      tools: cat.tools.filter((t) => t.name.toLowerCase().includes(q)),
    })).filter((cat) => cat.tools.length > 0);
  }, [query]);

  function openTool(tool: Tool) {
    if (!user) {
      onNavigate('auth');
      return;
    }
    const target = tool.route === 'soon' ? slugifyToolName(tool.name) : tool.route;
    onNavigate(`tool-${target}` as PageId);
  }

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-light/40 bg-brand/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-brand-light">
            <Wrench size={14} />
            Tools LJE90S
          </span>
          <h1 className="mt-4 text-4xl font-extrabold text-white md:text-5xl">TOOLS</h1>
          <p className="mt-2 text-sm font-medium text-slate-700">
            Semua tools kreator Roblox dalam satu tempat.
          </p>
        </div>

        <div className="relative mx-auto mt-8 max-w-xl">
          <Search
            size={18}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari tools..."
            className="w-full rounded-2xl border border-white/80 bg-white/60 py-3.5 pl-11 pr-4 text-sm text-indigo-950 placeholder:text-indigo-900/60 outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-300/50 backdrop-blur-md"
          />
        </div>

        {filtered.length === 0 && (
          <p className="mt-16 text-center text-sm font-medium text-slate-700">
            Tools tidak ditemukan. Coba kata kunci lain.
          </p>
        )}

        <div className="mt-12 space-y-14">
          {filtered.map((cat) => (
            <section key={cat.title}>
              <h2 className="mb-5 flex items-center gap-3 text-sm font-black uppercase tracking-[0.25em] text-brand-light">
                <span className="h-px w-8 bg-brand-light/60" />
                {cat.title}
              </h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {cat.tools.map((tool) => {
                  const needsLogin = !user;
                  return (
                    <button
                      key={tool.name}
                      onClick={() => openTool(tool)}
                      className="tool-card group relative flex flex-col items-center gap-3 rounded-2xl border border-white/70 bg-white/50 px-4 py-6 text-center"
                    >
                      {needsLogin && (
                        <span className="absolute right-2.5 top-2.5 rounded-md bg-brand/30 p-1 text-brand-light">
                          <Lock size={12} />
                        </span>
                      )}
                      <span className="tool-icon flex h-11 w-11 items-center justify-center rounded-xl bg-violet-200/70 text-violet-800">
                        <tool.icon size={22} />
                      </span>
                      <span className="text-xs font-semibold leading-snug text-slate-800 group-hover:text-violet-950">
                        {tool.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
