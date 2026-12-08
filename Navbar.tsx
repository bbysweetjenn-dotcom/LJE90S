import { useEffect, useRef, useState } from 'react';
import { Menu, X, ChevronDown, Coins, LogIn, LogOut } from 'lucide-react';
import Logo3D from './Logo3D';
import { useAuth } from './AuthContext';

export type PageId =
  | 'home'
  | 'tools'
  | 'store'
  | 'supporter'
  | 'auth'
  | 'admin'
  | `tool-${string}`
  | 'tool-music-approved'
  | 'tool-robux-calculator'
  | 'tool-lua-cleaner'
  | 'tool-color-palette'
  | 'tool-udim2-converter'
  | 'tool-ai-assistant'
  | 'tool-animation-id-manager';

interface NavbarProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
}

export default function Navbar({ page, onNavigate }: NavbarProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const { user, signOut } = useAuth();
  const isAdmin = user?.app_metadata?.role === 'admin';

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const go = (p: PageId) => {
    onNavigate(p);
    setToolsOpen(false);
    setMobileOpen(false);
  };

  const mainLinks: { label: string; page: PageId }[] = [
    { label: 'HOME', page: 'home' },
    { label: 'TOOLS', page: 'tools' },
    { label: 'STORE', page: 'store' },
    { label: 'SUPPORTER', page: 'supporter' },
  ];

  const linkClass = (p: PageId) => {
    const active = p === page || (p === 'tools' && page.startsWith('tool-'));
    return `rounded-lg px-3 py-2 text-sm font-semibold tracking-wide transition-colors ${
      active ? 'text-violet-800' : 'text-slate-800 hover:text-violet-800'
    }`;
  };

  const dropdownItems: { label: string; page: PageId }[] = [
    { label: 'Semua Tools', page: 'tools' },
    { label: 'Roblox Music Approved', page: 'tool-music-approved' },
    { label: 'Kalkulator Robux', page: 'tool-robux-calculator' },
    { label: 'Lua Cleaner', page: 'tool-lua-cleaner' },
    { label: 'Color Palette', page: 'tool-color-palette' },
    { label: 'UDim2 Converter', page: 'tool-udim2-converter' },
    { label: 'AI Assistant', page: 'tool-ai-assistant' },
  ];

  function renderAuthButtons(mobile = false) {
    if (user) {
      return (
        <button
          onClick={() => {
            signOut();
            setMobileOpen(false);
          }}
          className={`btn btn-ghost flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${
            mobile ? 'w-full' : ''
          }`}
        >
          <LogOut size={16} />
          KELUAR
        </button>
      );
    }
    return (
      <button
        onClick={() => go('auth')}
        className={`btn btn-ghost flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold ${
          mobile ? 'w-full' : ''
        }`}
      >
        <LogIn size={16} />
        MASUK
      </button>
    );
  }

  return (
    <header className="site-header sticky top-0 z-50 border-b border-white/70 bg-white/35 shadow-lg shadow-blue-900/10 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <button onClick={() => go('home')} className="flex items-center gap-3" aria-label="Beranda">
          <Logo3D size={38} hoverable />
          <span className="text-left leading-tight">
            <span className="block text-base font-extrabold tracking-tight text-white">
              LJE90S <span className="text-brand-light">STUDIO</span>
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-slate-700">
              Roblox Community
            </span>
          </span>
        </button>

        {/* Desktop */}
        <div className="hidden items-center gap-1 lg:flex">
          {mainLinks.map((l) =>
            l.label === 'TOOLS' ? (
              <div key={l.label} className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setToolsOpen((v) => !v)}
                  className={`${linkClass('tools')} flex items-center gap-1`}
                >
                  TOOLS
                  <ChevronDown
                    size={14}
                    className={`transition-transform ${toolsOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {toolsOpen && (
                  <div className="animate-fadeSlideDown absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-white/80 bg-white/75 shadow-2xl shadow-blue-900/20 backdrop-blur-xl">
                    {dropdownItems.map((item) => (
                      <button
                        key={item.page}
                        onClick={() => go(item.page)}
                        className="block w-full px-4 py-2.5 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-violet-100/80 hover:text-violet-900"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <button key={l.label} onClick={() => go(l.page)} className={linkClass(l.page)}>
                {l.label}
              </button>
            )
          )}
        </div>

        <div className="hidden items-center gap-3 lg:flex">
          {isAdmin && (
            <button
              onClick={() => go('admin')}
              className="btn btn-ghost rounded-xl px-4 py-2.5 text-sm font-bold"
            >
              ADMIN
            </button>
          )}
          <button
            onClick={() => go('store')}
            className="btn btn-primary flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold"
          >
            <Coins size={16} />
            TOP UP
          </button>
          {renderAuthButtons()}
        </div>

        {/* Mobile toggle */}
        <button
          className="rounded-lg p-2 text-white hover:bg-white/10 lg:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Buka menu"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="animate-fadeSlideDown space-y-1 border-t border-white/70 bg-white/55 px-4 py-4 backdrop-blur-xl lg:hidden">
          {mainLinks.map((l) => (
            <button
              key={l.label}
              onClick={() => go(l.page)}
              className={`block w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold ${
                page === l.page ? 'bg-violet-200/70 text-violet-900' : 'text-slate-800'
              }`}
            >
              {l.label}
            </button>
          ))}
          <div className="mt-2 flex flex-col gap-2">
            {isAdmin && (
              <button
                onClick={() => go('admin')}
                className="btn btn-ghost w-full rounded-xl px-4 py-2.5 text-sm font-bold"
              >
                ADMIN
              </button>
            )}
            <button
              onClick={() => go('store')}
              className="btn btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold"
            >
              <Coins size={16} />
              TOP UP
            </button>
            {renderAuthButtons(true)}
          </div>
        </div>
      )}
    </header>
  );
}
