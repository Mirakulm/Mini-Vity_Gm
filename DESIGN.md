---
name: Pastel Stormblade RPG UI
project: 蒼嵐物語 3D (Mirakulm/Mini-Vity_Gm)
platform: WebGL2 Three.js 2.5D/3D ARPG (Desktop + Mobile Portrait/Landscape)
theme: Sunlit Porcelain Glass & Burnished Gold Filigree
density: 5
variance: 4
motion: 6
colors:
  surface-glass: "rgba(255, 252, 245, 0.84)"
  surface-glass-strong: "rgba(255, 253, 249, 0.94)"
  surface-modal: "rgba(255, 252, 246, 0.97)"
  surface-tinted-sky: "#F0F8FE"
  surface-champagne: "#FBF3DF"
  surface-scrim: "rgba(15, 29, 46, 0.50)"
  ink-primary: "#172536"
  ink-secondary: "#46586D"
  ink-muted: "#64748B"
  accent-cerulean: "#0B89C7"
  accent-sky: "#4CC3F7"
  trim-gold: "#C6922B"
  trim-gold-soft: "#E7C980"
  trim-gold-border: "rgba(198, 146, 43, 0.38)"
  hp-emerald-start: "#14964B"
  hp-emerald-end: "#3ED282"
  hp-trail: "rgba(254, 240, 138, 0.85)"
  sp-azure-start: "#0274B8"
  sp-azure-end: "#45C3F9"
  exp-amber-start: "#D49312"
  exp-amber-end: "#F7D35B"
  exp-astral-start: "#4766E5"
  exp-astral-end: "#82A3FF"
  boss-crimson-start: "#BE1E56"
  boss-amethyst-end: "#8437D6"
  safe-emerald-bg: "rgba(209, 250, 229, 0.92)"
  safe-emerald-ink: "#065F46"
  elem-wind: "#0D9488"
  elem-fire: "#C2410C"
  elem-water: "#1D4ED8"
  elem-thunder: "#7E22CE"
typography:
  display: "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
  body: "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
  numeric: "tabular-nums"
radius:
  card-hud: "14px"
  card-title: "24px"
  modal: "20px"
  pill: "999px"
---

# Design System: 蒼嵐物語 3D｜Pastel Stormblade

> **Purpose:** Single source of truth for both in-repo CSS tokens (`src/styles/tokens.css`) and external **Google Stitch** screen exploration (`Settings → Design System → Import DESIGN.md`). All generated or refactored screens must preserve wide visibility of the live sunlit Three.js 3D world behind translucent porcelain-glass UI chrome.

## 1. Visual Theme & Atmosphere

Sunlit, healing pastel-fantasy action RPG inspired by classic Ragnarok Online charm paired with modern porcelain-and-gold craftsmanship. Think **warm ivory ceramic medallions inlaid with whisper-thin burnished gold wire**, floating lightly above emerald highland meadows, cerulean skies, and drifting sakura petals.

- **Density:** Balanced HUD (`5/10`) — compact peripheral clusters around the viewport edges so the center 65%+ stays open for 3D combat sightlines.
- **Variance:** Disciplined asymmetric periphery (`4/10`) — status plate anchored top-left, minimap & collapsible drawer top-right, quest/party drawer mid-left, floating joystick lower-left, dual-row circular skill wheel lower-right.
- **Motion:** Tactile spring physics (`6/10`) — instant press compression, delayed liquid HP damage trails, subtle golden cooldown-ready pulses, and gentle upward modal entrances.

## 2. Color Palette & Roles

### Surfaces & Ink (Light-Card First)
- **Porcelain Glass (`rgba(255, 252, 245, 0.84)`)** — Primary HUD panel surface with soft `10px` backdrop blur so 3D scenery tints softly through without hurting text contrast.
- **Heirloom Ivory (`rgba(255, 252, 246, 0.97)`)** — Modal windows and dense data views (skill tree, 259-mob codex, 42-zone world map) where reading clarity beats transparency.
- **Storm Slate Ink (`#172536`)** — Primary text on all light surfaces (never pure black `#000000`). Guarantees sharp legibility on sunlit glass.
- **Mist Slate (`#46586D`)** — Secondary labels, metadata, hotkey hints, and stat descriptions.
- **Deep Harbor Scrim (`rgba(15, 29, 46, 0.50)`)** — Modal backdrop dim behind dialogs and dark-pill contextual world prompts.

### Primary Accent & Heritage Trim
- **Cerulean Storm (`#0B89C7`) → Sky Glow (`#4CC3F7`)** — Single primary action accent for Start CTA, main Attack disc, active navigation tabs, and level badges.
- **Burnished Gold (`#C6922B`) / Whisper Gold Hairline (`rgba(198, 146, 43, 0.38)`)** — Secondary ornamental trim used for card double-bevel outlines, corner diamonds, star cores, reward tags, and quest-ready highlights.

