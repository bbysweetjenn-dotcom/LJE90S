import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

/* =====================================================================
 *  LJE90S STUDIO - Auth & "database" lokal (100% LocalStorage)
 *  Tanpa Supabase / Bolt Database.
 *
 *  PERINGATAN KEAMANAN: semua data tersimpan di browser pengguna, jadi
 *  sistem ini hanya cocok sebagai pembatas tampilan (UI gate). Siapa pun
 *  yang paham DevTools bisa mengubah LocalStorage di browsernya sendiri.
 * ===================================================================== */

export type Role = 'user' | 'admin' | 'owner';

export interface LocalUser {
  id: string;
  email: string;
  app_metadata: { role: Role };
}

export interface StoredUser {
  id: string;
  email: string;
  hash: string;
  role: 'user' | 'admin';
  createdAt: number;
}

export interface Entitlement {
  plan: 'vip' | 'premium';
  expiresAt: number;
}

export const OWNER_EMAIL = 'owner@lje90.com';
/** SHA-256 dari "lje90|owner@lje90.com|<password owner>" - password tidak ditulis polos. */
const DEFAULT_OWNER_HASH = '48446985273a52d52c8d54b9a49b93ca01eba265c6e5813809f3461cba3ac511';
export const DEFAULT_VIP_CODE = 'LJE90-VIP';
export const VIP_DAYS = 10;
export const PREMIUM_DAYS = 90;
const DAY_MS = 86_400_000;

export const KEYS = {
  users: 'lje90_users',
  session: 'lje90_session',
  vip: 'lje90_vip',
  code: 'lje90_vip_code',
  disabled: 'lje90_disabled_tools',
  ownerHash: 'lje90_owner_hash',
} as const;

/* ---------- storage primitives ---------- */

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* penyimpanan penuh / diblokir */
  }
  window.dispatchEvent(new Event('lje90-db'));
}

/** Hook reaktif: ikut berubah saat data LocalStorage diubah di mana pun. */
export function useDb<T>(key: string, fallback: T): T {
  const fb = useRef(fallback);
  const [value, setValue] = useState<T>(() => read(key, fallback));
  useEffect(() => {
    const sync = () => setValue(read(key, fb.current));
    window.addEventListener('lje90-db', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('lje90-db', sync);
      window.removeEventListener('storage', sync);
    };
  }, [key]);
  return value;
}

/* ---------- hashing ---------- */

async function hashPassword(email: string, password: string): Promise<string> {
  if (!crypto?.subtle) throw new Error('NO_CRYPTO');
  const data = new TextEncoder().encode(`lje90|${email.toLowerCase()}|${password}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/* ---------- operasi data (dipakai Owner Panel / Admin) ---------- */

export const Db = {
  users: () => read<StoredUser[]>(KEYS.users, []),
  setUsers: (u: StoredUser[]) => write(KEYS.users, u),

  vip: () => read<Record<string, Entitlement>>(KEYS.vip, {}),
  grantVip(email: string, plan: 'vip' | 'premium') {
    const map = Db.vip();
    map[email.trim().toLowerCase()] = {
      plan,
      expiresAt: Date.now() + (plan === 'vip' ? VIP_DAYS : PREMIUM_DAYS) * DAY_MS,
    };
    write(KEYS.vip, map);
  },
  revokeVip(email: string) {
    const map = Db.vip();
    delete map[email.trim().toLowerCase()];
    write(KEYS.vip, map);
  },

  vipCode: () => read<string>(KEYS.code, DEFAULT_VIP_CODE),
  setVipCode: (c: string) => write(KEYS.code, c.trim()),

  disabled: () => read<string[]>(KEYS.disabled, []),
  setDisabled: (list: string[]) => write(KEYS.disabled, list),

  setRole(email: string, role: 'user' | 'admin') {
    Db.setUsers(Db.users().map((u) => (u.email === email ? { ...u, role } : u)));
  },
  deleteUser(email: string) {
    Db.setUsers(Db.users().filter((u) => u.email !== email));
    Db.revokeVip(email);
  },

  async changeOwnerPassword(newPassword: string) {
    write(KEYS.ownerHash, await hashPassword(OWNER_EMAIL, newPassword));
  },

  exportAll() {
    const out: Record<string, unknown> = {};
    Object.values(KEYS).forEach((k) => {
      if (k !== KEYS.session) out[k] = read<unknown>(k, null);
    });
    return JSON.stringify(out, null, 2);
  },
  importAll(json: string) {
    const data = JSON.parse(json) as Record<string, unknown>;
    Object.values(KEYS).forEach((k) => {
      if (k !== KEYS.session && data[k] !== undefined && data[k] !== null) write(k, data[k]);
    });
  },
};

export function activeEntitlement(map: Record<string, Entitlement>, email?: string | null) {
  if (!email) return null;
  const e = map[email.toLowerCase()];
  return e && e.expiresAt > Date.now() ? e : null;
}

/* ---------- Auth context ---------- */

interface AuthContextValue {
  session: null;
  user: LocalUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionEmail, setSessionEmail] = useState<string | null>(() =>
    read<{ email: string } | null>(KEYS.session, null)?.email ?? null
  );
  const users = useDb<StoredUser[]>(KEYS.users, []);

  // Role SELALU dihitung ulang dari data tersimpan, bukan dari session.
  const user = useMemo<LocalUser | null>(() => {
    if (!sessionEmail) return null;
    if (sessionEmail === OWNER_EMAIL) {
      return { id: 'owner', email: OWNER_EMAIL, app_metadata: { role: 'owner' } };
    }
    const found = users.find((u) => u.email === sessionEmail);
    if (!found) return null;
    return { id: found.id, email: found.email, app_metadata: { role: found.role } };
  }, [sessionEmail, users]);

  function startSession(email: string) {
    write(KEYS.session, { email });
    setSessionEmail(email);
  }

  async function signIn(rawEmail: string, password: string) {
    const email = rawEmail.trim().toLowerCase();
    try {
      const hash = await hashPassword(email, password);
      if (email === OWNER_EMAIL) {
        const expected = read<string>(KEYS.ownerHash, DEFAULT_OWNER_HASH);
        if (hash !== expected) return 'Email atau password salah. Coba lagi.';
        startSession(email);
        return null;
      }
      const found = Db.users().find((u) => u.email === email);
      if (!found || found.hash !== hash) return 'Email atau password salah. Coba lagi.';
      startSession(email);
      return null;
    } catch {
      return 'Browser ini tidak mendukung enkripsi (butuh HTTPS). Coba browser lain.';
    }
  }

  async function signUp(rawEmail: string, password: string) {
    const email = rawEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Format email tidak valid.';
    if (password.length < 6) return 'Password minimal 6 karakter.';
    if (email === OWNER_EMAIL || Db.users().some((u) => u.email === email)) {
      return 'Email sudah terdaftar. Silakan masuk.';
    }
    try {
      const hash = await hashPassword(email, password);
      Db.setUsers([
        ...Db.users(),
        { id: crypto.randomUUID(), email, hash, role: 'user', createdAt: Date.now() },
      ]);
      startSession(email);
      return null;
    } catch {
      return 'Pendaftaran gagal. Coba lagi.';
    }
  }

  async function signOut() {
    try {
      localStorage.removeItem(KEYS.session);
    } catch {
      /* ignore */
    }
    setSessionEmail(null);
  }

  return (
    <AuthContext.Provider value={{ session: null, user, loading: false, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
