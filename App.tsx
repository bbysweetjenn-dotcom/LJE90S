import { useDeferredValue, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import {
  Loader2,
  Copy,
  Check,
  Download,
  Trash2,
  Plus,
  Search,
  Crown,
  X,
  ArrowLeft,
  ExternalLink,
  RefreshCw,
  Wand2,
  Play,
  LayoutDashboard,
  LayoutGrid,
  Image as ImageIcon,
  Box,
  Type as TypeIcon,
  Paintbrush,
  Grid3x3,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCw,
  Eye,
  Upload,
  Lock,
} from 'lucide-react';
import {
  AuthProvider,
  useAuth,
  useDb,
  Db,
  KEYS,
  activeEntitlement,
  OWNER_EMAIL,
  DEFAULT_VIP_CODE,
  VIP_DAYS,
  PREMIUM_DAYS,
  type Entitlement,
  type StoredUser,
} from './AuthContext';
import Navbar, { type PageId } from './Navbar';
import HomePage from './HomePage';
import AuthPage from './AuthPage';
import ToolsPage from './ToolsPage';
import StorePage from './StorePage';
import SupporterPage from './SupporterPage';
import { TOOL_CATEGORIES } from './tools';
import { SlimeRain } from './Logo3D';

/* =====================================================================
 *  KONFIGURASI
 *  Semua data (user, VIP, kode VIP, tool aktif/mati) disimpan di
 *  LocalStorage lewat '@/context/AuthContext' - tanpa database/server.
 * ===================================================================== */

/** Tool yang butuh VIP. Hanya tool di daftar ini yang tetap terkunci. */
const VIP_TOOLS = ['Animation ID Manager'];
/** Kontak admin yang tampil di popup VIP. */
const ADMIN_DISCORD_ID = '1535777580471418990';

/* =====================================================================
 *  HELPER
 * ===================================================================== */

const slugify = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

/** Prefix wajib semua file download dari web ini. */
const FILE_PREFIX = 'LJE90STUDIO';
/** Nama default kalau user tidak mengisi nama. */
const DEFAULT_FILE_NAME = 'Animation';

/** Nama file aman: huruf besar/kecil dipertahankan, spasi jadi "_", simbol dibuang. */
function fileSlug(n: string): string {
  return n
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_-]+/gu, '')
    .replace(/_{2,}/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 60);
}

/** Nama acak/generik yang tidak boleh dipakai: file123, download, untitled, animation123, dst. */
const GENERIC_NAME = /^(file|download|downloads|untitled|unnamed|noname|tmp|temp|new|baru|animation|animasi|video|audio|image|gambar|lagu|song|music)\d+$|^(file|download|downloads|untitled|unnamed|noname|tmp|temp)$/i;

/** Hasilkan LJE90STUDIO_[Nama].ext dari nama apa pun. */
function brandName(filename: string, fallback = 'Hasil'): string {
  const dot = filename.lastIndexOf('.');
  const ext = dot > 0 ? filename.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, '') : '';
  let base = dot > 0 ? filename.slice(0, dot) : filename;
  base = fileSlug(base.replace(new RegExp(`^${FILE_PREFIX}[_\\- ]*`, 'i'), ''));
  if (!base || GENERIC_NAME.test(base)) base = fileSlug(fallback) || DEFAULT_FILE_NAME;
  return `${FILE_PREFIX}_${base}${ext}`;
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = brandName(filename);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadText(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  downloadBlob(filename, new Blob([content], { type: mime }));
}

function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

/** Escape teks agar aman ditaruh di dalam string Lua "..." */
const lua = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');

const luaName = (s: string, fallback: string) => lua(s.trim() || fallback);

function hexToRgb(hex: string) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const toHex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();

function safeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gambar tidak bisa dibaca'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal membuat PNG'))), 'image/png')
  );
}

function findTool(name: string) {
  for (const c of TOOL_CATEGORIES) {
    const t = c.tools.find((x) => x.name === name);
    if (t) return { tool: t, category: c.title };
  }
  return null;
}

type FlowerParticle = {
  id: number;
  left: number;
  size: number;
  delay: number;
  duration: number;
  color: 'white' | 'yellow';
  glyph: '✽' | '✿';
};

function FlowerRain() {
  const [flowers, setFlowers] = useState<FlowerParticle[]>([]);

  useEffect(() => {
    let nextId = 0;
    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('button')) return;
      const batch: FlowerParticle[] = Array.from({ length: 10 }, (_, index) => ({
        id: nextId++,
        left: Math.random() * 100,
        size: 14 + Math.random() * 18,
        delay: Math.random() * 0.35,
        duration: 1.7 + Math.random() * 0.55,
        color: index % 3 === 0 ? 'white' : 'yellow',
        glyph: index % 2 === 0 ? '✽' : '✿',
      }));
      setFlowers((current) => [...current.slice(-30), ...batch]);
      window.setTimeout(() => {
        const ids = new Set(batch.map((flower) => flower.id));
        setFlowers((current) => current.filter((flower) => !ids.has(flower.id)));
      }, 2400);
    };

    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  return (
    <div className="flower-rain" aria-hidden="true">
      {flowers.map((flower) => (
        <span
          key={flower.id}
          className={`flower-particle flower-${flower.color}`}
          style={{
            left: `${flower.left}%`,
            fontSize: `${flower.size}px`,
            animationDelay: `${flower.delay}s`,
            animationDuration: `${flower.duration}s`,
          }}
        >
          {flower.glyph}
        </span>
      ))}
    </div>
  );
}

/* =====================================================================
 *  KOMPONEN UI (Y2K Dreamy Sky)
 * ===================================================================== */

const fieldCls =
  'w-full rounded-xl border border-white/60 bg-white/55 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-600 outline-none transition focus:border-purple-500 focus:ring-2 focus:ring-purple-300/60';
const cardCls = 'glass-panel rounded-2xl border border-white/70 p-5';

function ToolPage({
  name,
  desc,
  onBack,
  wide,
  children,
}: {
  name: string;
  desc: string;
  onBack: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const info = findTool(name);
  const Icon = info?.tool.icon;
  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className={`mx-auto px-4 py-10 ${wide ? 'max-w-6xl' : 'max-w-4xl'}`}>
        <button
          onClick={onBack}
          className="mb-6 flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white"
        >
          <ArrowLeft size={16} />
          Kembali ke Tools
        </button>
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-light/40 bg-brand/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand-light">
            {Icon && <Icon size={14} />}
            {info?.category ?? 'TOOLS'}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold text-white">{name}</h1>
          <p className="mx-auto mt-1 max-w-xl text-sm text-slate-400">{desc}</p>
        </div>
        <div className="mt-8 space-y-5">{children}</div>
      </div>
    </div>
  );
}

function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`${cardCls} ${className}`}>
      {title && <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-brand-light">{title}</h2>}
      {children}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-slate-200">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function TI({
  value,
  onChange,
  placeholder,
  type = 'text',
  min,
  max,
}: {
  value: string | number;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  min?: number;
  max?: number;
}) {
  return (
    <input
      type={type}
      value={value}
      min={min}
      max={max}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={fieldCls}
    />
  );
}

function TA({
  value,
  onChange,
  placeholder,
  rows = 12,
  readOnly,
}: {
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  rows?: number;
  readOnly?: boolean;
}) {
  return (
    <textarea
      value={value}
      rows={rows}
      readOnly={readOnly}
      spellCheck={false}
      placeholder={placeholder}
      onChange={(e) => onChange?.(e.target.value)}
      className={`${fieldCls} resize-y font-mono text-[13px] leading-relaxed`}
    />
  );
}

function Sel({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: (string | { value: string; label: string })[];
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={fieldCls}>
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value;
        const l = typeof o === 'string' ? o : o.label;
        return (
          <option key={v} value={v} className="bg-[#0b1020]">
            {l}
          </option>
        );
      })}
    </select>
  );
}

