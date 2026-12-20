---
name: 蒼嵐物語 3D（Pastel Stormblade ARPG）— 現況原始碼抽取基準
source: source-code-audit
scanned_files:
  - src/styles/game.css (4606 lines)
  - coop/controller.html (1561 lines)
  - src/vfx/CombatOverlay2D.ts (493 lines)
  - index.html (515 lines)
colors:
  pastel-card-bg: "#fffdf8"
  pastel-ink: "#1e293b"
  pastel-border: "#e8d1a0"
  sky-cta: "#0284c7"
  sky-accent: "#38bdf8"
  legacy-teal-bg: "#102828"
  legacy-teal-active: "#0f766e"
  legacy-modal-navy: "#0f1d2c"
  legacy-boss-violet: "#a855f7"
  espresso-bg-deep: "#0d1311"
  espresso-surface: "#1b2420"
  warm-panel-surface: "#241c14"
  antique-brass: "#c9a35d"
  antique-brass-bright: "#e9c983"
  ivory-ink: "#f5ebd4"
  moss-green: "#72a988"
  hp-ok: "#59c487"
  hp-mid: "#e6b34d"
  hp-low: "#e06155"
---

# Design System Audit (Extracted Baseline): 蒼嵐物語 3D

> 本文件由 `stitch-extract-design-md` 直接自專案原始碼逆向抽取，忠實記錄目前**實際存在且並存**的視覺語言與新舊樣式衝突。精修統一版請見 [`.stitch/DESIGN.md`](./DESIGN.md)。

## 1. Visual Theme & Atmosphere

《蒼嵐物語 3D》目前呈現**高飽和奇幻冒險世界搭配多世代疊加的 HUD 外殼**。遊戲底層為明亮湛藍（`#8fd2f2`）與暖陽草原上的 3D 卡通奇幻場景，介面則經歷了從「淺色奶油粉彩風（v1）」→「深青綠／海軍藍測試窗（v3）」→「深棕黃銅掌機風（GM4 Option A 與新版手機手把）」三次演進。

整體資訊密度屬於**高密度即時戰鬥 HUD（Cockpit Dense，約 7–8/10）**：桌面端 `1280×720` 同時呈現左上角色狀態與任務／隊伍頁籤、頂部 GM 快捷條、右上小地圖、左下旅途紀錄、右下圓盤技能輪盤；新版區網手機手把（`coop/controller.html`）則明顯更克制且具統一硬體質感，以深林濃縮咖啡底色與古銅金邊框營造低干擾、高對比的觸控操作環境。

## 2. Color Palette & Roles

### Primary Foundation（目前存在三套並存底色）
- **Pastel Cream Card** (`rgba(255, 253, 248, 0.88)` / `#fffdf8`) — 早期標題卡、主 HUD 面板底色（`--pastel-card-bg`，`game.css:4`）。
- **Sky Canvas Backdrop** (`#8fd2f2`) — `html, body` 預設底色（`game.css:33`）。
- **Deep Forest Espresso** (`#0d1311` / `#151d1a` / `#1b2420`) — 新版手機手把背景與凹槽底色（`controller.html:12-15`）。
- **Warm Espresso Panel** (`#241c14` / `rgba(44, 30, 19, 0.96)` → `rgba(26, 20, 16, 0.97)`) — GM4 控制台與手把頂列（`game.css:4377`, `controller.html:16`）。
- **Legacy Teal / Modal Navy** (`rgba(16, 40, 40, 0.96)`、`rgba(14, 27, 36, 0.96)`、`rgba(15, 29, 44, 0.86)`) — 舊版 GM 初始樣式（已被後段覆蓋）與外觀／商店彈窗頁籤與卡片（`game.css:3897, 4120, 4307`）。