### Status Vials & Elements
- **Meadow Emerald (`#14964B` → `#3ED282`)** — Player HP bar fill, backed by a **Pale Amber-Cream Damage Trail (`rgba(254, 240, 138, 0.85)`)** that lingers briefly after hits.
- **Crystal Mana Azure (`#0274B8` → `#45C3F9`)** — Player SP bar fill.
- **Amber Base EXP (`#D49312` → `#F7D35B`) & Astral Job EXP (`#4766E5` → `#82A3FF`)** — Flush bottom dual progress lines.
- **MVP Crimson-Amethyst (`#BE1E56` → `#8437D6`)** — Top-center regional Boss HP bar.
- **Safe Camp Mint (`#065F46` ink on `rgba(209, 250, 229, 0.92)` pill)** — High-contrast safe-zone indicator inside light status headers.
- **Elemental Rims:** Wind Teal (`#0D9488`), Fire Amber-Rust (`#C2410C`), Water Cobalt (`#1D4ED8`), Thunder Violet (`#7E22CE`).

## 3. Typography Rules

- **Display & UI Stack:** `'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif` — chosen for crisp Traditional Chinese readability alongside modern Latin headers.
- **Game Logo (`蒼嵐物語`):** Tight display leading (`1.06`), bold weight (`900`), slate-to-cerulean gradient ink with delicate ivory drop lift and tracked English subtitle (`PASTEL STORMBLADE`, `letter-spacing: 0.24em`, Burnished Gold-Slate tone).
- **HUD Numerals:** Always use `font-variant-numeric: tabular-nums` on HP/SP ratios, ATK, Boss HP, skill cooldown seconds, combo counters, gold, and FPS/Draw Call stats so digits never jitter mid-combat.
- **Hierarchy:** Keep micro-labels concise (`8.5px–11px`, weight `800–900`) inside compact HUD plates; modal titles `15px` (`900`); body text `12px–13px` (`600`) with relaxed `1.45` line-height.

## 4. Component Stylings

* **Filigree Glass Panels (`.pastel-panel`):** Softly rounded corners (`14px`), porcelain-glass gradient fill, fine burnished-gold outer hairline (`1px solid rgba(198, 146, 43, 0.36)`), crisp white top inner highlight (`inset 0 1px 0 rgba(255, 255, 255, 0.94)`), and diffused slate-tinted elevation shadow (`0 10px 26px rgba(23, 37, 54, 0.16)`).
* **Title Card (`.title-card`):** Generously rounded heirloom crest frame (`24px`) anchored near the bottom edge so the live 3D highland vista shines above it. Features a subtle gold-gradient top divider and diamond corner pips.
* **Primary CTAs (`.btn-start`, `.npc-primary-btn`, `.ro-attack-disc`):** Pill-shaped or circular, cerulean gradient fill with ivory rim and soft gold outer halo. Tactile `scale(0.94)` depression on press; diagonal light sweep on the Start button.
* **Circular Skill Wheel Discs (`.ro-skill-disc`):** Ceramic-ivory medallions (`56px` desktop / `46–48px` mobile) ringed by element-tinted bezels and subtle top specular glass arcs. Vertically stacked hotkey cap, crisp SVG icon, skill label, and centered bottom `Lv.` pill for zero overlap. Cooldown renders a dark bottom-up scrim with centered `tabular-nums` seconds; transitioning back to ready triggers a brief golden ring pulse.
* **Status Vials (`.bar-track`):** Pill-shaped (`999px`) translucent slate trough with top specular gloss, smooth live fill, and a delayed **trailing damage ghost bar** (`transition: width 0.52s cubic-bezier(0.22, 1, 0.36, 1) 0.16s`).
* **Custom Vector Fantasy Icons (`.ui-ico`):** Cohesive `24×24` stroke + duotone-fill (`0.18`–`0.24` opacity) geometric fantasy SVG icons (`src/ui/icons.ts`) inherited via `currentColor`. Replaces raw OS emojis across HUD buttons, tabs, skill discs, potions, codex filters, and world map markers.
* **Modals (`.modal-window`):** Generously rounded (`20px`) ivory sheets with sky-to-champagne header band, gold bottom divider, pill tab selectors, and crisp vector close button. Enters with gentle fade + upward spring lift.

## 5. Layout Principles

