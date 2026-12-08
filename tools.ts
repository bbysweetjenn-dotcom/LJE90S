import type { LucideIcon } from 'lucide-react';
import {
  Sparkles,
  Code2,
  Eraser,
  LayoutTemplate,
  RefreshCw,
  FileSearch,
  FileDown,
  KeyRound,
  Replace,
  Ruler,
  Clapperboard,
  Film,
  Waves,
  Repeat,
  Box,
  Image as ImageIcon,
  Grid,
  Palette,
  Wand2,
  Type,
  Music,
  AudioLines,
  Upload,
  FileUp,
  BoxSelect,
  ShieldCheck,
  Database,
  Hash,
  Search,
  Activity,
  Link2,
  MessageSquare,
  Plug,
  Smartphone,
  Shirt,
  ImagePlus,
} from 'lucide-react';

export type ToolRoute =
  | 'music-approved'
  | 'robux-calculator'
  | 'lua-cleaner'
  | 'color-palette'
  | 'udim2-converter'
  | 'ai-assistant'
  | 'animation-id-manager'
  | 'soon';

export interface Tool {
  name: string;
  icon: LucideIcon;
  route: ToolRoute;
}

export interface ToolCategory {
  title: string;
  tools: Tool[];
}

export const TOOL_CATEGORIES: ToolCategory[] = [
  {
    title: 'CODING',
    tools: [
      { name: 'AI Assistant', icon: Sparkles, route: 'ai-assistant' },
      { name: 'Lua Editor', icon: Code2, route: 'soon' },
      { name: 'Lua Cleaner', icon: Eraser, route: 'lua-cleaner' },
      { name: 'GUI Builder', icon: LayoutTemplate, route: 'soon' },
      { name: 'Script Sync', icon: RefreshCw, route: 'soon' },
      { name: 'RBXL Analyzer', icon: FileSearch, route: 'soon' },
      { name: 'Kelola ID Asset', icon: KeyRound, route: 'soon' },
      { name: 'Ganti ID di Script', icon: Replace, route: 'soon' },
      { name: 'UDim2 Converter', icon: Ruler, route: 'udim2-converter' },
      { name: 'UGC Converter', icon: Shirt, route: 'soon' },
    ],
  },
  {
    title: 'ANIMASI & 3D',
    tools: [
      { name: 'Animation Maker', icon: Clapperboard, route: 'soon' },
      { name: 'Image to 3D', icon: ImagePlus, route: 'soon' },
      { name: 'Anim Maker', icon: Film, route: 'soon' },
      { name: 'Anim Smooth', icon: Waves, route: 'soon' },
      { name: 'Anim Converter', icon: Repeat, route: 'soon' },
      { name: 'OBJ Inspector', icon: Box, route: 'soon' },
    ],
  },
  {
    title: 'GAMBAR & TEKSTUR',
    tools: [
      { name: 'Skybox Converter', icon: ImageIcon, route: 'soon' },
      { name: 'Sprite Sheet', icon: Grid, route: 'soon' },
      { name: 'Material Generator', icon: Wand2, route: 'soon' },
      { name: 'Upscale Image', icon: Wand2, route: 'soon' },
      { name: 'Color Palette', icon: Palette, route: 'color-palette' },
      { name: 'Font Preview', icon: Type, route: 'soon' },
    ],
  },
  {
    title: 'AUDIO',
    tools: [
      { name: 'Roblox Music Approved', icon: Music, route: 'music-approved' },
      { name: 'Audio Alter', icon: AudioLines, route: 'soon' },
    ],
  },
  {
    title: 'UNGGAH KE ROBLOX',
    tools: [
      { name: 'Image Uploader', icon: Upload, route: 'soon' },
      { name: 'Audio Uploader', icon: FileUp, route: 'soon' },
      { name: '3D Model Uploader', icon: BoxSelect, route: 'soon' },
      { name: 'Asset Permission', icon: ShieldCheck, route: 'soon' },
      { name: 'Audio Backup & Sync', icon: Database, route: 'soon' },
      { name: 'Animation Re-Uploader', icon: RefreshCw, route: 'soon' },
      { name: 'Animation ID Manager', icon: FileDown, route: 'animation-id-manager' },
      { name: 'Dev Product', icon: Hash, route: 'soon' },
      { name: 'Badge Builder', icon: ShieldCheck, route: 'soon' },
    ],
  },
  {
    title: 'DATA & GAME',
    tools: [
      { name: 'DataStore Manager', icon: Database, route: 'soon' },
      { name: 'Kalkulator Robux', icon: Hash, route: 'robux-calculator' },
    ],
  },
  {
    title: 'INFO ROBLOX',
    tools: [
      { name: 'Roblox Lookup', icon: Search, route: 'soon' },
      { name: 'Server Status', icon: Activity, route: 'soon' },
    ],
  },
  {
    title: 'SOSIAL',
    tools: [
      { name: 'Bio Link', icon: Link2, route: 'soon' },
      { name: 'Discord Channel Styler', icon: MessageSquare, route: 'soon' },
    ],
  },
  {
    title: 'PLUGIN & EXE',
    tools: [
      { name: 'Plugin & Exe', icon: Plug, route: 'soon' },
      { name: 'TC Mobile', icon: Smartphone, route: 'soon' },
    ],
  },
];