### Accent & Interactive
- **Cerulean Sky Blue** (`#0284c7` / `#38bdf8` — 全檔出現 38 / 15 次) — 舊版主要按鈕、SP 條、部分亮邊與選定框。
- **Antique Brass Gold** (`#c9a35d` / `#e9c983` / `#d6ae66` / `#f2cc7c`) — 新版 Option A 與手機手把主強調色、硬體邊框、主普攻按鈕、選取目標箭頭（`game.css:3705, 3898, 4378`, `controller.html:17-18`）。
- **Deep Jade Teal** (`#0f766e` / `#1d7a64`) — 舊版 GM 啟用按鈕與部分標籤（`game.css:425, 765, 3983`）。
- **Boss Violet / Purple** (`#a855f7` / `#8b5cf6` / `#d8b4fe` / `rgba(59, 7, 100, 0.9)`) — 舊版首領血條漸層 `--boss-violet`、紫光標籤與菁英外框（`game.css:11, 1190, 2545, 2908, 3853`、`CombatOverlay2D.ts:407`）。

### Typography & Text Hierarchy
- **Dark Slate Ink** (`#1e293b` / `#334155`) — 淺色粉彩卡片主／次文字（`--pastel-ink`, `--pastel-ink-soft`）。
- **Warm Ivory Parchment** (`#f5ebd4` / `#fdf6e3` / `#fffbe8`) — 新版深色 GM4、手機手把、2D 頭頂名稱主文字。
- **Muted Sage / Slate** (`#b0bea9` / `#cbd5e1` / `#94a3b8`) — 手把輔助資訊、淺灰次要標籤與倒地狀態。

### Functional States
- **HP Green / Moss** (`#16a34a` → `#4ade80` / `#59c487` / `#72a988`) — 血量正常、隊友血條、連線良好燈號。
- **Amber / Warning** (`#facc15` / `#f59e0b` / `#e6b34d` / `#b45309`) — 經驗條、隔離測試提醒橫幅、菁英標記、中血量狀態。
- **Crimson / Danger** (`#f43f5e` / `#e06155` / `#dc2626` / `#fca5a5`) — 低血量、倒地徽章、離線／錯誤、魔物雷達點。
- **SP Azure** (`#0284c7` → `#38bdf8` / `#7cc4e8`) — 魔力條、技能冷卻進度環。

## 3. Typography Rules

### Font Families
- `src/styles/game.css`: `'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, -apple-system, sans-serif`（僅宣告於 `html, body`）。
- `coop/controller.html`: `"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, -apple-system, sans-serif`（系統中文字型順序與主遊戲相反，零外部 CDN 以支援離線區網）。
- 目前**未定義獨立的 Monospace / 等寬數字字型 token**；僅新版 `controller.html` 全面套用 `font-variant-numeric: tabular-nums`。

### Actual Font-Size Distribution (`game.css`)
- 高頻主導尺寸：`11px` (33)、`9.5px` (26)、`10px` (24)、`10.5px` (22)、`9px` (20)、`12px` (16)、`11.5px` (15)、`13px` (12)。
- 偏小警戒尺寸：`8.5px` (7)、`8px` (3)、`7.5px` (2) — 小於可讀下限。
- 標題／強調尺寸：`15px` (5)、`16px` (2)；手把頁已導入 `clamp(21px, 5vw, 25px)` 與 `clamp(14px, 3vw, 18px)`。

## 4. Component Stylings

- **Buttons**：混合圓角藥丸型（`999px`，39 次）與圓角方鈕（`7–13px`）；手把主普攻為大型黃銅漸層圓鈕並具 `scale(0.92)` 按壓回饋；技能盤採用 `dotted`（冷卻）／`dashed`（SP 不足）非色彩區分。
- **Cards & Panels**：早期為半透明白奶油卡片（`rgba(255,253,248,0.88)`），後期 GM4 改寫為深棕漸層＋銅金邊框（`1.5px solid rgba(214,174,102,0.85)`）與 `backdrop-filter: blur(10px)`；外觀／商店彈窗仍停留在冷色深海軍藍（`rgba(15,29,44,0.86)`）。
- **Overhead HP Bars (`CombatOverlay2D.ts`)**：Option A 細長深棕底槽（`rgba(38,24,18,0.88)`、`84–92×6px`）、銅色邊框、左側等級／`??` 徽章、象牙色名稱、選取目標黃色箭頭、脫戰 3 秒淡出與待機腳下短名。
- **Inputs & Forms**：GM4 欄位採用極暗棕底（`rgba(18,13,10,0.92)`）與銅金細框；手把頁房號框支援自動大寫、`貼上` 輔助與 `focus-visible` 亮框。

