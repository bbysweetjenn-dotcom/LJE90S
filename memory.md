# Project memory

## Product intent & audience

- Community website for the Roblox group **LJE90 STUDIO** (Vite + React single-project web app), content in **Indonesian**.
- Core features:
  - Homepage: hero with 3D logo (PNG transparent, no box/frame) above the title; hero heading is **“LJE90STUDIO”** (user replaced the earlier “Beyond Limits” tagline; glow follows image shape, no shadow box).
  - Tools menu (~35+ tool pages); only **5 fully functional**, rest are “Segera Hadir” placeholders (intentional):
    - **Robux Calculator**, **Lua Cleaner**, **Color Palette**, **UDim2 Converter** — pure client-side.
    - **Music Approved**: private MP3 upload (max 10 MB, MP3 only), per-user track list, Web Audio API playback with speed (0.5x–2x) and amplification (0–3x).
    - **AI Assistant**: Indonesian chat, built-in Roblox knowledge base via Supabase Edge Function.
- **Login required for ALL tools**; unauthenticated users redirected to MASUK page.
- **Animation ID Manager** (implemented): for user's own assets — pool of min 25 animation IDs, generates/downloads Lua file or replaces IDs in user's Roblox Studio scripts; limit 25 uses per cycle, 12-hour server-enforced reset; **VIP/Premium only**.
- Planned **paid tiers**: VIP Rp25.000 / 10 days; Premium Rp100.000 / 3 months.
- Tool to swap other players' animation IDs directly — **declined as exploit/cheat**.

## Brand personality & voice

- Energetic, modern, aspirational; Indonesian copy.
- AI assistant styled as a helpful Roblox-knowledgeable guide.

## Visual design & UX direction

- Colors: **white / blue / black** — dark hero sections, bold typography, white content surfaces, blue accents.
- Hero uses the 3D logo PNG with **transparency preserved** (no containing box/shadow card); glow effect follows image contours instead.
- Shared navbar with brand; Tools menu rendered after login.
- Chat UX: message list + input + quick-suggestion chips.
- Responsive, production-quality layouts per `.bolt/prompt` aesthetic guidance (not restated).

## Decisions, constraints & rationale

- One project, client-side routing in a single App shell; MASUK page for sign up/sign in (password min 6 chars).
- Audio manipulation client-side via Web Audio API; MP3s in **private** Supabase storage (owner-only access).
- AI Assistant runs as Supabase Edge Function with built-in knowledge base fallback; auto-upgrades to LLM if a provider key is added.
- VIP/Premium entitlement enforced server-side; until payment connects, access stays locked unless entitlement granted via admin.
- Supabase table grants locked down: anon grants removed so only authenticated users can read their own data.
- Declined exploit workflows; only legitimate own-asset animation tools built.
- Stack per `.bolt/prompt`: React + Tailwind, lucide-react icons, `@/` path alias; no extra UI/icon packages.

## Open questions & assumptions

- No AI provider key configured yet — assistant limited to built-in knowledge base.
- Stripe not yet connected; VIP/Premium gating and payment flow unimplemented.
- Source of the 25 animation IDs (user-provided vs. curated) unclear.
- End-to-end flows (signup → login → MP3 upload; entitlement grant → Animation ID Manager access; 12-hour cooldown reset) untested.