- **Open 3D Stage First:** Every combat screen preserves an unobstructed central arena; secondary panels (quest/party, potion bar, top-right settings/GM drawer, buff row) collapse gracefully to thin edge tabs or vanish in Clean Screen mode (`H`).
- **Safe-Area Aware:** All edge clusters respect `env(safe-area-inset-*)` for notched phones.
- **Responsive Viewports:**
  - Desktop (`1280×720`): Full 6-class title row, `268px` status box, `106px` minimap, `56px` skill discs, `72px` attack disc.
  - Mobile Portrait (`≤ 560px`): Title class bar folds to `3×2` grid; boss bar drops below status plate; compact `48px` skill discs & `60px` attack disc.
  - Mobile Landscape (`max-height: 460px`): Tighter vertical padding and `46px` skill discs to protect horizontal combat FOV.

## 6. Motion & Interaction

- **Hardware-Accelerated Only:** Animate exclusively `transform`, `opacity`, and subtle bar widths; avoid animating `top`/`left`/`box-shadow` continuously.
- **Spring Ease:** Modal entrances and drawer slides use `cubic-bezier(0.22, 1, 0.36, 1)`.
- **Combat Feedback:**
  - Trailing HP/Boss damage ghost bar decays smoothly after hits.
  - Skill discs flash with a soft gold-sky ring (`skillReadyFlash`) when cooldown hits zero.
  - Quest tracker border warms to burnished gold with subtle glow when ready to claim.
  - Full `prefers-reduced-motion: reduce` fallback disables non-essential pulses and sweeps.

## 7. Anti-Patterns (Banned)

- **No OS Emojis in Chrome:** Never place raw Unicode emojis (`⚔️`, `🎒`, `❤️`, `🌿`) in navigation tabs, buttons, HUD readouts, or skill slots — always use `src/ui/icons.ts` vector icons.
- **No Pale Pastel Text on Light Glass:** Never render light yellow (`#fde047`), sky (`#bae6fd`), mint (`#bbf7d0`), or off-white (`#f1f5f9`) text directly on cream `.pastel-panel` cards.
- **No Pure Black (`#000000`) or Harsh Neon SaaS Glows:** Avoid saturated cyberpunk purples or flat black borders that clash with the sunlit pastel highland world.
- **No Opaque Fullscreen Blocking Overlays on Title:** Never cover the live 3D Southwind Highlands diorama behind a solid backdrop on the start screen.
- **No Jittery Proportional Numerals:** All counters and cooldowns must stay `tabular-nums`.
- **No Unstructured One-Off Hex Codes:** Reference semantic variables in `src/styles/tokens.css` instead of duplicating raw color literals.

---

## Appendix: Ready-to-Copy Google Stitch Prompts

When exploring future visual directions in [stitch.withgoogle.com](https://stitch.withgoogle.com), import this `DESIGN.md` under **Settings → Design System → Import DESIGN.md**, attach real gameplay screenshots, and paste one of the prompts below:

1. **Title & 6-Class Selector Variant**
   > Design a bottom-anchored title overlay for a sunlit pastel 3D fantasy ARPG called "蒼嵐物語 (Pastel Stormblade)" on desktop `1280×720`, keeping the top 65% transparent over a live emerald-sky 3D highland world. Include a compact porcelain-glass crest card with subtle burnished gold filigree corners, a 6-class horizontal selector bar with circular portrait frames, one luminous cerulean-gold "開始冒險" CTA, and a muted hotkey line. Follow `DESIGN.md` strictly; no OS emojis, custom line-duotone fantasy icons only.

2. **Combat HUD Refinement (Mobile Landscape `844×390`)**
   > Refine the active combat HUD layout for a pastel 3D fantasy action RPG in mobile landscape (`844×390`), preserving maximum center viewport visibility. Top-left circular hero portrait with Lv badge, emerald HP vial with delayed damage ghost bar, azure SP vial, and collapsible buff row. Top-right compact square minimap with bag/skill/clean-screen icon pills and collapsible settings drawer. Mid-left collapsible Quest/Party card. Lower-left soft translucent floating joystick. Lower-right 2-row ceramic-gold circular skill wheel (5 slots + dodge + page toggle + large cerulean Attack disc). Follow `DESIGN.md` strictly with high-contrast slate ink on ivory porcelain glass.

3. **4-Tab RO Job Skill Hall (`#job-modal`)**
   > Design an ornate porcelain-and-gold modal window (`900×690`) for an RPG "職業技能殿堂" with a 6-class pill switcher, 4 tab selectors (技能樹, 流派與詞綴, 附魔寶石, 素質配點), a 3-tier node skill tree canvas with thin SVG connector paths, a skill detail toolbar with auto-assign and free-respec buttons, and a bottom dual-page hotbar equip strip. Airy spacing, dark slate ink on warm ivory glass, zero emojis, cohesive line-duotone RPG icons.