## 5. Layout Principles

- **全畫面畫布架構**：`#game-root` 為 `position: fixed; inset: 0; height: 100%`（未全面改為 `100dvh`；僅 `controller.html` 使用 `100dvh`）。
- **Z-index 層級（`game.css`）**：`1` (3D 畫布) → `2` (2D 疊層) → `3–4` → `9–12` (HUD) → `20` (對話／浮層) → `28` → `40` (彈窗) → `42` (GM 面板)。
- **響應式斷點（較分散）**：`900px`、`720px`、`680px`、`560px`、`max-height: 520px (landscape)`、`max-height: 460px (landscape)`、`max-height: 450px (landscape)`；已使用 `--safe-top/right/bottom/left` 支援瀏海安全區。

## 6. 新舊樣式衝突清單（實碼稽核發現）

| 衝突類型 | 具體位置與現象 | 影響 |
| --- | --- | --- |
| **四套主色系並存** | 奶油粉彩（`game.css:4`）、冷海軍藍／青綠（`game.css:425, 765, 3897, 3983, 4120, 4307`）、紫羅蘭（`game.css:11, 1190, 2545, 2908, 3853`、`CombatOverlay2D.ts:407`）、深棕黃銅（`game.css:4376+`、`controller.html`） | 打開不同視窗像四款不同遊戲，視覺斷裂明顯。 |
| **重複定義覆蓋** | `.gm-panel` 定義 4 次（`3888, 4083, 4376, 4572`）、`.gm-btn` 2 次（`657, 680`）、`#field-log` 4 次（`3790, 4071, 4079, 4584`） | 後續修改容易被較後行數蓋掉，增加維護成本。 |
| **極小字級氾濫** | `game.css` 內有 74 處以上 `<= 10.5px`（含 `7.5px`、`8px`、`8.5px`） | 手機橫屏與高解析螢幕閱讀吃力。 |
| **字型順序不一致** | `game.css` 以 `Noto Sans TC` 優先，`controller.html` 以 `PingFang TC` 優先；皆無獨立等寬數字 token | 跨頁數字寬度與筆畫重心略有跳動。 |
| **Token 覆蓋率低** | `game.css` 僅 14 個 CSS 變數，無色階／間距／圓角／字級系統變數；`#0284c7` 等色碼硬編碼數十次 | 改一次主色需全域搜尋替換。 |
| **視窗高度基準不一致** | `game.css` 使用 `100% / 100vh`，`controller.html` 使用 `100dvh` | iOS Safari / 行動瀏覽器網址列伸縮時易產生跳動或裁切。 |
| **小視窗局部重疊** | `1280×720` 開啟 GM 面板時底緣貼近技能盤；站在補給官告示牌旁左下 `#field-log` 略遮 NPC 標籤 | 操作感與版面呼吸感可再提升。 |

## 7. Design System Notes for Stitch Generation

### Language to Use
Describe the current baseline as a hybrid fantasy ARPG interface transitioning from bright pastel sky cards toward a tactile, low-glare dark forest-espresso and antique bronze console aesthetic, with high-clarity overhead combat bars and slim safe-area handheld controls.

### Color References
- Warm Espresso Panel (`#241c14`) and Deep Forest Espresso (`#0d1311`)
- Antique Brass (`#c9a35d`) and Bright Brass (`#e9c983`)
- Warm Ivory Parchment (`#f5ebd4`) and Muted Sage (`#b0bea9`)
- Moss Green (`#59c487`), Amber (`#e6b34d`), Crimson (`#e06155`), SP Azure (`#7cc4e8`)

### Component Prompts
- "Create a compact dark espresso-bronze floating GM testing console with antique gold hairline borders, tabular numeric stat diffs, and 4 member cards."
- "Create an ergonomic landscape mobile game controller with a sculpted brass virtual thumbstick, high-contrast tactical circular radar, and dual-arc attack/skill buttons."

### Incremental Iteration
Prioritize retiring the legacy teal, modal-navy, and violet accents in favor of the unified Option A specification in `.stitch/DESIGN.md`.