function Btn({
  children,
  onClick,
  variant = 'primary',
  disabled,
  icon,
  small,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost';
  disabled?: boolean;
  icon?: ReactNode;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`btn btn-${variant} flex items-center justify-center gap-2 rounded-xl font-bold disabled:pointer-events-none disabled:opacity-40 ${
        small ? 'px-3 py-1.5 text-xs' : 'px-5 py-2.5 text-sm'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function CopyBtn({ text, label = 'Copy', small, disabled }: { text: string; label?: string; small?: boolean; disabled?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <Btn
      variant="ghost"
      small={small}
      disabled={disabled || !text}
      icon={done ? <Check size={small ? 13 : 15} /> : <Copy size={small ? 13 : 15} />}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }
      }}
    >
      {done ? 'Tersalin!' : label}
    </Btn>
  );
}

function DlBtn({
  filename,
  content,
  label = 'Download',
  mime,
  small,
}: {
  filename: string;
  content: string;
  label?: string;
  mime?: string;
  small?: boolean;
}) {
  return (
    <Btn
      variant="ghost"
      small={small}
      disabled={!content}
      icon={<Download size={small ? 13 : 15} />}
      onClick={() => downloadText(filename, content, mime)}
    >
      {label}
    </Btn>
  );
}

/** Area hasil standar: teks + tombol Copy + tombol Download. */
function Output({
  value,
  filename,
  title = 'Hasil',
  rows = 14,
  mime,
  dlLabel,
}: {
  value: string;
  filename: string;
  title?: string;
  rows?: number;
  mime?: string;
  dlLabel?: string;
}) {
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-widest text-brand-light">{title}</h2>
        <div className="flex gap-2">
          <CopyBtn text={value} small />
          <DlBtn filename={filename} content={value} mime={mime} label={dlLabel} small />
        </div>
      </div>
      <TA value={value} rows={rows} readOnly placeholder="Hasil akan muncul di sini setelah kamu menekan tombol aksi..." />
    </Card>
  );
}

function Notice({ kind = 'info', children }: { kind?: 'info' | 'ok' | 'err' | 'warn'; children: ReactNode }) {
  const map = {
    info: 'border-brand-light/30 bg-brand/10 text-slate-200',
    ok: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
    err: 'border-red-400/30 bg-red-500/10 text-red-200',
    warn: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
  } as const;
  return <div className={`rounded-xl border px-4 py-3 text-sm ${map[kind]}`}>{children}</div>;
}

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'ok' | 'warn' | 'bad' }) {
  const color = tone === 'ok' ? 'text-emerald-300' : tone === 'warn' ? 'text-amber-300' : tone === 'bad' ? 'text-red-300' : 'text-white';
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-center">
      <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
    </div>
  );
}

function FileDrop({
  accept,
  multiple,
  onFiles,
  label,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-white/15 bg-white/[0.02] px-4 py-8 text-sm font-semibold text-slate-300 transition hover:border-brand-light hover:bg-brand/10 hover:text-white"
      >
        <Plus size={20} className="text-brand-light" />
        {label}
      </button>
    </div>
  );
}

const nowStamp = () => new Date().toISOString().slice(0, 10);

/* =====================================================================
 *  TOOLS - CODING
 * ===================================================================== */

interface TP {
  onBack: () => void;
}

/* ---------- AI Assistant (Template Generator) ---------- */

type TemplateKey = 'Obby' | 'Tycoon' | 'Pet Simulator' | 'Admin';

function genObby(name: string, n: number) {
  return `-- ${name} - Obby (dibuat oleh LJE90S STUDIO)
-- Taruh Script ini di ServerScriptService.
-- Siapkan di Workspace:
--   Folder "Checkpoints" -> Part bernama 1, 2, 3, ... ${n}
--   Folder "KillBricks"  -> Part yang membunuh pemain saat disentuh

local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")

local GAME_NAME = "${lua(name)}"
local TOTAL_STAGES = ${n}

local checkpoints = Workspace:WaitForChild("Checkpoints")
local killBricks = Workspace:WaitForChild("KillBricks")

local function getStage(player)
	local stats = player:FindFirstChild("leaderstats")
	return stats and stats:FindFirstChild("Stage")
end

Players.PlayerAdded:Connect(function(player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	stats.Parent = player

	local stage = Instance.new("IntValue")
	stage.Name = "Stage"
	stage.Value = 0
	stage.Parent = stats

	player.CharacterAdded:Connect(function(character)
		local target = checkpoints:FindFirstChild(tostring(stage.Value))
		if target then
			task.wait(0.1)
			character:PivotTo(target.CFrame + Vector3.new(0, 4, 0))
		end
	end)
end)

for _, part in ipairs(checkpoints:GetChildren()) do
	local number = tonumber(part.Name)
	if number and part:IsA("BasePart") then
		part.Touched:Connect(function(hit)
			local player = Players:GetPlayerFromCharacter(hit.Parent)
			local stage = player and getStage(player)
			if stage and number > stage.Value then
				stage.Value = number
				if number >= TOTAL_STAGES then
					print(player.Name .. " menamatkan " .. GAME_NAME .. "!")
					player:SetAttribute("Finished", true)
				end
			end
		end)
	end
end

local function hookKill(part)
	if not part:IsA("BasePart") then return end
	part.Touched:Connect(function(hit)
		local humanoid = hit.Parent and hit.Parent:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then
			humanoid.Health = 0
		end
	end)
end

for _, part in ipairs(killBricks:GetChildren()) do
	hookKill(part)
end
killBricks.ChildAdded:Connect(hookKill)
`;
}

function genTycoon(name: string, n: number) {
  return `-- ${name} - Tycoon (dibuat oleh LJE90S STUDIO)
-- Taruh Script ini di ServerScriptService.
-- Siapkan di Workspace sebuah Model "Tycoon" berisi:
--   Part "ClaimPad"      -> disentuh untuk mengklaim tycoon
--   Folder "Droppers"    -> Part dropper (mengeluarkan balok uang)
--   Part "Collector"     -> balok uang yang menyentuhnya jadi Cash
--   Folder "Buttons"     -> Part tombol beli, atribut: Price (number), Item (nama di Purchasable)
--   Folder "Purchasable" -> Model/Part yang awalnya tersembunyi

local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")
local Debris = game:GetService("Debris")

local DROP_VALUE = 5
local DROP_INTERVAL = ${Math.max(1, Math.round(10 / n))}
local STARTING_CASH = 0

local tycoon = Workspace:WaitForChild("Tycoon")
local claimPad = tycoon:WaitForChild("ClaimPad")
local droppers = tycoon:WaitForChild("Droppers")
local collector = tycoon:WaitForChild("Collector")
local buttons = tycoon:WaitForChild("Buttons")
local purchasable = tycoon:WaitForChild("Purchasable")

local owner = nil

local function setVisible(item, visible)
	local parts = item:IsA("BasePart") and { item } or {}
	for _, d in ipairs(item:GetDescendants()) do
		if d:IsA("BasePart") then table.insert(parts, d) end
	end
	for _, p in ipairs(parts) do
		if p:GetAttribute("OriginalTransparency") == nil then
			p:SetAttribute("OriginalTransparency", p.Transparency)
		end
		p.Transparency = visible and p:GetAttribute("OriginalTransparency") or 1
		p.CanCollide = visible
	end
end

for _, item in ipairs(purchasable:GetChildren()) do
	setVisible(item, false)
end

local function getCash(player)
	local stats = player and player:FindFirstChild("leaderstats")
	return stats and stats:FindFirstChild("Cash")
end

Players.PlayerAdded:Connect(function(player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	stats.Parent = player
	local cash = Instance.new("IntValue")
	cash.Name = "Cash"
	cash.Value = STARTING_CASH
	cash.Parent = stats
end)

Players.PlayerRemoving:Connect(function(player)
	if owner == player then owner = nil end
end)

claimPad.Touched:Connect(function(hit)
	local player = Players:GetPlayerFromCharacter(hit.Parent)
	if player and not owner then
		owner = player
		print(player.Name .. " mengklaim tycoon ${lua(name)}")
	end
end)

collector.Touched:Connect(function(hit)
	local value = hit:GetAttribute("DropValue")
	if value and owner then
		local cash = getCash(owner)
		if cash then cash.Value += value end
		hit:Destroy()
	end
end)

task.spawn(function()
	while true do
		task.wait(DROP_INTERVAL)
		if owner then
			for _, dropper in ipairs(droppers:GetChildren()) do
				if dropper:IsA("BasePart") and dropper.Transparency < 1 then
					local drop = Instance.new("Part")
					drop.Size = Vector3.new(1, 1, 1)
					drop.Color = Color3.fromRGB(85, 255, 127)
					drop.Material = Enum.Material.Neon
					drop.Position = dropper.Position - Vector3.new(0, dropper.Size.Y / 2 + 1, 0)
					drop:SetAttribute("DropValue", DROP_VALUE)
					drop.Parent = Workspace
					Debris:AddItem(drop, 15)
				end
			end
		end
	end
end)

for _, button in ipairs(buttons:GetChildren()) do
	button.Touched:Connect(function(hit)
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if not player or player ~= owner then return end
		local price = button:GetAttribute("Price") or 0
		local item = purchasable:FindFirstChild(button:GetAttribute("Item") or "")
		local cash = getCash(player)
		if item and cash and cash.Value >= price then
			cash.Value -= price
			setVisible(item, true)
			button:Destroy()
		end
	end)
end
`;
}

function genPet(name: string, n: number) {
  return `-- ${name} - Pet Simulator (dibuat oleh LJE90S STUDIO)
-- Taruh Script ini di ServerScriptService.
-- Siapkan di Workspace:
--   Folder "Coins" -> Part dengan ClickDetector (klik untuk dapat koin)
--   Part "Egg"     -> dengan ProximityPrompt (tekan untuk menetaskan pet)
-- Aktifkan "Enable Studio Access to API Services" supaya DataStore bisa dites.

local Players = game:GetService("Players")
local DataStoreService = game:GetService("DataStoreService")
local Workspace = game:GetService("Workspace")

local store = DataStoreService:GetDataStore("${lua(name.replace(/\s+/g, '_'))}_Data")

local COIN_VALUE = 1
local EGG_PRICE = ${n * 50}

local PETS = {
	{ Name = "Kucing", Weight = 60, Multiplier = 1.2 },
	{ Name = "Anjing", Weight = 25, Multiplier = 1.5 },
	{ Name = "Naga Kecil", Weight = 10, Multiplier = 2.5 },
	{ Name = "Phoenix", Weight = 4, Multiplier = 5 },
	{ Name = "Dewa Legend", Weight = 1, Multiplier = 12 },
}

local function rollPet()
	local total = 0
	for _, p in ipairs(PETS) do total += p.Weight end
	local roll = math.random() * total
	for _, p in ipairs(PETS) do
		roll -= p.Weight
		if roll <= 0 then return p end
	end
	return PETS[1]
end

local function multiplierOf(player)
	local pets = player:FindFirstChild("Pets")
	local m = 1
	if pets then
		for _, v in ipairs(pets:GetChildren()) do
			for _, p in ipairs(PETS) do
				if p.Name == v.Name then m += p.Multiplier - 1 end
			end
		end
	end
	return m
end

local function load(player)
	local ok, data = pcall(function()
		return store:GetAsync("u_" .. player.UserId)
	end)
	return ok and data or { Coins = 0, Pets = {} }
end

local function save(player)
	local stats = player:FindFirstChild("leaderstats")
	local pets = player:FindFirstChild("Pets")
	if not stats or not pets then return end
	local names = {}
	for _, v in ipairs(pets:GetChildren()) do table.insert(names, v.Name) end
	pcall(function()
		store:SetAsync("u_" .. player.UserId, { Coins = stats.Coins.Value, Pets = names })
	end)
end

Players.PlayerAdded:Connect(function(player)
	local data = load(player)

	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	stats.Parent = player
	local coins = Instance.new("IntValue")
	coins.Name = "Coins"
	coins.Value = data.Coins or 0
	coins.Parent = stats

	local pets = Instance.new("Folder")
	pets.Name = "Pets"
	pets.Parent = player
	for _, petName in ipairs(data.Pets or {}) do
		local v = Instance.new("BoolValue")
		v.Name = petName
		v.Parent = pets
	end
end)

Players.PlayerRemoving:Connect(save)
game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do save(player) end
end)

local coinsFolder = Workspace:WaitForChild("Coins")
for _, coin in ipairs(coinsFolder:GetChildren()) do
	local click = coin:FindFirstChildOfClass("ClickDetector")
	if click then
		click.MouseClick:Connect(function(player)
			player.leaderstats.Coins.Value += math.floor(COIN_VALUE * multiplierOf(player))
		end)
	end
end

local egg = Workspace:WaitForChild("Egg")
local prompt = egg:FindFirstChildOfClass("ProximityPrompt") or Instance.new("ProximityPrompt", egg)
prompt.ActionText = "Tetaskan (" .. EGG_PRICE .. " koin)"
prompt.Triggered:Connect(function(player)
	local coins = player.leaderstats.Coins
	if coins.Value < EGG_PRICE then return end
	coins.Value -= EGG_PRICE
	local pet = rollPet()
	local v = Instance.new("BoolValue")
	v.Name = pet.Name
	v.Parent = player.Pets
	print(player.Name .. " mendapat pet: " .. pet.Name)
end)
`;
}

function genAdmin(name: string) {
  return `-- ${name} - Sistem Admin Chat Command (dibuat oleh LJE90S STUDIO)
-- Taruh Script ini di ServerScriptService.
-- Isi ADMINS dengan UserId admin. Contoh perintah: :kill nama  :speed nama 50  :tp nama

local Players = game:GetService("Players")
local TextChatService = game:GetService("TextChatService")

local PREFIX = ":"
local ADMINS = {
	-- [123456789] = true, -- ganti dengan UserId kamu
}

local function isAdmin(player)
	return ADMINS[player.UserId] == true or player.UserId == game.CreatorId
end

local function findPlayer(query)
	query = string.lower(query or "")
	for _, p in ipairs(Players:GetPlayers()) do
		if string.sub(string.lower(p.Name), 1, #query) == query then return p end
	end
end

local function humanoidOf(player)
	local c = player and player.Character
	return c and c:FindFirstChildOfClass("Humanoid")
end

local commands = {
	kill = function(_, args)
		local h = humanoidOf(findPlayer(args[1]))
		if h then h.Health = 0 end
	end,
	heal = function(_, args)
		local h = humanoidOf(findPlayer(args[1]))
		if h then h.Health = h.MaxHealth end
	end,
	speed = function(_, args)
		local h = humanoidOf(findPlayer(args[1]))
		if h then h.WalkSpeed = tonumber(args[2]) or 16 end
	end,
	jump = function(_, args)
		local h = humanoidOf(findPlayer(args[1]))
		if h then h.UseJumpPower = true h.JumpPower = tonumber(args[2]) or 50 end
	end,
	tp = function(admin, args)
		local target = findPlayer(args[1])
		if target and target.Character and admin.Character then
			admin.Character:PivotTo(target.Character:GetPivot())
		end
	end,
	bring = function(admin, args)
		local target = findPlayer(args[1])
		if target and target.Character and admin.Character then
			target.Character:PivotTo(admin.Character:GetPivot())
		end
	end,
	kick = function(_, args)
		local target = findPlayer(args[1])
		if target then
			table.remove(args, 1)
			target:Kick(#args > 0 and table.concat(args, " ") or "Dikeluarkan oleh admin")
		end
	end,
}

local function run(player, text)
	if string.sub(text, 1, #PREFIX) ~= PREFIX then return false end
	local args = string.split(string.sub(text, #PREFIX + 1), " ")
	local name = string.lower(table.remove(args, 1) or "")
	local command = commands[name]
	if command then command(player, args) end
	return command ~= nil
end

if TextChatService.ChatVersion == Enum.ChatVersion.TextChatService then
	local channel = TextChatService:WaitForChild("TextChannels"):WaitForChild("RBXGeneral")
	channel.ShouldDeliverCallback = function(message, source)
		local player = source and Players:GetPlayerByUserId(source.UserId)
		if player and isAdmin(player) and run(player, message.Text) then
			return false
		end
		return true
	end
else
	local function hook(player)
		player.Chatted:Connect(function(msg)
			if isAdmin(player) then run(player, msg) end
		end)
	end
	Players.PlayerAdded:Connect(hook)
	for _, p in ipairs(Players:GetPlayers()) do hook(p) end
end
`;
}

function AiAssistantTool({ onBack }: TP) {
  const [tpl, setTpl] = useState<TemplateKey>('Obby');
  const [name, setName] = useState('');
  const [count, setCount] = useState('10');
  const [out, setOut] = useState('');
  const n = Math.min(100, Math.max(1, parseInt(count) || 10));
  const gameName = name.trim() || 'Game Keren';

  function generate() {
    const map: Record<TemplateKey, string> = {
      Obby: genObby(gameName, n),
      Tycoon: genTycoon(gameName, n),
      'Pet Simulator': genPet(gameName, n),
      Admin: genAdmin(gameName),
    };
    setOut(map[tpl]);
  }

  const countLabel = tpl === 'Obby' ? 'Jumlah Stage' : tpl === 'Tycoon' ? 'Jumlah Dropper' : tpl === 'Pet Simulator' ? 'Level Harga Telur (x50 koin)' : '';

  return (
    <ToolPage name="AI Assistant" onBack={onBack} desc="Template generator: pilih jenis game, isi nama, langsung dapat script Lua lengkap.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Template">
            <div className="grid grid-cols-2 gap-2">
              {(['Obby', 'Tycoon', 'Pet Simulator', 'Admin'] as TemplateKey[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTpl(t)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                    tpl === t ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </Field>
          <div className="space-y-4">
            <Field label="Nama Game">
              <TI value={name} onChange={setName} placeholder="Contoh: Sky Parkour" />
            </Field>
            {countLabel && (
              <Field label={countLabel}>
                <TI type="number" min={1} max={100} value={count} onChange={setCount} />
              </Field>
            )}
          </div>
        </div>
        <div className="mt-5">
          <Btn icon={<Wand2 size={16} />} onClick={generate}>
            Generate Script
          </Btn>
        </div>
      </Card>
      <Output value={out} filename={`${slugify(gameName)}-${slugify(tpl)}.lua`} title={`Script ${tpl}`} rows={20} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Lua Editor ---------- */

function LuaEditorTool({ onBack }: TP) {
  const [code, setCode] = useStored('lje90_lua_editor', '');
  const [fname, setFname] = useState('script');
  const [stats, setStats] = useState<{ lines: number; chars: number; words: number; blank: number } | null>(null);

  function count() {
    const lines = code === '' ? 0 : code.split('\n').length;
    setStats({
      lines,
      chars: code.length,
      words: (code.match(/\S+/g) ?? []).length,
      blank: code.split('\n').filter((l) => l.trim() === '').length,
    });
  }

  return (
    <ToolPage name="Lua Editor" onBack={onBack} desc="Tulis script Lua/Luau, hitung baris, lalu copy atau download sebagai .lua. Tersimpan otomatis di browser.">
      <Card>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="w-48">
            <Field label="Nama File">
              <TI value={fname} onChange={setFname} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={count}>Hitung Baris</Btn>
            <CopyBtn text={code} />
            <DlBtn filename={`${slugify(fname) || 'script'}.lua`} content={code} label="Download .lua" />
            <Btn
              variant="ghost"
              icon={<Trash2 size={15} />}
              onClick={() => {
                setCode('');
                setStats(null);
              }}
            >
              Clear
            </Btn>
          </div>
        </div>
        <TA value={code} onChange={setCode} rows={24} placeholder={'-- Tulis kode Lua di sini\nprint("Halo LJE90S STUDIO!")'} />
      </Card>
      {stats && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Jumlah Baris" value={stats.lines} />
          <Stat label="Baris Kosong" value={stats.blank} />
          <Stat label="Kata" value={stats.words} />
          <Stat label="Karakter" value={stats.chars} />
        </div>
      )}
    </ToolPage>
  );
}

/* ---------- Lua Cleaner ---------- */

function LuaCleanerTool({ onBack }: TP) {
  const [input, setInput] = useState('');
  const cleaned = input
    .replace(/--\[\[[\s\S]*?\]\]/g, '')
    .replace(/--[^\n]*/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line, i, arr) => line.trim() !== '' || (i > 0 && arr[i - 1].trim() !== ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
  return (
    <ToolPage name="Lua Cleaner" onBack={onBack} wide desc="Hapus comment dan baris kosong dari script Luau kamu.">
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Script Asli">
          <TA value={input} onChange={setInput} rows={18} placeholder="-- Tempel script Luau di sini..." />
          <div className="mt-3">
            <Btn variant="ghost" icon={<Trash2 size={15} />} onClick={() => setInput('')} disabled={!input}>
              Kosongkan
            </Btn>
          </div>
        </Card>
        <Card title="Hasil Bersih">
          <TA value={cleaned} rows={18} readOnly placeholder="Hasil muncul otomatis..." />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CopyBtn text={cleaned} />
            <DlBtn filename="script-clean.lua" content={cleaned} label="Download Hasil" />
            {input && <span className="text-xs text-slate-400">{Math.max(0, input.length - cleaned.length)} karakter dibuang</span>}
          </div>
        </Card>
      </div>
    </ToolPage>
  );
}

/* ---------- GUI Builder ---------- */

const GUI_POS: Record<string, { anchor: [number, number]; pos: [number, number]; label: string }> = {
  tengah: { anchor: [0.5, 0.5], pos: [0.5, 0.5], label: 'Tengah' },
  kiriAtas: { anchor: [0, 0], pos: [0.03, 0.05], label: 'Kiri Atas' },
  kananAtas: { anchor: [1, 0], pos: [0.97, 0.05], label: 'Kanan Atas' },
  kiriBawah: { anchor: [0, 1], pos: [0.03, 0.95], label: 'Kiri Bawah' },
  kananBawah: { anchor: [1, 1], pos: [0.97, 0.95], label: 'Kanan Bawah' },
};

function GuiBuilderTool({ onBack }: TP) {
  const [title, setTitle] = useState('Menu Utama');
  const [color, setColor] = useState('#2563EB');
  const [btnText, setBtnText] = useState('Klik Saya');
  const [pos, setPos] = useState('tengah');
  const [out, setOut] = useState('');
  const [shown, setShown] = useState({ title: 'Menu Utama', color: '#2563EB', btn: 'Klik Saya', pos: 'tengah' });

  function generate() {
    const { r, g, b } = hexToRgb(color);
    const p = GUI_POS[pos];
    setShown({ title, color, btn: btnText, pos });
    setOut(`-- GUI "${lua(title)}" (dibuat oleh LJE90S STUDIO)
-- Taruh LocalScript ini di StarterPlayer > StarterPlayerScripts.

local Players = game:GetService("Players")
local player = Players.LocalPlayer

local gui = Instance.new("ScreenGui")
gui.Name = "LJE90Gui"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local frame = Instance.new("Frame")
frame.Name = "MainFrame"
frame.AnchorPoint = Vector2.new(${p.anchor[0]}, ${p.anchor[1]})
frame.Position = UDim2.fromScale(${p.pos[0]}, ${p.pos[1]})
frame.Size = UDim2.fromOffset(280, 180)
frame.BackgroundColor3 = Color3.fromRGB(${r}, ${g}, ${b})
frame.BorderSizePixel = 0
frame.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 12)
corner.Parent = frame

local title = Instance.new("TextLabel")
title.Size = UDim2.new(1, 0, 0, 44)
title.BackgroundTransparency = 1
title.Font = Enum.Font.GothamBold
title.Text = "${lua(title)}"
title.TextColor3 = Color3.new(1, 1, 1)
title.TextSize = 20
title.Parent = frame

local button = Instance.new("TextButton")
button.AnchorPoint = Vector2.new(0.5, 0.5)
button.Position = UDim2.fromScale(0.5, 0.65)
button.Size = UDim2.fromOffset(160, 44)
button.BackgroundColor3 = Color3.new(1, 1, 1)
button.Font = Enum.Font.GothamBold
button.Text = "${lua(btnText)}"
button.TextColor3 = Color3.fromRGB(${r}, ${g}, ${b})
button.TextSize = 16
button.Parent = frame

local buttonCorner = Instance.new("UICorner")
buttonCorner.CornerRadius = UDim.new(0, 8)
buttonCorner.Parent = button

button.MouseButton1Click:Connect(function()
	print("${lua(btnText)} diklik oleh " .. player.Name)
end)
`);
  }

  const sp = GUI_POS[shown.pos];
  return (
    <ToolPage name="GUI Builder" onBack={onBack} wide desc="Atur judul, warna, teks tombol, dan posisi. Generate untuk dapat script Lua GUI plus preview.">
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Pengaturan">
          <div className="space-y-4">
            <Field label="Judul">
              <TI value={title} onChange={setTitle} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Warna">
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-full cursor-pointer rounded-xl border border-white/10 bg-transparent" />
              </Field>
              <Field label="Posisi">
                <Sel value={pos} onChange={setPos} options={Object.entries(GUI_POS).map(([value, v]) => ({ value, label: v.label }))} />
              </Field>
            </div>
            <Field label="Teks Tombol">
              <TI value={btnText} onChange={setBtnText} />
            </Field>
            <Btn icon={<Wand2 size={16} />} onClick={generate}>
              Generate GUI
            </Btn>
          </div>
        </Card>
        <Card title="Preview">
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-800 to-slate-950">
            <div
              className="absolute flex flex-col items-center justify-between rounded-xl px-2 py-2 shadow-2xl"
              style={{
                width: '46%',
                height: '48%',
                background: shown.color,
                left: `${sp.pos[0] * 100}%`,
                top: `${sp.pos[1] * 100}%`,
                transform: `translate(${-sp.anchor[0] * 100}%, ${-sp.anchor[1] * 100}%)`,
              }}
            >
              <span className="text-sm font-extrabold text-white">{shown.title}</span>
              <span className="mb-3 rounded-lg bg-white px-4 py-1.5 text-xs font-bold" style={{ color: shown.color }}>
                {shown.btn}
              </span>
            </div>
          </div>
        </Card>
      </div>
      <Output value={out} filename="gui-builder.lua" title="Script GUI (LocalScript)" rows={18} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Script Sync (diff) ---------- */

interface DiffLine {
  kind: 'same' | 'add' | 'del';
  text: string;
  a?: number;
  b?: number;
}

function diffLines(a: string[], b: string[]): DiffLine[] | null {
  const n = a.length;
  const m = b.length;
  if ((n + 1) * (m + 1) > 16_000_000) return null;
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[i] === b[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i], a: i + 1, b: j + 1 });
      i++;
      j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) {
      out.push({ kind: 'del', text: a[i], a: i + 1 });
      i++;
    } else {
      out.push({ kind: 'add', text: b[j], b: j + 1 });
      j++;
    }
  }
  while (i < n) {
    out.push({ kind: 'del', text: a[i], a: i + 1 });
    i++;
  }
  while (j < m) {
    out.push({ kind: 'add', text: b[j], b: j + 1 });
    j++;
  }
  return out;
}

function ScriptSyncTool({ onBack }: TP) {
  const [oldS, setOldS] = useState('');
  const [newS, setNewS] = useState('');
  const [diff, setDiff] = useState<DiffLine[] | null>(null);
  const [tooBig, setTooBig] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);

  function compare() {
    const res = diffLines(oldS.split('\n'), newS.split('\n'));
    setTooBig(res === null);
    setDiff(res);
  }

  const added = diff?.filter((d) => d.kind === 'add').length ?? 0;
  const removed = diff?.filter((d) => d.kind === 'del').length ?? 0;
  const report = diff
    ? diff.map((d) => `${d.kind === 'add' ? '+' : d.kind === 'del' ? '-' : ' '} ${d.text}`).join('\n')
    : '';

  return (
    <ToolPage name="Script Sync" onBack={onBack} wide desc="Bandingkan script lama dan baru. Baris dihapus tampil merah, baris baru tampil hijau.">
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Script Lama">
          <TA value={oldS} onChange={setOldS} rows={14} placeholder="Tempel script lama..." />
        </Card>
        <Card title="Script Baru">
          <TA value={newS} onChange={setNewS} rows={14} placeholder="Tempel script baru..." />
        </Card>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Btn icon={<RefreshCw size={16} />} onClick={compare} disabled={!oldS && !newS}>
          Bandingkan
        </Btn>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} />
          Tampilkan perubahan saja
        </label>
      </div>
      {tooBig && <Notice kind="warn">Script terlalu besar untuk dibandingkan di browser. Pecah menjadi bagian lebih kecil.</Notice>}
      {diff && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-4 text-sm font-bold">
              <span className="text-emerald-300">+{added} ditambah</span>
              <span className="text-red-300">-{removed} dihapus</span>
              {added === 0 && removed === 0 && <span className="text-slate-300">Kedua script identik</span>}
            </div>
            <div className="flex gap-2">
              <CopyBtn text={report} small />
              <DlBtn filename="perbandingan.diff.txt" content={report} small />
            </div>
          </div>
          <div className="max-h-[28rem] overflow-auto rounded-xl border border-white/10 bg-black/40 font-mono text-[12.5px]">
            {diff
              .filter((d) => !onlyChanges || d.kind !== 'same')
              .map((d, i) => (
                <div
                  key={i}
                  className={`flex whitespace-pre ${
                    d.kind === 'add' ? 'bg-emerald-500/15 text-emerald-200' : d.kind === 'del' ? 'bg-red-500/15 text-red-200' : 'text-slate-400'
                  }`}
                >
                  <span className="w-10 shrink-0 select-none px-2 text-right text-slate-600">{d.a ?? ''}</span>
                  <span className="w-10 shrink-0 select-none px-2 text-right text-slate-600">{d.b ?? ''}</span>
                  <span className="w-5 shrink-0 select-none text-center">{d.kind === 'add' ? '+' : d.kind === 'del' ? '-' : ''}</span>
                  <span className="pr-4">{d.text || ' '}</span>
                </div>
              ))}
          </div>
        </Card>
      )}
    </ToolPage>
  );
}

/* ---------- RBXL Analyzer ---------- */

interface Analysis {
  lines: number;
  functions: number;
  warnings: string[];
  score: number;
}

function analyzeLua(src: string): Analysis {
  const lines = src.split('\n');
  const warnings: string[] = [];
  const add = (cond: boolean, msg: string) => cond && warnings.push(msg);
  let penalty = 0;
  const rules: { re: RegExp; msg: string; cost: number }[] = [
    { re: /(^|[^.\w:])wait\s*\(/, msg: 'wait() sudah usang, gunakan task.wait()', cost: 4 },
    { re: /(^|[^.\w:])spawn\s*\(/, msg: 'spawn() sudah usang, gunakan task.spawn()', cost: 4 },
    { re: /(^|[^.\w:])delay\s*\(/, msg: 'delay() sudah usang, gunakan task.delay()', cost: 4 },
    { re: /:connect\s*\(/, msg: ':connect() huruf kecil sudah usang, gunakan :Connect()', cost: 3 },
    { re: /\bloadstring\s*\(/, msg: 'loadstring berisiko keamanan dan biasanya dinonaktifkan', cost: 10 },
    { re: /\b(getfenv|setfenv)\b/, msg: 'getfenv/setfenv tidak disarankan di Luau', cost: 6 },
    { re: /Instance\.new\([^)]*,\s*[\w.]+\)/, msg: 'Instance.new dengan argumen parent kedua lambat, set Parent terakhir', cost: 3 },
    { re: /game\.Workspace\b/, msg: 'Gunakan game:GetService("Workspace") atau variabel workspace', cost: 2 },
    { re: /\.Changed:connect/i, msg: 'Gunakan GetPropertyChangedSignal untuk properti spesifik', cost: 2 },
    { re: /while\s+true\s+do/, msg: 'Ada while true do, pastikan ada task.wait() di dalam loop', cost: 2 },
    { re: /:Remove\s*\(/, msg: ':Remove() usang, gunakan :Destroy()', cost: 4 },
    { re: /Players\.LocalPlayer/, msg: 'Players.LocalPlayer hanya valid di LocalScript', cost: 0 },
  ];
  rules.forEach((r) => {
    const hits = lines.map((l, i) => ({ l, i })).filter(({ l }) => !l.trim().startsWith('--') && r.re.test(l));
    if (hits.length) {
      warnings.push(`${r.msg} (baris ${hits.slice(0, 5).map((h) => h.i + 1).join(', ')}${hits.length > 5 ? ', ...' : ''})`);
      penalty += Math.min(15, r.cost * hits.length);
    }
  });
  const long = lines.filter((l) => l.length > 160).length;
  add(long > 0, `${long} baris lebih dari 160 karakter, sulit dibaca`);
  penalty += Math.min(6, long);
  const code = lines.filter((l) => l.trim() && !l.trim().startsWith('--')).length;
  const comments = lines.filter((l) => l.trim().startsWith('--')).length;
  if (code > 40 && comments === 0) {
    warnings.push('Tidak ada comment sama sekali pada script panjang');
    penalty += 4;
  }
  const globals = lines.filter((l) => /^\s*[A-Za-z_]\w*\s*=\s*[^=]/.test(l) && !/^\s*(local|function|return|end)\b/.test(l) && !/^\s*[A-Za-z_]\w*\.\w+/.test(l)).length;
  if (globals > 0) {
    warnings.push(`Kemungkinan ${globals} variabel global tanpa "local"`);
    penalty += Math.min(10, globals * 2);
  }
  const opens = (src.match(/\b(function|do|then|repeat)\b/g) ?? []).length;
  const closes = (src.match(/\b(end|until)\b/g) ?? []).length - (src.match(/\belseif\b[^\n]*\bthen\b/g)?.length ?? 0) * 0;
  const ifs = (src.match(/\bif\b/g) ?? []).length;
  const thens = (src.match(/\bthen\b/g) ?? []).length;
  void ifs;
  void thens;
  if (Math.abs(opens - closes) > 2) {
    warnings.push(`Jumlah blok dan "end" tidak seimbang (${opens} pembuka, ${closes} penutup) - cek sintaks`);
    penalty += 10;
  }
  return {
    lines: src === '' ? 0 : lines.length,
    functions: (src.match(/\bfunction\b/g) ?? []).length,
    warnings,
    score: Math.max(0, Math.min(100, 100 - penalty)),
  };
}

function AnalyzerTool({ onBack }: TP) {
  const [src, setSrc] = useState('');
  const [res, setRes] = useState<Analysis | null>(null);
  const report = res
    ? `LAPORAN ANALISIS - LJE90S STUDIO\nJumlah Baris   : ${res.lines}\nJumlah Function: ${res.functions}\nJumlah Warning : ${res.warnings.length}\nSkor           : ${res.score}/100\n\n${
        res.warnings.length ? res.warnings.map((w, i) => `${i + 1}. ${w}`).join('\n') : 'Tidak ada warning. Kode terlihat bersih!'
      }\n`
    : '';
  const tone = res ? (res.score >= 80 ? 'ok' : res.score >= 50 ? 'warn' : 'bad') : undefined;
  return (
    <ToolPage name="RBXL Analyzer" onBack={onBack} desc="Tempel script, klik Analisis: jumlah baris, function, warning, dan skor kualitas 0-100.">
      <Card>
        <TA value={src} onChange={setSrc} rows={14} placeholder="-- Tempel script Luau di sini..." />
        <div className="mt-3 flex gap-2">
          <Btn onClick={() => setRes(analyzeLua(src))} disabled={!src.trim()}>
            Analisis
          </Btn>
          <Btn variant="ghost" icon={<Trash2 size={15} />} onClick={() => { setSrc(''); setRes(null); }}>
            Clear
          </Btn>
        </div>
      </Card>
      {res && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Jumlah Baris" value={res.lines} />
            <Stat label="Jumlah Function" value={res.functions} />
            <Stat label="Warning" value={res.warnings.length} tone={res.warnings.length ? 'warn' : 'ok'} />
            <Stat label="Skor / 100" value={res.score} tone={tone} />
          </div>
          <Output value={report} filename="laporan-analisis.txt" title="Detail Warning" rows={10} />
        </>
      )}
    </ToolPage>
  );
}

/* ---------- Kelola ID Asset / daftar ID (LocalStorage) ---------- */

interface AssetRow {
  rid: string;
  name: string;
  assetId: string;
  type: string;
}

function AssetManager({ storageKey, types, noun, filePrefix }: { storageKey: string; types: string[]; noun: string; filePrefix: string }) {
  const [rows, setRows] = useStored<AssetRow[]>(storageKey, []);
  const [name, setName] = useState('');
  const [assetId, setAssetId] = useState('');
  const [type, setType] = useState(types[0]);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');

  function add() {
    const id = assetId.trim().replace(/\D/g, '');
    if (!name.trim()) return setErr('Nama wajib diisi.');
    if (id.length < 3) return setErr('ID harus berupa angka (minimal 3 digit).');
    setErr('');
    setRows([{ rid: crypto.randomUUID(), name: name.trim(), assetId: id, type }, ...rows]);
    setName('');
    setAssetId('');
  }

  const filtered = rows.filter((r) => `${r.name} ${r.assetId} ${r.type}`.toLowerCase().includes(q.trim().toLowerCase()));
  const luaTable = `-- ${noun} - LJE90S STUDIO\nlocal Assets = {\n${rows
    .map((r) => `\t["${lua(r.name)}"] = "rbxassetid://${r.assetId}", -- ${r.type}`)
    .join('\n')}\n}\n\nreturn Assets\n`;
  const csv = 'Nama,ID,Tipe\n' + rows.map((r) => `"${r.name.replace(/"/g, '""')}",${r.assetId},${r.type}`).join('\n');

  return (
    <div className="space-y-5">
      <Card title={`Tambah ${noun}`}>
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_10rem_auto] md:items-end">
          <Field label="Nama">
            <TI value={name} onChange={setName} placeholder="Contoh: Pedang Api" />
          </Field>
          <Field label="ID">
            <TI value={assetId} onChange={(v) => setAssetId(v.replace(/\D/g, ''))} placeholder="1234567890" />
          </Field>
          <Field label="Tipe">
            <Sel value={type} onChange={setType} options={types} />
          </Field>
          <Btn icon={<Plus size={16} />} onClick={add}>
            Tambah
          </Btn>
        </div>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </Card>
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-xs">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama / ID / tipe..." className={`${fieldCls} pl-9`} />
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyBtn text={luaTable} label="Copy Lua" small />
            <DlBtn filename={`${filePrefix}.lua`} content={luaTable} label="Download .lua" small />
            <DlBtn filename={`${filePrefix}.csv`} content={csv} label="Download .csv" mime="text/csv" small />
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/[0.05] text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Nama</th>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Tipe</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    {rows.length === 0 ? `Belum ada ${noun.toLowerCase()}. Tambahkan di atas.` : 'Tidak ada hasil pencarian.'}
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr key={r.rid} className="border-t border-white/5">
                  <td className="px-4 py-2.5 font-semibold text-white">{r.name}</td>
                  <td className="px-4 py-2.5 font-mono text-brand-light">{r.assetId}</td>
                  <td className="px-4 py-2.5 text-slate-300">{r.type}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-2">
                      <CopyBtn text={r.assetId} label="Copy ID" small />
                      <Btn variant="ghost" small icon={<Trash2 size={13} />} onClick={() => setRows(rows.filter((x) => x.rid !== r.rid))}>
                        Hapus
                      </Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">{rows.length} data tersimpan di browser ini (LocalStorage).</p>
      </Card>
    </div>
  );
}

function AssetManagerTool({ onBack }: TP) {
  return (
    <ToolPage name="Kelola ID Asset" onBack={onBack} wide desc="Simpan daftar asset milikmu (Nama, ID, Tipe). Bisa cari, hapus, dan ekspor ke Lua.">
      <AssetManager storageKey="lje90_assets" types={['Decal', 'Mesh', 'Audio', 'Model', 'Animation', 'Lainnya']} noun="Asset" filePrefix="asset-ids" />
    </ToolPage>
  );
}

/* ---------- Ganti ID di Script ---------- */

function ReplaceIdTool({ onBack }: TP) {
  const [src, setSrc] = useState('');
  const [oldId, setOldId] = useState('');
  const [newId, setNewId] = useState('');
  const [out, setOut] = useState('');
  const [count, setCount] = useState<number | null>(null);
  const valid = /^\d{3,30}$/.test(oldId.trim()) && /^\d{3,30}$/.test(newId.trim());

  function run() {
    const o = oldId.trim();
    const re = new RegExp(`(?<!\\d)${o}(?!\\d)`, 'g');
    let c = 0;
    const res = src.replace(re, () => {
      c++;
      return newId.trim();
    });
    setOut(res);
    setCount(c);
  }

  return (
    <ToolPage name="Ganti ID di Script" onBack={onBack} desc="Ganti semua ID lama menjadi ID baru di script milikmu, lengkap dengan jumlah yang diganti.">
      <Card>
        <Field label="Script">
          <TA value={src} onChange={setSrc} rows={12} placeholder={'local id = "rbxassetid://123456789"'} />
        </Field>
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="ID Lama">
            <TI value={oldId} onChange={(v) => setOldId(v.replace(/\D/g, ''))} placeholder="123456789" />
          </Field>
          <Field label="ID Baru">
            <TI value={newId} onChange={(v) => setNewId(v.replace(/\D/g, ''))} placeholder="987654321" />
          </Field>
          <Btn icon={<RefreshCw size={16} />} onClick={run} disabled={!src || !valid}>
            Ganti
          </Btn>
        </div>
      </Card>
      {count !== null && (
        <Notice kind={count > 0 ? 'ok' : 'warn'}>
          {count > 0 ? `Berhasil mengganti ${count} ID.` : 'ID lama tidak ditemukan di script.'}
        </Notice>
      )}
      <Output value={out} filename="script-id-baru.lua" title="Script Hasil" rows={14} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - ANIMASI & 3D
 * ===================================================================== */

/* ---------- Animation Maker ---------- */

function AnimationMakerTool({ onBack, embedded }: TP & { embedded?: boolean }) {
  const [name, setName] = useState('PartBergerak');
  const [speed, setSpeed] = useState('1');
  const [loop, setLoop] = useState(true);
  const [out, setOut] = useState('');
  const [prev, setPrev] = useState<{ dur: number; loop: boolean } | null>(null);

  function generate() {
    const sp = Math.min(10, Math.max(0.1, parseFloat(speed) || 1));
    const dur = +(2 / sp).toFixed(2);
    setPrev({ dur, loop });
    setOut(`-- Animasi "${lua(name)}" (dibuat oleh LJE90S STUDIO)
-- Taruh Script ini di dalam Part yang ingin digerakkan.

local TweenService = game:GetService("TweenService")
local part = script.Parent
part.Anchored = true

local ANIM_NAME = "${lua(name)}"
local SPEED = ${sp}
local DURATION = 2 / SPEED

local startCFrame = part.CFrame
local endCFrame = startCFrame * CFrame.new(10, 0, 0) * CFrame.Angles(0, math.rad(180), 0)

local info = TweenInfo.new(
	DURATION,
	Enum.EasingStyle.Sine,
	Enum.EasingDirection.InOut,
	${loop ? '-1' : '0'}, -- repeat count (-1 = tanpa henti)
	${loop ? 'true' : 'false'}, -- reverses
	0
)

local tween = TweenService:Create(part, info, { CFrame = endCFrame })
tween:Play()
print("Animasi " .. ANIM_NAME .. " dimulai")
${
  loop
    ? ''
    : `
tween.Completed:Wait()
print("Animasi " .. ANIM_NAME .. " selesai")
`
}`);
  }

  const body = (
    <>
      <style>{`@keyframes ljeSlide{from{transform:translateX(0) rotate(0)}to{transform:translateX(min(14rem,60vw)) rotate(180deg)}}`}</style>
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Pengaturan">
          <div className="space-y-4">
            <Field label="Nama Animasi">
              <TI value={name} onChange={setName} />
            </Field>
            <Field label="Kecepatan (0.1 - 10)">
              <TI type="number" min={0.1} max={10} value={speed} onChange={setSpeed} />
            </Field>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-200">
              <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
              Loop (ulang terus)
            </label>
            <Btn icon={<Wand2 size={16} />} onClick={generate}>
              Generate
            </Btn>
          </div>
        </Card>
        <Card title="Preview">
          <div className="flex h-48 items-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-800 to-slate-950 px-4">
            {prev ? (
              <div
                key={`${prev.dur}-${prev.loop}-${out.length}`}
                className="h-14 w-14 rounded-lg bg-brand shadow-lg shadow-brand/50"
                style={{
                  animation: `ljeSlide ${prev.dur}s ease-in-out ${prev.loop ? 'infinite alternate' : '1 forwards'}`,
                }}
              />
            ) : (
              <span className="text-sm text-slate-500">Klik Generate untuk melihat preview.</span>
            )}
          </div>
        </Card>
      </div>
      <Output value={out} filename={`${slugify(name) || 'animasi'}.lua`} title="Script Lua" rows={18} dlLabel="Download .lua" />
    </>
  );
  return embedded ? (
    <div className="space-y-5">{body}</div>
  ) : (
    <ToolPage name="Animation Maker" onBack={onBack} wide desc="Isi nama, kecepatan, dan loop. Generate untuk dapat script Lua dan preview kotak bergerak.">
      {body}
    </ToolPage>
  );
}

/* ---------- Anim Maker (load animasi) ---------- */

const EMOTES = ['wave', 'point', 'dance', 'dance2', 'dance3', 'laugh', 'cheer', 'sit'];

function AnimMakerTool({ onBack }: TP) {
  const [animId, setAnimId] = useState('');
  const [emote, setEmote] = useState('wave');
  const [out, setOut] = useState('');
  const valid = /^\d{3,30}$/.test(animId);

  function generate() {
    setOut(`-- Emote "${emote}" (dibuat oleh LJE90S STUDIO)
-- Taruh LocalScript ini di StarterPlayer > StarterPlayerScripts.
-- Gunakan hanya animasi milikmu / yang kamu punya izin pakai.

local Players = game:GetService("Players")
local player = Players.LocalPlayer

local EMOTE_NAME = "${emote}"
local ANIMATION_ID = "rbxassetid://${animId}"

local animation = Instance.new("Animation")
animation.AnimationId = ANIMATION_ID

local currentTrack

local function playEmote(character)
	local humanoid = character:WaitForChild("Humanoid")
	local animator = humanoid:WaitForChild("Animator")
	if currentTrack then currentTrack:Stop() end
	currentTrack = animator:LoadAnimation(animation)
	currentTrack.Priority = Enum.AnimationPriority.Action
	currentTrack.Looped = ${['dance', 'dance2', 'dance3', 'sit'].includes(emote)}
	currentTrack:Play()
end

-- Ketik "/e ${emote}" di chat untuk memutar emote
player.Chatted:Connect(function(message)
	if string.lower(message) == "/e " .. EMOTE_NAME then
		if player.Character then playEmote(player.Character) end
	end
end)

-- Hentikan emote otomatis saat pemain bergerak
local function watch(character)
	local humanoid = character:WaitForChild("Humanoid")
	humanoid.Running:Connect(function(speed)
		if speed > 0.5 and currentTrack then
			currentTrack:Stop()
		end
	end)
end

if player.Character then watch(player.Character) end
player.CharacterAdded:Connect(watch)
`);
  }

  return (
    <ToolPage name="Anim Maker" onBack={onBack} desc="Isi ID animasi dan pilih emote, lalu generate script yang memuat dan memutar animasinya.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="ID Animasi">
            <TI value={animId} onChange={(v) => setAnimId(v.replace(/\D/g, ''))} placeholder="507771019" />
          </Field>
          <Field label="Emote">
            <Sel value={emote} onChange={setEmote} options={EMOTES} />
          </Field>
        </div>
        <div className="mt-4">
          <Btn icon={<Wand2 size={16} />} onClick={generate} disabled={!valid}>
            Generate
          </Btn>
        </div>
      </Card>
      <Output value={out} filename={`emote-${emote}.lua`} title="Script Load Animasi" rows={18} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Anim Smooth ---------- */

const STYLES = ['Linear', 'Sine', 'Quad', 'Cubic', 'Quart', 'Quint', 'Back', 'Bounce', 'Elastic'];

function AnimSmoothTool({ onBack }: TP) {
  const [src, setSrc] = useState('');
  const [dur, setDur] = useState('0.4');
  const [style, setStyle] = useState('Quad');
  const [out, setOut] = useState('');
  const [info, setInfo] = useState('');

  function smooth() {
    const d = Math.max(0.05, parseFloat(dur) || 0.4);
    let tweens = 0;
    let waits = 0;
    const re = /^(\s*)([A-Za-z_][\w.:"'\[\]]*)\.(CFrame|Position|Size|Transparency|Orientation|Color|BackgroundTransparency|BackgroundColor3|Rotation)\s*=\s*(.+?)\s*$/;
    const body = src
      .split('\n')
      .map((line) => {
        const m = re.exec(line);
        if (m && !/^\s*(local|--)/.test(line) && !/==/.test(m[4]) && m[2] !== 'script' && !/^(function|end|return)\b/.test(m[2])) {
          tweens++;
          return `${m[1]}TweenService:Create(${m[2]}, SMOOTH_INFO, { ${m[3]} = ${m[4]} }):Play()`;
        }
        return line.replace(/(^|[^.\w:])wait\s*\(/g, (_s, p) => {
          waits++;
          return `${p}task.wait(`;
        });
      })
      .join('\n');
    const header = `-- Dihaluskan oleh LJE90S STUDIO (Anim Smooth)
local TweenService = game:GetService("TweenService")
local SMOOTH_INFO = TweenInfo.new(${d}, Enum.EasingStyle.${style}, Enum.EasingDirection.Out)

-- Helper Lerp untuk loop manual: smoothLerp(a, b, alpha)
local function smoothLerp(a, b, alpha)
	return a:Lerp(b, alpha)
end

`;
    setOut(header + body);
    setInfo(`${tweens} perubahan properti diubah menjadi Tween, ${waits} wait() diganti task.wait().`);
  }

  return (
    <ToolPage name="Anim Smooth" onBack={onBack} desc="Tempel script yang kaku, klik Haluskan. TweenInfo dan Lerp ditambahkan otomatis.">
      <Card>
        <TA value={src} onChange={setSrc} rows={12} placeholder={'part.Position = Vector3.new(0, 10, 0)\nwait(1)\npart.Transparency = 1'} />
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="Durasi Tween (detik)">
            <TI type="number" min={0.05} value={dur} onChange={setDur} />
          </Field>
          <Field label="Gaya Easing">
            <Sel value={style} onChange={setStyle} options={STYLES} />
          </Field>
          <Btn icon={<Wand2 size={16} />} onClick={smooth} disabled={!src.trim()}>
            Haluskan
          </Btn>
        </div>
      </Card>
      {info && <Notice kind="ok">{info}</Notice>}
      <Output value={out} filename="script-smooth.lua" title="Script Halus" rows={16} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Anim Converter (R15 <-> R6) ---------- */

const R15_TO_R6: Record<string, string> = {
  UpperTorso: 'Torso',
  LowerTorso: 'Torso',
  LeftUpperArm: 'Left Arm',
  LeftLowerArm: 'Left Arm',
  LeftHand: 'Left Arm',
  RightUpperArm: 'Right Arm',
  RightLowerArm: 'Right Arm',
  RightHand: 'Right Arm',
  LeftUpperLeg: 'Left Leg',
  LeftLowerLeg: 'Left Leg',
  LeftFoot: 'Left Leg',
  RightUpperLeg: 'Right Leg',
  RightLowerLeg: 'Right Leg',
  RightFoot: 'Right Leg',
  LeftShoulder: 'Left Shoulder',
  RightShoulder: 'Right Shoulder',
  LeftHip: 'Left Hip',
  RightHip: 'Right Hip',
};
const R6_TO_R15: Record<string, string> = {
  Torso: 'UpperTorso',
  'Left Arm': 'LeftUpperArm',
  'Right Arm': 'RightUpperArm',
  'Left Leg': 'LeftUpperLeg',
  'Right Leg': 'RightUpperLeg',
  'Left Shoulder': 'LeftShoulder',
  'Right Shoulder': 'RightShoulder',
  'Left Hip': 'LeftHip',
  'Right Hip': 'RightHip',
};

function convertRig(src: string, dir: 'r15-r6' | 'r6-r15') {
  let count = 0;
  let out = src;
  if (dir === 'r15-r6') {
    const names = Object.keys(R15_TO_R6).join('|');
    out = out.replace(new RegExp(`\\.(${names})\\b`, 'g'), (_m, n: string) => {
      count++;
      const to = R15_TO_R6[n];
      return to.includes(' ') ? `["${to}"]` : `.${to}`;
    });
    out = out.replace(new RegExp(`(["'])(${names})\\1`, 'g'), (_m, q: string, n: string) => {
      count++;
      return `${q}${R15_TO_R6[n]}${q}`;
    });
    out = out.replace(/Enum\.HumanoidRigType\.R15/g, () => {
      count++;
      return 'Enum.HumanoidRigType.R6';
    });
    out = out.replace(/Enum\.HumanoidRigType\.R15/g, 'Enum.HumanoidRigType.R6');
  } else {
    const names = Object.keys(R6_TO_R15).map((n) => n.replace(' ', ' ')).join('|');
    out = out.replace(new RegExp(`\\[(["'])(${names})\\1\\]`, 'g'), (_m, _q: string, n: string) => {
      count++;
      return `.${R6_TO_R15[n]}`;
    });
    out = out.replace(new RegExp(`(["'])(${names})\\1`, 'g'), (_m, q: string, n: string) => {
      count++;
      return `${q}${R6_TO_R15[n]}${q}`;
    });
    out = out.replace(/\.Torso\b/g, () => {
      count++;
      return '.UpperTorso';
    });
    out = out.replace(/Enum\.HumanoidRigType\.R6/g, () => {
      count++;
      return 'Enum.HumanoidRigType.R15';
    });
  }
  return { out, count };
}

function AnimConverterTool({ onBack }: TP) {
  const [dir, setDir] = useState<'r15-r6' | 'r6-r15'>('r15-r6');
  const [src, setSrc] = useState('');
  const [out, setOut] = useState('');
  const [count, setCount] = useState<number | null>(null);

  return (
    <ToolPage name="Anim Converter" onBack={onBack} desc="Ubah nama bagian tubuh & rig di script antara R15 dan R6, lalu copy atau download hasilnya.">
      <Card>
        <div className="mb-4 grid grid-cols-2 gap-2 md:max-w-md">
          {(['r15-r6', 'r6-r15'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDir(d)}
              className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                dir === d ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'
              }`}
            >
              {d === 'r15-r6' ? 'R15 → R6' : 'R6 → R15'}
            </button>
          ))}
        </div>
        <TA value={src} onChange={setSrc} rows={12} placeholder={'local arm = character.RightUpperArm\nlocal hum = character:WaitForChild("LeftHand")'} />
        <div className="mt-3">
          <Btn
            icon={<RefreshCw size={16} />}
            disabled={!src.trim()}
            onClick={() => {
              const r = convertRig(src, dir);
              setOut(r.out);
              setCount(r.count);
            }}
          >
            Convert
          </Btn>
        </div>
      </Card>
      {count !== null && (
        <Notice kind={count ? 'ok' : 'warn'}>
          {count ? `${count} nama bagian dikonversi.` : 'Tidak ada nama bagian tubuh yang cocok.'} Catatan: ID animasi tidak ikut berubah karena
          animasi dibuat khusus untuk satu tipe rig.
        </Notice>
      )}
      <Output value={out} filename={`script-${dir}.lua`} title="Script Hasil" rows={14} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- OBJ Inspector ---------- */

interface ObjInfo {
  vertices: number;
  faces: number;
  triangles: number;
  normals: number;
  uvs: number;
  objects: number;
  size: [number, number, number];
  warnings: string[];
}

function parseObj(text: string): ObjInfo {
  let v = 0, vn = 0, vt = 0, f = 0, tri = 0, o = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const p = line.split(/\s+/);
    switch (p[0]) {
      case 'v': {
        v++;
        for (let i = 0; i < 3; i++) {
          const n = parseFloat(p[i + 1]);
          if (!isNaN(n)) {
            min[i] = Math.min(min[i], n);
            max[i] = Math.max(max[i], n);
          }
        }
        break;
      }
      case 'vn': vn++; break;
      case 'vt': vt++; break;
      case 'f': f++; tri += Math.max(0, p.length - 3); break;
      case 'o':
      case 'g': o++; break;
    }
  }
  const size: [number, number, number] = v ? [max[0] - min[0], max[1] - min[1], max[2] - min[2]] : [0, 0, 0];
  const warnings: string[] = [];
  if (!v) warnings.push('Tidak ada vertex terdeteksi - pastikan ini file .obj yang valid.');
  if (v && !vt) warnings.push('Tidak ada UV (vt) - texture tidak bisa dipetakan.');
  if (v && !vn) warnings.push('Tidak ada normals (vn) - shading mungkin terlihat rata.');
  if (tri > 20000) warnings.push(`Model berat (${tri.toLocaleString('id-ID')} segitiga). Pertimbangkan decimate di Blender.`);
  if (Math.max(...size) > 2048) warnings.push('Ukuran model sangat besar, kecilkan skalanya sebelum import.');
  return { vertices: v, faces: f, triangles: tri, normals: vn, uvs: vt, objects: o, size, warnings };
}

function ObjInspectorTool({ onBack }: TP) {
  const [text, setText] = useState('');
  const [fname, setFname] = useState('model.obj');
  const [res, setRes] = useState<ObjInfo | null>(null);

  const report = res
    ? `LAPORAN OBJ - LJE90S STUDIO\nFile      : ${fname}\nVertex    : ${res.vertices}\nFace      : ${res.faces}\nSegitiga  : ${res.triangles}\nNormals   : ${res.normals}\nUV        : ${res.uvs}\nObjek/Grup: ${res.objects}\nUkuran    : ${res.size.map((n) => n.toFixed(3)).join(' x ')} (X x Y x Z)\n\n${
        res.warnings.length ? 'Catatan:\n- ' + res.warnings.join('\n- ') : 'Tidak ada catatan.'
      }\n`
    : '';

  return (
    <ToolPage name="OBJ Inspector" onBack={onBack} desc="Upload file .obj atau tempel teksnya, klik Analisis untuk melihat jumlah vertex, face, dan ukuran model.">
      <Card>
        <FileDrop
          accept=".obj,text/plain"
          label="Upload file .obj"
          onFiles={async (files) => {
            setFname(files[0].name);
            setText(await files[0].text());
            setRes(null);
          }}
        />
        <div className="mt-4">
          <Field label="Atau tempel isi file .obj">
            <TA value={text} onChange={setText} rows={10} placeholder={'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3'} />
          </Field>
        </div>
        <div className="mt-3 flex gap-2">
          <Btn onClick={() => setRes(parseObj(text))} disabled={!text.trim()}>
            Analisis
          </Btn>
          <Btn variant="ghost" icon={<Trash2 size={15} />} onClick={() => { setText(''); setRes(null); }}>
            Clear
          </Btn>
        </div>
      </Card>
      {res && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Vertex" value={res.vertices.toLocaleString('id-ID')} />
            <Stat label="Face" value={res.faces.toLocaleString('id-ID')} />
            <Stat label="Segitiga" value={res.triangles.toLocaleString('id-ID')} tone={res.triangles > 20000 ? 'warn' : 'ok'} />
            <Stat label="UV" value={res.uvs.toLocaleString('id-ID')} />
          </div>
          <Card title="Ukuran Model">
            <p className="font-mono text-lg text-white">
              {res.size.map((n) => n.toFixed(3)).join(' × ')} <span className="text-sm text-slate-400">(X × Y × Z)</span>
            </p>
          </Card>
          <Output value={report} filename="laporan-obj.txt" title="Laporan" rows={12} />
        </>
      )}
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - GAMBAR & TEKSTUR
 * ===================================================================== */

/* ---------- Skybox Converter (Roblox Converter gambar) ---------- */

function SkyboxTool({ onBack }: TP) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fname, setFname] = useState('gambar');
  const [size, setSize] = useState('512');
  const [fit, setFit] = useState('crop');
  const [result, setResult] = useState<{ url: string; blob: Blob } | null>(null);
  const [err, setErr] = useState('');

  async function load(files: File[]) {
    try {
      setImg(await loadImage(files[0]));
      setFname(files[0].name.replace(/\.[^.]+$/, ''));
      setResult(null);
      setErr('');
    } catch {
      setErr('File tidak bisa dibaca sebagai gambar.');
    }
  }

  async function convert() {
    if (!img) return;
    const s = parseInt(size);
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    if (fit === 'stretch') {
      ctx.drawImage(img, 0, 0, s, s);
    } else {
      const side = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, s, s);
    }
    const blob = await canvasToBlob(c);
    if (result) URL.revokeObjectURL(result.url);
    setResult({ url: URL.createObjectURL(blob), blob });
  }

  return (
    <ToolPage name="Skybox Converter" onBack={onBack} desc="Upload gambar, pilih ukuran 256 / 512 / 1024, klik Convert. Hasil PNG persegi siap diunggah ke Roblox.">
      <Card>
        <FileDrop accept="image/*" label={img ? `Ganti gambar (${img.width}×${img.height})` : 'Upload gambar'} onFiles={load} />
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="Ukuran">
            <Sel value={size} onChange={setSize} options={['256', '512', '1024']} />
          </Field>
          <Field label="Cara Pas">
            <Sel value={fit} onChange={setFit} options={[{ value: 'crop', label: 'Potong tengah (rasio asli)' }, { value: 'stretch', label: 'Regangkan' }]} />
          </Field>
          <Btn icon={<Wand2 size={16} />} onClick={convert} disabled={!img}>
            Convert
          </Btn>
        </div>
      </Card>
      {result && (
        <Card title={`Preview ${size}×${size}`}>
          <img src={result.url} alt="Hasil" className="mx-auto max-h-96 rounded-xl border border-white/10 bg-[repeating-conic-gradient(#1e293b_0_25%,#0f172a_0_50%)] bg-[length:20px_20px]" />
          <div className="mt-4 flex justify-center">
            <Btn icon={<Download size={16} />} onClick={() => downloadBlob(`${fname}-${size}.png`, result.blob)}>
              Download PNG
            </Btn>
          </div>
        </Card>
      )}
    </ToolPage>
  );
}

/* ---------- Sprite Sheet ---------- */

function SpriteSheetTool({ onBack }: TP) {
  const [imgs, setImgs] = useState<{ name: string; img: HTMLImageElement }[]>([]);
  const [cell, setCell] = useState('256');
  const [result, setResult] = useState<{ url: string; blob: Blob; data: string } | null>(null);

  async function add(files: File[]) {
    const loaded = await Promise.all(files.slice(0, 4 - imgs.length).map(async (f) => ({ name: f.name, img: await loadImage(f) })));
    setImgs([...imgs, ...loaded].slice(0, 4));
    setResult(null);
  }

  async function merge() {
    const s = parseInt(cell);
    const cols = imgs.length === 1 ? 1 : 2;
    const rows = Math.ceil(imgs.length / cols);
    const c = document.createElement('canvas');
    c.width = cols * s;
    c.height = rows * s;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    const frames: string[] = [];
    imgs.forEach(({ img, name }, i) => {
      const x = (i % cols) * s;
      const y = Math.floor(i / cols) * s;
      const scale = Math.min(s / img.width, s / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, x + (s - w) / 2, y + (s - h) / 2, w, h);
      frames.push(`\t{ Name = "${lua(name)}", Offset = Vector2.new(${x}, ${y}), Size = Vector2.new(${s}, ${s}) },`);
    });
    const blob = await canvasToBlob(c);
    if (result) URL.revokeObjectURL(result.url);
    setResult({
      url: URL.createObjectURL(blob),
      blob,
      data: `-- Data frame sprite sheet (${c.width}x${c.height}) - LJE90S STUDIO\n-- Pakai di ImageLabel: ImageRectOffset & ImageRectSize\nlocal Frames = {\n${frames.join('\n')}\n}\n\nreturn Frames\n`,
    });
  }

  return (
    <ToolPage name="Sprite Sheet" onBack={onBack} desc="Upload 1-4 gambar lalu gabungkan menjadi satu sprite sheet. Download PNG dan data frame-nya.">
      <Card>
        {imgs.length < 4 && <FileDrop accept="image/*" multiple label={`Tambah gambar (${imgs.length}/4)`} onFiles={add} />}
        {imgs.length > 0 && (
          <ul className="mt-4 space-y-2">
            {imgs.map((x, i) => (
              <li key={i} className="flex items-center justify-between rounded-xl border border-white/10 px-4 py-2 text-sm">
                <span className="truncate text-slate-200">{i + 1}. {x.name} <span className="text-slate-500">({x.img.width}×{x.img.height})</span></span>
                <button onClick={() => { setImgs(imgs.filter((_, j) => j !== i)); setResult(null); }} className="text-slate-400 hover:text-red-300" aria-label="Hapus">
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <Field label="Ukuran tiap sel">
            <Sel value={cell} onChange={setCell} options={['128', '256', '512']} />
          </Field>
          <Btn icon={<Wand2 size={16} />} onClick={merge} disabled={!imgs.length}>
            Gabung
          </Btn>
        </div>
      </Card>
      {result && (
        <Card title="Hasil Sprite Sheet">
          <img src={result.url} alt="Sprite sheet" className="mx-auto max-h-96 rounded-xl border border-white/10 bg-[repeating-conic-gradient(#1e293b_0_25%,#0f172a_0_50%)] bg-[length:20px_20px]" />
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Btn icon={<Download size={16} />} onClick={() => downloadBlob('sprite-sheet.png', result.blob)}>
              Download PNG
            </Btn>
            <CopyBtn text={result.data} label="Copy Data Frame" />
            <DlBtn filename="sprite-frames.lua" content={result.data} label="Download Data .lua" />
          </div>
        </Card>
      )}
    </ToolPage>
  );
}

/* ---------- Material Generator ---------- */

const MATERIALS: Record<string, { enum: string; reflectance: number; transparency: number; note: string }> = {
  Plastic: { enum: 'Plastic', reflectance: 0, transparency: 0, note: 'Halus dan solid, bawaan Roblox.' },
  Metal: { enum: 'Metal', reflectance: 0.3, transparency: 0, note: 'Mengkilap dengan pantulan.' },
  Neon: { enum: 'Neon', reflectance: 0, transparency: 0, note: 'Bercahaya terang.' },
  Glass: { enum: 'Glass', reflectance: 0.15, transparency: 0.5, note: 'Tembus pandang.' },
  Wood: { enum: 'Wood', reflectance: 0, transparency: 0, note: 'Tekstur serat kayu.' },
};

function materialStyle(mat: string, hex: string): CSSProperties {
  const { r, g, b } = hexToRgb(hex);
  switch (mat) {
    case 'Metal':
      return { background: `linear-gradient(135deg, rgba(255,255,255,.55), ${hex} 35%, rgba(0,0,0,.45) 70%, ${hex})`, boxShadow: 'inset 0 0 20px rgba(255,255,255,.35)' };
    case 'Neon':
      return { background: hex, boxShadow: `0 0 20px ${hex}, 0 0 50px ${hex}, inset 0 0 20px rgba(255,255,255,.6)` };
    case 'Glass':
      return { background: `rgba(${r},${g},${b},.35)`, border: '1px solid rgba(255,255,255,.5)', backdropFilter: 'blur(6px)', boxShadow: 'inset 0 0 25px rgba(255,255,255,.3)' };
    case 'Wood':
      return { background: `repeating-linear-gradient(90deg, ${hex} 0 14px, rgba(0,0,0,.18) 14px 17px, ${hex} 17px 30px, rgba(0,0,0,.1) 30px 33px)` };
    default:
      return { background: hex, boxShadow: 'inset 0 -10px 20px rgba(0,0,0,.25), inset 0 6px 14px rgba(255,255,255,.25)' };
  }
}

function MaterialTool({ onBack }: TP) {
  const [mat, setMat] = useState('Plastic');
  const [color, setColor] = useState('#2563EB');
  const [out, setOut] = useState('');
  const [shown, setShown] = useState({ mat: 'Plastic', color: '#2563EB' });

  function generate() {
    const m = MATERIALS[mat];
    const { r, g, b } = hexToRgb(color);
    setShown({ mat, color });
    setOut(`-- Material ${mat} (dibuat oleh LJE90S STUDIO)
-- ${m.note}
local part = script.Parent -- Part yang ingin diubah

part.Material = Enum.Material.${m.enum}
part.Color = Color3.fromRGB(${r}, ${g}, ${b})
part.Reflectance = ${m.reflectance}
part.Transparency = ${m.transparency}
${mat === 'Neon' ? '\n-- Efek cahaya tambahan\nlocal light = Instance.new("PointLight")\nlight.Color = part.Color\nlight.Brightness = 2\nlight.Range = 12\nlight.Parent = part\n' : ''}${mat === 'Glass' ? '\npart.CastShadow = false\n' : ''}`);
  }

  return (
    <ToolPage name="Material Generator" onBack={onBack} wide desc="Pilih material dan warna, lalu generate kode Material beserta preview.">
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Pengaturan">
          <div className="space-y-4">
            <Field label="Material">
              <div className="grid grid-cols-3 gap-2">
                {Object.keys(MATERIALS).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setMat(k)}
                    className={`rounded-xl border px-3 py-2 text-sm font-bold transition ${mat === k ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'}`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Warna">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-full cursor-pointer rounded-xl border border-white/10 bg-transparent" />
            </Field>
            <Btn icon={<Wand2 size={16} />} onClick={generate}>
              Generate
            </Btn>
          </div>
        </Card>
        <Card title="Preview">
          <div className="flex h-56 items-center justify-center rounded-xl bg-[repeating-conic-gradient(#1e293b_0_25%,#0f172a_0_50%)] bg-[length:24px_24px]">
            <div className="h-32 w-32 rounded-xl" style={materialStyle(shown.mat, shown.color)} />
          </div>
        </Card>
      </div>
      <Output value={out} filename={`material-${slugify(mat)}.lua`} title="Kode Material" rows={12} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Upscale Image ---------- */

function UpscaleTool({ onBack }: TP) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fname, setFname] = useState('gambar');
  const [factor, setFactor] = useState('2');
  const [result, setResult] = useState<{ url: string; blob: Blob; w: number; h: number } | null>(null);
  const [err, setErr] = useState('');

  async function upscale() {
    if (!img) return;
    const f = parseInt(factor);
    if (Math.max(img.width, img.height) * f > 8192) {
      setErr('Hasil melebihi 8192 piksel. Gunakan gambar lebih kecil atau skala 2x.');
      return;
    }
    setErr('');
    let src: CanvasImageSource = img;
    let w = img.width;
    let h = img.height;
    let c = document.createElement('canvas');
    for (let step = 1; step < f; step *= 2) {
      c = document.createElement('canvas');
      c.width = w * 2;
      c.height = h * 2;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, c.width, c.height);
      src = c;
      w = c.width;
      h = c.height;
    }
    const blob = await canvasToBlob(c);
    if (result) URL.revokeObjectURL(result.url);
    setResult({ url: URL.createObjectURL(blob), blob, w, h });
  }

  return (
    <ToolPage name="Upscale Image" onBack={onBack} desc="Perbesar gambar 2x atau 4x langsung di browser dengan interpolasi kualitas tinggi.">
      <Card>
        <FileDrop
          accept="image/*"
          label={img ? `Ganti gambar (${img.width}×${img.height})` : 'Upload gambar'}
          onFiles={async (files) => {
            try {
              setImg(await loadImage(files[0]));
              setFname(files[0].name.replace(/\.[^.]+$/, ''));
              setResult(null);
              setErr('');
            } catch {
              setErr('File tidak bisa dibaca sebagai gambar.');
            }
          }}
        />
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <Field label="Skala">
            <Sel value={factor} onChange={setFactor} options={[{ value: '2', label: '2x' }, { value: '4', label: '4x' }]} />
          </Field>
          <Btn icon={<Wand2 size={16} />} onClick={upscale} disabled={!img}>
            Upscale
          </Btn>
        </div>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </Card>
      {result && img && (
        <Card title={`Hasil ${result.w}×${result.h} (asli ${img.width}×${img.height})`}>
          <img src={result.url} alt="Hasil upscale" className="mx-auto max-h-[28rem] rounded-xl border border-white/10" />
          <div className="mt-4 flex justify-center">
            <Btn icon={<Download size={16} />} onClick={() => downloadBlob(`${fname}-${factor}x.png`, result.blob)}>
              Download PNG
            </Btn>
          </div>
        </Card>
      )}
    </ToolPage>
  );
}

/* ---------- Color Palette ---------- */

const BRICK_COLORS: { name: string; hex: string }[] = [
  { name: 'White', hex: '#F2F3F3' },
  { name: 'Light stone grey', hex: '#E5E4DF' },
  { name: 'Medium stone grey', hex: '#A3A2A5' },
  { name: 'Dark stone grey', hex: '#635F62' },
  { name: 'Black', hex: '#1B2A35' },
  { name: 'Really black', hex: '#111111' },
  { name: 'Bright red', hex: '#C4281C' },
  { name: 'Really red', hex: '#FF0000' },
  { name: 'Bright orange', hex: '#DA8541' },
  { name: 'Br. yellowish orange', hex: '#E29B40' },
  { name: 'Bright yellow', hex: '#F5CD30' },
  { name: 'New Yeller', hex: '#FFFF00' },
  { name: 'Bright green', hex: '#4B974B' },
  { name: 'Dark green', hex: '#287F47' },
  { name: 'Camo', hex: '#3A7D15' },
  { name: 'Earth green', hex: '#27462D' },
  { name: 'Bright blue', hex: '#0D69AC' },
  { name: 'Really blue', hex: '#0000FF' },
  { name: 'Navy blue', hex: '#002060' },
  { name: 'Medium blue', hex: '#6E99CA' },
  { name: 'Pastel blue', hex: '#80BBDB' },
  { name: 'Cyan', hex: '#04AFEC' },
  { name: 'Bright violet', hex: '#6B327C' },
  { name: 'Royal purple', hex: '#6225D1' },
  { name: 'Hot pink', hex: '#FF66CC' },
  { name: 'Pink', hex: '#FF98DC' },
  { name: 'Reddish brown', hex: '#694028' },
  { name: 'Brown', hex: '#7C5C46' },
  { name: 'Nougat', hex: '#CC8E69' },
  { name: 'Brick yellow', hex: '#D7C59A' },
];

function nearestBrick(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  let best = BRICK_COLORS[0];
  let bd = Infinity;
  for (const c of BRICK_COLORS) {
    const o = hexToRgb(c.hex);
    const d = (o.r - r) ** 2 + (o.g - g) ** 2 + (o.b - b) ** 2;
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

function ColorPaletteTool({ onBack }: TP) {
  const [picked, setPicked] = useState('#2563EB');
  const [toast, setToast] = useState('');
  const { r, g, b } = hexToRgb(picked);
  const brick = nearestBrick(picked);

  async function quick(hex: string) {
    if (await copyText(hex)) {
      setToast(`HEX ${hex} disalin`);
      setTimeout(() => setToast(''), 1500);
    }
  }

  return (
    <ToolPage name="Color Palette" onBack={onBack} wide desc="30 warna BrickColor Roblox: klik warna untuk langsung copy HEX. Ada color picker dengan HEX, RGB, dan BrickColor terdekat.">
      <Card title="Color Picker">
        <div className="grid gap-5 md:grid-cols-[auto_1fr] md:items-center">
          <input type="color" value={picked} onChange={(e) => setPicked(e.target.value.toUpperCase())} className="h-28 w-full cursor-pointer rounded-2xl border border-white/10 bg-transparent md:w-40" />
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { l: 'HEX', v: picked.toUpperCase() },
              { l: 'RGB', v: `${r}, ${g}, ${b}` },
              { l: 'Color3', v: `Color3.fromRGB(${r}, ${g}, ${b})` },
              { l: 'BrickColor terdekat', v: `BrickColor.new("${brick.name}")` },
            ].map((x) => (
              <div key={x.l} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{x.l}</p>
                  <p className="truncate font-mono text-sm text-white">{x.v}</p>
                </div>
                <CopyBtn text={x.v} label="Copy" small />
              </div>
            ))}
          </div>
        </div>
      </Card>
      <Card title="30 Warna Roblox">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
          {BRICK_COLORS.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => {
                setPicked(c.hex);
                quick(c.hex);
              }}
              className="tool-card group overflow-hidden rounded-xl border border-white/10 text-left"
              title={`Klik untuk copy ${c.hex}`}
            >
              <span className="block h-14 w-full" style={{ background: c.hex }} />
              <span className="block px-2 py-1.5">
                <span className="block truncate text-[11px] font-semibold text-slate-200">{c.name}</span>
                <span className="block font-mono text-[11px] text-brand-light">{c.hex}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <CopyBtn text={BRICK_COLORS.map((c) => `${c.name}: ${c.hex}`).join('\n')} label="Copy Semua" small />
          <DlBtn filename="roblox-palette.txt" content={BRICK_COLORS.map((c) => `${c.name}: ${c.hex}`).join('\n')} small />
        </div>
        <p className="mt-3 text-xs text-slate-500">Nilai HEX adalah pendekatan warna BrickColor; gunakan Color3.fromRGB untuk hasil yang pasti sama.</p>
      </Card>
      {toast && <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-2xl">{toast}</div>}
    </ToolPage>
  );
}

/* ---------- Font Preview ---------- */

const FONTS = [
  { roblox: 'GothamBold', css: "'Montserrat', sans-serif", weight: 800, gf: 'Montserrat:wght@800' },
  { roblox: 'Arcade', css: "'Press Start 2P', monospace", weight: 400, gf: 'Press+Start+2P' },
  { roblox: 'Bangers', css: "'Bangers', cursive", weight: 400, gf: 'Bangers' },
  { roblox: 'Creepster', css: "'Creepster', cursive", weight: 400, gf: 'Creepster' },
  { roblox: 'FredokaOne', css: "'Fredoka One', 'Fredoka', sans-serif", weight: 400, gf: 'Fredoka+One' },
  { roblox: 'LuckiestGuy', css: "'Luckiest Guy', cursive", weight: 400, gf: 'Luckiest+Guy' },
  { roblox: 'PermanentMarker', css: "'Permanent Marker', cursive", weight: 400, gf: 'Permanent+Marker' },
  { roblox: 'Oswald', css: "'Oswald', sans-serif", weight: 600, gf: 'Oswald:wght@600' },
  { roblox: 'SciFi', css: "'Orbitron', sans-serif", weight: 700, gf: 'Orbitron:wght@700' },
  { roblox: 'Fantasy', css: "'Cinzel Decorative', serif", weight: 700, gf: 'Cinzel+Decorative:wght@700' },
];

function FontPreviewTool({ onBack }: TP) {
  const [text, setText] = useState('LJE90S STUDIO');
  const [idx, setIdx] = useState(0);
  const [size, setSize] = useState('28');

  useEffect(() => {
    const id = 'lje90-fonts';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${FONTS.map((f) => `family=${f.gf}`).join('&')}&display=swap`;
    document.head.appendChild(link);
  }, []);

  const f = FONTS[idx];
  const code = `-- Font Roblox: ${f.roblox} (dibuat oleh LJE90S STUDIO)
local label = Instance.new("TextLabel")
label.Size = UDim2.fromOffset(400, 60)
label.BackgroundTransparency = 1
label.Font = Enum.Font.${f.roblox}
label.Text = "${lua(text)}"
label.TextSize = ${parseInt(size) || 28}
label.TextColor3 = Color3.new(1, 1, 1)
label.Parent = script.Parent -- ganti dengan ScreenGui kamu
`;

  return (
    <ToolPage name="Font Preview" onBack={onBack} wide desc="Ketik teks, pilih salah satu dari 10 font Roblox. Preview berubah langsung, lalu copy kodenya.">
      <Card>
        <div className="grid gap-4 md:grid-cols-[1fr_8rem]">
          <Field label="Teks">
            <TI value={text} onChange={setText} />
          </Field>
          <Field label="Ukuran">
            <TI type="number" min={8} max={96} value={size} onChange={setSize} />
          </Field>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {FONTS.map((x, i) => (
            <button
              key={x.roblox}
              type="button"
              onClick={() => setIdx(i)}
              className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${idx === i ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'}`}
            >
              {x.roblox}
            </button>
          ))}
        </div>
      </Card>
      <Card title={`Preview - ${f.roblox}`}>
        <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-800 to-slate-950 p-6 text-center">
          <p className="break-words text-white" style={{ fontFamily: f.css, fontWeight: f.weight, fontSize: `${Math.min(96, Math.max(8, parseInt(size) || 28))}px`, lineHeight: 1.2 }}>
            {text || 'Ketik sesuatu...'}
          </p>
        </div>
        <p className="mt-2 text-xs text-slate-500">Preview memakai font web yang mirip; tampilan asli di Roblox bisa sedikit berbeda.</p>
      </Card>
      <Output value={code} filename={`font-${f.roblox}.lua`} title="Kode Lua" rows={10} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - AUDIO
 * ===================================================================== */

/* ---------- Roblox Music Approved (daftar + editor audio lokal) ---------- */

interface Song {
  rid: string;
  title: string;
  id: string;
  duration: string;
}

const SONG_SEED: Omit<Song, 'rid'>[] = [
  ['Lofi Chill Beat', '2:45'], ['Epic Orchestral', '3:12'], ['Upbeat Pop Loop', '2:08'], ['Dark Ambient', '4:01'],
  ['8-Bit Adventure', '1:58'], ['Synthwave Drive', '3:30'], ['Calm Piano', '2:52'], ['Funky Groove', '2:20'],
  ['Cinematic Trailer', '2:41'], ['Happy Ukulele', '1:47'], ['Boss Battle', '3:05'], ['Menu Theme', '1:30'],
  ['Spooky Night', '2:36'], ['Tropical House', '3:18'], ['Jazz Lounge', '3:44'], ['Acoustic Morning', '2:15'],
  ['Racing Energy', '2:50'], ['Fantasy Village', '3:22'], ['Sci-Fi Pulse', '2:33'], ['Victory Fanfare', '0:25'],
].map(([title, duration]) => ({ title, duration, id: '' }));

function encodeWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels;
  const len = buf.length * ch * 2;
  const ab = new ArrayBuffer(44 + len);
  const v = new DataView(ab);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + len, true);
  w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true);
  v.setUint32(28, buf.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, len, true);
  const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < buf.length; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

function AudioEditor() {
  const [file, setFile] = useState<File | null>(null);
  const [speed, setSpeed] = useState(1);
  const [gain, setGain] = useState(1);
  const [songName, setSongName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<{ url: string; blob: Blob } | null>(null);

  const songBase = fileSlug(songName) || fileSlug((file?.name ?? '').replace(/\.[^.]+$/, '')) || 'Lagu';
  const songFile = `${FILE_PREFIX}_${songBase}.wav`;

  async function process() {
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
      void ctx.close();
      const length = Math.max(1, Math.ceil(decoded.length / speed));
      const off = new OfflineAudioContext(decoded.numberOfChannels, length, decoded.sampleRate);
      const src = off.createBufferSource();
      src.buffer = decoded;
      src.playbackRate.value = speed;
      const g = off.createGain();
      g.gain.value = gain;
      src.connect(g).connect(off.destination);
      src.start();
      const rendered = await off.startRendering();
      const blob = encodeWav(rendered);
      if (res) URL.revokeObjectURL(res.url);
      setRes({ url: URL.createObjectURL(blob), blob });
    } catch {
      setErr('Audio tidak bisa diproses. Gunakan file MP3/WAV yang valid.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <FileDrop accept="audio/*" label={file ? `File: ${file.name}` : 'Upload MP3 / WAV'} onFiles={(f) => { setFile(f[0]); setRes(null); }} />
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <Field label={`Kecepatan: ${speed.toFixed(2)}x`}>
            <input type="range" min={0.5} max={2} step={0.05} value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))} />
          </Field>
          <Field label={`Volume: ${Math.round(gain * 100)}%`}>
            <input type="range" min={0} max={3} step={0.05} value={gain} onChange={(e) => setGain(parseFloat(e.target.value))} />
          </Field>
        </div>
        <div className="mt-4 max-w-md">
          <Field label="Nama Lagu" hint={`File: ${songFile}`}>
            <TI value={songName} onChange={setSongName} placeholder={file ? file.name.replace(/\.[^.]+$/, '') : 'Nama lagu'} />
          </Field>
        </div>
        <div className="mt-4">
          <Btn icon={busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} onClick={process} disabled={!file || busy}>
            {busy ? 'Memproses...' : 'Proses Audio'}
          </Btn>
        </div>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </Card>
      {res && (
        <Card title="Hasil">
          <audio controls src={res.url} className="w-full" />
          <div className="mt-4">
            <Btn icon={<Download size={16} />} onClick={() => downloadBlob(songFile, res.blob)}>
              Download WAV
            </Btn>
          </div>
        </Card>
      )}
    </div>
  );
}

function MusicTool({ onBack }: TP) {
  const [tab, setTab] = useState<'list' | 'editor'>('list');
  const [songs, setSongs] = useStored<Song[]>('lje90_music_v1', SONG_SEED.map((s) => ({ ...s, rid: crypto.randomUUID() })));
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [sid, setSid] = useState('');
  const [dur, setDur] = useState('');

  const filtered = songs.filter((s) => `${s.title} ${s.id}`.toLowerCase().includes(q.trim().toLowerCase()));
  const missing = songs.filter((s) => !s.id).length;
  const exportTxt = songs.filter((s) => s.id).map((s) => `${s.title} | ${s.id} | ${s.duration}`).join('\n');

  return (
    <ToolPage name="Roblox Music Approved" onBack={onBack} wide desc="Daftar lagu aman beserta ID dan durasi. Cari, lalu klik Copy ID. Ada juga editor audio (kecepatan & volume) tanpa server.">
      <div className="flex gap-2">
        {([['list', 'Daftar Lagu'], ['editor', 'Editor Audio']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${tab === k ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'editor' ? (
        <AudioEditor />
      ) : (
        <>
          {missing > 0 && (
            <Notice kind="warn">
              {missing} dari {songs.length} lagu belum punya ID. Isi kolom ID dengan ID audio yang sudah kamu cek sendiri di Creator Store (dan pastikan
              boleh dipakai di game kamu). Daftar ini sengaja tidak diisi ID acak supaya tidak menyesatkan.
            </Notice>
          )}
          <Card>
            <div className="mb-4 grid gap-3 md:grid-cols-[1fr_9rem_7rem_auto] md:items-end">
              <Field label="Judul lagu"><TI value={title} onChange={setTitle} placeholder="Judul" /></Field>
              <Field label="ID"><TI value={sid} onChange={(v) => setSid(v.replace(/\D/g, ''))} placeholder="123456" /></Field>
              <Field label="Durasi"><TI value={dur} onChange={setDur} placeholder="2:30" /></Field>
              <Btn icon={<Plus size={16} />} disabled={!title.trim()} onClick={() => { setSongs([{ rid: crypto.randomUUID(), title: title.trim(), id: sid, duration: dur || '-' }, ...songs]); setTitle(''); setSid(''); setDur(''); }}>
                Tambah
              </Btn>
            </div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full max-w-xs">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari judul atau ID..." className={`${fieldCls} pl-9`} />
              </div>
              <div className="flex gap-2">
                <CopyBtn text={exportTxt} label="Copy Daftar" small />
                <DlBtn filename="music-approved.txt" content={exportTxt} small />
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-sm">
                <thead className="bg-white/[0.05] text-xs uppercase tracking-wider text-slate-400">
                  <tr><th className="px-4 py-2.5">#</th><th className="px-4 py-2.5">Judul</th><th className="px-4 py-2.5">ID</th><th className="px-4 py-2.5">Durasi</th><th className="px-4 py-2.5 text-right">Aksi</th></tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Tidak ada lagu ditemukan.</td></tr>}
                  {filtered.map((s, i) => (
                    <tr key={s.rid} className="border-t border-white/5">
                      <td className="px-4 py-2 text-slate-500">{i + 1}</td>
                      <td className="px-4 py-2 font-semibold text-white">{s.title}</td>
                      <td className="px-4 py-2">
                        <input value={s.id} onChange={(e) => setSongs(songs.map((x) => (x.rid === s.rid ? { ...x, id: e.target.value.replace(/\D/g, '') } : x)))} placeholder="isi ID" className="w-36 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-brand-light outline-none focus:border-brand-light" />
                      </td>
                      <td className="px-4 py-2 text-slate-300">{s.duration}</td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-2">
                          <CopyBtn text={s.id} label="Copy ID" small disabled={!s.id} />
                          <Btn variant="ghost" small icon={<Trash2 size={13} />} onClick={() => setSongs(songs.filter((x) => x.rid !== s.rid))}>Hapus</Btn>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </ToolPage>
  );
}

/* ---------- Audio Alter ---------- */

function AudioAlterTool({ onBack }: TP) {
  const [soundId, setSoundId] = useState('');
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [effect, setEffect] = useState('Tidak ada');
  const [out, setOut] = useState('');
  const [url, setUrl] = useState('');

  const effects: Record<string, string> = {
    'Tidak ada': '',
    Reverb: 'local fx = Instance.new("ReverbSoundEffect")\nfx.DecayTime = 2.5\nfx.Density = 0.8\nfx.Parent = sound\n',
    Echo: 'local fx = Instance.new("EchoSoundEffect")\nfx.Delay = 0.4\nfx.Feedback = 0.45\nfx.Parent = sound\n',
    Distorsi: 'local fx = Instance.new("DistortionSoundEffect")\nfx.Level = 0.6\nfx.Parent = sound\n',
    'Bass Boost': 'local fx = Instance.new("EqualizerSoundEffect")\nfx.LowGain = 8\nfx.MidGain = 0\nfx.HighGain = -2\nfx.Parent = sound\n',
  };

  function generate() {
    setOut(`-- Audio Alter (dibuat oleh LJE90S STUDIO)
-- Taruh Script ini di dalam Part / SoundService.
local sound = Instance.new("Sound")
sound.Name = "AlteredSound"
sound.SoundId = "rbxassetid://${soundId || '0'}"
sound.PlaybackSpeed = ${speed.toFixed(2)}
sound.Volume = ${volume.toFixed(2)}
sound.Looped = true
sound.Parent = script.Parent

${effects[effect]}
sound:Play()
`);
  }

  return (
    <ToolPage name="Audio Alter" onBack={onBack} desc="Atur kecepatan, volume, dan efek suara, lalu generate script Sound. Bisa dites dengan file audio milikmu.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="ID Audio"><TI value={soundId} onChange={(v) => setSoundId(v.replace(/\D/g, ''))} placeholder="123456789" /></Field>
          <Field label="Efek"><Sel value={effect} onChange={setEffect} options={Object.keys(effects)} /></Field>
          <Field label={`Kecepatan: ${speed.toFixed(2)}x`}><input type="range" min={0.5} max={2} step={0.05} value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))} /></Field>
          <Field label={`Volume: ${volume.toFixed(2)}`}><input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(parseFloat(e.target.value))} /></Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn>
          <label className="cursor-pointer text-sm font-semibold text-brand-light hover:underline">
            Tes dengan file audio
            <input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { if (url) URL.revokeObjectURL(url); setUrl(URL.createObjectURL(f)); } }} />
          </label>
        </div>
        {url && (
          <audio
            key={url}
            controls
            src={url}
            className="mt-3 w-full"
            ref={(el) => { if (el) { el.playbackRate = speed; el.volume = Math.min(1, volume); } }}
            onPlay={(e) => { e.currentTarget.playbackRate = speed; e.currentTarget.volume = Math.min(1, volume); }}
          />
        )}
      </Card>
      <Output value={out} filename="audio-alter.lua" title="Script Lua" rows={14} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - UNGGAH KE ROBLOX
 * ===================================================================== */

/* ---------- Image Uploader ---------- */

function ImageUploaderTool({ onBack }: TP) {
  const [img, setImg] = useState<{ url: string; w: number; h: number; size: number } | null>(null);
  const [name, setName] = useState('');
  const [decalId, setDecalId] = useState('');
  const [out, setOut] = useState('');

  function generate() {
    const n = name.trim() || 'DecalBaru';
    const id = decalId || '0';
    setOut(`=== LANGKAH UPLOAD DECAL: ${n} ===
1. Buka https://create.roblox.com lalu login.
2. Menu Creations / Development Items -> Decals -> Upload Asset.
3. Pilih file gambar (${img ? `${img.w}x${img.h}px` : 'PNG/JPG'}), isi nama "${n}", lalu Upload.
4. Tunggu moderasi selesai, lalu salin ID dari URL halaman asset.
5. Format ID untuk script: rbxassetid://${id}
   (ID Decal bisa berbeda dari ID Image-nya. Jika gambar tidak muncul, pakai ID Image
    yang ada di Asset Manager Studio.)

=== SCRIPT PAKAI DECAL ===
local part = script.Parent -- Part tujuan

local decal = Instance.new("Decal")
decal.Name = "${lua(n)}"
decal.Texture = "rbxassetid://${id}"
decal.Face = Enum.NormalId.Front
decal.Parent = part

-- Untuk GUI: ImageLabel.Image = "rbxassetid://${id}"
`);
  }

  return (
    <ToolPage name="Image Uploader" onBack={onBack} desc="Upload gambar, isi nama Decal, dan generate panduan upload + script. Tool ini tidak mengunggah ke Roblox; kamu upload sendiri lewat Creator Hub.">
      <Card>
        <FileDrop
          accept="image/*"
          label={img ? `Ganti gambar (${img.w}×${img.h})` : 'Upload gambar'}
          onFiles={async (f) => {
            const im = await loadImage(f[0]);
            if (img) URL.revokeObjectURL(img.url);
            setImg({ url: URL.createObjectURL(f[0]), w: im.width, h: im.height, size: f[0].size });
            if (!name) setName(f[0].name.replace(/\.[^.]+$/, ''));
          }}
        />
        {img && (
          <div className="mt-4 flex items-center gap-4">
            <img src={img.url} alt="Preview" className="h-24 w-24 rounded-xl border border-white/10 object-cover" />
            <p className="text-sm text-slate-300">{img.w}×{img.h}px • {(img.size / 1024).toFixed(1)} KB</p>
          </div>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Nama Decal"><TI value={name} onChange={setName} placeholder="Logo Studio" /></Field>
          <Field label="ID Decal (isi setelah upload)" hint="Opsional"><TI value={decalId} onChange={(v) => setDecalId(v.replace(/\D/g, ''))} placeholder="123456789" /></Field>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn></div>
      </Card>
      <Output value={out} filename="decal-upload.txt" title="Panduan + Script" rows={20} />
    </ToolPage>
  );
}

/* ---------- Audio Uploader ---------- */

function AudioUploaderTool({ onBack }: TP) {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [out, setOut] = useState('');

  function generate() {
    const n = name.trim() || 'AudioBaru';
    setOut(`=== LANGKAH UPLOAD AUDIO: ${n} ===
1. Siapkan file audio (MP3 atau OGG) yang kamu punya hak pakainya.
2. Buka https://create.roblox.com -> Creations / Development Items -> Audio -> Upload Asset.
3. Pilih file, isi nama "${n}", lalu kirim dan tunggu moderasi selesai.
4. Salin ID audio dari URL halaman asset.
5. Format ID untuk script: rbxassetid://${id || '<ID_AUDIO>'}
6. Jika audio dipakai di game lain, atur izin penggunaannya di halaman asset.

=== SCRIPT PUTAR AUDIO ===
local SoundService = game:GetService("SoundService")

local sound = Instance.new("Sound")
sound.Name = "${lua(n)}"
sound.SoundId = "rbxassetid://${id || '0'}"
sound.Volume = 0.8
sound.Looped = false
sound.Parent = SoundService

sound.Loaded:Wait()
sound:Play()
`);
  }

  return (
    <ToolPage name="Audio Uploader" onBack={onBack} desc="Isi nama dan ID audio, generate langkah upload dan script untuk memutar audionya.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama Audio"><TI value={name} onChange={setName} placeholder="Musik Latar" /></Field>
          <Field label="ID Audio"><TI value={id} onChange={(v) => setId(v.replace(/\D/g, ''))} placeholder="123456789" /></Field>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn></div>
      </Card>
      <Output value={out} filename="audio-upload.txt" title="Langkah + Script" rows={20} />
    </ToolPage>
  );
}

/* ---------- 3D Model Uploader ---------- */

function ModelUploaderTool({ onBack }: TP) {
  const [name, setName] = useState('');
  const [meshId, setMeshId] = useState('');
  const [texId, setTexId] = useState('');
  const [out, setOut] = useState('');

  function generate() {
    const n = name.trim() || 'ModelBaru';
    setOut(`=== LANGKAH UPLOAD MODEL 3D: ${n} ===
1. Ekspor model dari Blender sebagai .fbx atau .obj (satu mesh, ada UV).
2. Di Roblox Studio: View -> Asset Manager -> Bulk Import, atau Creator Hub -> Models -> Upload.
3. Setelah selesai, klik kanan MeshPart -> Copy Asset ID (Mesh ID).
4. Texture diunggah sebagai Decal/Image terpisah; salin ID-nya.

=== SCRIPT PASANG MODEL ===
local InsertService = game:GetService("InsertService")

local meshPart = InsertService:CreateMeshPartAsync(
	"rbxassetid://${meshId || '0'}",
	Enum.CollisionFidelity.Default,
	Enum.RenderFidelity.Automatic
)
meshPart.Name = "${lua(n)}"
meshPart.Anchored = true
meshPart.Position = Vector3.new(0, 5, 0)
${texId ? `meshPart.TextureID = "rbxassetid://${texId}"\n` : '-- meshPart.TextureID = "rbxassetid://ID_TEXTURE"\n'}meshPart.Parent = workspace
`);
  }

  return (
    <ToolPage name="3D Model Uploader" onBack={onBack} desc="Panduan upload model 3D dan script untuk memasangnya di game memakai Mesh ID.">
      <Card>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Nama Model"><TI value={name} onChange={setName} placeholder="Pedang" /></Field>
          <Field label="Mesh ID"><TI value={meshId} onChange={(v) => setMeshId(v.replace(/\D/g, ''))} placeholder="123456789" /></Field>
          <Field label="Texture ID" hint="Opsional"><TI value={texId} onChange={(v) => setTexId(v.replace(/\D/g, ''))} placeholder="987654321" /></Field>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn></div>
      </Card>
      <Output value={out} filename="model-upload.txt" title="Panduan + Script" rows={20} />
    </ToolPage>
  );
}

/* ---------- Asset Permission ---------- */

function AssetPermissionTool({ onBack }: TP) {
  const [assetId, setAssetId] = useState('');
  const [type, setType] = useState('Audio');
  const [place, setPlace] = useState('');
  const [out, setOut] = useState('');

  function generate() {
    setOut(`=== CHECKLIST IZIN ASSET ${type.toUpperCase()} ${assetId} ===
1. Buka https://create.roblox.com -> Creations, cari asset ${assetId}.
2. Pastikan pemilik asset adalah akun/grup yang sama dengan pemilik game${place ? ` (Place ID ${place})` : ''}.
3. Buka pengaturan asset -> bagian Permissions / Distribute, lalu beri izin ke experience yang memakainya.
4. Untuk Audio: pastikan statusnya tidak diprivat dan sudah lolos moderasi.
5. Untuk Animation: animasi hanya bisa diputar di game milik pembuat yang sama (akun atau grup).
6. Tes di Studio (Play) dan lihat Output untuk pesan "not authorized" / "failed to load".

=== SCRIPT CEK ASSET (jalankan di Script server / Command Bar) ===
local MarketplaceService = game:GetService("MarketplaceService")

local ASSET_ID = ${assetId || '0'}

local ok, info = pcall(function()
	return MarketplaceService:GetProductInfo(ASSET_ID)
end)

if not ok then
	warn("Asset tidak ditemukan / tidak bisa diakses: " .. tostring(info))
else
	print("Nama   :", info.Name)
	print("Pembuat:", info.Creator.Name, "(" .. info.Creator.CreatorType .. " " .. info.Creator.CreatorTargetId .. ")")
	print("Game ini dibuat oleh:", game.CreatorType, game.CreatorId)
	if info.Creator.CreatorTargetId == game.CreatorId then
		print("OK: pemilik asset sama dengan pemilik game")
	else
		warn("Pemilik asset berbeda - minta/atur izin penggunaan")
	end
end
`);
  }

  return (
    <ToolPage name="Asset Permission" onBack={onBack} desc="Generate checklist izin asset dan script untuk mengecek pemilik asset terhadap pemilik game.">
      <Card>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="ID Asset"><TI value={assetId} onChange={(v) => setAssetId(v.replace(/\D/g, ''))} placeholder="123456789" /></Field>
          <Field label="Tipe"><Sel value={type} onChange={setType} options={['Audio', 'Animation', 'Decal', 'Model', 'Mesh']} /></Field>
          <Field label="Place ID" hint="Opsional"><TI value={place} onChange={(v) => setPlace(v.replace(/\D/g, ''))} placeholder="987654321" /></Field>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate} disabled={!assetId}>Generate</Btn></div>
      </Card>
      <Output value={out} filename="asset-permission.txt" title="Checklist + Script" rows={22} />
    </ToolPage>
  );
}

/* ---------- Audio Backup & Sync ---------- */

function AudioBackupTool({ onBack }: TP) {
  const [src, setSrc] = useState('');
  const [rows, setRows] = useState<{ name: string; id: string }[] | null>(null);

  function backup() {
    const seen = new Set<string>();
    const out: { name: string; id: string }[] = [];
    src.split('\n').forEach((line) => {
      const ids = line.match(/\d{5,}/g);
      if (!ids) return;
      const label = line.replace(/rbxassetid:\/\/|\d{5,}/g, '').replace(/[|,:;=\-"']/g, ' ').trim();
      ids.forEach((id, i) => {
        if (seen.has(id)) return;
        seen.add(id);
        out.push({ id, name: label && i === 0 ? label : `Audio ${out.length + 1}` });
      });
    });
    setRows(out);
  }

  const txt = rows ? `BACKUP AUDIO - LJE90S STUDIO (${nowStamp()})\nTotal: ${rows.length}\n\nNo | Nama | ID | Link\n${rows.map((r, i) => `${i + 1} | ${r.name} | ${r.id} | rbxassetid://${r.id}`).join('\n')}\n` : '';

  return (
    <ToolPage name="Audio Backup & Sync" onBack={onBack} desc="Tempel daftar ID audio (satu per baris, boleh dengan nama), klik Backup untuk dapat tabel rapi dan file .txt.">
      <Card>
        <TA value={src} onChange={setSrc} rows={10} placeholder={'Lagu Menu 123456789\nrbxassetid://987654321\n555666777'} />
        <div className="mt-3 flex gap-2">
          <Btn icon={<Download size={16} />} onClick={backup} disabled={!src.trim()}>Backup</Btn>
          <Btn variant="ghost" icon={<Trash2 size={15} />} onClick={() => { setSrc(''); setRows(null); }}>Clear</Btn>
        </div>
      </Card>
      {rows && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-white">{rows.length} ID unik ditemukan</p>
            <div className="flex gap-2"><CopyBtn text={txt} small /><DlBtn filename="backup-audio.txt" content={txt} label="Download .txt" small /></div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/[0.05] text-xs uppercase tracking-wider text-slate-400"><tr><th className="px-4 py-2.5">No</th><th className="px-4 py-2.5">Nama</th><th className="px-4 py-2.5">ID</th><th className="px-4 py-2.5">Link</th></tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">Tidak ada ID (minimal 5 digit) yang terdeteksi.</td></tr>}
                {rows.map((r, i) => (
                  <tr key={r.id} className="border-t border-white/5">
                    <td className="px-4 py-2 text-slate-500">{i + 1}</td>
                    <td className="px-4 py-2 font-semibold text-white">{r.name}</td>
                    <td className="px-4 py-2 font-mono text-brand-light">{r.id}</td>
                    <td className="px-4 py-2 font-mono text-xs text-slate-400">rbxassetid://{r.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </ToolPage>
  );
}

/* ---------- Animation Re-Uploader ---------- */

function AnimReuploaderTool({ onBack }: TP) {
  const [oldId, setOldId] = useState('');
  const [name, setName] = useState('');
  const [out, setOut] = useState('');

  function generate() {
    const n = name.trim() || 'AnimasiBaru';
    setOut(`-- Re-upload animasi milikmu (dibuat oleh LJE90S STUDIO)
-- Jalankan di Roblox Studio: tempel di Command Bar atau jadikan Plugin Script.
-- HANYA untuk animasi yang kamu buat sendiri / punya izin (akun atau grup yang sama).

local KeyframeSequenceProvider = game:GetService("KeyframeSequenceProvider")
local ServerStorage = game:GetService("ServerStorage")

local OLD_ID = "rbxassetid://${oldId || '0'}"
local NEW_NAME = "${lua(n)}"

local ok, sequence = pcall(function()
	return KeyframeSequenceProvider:GetKeyframeSequenceAsync(OLD_ID)
end)

if not ok or not sequence then
	warn("Gagal memuat animasi " .. OLD_ID .. " - pastikan kamu pemilik animasinya.")
	return
end

sequence.Name = NEW_NAME
sequence.Parent = ServerStorage
game:GetService("Selection"):Set({ sequence })

print("Animasi dimuat sebagai KeyframeSequence '" .. NEW_NAME .. "' di ServerStorage.")
print("Langkah terakhir: buka Animation Editor -> pilih rig -> Import/Load dari sequence ini")
print("lalu klik titik tiga -> Publish to Roblox, beri nama '" .. NEW_NAME .. "'.")
print("Salin ID baru yang muncul dan ganti ID lama di game kamu.")
`);
  }

  return (
    <ToolPage name="Animation Re-Uploader" onBack={onBack} desc="Untuk animasi milikmu sendiri: isi ID lama dan nama baru, generate script yang memuat animasi di Studio untuk dipublish ulang.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="ID Lama"><TI value={oldId} onChange={(v) => setOldId(v.replace(/\D/g, ''))} placeholder="123456789" /></Field>
          <Field label="Nama Baru"><TI value={name} onChange={setName} placeholder="IdleBaru" /></Field>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate} disabled={!oldId}>Generate</Btn></div>
      </Card>
      <Output value={out} filename="animation-reupload.lua" title="Script Re-Upload" rows={22} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Dev Product ---------- */

function DevProductTool({ onBack }: TP) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('99');
  const [desc, setDesc] = useState('');
  const [pid, setPid] = useState('');
  const [out, setOut] = useState('');

  function generate() {
    const n = name.trim() || 'Produk Baru';
    setOut(`-- Dev Product "${lua(n)}" (dibuat oleh LJE90S STUDIO)
-- LANGKAH: Creator Hub -> Experience -> Monetization -> Developer Products -> buat produk
--   Nama: ${n} | Harga: ${price} Robux | Deskripsi: ${desc.trim() || '-'}
-- Salin Product ID lalu isi PRODUCT_ID di bawah. Taruh Script ini di ServerScriptService.

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")

local PRODUCT_ID = ${pid || '0'}

local Products = {
	[PRODUCT_ID] = {
		Name = "${lua(n)}",
		Price = ${parseInt(price) || 0},
		Description = "${lua(desc.trim() || n)}",
		Grant = function(player)
			-- Hadiah pembelian: ganti sesuai kebutuhan
			local stats = player:FindFirstChild("leaderstats")
			local coins = stats and stats:FindFirstChild("Coins")
			if coins then coins.Value += 1000 end
		end,
	},
}

MarketplaceService.ProcessReceipt = function(receiptInfo)
	local player = Players:GetPlayerByUserId(receiptInfo.PlayerId)
	if not player then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end

	local product = Products[receiptInfo.ProductId]
	if not product then
		warn("Produk tidak dikenal: " .. receiptInfo.ProductId)
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end

	local ok, err = pcall(product.Grant, player)
	if not ok then
		warn("Gagal memberi hadiah: " .. tostring(err))
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end

	return Enum.ProductPurchaseDecision.PurchaseGranted
end

-- Tampilkan jendela beli (panggil dari server, mis. lewat RemoteEvent / ProximityPrompt):
-- MarketplaceService:PromptProductPurchase(player, PRODUCT_ID)
`);
  }

  return (
    <ToolPage name="Dev Product" onBack={onBack} desc="Isi nama, harga Robux, dan deskripsi. Generate script Dev Product lengkap dengan ProcessReceipt.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama Produk"><TI value={name} onChange={setName} placeholder="1000 Koin" /></Field>
          <Field label="Harga (Robux)"><TI type="number" min={1} value={price} onChange={setPrice} /></Field>
          <Field label="Product ID" hint="Opsional, isi setelah produk dibuat"><TI value={pid} onChange={(v) => setPid(v.replace(/\D/g, ''))} placeholder="1234567" /></Field>
          <Field label="Deskripsi"><TI value={desc} onChange={setDesc} placeholder="Tambah 1000 koin" /></Field>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn></div>
      </Card>
      <Output value={out} filename={`devproduct-${slugify(name) || 'produk'}.lua`} title="Script Dev Product" rows={22} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Badge Builder ---------- */

function BadgeBuilderTool({ onBack }: TP) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [trigger, setTrigger] = useState('join');
  const [badgeId, setBadgeId] = useState('');
  const [out, setOut] = useState('');

  function generate() {
    const n = name.trim() || 'Badge Baru';
    const trig =
      trigger === 'join'
        ? `Players.PlayerAdded:Connect(function(player)\n\tgiveBadge(player)\nend)`
        : trigger === 'touch'
        ? `local trigger = workspace:WaitForChild("BadgePart") -- Part pemicu\ntrigger.Touched:Connect(function(hit)\n\tlocal player = Players:GetPlayerFromCharacter(hit.Parent)\n\tif player then giveBadge(player) end\nend)`
        : `Players.PlayerAdded:Connect(function(player)\n\ttask.delay(300, function() -- 5 menit bermain\n\t\tif player.Parent then giveBadge(player) end\n\tend)\nend)`;
    setOut(`-- Badge "${lua(n)}" (dibuat oleh LJE90S STUDIO)
-- LANGKAH: Creator Hub -> Experience -> Engagement -> Badges -> Create Badge
--   Nama: ${n} | Deskripsi: ${desc.trim() || '-'}
-- Salin Badge ID ke BADGE_ID. Taruh Script ini di ServerScriptService.

local BadgeService = game:GetService("BadgeService")
local Players = game:GetService("Players")

local BADGE_ID = ${badgeId || '0'}

local function giveBadge(player)
	local ok, hasBadge = pcall(BadgeService.UserHasBadgeAsync, BadgeService, player.UserId, BADGE_ID)
	if not ok then
		warn("Gagal cek badge: " .. tostring(hasBadge))
		return
	end
	if hasBadge then return end

	local awarded, err = pcall(BadgeService.AwardBadge, BadgeService, player.UserId, BADGE_ID)
	if awarded then
		print(player.Name .. " mendapat badge ${lua(n)}")
	else
		warn("Gagal memberi badge: " .. tostring(err))
	end
end

${trig}
`);
  }

  return (
    <ToolPage name="Badge Builder" onBack={onBack} desc="Isi nama, deskripsi, dan pemicu badge. Generate langkah pembuatan dan script pemberian badge.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama Badge"><TI value={name} onChange={setName} placeholder="Pemain Pertama" /></Field>
          <Field label="Badge ID" hint="Opsional, isi setelah badge dibuat"><TI value={badgeId} onChange={(v) => setBadgeId(v.replace(/\D/g, ''))} placeholder="1234567" /></Field>
          <Field label="Deskripsi"><TI value={desc} onChange={setDesc} placeholder="Diberikan saat pertama masuk" /></Field>
          <Field label="Pemicu"><Sel value={trigger} onChange={setTrigger} options={[{ value: 'join', label: 'Saat masuk game' }, { value: 'touch', label: 'Menyentuh Part' }, { value: 'time', label: 'Bermain 5 menit' }]} /></Field>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn></div>
      </Card>
      <Output value={out} filename={`badge-${slugify(name) || 'baru'}.lua`} title="Script Badge" rows={22} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- UGC Converter ---------- */

const UGC_TYPES: Record<string, string> = {
  Hat: 'Hat',
  Rambut: 'Hair',
  'Aksesori Wajah': 'Face',
  Leher: 'Neck',
  Bahu: 'Shoulder',
  Depan: 'Front',
  Punggung: 'Back',
  Pinggang: 'Waist',
};

function UgcConverterTool({ onBack }: TP) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('100');
  const [desc, setDesc] = useState('');
  const [type, setType] = useState('Hat');
  const [assetId, setAssetId] = useState('');
  const [json, setJson] = useState('');
  const [script, setScript] = useState('');

  function generate() {
    const n = name.trim() || 'Item UGC';
    const t = UGC_TYPES[type];
    setJson(JSON.stringify({ name: n, description: desc.trim(), price: parseInt(price) || 0, currency: 'Robux', assetType: 'Accessory', accessoryType: t, assetId: assetId || null, createdWith: 'LJE90S STUDIO', createdAt: new Date().toISOString() }, null, 2));
    setScript(`-- UGC "${lua(n)}" - ${type} (dibuat oleh LJE90S STUDIO)
-- Tes aksesori ke karakter pemain. Taruh Script ini di ServerScriptService.

local Players = game:GetService("Players")

local ITEM = {
	Name = "${lua(n)}",
	Price = ${parseInt(price) || 0},
	Description = "${lua(desc.trim())}",
	AssetId = ${assetId || '0'},
	AccessoryType = Enum.AccessoryType.${t},
}

local function wear(player)
	local character = player.Character or player.CharacterAdded:Wait()
	local humanoid = character:WaitForChild("Humanoid")
	local description = humanoid:GetAppliedDescription()

	local list = description:GetAccessories(true)
	table.insert(list, {
		Order = #list + 1,
		AssetId = ITEM.AssetId,
		AccessoryType = ITEM.AccessoryType,
	})
	description:SetAccessories(list, true)
	humanoid:ApplyDescription(description)
end

Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function()
		task.wait(1)
		pcall(wear, player)
	end)
end)
`);
  }

  return (
    <ToolPage name="UGC Converter" onBack={onBack} wide desc="Isi nama, harga, deskripsi, dan tipe aksesori. Generate JSON data item dan script untuk mencobanya di karakter.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama"><TI value={name} onChange={setName} placeholder="Topi Keren" /></Field>
          <Field label="Harga (Robux)"><TI type="number" min={0} value={price} onChange={setPrice} /></Field>
          <Field label="Tipe"><Sel value={type} onChange={setType} options={Object.keys(UGC_TYPES)} /></Field>
          <Field label="ID Asset" hint="Opsional"><TI value={assetId} onChange={(v) => setAssetId(v.replace(/\D/g, ''))} placeholder="123456789" /></Field>
        </div>
        <div className="mt-4"><Field label="Deskripsi"><TI value={desc} onChange={setDesc} placeholder="Deskripsi item" /></Field></div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn></div>
      </Card>
      <div className="grid gap-5 md:grid-cols-2">
        <Output value={json} filename={`${slugify(name) || 'ugc'}.json`} title="JSON" rows={16} mime="application/json" />
        <Output value={script} filename={`${slugify(name) || 'ugc'}.lua`} title="Script UGC" rows={16} dlLabel="Download .lua" />
      </div>
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - DATA & GAME
 * ===================================================================== */

function toLuaValue(v: unknown, depth = 0): string {
  const pad = '\t'.repeat(depth + 1);
  const end = '\t'.repeat(depth);
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'string') return `"${lua(v)}"`;
  if (Array.isArray(v)) return v.length ? `{\n${v.map((x) => `${pad}${toLuaValue(x, depth + 1)},`).join('\n')}\n${end}}` : '{}';
  const entries = Object.entries(v as Record<string, unknown>);
  return entries.length ? `{\n${entries.map(([k, x]) => `${pad}["${lua(k)}"] = ${toLuaValue(x, depth + 1)},`).join('\n')}\n${end}}` : '{}';
}

function DataStoreTool({ onBack }: TP) {
  const [store, setStore] = useState('PlayerData');
  const [key, setKey] = useState('Player_{UserId}');
  const [value, setValue] = useState('{"Coins": 0, "Level": 1}');
  const [out, setOut] = useState('');

  function generate() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = value.trim() === '' ? 0 : value;
    }
    const keyExpr = `"${lua(key || 'Player_{UserId}').replace('{UserId}', '" .. player.UserId .. "')}"`.replace(/ \.\. ""$/, '');
    setOut(`-- DataStore "${lua(store)}" (dibuat oleh LJE90S STUDIO)
-- Taruh Script ini di ServerScriptService.
-- Di Studio: Game Settings -> Security -> Enable Studio Access to API Services.

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")

local store = DataStoreService:GetDataStore("${lua(store || 'PlayerData')}")

local DEFAULT_DATA = ${toLuaValue(parsed)}

local sessionData = {}

local function copy(v)
	if type(v) == "table" then
		local t = {}
		for k, x in pairs(v) do t[k] = copy(x) end
		return t
	end
	return v
end

local function keyFor(player)
	return ${keyExpr}
end

local function withRetry(fn)
	for attempt = 1, 3 do
		local ok, result = pcall(fn)
		if ok then return true, result end
		warn("DataStore gagal (percobaan " .. attempt .. "): " .. tostring(result))
		task.wait(1)
	end
	return false
end

local function load(player)
	local ok, data = withRetry(function()
		return store:GetAsync(keyFor(player))
	end)
	if ok and data ~= nil then
		sessionData[player] = data
	else
		sessionData[player] = copy(DEFAULT_DATA)
	end
	print("Data dimuat untuk " .. player.Name, sessionData[player])
end

local function save(player)
	local data = sessionData[player]
	if data == nil then return end
	local ok = withRetry(function()
		store:UpdateAsync(keyFor(player), function()
			return data
		end)
	end)
	if ok then print("Data disimpan untuk " .. player.Name) end
end

Players.PlayerAdded:Connect(load)
Players.PlayerRemoving:Connect(function(player)
	save(player)
	sessionData[player] = nil
end)

for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(load, player)
end

game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do
		save(player)
	end
end)

-- Akses data pemain lain di script: sessionData[player]
`);
  }

  return (
    <ToolPage name="DataStore Manager" onBack={onBack} desc="Isi nama DataStore, key, dan value default (angka, teks, atau JSON). Generate script DataStore lengkap dengan retry dan BindToClose.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama DataStore"><TI value={store} onChange={setStore} /></Field>
          <Field label="Key" hint="Pakai {UserId} agar key unik per pemain"><TI value={key} onChange={setKey} /></Field>
        </div>
        <div className="mt-4"><Field label="Value default" hint="Contoh: 0, teks, atau JSON seperti {&quot;Coins&quot;: 0}"><TA value={value} onChange={setValue} rows={4} /></Field></div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn></div>
      </Card>
      <Output value={out} filename={`datastore-${slugify(store) || 'data'}.lua`} title="Script DataStore" rows={24} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- Kalkulator Robux ---------- */

const DEVEX_RATES = [
  { value: '0.0038', label: 'Standar - $0,0038 / Robux' },
  { value: '0.0054', label: '18+ - $0,0054 / Robux (khusus kondisi tertentu)' },
  { value: '0.0035', label: 'Lama (sebelum 5 Sep 2025) - $0,0035 / Robux' },
];

function RobuxCalcTool({ onBack }: TP) {
  const [amount, setAmount] = useState('1000');
  const [rate, setRate] = useState('0.0038');
  const [kurs, setKurs] = useStored('lje90_kurs', '16000');
  const r = Math.max(0, parseFloat(amount) || 0);
  const afterTax = r * 0.7;
  const usd = afterTax * parseFloat(rate);
  const idr = usd * (parseFloat(kurs) || 0);
  const sellPrice = Math.ceil(r / 0.7);
  const fmt = (n: number, d = 2) => n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  const summary = `Kalkulator Robux - LJE90S STUDIO\nJumlah Robux      : ${fmt(r, 0)}\nSetelah Pajak 30% : ${fmt(afterTax, 0)} Robux\nDevEx (rate ${rate}): $${fmt(usd)}\nEstimasi Rupiah   : Rp ${fmt(idr, 0)} (kurs ${kurs})\nHarga Jual        : ${fmt(sellPrice, 0)} Robux (agar bersih ${fmt(r, 0)})\n`;

  return (
    <ToolPage name="Kalkulator Robux" onBack={onBack} desc="Ketik jumlah Robux, hasil langsung berubah: setelah pajak 30%, DevEx USD, dan harga jual.">
      <Card>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Jumlah Robux"><TI type="number" min={0} value={amount} onChange={setAmount} /></Field>
          <Field label="Rate DevEx"><Sel value={rate} onChange={setRate} options={DEVEX_RATES} /></Field>
          <Field label="Kurs USD → Rupiah" hint="Ubah sesuai kurs hari ini"><TI type="number" min={0} value={kurs} onChange={setKurs} /></Field>
        </div>
      </Card>
      <div className="grid gap-3 md:grid-cols-4">
        <Stat label="Setelah Pajak 30%" value={`${fmt(afterTax, 0)} R$`} />
        <Stat label="DevEx (USD)" value={`$${fmt(usd)}`} tone="ok" />
        <Stat label="Estimasi Rupiah" value={`Rp ${fmt(idr, 0)}`} />
        <Stat label="Harga Jual (agar bersih)" value={`${fmt(sellPrice, 0)} R$`} />
      </div>
      <Notice>DevEx hanya bisa dicairkan dari Earned Robux, minimal 30.000 Robux. Rate dapat berubah; cek halaman resmi Roblox untuk angka terbaru.</Notice>
      <Output value={summary} filename="kalkulator-robux.txt" title="Ringkasan" rows={7} />
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - INFO ROBLOX
 * ===================================================================== */

function LookupTool({ onBack }: TP) {
  const [user, setUser] = useState('');
  const [res, setRes] = useState<{ ok: boolean; url: string; msg: string } | null>(null);

  function check() {
    const v = user.trim();
    if (/^\d{1,12}$/.test(v)) {
      return setRes({ ok: true, url: `https://www.roblox.com/users/${v}/profile`, msg: `Terdeteksi sebagai User ID ${v}.` });
    }
    if (!/^[A-Za-z0-9_]{3,20}$/.test(v) || v.startsWith('_') || v.endsWith('_') || (v.match(/_/g) ?? []).length > 1) {
      return setRes({ ok: false, url: '', msg: 'Username tidak valid. Gunakan 3-20 karakter huruf, angka, atau satu underscore (tidak di awal/akhir).' });
    }
    setRes({ ok: true, url: `https://www.roblox.com/search/users?keyword=${encodeURIComponent(v)}`, msg: `Format username "${v}" valid. Buka pencarian Roblox untuk melihat profilnya.` });
  }

  return (
    <ToolPage name="Roblox Lookup" onBack={onBack} desc="Isi username (atau User ID) lalu klik Cek untuk membuka profil di roblox.com. Browser tidak bisa memanggil API Roblox langsung, jadi pengecekan dilakukan di situs resmi.">
      <Card>
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <Field label="Username / User ID"><TI value={user} onChange={setUser} placeholder="Roblox" /></Field>
          <Btn icon={<Search size={16} />} onClick={check} disabled={!user.trim()}>Cek</Btn>
        </div>
      </Card>
      {res && (
        <Card>
          <Notice kind={res.ok ? 'ok' : 'err'}>{res.msg}</Notice>
          {res.ok && (
            <div className="mt-4 space-y-3">
              <p className="break-all rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 font-mono text-xs text-brand-light">{res.url}</p>
              <div className="flex flex-wrap gap-2">
                <a href={res.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold">
                  <ExternalLink size={15} /> Buka di roblox.com
                </a>
                <CopyBtn text={res.url} label="Salin Profil" />
              </div>
            </div>
          )}
        </Card>
      )}
    </ToolPage>
  );
}

const POPULAR_GAMES = [
  { name: 'Adopt Me!', id: '920587237' },
  { name: 'Brookhaven RP', id: '4924922222' },
  { name: 'Blox Fruits', id: '2753915549' },
];

function ServerStatusTool({ onBack }: TP) {
  const [ping, setPing] = useState(() => 24 + Math.floor(Math.random() * 40));
  const [checked, setChecked] = useState(() => new Date());
  const [busy, setBusy] = useState(false);

  function refresh() {
    setBusy(true);
    setTimeout(() => {
      setPing(20 + Math.floor(Math.random() * 60));
      setChecked(new Date());
      setBusy(false);
    }, 600);
  }
  const tone = ping < 50 ? 'ok' : ping < 90 ? 'warn' : 'bad';

  return (
    <ToolPage name="Server Status" onBack={onBack} desc="Status server LJE90S STUDIO dengan ping simulasi, plus pintasan ke 3 game populer.">
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Status" value={<span className="flex items-center justify-center gap-2"><span className="h-3 w-3 animate-pulse rounded-full bg-emerald-400" />Online</span>} tone="ok" />
        <Stat label="Ping (simulasi)" value={`${ping} ms`} tone={tone} />
        <Stat label="Dicek" value={checked.toLocaleTimeString('id-ID')} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn icon={<RefreshCw size={16} className={busy ? 'animate-spin' : ''} />} onClick={refresh} disabled={busy}>Refresh</Btn>
        <a href="https://status.roblox.com" target="_blank" rel="noopener noreferrer" className="btn btn-ghost flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold">
          <ExternalLink size={15} /> Status resmi Roblox
        </a>
      </div>
      <Card title="Game Populer">
        <ul className="divide-y divide-white/5">
          {POPULAR_GAMES.map((g, i) => (
            <li key={g.id} className="flex items-center justify-between gap-3 py-3">
              <span className="font-semibold text-white">{i + 1}. {g.name}</span>
              <a href={`https://www.roblox.com/games/${g.id}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm font-semibold text-brand-light hover:underline">
                Kunjungi <ExternalLink size={14} />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Ping di atas adalah simulasi, bukan pengukuran server Roblox sebenarnya.</p>
      </Card>
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - SOSIAL
 * ===================================================================== */

interface BioData {
  u: string;
  d: string;
  y: string;
  g: string;
}

const encodeBio = (b: BioData) => btoa(encodeURIComponent(JSON.stringify(b)));
function decodeBio(s: string): BioData | null {
  try {
    const o = JSON.parse(decodeURIComponent(atob(s))) as Partial<BioData>;
    return { u: String(o.u ?? ''), d: String(o.d ?? ''), y: String(o.y ?? ''), g: String(o.g ?? '') };
  } catch {
    return null;
  }
}

function BioCard({ bio }: { bio: BioData }) {
  const links = [
    { label: 'Discord', value: bio.d, url: safeUrl(bio.d.includes('.') || bio.d.includes('/') ? bio.d : '') },
    { label: 'YouTube', value: bio.y, url: safeUrl(bio.y.startsWith('@') ? `youtube.com/${bio.y}` : bio.y) },
    { label: 'Game Roblox', value: bio.g, url: safeUrl(bio.g) },
  ].filter((l) => l.value.trim());
  return (
    <div className="mx-auto w-full max-w-sm rounded-3xl border border-brand-light/30 bg-gradient-to-b from-brand/20 to-black/60 p-6 text-center shadow-2xl shadow-brand/20">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand text-3xl font-black text-white">{(bio.u || '?').charAt(0).toUpperCase()}</div>
      <h3 className="mt-3 text-xl font-extrabold text-white">@{bio.u || 'username'}</h3>
      <p className="text-xs uppercase tracking-widest text-brand-light">LJE90S STUDIO Creator</p>
      <div className="mt-5 space-y-2.5">
        {links.length === 0 && <p className="text-sm text-slate-400">Belum ada link.</p>}
        {links.map((l) =>
          l.url ? (
            <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-ghost block rounded-xl px-4 py-3 text-sm font-bold">{l.label}</a>
          ) : (
            <div key={l.label} className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm font-bold text-white">{l.label}: <span className="text-brand-light">{l.value}</span></div>
          )
        )}
      </div>
    </div>
  );
}

/** Halaman publik Bio Link (dibuka dari link #bio=...). Tidak butuh login. */
function BioPublicPage() {
  const bio = decodeBio(window.location.hash.replace(/^#bio=/, ''));
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ink px-4 py-10 text-slate-100">
      {bio ? <BioCard bio={bio} /> : <p className="text-slate-400">Link Bio tidak valid.</p>}
      <a href={window.location.pathname} className="mt-8 text-xs font-semibold text-slate-500 hover:text-brand-light">dibuat dengan LJE90S STUDIO</a>
    </div>
  );
}

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

function BioLinkTool({ onBack }: TP) {
  const [bio, setBio] = useState<BioData>({ u: '', d: '', y: '', g: '' });
  const [made, setMade] = useState<BioData | null>(null);
  const link = made ? `${window.location.origin}${window.location.pathname}#bio=${encodeBio(made)}` : '';

  const html = made
    ? `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>@${escHtml(made.u)}</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#05070f;font-family:system-ui,sans-serif;color:#fff}.c{width:min(22rem,90vw);text-align:center;padding:1.5rem;border:1px solid #38bdf84d;border-radius:1.5rem;background:linear-gradient(#2563eb33,#000a)}.a{width:5rem;height:5rem;border-radius:50%;background:#2563eb;margin:0 auto;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:900}a,.i{display:block;margin-top:.7rem;padding:.8rem;border:1px solid #fff4;border-radius:.8rem;color:#fff;text-decoration:none;font-weight:700;font-size:.9rem}</style></head><body><div class="c"><div class="a">${escHtml((made.u || '?').charAt(0).toUpperCase())}</div><h2>@${escHtml(made.u)}</h2>${[
        ['Discord', made.d, safeUrl(made.d.includes('.') || made.d.includes('/') ? made.d : '')],
        ['YouTube', made.y, safeUrl(made.y.startsWith('@') ? `youtube.com/${made.y}` : made.y)],
        ['Game Roblox', made.g, safeUrl(made.g)],
      ]
        .filter((x) => x[1])
        .map((x) => (x[2] ? `<a href="${escHtml(String(x[2]))}" target="_blank" rel="noopener nofollow">${x[0]}</a>` : `<div class="i">${x[0]}: ${escHtml(String(x[1]))}</div>`))
        .join('')}</div></body></html>`
    : '';

  return (
    <ToolPage name="Bio Link" onBack={onBack} wide desc="Isi username dan link sosialmu, klik Generate untuk membuat halaman Bio Link mini dengan link yang bisa dibagikan.">
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Data">
          <div className="space-y-4">
            <Field label="Username"><TI value={bio.u} onChange={(v) => setBio({ ...bio, u: v })} placeholder="namakamu" /></Field>
            <Field label="Discord" hint="Link invite atau username"><TI value={bio.d} onChange={(v) => setBio({ ...bio, d: v })} placeholder="discord.gg/xxxx" /></Field>
            <Field label="YouTube" hint="Link channel atau @handle"><TI value={bio.y} onChange={(v) => setBio({ ...bio, y: v })} placeholder="@channelkamu" /></Field>
            <Field label="Game Roblox" hint="Link game"><TI value={bio.g} onChange={(v) => setBio({ ...bio, g: v })} placeholder="roblox.com/games/..." /></Field>
            <Btn icon={<Wand2 size={16} />} onClick={() => setMade({ ...bio })} disabled={!bio.u.trim()}>Generate Bio Link</Btn>
          </div>
        </Card>
        <Card title="Preview">{made ? <BioCard bio={made} /> : <p className="py-16 text-center text-sm text-slate-500">Klik Generate untuk melihat preview.</p>}</Card>
      </div>
      {made && (
        <Card title="Link Bio">
          <p className="break-all rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 font-mono text-xs text-brand-light">{link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyBtn text={link} label="Copy Link" />
            <DlBtn filename={`biolink-${slugify(made.u) || 'saya'}.html`} content={html} label="Download HTML" mime="text/html" />
          </div>
        </Card>
      )}
    </ToolPage>
  );
}

/* ---------- Discord Channel Styler ---------- */

const SMALL_CAPS: Record<string, string> = { a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ' };
const smallCaps = (s: string) => [...s.toLowerCase()].map((c) => SMALL_CAPS[c] ?? c).join('');

const EMOJI_SETS = ['🔥', '⚡', '💎', '🎮', '👑', '🚀', '😂', '🤡', '📢', '📌', '🎵', '💬'];

function DiscordStylerTool({ onBack }: TP) {
  const [name, setName] = useState('');
  const [style, setStyle] = useState('Keren');
  const [emoji, setEmoji] = useState('🔥');
  const [out, setOut] = useState<string[]>([]);

  function generate() {
    const n = (name.trim() || 'general').toLowerCase().replace(/\s+/g, '-');
    const e = emoji;
    const map: Record<string, string[]> = {
      Keren: [`${e}・${n}`, `「${e}」${n}`, `${e}┃${smallCaps(n)}`, `『${n}』${e}`, `${e}｜${smallCaps(n)}｜${e}`],
      Lucu: [`${e}・${n}-wkwk`, `${n}-hehe-${e}`, `${e}・${n}-ngakak`, `${e}｜${n}-receh`, `ruang-${n}-${e}`],
      Formal: [`${e}・${n}-resmi`, `${e}｜${n}`, `「${e}」${n}-info`, `${e}┃${n}-official`, `${e}・${smallCaps(n)}`],
    };
    setOut(map[style]);
  }

  const all = out.join('\n');
  return (
    <ToolPage name="Discord Channel Styler" onBack={onBack} desc="Ketik nama channel, pilih gaya dan emoji, dapatkan 5 variasi nama channel yang siap di-copy.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama Channel"><TI value={name} onChange={setName} placeholder="pengumuman" /></Field>
          <Field label="Gaya"><Sel value={style} onChange={setStyle} options={['Keren', 'Lucu', 'Formal']} /></Field>
        </div>
        <div className="mt-4">
          <span className="mb-1.5 block text-sm font-semibold text-slate-200">Emoji</span>
          <div className="flex flex-wrap gap-2">
            {EMOJI_SETS.map((x) => (
              <button key={x} type="button" onClick={() => setEmoji(x)} className={`h-10 w-10 rounded-xl border text-lg transition ${emoji === x ? 'border-brand-light bg-brand/20' : 'border-white/10 hover:border-white/30'}`}>{x}</button>
            ))}
          </div>
        </div>
        <div className="mt-4"><Btn icon={<Wand2 size={16} />} onClick={generate}>Generate 5 Variasi</Btn></div>
      </Card>
      {out.length > 0 && (
        <Card title="Variasi">
          <ul className="space-y-2">
            {out.map((v, i) => (
              <li key={i} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5">
                <span className="truncate text-base text-white"># {v}</span>
                <CopyBtn text={v} small />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2"><CopyBtn text={all} label="Copy Semua" small /><DlBtn filename="channel-names.txt" content={all} small /></div>
          <p className="mt-3 text-xs text-slate-500">Tips: Discord otomatis mengubah spasi menjadi tanda hubung dan huruf kecil pada channel teks.</p>
        </Card>
      )}
    </ToolPage>
  );
}

/* =====================================================================
 *  TOOLS - PLUGIN & EXE
 * ===================================================================== */

const PLUGINS: { name: string; desc: string; url: string; steps: string[] }[] = [
  {
    name: 'Roblox Studio',
    desc: 'Editor resmi untuk membuat game Roblox.',
    url: 'https://create.roblox.com/landing',
    steps: ['Buka https://create.roblox.com/landing lalu login.', 'Klik tombol Start Creating / Download Studio.', 'Jalankan installer RobloxStudioInstaller.exe sampai selesai.', 'Buka Roblox Studio dan login dengan akun Roblox kamu.'],
  },
  {
    name: 'Rojo',
    desc: 'Sinkronisasi project Roblox dengan file di komputer (pakai VS Code / Git).',
    url: 'https://rojo.space/docs',
    steps: ['Pasang Rokit (manajer tool) dari https://github.com/rojo-rbx/rokit.', 'Di folder project jalankan: rokit add rojo-rbx/rojo', 'Pasang plugin Studio: rojo plugin install', 'Buat project: rojo init, lalu jalankan: rojo serve', 'Di Studio buka plugin Rojo dan klik Connect.'],
  },
  {
    name: 'Wally',
    desc: 'Package manager untuk library Roblox.',
    url: 'https://wally.run',
    steps: ['Pastikan Rokit sudah terpasang.', 'Jalankan: rokit add UpliftGames/wally', 'Buat wally.toml, tambahkan dependency, lalu jalankan: wally install', 'Folder Packages bisa disinkronkan dengan Rojo.'],
  },
  {
    name: 'StyLua',
    desc: 'Formatter kode Luau agar rapi dan konsisten.',
    url: 'https://github.com/JohnnyMorganz/StyLua',
    steps: ['Pastikan Rokit sudah terpasang.', 'Jalankan: rokit add JohnnyMorganz/StyLua', 'Format semua file: stylua src', 'Opsional: pasang ekstensi StyLua di VS Code untuk format saat simpan.'],
  },
  {
    name: 'Selene',
    desc: 'Linter untuk Lua/Luau, menangkap bug umum.',
    url: 'https://github.com/Kampfkarren/selene',
    steps: ['Pastikan Rokit sudah terpasang.', 'Jalankan: rokit add Kampfkarren/selene', 'Buat selene.toml berisi: std = "roblox"', 'Jalankan: selene src'],
  },
  {
    name: 'Luau LSP (VS Code)',
    desc: 'Autocomplete & type checking Luau di Visual Studio Code.',
    url: 'https://github.com/JohnnyMorganz/luau-lsp',
    steps: ['Pasang Visual Studio Code dari https://code.visualstudio.com.', 'Buka tab Extensions (Ctrl+Shift+X).', 'Cari "Luau Language Server" (JohnnyMorganz) lalu Install.', 'Buka folder project Rojo kamu; autocomplete aktif otomatis.'],
  },
];

function PluginTool({ onBack }: TP) {
  const [sel, setSel] = useState(PLUGINS[0].name);
  const [guide, setGuide] = useState('');
  const p = PLUGINS.find((x) => x.name === sel) ?? PLUGINS[0];

  function show() {
    setGuide(`PANDUAN INSTALASI - ${p.name}
${p.desc}
Sumber resmi: ${p.url}

${p.steps.map((s, i) => `Langkah ${i + 1}: ${s}`).join('\n')}

Catatan: unduh hanya dari link resmi di atas. Dibuat oleh LJE90S STUDIO.
`);
  }

  return (
    <ToolPage name="Plugin & Exe" onBack={onBack} desc="Pilih plugin atau tool, klik Download untuk panduan instalasi langkah demi langkah dan file .txt.">
      <Card>
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <Field label="Pilih Plugin / Tool" hint={p.desc}><Sel value={sel} onChange={(v) => { setSel(v); setGuide(''); }} options={PLUGINS.map((x) => x.name)} /></Field>
          <Btn icon={<Download size={16} />} onClick={show}>Download</Btn>
        </div>
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-light hover:underline">
          Buka halaman resmi {p.name} <ExternalLink size={14} />
        </a>
      </Card>
      {guide && (
        <Card title="Langkah Instalasi">
          <ol className="space-y-2">
            {p.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm text-slate-200">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-black text-white">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <Output value={guide} filename={`panduan-${slugify(p.name)}.txt`} title="Panduan (.txt)" rows={12} dlLabel="Download .txt" />
    </ToolPage>
  );
}

/* ---------- TC Mobile ---------- */

function MobileTool({ onBack }: TP) {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'joystick' | 'tombol'>('joystick');
  const [out, setOut] = useState('');
  const [shown, setShown] = useState<'joystick' | 'tombol' | null>(null);

  function generate() {
    const n = name.trim() || 'Game Saya';
    setShown(mode);
    if (mode === 'joystick') {
      setOut(`-- Kontrol Mobile Joystick - ${lua(n)} (dibuat oleh LJE90S STUDIO)
-- Taruh LocalScript ini di StarterPlayer > StarterPlayerScripts.
-- Agar joystick bawaan Roblox tidak ikut muncul: StarterPlayer > DevTouchMovementMode = Scriptable

local Players = game:GetService("Players")
local UserInputService = game:GetService("UserInputService")
local RunService = game:GetService("RunService")

if not UserInputService.TouchEnabled then return end -- hapus baris ini untuk tes di PC

local player = Players.LocalPlayer
local RADIUS = 70

local gui = Instance.new("ScreenGui")
gui.Name = "MobileControls"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local base = Instance.new("Frame")
base.AnchorPoint = Vector2.new(0, 1)
base.Position = UDim2.new(0, 40, 1, -40)
base.Size = UDim2.fromOffset(RADIUS * 2, RADIUS * 2)
base.BackgroundColor3 = Color3.fromRGB(20, 30, 60)
base.BackgroundTransparency = 0.3
base.Parent = gui
Instance.new("UICorner", base).CornerRadius = UDim.new(1, 0)

local knob = Instance.new("Frame")
knob.AnchorPoint = Vector2.new(0.5, 0.5)
knob.Position = UDim2.fromScale(0.5, 0.5)
knob.Size = UDim2.fromOffset(60, 60)
knob.BackgroundColor3 = Color3.fromRGB(37, 99, 235)
knob.Parent = base
Instance.new("UICorner", knob).CornerRadius = UDim.new(1, 0)

local jump = Instance.new("TextButton")
jump.AnchorPoint = Vector2.new(1, 1)
jump.Position = UDim2.new(1, -40, 1, -40)
jump.Size = UDim2.fromOffset(80, 80)
jump.BackgroundColor3 = Color3.fromRGB(37, 99, 235)
jump.Text = "LOMPAT"
jump.Font = Enum.Font.GothamBold
jump.TextColor3 = Color3.new(1, 1, 1)
jump.TextSize = 14
jump.Parent = gui
Instance.new("UICorner", jump).CornerRadius = UDim.new(1, 0)

local function getHumanoid()
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid")
end

jump.Activated:Connect(function()
	local humanoid = getHumanoid()
	if humanoid then humanoid.Jump = true end
end)

local activeTouch = nil
local moveVector = Vector3.zero

base.InputBegan:Connect(function(input)
	if input.UserInputType == Enum.UserInputType.Touch and not activeTouch then
		activeTouch = input
	end
end)

UserInputService.TouchMoved:Connect(function(input)
	if input ~= activeTouch then return end
	local center = base.AbsolutePosition + base.AbsoluteSize / 2
	local delta = Vector2.new(input.Position.X, input.Position.Y) - center
	if delta.Magnitude > RADIUS then
		delta = delta.Unit * RADIUS
	end
	knob.Position = UDim2.new(0.5, delta.X, 0.5, delta.Y)
	moveVector = Vector3.new(delta.X / RADIUS, 0, delta.Y / RADIUS)
end)

UserInputService.TouchEnded:Connect(function(input)
	if input == activeTouch then
		activeTouch = nil
		knob.Position = UDim2.fromScale(0.5, 0.5)
		moveVector = Vector3.zero
	end
end)

RunService.RenderStepped:Connect(function()
	local humanoid = getHumanoid()
	if humanoid then
		humanoid:Move(moveVector, true)
	end
end)
`);
    } else {
      setOut(`-- Kontrol Mobile Tombol - ${lua(n)} (dibuat oleh LJE90S STUDIO)
-- Taruh LocalScript ini di StarterPlayer > StarterPlayerScripts.

local Players = game:GetService("Players")
local ContextActionService = game:GetService("ContextActionService")

local player = Players.LocalPlayer
local sprinting = false

local function getHumanoid()
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid")
end

local function onJump(_, state)
	if state == Enum.UserInputState.Begin then
		local humanoid = getHumanoid()
		if humanoid then humanoid.Jump = true end
	end
end

local function onSprint(_, state)
	if state ~= Enum.UserInputState.Begin then return end
	sprinting = not sprinting
	local humanoid = getHumanoid()
	if humanoid then humanoid.WalkSpeed = sprinting and 28 or 16 end
	ContextActionService:SetTitle("Lari", sprinting and "Jalan" or "Lari")
end

local function onAction(_, state)
	if state == Enum.UserInputState.Begin then
		print("Aksi ditekan di ${lua(n)}") -- ganti: FireServer ke RemoteEvent
	end
end

ContextActionService:BindAction("Lompat", onJump, true, Enum.KeyCode.Space)
ContextActionService:BindAction("Lari", onSprint, true, Enum.KeyCode.LeftShift)
ContextActionService:BindAction("Aksi", onAction, true, Enum.KeyCode.E)

ContextActionService:SetTitle("Lompat", "Lompat")
ContextActionService:SetTitle("Lari", "Lari")
ContextActionService:SetTitle("Aksi", "Aksi")

ContextActionService:SetPosition("Lompat", UDim2.new(1, -100, 1, -100))
ContextActionService:SetPosition("Lari", UDim2.new(1, -190, 1, -70))
ContextActionService:SetPosition("Aksi", UDim2.new(1, -100, 1, -190))
`);
    }
  }

  return (
    <ToolPage name="TC Mobile" onBack={onBack} wide desc="Isi nama game, pilih jenis kontrol (Joystick atau Tombol), lalu generate script Mobile beserta preview layar HP.">
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Pengaturan">
          <div className="space-y-4">
            <Field label="Nama Game"><TI value={name} onChange={setName} placeholder="Sky Parkour" /></Field>
            <Field label="Kontrol">
              <div className="grid grid-cols-2 gap-2">
                {(['joystick', 'tombol'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-xl border px-3 py-2.5 text-sm font-bold capitalize transition ${mode === m ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'}`}>{m}</button>
                ))}
              </div>
            </Field>
            <Btn icon={<Wand2 size={16} />} onClick={generate}>Generate</Btn>
          </div>
        </Card>
        <Card title="Preview HP">
          <div className="mx-auto aspect-[16/8] w-full max-w-md rounded-[1.8rem] border-4 border-slate-600 bg-gradient-to-br from-slate-800 to-slate-950 p-3">
            <div className="relative h-full w-full overflow-hidden rounded-2xl bg-slate-900/70">
              {!shown && <p className="absolute inset-0 flex items-center justify-center text-xs text-slate-500">Klik Generate</p>}
              {shown === 'joystick' && (
                <>
                  <div className="absolute bottom-3 left-4 flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-brand/20">
                    <div className="h-9 w-9 rounded-full bg-brand shadow-lg shadow-brand/60" />
                  </div>
                  <div className="absolute bottom-3 right-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-[9px] font-black text-white">LOMPAT</div>
                </>
              )}
              {shown === 'tombol' && (
                <>
                  <div className="absolute bottom-3 right-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand text-[9px] font-black text-white">LOMPAT</div>
                  <div className="absolute bottom-1 right-20 flex h-11 w-11 items-center justify-center rounded-full bg-brand/80 text-[9px] font-black text-white">LARI</div>
                  <div className="absolute bottom-16 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-brand/80 text-[9px] font-black text-white">AKSI</div>
                </>
              )}
            </div>
          </div>
        </Card>
      </div>
      <Output value={out} filename={`mobile-${mode}.lua`} title="Script Mobile (LocalScript)" rows={20} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* ---------- UDim2 Converter ---------- */

function Udim2Tool({ onBack }: TP) {
  const [px, setPx] = useState('');
  const [py, setPy] = useState('');
  const [sw, setSw] = useState('1920');
  const [sh, setSh] = useState('1080');
  const [out, setOut] = useState('');

  function convert() {
    const x = Number(px);
    const y = Number(py);
    const W = Number(sw) || 1;
    const H = Number(sh) || 1;
    setOut(
      `-- UDim2 Converter - LJE90S STUDIO (layar ${W}x${H}, elemen ${x}x${y}px)\n` +
        `-- Skala 100% (proporsional terhadap layar)\nUDim2.new(${(x / W).toFixed(4)}, 0, ${(y / H).toFixed(4)}, 0)\n\n` +
        `-- Skala 50%\nUDim2.new(${((x / W) * 0.5).toFixed(4)}, 0, ${((y / H) * 0.5).toFixed(4)}, 0)\n\n` +
        `-- Mode Offset (piksel tetap)\nUDim2.fromOffset(${Math.round(x)}, ${Math.round(y)})\n\n` +
        `-- Mode Scale\nUDim2.fromScale(${(x / W).toFixed(4)}, ${(y / H).toFixed(4)})\n`
    );
  }

  return (
    <ToolPage name="UDim2 Converter" onBack={onBack} desc="Konversi ukuran pixel menjadi UDim2 berbasis skala layar.">
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Ukuran Elemen (pixel) X, Y">
            <div className="flex gap-2">
              <TI type="number" min={0} value={px} onChange={setPx} placeholder="Lebar X" />
              <TI type="number" min={0} value={py} onChange={setPy} placeholder="Tinggi Y" />
            </div>
          </Field>
          <Field label="Resolusi Layar">
            <div className="flex gap-2">
              <TI type="number" min={1} value={sw} onChange={setSw} />
              <TI type="number" min={1} value={sh} onChange={setSh} />
            </div>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[1280, 1920, 720, 1080, 375, 812].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setSw(String(p));
                setSh(String(Math.round((p * 9) / 16)));
              }}
              className="rounded-full border border-white/10 px-3 py-1 text-xs font-semibold text-slate-300 transition hover:border-brand-light hover:text-brand-light"
            >
              {p}p
            </button>
          ))}
        </div>
        <div className="mt-4">
          <Btn icon={<RefreshCw size={16} />} onClick={convert} disabled={px === '' || py === ''}>
            Convert
          </Btn>
        </div>
      </Card>
      <Output value={out} filename="udim2.lua" title="Hasil UDim2" rows={14} dlLabel="Download .lua" />
    </ToolPage>
  );
}

/* =====================================================================
 *  ANIMATION ID MANAGER (VIP) - LocalStorage
 * ===================================================================== */

function claimQuota(email: string, isOwner: boolean): string | null {
  if (isOwner) return null; // OWNER: unlimited
  const key = `lje90_anim_quota_${email}`;
  const now = Date.now();
  let q = { start: now, uses: 0 };
  try {
    const raw = localStorage.getItem(key);
    if (raw) q = JSON.parse(raw) as typeof q;
  } catch {
    /* abaikan */
  }
  if (now - q.start > 12 * 3_600_000) q = { start: now, uses: 0 };
  if (q.uses >= 25) {
    const left = Math.ceil((q.start + 12 * 3_600_000 - now) / 60_000);
    return `Kuota 25 penggunaan habis. Terbuka lagi dalam ${Math.floor(left / 60)}j ${left % 60}m.`;
  }
  q.uses++;
  try {
    localStorage.setItem(key, JSON.stringify(q));
  } catch {
    /* abaikan */
  }
  return null;
}

function quotaLeft(email: string): number {
  try {
    const q = JSON.parse(localStorage.getItem(`lje90_anim_quota_${email}`) ?? 'null') as { start: number; uses: number } | null;
    if (!q || Date.now() - q.start > 12 * 3_600_000) return 25;
    return Math.max(0, 25 - q.uses);
  } catch {
    return 25;
  }
}

function AnimExportPanel({ email, isOwner }: { email: string; isOwner: boolean }) {
  const [rows] = useStored<AssetRow[]>('lje90_anim_ids', []);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [src, setSrc] = useState('');
  const [oldId, setOldId] = useState('');
  const [newId, setNewId] = useState('');
  const [out, setOut] = useState('');
  const [left, setLeft] = useState(() => quotaLeft(email));

  function exportLua() {
    if (!isOwner && rows.length < 25) return setMsg({ kind: 'err', text: 'Simpan minimal 25 ID animasi di tab Daftar ID dulu.' });
    const err = claimQuota(email, isOwner);
    setLeft(quotaLeft(email));
    if (err) return setMsg({ kind: 'err', text: err });
    const body = rows.map((r, i) => `  [${i + 1}] = "rbxassetid://${r.assetId}", -- ${r.name}`).join('\n');
    downloadText('Animation_Ids.lua', `-- LJE90S STUDIO - Animation IDs (asset milik sendiri)\nlocal AnimationIds = {\n${body}\n}\n\nreturn AnimationIds\n`);
    setMsg({ kind: 'ok', text: `${rows.length} ID diekspor ke LJE90STUDIO_Animation_Ids.lua.` });
  }

  function replaceIds() {
    if (!src || !/^\d{3,30}$/.test(oldId) || !/^\d{3,30}$/.test(newId)) return setMsg({ kind: 'err', text: 'Isi script serta ID lama & baru yang valid.' });
    const err = claimQuota(email, isOwner);
    setLeft(quotaLeft(email));
    if (err) return setMsg({ kind: 'err', text: err });
    let c = 0;
    setOut(src.replace(new RegExp(`(?<!\\d)${oldId}(?!\\d)`, 'g'), () => (c++, newId)));
    setMsg({ kind: 'ok', text: `${c} ID diganti.` });
  }

  return (
    <div className="space-y-5">
      <Notice kind="info">{isOwner ? 'OWNER: tanpa batas penggunaan (UNLIMITED).' : `Sisa kuota: ${left}/25 penggunaan (reset 12 jam).`}</Notice>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <Card title="Ekspor Daftar ke Lua">
        <p className="mb-3 text-sm text-slate-400">{rows.length} ID tersimpan. {isOwner ? '' : 'Minimal 25 ID untuk ekspor.'}</p>
        <Btn icon={<Download size={16} />} onClick={exportLua} disabled={rows.length === 0}>Ekspor .lua</Btn>
      </Card>
      <Card title="Ganti ID di Script Milikmu">
        <TA value={src} onChange={setSrc} rows={8} placeholder={'local anim = "rbxassetid://123456789"'} />
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="ID Lama"><TI value={oldId} onChange={(v) => setOldId(v.replace(/\D/g, ''))} /></Field>
          <Field label="ID Baru"><TI value={newId} onChange={(v) => setNewId(v.replace(/\D/g, ''))} /></Field>
          <Btn icon={<RefreshCw size={16} />} onClick={replaceIds}>Ganti</Btn>
        </div>
      </Card>
      <Output value={out} filename="script-animasi-baru.lua" title="Script Hasil" rows={10} dlLabel="Download .lua" />
    </div>
  );
}

function AnimIdManagerTool({ onBack, email, isOwner }: TP & { email: string; isOwner: boolean }) {
  const [tab, setTab] = useState<'list' | 'export'>('list');
  return (
    <ToolPage name="Animation ID Manager" onBack={onBack} wide desc="Tool VIP: simpan daftar ID animasi milikmu, ekspor ke Lua, dan ganti ID di script. Tersimpan di LocalStorage.">
      <div className="flex gap-2">
        {([['list', 'Daftar ID'], ['export', 'Ekspor & Ganti ID']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${tab === k ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'list' ? (
        <AssetManager storageKey="lje90_anim_ids" types={['Idle', 'Walk', 'Run', 'Jump', 'Emote', 'Lainnya']} noun="Animasi" filePrefix="animation-ids" />
      ) : (
        <AnimExportPanel email={email} isOwner={isOwner} />
      )}
    </ToolPage>
  );
}

/* =====================================================================
 *  VIP POPUP, ADMIN & OWNER PANEL
 * ===================================================================== */

function VipModal({ toolName, email, onClose, onUnlocked }: { toolName: string; email: string; onClose: () => void; onUnlocked: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');

  function activate() {
    if (code.trim() && code.trim() === Db.vipCode()) {
      Db.grantVip(email, 'vip');
      onUnlocked();
    } else {
      setErr('Kode VIP salah. Hubungi admin untuk mendapatkan kode.');
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-brand-light/40 bg-[#0b1020] p-7 text-center shadow-2xl shadow-brand/30" onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/20 text-brand-light"><Crown size={28} /></span>
        <h2 className="mt-4 text-xl font-extrabold text-white">Khusus VIP - Hubungi Admin</h2>
        <p className="mt-1 text-sm text-slate-400">
          <span className="font-semibold text-white">{toolName}</span> hanya untuk member VIP / Premium.
        </p>
        <div className="mt-5 text-left">
          <Field label="Punya kode VIP?">
            <TI value={code} onChange={(v) => { setCode(v); setErr(''); }} placeholder="Masukkan kode VIP" />
          </Field>
          {err && <p className="mt-2 text-xs text-red-300">{err}</p>}
          <div className="mt-3"><Btn onClick={activate} disabled={!code.trim()}>Aktifkan VIP</Btn></div>
        </div>
        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Hubungi Admin (Discord ID)</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="truncate font-mono text-sm text-brand-light">{ADMIN_DISCORD_ID}</span>
            <CopyBtn text={ADMIN_DISCORD_ID} small />
          </div>
        </div>
        <button onClick={onClose} className="mt-5 text-sm font-semibold text-slate-400 hover:text-white">Tutup</button>
      </div>
    </div>
  );
}

function daysLeft(e: Entitlement) {
  return Math.max(0, Math.ceil((e.expiresAt - Date.now()) / 86_400_000));
}

/** Cari user + kelola VIP + daftar VIP. Dipakai ADMIN dan OWNER PANEL. */
function VipManager({ owner }: { owner: boolean }) {
  const users = useDb<StoredUser[]>(KEYS.users, []);
  const vip = useDb<Record<string, Entitlement>>(KEYS.vip, {});
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const matches = query ? users.filter((u) => u.email.includes(query)) : [];
  const vipList = Object.entries(vip).sort((a, b) => b[1].expiresAt - a[1].expiresAt);
  const typedValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(query);
  const typedUnknown = typedValid && !users.some((u) => u.email === query) && query !== OWNER_EMAIL;

  const rowBtns = (email: string) => (
    <div className="flex flex-wrap gap-2">
      <Btn small onClick={() => Db.grantVip(email, 'vip')}>Kasih VIP ({VIP_DAYS}h)</Btn>
      <Btn small variant="ghost" onClick={() => Db.grantVip(email, 'premium')}>Premium ({PREMIUM_DAYS}h)</Btn>
      <Btn small variant="ghost" icon={<X size={13} />} onClick={() => Db.revokeVip(email)}>Cabut VIP</Btn>
    </div>
  );

  return (
    <div className="space-y-5">
      <Card title="Cari Email User">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ketik email user..." className={`${fieldCls} pl-9`} />
        </div>
        <div className="mt-4 space-y-3">
          {query && matches.length === 0 && !typedUnknown && <p className="text-sm text-slate-500">User tidak ditemukan.</p>}
          {matches.map((u) => {
            const e = activeEntitlement(vip, u.email);
            return (
              <div key={u.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">{u.email}</span>
                  {u.role === 'admin' && <span className="rounded-md bg-brand/30 px-2 py-0.5 text-[10px] font-black uppercase text-brand-light">Admin</span>}
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${e ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'}`}>
                    {e ? `${e.plan} • ${daysLeft(e)} hari` : 'Non-VIP'}
                  </span>
                </div>
                {rowBtns(u.email)}
                {owner && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-white/5 pt-3">
                    <Btn small variant="ghost" onClick={() => Db.setRole(u.email, u.role === 'admin' ? 'user' : 'admin')}>
                      {u.role === 'admin' ? 'Cabut Admin' : 'Jadikan Admin'}
                    </Btn>
                    <Btn small variant="ghost" icon={<Trash2 size={13} />} onClick={() => window.confirm(`Hapus akun ${u.email}?`) && Db.deleteUser(u.email)}>Hapus Akun</Btn>
                  </div>
                )}
              </div>
            );
          })}
          {typedUnknown && (
            <div className="rounded-xl border border-dashed border-white/15 p-4">
              <p className="mb-3 text-sm text-slate-300">{query} belum terdaftar. VIP tetap bisa diberikan dan aktif saat email itu mendaftar.</p>
              {rowBtns(query)}
            </div>
          )}
        </div>
      </Card>

      <Card title={`Daftar User VIP (${vipList.length})`}>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/[0.05] text-xs uppercase tracking-wider text-slate-400">
              <tr><th className="px-4 py-2.5">Email</th><th className="px-4 py-2.5">Paket</th><th className="px-4 py-2.5">Sisa</th><th className="px-4 py-2.5 text-right">Aksi</th></tr>
            </thead>
            <tbody>
              {vipList.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">Belum ada user VIP.</td></tr>}
              {vipList.map(([email, e]) => {
                const active = e.expiresAt > Date.now();
                return (
                  <tr key={email} className="border-t border-white/5">
                    <td className="px-4 py-2.5 font-semibold text-white">{email}</td>
                    <td className="px-4 py-2.5 uppercase text-brand-light">{e.plan}</td>
                    <td className={`px-4 py-2.5 ${active ? 'text-emerald-300' : 'text-red-300'}`}>{active ? `${daysLeft(e)} hari` : 'Kedaluwarsa'}</td>
                    <td className="px-4 py-2.5 text-right"><Btn small variant="ghost" onClick={() => Db.revokeVip(email)}>Cabut</Btn></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function AdminPanelPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-4xl px-4 py-10">
        <button onClick={onBack} className="mb-6 flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white"><ArrowLeft size={16} />Kembali</button>
        <div className="mb-6 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-light/40 bg-brand/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand-light"><Crown size={14} />ADMIN</span>
          <h1 className="mt-3 text-3xl font-extrabold text-white">Beri Akses VIP</h1>
          <p className="mt-1 text-sm text-slate-400">Cari email user lalu berikan VIP / Premium atau cabut aksesnya.</p>
        </div>
        <VipManager owner={false} />
      </div>
    </div>
  );
}

function OwnerPanelPage({ onBack }: { onBack: () => void }) {
  const code = useDb<string>(KEYS.code, DEFAULT_VIP_CODE);
  const disabled = useDb<string[]>(KEYS.disabled, []);
  const [newCode, setNewCode] = useState('');
  const [toolQ, setToolQ] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  const randomCode = () => 'LJE90-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  const q = toolQ.trim().toLowerCase();

  function toggle(name: string) {
    Db.setDisabled(disabled.includes(name) ? disabled.filter((n) => n !== name) : [...disabled, name]);
  }

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <button onClick={onBack} className="mb-6 flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white"><ArrowLeft size={16} />Kembali</button>
        <div className="mb-6 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-light/40 bg-brand/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand-light"><Crown size={14} />OWNER - LJE90</span>
          <h1 className="mt-3 text-3xl font-extrabold text-white">Owner Panel</h1>
          <p className="mt-1 text-sm text-slate-400">Kelola VIP, kode VIP, dan tool. Semua data tersimpan di LocalStorage browser ini.</p>
        </div>
        {msg && <div className="mb-5"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
        <div className="space-y-5">
          <VipManager owner />

          <Card title="Kode VIP">
            <p className="mb-3 text-sm text-slate-400">Kode aktif saat ini: <span className="rounded-md bg-black/40 px-2 py-0.5 font-mono text-brand-light">{code}</span> <CopyBtn text={code} small /></p>
            <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
              <Field label="Kode VIP baru"><TI value={newCode} onChange={setNewCode} placeholder="Ketik kode baru" /></Field>
              <Btn variant="ghost" icon={<Wand2 size={15} />} onClick={() => setNewCode(randomCode())}>Acak</Btn>
              <Btn
                disabled={newCode.trim().length < 4}
                onClick={() => {
                  Db.setVipCode(newCode);
                  setNewCode('');
                  setMsg({ kind: 'ok', text: 'Kode VIP berhasil diganti.' });
                }}
              >
                Simpan Kode
              </Btn>
            </div>
          </Card>

          <Card title="Hidupkan / Matikan Tool">
            <div className="relative mb-4 max-w-sm">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input value={toolQ} onChange={(e) => setToolQ(e.target.value)} placeholder="Cari tool..." className={`${fieldCls} pl-9`} />
            </div>
            <p className="mb-3 text-xs text-slate-500">{disabled.length} tool dimatikan. OWNER tetap bisa memakai tool yang dimatikan.</p>
            <div className="space-y-5">
              {TOOL_CATEGORIES.map((cat) => {
                const tools = cat.tools.filter((t) => !q || t.name.toLowerCase().includes(q));
                if (!tools.length) return null;
                return (
                  <div key={cat.title}>
                    <h3 className="mb-2 text-xs font-black uppercase tracking-[0.2em] text-brand-light">{cat.title}</h3>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {tools.map((t) => {
                        const off = disabled.includes(t.name);
                        return (
                          <button
                            key={t.name}
                            type="button"
                            onClick={() => toggle(t.name)}
                            className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition ${off ? 'border-red-400/30 bg-red-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'}`}
                          >
                            <span className="truncate font-semibold text-white">{t.name}</span>
                            <span className={`ml-2 shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${off ? 'bg-red-500/30 text-red-200' : 'bg-emerald-500/20 text-emerald-300'}`}>{off ? 'MATI' : 'HIDUP'}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex gap-2">
              <Btn variant="ghost" small onClick={() => Db.setDisabled([])} disabled={!disabled.length}>Hidupkan Semua</Btn>
            </div>
          </Card>

          <Card title="Keamanan & Backup">
            <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
              <Field label="Ganti password OWNER" hint="Minimal 6 karakter. Disimpan sebagai hash di browser ini.">
                <TI type="password" value={pw} onChange={setPw} placeholder="Password baru" />
              </Field>
              <Btn
                disabled={pw.length < 6}
                onClick={async () => {
                  try {
                    await Db.changeOwnerPassword(pw);
                    setPw('');
                    setMsg({ kind: 'ok', text: 'Password OWNER diganti (berlaku di browser ini).' });
                  } catch {
                    setMsg({ kind: 'err', text: 'Gagal mengganti password (browser tidak mendukung enkripsi).' });
                  }
                }}
              >
                Simpan Password
              </Btn>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Btn variant="ghost" icon={<Download size={15} />} onClick={() => downloadText(`lje90-backup-${nowStamp()}.json`, Db.exportAll(), 'application/json')}>Backup Data (.json)</Btn>
              <Btn variant="ghost" icon={<Plus size={15} />} onClick={() => backupRef.current?.click()}>Restore Backup</Btn>
              <input
                ref={backupRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    Db.importAll(await f.text());
                    setMsg({ kind: 'ok', text: 'Backup berhasil dipulihkan.' });
                  } catch {
                    setMsg({ kind: 'err', text: 'File backup tidak valid.' });
                  }
                }}
              />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Catatan: LocalStorage hanya ada di browser ini. Ganti browser/perangkat atau hapus data situs = data (user, VIP, kode) ikut hilang, jadi simpan backup berkala.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}


/* =====================================================================
 *  ANIMATION MAKER - VIDEO JADI ANIMASI ROBLOX + RIG R15 PREVIEW
 *  Pelacak pose (MediaPipe) dan rig (three.js) jalan 100% di browser.
 *  File model ada di public/mediapipe/pose (tidak ada API key / server).
 * ===================================================================== */

interface Lm {
  x: number;
  y: number;
  z: number;
  v: number;
}
interface MotionFrame {
  img: Lm[];
  world: Lm[];
  ok: boolean;
}
interface Motion {
  fps: number;
  duration: number;
  frames: MotionFrame[];
}

interface PoseResults {
  poseLandmarks?: { x: number; y: number; z: number; visibility?: number }[];
  poseWorldLandmarks?: { x: number; y: number; z: number; visibility?: number }[];
}
interface PoseInst {
  setOptions(o: Record<string, unknown>): void;
  onResults(cb: (r: PoseResults) => void): void;
  initialize(): Promise<void>;
  send(i: { image: HTMLVideoElement }): Promise<void>;
  close(): Promise<void>;
}
type PoseCtor = new (c: { locateFile: (f: string) => string }) => PoseInst;

/* MediaPipe Pose dimuat dari CDN (internet), bukan dari folder lokal. */
const MP_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/';
const mpBase = () => MP_CDN;

let poseLib: Promise<PoseCtor> | null = null;
function loadPoseLib(): Promise<PoseCtor> {
  if (!poseLib) {
    poseLib = new Promise<PoseCtor>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${MP_CDN}pose.js`;
      s.onload = () => {
        const P = (window as unknown as { Pose?: PoseCtor }).Pose;
        P ? resolve(P) : reject(new Error('Pose tidak tersedia'));
      };
      s.onerror = () => reject(new Error('Koneksi internet dibutuhkan untuk memuat pelacak tubuh'));
      document.head.appendChild(s);
    }).catch((e) => {
      poseLib = null;
      throw e;
    });
  }
  return poseLib;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

const toLm = (l: { x: number; y: number; z: number; visibility?: number }): Lm => ({ x: l.x, y: l.y, z: l.z, v: l.visibility ?? 0 });

/* ---------- gambar skeleton merah + biru ---------- */

const BONES: [number, number, 'L' | 'R' | 'C'][] = [
  [11, 12, 'C'], [23, 24, 'C'], [11, 23, 'L'], [12, 24, 'R'],
  [11, 13, 'L'], [13, 15, 'L'], [12, 14, 'R'], [14, 16, 'R'],
  [15, 19, 'L'], [15, 17, 'L'], [16, 20, 'R'], [16, 18, 'R'],
  [23, 25, 'L'], [25, 27, 'L'], [24, 26, 'R'], [26, 28, 'R'],
  [27, 29, 'L'], [27, 31, 'L'], [28, 30, 'R'], [28, 32, 'R'],
  [7, 8, 'C'], [0, 9, 'C'], [0, 10, 'C'],
];
const BONE_COLOR = { L: '#3b82f6', R: '#ef4444', C: '#93c5fd' } as const;
const DOT_GROUPS: { ids: number[]; color: string }[] = [
  { ids: [0, 2, 5, 7, 8, 9, 10], color: '#facc15' }, // kepala
  { ids: [15, 16, 17, 18, 19, 20, 21, 22], color: '#4ade80' }, // tangan
  { ids: [27, 28, 29, 30, 31, 32], color: '#fb923c' }, // kaki
  { ids: [11, 12, 13, 14, 23, 24, 25, 26], color: '#ffffff' }, // badan
];

function drawSkeleton(ctx: CanvasRenderingContext2D, lms: Lm[], W: number, H: number) {
  const lw = Math.max(2, W / 220);
  const r = Math.max(3, W / 120);
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  for (const [a, b, side] of BONES) {
    if (lms[a].v < 0.3 || lms[b].v < 0.3) continue;
    ctx.strokeStyle = BONE_COLOR[side];
    ctx.beginPath();
    ctx.moveTo(lms[a].x * W, lms[a].y * H);
    ctx.lineTo(lms[b].x * W, lms[b].y * H);
    ctx.stroke();
  }
  for (const g of DOT_GROUPS) {
    for (const i of g.ids) {
      if (lms[i].v < 0.3) continue;
      ctx.beginPath();
      ctx.arc(lms[i].x * W, lms[i].y * H, r, 0, Math.PI * 2);
      ctx.fillStyle = g.color;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.stroke();
    }
  }
}

/* ---------- membersihkan gerakan: tahan pose, haluskan, interpolasi 60 FPS ---------- */

const EXTREMITIES = [15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32]; // tangan & kaki
const OUT_FPS = 60;

function gaussSmooth(a: number[], sigma: number): number[] {
  if (sigma <= 0.05) return a.slice();
  const n = a.length;
  const R = Math.max(1, Math.ceil(sigma * 3));
  const k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma)));
  return a.map((_, i) => {
    let s = 0;
    let w = 0;
    for (let j = -R; j <= R; j++) {
      const idx = Math.min(n - 1, Math.max(0, i + j));
      s += a[idx] * k[j + R];
      w += k[j + R];
    }
    return s / w;
  });
}

function median5(a: number[]): number[] {
  return a.map((_, i) => {
    const w: number[] = [];
    for (let j = -2; j <= 2; j++) w.push(a[Math.min(a.length - 1, Math.max(0, i + j))]);
    return w.sort((x, y) => x - y)[2];
  });
}

/** Tahan nilai valid terakhir selama tracking hilang (tidak loncat). */
function holdFill(vals: number[], valid: boolean[]): number[] {
  const first = valid.indexOf(true);
  if (first < 0) return vals.slice();
  const out = vals.slice();
  let last = vals[first];
  for (let i = 0; i < out.length; i++) {
    if (valid[i]) last = vals[i];
    else out[i] = last;
  }
  return out;
}

/** Frame valid = terdeteksi, cukup terlihat, dan tidak melompat tidak wajar dari posisi valid sebelumnya. */
function validity(m: Motion, i: number): boolean[] {
  const out: boolean[] = [];
  let lastIdx = -1;
  const scale = 30 / m.fps;
  m.frames.forEach((f, t) => {
    let ok = f.ok && f.world[i].v > 0.4 && f.img[i].v > 0.4;
    if (ok && lastIdx >= 0) {
      const a = f.world[i];
      const b = m.frames[lastIdx].world[i];
      const gap = t - lastIdx;
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > (0.45 + 0.15 * gap) * scale) ok = false;
    }
    if (ok) lastIdx = t;
    out.push(ok);
  });
  return out;
}

function catmull(p0: number, p1: number, p2: number, p3: number, u: number) {
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
}

function resample(frames: MotionFrame[], srcFps: number, duration: number, outFps: number): MotionFrame[] {
  const n = frames.length;
  const total = Math.max(2, Math.floor(duration * outFps));
  const at = (i: number) => frames[Math.min(n - 1, Math.max(0, i))];
  const out: MotionFrame[] = [];
  for (let k = 0; k < total; k++) {
    const f = Math.min(n - 1, (k / outFps) * srcFps);
    const i = Math.floor(f);
    const u = f - i;
    const cr = (get: (fr: MotionFrame) => number) => catmull(get(at(i - 1)), get(at(i)), get(at(i + 1)), get(at(i + 2)), u);
    const world = Array.from({ length: 33 }, (_, j) => ({
      x: cr((fr) => fr.world[j].x),
      y: cr((fr) => fr.world[j].y),
      z: cr((fr) => fr.world[j].z),
      v: Math.min(at(i).world[j].v, at(i + 1).world[j].v),
    }));
    const img = Array.from({ length: 33 }, (_, j) => ({
      x: cr((fr) => fr.img[j].x),
      y: cr((fr) => fr.img[j].y),
      z: 0,
      v: Math.min(at(i).img[j].v, at(i + 1).img[j].v),
    }));
    out.push({ ok: true, img, world });
  }
  return out;
}

/** smoothing 0-100. fixJitter = filter ekstra khusus tangan & kaki. Hasil selalu 60 FPS. */
function buildMotion(raw: Motion, smoothing: number, fixJitter: boolean): Motion {
  const sigma = smoothing <= 0 ? 0 : 0.4 + (smoothing / 100) * 3.6; // dalam frame sumber (30 fps)
  const frames: MotionFrame[] = raw.frames.map((f) => ({ ok: f.ok, img: f.img.map((l) => ({ ...l })), world: f.world.map((l) => ({ ...l })) }));
  for (let i = 0; i < 33; i++) {
    const valid = validity(raw, i);
    const any = valid.some(Boolean);
    const ext = EXTREMITIES.includes(i);
    const proc = (get: (f: MotionFrame) => number, set: (f: MotionFrame, v: number) => void) => {
      let s = holdFill(raw.frames.map(get), valid);
      if (fixJitter && ext) s = gaussSmooth(median5(s), Math.max(sigma, 1) * 2.2);
      else s = gaussSmooth(s, sigma);
      frames.forEach((fr, t) => set(fr, s[t]));
    };
    proc((f) => f.img[i].x, (f, v) => (f.img[i].x = v));
    proc((f) => f.img[i].y, (f, v) => (f.img[i].y = v));
    proc((f) => f.world[i].x, (f, v) => (f.world[i].x = v));
    proc((f) => f.world[i].y, (f, v) => (f.world[i].y = v));
    proc((f) => f.world[i].z, (f, v) => (f.world[i].z = v));
    frames.forEach((fr) => {
      fr.img[i].v = any ? 1 : 0;
      fr.world[i].v = any ? 1 : 0;
    });
  }
  const fps = Math.max(OUT_FPS, raw.fps);
  return { fps, duration: raw.duration, frames: resample(frames, raw.fps, raw.duration, fps) };
}

/** Rata-rata getaran tangan & kaki (mm): selisih posisi terhadap rata-rata tetangganya. */
function jitterMetric(m: Motion): number {
  let s = 0;
  let c = 0;
  for (const i of EXTREMITIES) {
    for (let t = 1; t < m.frames.length - 1; t++) {
      const a = m.frames[t - 1].world[i];
      const b = m.frames[t].world[i];
      const d = m.frames[t + 1].world[i];
      s += Math.hypot(b.x - (a.x + d.x) / 2, b.y - (a.y + d.y) / 2, b.z - (a.z + d.z) / 2);
      c++;
    }
  }
  return c ? (s / c) * 1000 : 0;
}

function sampleWorld(m: Motion, t: number): Lm[] {
  const n = m.frames.length;
  const f = Math.max(0, Math.min(n - 1, t * m.fps));
  const i = Math.floor(f);
  const j = Math.min(n - 1, i + 1);
  const a = f - i;
  return m.frames[i].world.map((p, k) => {
    const q = m.frames[j].world[k];
    return { x: p.x + (q.x - p.x) * a, y: p.y + (q.y - p.y) * a, z: p.z + (q.z - p.z) * a, v: Math.min(p.v, q.v) };
  });
}

/* ---------- gerakan contoh (tanpa video) ---------- */

function demoMotion(): Motion {
  const fps = 30;
  const dur = 6;
  const w = 2 * Math.PI / 1.2;
  const frames: MotionFrame[] = [];
  for (let n = 0; n < fps * dur; n++) {
    const t = n / fps;
    const L: Lm[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 1 }));
    const set = (i: number, x: number, y: number, z: number) => { L[i] = { x, y, z, v: 1 }; };
    const sway = Math.sin(w * t) * 0.05;
    const tw = Math.sin(w * t * 0.5) * 0.5;
    const c = Math.cos(tw);
    const s = Math.sin(tw);
    set(23, 0.1 + sway, 0, 0);
    set(24, -0.1 + sway, 0, 0);
    const cx = sway * 1.8;
    set(11, cx + 0.2 * c, -0.5, -0.2 * s);
    set(12, cx - 0.2 * c, -0.5, 0.2 * s);
    set(0, cx, -0.78, -0.1);
    set(2, cx + 0.03, -0.8, -0.09);
    set(5, cx - 0.03, -0.8, -0.09);
    set(7, cx + 0.08, -0.77, 0);
    set(8, cx - 0.08, -0.77, 0);
    set(9, cx + 0.02, -0.72, -0.09);
    set(10, cx - 0.02, -0.72, -0.09);
    const arm = (sh: number, el: number, wr: number, ids: number[], side: number, ph: number) => {
      const th = 1.5 + 0.9 * Math.sin(w * t + ph);
      const fi = 0.5 + 0.5 * Math.sin(w * t + ph + 1.2);
      const dz = -0.15 * (1 + Math.sin(w * t + ph));
      const S = L[sh];
      const du = { x: side * Math.sin(th), y: Math.cos(th), z: dz };
      const e = { x: S.x + 0.3 * du.x, y: S.y + 0.3 * du.y, z: S.z + 0.3 * du.z };
      const dl = { x: side * Math.sin(th + fi), y: Math.cos(th + fi), z: -0.1 };
      const wr3 = { x: e.x + 0.27 * dl.x, y: e.y + 0.27 * dl.y, z: e.z + 0.27 * dl.z };
      set(el, e.x, e.y, e.z);
      set(wr, wr3.x, wr3.y, wr3.z);
      ids.forEach((id) => set(id, wr3.x + 0.08 * dl.x, wr3.y + 0.08 * dl.y, wr3.z + 0.08 * dl.z));
    };
    arm(11, 13, 15, [17, 19, 21], 1, 0);
    arm(12, 14, 16, [18, 20, 22], -1, Math.PI);
    const leg = (h: number, k: number, a: number, heel: number, toe: number, side: number, ph: number) => {
      const lift = Math.max(0, Math.sin(w * t + ph)) * 0.12;
      const H = L[h];
      set(k, H.x + side * 0.03, 0.42 - lift * 0.5, -0.05 - lift * 0.5);
      set(a, H.x + side * 0.03, 0.85 - lift, -lift * 0.8);
      const A = L[a];
      set(heel, A.x, A.y + 0.03, A.z + 0.04);
      set(toe, A.x, A.y + 0.05, A.z - 0.14);
    };
    leg(23, 25, 27, 29, 31, 1, 0);
    leg(24, 26, 28, 30, 32, -1, Math.PI);
    // koordinat gambar kasar dari koordinat dunia (hanya untuk overlay)
    const img = L.map((p) => ({ x: 0.5 + p.x * 0.8, y: 0.45 + p.y * 0.55, z: p.z, v: 1 }));
    frames.push({ ok: true, img, world: L });
  }
  return { fps, duration: dur, frames };
}

/* ---------- Rig Roblox R15 (three.js) ---------- */

const REST_DOWN = new THREE.Vector3(0, -1, 0);
const REST_FWD = new THREE.Vector3(0, 0, 1);
const UA = 1.1, LA = 1.0, HAND = 0.3, UL = 1.1, LL = 1.1, FOOT = 0.3, UT = 1.6;

function basisQ(x: THREE.Vector3, y: THREE.Vector3): THREE.Quaternion | null {
  if (x.lengthSq() < 1e-8 || y.lengthSq() < 1e-8) return null;
  const X = x.clone().normalize();
  const Y = y.clone().normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  if (Z.lengthSq() < 1e-8) return null;
  Z.normalize();
  X.crossVectors(Y, Z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

type RigType = 'R6' | 'R15';

class RobloxRig {
  root = new THREE.Group();
  private b: Record<string, THREE.Group> = {};
  private mat: THREE.MeshStandardMaterial;
  private faceMat: THREE.MeshStandardMaterial;

  constructor(private type: RigType) {
    this.mat = new THREE.MeshStandardMaterial({ color: 0xa3a2a5, roughness: 0.72, metalness: 0 });
    this.faceMat = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.55, metalness: 0 });
    if (type === 'R6') this.buildR6();
    else this.buildR15();
  }

  private group(name: string, parent: THREE.Object3D, x: number, y: number, z: number) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    this.b[name] = g;
    return g;
  }

  private box(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material = this.mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private face(head: THREE.Object3D) {
    for (const x of [-0.22, 0.22]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), this.faceMat);
      eye.position.set(x, 0.7, 0.61);
      eye.scale.set(1, 1.45, 0.45);
      head.add(eye);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.045, 8, 24, Math.PI), this.faceMat);
    smile.position.set(0, 0.47, 0.61);
    smile.rotation.set(-0.12, 0, Math.PI);
    head.add(smile);
  }

  private buildR6() {
    const torso = this.group('Torso', this.root, 0, 4, 0);
    this.box(torso, 2, 2, 1, 0, 1, 0);
    const head = this.group('Head', torso, 0, 2, 0);
    this.box(head, 1.2, 1.2, 1.2, 0, 0.6, 0);
    this.face(head);
    for (const [side, x] of [['Left', -1.5], ['Right', 1.5]] as const) {
      const arm = this.group(`${side} Arm`, torso, x, 2, 0);
      this.box(arm, 1, 2, 1, 0, -1, 0);
      const leg = this.group(`${side} Leg`, this.root, x / 3, 2, 0);
      this.box(leg, 1, 2, 1, 0, -1, 0);
    }
  }

  private buildR15() {
    const lower = this.group('LowerTorso', this.root, 0, 2.7, 0);
    this.box(lower, 1.7, 0.8, 1, 0, 0.4, 0);
    const upper = this.group('UpperTorso', lower, 0, 0.8, 0);
    this.box(upper, 2, 1.4, 1, 0, 0.7, 0);
    const head = this.group('Head', upper, 0, 1.4, 0);
    this.box(head, 1.2, 1.2, 1.2, 0, 0.6, 0);
    this.face(head);
    for (const [side, x] of [['L', -1], ['R', 1]] as const) {
      const ua = this.group(`${side}UpperArm`, upper, x * 1.45, 1.2, 0);
      this.box(ua, 0.8, 1.1, 0.8, 0, -0.55, 0);
      const la = this.group(`${side}LowerArm`, ua, 0, -1.1, 0);
      this.box(la, 0.72, 1, 0.72, 0, -0.5, 0);
      const hand = this.group(`${side}Hand`, la, 0, -1, 0);
      this.box(hand, 0.75, 0.4, 0.75, 0, -0.2, 0);
      const ul = this.group(`${side}UpperLeg`, lower, x * 0.48, 0, 0);
      this.box(ul, 0.9, 1.3, 0.9, 0, -0.65, 0);
      const ll = this.group(`${side}LowerLeg`, ul, 0, -1.3, 0);
      this.box(ll, 0.82, 1.3, 0.82, 0, -0.65, 0);
      const foot = this.group(`${side}Foot`, ll, 0, -1.3, 0);
      this.box(foot, 0.86, 0.4, 1.2, 0, -0.2, 0.12);
    }
  }

  dispose() {
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.mat.dispose();
    this.faceMat.dispose();
  }

  pose(w: Lm[]) {
    const P = (i: number) => new THREE.Vector3(w[i].x, -w[i].y, -w[i].z);
    const ok = (...ids: number[]) => ids.every((i) => w[i].v > 0.35);
    const I = new THREE.Quaternion();
    const inv = (q: THREE.Quaternion) => q.clone().invert();
    const pt = (i: number) => (ok(i) ? P(i) : null);
    const mid = (i: number, j: number) => (ok(i, j) ? P(i).add(P(j)).multiplyScalar(0.5) : null);

    let bodyQ = I;
    let lowerQ = I;
    let upperQ = I;
    let headQ = I;
    if (ok(11, 12, 23, 24)) {
      const up = P(11).add(P(12)).multiplyScalar(0.5).sub(P(23).add(P(24)).multiplyScalar(0.5));
      bodyQ = basisQ(P(11).sub(P(12)), up) ?? I;
      lowerQ = basisQ(P(23).sub(P(24)), up) ?? bodyQ;
      upperQ = bodyQ;
      if (ok(7, 8)) {
        const neck = P(7).add(P(8)).multiplyScalar(0.5).sub(P(11).add(P(12)).multiplyScalar(0.5));
        headQ = basisQ(P(7).sub(P(8)), neck) ?? bodyQ;
      } else headQ = bodyQ;
    }

    const seg = (name: string, a: THREE.Vector3 | null, end: THREE.Vector3 | null, rest: THREE.Vector3, parentQ: THREE.Quaternion) => {
      let q = I;
      if (a && end) {
        const d = end.clone().sub(a);
        if (d.lengthSq() > 1e-8) q = new THREE.Quaternion().setFromUnitVectors(rest, d.normalize());
      }
      this.b[name].quaternion.copy(inv(parentQ).multiply(q));
      return q;
    };

    if (this.type === 'R6') {
      this.b.Torso.quaternion.copy(bodyQ);
      this.b.Head.quaternion.copy(inv(bodyQ).multiply(headQ));
      for (const [S, o] of [['Left', 0], ['Right', 1]] as const) {
        const sh = 11 + o;
        const wr = 15 + o;
        const hp = 23 + o;
        const an = 27 + o;
        const hand = mid(17 + o, 19 + o) ?? pt(wr);
        seg(`${S} Arm`, pt(sh), hand, REST_DOWN, bodyQ);
        seg(`${S} Leg`, pt(hp), pt(an), REST_DOWN, I);
      }
      return;
    }

    this.b.LowerTorso.quaternion.copy(lowerQ);
    this.b.UpperTorso.quaternion.copy(inv(lowerQ).multiply(upperQ));
    this.b.Head.quaternion.copy(inv(upperQ).multiply(headQ));
    for (const [S, o] of [['L', 0], ['R', 1]] as const) {
      const sh = 11 + o, el = 13 + o, wr = 15 + o;
      const pk = 17 + o, ix = 19 + o;
      const hp = 23 + o, kn = 25 + o, an = 27 + o, hl = 29 + o, to = 31 + o;
      const qUA = seg(`${S}UpperArm`, pt(sh), pt(el), REST_DOWN, upperQ);
      const qLA = seg(`${S}LowerArm`, pt(el), pt(wr), REST_DOWN, qUA);
      seg(`${S}Hand`, pt(wr), mid(pk, ix), REST_DOWN, qLA);
      const qUL = seg(`${S}UpperLeg`, pt(hp), pt(kn), REST_DOWN, lowerQ);
      const qLL = seg(`${S}LowerLeg`, pt(kn), pt(an), REST_DOWN, qUL);
      seg(`${S}Foot`, pt(hl), pt(to), REST_FWD, qLL);
    }
  }
}

function RigViewport({ motion, getTime, rigType }: { motion: Motion; getTime: () => number; rigType: RigType }) {
  const host = useRef<HTMLDivElement>(null);
  const timeRef = useRef(getTime);
  timeRef.current = getTime;
  const motionRef = useRef(motion);
  motionRef.current = motion;
  const [err, setErr] = useState('');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setErr('Browser ini tidak mendukung WebGL, rig tidak bisa ditampilkan.');
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b18);
    scene.fog = new THREE.Fog(0x070b18, 22, 48);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 4.2, 15);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 3.4, 0);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 6;
    controls.maxDistance = 30;

    scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x1b2540, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(6, 12, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 10, bottom: -4, near: 1, far: 40 });
    scene.add(sun);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x0b1226, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const grid = new THREE.GridHelper(40, 40, 0x2563eb, 0x1e3a5f);
    grid.position.y = 0.01;
    scene.add(grid);

    const rig = new RobloxRig(rigType);
    scene.add(rig.root);
    const resize = () => {
      const w = el.clientWidth || 600;
      const h = el.clientHeight || 420;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      rig.pose(sampleWorld(motionRef.current, timeRef.current()));
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      rig.dispose();
      grid.geometry.dispose();
      (floor.material as THREE.Material).dispose();
      floor.geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [rigType]);

  return (
    <div className="relative h-[26rem] w-full overflow-hidden rounded-xl border border-white/10 md:h-[32rem]">
      <div ref={host} className="absolute inset-0" />
      {err && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-red-300">{err}</p>}
    </div>
  );
}

/* ---------- halaman Animation Maker ---------- */

type Phase = 'idle' | 'reading' | 'tracking' | 'cleaning' | 'ready' | 'error';
const STEPS = ['READING VIDEO', 'TRACKING BODY', 'CLEANING MOTION', 'READY'];
const stepIndex = (p: Phase) => ({ idle: -1, reading: 0, tracking: 1, cleaning: 2, ready: 3, error: -1 }[p]);

const LM_NAMES = ['nose','eyeInnerL','eyeL','eyeOuterL','eyeInnerR','eyeR','eyeOuterR','earL','earR','mouthL','mouthR','shoulderL','shoulderR','elbowL','elbowR','wristL','wristR','pinkyL','pinkyR','indexL','indexR','thumbL','thumbR','hipL','hipR','kneeL','kneeR','ankleL','ankleR','heelL','heelR','footIndexL','footIndexR'];

function motionJson(m: Motion, source: string) {
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return JSON.stringify({
    format: 'lje90-motion-v1',
    source,
    fps: m.fps,
    duration: m.duration,
    note: 'Koordinat dunia MediaPipe (meter, pusat pinggul; x kanan, y bawah, z menjauhi kamera). Urutan joint mengikuti "joints".',
    joints: LM_NAMES,
    frames: m.frames.map((f, i) => ({ t: r(i / m.fps), p: f.world.map((l) => [r(l.x), r(l.y), r(l.z)]) })),
  });
}

/** Script animasi Roblox (Lua) dari gerakan video: menggerakkan Motor6D rig R15. */
function motionLua(m: Motion, name: string): string {
  const step = Math.max(1, Math.round(m.fps / 15));
  const joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 0, 7, 8, 17, 19, 18, 20, 29, 31, 30, 32];
  const rows: string[] = [];
  for (let i = 0; i < m.frames.length; i += step) {
    const f = m.frames[i];
    const hx = (f.world[23].x + f.world[24].x) / 2;
    const hy = (f.world[23].y + f.world[24].y) / 2;
    const hz = (f.world[23].z + f.world[24].z) / 2;
    const values = joints.map((j) => `{${(f.world[j].x - hx).toFixed(3)},${(-(f.world[j].y - hy)).toFixed(3)},${(-(f.world[j].z - hz)).toFixed(3)}}`);
    rows.push(`{t=${(i / m.fps).toFixed(3)},j={${values.join(',')}}}`);
  }
  const dur = m.duration.toFixed(2);
  return `--[[
  Animasi universal R6/R15 - LJE90S STUDIO
  Nama: ${name}
  Durasi: ${dur} detik

  Bisa dipakai di semua avatar / semua bundle.
  CARA PAKAI: taruh Script ini di dalam model karakter R6 atau R15 di Workspace,
  lalu tekan Play. Script otomatis mencari Motor6D standar Roblox.
]]

local RunService = game:GetService("RunService")
local DUR = ${dur}
local MIRROR = false

local FRAMES = {
  ${rows.join(',\n  ')}
}

local function find(names)
  for _, d in ipairs(script.Parent:GetDescendants()) do
    if d:IsA("Motor6D") then
      for _, name in ipairs(names) do
        if d.Name == name then return d end
      end
    end
  end
  return nil
end

local function sub(a, b)
  return {a[1] - b[1], a[2] - b[2], a[3] - b[3]}
end

local function mid(a, b)
  return {(a[1] + b[1]) / 2, (a[2] + b[2]) / 2, (a[3] + b[3]) / 2}
end

local function length(a)
  return math.sqrt(a[1] * a[1] + a[2] * a[2] + a[3] * a[3])
end

local function normalize(a)
  local l = length(a)
  if l < 1e-6 then return {0, -1, 0} end
  return {a[1] / l, a[2] / l, a[3] / l}
end

local function lerp(a, b, t)
  return {a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t}
end

local function mirrored(v)
  if MIRROR then return {-v[1], v[2], v[3]} end
  return v
end

local function rotation(from, to)
  local d = math.clamp(from[1] * to[1] + from[2] * to[2] + from[3] * to[3], -1, 1)
  local axis = {from[2] * to[3] - from[3] * to[2], from[3] * to[1] - from[1] * to[3], from[1] * to[2] - from[2] * to[1]}
  local l = length(axis)
  if l < 1e-5 then return CFrame.new() end
  return CFrame.fromAxisAngle(Vector3.new(axis[1] / l, axis[2] / l, axis[3] / l), math.acos(d))
end

local function apply(motor, a, b, rest)
  if motor then motor.Transform = rotation(rest, mirrored(normalize(sub(b, a)))) end
end

local j = {
  leftShoulder = find({"LeftShoulder", "Left Shoulder"}), rightShoulder = find({"RightShoulder", "Right Shoulder"}),
  leftElbow = find({"LeftElbow"}), rightElbow = find({"RightElbow"}),
  leftWrist = find({"LeftWrist", "Left Wrist"}), rightWrist = find({"RightWrist", "Right Wrist"}),
  leftHip = find({"LeftHip", "Left Hip"}), rightHip = find({"RightHip", "Right Hip"}),
  leftKnee = find({"LeftKnee"}), rightKnee = find({"RightKnee"}),
  leftAnkle = find({"LeftAnkle", "Left Ankle"}), rightAnkle = find({"RightAnkle", "Right Ankle"}),
  neck = find({"Neck"}),
}
local isR15 = j.leftElbow ~= nil or j.leftWrist ~= nil

local function applyPose(a, b, u)
  local x = {}
  for i = 1, #a do x[i] = lerp(a[i], b[i], u) end
  if isR15 then
    apply(j.leftShoulder, x[1], x[3], {0, -1, 0})
    apply(j.rightShoulder, x[2], x[4], {0, -1, 0})
    apply(j.leftElbow, x[3], x[5], {0, -1, 0})
    apply(j.rightElbow, x[4], x[6], {0, -1, 0})
    apply(j.leftWrist, x[5], mid(x[16], x[17]), {0, -1, 0})
    apply(j.rightWrist, x[6], mid(x[18], x[19]), {0, -1, 0})
    apply(j.leftHip, x[7], x[9], {0, -1, 0})
    apply(j.rightHip, x[8], x[10], {0, -1, 0})
    apply(j.leftKnee, x[9], x[11], {0, -1, 0})
    apply(j.rightKnee, x[10], x[12], {0, -1, 0})
    apply(j.leftAnkle, x[11], x[21], {0, 0, 1})
    apply(j.rightAnkle, x[12], x[23], {0, 0, 1})
  else
    apply(j.leftShoulder, x[1], x[5], {0, -1, 0})
    apply(j.rightShoulder, x[2], x[6], {0, -1, 0})
    apply(j.leftHip, x[7], x[11], {0, -1, 0})
    apply(j.rightHip, x[8], x[12], {0, -1, 0})
  end
  if j.neck then apply(j.neck, mid(x[1], x[2]), x[13], {0, 1, 0}) end
end

local started = os.clock()
RunService.Heartbeat:Connect(function()
  local t = (os.clock() - started) % DUR
  local a, b = FRAMES[#FRAMES], FRAMES[1]
  local u = 0
  for i = 1, #FRAMES do
    local f1 = FRAMES[i]
    local f2 = FRAMES[i % #FRAMES + 1]
    if t >= f1.t and t < f2.t then
      a, b = f1.j, f2.j
      u = (t - f1.t) / math.max(0.0001, f2.t - f1.t)
      break
    end
  end
  applyPose(a, b, u)
end)
`;
}

function VideoToRig() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');
  const [url, setUrl] = useState('');
  const [fname, setFname] = useState('');
  const [animName, setAnimName] = useState('');
  const [raw, setRaw] = useState<Motion | null>(null);
  const [smoothing, setSmoothing] = useState(70);
  const [jitter, setJitter] = useState(false);
  const [demo, setDemo] = useState(false);
  const [drag, setDrag] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rigType, setRigType] = useState<RigType>('R15');
  const run = useRef(0);
  const procVideo = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const cleanCv = useRef<HTMLCanvasElement>(null);
  const readyVideo = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const demoStart = useRef(0);
  const dims = useRef({ w: 640, h: 360 });

  useEffect(() => () => { run.current++; }, []);

  const smoothingD = useDeferredValue(smoothing);
  const motion = useMemo(() => (raw ? buildMotion(raw, smoothingD, jitter) : null), [raw, smoothingD, jitter]);
  const baseJitter = useMemo(() => (raw ? jitterMetric(buildMotion(raw, 0, false)) : 0), [raw]);
  const curJitter = useMemo(() => (motion ? jitterMetric(motion) : 0), [motion]);

  const fail = (msg: string) => {
    setErr(msg);
    setPhase('error');
  };

  function reset() {
    run.current++;
    if (url) URL.revokeObjectURL(url);
    setUrl('');
    setRaw(null);
    setDemo(false);
    setJitter(false);
    setPhase('idle');
    setPct(0);
    setErr('');
  }

  function startDemo() {
    run.current++;
    if (url) URL.revokeObjectURL(url);
    setUrl('');
    setFname('Gerakan contoh');
    setDemo(true);
    setJitter(false);
    setRaw(demoMotion());
    demoStart.current = performance.now();
    setPhase('ready');
  }

  async function start(file: File) {
    const id = ++run.current;
    const alive = () => run.current === id;
    const okType = /^video\/(mp4|quicktime|webm)/.test(file.type) || /\.(mp4|mov|webm)$/i.test(file.name);
    if (!okType) return fail('Format tidak didukung. Gunakan MP4, MOV, atau WEBM.');
    if (url) URL.revokeObjectURL(url);
    const u = URL.createObjectURL(file);
    setUrl(u);
    setFname(file.name);
    setDemo(false);
    setJitter(false);
    setRaw(null);
    setErr('');
    setPct(0);
    setPhase('reading');
    await nextFrame();
    const v = procVideo.current;
    if (!v) return;

    /* TAHAP 1 - READING VIDEO */
    v.muted = true;
    v.playsInline = true;
    v.src = u;
    const tick = setInterval(() => setPct((p) => Math.min(90, p + 3)), 40);
    try {
      await new Promise<void>((res, rej) => {
        const to = setTimeout(() => rej(new Error('timeout')), 20000);
        v.onloadeddata = () => { clearTimeout(to); res(); };
        v.onerror = () => { clearTimeout(to); rej(new Error('decode')); };
      });
    } catch {
      clearInterval(tick);
      return alive() ? fail('Video tidak bisa dibaca browser. Coba ekspor ulang sebagai MP4 (H.264) atau WEBM.') : undefined;
    }
    clearInterval(tick);
    if (!alive()) return;
    if (!isFinite(v.duration) || v.duration <= 0) return fail('Durasi video tidak terbaca.');
    if (v.duration > 30.5) return fail(`Video ${v.duration.toFixed(1)} detik. Maksimal 30 detik, potong dulu videonya.`);
    dims.current = { w: v.videoWidth || 640, h: v.videoHeight || 360 };
    setPct(100);
    v.play().catch(() => undefined);
    await sleep(900);
    if (!alive()) return;

    /* TAHAP 2 - TRACKING BODY (30 frame/detik) */
    setPct(0);
    setPhase('tracking');
    v.pause();
    await nextFrame();
    try {
      const Pose = await loadPoseLib();
      const pose = new Pose({ locateFile: (f) => mpBase() + f });
      pose.setOptions({ modelComplexity: 1, smoothLandmarks: false, enableSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      let last: PoseResults = {};
      pose.onResults((r) => { last = r; });
      await pose.initialize();
      const fps = 30;
      const dur = v.duration;
      const n = Math.max(2, Math.floor(dur * fps));
      const frames: MotionFrame[] = [];
      let found = 0;
      const empty = () => Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 0 }));
      for (let i = 0; i < n; i++) {
        if (!alive()) { void pose.close(); return; }
        await new Promise<void>((res) => {
          const to = setTimeout(res, 4000);
          v.onseeked = () => { clearTimeout(to); res(); };
          v.currentTime = Math.min(dur - 0.001, i / fps);
        });
        last = {};
        await pose.send({ image: v });
        const ok = !!(last.poseLandmarks && last.poseWorldLandmarks);
        if (ok) found++;
        frames.push({ ok, img: ok ? last.poseLandmarks!.map(toLm) : empty(), world: ok ? last.poseWorldLandmarks!.map(toLm) : empty() });
        const cv = overlay.current;
        if (cv) {
          cv.width = dims.current.w;
          cv.height = dims.current.h;
          const ctx = cv.getContext('2d')!;
          ctx.clearRect(0, 0, cv.width, cv.height);
          // kalau tracking hilang, tampilkan pose terakhir yang valid (sama seperti yang dipakai rig)
          let shown = ok ? frames[i].img : null;
          for (let k = i - 1; !shown && k >= 0; k--) if (frames[k].ok) shown = frames[k].img;
          if (shown) drawSkeleton(ctx, shown, cv.width, cv.height);
        }
        setPct(Math.round(((i + 1) / n) * 100));
      }
      void pose.close();
      if (!alive()) return;
      if (found < Math.max(3, n * 0.2)) return fail('Orang tidak terdeteksi, coba video yang lebih terang dan full badan');

      /* TAHAP 3 - CLEANING MOTION */
      const rawMotion: Motion = { fps, duration: dur, frames };
      const before = buildMotion(rawMotion, 0, false); // hanya tahan pose + 60 FPS
      const after = buildMotion(rawMotion, 70, false); // gerakan sudah dihaluskan
      const total = 2600;
      setPct(0);
      setPhase('cleaning');
      await nextFrame();
      const t0 = performance.now();
      await new Promise<void>((res) => {
        const step = () => {
          if (!alive()) return res();
          const el = performance.now() - t0;
          const p = Math.min(1, el / total);
          setPct(Math.round(p * 100));
          const cv = cleanCv.current;
          if (cv) {
            cv.width = dims.current.w;
            cv.height = dims.current.h;
            const ctx = cv.getContext('2d')!;
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, cv.width, cv.height);
            const fi = Math.floor((el / 1000) * after.fps) % after.frames.length;
            const blend = before.frames[fi].img.map((l, k) => {
              const c = after.frames[fi].img[k];
              return { x: l.x + (c.x - l.x) * p, y: l.y + (c.y - l.y) * p, z: 0, v: Math.max(l.v, c.v) };
            });
            drawSkeleton(ctx, blend, cv.width, cv.height);
          }
          p < 1 ? requestAnimationFrame(step) : res();
        };
        step();
      });
      if (!alive()) return;

      /* TAHAP 4 - READY (rig langsung tampil) */
      setRaw(rawMotion);
      setPhase('ready');
    } catch (e) {
      if (alive()) fail(e instanceof Error && /internet|Pose/.test(e.message) ? 'Koneksi internet dibutuhkan untuk memuat pelacak tubuh. Periksa jaringan lalu coba lagi.' : 'Pelacakan gagal. Coba video lain atau muat ulang halaman.');
    }
  }

  const si = stepIndex(phase);
  const label = phase === 'tracking' ? `TRACKING BODY ${pct}%` : phase === 'cleaning' ? `CLEANING MOTION ${pct}%` : phase === 'reading' ? `READING VIDEO ${pct}%` : '';
  const processing = phase === 'reading' || phase === 'tracking' || phase === 'cleaning';
  const jitterDrop = baseJitter > 0 ? Math.max(0, Math.round((1 - curJitter / baseJitter) * 100)) : 0;
  const outName = fileSlug(animName) || DEFAULT_FILE_NAME;
  const outFile = `${FILE_PREFIX}_${outName}.json`;
  const luaScript = useMemo(() => (motion ? motionLua(motion, outName) : ''), [motion, outName]);

  return (
    <div className="space-y-5">
      <input ref={picker} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void start(f); }} />

      {phase !== 'idle' && phase !== 'error' && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s} className={`rounded-xl border px-3 py-2.5 text-center text-xs font-black tracking-wider ${i < si || (i === si && phase === 'ready') ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300' : i === si ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-500'}`}>
              <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px]">{i < si || (i === si && phase === 'ready') ? '✓' : i + 1}</span>
              {s}
            </div>
          ))}
        </div>
      )}

      {phase === 'idle' && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) void start(f); }}
          className={`flex min-h-[22rem] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${drag ? 'border-brand-light bg-brand/15' : 'border-white/20 bg-white/[0.03]'}`}
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand/20 text-brand-light"><Play size={30} /></span>
          <p className="text-2xl font-extrabold text-white">Drag &amp; drop video di sini</p>
          <p className="text-sm text-slate-400">MP4 - MOV - WEBM, max 30 detik</p>
          <div className="mt-2"><Btn onClick={() => picker.current?.click()}>PILIH VIDEO</Btn></div>
          <button type="button" onClick={startDemo} className="mt-2 text-sm font-semibold text-brand-light hover:underline">Lihat rig dengan gerakan contoh (tanpa video)</button>
        </div>
      )}

      {phase === 'error' && (
        <Card>
          <Notice kind="warn">{err}</Notice>
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn onClick={reset}>Coba Lagi</Btn>
            <Btn variant="ghost" onClick={startDemo}>Lihat gerakan contoh</Btn>
          </div>
        </Card>
      )}

      {processing && (
        <Card>
          <div className="mx-auto max-w-2xl">
            <div className={phase === 'cleaning' ? 'pointer-events-none fixed left-0 top-0 h-px w-px opacity-0' : 'relative'}>
              <div className={`relative mx-auto overflow-hidden rounded-xl border border-white/10 bg-black ${phase === 'reading' ? 'w-56' : 'w-full'}`} style={{ aspectRatio: `${dims.current.w} / ${dims.current.h}`, maxHeight: phase === 'tracking' ? '28rem' : undefined }}>
                <video ref={procVideo} muted playsInline className="absolute inset-0 h-full w-full object-contain" />
                {phase === 'tracking' && <canvas ref={overlay} className="absolute inset-0 h-full w-full object-contain" />}
                {phase === 'tracking' && <span className="absolute left-3 top-3 rounded-lg bg-black/75 px-3 py-1 text-sm font-black tracking-wider text-white">{label}</span>}
              </div>
            </div>
            {phase === 'cleaning' && (
              <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
                <canvas ref={cleanCv} className="block w-full" style={{ aspectRatio: `${dims.current.w} / ${dims.current.h}`, maxHeight: '28rem' }} />
                <span className="absolute left-3 top-3 rounded-lg bg-black/75 px-3 py-1 text-sm font-black tracking-wider text-white">{label}</span>
              </div>
            )}
            <p className="mt-4 text-center text-sm font-semibold text-slate-300">
              {phase === 'reading' && 'Lagi baca video...'}
              {phase === 'tracking' && 'Melacak titik kepala, tangan, kaki, dan badan (30 frame per detik)...'}
              {phase === 'cleaning' && 'Lagi ngalusin gerakan biar gak patah-patah (hasil 60 FPS)...'}
            </p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-light transition-[width] duration-150" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-4 flex justify-center"><Btn variant="ghost" small onClick={reset}>Batal</Btn></div>
          </div>
        </Card>
      )}

      {phase === 'ready' && motion && raw && (
        <>
          <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
            <div className="space-y-5">
              <Card title="Video Asli">
                {url ? (
                  <video ref={readyVideo} src={url} muted loop autoPlay playsInline controls className="w-full rounded-xl bg-black" />
                ) : (
                  <p className="rounded-xl border border-white/10 bg-black/30 p-4 text-sm text-slate-400">Gerakan contoh (tanpa video). Upload videomu untuk rig yang mengikuti gerakanmu.</p>
                )}
                <p className="mt-3 truncate text-xs text-slate-500">{fname}</p>
              </Card>
              <Card title="Kehalusan Gerakan">
                <Field label={`Smoothing: ${smoothing}`}>
                  <input id="smoothing" type="range" min={0} max={100} step={1} value={smoothing} onChange={(e) => setSmoothing(parseInt(e.target.value))} />
                </Field>
                <p className="mt-1 text-xs text-slate-500">0 = apa adanya, 100 = sangat halus. Default 70.</p>
                <div className="mt-4">
                  <Btn variant={jitter ? 'primary' : 'ghost'} icon={jitter ? <Check size={15} /> : <Wand2 size={15} />} onClick={() => setJitter((j) => !j)}>
                    {jitter ? 'Fix Jitter: AKTIF' : 'Fix Jitter'}
                  </Btn>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Hilangkan getaran kecil di tangan &amp; kaki.
                  {jitter && ` Getaran ${baseJitter.toFixed(1)} mm → ${curJitter.toFixed(1)} mm (turun ${jitterDrop}%).`}
                </p>
                <p className="mt-3 text-xs text-slate-400">Output: {motion.fps} FPS • interpolasi Catmull-Rom • tracking hilang = pose terakhir ditahan.</p>
              </Card>
            </div>
            <Card title={`Rig Roblox ${rigType} - READY`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-black text-slate-900">Pilih Rig Preview</span>
                <div className="flex overflow-hidden rounded-xl border border-white/40 bg-white/60 p-1">
                  {(['R6', 'R15'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setRigType(kind)}
                      className={`rounded-lg px-4 py-1.5 text-sm font-black transition ${rigType === kind ? 'bg-brand text-white' : 'text-slate-900 hover:bg-white'}`}
                    >
                      {kind}
                    </button>
                  ))}
                </div>
              </div>
              <RigViewport
                motion={motion}
                rigType={rigType}
                getTime={() => (demo ? ((performance.now() - demoStart.current) / 1000) % motion.duration : readyVideo.current?.currentTime ?? 0)}
              />
              <p className="mt-2 text-xs text-slate-500">Rig {rigType} mengikuti gerakan video. Geser untuk memutar kamera, scroll untuk zoom.</p>
            </Card>
          </div>
          <Card title="Hasil">
            <div className="mb-4 max-w-md">
              <Field label="Nama Animasi" hint={`File: ${outFile}`}>
                <TI value={animName} onChange={setAnimName} placeholder="Animation" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn
                variant="ghost"
                icon={copied ? <Check size={15} /> : <Copy size={15} />}
                onClick={async () => {
                  if (await copyText(motionJson(motion, fname))) {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }
                }}
              >
                {copied ? 'Tersalin!' : 'Copy Data Gerakan'}
              </Btn>
              <Btn variant="ghost" icon={<Download size={15} />} onClick={() => downloadText(outFile, motionJson(motion, fname), 'application/json')}>
                Download Data Gerakan (.json)
              </Btn>
              <Btn variant="ghost" icon={<RefreshCw size={15} />} onClick={reset}>Video Baru</Btn>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyBtn text={luaScript} label="Copy Script Universal R6/R15 (.lua)" small />
              <DlBtn filename={`${outName}_R6_R15_universal.lua`} content={luaScript} label="Download Script Universal R6/R15 (.lua)" small />
            </div>
            <p className="mt-2 text-xs text-slate-500">Bisa dipakai di semua avatar / semua bundle. Script otomatis mendeteksi R6 atau R15 dan memakai Motor6D standar Roblox.</p>
            <p className="mt-3 text-xs text-slate-500">
              {motion.frames.length} frame @ {motion.fps} fps ({motion.duration.toFixed(1)} detik). File JSON berisi posisi 33 titik tubuh per frame untuk dipakai ulang; ini bukan file Animation Roblox yang langsung bisa di-publish.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

function AnimationMakerHub({ onBack }: TP) {
  const [tab, setTab] = useState<'video' | 'part'>('video');
  return (
    <ToolPage name="Animation Maker" onBack={onBack} wide desc="Ubah video joget kamu jadi animasi Roblox">
      <div className="flex justify-center gap-2">
        {([['video', 'Video ke Animasi'], ['part', 'Generator Part']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${tab === k ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'}`}>{l}</button>
        ))}
      </div>
      {tab === 'video' ? <VideoToRig /> : <AnimationMakerTool onBack={onBack} embedded />}
    </ToolPage>
  );
}

/* =====================================================================
 *  IMAGE TO 3D  (layout 3 kolom - jalan 100% di browser)
 *  Cara kerja: siluet gambar (alpha / pemisahan latar) + kecerahan gambar
 *  dijadikan relief 3D tertutup (depan + belakang), bukan AI cloud.
 * ===================================================================== */

type I3Model = 'Prism 3.1' | 'HunYuan 3.1 Pro' | 'Tripo P2';
interface I3Opts {
  model: I3Model;
  multiView: boolean;
  texQ: string;
  meshQ: string;
  material: string;
  texModel: string;
  light: string;
}
interface I3Result {
  id: string;
  name: string;
  thumb: string;
  texture: HTMLCanvasElement;
  gw: number;
  gh: number;
  ww: number;
  hh: number;
  mask: Uint8Array;
  z: Float32Array;
  colors: Uint8ClampedArray;
  avg: [number, number, number];
  opts: I3Opts;
}

const I3_FREE = 2;
const I3_TEX: Record<string, number> = { Fast: 256, Standard: 512, Ultra: 1024, Max: 2048 };
const I3_MESH: Record<string, number> = { Standard: 140, Ultra: 220, Max: 300 };
const I3_DEFAULT: I3Opts = {
  model: 'Prism 3.1',
  multiView: true,
  texQ: 'Standard',
  meshQ: 'Standard',
  material: 'Shaded',
  texModel: 'Standard',
  light: 'Remove shadows',
};

/* ---------- kuota 2x gratis (LocalStorage + cookie cadangan) ---------- */

function i3Tag(email: string) {
  let h = 5381;
  for (const ch of email.toLowerCase()) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return `lje90_i3d_${h.toString(16)}`;
}
const I3_WINDOW = 12 * 3_600_000;

/** Baca status kuota: {uses, last}. Otomatis 0 kalau sudah lewat 12 jam sejak pemakaian terakhir. */
function i3State(email: string, now = Date.now()): { uses: number; last: number } {
  const k = i3Tag(email);
  const cands: { uses: number; last: number }[] = [];
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? 'null') as { uses: number; last: number } | null;
    if (v) cands.push(v);
  } catch {
    /* abaikan */
  }
  try {
    const m = document.cookie.match(new RegExp(`(?:^|; )${k}=([^;]+)`));
    if (m) {
      const [u, l] = decodeURIComponent(m[1]).split('.').map(Number);
      if (Number.isFinite(u) && Number.isFinite(l)) cands.push({ uses: u, last: l });
    }
  } catch {
    /* abaikan */
  }
  const live = cands.filter((c) => c.uses > 0 && now - c.last < I3_WINDOW && c.last <= now + 60_000);
  if (!live.length) return { uses: 0, last: 0 };
  return { uses: Math.max(...live.map((c) => c.uses)), last: Math.max(...live.map((c) => c.last)) };
}
const i3Used = (email: string, now = Date.now()) => i3State(email, now).uses;
/** Sisa milidetik sampai jatah kembali 2x (0 kalau belum ada pemakaian). */
const i3ResetIn = (email: string, now = Date.now()) => {
  const st = i3State(email, now);
  return st.uses > 0 ? Math.max(0, st.last + I3_WINDOW - now) : 0;
};
const fmtClock = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
function i3Claim(email: string) {
  const now = Date.now();
  const st = { uses: i3Used(email, now) + 1, last: now };
  const k = i3Tag(email);
  try {
    localStorage.setItem(k, JSON.stringify(st));
  } catch {
    /* abaikan */
  }
  try {
    document.cookie = `${k}=${st.uses}.${st.last}; max-age=${12 * 3600 + 60}; path=/; SameSite=Lax`;
  } catch {
    /* abaikan */
  }
  try {
    window.dispatchEvent(new Event('lje90-i3d'));
  } catch {
    /* abaikan */
  }
}

interface I3Hist {
  name: string;
  at: number;
  project: string;
  model: string;
}

/* ---------- contoh gambar (digambar di canvas, latar transparan) ---------- */

const I3_EXAMPLES = ['Robot', 'Jamur', 'Kristal', 'Kucing'];

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawExample(kind: number, size = 512): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const s = size / 512;
  g.scale(s, s);
  g.lineJoin = 'round';
  const stroke = () => {
    g.lineWidth = 8;
    g.strokeStyle = '#0b1020';
    g.stroke();
  };
  if (kind === 0) {
    // robot
    g.fillStyle = '#38BDF8';
    rr(g, 150, 230, 212, 190, 28); g.fill(); stroke();
    g.fillStyle = '#2563EB';
    rr(g, 110, 250, 40, 130, 16); g.fill(); stroke();
    rr(g, 362, 250, 40, 130, 16); g.fill(); stroke();
    g.fillStyle = '#94a3b8';
    rr(g, 175, 415, 60, 70, 12); g.fill(); stroke();
    rr(g, 277, 415, 60, 70, 12); g.fill(); stroke();
    g.fillStyle = '#e2e8f0';
    rr(g, 140, 90, 232, 150, 36); g.fill(); stroke();
    g.fillStyle = '#05070F';
    g.beginPath(); g.arc(210, 160, 24, 0, 7); g.fill();
    g.beginPath(); g.arc(302, 160, 24, 0, 7); g.fill();
    g.fillStyle = '#38BDF8';
    g.beginPath(); g.arc(210, 160, 9, 0, 7); g.fill();
    g.beginPath(); g.arc(302, 160, 9, 0, 7); g.fill();
    g.fillStyle = '#2563EB';
    g.fillRect(250, 50, 12, 42);
    g.beginPath(); g.arc(256, 44, 16, 0, 7); g.fill();
    g.fillStyle = '#fbbf24';
    g.beginPath(); g.arc(256, 325, 30, 0, 7); g.fill(); stroke();
  } else if (kind === 1) {
    // jamur
    g.fillStyle = '#f1e4cf';
    rr(g, 196, 250, 120, 200, 40); g.fill(); stroke();
    g.fillStyle = '#ef4444';
    g.beginPath(); g.ellipse(256, 250, 200, 150, 0, Math.PI, 0); g.closePath(); g.fill(); stroke();
    g.fillStyle = '#fff';
    for (const [x, y, r] of [[170, 200, 30], [260, 150, 36], [345, 205, 28], [255, 235, 18]]) {
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.fillStyle = '#05070F';
    g.beginPath(); g.arc(230, 340, 11, 0, 7); g.fill();
    g.beginPath(); g.arc(282, 340, 11, 0, 7); g.fill();
  } else if (kind === 2) {
    // kristal
    const gr = g.createLinearGradient(100, 80, 412, 440);
    gr.addColorStop(0, '#7dd3fc');
    gr.addColorStop(0.5, '#2563EB');
    gr.addColorStop(1, '#1e1b4b');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(256, 60); g.lineTo(420, 190); g.lineTo(360, 440); g.lineTo(152, 440); g.lineTo(92, 190);
    g.closePath(); g.fill(); stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.moveTo(256, 60); g.lineTo(300, 190); g.lineTo(256, 440); g.lineTo(212, 190); g.closePath(); g.fill();
  } else {
    // kucing
    g.fillStyle = '#f59e0b';
    g.beginPath(); g.moveTo(120, 200); g.lineTo(130, 70); g.lineTo(230, 140); g.closePath(); g.fill(); stroke();
    g.beginPath(); g.moveTo(392, 200); g.lineTo(382, 70); g.lineTo(282, 140); g.closePath(); g.fill(); stroke();
    g.beginPath(); g.ellipse(256, 270, 150, 140, 0, 0, 7); g.fill(); stroke();
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(205, 250, 28, 34, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(307, 250, 28, 34, 0, 0, 7); g.fill();
    g.fillStyle = '#05070F';
    g.beginPath(); g.arc(210, 255, 14, 0, 7); g.fill();
    g.beginPath(); g.arc(302, 255, 14, 0, 7); g.fill();
    g.fillStyle = '#ec4899';
    g.beginPath(); g.moveTo(240, 295); g.lineTo(272, 295); g.lineTo(256, 316); g.closePath(); g.fill();
    g.strokeStyle = '#0b1020';
    g.lineWidth = 5;
    for (const dy of [-8, 8]) {
      g.beginPath(); g.moveTo(180, 320 + dy); g.lineTo(100, 320 + dy * 2); g.stroke();
      g.beginPath(); g.moveTo(332, 320 + dy); g.lineTo(412, 320 + dy * 2); g.stroke();
    }
  }
  return c;
}

function textToCanvas(text: string, font: string, color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const t = text.trim().slice(0, 14) || 'LJE90';
  let px = 280;
  g.font = `900 ${px}px ${font}`;
  while (g.measureText(t).width > 940 && px > 40) {
    px -= 10;
    g.font = `900 ${px}px ${font}`;
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 18;
  g.strokeStyle = color;
  g.lineJoin = 'round';
  g.strokeText(t, 512, 262);
  g.fillStyle = color;
  g.fillText(t, 512, 262);
  return c;
}

/* ---------- pipeline gambar -> relief 3D ---------- */

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

async function buildI3(
  src: HTMLCanvasElement | HTMLImageElement,
  name: string,
  opts: I3Opts,
  progress: (p: number) => void
): Promise<I3Result> {
  const sw = (src as HTMLImageElement).naturalWidth || src.width;
  const sh = (src as HTMLImageElement).naturalHeight || src.height;
  if (!sw || !sh) throw new Error('Gambar kosong');
  const TEX = I3_TEX[opts.texQ] ?? 512;
  const G = I3_MESH[opts.meshQ] ?? 96;

  progress(4);
  await tick();
  const k = Math.min(1, TEX / Math.max(sw, sh));
  const W = Math.max(8, Math.round(sw * k));
  const H = Math.max(8, Math.round(sh * k));
  const tex = document.createElement('canvas');
  tex.width = W;
  tex.height = H;
  const tg = tex.getContext('2d', { willReadFrequently: true })!;
  tg.drawImage(src, 0, 0, W, H);

  /* grid kecil untuk siluet & kedalaman */
  const gw = W >= H ? G : Math.max(8, Math.round((G * W) / H));
  const gh = H > W ? G : Math.max(8, Math.round((G * H) / W));
  const small = document.createElement('canvas');
  small.width = gw;
  small.height = gh;
  const sg = small.getContext('2d', { willReadFrequently: true })!;
  sg.drawImage(tex, 0, 0, gw, gh);
  const px = sg.getImageData(0, 0, gw, gh).data;
  progress(14);
  await tick();

  /* --- siluet --- */
  const N = gw * gh;
  let transparent = 0;
  for (let i = 0; i < N; i++) if (px[i * 4 + 3] < 250) transparent++;
  let fg = new Uint8Array(N);
  if (transparent > N * 0.01) {
    for (let i = 0; i < N; i++) fg[i] = px[i * 4 + 3] > 40 ? 1 : 0;
  } else {
    const border: number[] = [];
    for (let x = 0; x < gw; x++) border.push(x, (gh - 1) * gw + x);
    for (let y = 0; y < gh; y++) border.push(y * gw, y * gw + gw - 1);
    const med = (ch: number) => {
      const v = border.map((i) => px[i * 4 + ch]).sort((a, b) => a - b);
      return v[v.length >> 1];
    };
    const bg = [med(0), med(1), med(2)];
    const dist = (i: number) => Math.hypot(px[i * 4] - bg[0], px[i * 4 + 1] - bg[1], px[i * 4 + 2] - bg[2]);
    const busy = border.filter((i) => dist(i) > 42).length / border.length;
    if (busy > 0.35) fg.fill(1);
    else for (let i = 0; i < N; i++) fg[i] = dist(i) > 42 ? 1 : 0;
  }
  /* komponen terbesar */
  const label = new Int32Array(N);
  let best = 0;
  let bestSize = 0;
  let cur = 0;
  const stack: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!fg[i] || label[i]) continue;
    cur++;
    let size = 0;
    stack.push(i);
    label[i] = cur;
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % gw;
      const y = (p / gw) | 0;
      const nb = [x > 0 ? p - 1 : -1, x < gw - 1 ? p + 1 : -1, y > 0 ? p - gw : -1, y < gh - 1 ? p + gw : -1];
      for (const q of nb) if (q >= 0 && fg[q] && !label[q]) { label[q] = cur; stack.push(q); }
    }
    if (size > bestSize) { bestSize = size; best = cur; }
  }
  if (best) for (let i = 0; i < N; i++) fg[i] = label[i] === best ? 1 : 0;
  /* isi lubang: latar yang tidak terhubung ke tepi */
  const outside = new Uint8Array(N);
  for (let x = 0; x < gw; x++) { stack.push(x, (gh - 1) * gw + x); }
  for (let y = 0; y < gh; y++) { stack.push(y * gw, y * gw + gw - 1); }
  while (stack.length) {
    const p = stack.pop()!;
    if (outside[p] || fg[p]) continue;
    outside[p] = 1;
    const x = p % gw;
    const y = (p / gw) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < gw - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - gw);
    if (y < gh - 1) stack.push(p + gw);
  }
  for (let i = 0; i < N; i++) fg[i] = outside[i] ? 0 : 1;
  let cover = 0;
  for (let i = 0; i < N; i++) cover += fg[i];
  if (cover < N * 0.02) fg.fill(1);
  progress(32);
  await tick();

  /* --- jarak ke tepi (chamfer) --- */
  const d = new Float32Array(N);
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      d[i] = !fg[i] ? 0 : x === 0 || y === 0 || x === gw - 1 || y === gh - 1 ? 1 : 1e6;
    }
  const R2 = Math.SQRT2;
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      if (!d[i]) continue;
      if (x > 0) d[i] = Math.min(d[i], d[i - 1] + 1);
      if (y > 0) {
        d[i] = Math.min(d[i], d[i - gw] + 1);
        if (x > 0) d[i] = Math.min(d[i], d[i - gw - 1] + R2);
        if (x < gw - 1) d[i] = Math.min(d[i], d[i - gw + 1] + R2);
      }
    }
  let maxD = 1;
  for (let y = gh - 1; y >= 0; y--)
    for (let x = gw - 1; x >= 0; x--) {
      const i = y * gw + x;
      if (!d[i]) continue;
      if (x < gw - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
      if (y < gh - 1) {
        d[i] = Math.min(d[i], d[i + gw] + 1);
        if (x < gw - 1) d[i] = Math.min(d[i], d[i + gw + 1] + R2);
        if (x > 0) d[i] = Math.min(d[i], d[i + gw - 1] + R2);
      }
      if (d[i] > maxD) maxD = d[i];
    }
  progress(48);
  await tick();

  /* --- tekstur: hilangkan bayangan / gaya model --- */
  const full = tg.getImageData(0, 0, W, H);
  let sr = 0, sgc = 0, sb = 0, sc = 0;
  for (let i = 0; i < W * H; i += 7) {
    if (full.data[i * 4 + 3] > 200) { sr += full.data[i * 4]; sgc += full.data[i * 4 + 1]; sb += full.data[i * 4 + 2]; sc++; }
  }
  const avg: [number, number, number] = sc ? [sr / sc, sgc / sc, sb / sc] : [160, 160, 170];
  if (opts.light === 'Remove shadows') {
    const lw = 12;
    const lh = Math.max(4, Math.round((12 * H) / W));
    const ill = document.createElement('canvas');
    ill.width = lw;
    ill.height = lh;
    const ig = ill.getContext('2d', { willReadFrequently: true })!;
    ig.fillStyle = `rgb(${avg.map(Math.round).join(',')})`;
    ig.fillRect(0, 0, lw, lh);
    ig.drawImage(tex, 0, 0, lw, lh);
    const big = document.createElement('canvas');
    big.width = W;
    big.height = H;
    const bg2 = big.getContext('2d', { willReadFrequently: true })!;
    bg2.imageSmoothingQuality = 'high';
    bg2.drawImage(ill, 0, 0, W, H);
    const il = bg2.getImageData(0, 0, W, H).data;
    const meanL = 0.299 * avg[0] + 0.587 * avg[1] + 0.114 * avg[2];
    for (let i = 0; i < W * H; i++) {
      const L = 0.299 * il[i * 4] + 0.587 * il[i * 4 + 1] + 0.114 * il[i * 4 + 2] + 8;
      const f = 1 + 0.65 * (Math.min(1.6, Math.max(0.7, meanL / L)) - 1);
      full.data[i * 4] = Math.min(255, full.data[i * 4] * f);
      full.data[i * 4 + 1] = Math.min(255, full.data[i * 4 + 1] * f);
      full.data[i * 4 + 2] = Math.min(255, full.data[i * 4 + 2] * f);
    }
  }
  if (opts.texModel.startsWith('Latest')) {
    for (let i = 0; i < W * H; i++) {
      const r = full.data[i * 4], g2 = full.data[i * 4 + 1], b = full.data[i * 4 + 2];
      const L = 0.299 * r + 0.587 * g2 + 0.114 * b;
      const f = (v: number) => Math.max(0, Math.min(255, (L + (v - L) * 1.2 - 128) * 1.1 + 128));
      full.data[i * 4] = f(r);
      full.data[i * 4 + 1] = f(g2);
      full.data[i * 4 + 2] = f(b);
    }
  }
  tg.putImageData(full, 0, 0);
  progress(64);
  await tick();

  /* warna per sel (untuk export Part) */
  sg.clearRect(0, 0, gw, gh);
  sg.drawImage(tex, 0, 0, gw, gh);
  const colors = sg.getImageData(0, 0, gw, gh).data;

  /* --- kedalaman --- */
  const lum = new Float32Array(N);
  for (let i = 0; i < N; i++) lum[i] = (0.299 * colors[i * 4] + 0.587 * colors[i * 4 + 1] + 0.114 * colors[i * 4 + 2]) / 255;
  const detailW = opts.model === 'HunYuan 3.1 Pro' ? 0.55 : opts.model === 'Tripo P2' ? 0.12 : 0.3;
  const ww = W >= H ? 2 : (2 * W) / H;
  const hh = H >= W ? 2 : (2 * H) / W;
  const thick = Math.min(0.5, Math.max(0.16, 0.3 * Math.min(ww, hh)));
  const z = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!fg[i]) continue;
    const t = Math.min(1, (d[i] - 1) / Math.max(1, maxD - 1));
    const prof = opts.model === 'Tripo P2' ? Math.sin((t * Math.PI) / 2) : Math.sqrt(1 - (1 - t) * (1 - t));
    z[i] = Math.max(0, thick * prof * (1 + detailW * (lum[i] - 0.5) * 2));
  }
  /* haluskan kedalaman supaya permukaan licin seperti clay, bukan kotak-kotak */
  for (let pass = 0; pass < 3; pass++) {
    const srcZ = z.slice();
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const p = y * gw + x;
        if (!fg[p]) continue;
        let s = 0;
        let w = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            const q = ny * gw + nx;
            if (!fg[q]) continue;
            s += srcZ[q];
            w++;
          }
        z[p] = w ? s / w : srcZ[p];
      }
  }
  progress(86);
  await tick();

  const th = document.createElement('canvas');
  th.width = 96;
  th.height = Math.max(24, Math.round((96 * H) / W));
  th.getContext('2d')!.drawImage(tex, 0, 0, th.width, th.height);
  progress(100);
  return {
    id: crypto.randomUUID(),
    name,
    thumb: th.toDataURL('image/png'),
    texture: tex,
    gw,
    gh,
    ww,
    hh,
    mask: fg,
    z,
    colors: new Uint8ClampedArray(colors),
    avg,
    opts,
  };
}

function makeI3Group(r: I3Result): THREE.Group {
  const { gw, gh, ww, hh, mask, z, opts } = r;
  const idx = new Int32Array(gw * gh).fill(-1);
  const pos: number[] = [];
  const uv: number[] = [];
  let n = 0;
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const p = j * gw + i;
      if (!mask[p]) continue;
      idx[p] = n++;
      pos.push((i / (gw - 1) - 0.5) * ww, (0.5 - j / (gh - 1)) * hh, z[p]);
      uv.push(i / (gw - 1), 1 - j / (gh - 1));
    }
  const tri: number[] = [];
  for (let j = 0; j < gh - 1; j++)
    for (let i = 0; i < gw - 1; i++) {
      const a = idx[j * gw + i], b = idx[(j + 1) * gw + i], c = idx[(j + 1) * gw + i + 1], dd = idx[j * gw + i + 1];
      if (a < 0 || b < 0 || c < 0 || dd < 0) continue;
      tri.push(a, b, c, a, c, dd);
    }
  const front = new THREE.BufferGeometry();
  front.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  front.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  front.setIndex(tri);
  front.computeVertexNormals();

  const bpos = pos.slice();
  for (let i = 2; i < bpos.length; i += 3) bpos[i] = -bpos[i];
  const buv = uv.slice();
  for (let i = 0; i < buv.length; i += 2) buv[i] = 1 - buv[i];
  const back = new THREE.BufferGeometry();
  back.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3));
  back.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
  back.setIndex(tri.slice().reverse());
  back.computeVertexNormals();

  const map = new THREE.CanvasTexture(r.texture);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const pbr = opts.material === 'PBR';
  const mk = (withMap: boolean) =>
    new THREE.MeshStandardMaterial({
      map: withMap ? map : null,
      color: withMap ? 0xffffff : new THREE.Color(`rgb(${r.avg.map((v) => Math.round(v * 0.8)).join(',')})`),
      roughness: pbr ? 0.5 : 0.85,
      metalness: pbr ? 0.15 : 0,
      bumpMap: pbr && withMap ? map : null,
      bumpScale: pbr ? 2.2 : 0,
    });
  const g = new THREE.Group();
  const fm = new THREE.Mesh(front, mk(true));
  const bm = new THREE.Mesh(back, mk(opts.multiView));
  fm.name = 'front';
  bm.name = 'back';
  g.add(fm, bm);
  g.position.y = 0;
  return g;
}

/* ---------- export .rbxm (XML, Part per blok) ---------- */

function xmlEsc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildRbxm(r: I3Result, modelName: string): { xml: string; parts: number } {
  const { gw, gh, mask, z, colors, ww, hh } = r;
  const step = Math.max(1, Math.ceil(gw / 48), Math.ceil(gh / 48));
  const STUDS = 10; // sisi terpanjang = 10 stud
  const unit = STUDS / Math.max(ww, hh);
  const cw = (ww / (gw - 1)) * step * unit;
  const ch = (hh / (gh - 1)) * step * unit;
  let id = 1;
  let parts = 0;
  let body = '';
  for (let by = 0; by < gh; by += step)
    for (let bx = 0; bx < gw; bx += step) {
      let cnt = 0, tot = 0, zs = 0, R = 0, Gc = 0, B = 0;
      for (let y = by; y < Math.min(gh, by + step); y++)
        for (let x = bx; x < Math.min(gw, bx + step); x++) {
          tot++;
          const p = y * gw + x;
          if (!mask[p]) continue;
          cnt++;
          zs += z[p];
          R += colors[p * 4]; Gc += colors[p * 4 + 1]; B += colors[p * 4 + 2];
        }
      if (!cnt || cnt < tot * 0.5) continue;
      const depth = Math.max(0.2, (zs / cnt) * 2 * unit);
      const cx = ((bx + (step - 1) / 2) / (gw - 1) - 0.5) * ww * unit;
      const cy = (0.5 - (by + (step - 1) / 2) / (gh - 1)) * hh * unit;
      const col = (((0xff << 24) | (Math.round(R / cnt) << 16) | (Math.round(Gc / cnt) << 8) | Math.round(B / cnt)) >>> 0);
      parts++;
      body += `<Item class="Part" referent="RBX${id++}"><Properties><string name="Name">Blok</string><bool name="Anchored">true</bool><Color3uint8 name="Color3uint8">${col}</Color3uint8><token name="TopSurface">0</token><token name="BottomSurface">0</token><Vector3 name="size"><X>${(cw * 1.01).toFixed(3)}</X><Y>${(ch * 1.01).toFixed(3)}</Y><Z>${depth.toFixed(3)}</Z></Vector3><CoordinateFrame name="CFrame"><X>${cx.toFixed(3)}</X><Y>${(cy + STUDS / 2 + 1).toFixed(3)}</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame></Properties></Item>`;
    }
  const xml = `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4"><Item class="Model" referent="RBX0"><Properties><string name="Name">${xmlEsc(modelName)}</string></Properties>${body}</Item></roblox>`;
  return { xml, parts };
}

/* ---------- viewer 3D ---------- */

interface I3Api {
  view: (k: 'front' | 'back' | 'top' | 'reset') => void;
  snapshot: () => Promise<Blob | null>;
  exportGlb: () => Promise<Blob | null>;
  exportObj: () => string | null;
}

function I3Viewer({ group, auto, apiRef }: { group: THREE.Group | null; auto: boolean; apiRef: { current: I3Api | null } }) {
  const host = useRef<HTMLDivElement | null>(null);
  const ctxRef = useRef<{
    scene: THREE.Scene;
    controls: OrbitControls;
    cam: THREE.PerspectiveCamera;
    goal: { v: THREE.Vector3 | null };
    holder: THREE.Group;
    floor: THREE.GridHelper;
    renderer: THREE.WebGLRenderer;
  } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a14);
    scene.fog = new THREE.Fog(0x070a14, 7, 16);
    const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
    const home = new THREE.Vector3(1.4, 0.9, 4.2);
    cam.position.copy(home);
    scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x1a2140, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 5, 4);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.0);
    rim.position.set(-4, 2, -3);
    scene.add(rim);
    const floor = new THREE.GridHelper(14, 28, 0x2563eb, 0x1b2a55);
    floor.position.y = -1.05;
    scene.add(floor);
    /* partikel glitter mengambang di sekeliling model */
    const sparkleTex = (() => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(216,180,254,0.9)');
      gr.addColorStop(1, 'rgba(168,85,247,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const SP_N = 160;
    const spPos = new Float32Array(SP_N * 3);
    for (let i = 0; i < SP_N; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 1.9;
      spPos[i * 3] = Math.cos(a) * r;
      spPos[i * 3 + 1] = (Math.random() - 0.35) * 2.6;
      spPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const spMat = new THREE.PointsMaterial({
      size: 0.14,
      map: sparkleTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xe9d5ff,
      sizeAttenuation: true,
    });
    const sparkles = new THREE.Points(spGeo, spMat);
    scene.add(sparkles);
    const holder = new THREE.Group();
    scene.add(holder);
    const controls = new OrbitControls(cam, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 12;
    controls.autoRotateSpeed = 3;
    const goal: { v: THREE.Vector3 | null } = { v: null };
    controls.addEventListener('start', () => { goal.v = null; });
    ctxRef.current = { scene, controls, cam, goal, holder, floor, renderer };

    const resize = () => {
      const w = el.clientWidth || 600;
      const h = el.clientHeight || 420;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const et = (performance.now() - t0) / 1000;
      sparkles.rotation.y = et * 0.24;
      sparkles.position.y = Math.sin(et * 0.8) * 0.15;
      spMat.opacity = 0.55 + 0.3 * Math.sin(et * 2.1);
      spMat.size = 0.11 + 0.05 * (0.5 + 0.5 * Math.sin(et * 3.3));
      if (goal.v) {
        cam.position.lerp(goal.v, 0.16);
        if (cam.position.distanceTo(goal.v) < 0.01) goal.v = null;
      }
      controls.update();
      renderer.render(scene, cam);
    };
    loop();

    apiRef.current = {
      view(k) {
        const dist = Math.max(3.2, cam.position.length());
        const t = k === 'reset' ? home.clone() : k === 'front' ? new THREE.Vector3(0, 0, dist) : k === 'back' ? new THREE.Vector3(0, 0, -dist) : new THREE.Vector3(0, dist, 0.001);
        if (k === 'reset') controls.target.set(0, 0, 0);
        goal.v = t;
      },
      snapshot() {
        return new Promise((res) => {
          renderer.render(scene, cam);
          renderer.domElement.toBlob((b) => res(b), 'image/png');
        });
      },
      async exportGlb() {
        const g = holder.children[0];
        if (!g) return null;
        return new Promise((res) => {
          new GLTFExporter().parse(
            g,
            (out) => res(out instanceof ArrayBuffer ? new Blob([out], { type: 'model/gltf-binary' }) : null),
            () => res(null),
            { binary: true }
          );
        });
      },
      exportObj() {
        const g = holder.children[0];
        if (!g) return null;
        return new OBJExporter().parse(g);
      },
    };
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      spGeo.dispose();
      spMat.dispose();
      sparkleTex.dispose();
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      apiRef.current = null;
      ctxRef.current = null;
    };
  }, [apiRef]);

  useEffect(() => {
    const c = ctxRef.current;
    if (!c) return;
    c.holder.clear();
    if (group) {
      c.holder.add(group);
      const box = new THREE.Box3().setFromObject(group);
      c.floor.position.y = box.min.y - 0.05;
    }
  }, [group]);

  useEffect(() => {
    if (ctxRef.current) ctxRef.current.controls.autoRotate = auto;
  }, [auto]);

  return <div ref={host} className="h-[360px] w-full overflow-hidden rounded-xl border border-white/10 sm:h-[440px]" />;
}

/* ---------- tekstur: generator & painter, image studio ---------- */

function hash2(x: number, y: number, s: number) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, s: number) {
  let t = 0, a = 0.5, f = 1;
  for (let o = 0; o < 4; o++) { t += a * vnoise(x * f, y * f, s + o); a *= 0.5; f *= 2; }
  return t;
}

const TEX_KINDS = ['Noise', 'Bata', 'Kayu', 'Marmer', 'Kotak-kotak', 'Camo', 'Logam Sikat'];

function genTexture(kind: string, size: number, c1: string, c2: string, seed: number, scale: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const A = hexToRgb(c1), B = hexToRgb(c2);
  const sc = scale / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let t = 0;
      const nx = x * sc, ny = y * sc;
      if (kind === 'Noise') t = fbm(nx, ny, seed);
      else if (kind === 'Kayu') t = 0.5 + 0.5 * Math.sin((nx * 2 + fbm(nx * 0.6, ny * 6, seed) * 6) * 3);
      else if (kind === 'Marmer') t = 0.5 + 0.5 * Math.sin(nx * 4 + fbm(nx, ny, seed) * 9);
      else if (kind === 'Kotak-kotak') t = (Math.floor(nx * 1.5) + Math.floor(ny * 1.5)) % 2;
      else if (kind === 'Camo') t = fbm(nx * 0.8, ny * 0.8, seed) > 0.5 ? 1 : fbm(nx * 0.8 + 9, ny * 0.8, seed + 7) > 0.55 ? 0.5 : 0;
      else if (kind === 'Logam Sikat') t = 0.5 + 0.35 * (vnoise(nx * 0.4, ny * 40, seed) - 0.5) * 2 + 0.15 * fbm(nx, ny, seed);
      else {
        // bata
        const bw = 1.2, bh = 0.5;
        const row = Math.floor(ny / bh);
        const xx = nx + (row % 2 ? bw / 2 : 0);
        const fx = (xx % bw) / bw, fy = (ny % bh) / bh;
        t = fx < 0.04 || fy < 0.08 ? 1 : 0.15 + 0.5 * hash2(Math.floor(xx / bw), row, seed) + 0.2 * fbm(nx * 8, ny * 8, seed);
        t = Math.min(1, t);
      }
      const o = (y * size + x) * 4;
      t = Math.max(0, Math.min(1, t));
      img.data[o] = A.r + (B.r - A.r) * t;
      img.data[o + 1] = A.g + (B.g - A.g) * t;
      img.data[o + 2] = A.b + (B.b - A.b) * t;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}

function TextureGenSection({ onSend }: { onSend: (c: HTMLCanvasElement, name: string) => void }) {
  const [kind, setKind] = useState('Marmer');
  const [c1, setC1] = useState('#0b1020');
  const [c2, setC2] = useState('#38BDF8');
  const [seed, setSeed] = useState(7);
  const [scale, setScale] = useState(6);
  const [size, setSize] = useState('512');
  const cv = useRef<HTMLCanvasElement | null>(null);
  const texRef = useRef<HTMLCanvasElement | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    const t = genTexture(kind, parseInt(size, 10), c1, c2, seed, scale);
    texRef.current = t;
    const el = cv.current;
    if (el) {
      el.width = 512;
      el.height = 512;
      el.getContext('2d')!.drawImage(t, 0, 0, 512, 512);
    }
  }, [kind, c1, c2, seed, scale, size]);

  const base = fileSlug(name) || `Tekstur_${kind.replace(/\s+/g, '_')}`;
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card title="Texture Generator">
        <div className="space-y-4">
          <Field label="Pola"><Sel value={kind} onChange={setKind} options={TEX_KINDS} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Warna 1"><input type="color" value={c1} onChange={(e) => setC1(e.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent" /></Field>
            <Field label="Warna 2"><input type="color" value={c2} onChange={(e) => setC2(e.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent" /></Field>
          </div>
          <Field label={`Skala: ${scale}`}><input type="range" min={2} max={20} value={scale} onChange={(e) => setScale(parseInt(e.target.value, 10))} className="w-full" /></Field>
          <Field label="Ukuran"><Sel value={size} onChange={setSize} options={['256', '512', '1024']} /></Field>
          <div className="flex flex-wrap gap-2">
            <Btn variant="ghost" icon={<RefreshCw size={15} />} onClick={() => setSeed((s) => s + 13)}>Acak Pola</Btn>
          </div>
          <Field label="Nama File" hint={`File: ${FILE_PREFIX}_${base}.png`}><TI value={name} onChange={setName} placeholder={`Tekstur_${kind}`} /></Field>
        </div>
      </Card>
      <Card title="Hasil">
        <canvas ref={cv} className="w-full rounded-xl border border-white/10" />
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn icon={<Download size={16} />} onClick={async () => texRef.current && downloadBlob(`${base}.png`, await canvasToBlob(texRef.current))}>Download PNG</Btn>
          <Btn variant="ghost" onClick={() => texRef.current && onSend(texRef.current, base)}>Jadikan 3D</Btn>
        </div>
      </Card>
    </div>
  );
}

function TexturePainterSection() {
  const cv = useRef<HTMLCanvasElement | null>(null);
  const [color, setColor] = useState('#38BDF8');
  const [size, setSize] = useState(16);
  const [erase, setErase] = useState(false);
  const [name, setName] = useState('');
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const g = cv.current?.getContext('2d');
    if (g) {
      g.fillStyle = '#0b1020';
      g.fillRect(0, 0, 512, 512);
    }
  }, []);

  const pt = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 512, y: ((e.clientY - r.top) / r.height) * 512 };
  };
  const draw = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const g = cv.current!.getContext('2d')!;
    g.strokeStyle = erase ? '#0b1020' : color;
    g.lineWidth = size;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  };
  const base = fileSlug(name) || 'Lukisan';
  return (
    <Card title="Texture Painter">
      <div className="grid gap-5 md:grid-cols-[1fr_260px]">
        <canvas
          ref={cv}
          width={512}
          height={512}
          className="w-full cursor-crosshair rounded-xl border border-white/10"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const p = pt(e); last.current = p; draw(p, p); }}
          onPointerMove={(e) => { if (!last.current) return; const p = pt(e); draw(last.current, p); last.current = p; }}
          onPointerUp={() => { last.current = null; }}
        />
        <div className="space-y-4">
          <Field label="Warna"><input type="color" value={color} onChange={(e) => { setColor(e.target.value); setErase(false); }} className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent" /></Field>
          <Field label={`Ukuran kuas: ${size}`}><input type="range" min={2} max={80} value={size} onChange={(e) => setSize(parseInt(e.target.value, 10))} className="w-full" /></Field>
          <div className="flex flex-wrap gap-2">
            <Btn small variant={erase ? 'primary' : 'ghost'} onClick={() => setErase((v) => !v)}>Penghapus</Btn>
            <Btn small variant="ghost" onClick={() => { const g = cv.current!.getContext('2d')!; g.fillStyle = color; g.fillRect(0, 0, 512, 512); }}>Isi Warna</Btn>
            <Btn small variant="ghost" icon={<Trash2 size={13} />} onClick={() => { const g = cv.current!.getContext('2d')!; g.fillStyle = '#0b1020'; g.fillRect(0, 0, 512, 512); }}>Bersihkan</Btn>
          </div>
          <Field label="Nama File" hint={`File: ${FILE_PREFIX}_${base}.png`}><TI value={name} onChange={setName} placeholder="Lukisan" /></Field>
          <Btn icon={<Download size={16} />} onClick={async () => cv.current && downloadBlob(`${base}.png`, await canvasToBlob(cv.current))}>Download PNG</Btn>
        </div>
      </div>
    </Card>
  );
}

function ImageStudioSection({ onSend }: { onSend: (c: HTMLCanvasElement, name: string) => void }) {
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [name, setName] = useState('');
  const [bright, setBright] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [sat, setSat] = useState(0);
  const [gray, setGray] = useState(false);
  const [invert, setInvert] = useState(false);
  const [flip, setFlip] = useState(false);
  const out = useRef<HTMLCanvasElement | null>(null);

  async function load(files: File[]) {
    const f = files[0];
    if (!f) return;
    const img = await loadImage(f);
    const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    setSrc(c);
    setName(fileSlug(f.name.replace(/\.[^.]+$/, '')));
  }

  useEffect(() => {
    const o = out.current;
    if (!o || !src) return;
    o.width = src.width;
    o.height = src.height;
    const g = o.getContext('2d', { willReadFrequently: true })!;
    g.save();
    if (flip) { g.translate(o.width, 0); g.scale(-1, 1); }
    g.drawImage(src, 0, 0);
    g.restore();
    const d = g.getImageData(0, 0, o.width, o.height);
    const cf = (259 * (contrast + 255)) / (255 * (259 - contrast));
    for (let i = 0; i < d.data.length; i += 4) {
      let r = d.data[i], gg = d.data[i + 1], b = d.data[i + 2];
      r += bright; gg += bright; b += bright;
      r = cf * (r - 128) + 128; gg = cf * (gg - 128) + 128; b = cf * (b - 128) + 128;
      const L = 0.299 * r + 0.587 * gg + 0.114 * b;
      const s = gray ? 0 : 1 + sat / 100;
      r = L + (r - L) * s; gg = L + (gg - L) * s; b = L + (b - L) * s;
      if (invert) { r = 255 - r; gg = 255 - gg; b = 255 - b; }
      d.data[i] = Math.max(0, Math.min(255, r));
      d.data[i + 1] = Math.max(0, Math.min(255, gg));
      d.data[i + 2] = Math.max(0, Math.min(255, b));
    }
    g.putImageData(d, 0, 0);
  }, [src, bright, contrast, sat, gray, invert, flip]);

  const base = fileSlug(name) || 'Gambar';
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card title="Image Studio">
        <FileDrop accept="image/*" label={src ? 'Ganti gambar' : 'Upload gambar (PNG / JPG / WEBP)'} onFiles={(f) => void load(f)} />
        {src && (
          <div className="mt-4 space-y-4">
            <Field label={`Kecerahan: ${bright}`}><input type="range" min={-100} max={100} value={bright} onChange={(e) => setBright(parseInt(e.target.value, 10))} className="w-full" /></Field>
            <Field label={`Kontras: ${contrast}`}><input type="range" min={-100} max={100} value={contrast} onChange={(e) => setContrast(parseInt(e.target.value, 10))} className="w-full" /></Field>
            <Field label={`Saturasi: ${sat}`}><input type="range" min={-100} max={100} value={sat} onChange={(e) => setSat(parseInt(e.target.value, 10))} className="w-full" /></Field>
            <div className="flex flex-wrap gap-2">
              <Btn small variant={gray ? 'primary' : 'ghost'} onClick={() => setGray((v) => !v)}>Hitam Putih</Btn>
              <Btn small variant={invert ? 'primary' : 'ghost'} onClick={() => setInvert((v) => !v)}>Negatif</Btn>
              <Btn small variant={flip ? 'primary' : 'ghost'} onClick={() => setFlip((v) => !v)}>Balik Kiri-Kanan</Btn>
            </div>
            <Field label="Nama File" hint={`File: ${FILE_PREFIX}_${base}.png`}><TI value={name} onChange={setName} placeholder="Gambar" /></Field>
          </div>
        )}
      </Card>
      <Card title="Hasil">
        {src ? (
          <>
            <canvas ref={out} className="max-h-[420px] w-full rounded-xl border border-white/10 object-contain" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Btn icon={<Download size={16} />} onClick={async () => out.current && downloadBlob(`${base}.png`, await canvasToBlob(out.current))}>Download PNG</Btn>
              <Btn variant="ghost" onClick={() => out.current && onSend(out.current, base)}>Jadikan 3D</Btn>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-400">Upload gambar dulu untuk mulai mengedit.</p>
        )}
      </Card>
    </div>
  );
}

/* ---------- tool utama ---------- */

type I3Section = 'dashboard' | 'templates' | 'studio' | 'image' | 'text' | 'texgen' | 'painter';

const I3_MENU: { id: I3Section; label: string; icon: ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
  { id: 'templates', label: 'Templates', icon: <LayoutGrid size={17} /> },
  { id: 'studio', label: 'Image Studio', icon: <ImageIcon size={17} /> },
  { id: 'image', label: 'Image to 3D', icon: <Box size={17} /> },
  { id: 'text', label: 'Text to 3D', icon: <TypeIcon size={17} /> },
  { id: 'texgen', label: 'Texture Generator', icon: <Grid3x3 size={17} /> },
  { id: 'painter', label: 'Texture Painter', icon: <Paintbrush size={17} /> },
];

function Radio3({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${value === o ? 'border-brand-light bg-brand/25 text-white' : 'border-white/10 text-slate-400 hover:border-white/30 hover:text-white'}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function ImageTo3DTool({ onBack }: TP) {
  const { user } = useAuth();
  const email = (user?.email ?? 'tamu').toLowerCase();
  const role = user?.app_metadata?.role;
  const vipMap = useDb<Record<string, Entitlement>>(KEYS.vip, {});
  const isStaff = role === 'owner' || role === 'admin';
  const isVip = isStaff || !!activeEntitlement(vipMap, user?.email);

  const [, force] = useState(0);
  useEffect(() => {
    const h = () => force((n) => n + 1);
    window.addEventListener('lje90-i3d', h);
    return () => window.removeEventListener('lje90-i3d', h);
  }, []);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, I3_FREE - i3Used(email, now));
  const resetMs = i3ResetIn(email, now);
  const timer = resetMs > 0 ? ` - Reset dalam ${fmtClock(resetMs)}` : '';
  const statusText = isVip ? 'VIP - UNLIMITED' : left > 0 ? `Sisa Gratis: ${left}x${timer}` : `0x - Harus VIP${timer}`;
  const genSub = isVip ? 'VIP - UNLIMITED' : left > 0 ? `Gratis - Sisa ${left}x${timer}` : `0x - Harus VIP${timer}`;

  const [section, setSection] = useState<I3Section>('image');
  const [collapsed, setCollapsed] = useState(false);
  const [opts, setOpts] = useState<I3Opts>(I3_DEFAULT);
  const [batch, setBatch] = useState(false);
  const [queue, setQueue] = useState<{ name: string; src: HTMLCanvasElement | HTMLImageElement; thumb: string }[]>([]);
  const [phase, setPhase] = useState<'idle' | 'upload' | 'build' | 'ready'>('idle');
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');
  const [results, setResults] = useState<I3Result[]>([]);
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [modelName, setModelName] = useState('');
  const [text, setText] = useState('LJE90');
  const [font, setFont] = useState('Impact, Arial Black, sans-serif');
  const [textColor, setTextColor] = useState('#38BDF8');
  const [project, setProject] = useStored<string>('lje90_i3d_project', 'Default Project');
  const [projects, setProjects] = useStored<string[]>('lje90_i3d_projects', ['Default Project']);
  const [newProj, setNewProj] = useState<string | null>(null);
  const [lockPop, setLockPop] = useState(false);
  const [showPrice, setShowPrice] = useState(false);
  const [vipOpen, setVipOpen] = useState(false);
  const [upOpen, setUpOpen] = useState(false);
  const [hist, setHist] = useStored<I3Hist[]>(`lje90_i3d_hist_${email}`, []);
  const [dropOver, setDropOver] = useState(false);
  const [msg, setMsg] = useState('');
  const apiRef = useRef<I3Api | null>(null);
  const filePick = useRef<HTMLInputElement | null>(null);
  const busyRef = useRef(false);
  const examples = useMemo(() => I3_EXAMPLES.map((n, i) => ({ name: n, canvas: drawExample(i, 512), thumb: drawExample(i, 120).toDataURL() })), []);

  const cur = results[active] ?? null;
  const group = useMemo(() => (cur && phase === 'ready' ? makeI3Group(cur) : null), [cur, phase]);
  const busy = phase === 'upload' || phase === 'build';
  const base = fileSlug(modelName) || fileSlug(cur?.name ?? '') || DEFAULT_FILE_NAME;

  useEffect(() => {
    if (cur) setModelName(fileSlug(cur.name));
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addFiles(files: File[]) {
    const imgs = files.filter((f) => f.type.startsWith('image/')).slice(0, batch ? 4 : 1);
    if (!imgs.length) {
      setErr('File harus berupa gambar (PNG / JPG / WEBP).');
      return;
    }
    setErr('');
    try {
      const out = [];
      for (const f of imgs) {
        const img = await loadImage(f);
        const t = document.createElement('canvas');
        t.width = 96;
        t.height = Math.max(24, Math.round((96 * img.naturalHeight) / img.naturalWidth));
        t.getContext('2d')!.drawImage(img, 0, 0, t.width, t.height);
        out.push({ name: f.name.replace(/\.[^.]+$/, ''), src: img as HTMLImageElement, thumb: t.toDataURL() });
      }
      setQueue(batch ? [...queue, ...out].slice(0, 4) : out);
      setPhase('idle');
      setResults([]);
    } catch {
      setErr('Gambar tidak bisa dibaca. Coba file lain.');
    }
  }

  function pickExample(i: number) {
    const ex = examples[i];
    void generate([{ name: ex.name, src: ex.canvas, thumb: ex.thumb }]);
  }

  async function generate(items = queue) {
    if (busyRef.current || !items.length) return;
    if (!isVip && i3Used(email) >= I3_FREE) {
      setLockPop(true);
      return;
    }
    busyRef.current = true;
    setSection('image');
    setErr('');
    setMsg('');
    setResults([]);
    setActive(0);
    const made: I3Result[] = [];
    try {
      for (const it of items) {
        if (!isVip && i3Used(email) >= I3_FREE) {
          setLockPop(true);
          break;
        }
        setPhase('upload');
        setPct(0);
        setQueue(items.length === 1 ? [it] : items);
        await new Promise((r) => setTimeout(r, 700));
        setPhase('build');
        const r = await buildI3(it.src, it.name, opts, (p) => setPct(p));
        made.push(r);
        if (!isVip) i3Claim(email);
        setHist([{ name: it.name, at: Date.now(), project, model: opts.model }, ...hist].slice(0, 30));
      }
      if (made.length) {
        setResults(made);
        setActive(0);
        setPhase('ready');
      } else setPhase('idle');
    } catch {
      setErr('Gagal membuat model 3D. Coba gambar lain atau turunkan Mesh Quality.');
      setPhase('idle');
    } finally {
      busyRef.current = false;
    }
  }

  function genText() {
    const c = textToCanvas(text, font, textColor);
    void generate([{ name: text.trim() || 'Teks', src: c, thumb: c.toDataURL() }]);
  }

  function sendToImage(c: HTMLCanvasElement, name: string) {
    setQueue([{ name, src: c, thumb: c.toDataURL() }]);
    setResults([]);
    setPhase('idle');
    setSection('image');
  }

  async function dlRbxm() {
    if (!cur) return;
    const { xml, parts } = buildRbxm(cur, base);
    downloadText(`${base}.rbxm`, xml, 'application/octet-stream');
    setMsg(`${parts} Part dibuat. File: ${FILE_PREFIX}_${base}.rbxm`);
  }
  async function dlPng() {
    const b = await apiRef.current?.snapshot();
    if (b) downloadBlob(`${base}.png`, b);
  }
  async function dlGlb() {
    const b = await apiRef.current?.exportGlb();
    if (b) downloadBlob(`${base}.glb`, b);
    else setErr('Export GLB gagal.');
  }
  function dlObj() {
    const s = apiRef.current?.exportObj();
    if (s) downloadText(`${base}.obj`, s, 'text/plain');
    else setErr('Export OBJ gagal.');
  }

  const noImage = section === 'image' ? queue.length === 0 : !text.trim();
  const profileName = email.split('@')[0];
  const cardBox = 'rounded-2xl border border-white/10 bg-white/[0.03]';

  /* ---------- sidebar ---------- */
  const sidebar = (
    <aside className={`${cardBox} flex shrink-0 flex-col gap-3 p-3 lg:min-h-[640px] ${collapsed ? 'lg:w-[68px]' : 'lg:w-[240px]'} w-full transition-[width]`}>
      <div className="flex items-start justify-between gap-2">
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-base font-black tracking-wide text-white">LJE90<span className="text-brand-light">STUDIO</span></p>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Ready to Create</p>
            <p className={`mt-1 text-xs font-bold ${isVip ? 'text-brand-light' : left > 0 ? 'text-slate-200' : 'text-red-300'}`}>{statusText}</p>
          </div>
        )}
        <button type="button" onClick={() => setCollapsed((v) => !v)} className="hidden rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white lg:block" title="Collapse sidebar">
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>
      <nav className="flex flex-wrap gap-1.5 lg:flex-col lg:flex-nowrap">
        {I3_MENU.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setSection(m.id)}
            title={m.label}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${section === m.id ? 'bg-brand/25 text-white ring-1 ring-brand-light/60' : 'text-slate-400 hover:bg-white/5 hover:text-white'} ${collapsed ? 'lg:justify-center' : ''}`}
          >
            {m.icon}
            <span className={collapsed ? 'lg:hidden' : ''}>{m.label}</span>
          </button>
        ))}
      </nav>
      {!isVip && (
        <button type="button" onClick={() => setVipOpen(true)} className={`btn btn-primary flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black ${collapsed ? 'lg:px-0' : ''}`}>
          <Crown size={15} />
          <span className={collapsed ? 'lg:hidden' : ''}>Unlock Tools / BELI VIP</span>
        </button>
      )}
      <div className={`mt-auto flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 ${collapsed ? 'lg:justify-center' : ''}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-black uppercase text-white">{profileName.charAt(0) || '?'}</span>
        <div className={`min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
          <p className="truncate text-sm font-bold text-white">{profileName}</p>
          <p className="truncate text-[11px] text-slate-500">{email}</p>
        </div>
      </div>
    </aside>
  );

  /* ---------- tengah ---------- */
  const steps = ['UPLOADING GAMBAR', 'MEMBUAT MODEL 3D', 'READY'];
  const si = phase === 'upload' ? 0 : phase === 'build' ? 1 : phase === 'ready' ? 2 : -1;
  const first = queue[0];

  const center = (
    <section className={`${cardBox} min-w-0 p-4 sm:p-5`}>
      <style>{'@keyframes i3spin{from{transform:perspective(700px) rotateY(0deg)}to{transform:perspective(700px) rotateY(360deg)}}'}</style>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
        <span className="text-sm font-bold text-slate-300">{project}</span>
        <select value={project} onChange={(e) => setProject(e.target.value)} className="rounded-lg border border-white/10 bg-ink px-2 py-1 text-xs font-semibold text-slate-200" aria-label="Pilih project">
          {projects.map((p) => <option key={p}>{p}</option>)}
        </select>
        {newProj === null ? (
          <button type="button" onClick={() => setNewProj('')} className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white" title="Project baru"><Plus size={14} /></button>
        ) : (
          <span className="flex items-center gap-1">
            <input value={newProj} onChange={(e) => setNewProj(e.target.value)} placeholder="Nama project" className="w-32 rounded-lg border border-white/10 bg-ink px-2 py-1 text-xs text-white" />
            <Btn small onClick={() => { const n = newProj.trim().slice(0, 30); if (n && !projects.includes(n)) { setProjects([...projects, n]); setProject(n); } setNewProj(null); }}>OK</Btn>
          </span>
        )}
      </div>

      {phase !== 'idle' && (
        <div className="mb-4 grid grid-cols-3 gap-2">
          {steps.map((s, i) => (
            <div key={s} className={`rounded-xl border px-2 py-2 text-center text-[11px] font-black tracking-wider ${i < si || (i === si && phase === 'ready') ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300' : i === si ? 'border-brand-light bg-brand/20 text-white' : 'border-white/10 text-slate-500'}`}>
              {i < si || (i === si && phase === 'ready') ? '✓ ' : `${i + 1}. `}{s}
            </div>
          ))}
        </div>
      )}

      {phase === 'ready' && group ? (
        <div>
          <I3Viewer group={group} auto={auto} apiRef={apiRef} />
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Btn small variant={auto ? 'primary' : 'ghost'} icon={<RotateCw size={13} />} onClick={() => setAuto((v) => !v)}>PUTAR OTOMATIS: {auto ? 'ON' : 'OFF'}</Btn>
            <Btn small variant="ghost" onClick={() => apiRef.current?.view('reset')}>RESET VIEW</Btn>
            <Btn small variant="ghost" icon={<Eye size={13} />} onClick={() => apiRef.current?.view('front')}>DEPAN</Btn>
            <Btn small variant="ghost" icon={<Eye size={13} />} onClick={() => apiRef.current?.view('back')}>BELAKANG</Btn>
            <Btn small variant="ghost" icon={<Eye size={13} />} onClick={() => apiRef.current?.view('top')}>ATAS</Btn>
          </div>
          <p className="mt-2 text-center text-xs text-slate-500">Drag / swipe untuk memutar 360°, scroll / cubit 2 jari untuk zoom.</p>

          {results.length > 1 && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {results.map((r, i) => (
                <button key={r.id} type="button" onClick={() => setActive(i)} className={`overflow-hidden rounded-lg border ${i === active ? 'border-brand-light' : 'border-white/10'}`} title={r.name}>
                  <img src={r.thumb} alt={r.name} className="h-12 w-12 object-cover" />
                </button>
              ))}
            </div>
          )}

          <div className="mx-auto mt-5 max-w-xl space-y-3">
            <Field label="Nama Model" hint={`File: ${FILE_PREFIX}_${base}.rbxm`}>
              <TI value={modelName} onChange={setModelName} placeholder={DEFAULT_FILE_NAME} />
            </Field>
            <button type="button" onClick={() => void dlRbxm()} className="btn btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-black">
              <Download size={18} />DOWNLOAD MODEL 3D (.rbxm)
            </button>
            <div className="grid gap-2 sm:grid-cols-2">
              <Btn variant="ghost" icon={<Upload size={15} />} onClick={() => setUpOpen(true)}>UPLOAD KE ROBLOX SAYA</Btn>
              <Btn variant="ghost" icon={<Download size={15} />} onClick={() => void dlPng()}>DOWNLOAD PREVIEW (.png)</Btn>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Btn variant="ghost" icon={<Download size={15} />} onClick={() => void dlGlb()}>DOWNLOAD .GLB</Btn>
              <Btn variant="ghost" icon={<Download size={15} />} onClick={dlObj}>DOWNLOAD .OBJ</Btn>
            </div>
            {msg && <Notice kind="ok">{msg}</Notice>}
            <p className="text-center text-sm font-semibold text-slate-300">Model 3D ini dari gambar kamu. Cek lagi di Roblox Studio.</p>
            <p className="text-center text-[11px] leading-relaxed text-slate-500">
              File .rbxm berisi Part berwarna (format XML) dan bisa di-drag ke Roblox Studio. Kalau Studio menolak, ganti ekstensinya jadi .rbxmx.
            </p>
          </div>
        </div>
      ) : busy && first ? (
        <div className="flex flex-col items-center py-4">
          <div className="flex h-[300px] w-full items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-ink">
            <img
              src={first.thumb}
              alt={first.name}
              className="max-h-[260px] max-w-[260px] rounded-lg object-contain"
              style={{ imageRendering: 'auto', width: 260, animation: phase === 'build' ? 'i3spin 2.2s linear infinite' : undefined }}
            />
          </div>
          <p className="mt-4 text-sm font-black tracking-widest text-white">{phase === 'upload' ? 'UPLOADING GAMBAR' : `MEMBUAT MODEL 3D ${pct}%`}</p>
          <div className="mt-2 h-2.5 w-full max-w-md overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-light transition-all" style={{ width: `${phase === 'upload' ? 8 : pct}%` }} />
          </div>
        </div>
      ) : (
        <div>
          <div
            onDragOver={(e) => { e.preventDefault(); setDropOver(true); }}
            onDragLeave={() => setDropOver(false)}
            onDrop={(e) => { e.preventDefault(); setDropOver(false); if (section === 'image') void addFiles(Array.from(e.dataTransfer.files)); }}
            className={`flex min-h-[260px] flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${dropOver ? 'border-brand-light bg-brand/10' : 'border-white/15 bg-ink/60'}`}
          >
            {first && section === 'image' ? (
              <>
                <img src={first.thumb} alt={first.name} className="max-h-[200px] rounded-lg object-contain" style={{ width: 200 }} />
                <p className="mt-3 text-sm font-semibold text-slate-200">{first.name}</p>
                <p className="text-xs text-slate-500">Siap. Klik "Generate 3D Model" di panel kanan.</p>
              </>
            ) : (
              <>
                <Box size={40} className="text-brand-light" />
                <p className="mt-3 text-base font-semibold text-slate-200">Drop an image or try an example!</p>
              </>
            )}
          </div>
          <div className="mt-8 text-center">
            <h2 className="text-2xl font-extrabold text-white sm:text-3xl">Turn Images into 3D Assets</h2>
            <p className="mt-1 text-sm text-slate-400">Professional models in seconds, not hours</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {['Generated in ~60s', 'GLB, FBX, STL, + more', 'Commercial use'].map((t) => (
                <span key={t} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-slate-300">{t}</span>
              ))}
            </div>
            {!isVip && (
              <div className="mt-4">
                <Btn icon={<Crown size={15} />} onClick={() => setVipOpen(true)}>Unlock Tools</Btn>
              </div>
            )}
          </div>
          <div className="mx-auto mt-8 max-w-md">
            <button type="button" onClick={() => pickExample(0)} disabled={busy} className="tool-card flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:border-brand-light/60">
              <img src={examples[0].thumb} alt="Contoh karakter robot" className="h-20 w-20 rounded-xl bg-ink object-contain p-1" />
              <span>
                <span className="block text-sm font-extrabold text-white">Image to 3D Example</span>
                <span className="block text-xs text-slate-400">Klik untuk langsung generate contoh karakter ini.</span>
              </span>
            </button>
          </div>
        </div>
      )}
      {err && <div className="mt-4"><Notice kind="err">{err}</Notice></div>}
    </section>
  );

  /* ---------- kanan ---------- */
  const panel = (
    <aside className={`${cardBox} flex shrink-0 flex-col gap-4 p-4 lg:w-[340px]`}>
      <input ref={filePick} type="file" accept="image/*" multiple={batch} className="hidden" onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) void addFiles(f); }} />
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-lg bg-brand/20 px-3 py-1.5 text-xs font-black tracking-widest text-brand-light">{section === 'text' ? 'TEXT TO 3D' : 'IMAGE TO 3D'}</span>
        {section !== 'text' && (
          <button type="button" onClick={() => { setBatch((v) => !v); setQueue((q) => q.slice(0, 1)); }} className="flex items-center gap-2 text-xs font-bold text-slate-300">
            Batch Mode
            <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition ${batch ? 'bg-brand' : 'bg-white/15'}`}><span className={`h-4 w-4 rounded-full bg-white transition ${batch ? 'translate-x-4' : ''}`} /></span>
          </button>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-500">Model</p>
        <div className="space-y-1.5">
          {([['Prism 3.1', 'Standard'], ['HunYuan 3.1 Pro', 'Detail tinggi'], ['Tripo P2', 'Halus']] as const).map(([m, sub]) => (
            <label key={m} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm transition ${opts.model === m ? 'border-brand-light bg-brand/15' : 'border-white/10 hover:border-white/30'}`}>
              <input type="radio" name="i3model" checked={opts.model === m} onChange={() => setOpts({ ...opts, model: m })} className="accent-[#38BDF8]" />
              <span className="font-semibold text-white">{m}</span>
              <span className="ml-auto text-[11px] text-slate-500">{sub}</span>
            </label>
          ))}
        </div>
      </div>

      {section === 'text' ? (
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Teks</p>
          <TI value={text} onChange={setText} placeholder="Ketik teks (maks 14 huruf)" />
          <Field label="Font"><Sel value={font} onChange={setFont} options={[{ value: 'Impact, Arial Black, sans-serif', label: 'Impact' }, { value: 'Georgia, serif', label: 'Georgia' }, { value: 'Courier New, monospace', label: 'Courier' }, { value: 'Verdana, sans-serif', label: 'Verdana' }]} /></Field>
          <Field label="Warna"><input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent" /></Field>
        </div>
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-extrabold text-white">Upload Image</p>
            <span className="text-[10px] font-black tracking-widest text-brand-light">REQUIRED</span>
          </div>
          <button type="button" onClick={() => filePick.current?.click()} className="w-full rounded-xl border-2 border-dashed border-white/15 bg-ink/60 p-4 text-center transition hover:border-brand-light">
            {queue.length ? (
              <span className="flex flex-wrap justify-center gap-2">
                {queue.map((q, i) => <img key={i} src={q.thumb} alt={q.name} className="h-16 w-16 rounded-lg bg-white/5 object-contain" />)}
              </span>
            ) : (
              <>
                <Upload size={22} className="mx-auto text-brand-light" />
                <span className="mt-1 block text-sm font-bold text-white">Upload an image</span>
                <span className="block text-xs text-slate-400">Drop an image or click to upload</span>
              </>
            )}
          </button>
          <p className="mt-2 text-[11px] text-slate-500">Pro Tip: Use your front image for better results (objek jelas di latar polos / PNG transparan).</p>
          <p className="mt-3 text-xs font-semibold text-slate-400">{queue.length ? 'Atau coba contoh ini:' : 'No Image. Try one of these'}</p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {examples.map((ex, i) => (
              <button key={ex.name} type="button" disabled={busy} onClick={() => { setQueue([{ name: ex.name, src: ex.canvas, thumb: ex.thumb }]); setResults([]); setPhase('idle'); setSection('image'); void i; }} title={ex.name} className="overflow-hidden rounded-lg border border-white/10 bg-ink p-1 transition hover:border-brand-light disabled:opacity-40">
                <img src={ex.thumb} alt={ex.name} className="aspect-square w-full object-contain" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3 border-t border-white/10 pt-4">
        <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-slate-200">
          Use Prism 3.1 (Multi-view)
          <input type="checkbox" checked={opts.multiView} onChange={(e) => setOpts({ ...opts, multiView: e.target.checked })} className="h-4 w-4 accent-[#2563EB]" />
        </label>
        <Field label="Model Version"><Sel value="3.1" onChange={() => undefined} options={['3.1']} /></Field>
        <div><p className="mb-1.5 text-sm font-semibold text-slate-200">Texture Quality</p><Radio3 value={opts.texQ} onChange={(v) => setOpts({ ...opts, texQ: v })} options={['Fast', 'Standard', 'Ultra', 'Max']} /></div>
        <div><p className="mb-1.5 text-sm font-semibold text-slate-200">Mesh Quality</p><Radio3 value={opts.meshQ} onChange={(v) => setOpts({ ...opts, meshQ: v })} options={['Standard', 'Ultra', 'Max']} /></div>
        <div><p className="mb-1.5 text-sm font-semibold text-slate-200">Material Type</p><Radio3 value={opts.material} onChange={(v) => setOpts({ ...opts, material: v })} options={['Shaded', 'PBR']} /></div>
        <div><p className="mb-1.5 text-sm font-semibold text-slate-200">Texture Model</p><Radio3 value={opts.texModel} onChange={(v) => setOpts({ ...opts, texModel: v })} options={['Standard', 'Latest (experimental)']} /></div>
        <div><p className="mb-1.5 text-sm font-semibold text-slate-200">Lighting in Textures</p><Radio3 value={opts.light} onChange={(v) => setOpts({ ...opts, light: v })} options={['Remove shadows', 'Keep photo lighting']} /></div>
      </div>

      <div className="mt-auto">
        <button
          type="button"
          disabled={noImage || busy}
          onClick={() => (section === 'text' ? genText() : void generate())}
          className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-black transition ${noImage || busy ? 'cursor-not-allowed bg-white/10 text-slate-500' : 'btn btn-primary'}`}
        >
          {busy ? <Loader2 size={17} className="animate-spin" /> : <Wand2 size={17} />}
          Generate 3D Model
        </button>
        <p className={`mt-2 text-center text-xs font-bold ${isVip ? 'text-brand-light' : left > 0 ? 'text-slate-300' : 'text-red-300'}`}>{genSub}</p>
      </div>
    </aside>
  );

  /* ---------- bagian lain ---------- */
  const dashboard = (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Status" value={statusText} />
        <Stat label="Model dibuat" value={String(hist.length)} />
        <Stat label="Project" value={String(projects.length)} />
      </div>
      <Card title="Riwayat">
        {hist.length === 0 ? (
          <p className="text-sm text-slate-400">Belum ada model. Buka Image to 3D untuk mulai.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {hist.map((h, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="font-semibold text-white">{h.name}</span>
                <span className="text-xs text-slate-500">{h.project} • {h.model} • {new Date(h.at).toLocaleString('id-ID')}</span>
              </li>
            ))}
          </ul>
        )}
        {hist.length > 0 && <div className="mt-3"><Btn small variant="ghost" icon={<Trash2 size={13} />} onClick={() => setHist([])}>Hapus Riwayat</Btn></div>}
      </Card>
    </div>
  );

  const templates = (
    <Card title="Templates">
      <p className="mb-4 text-sm text-slate-400">Pilih contoh lalu atur setting di Image to 3D. Setiap generate memakai 1 jatah.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {examples.map((ex) => (
          <button key={ex.name} type="button" onClick={() => sendToImage(ex.canvas, ex.name)} className="tool-card rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-center transition hover:border-brand-light/60">
            <img src={ex.thumb} alt={ex.name} className="mx-auto aspect-square w-full max-w-[120px] object-contain" />
            <span className="mt-2 block text-sm font-bold text-white">{ex.name}</span>
          </button>
        ))}
      </div>
    </Card>
  );

  const full = section === 'dashboard' ? dashboard : section === 'templates' ? templates : section === 'studio' ? <ImageStudioSection onSend={sendToImage} /> : section === 'texgen' ? <TextureGenSection onSend={sendToImage} /> : section === 'painter' ? <TexturePainterSection /> : null;

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-[1500px] px-3 py-6 sm:px-4">
        <button onClick={onBack} className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white">
          <ArrowLeft size={16} />
          Kembali ke Tools
        </button>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          {sidebar}
          {full ? <div className="min-w-0 flex-1">{full}</div> : (
            <>
              <div className="min-w-0 flex-1">{center}</div>
              {panel}
            </>
          )}
        </div>
      </div>

      {lockPop && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm" onClick={() => setLockPop(false)}>
          <div className="w-full max-w-md rounded-2xl border border-brand-light/40 bg-[#0b1020] p-7 text-center shadow-2xl shadow-brand/30" onClick={(e) => e.stopPropagation()}>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/20 text-brand-light"><Lock size={26} /></span>
            <h2 className="mt-4 text-xl font-extrabold text-white">Jatah Gratis Kamu Habis!</h2>
            <p className="mt-1 text-sm text-slate-300">Sisa 0x. Upgrade ke VIP untuk pemakaian tanpa batas.</p>
            <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm font-bold text-brand-light">
              {resetMs > 0 ? `Reset lagi dalam ${fmtClock(resetMs)}` : 'Jatah sudah di-reset. Tutup popup lalu generate lagi.'}
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <Btn onClick={() => { setLockPop(false); setVipOpen(true); }}>BELI VIP</Btn>
              <Btn variant="ghost" onClick={() => setShowPrice((v) => !v)}>LIHAT HARGA VIP</Btn>
            </div>
            {showPrice && (
              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left text-sm text-slate-300">
                Harga VIP ditentukan admin. Hubungi admin di Discord (ID):
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-brand-light">{ADMIN_DISCORD_ID}</span>
                  <CopyBtn text={ADMIN_DISCORD_ID} small />
                </div>
              </div>
            )}
            <button onClick={() => setLockPop(false)} className="mt-5 text-sm font-semibold text-slate-400 hover:text-white">Tutup</button>
          </div>
        </div>
      )}
      {vipOpen && user && <VipModal toolName="Image to 3D" email={user.email} onClose={() => setVipOpen(false)} onUnlocked={() => setVipOpen(false)} />}
      {upOpen && cur && <I3UploadModal base={base} onClose={() => setUpOpen(false)} onGlb={() => void dlGlb()} />}
    </div>
  );
}

function I3UploadModal({ base, onClose, onGlb }: { base: string; onClose: () => void; onGlb: () => void }) {
  const [key, setKey] = useState('');
  const [uid, setUid] = useState('');
  const [title, setTitle] = useState(base);
  const uidOk = /^\d{1,20}$/.test(uid.trim());
  const file = brandName(`${base}.glb`);
  const cmd = `curl --location 'https://apis.roblox.com/assets/v1/assets' \\\n  --header 'x-api-key: ${key.trim() || 'API_KEY_KAMU'}' \\\n  --form 'request={"assetType":"Model","displayName":${JSON.stringify(title.trim().slice(0, 50) || base)},"description":"Dibuat dengan LJE90STUDIO","creationContext":{"creator":{"userId":"${uidOk ? uid.trim() : 'USER_ID_KAMU'}"}}};type=application/json' \\\n  --form 'fileContent=@"${file}";type=model/gltf-binary'`;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 px-4 py-6 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-brand-light/40 bg-[#0b1020] p-6 shadow-2xl shadow-brand/30" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-extrabold text-white">Upload ke Roblox Saya</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Tutup"><X size={18} /></button>
        </div>
        <p className="mt-2 text-sm text-slate-400">
          Browser tidak bisa memanggil Roblox Open Cloud langsung (diblokir CORS). Isi data di bawah, lalu jalankan perintah yang dibuat di komputer kamu. API Key hanya ada di halaman ini, tidak dikirim atau disimpan.
        </p>
        <div className="mt-4 space-y-3">
          <Field label="API Key (izin Assets: Read + Write)"><TI type="password" value={key} onChange={setKey} placeholder="API key Open Cloud" /></Field>
          <Field label="Username / User ID" hint={uid && !uidOk ? 'Open Cloud butuh User ID angka. Cari angka di URL profil roblox.com/users/<angka>.' : undefined}><TI value={uid} onChange={setUid} placeholder="User ID (angka)" /></Field>
          <Field label="Nama Aset"><TI value={title} onChange={setTitle} /></Field>
        </div>
        <div className="mt-4 rounded-xl border border-white/10 bg-ink p-3">
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">Langkah</p>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-300">
            <li>Download <button type="button" onClick={onGlb} className="font-bold text-brand-light hover:text-white">{file}</button> (Open Cloud menerima .glb / .fbx).</li>
            <li>Jalankan perintah ini di folder tempat file tersimpan.</li>
            <li>Atau lebih mudah: drag file ke Roblox Studio, lalu klik kanan → Save to Roblox.</li>
          </ol>
          <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-2 text-[11px] text-slate-200">{cmd}</pre>
          <div className="mt-2"><CopyBtn text={cmd} label="Copy Perintah" small /></div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
 *  REGISTRY TOOL & SHELL
 * ===================================================================== */

const REGISTRY: Record<string, (p: TP) => JSX.Element> = {
  'AI Assistant': AiAssistantTool,
  'Lua Editor': LuaEditorTool,
  'Lua Cleaner': LuaCleanerTool,
  'GUI Builder': GuiBuilderTool,
  'Script Sync': ScriptSyncTool,
  'RBXL Analyzer': AnalyzerTool,
  'Kelola ID Asset': AssetManagerTool,
  'Ganti ID di Script': ReplaceIdTool,
  'UDim2 Converter': Udim2Tool,
  'Animation Maker': AnimationMakerHub,
  'Image to 3D': ImageTo3DTool,
  'Anim Maker': AnimMakerTool,
  'Anim Smooth': AnimSmoothTool,
  'Anim Converter': AnimConverterTool,
  'OBJ Inspector': ObjInspectorTool,
  'Skybox Converter': SkyboxTool,
  'Sprite Sheet': SpriteSheetTool,
  'Material Generator': MaterialTool,
  'Upscale Image': UpscaleTool,
  'Color Palette': ColorPaletteTool,
  'Font Preview': FontPreviewTool,
  'Roblox Music Approved': MusicTool,
  'Audio Alter': AudioAlterTool,
  'Image Uploader': ImageUploaderTool,
  'Audio Uploader': AudioUploaderTool,
  '3D Model Uploader': ModelUploaderTool,
  'Asset Permission': AssetPermissionTool,
  'Audio Backup & Sync': AudioBackupTool,
  'Animation Re-Uploader': AnimReuploaderTool,
  'Dev Product': DevProductTool,
  'Badge Builder': BadgeBuilderTool,
  'UGC Converter': UgcConverterTool,
  'DataStore Manager': DataStoreTool,
  'Kalkulator Robux': RobuxCalcTool,
  'Roblox Lookup': LookupTool,
  'Server Status': ServerStatusTool,
  'Bio Link': BioLinkTool,
  'Discord Channel Styler': DiscordStylerTool,
  'Plugin & Exe': PluginTool,
  'TC Mobile': MobileTool,
};

/** Nama tool dari id halaman (cocok dengan cara ToolsPage membentuk `tool-...`). */
function toolNameFromPage(page: string): string | null {
  if (!page.startsWith('tool-')) return null;
  for (const c of TOOL_CATEGORIES) {
    for (const t of c.tools) {
      const target = t.route === 'soon' ? slugify(t.name) : t.route;
      if (`tool-${target}` === page) return t.name;
    }
  }
  return null;
}

type ShellPage = PageId | 'owner';

function Shell() {
  const [page, setPage] = useState<ShellPage>('home');
  const [vipGate, setVipGate] = useState<string | null>(null);
  const { user } = useAuth();
  const vipMap = useDb<Record<string, Entitlement>>(KEYS.vip, {});
  const disabled = useDb<string[]>(KEYS.disabled, []);

  const role = user?.app_metadata?.role;
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin';
  const hasVip = isOwner || !!activeEntitlement(vipMap, user?.email);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);

  // Keluar dari halaman owner/admin kalau haknya hilang.
  useEffect(() => {
    if (page === 'owner' && !isOwner) setPage('home');
    if (page === 'admin' && !(isOwner || isAdmin)) setPage('home');
  }, [page, isOwner, isAdmin]);

  function navigate(next: ShellPage) {
    const needsLogin = next === 'tools' || next === 'admin' || next === 'owner' || next.startsWith('tool-');
    if (needsLogin && !user) {
      setPage('auth');
      return;
    }
    const name = toolNameFromPage(next);
    if (name && VIP_TOOLS.includes(name) && !hasVip) {
      setVipGate(name);
      return;
    }
    setPage(next);
  }

  function renderTool(name: string) {
    if (disabled.includes(name) && !isOwner) {
      return (
        <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 text-center">
          <h1 className="text-3xl font-extrabold text-white">{name}</h1>
          <p className="mt-2 max-w-sm text-sm text-slate-400">Tool ini sedang dinonaktifkan oleh Owner. Coba lagi nanti.</p>
          <button onClick={() => setPage('tools')} className="btn btn-ghost mt-8 flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold">
            <ArrowLeft size={16} />
            Kembali ke Tools
          </button>
        </div>
      );
    }
    const back = () => setPage('tools');
    if (VIP_TOOLS.includes(name)) {
      if (!hasVip) {
        return (
          <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 text-center">
            <Crown size={40} className="text-brand-light" />
            <h1 className="mt-4 text-2xl font-extrabold text-white">Khusus VIP - Hubungi Admin</h1>
            <button onClick={() => setVipGate(name)} className="btn btn-primary mt-6 rounded-xl px-6 py-3 text-sm font-bold">Masukkan Kode VIP</button>
          </div>
        );
      }
      if (name === 'Animation ID Manager') return <AnimIdManagerTool onBack={back} email={user?.email ?? ''} isOwner={isOwner} />;
    }
    const Tool = REGISTRY[name];
    return Tool ? <Tool onBack={back} /> : <HomePage onNavigate={navigate} />;
  }

  function renderPage() {
    if (page === 'auth' && !user) return <AuthPage onBack={() => setPage('home')} />;
    if (page === 'auth' && user) return <HomePage onNavigate={navigate} />;
    switch (page) {
      case 'tools':
        return <ToolsPage onNavigate={navigate} />;
      case 'store':
        return <StorePage onNavigate={navigate} />;
      case 'supporter':
        return <SupporterPage />;
      case 'admin':
        return isOwner || isAdmin ? <AdminPanelPage onBack={() => setPage('home')} /> : <HomePage onNavigate={navigate} />;
      case 'owner':
        return isOwner ? <OwnerPanelPage onBack={() => setPage('home')} /> : <HomePage onNavigate={navigate} />;
      default: {
        const name = toolNameFromPage(page);
        return name ? renderTool(name) : <HomePage onNavigate={navigate} />;
      }
    }
  }

  return (
    <div className="min-h-screen font-sans text-slate-100 antialiased">
      <SlimeRain />
      <FlowerRain />
      {isOwner && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-brand-light/30 bg-brand/15 px-4 py-2">
          <span className="text-sm font-black uppercase tracking-[0.25em] text-brand-light">OWNER - LJE90</span>
          <button onClick={() => navigate('admin')} className="btn btn-ghost rounded-lg px-4 py-1.5 text-xs font-bold">ADMIN</button>
          <button onClick={() => navigate('owner')} className="btn btn-primary rounded-lg px-4 py-1.5 text-xs font-bold">OWNER PANEL</button>
        </div>
      )}
      <Navbar page={page as PageId} onNavigate={navigate} />
      {renderPage()}
      {vipGate && user && (
        <VipModal
          toolName={vipGate}
          email={user.email}
          onClose={() => setVipGate(null)}
          onUnlocked={() => {
            const target = TOOL_CATEGORIES.flatMap((c) => c.tools).find((t) => t.name === vipGate);
            setVipGate(null);
            if (target) setPage(`tool-${target.route === 'soon' ? slugify(target.name) : target.route}` as PageId);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  if (hash.startsWith('#bio=')) return <BioPublicPage />;
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
