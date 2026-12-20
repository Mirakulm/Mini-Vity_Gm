---
name: 蒼嵐物語 3D（Southwind Chronicles）— 統一設計系統
version: 2.1.0
aesthetic: espresso-bronze-handheld-rpg
density: 7
variance: 5
motion: 6
colors:
  primary: "#c9a35d"
  primary-bright: "#e9c983"
  on-primary: "#1e160d"
  background: "#0d1311"
  surface: "#18211d"
  surface-container: "#211912"
  surface-recessed: "#0f1613"
  on-background: "#f5ebd4"
  on-surface: "#f5ebd4"
  on-surface-muted: "#b0bea9"
  outline: "rgba(201, 163, 93, 0.42)"
  outline-strong: "rgba(233, 201, 131, 0.78)"
  hp: "#59c487"
  sp: "#5ba3c9"
  warning: "#e6b34d"
  danger: "#d95c52"
  boss: "#d95c52"
---

# Design System: 蒼嵐物語 3D（精修統一規範）

> 本文件整合 `.stitch/DESIGN_EXTRACTED.md` 之實碼盤點與 `taste-design` 精品規範，作為後續所有 HUD、彈窗、標題頁、GM 面板與區網手把之**唯一視覺真相來源（Single Source of Truth）**。全面收斂至 **Option A「深林濃縮咖啡 × 古銅黃銅掌機奇幻風」**，讓 3D 高飽和佛法法陣與銳利角色立繪成為畫面真正主角，UI 外殼則低干擾、溫潤、精準。

## 1. Visual Theme & Atmosphere

這是一套**克制、溫潤且具實體掌機工藝感的奇幻 ARPG 介面系統**：以微帶青苔氣息的深林濃縮咖啡底色（`#0D1311`–`#18211D`）與胡桃木暖棕浮層（`#211912`）托起 3D 明亮奇幻戰場，搭配低飽和古銅黃銅細框（`#C9A35D`）傳達冒險公會與古董羅盤的觸覺深度。

- **Density（資訊密度）**：戰鬥 HUD 為 **7/10（高效率精簡駕駛艙）** — 邊緣貼齊、中央 55% 絕對留白給戰場與角色動作；標題頁與彈窗為 **4/10（從容展陳）** — 保留呼吸空間與單一視覺焦點。
- **Variance（版面變化）**：**5/10（穩定非對稱）** — 標題頁採左對齊或雙欄分割，絕不盲目置中堆疊三張等寬卡片。
- **Motion（動效強度）**：**6/10（物理阻尼微動效）** — 所有按壓、展開與血條過渡具備明確重量感與回彈，絕無廉價霓虹閃爍。

*(附註：3D 戰場中的地面法陣、角色服飾與技能特效保留高彩度表現；本文件嚴格規範 2D UI／HUD／彈窗／手把的外殼語彙，確保兩者形成「鮮明前景 vs 沉穩框體」的層次反差。)*

## 2. Color Palette & Roles

**單一品牌強調色原則**：全介面僅使用 **古銅黃銅（Antique Brass `#C9A35D`）** 作為唯一互動主色（飽和度約 48%，遠低於 80% 上限）。**全面停用紫羅蘭（`#A855F7` / `#8B5CF6` / `#D8B4FE`）、冷海軍藍彈窗底色與高飽和青藍按鈕。**

### Base & Surface Hierarchy（嚴禁純黑 `#000000`）
- **Deep Forest Espresso** (`#0D1311`) — 全域最深底色、手把背景、彈窗遮罩基準。
- **Recessed Moss Well** (`#0F1613`) — 血條凹槽、輸入框底、技能冷卻遮罩與內嵌區。
- **Moss Slate Surface** (`#18211D`) — 次要按鈕、頁籤底色、裝備卡片與雷達底面。
- **Warm Walnut Panel** (`#211912`, 戰鬥浮層 `rgba(33, 25, 18, 0.90)`) — 主要浮層面板、GM4 控制台、商店／外觀視窗與手把頂列。
- **Hardware Grain Overlay** (`rgba(255, 240, 200, 0.035)`) — 固定偽元素微顆粒紋理，消除平面塑膠感。

### Single Brand Accent
- **Antique Brass** (`#C9A35D`) — 唯一主要 CTA 按鈕、選取邊框、啟用頁籤、羅盤指針與主焦點環。
- **Bright Brass** (`#E9C983`) — 焦點外框（`focus-visible`）、選取目標箭頭、主標題亮部與精選狀態。
- **Deep Bronze Ink** (`#1E160D`) — 置於古銅金實心主按鈕上的深色高對比文字。

### Typography & Text Hierarchy
- **Ivory Parchment** (`#F5EBD4`) — 主要標題、角色名稱、重要數值（對比度 > 11:1）。
- **Muted Sage** (`#B0BEA9`) — 次要說明、欄位標籤、裝備副屬性與圖例（對比度 > 6:1）。
- **Recessed Ash** (`#6F7E74`) — 停用文字、空槽位、倒地狀態次標籤。

### Structural Borders & Shadows
- **Hairline Brass** (`rgba(201, 163, 93, 0.34)`) — 卡片與區塊 1px 結構分隔線。
- **Active Brass Rim** (`rgba(233, 201, 131, 0.78)`) — 啟用態、選取目標與主面板外框。
- **Warm Umber Shadow** (`0 14px 32px rgba(6, 9, 8, 0.52)`) — 依背景色溫調暗的擴散陰影，絕不使用發光彩色外框。

### Semantic Combat States（僅供數值語意，不得挪作裝飾主色）
- **Vital Moss** (`#59C487`) — 生命值 HP（> 60%）、連線良好燈號、隊友血條、治癒提示。
- **Arcane Azure** (`#5BA3C9`) — 魔力值 SP、技能冷卻進度環（飽和度壓至 ~48%）。
- **Amber Caution** (`#E6B34D`) — 中血量（30–60%）、經驗條、隔離測試警告橫幅、菁英標識。
- **Ember Crimson** (`#D95C52`) — 低血量（< 30%）、首領血條（取代原紫紅漸層）、危險、離線／錯誤、魔物雷達點。
- **Downed Slate** (`#64748B`) — 倒地角色徽章、灰階血槽與雷達點。

## 3. Typography Rules

- **Primary Sans（繁中無襯線）**：`'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, -apple-system, sans-serif`（主遊戲與 `coop/controller.html` 統一順序；離線包不強制依賴外部 CDN）。
- **Numeric / Telemetry Mono**：`'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace` 搭配 `font-variant-numeric: tabular-nums;` — 強制用於 HP/SP、ATK/MATK/差異預覽、技能冷卻秒數、FPS/DC 與延遲 `ms`，防止數字跳動造成版面抖動。
- **Banned Fonts**：嚴禁 `Inter`、`Times New Roman`、`Georgia`、`Garamond`、`Palatino`；HUD、GM 控制台與手把頁面禁用襯線體。

### Type Scale（廢除 `<= 10px` 不可讀字級）
- **Display Title（標題頁主標）**：`clamp(28px, 4.4vw, 44px)`，Weight `800`，`letter-spacing: 0.06em`，`line-height: 1.15`。
- **Panel / Modal Heading**：`16px`–`19px`，Weight `800`，`letter-spacing: 0.04em`，`line-height: 1.25`。
- **Section Heading**：`13px`–`14px`，Weight `700`，`letter-spacing: 0.03em`，`color: #E9C983`。
- **Body / Controls / Inputs**：`14px`（彈窗與表單內文基準，`max-width: 65ch`，`line-height: 1.5`）；緊湊戰鬥 HUD 最低 **`11px`**（僅極端徽章數字允許 `10.5px`，**徹底汰除 `7.5px / 8px / 8.5px / 9px / 9.5px`**）。

## 4. Component Stylings

- **Primary Buttons（主要行動）**：古銅黃銅漸層（`#DFBE78 → #B58D46`）、深棕文字（`#1E160D`）、頂部 1px 內高光、圓角 `11px`（主普攻／技能盤為 `50%` 圓鈕）。按壓態為 `transform: scale(0.95) translateY(1px)`，無霓虹外發光。
- **Secondary / Ghost Buttons**：`#18211D` 底色搭配 `1px solid rgba(201, 163, 93, 0.34)`；危險操作（如「離開座位」、「退出測試（捨棄）」）採**兩段式內嵌確認**（點擊第一次轉為 `#B91C1C` 實底「確認離開？」），防止戰鬥中誤觸。
- **Panels & Modals（面板與彈窗）**：圓角 `14px`（表單卡 `16px–20px`）、`#211912` 半透明暖棕底＋`backdrop-filter: blur(10px)`＋1px 古銅細框。**高密度區域（如 GM 技能列表）以 `border-top` 細線與留白區隔，禁止「圓角卡片包三層圓角卡片」**。
- **Overhead HP Bars（戰場頭頂血條）**：嚴格維持 Option A 規範 — 待機怪僅於腳下顯示簡潔短名（不堆血條）；交戰／選取怪顯示 `84–92 × 6px` 深棕凹槽血條、左側等級或 `??` 徽章、選取目標亮金箭頭、脫戰 3 秒淡出與文字防重疊避讓。
- **Skill Discs & Non-Color Affordances**：冷卻中採**點狀邊框 + SVG 徑向進度環／遮罩 + 倒數秒數**；SP 不足採**虛線暗框 + 灰階 + `SP` 文字標記**，確保色覺辨識障礙玩家同樣清晰判讀。
- **Inputs & Forms**：標籤固定置於欄位上方（禁浮動標籤），錯誤訊息置於欄位下方並搭配 `aria-live="polite"`；欄位統一使用 `#0F1613` 底、`11px` 圓角、`1px` 銅金細框與 `focus-visible` 亮金環。
- **Loading / Empty / Error States**：載入中採用與版面尺寸等高的低調骨架微閃（禁用通用旋轉圓圈）；空狀態以線條圖示與引導文字呈現如何操作；錯誤一律行內清晰提示，不使用 `alert()` 彈窗。

## 5. Layout Principles

- **視窗與安全區**：全面統一使用 `100dvh`（禁止 `h-screen` / `100vh` 避免行動瀏覽器網址列跳動），邊界一律吃 `env(safe-area-inset-*)`。
- **戰場留白原則**：戰鬥 HUD 嚴格貼齊四角，中央 55% 區域不放置任何常駐視窗。
- **網格優先**：彈窗與多欄表單統一使用 CSS Grid（`minmax(0, 1fr)`），禁止脆弱的 `calc()` 百分比拼湊；展示與標題頁禁用「三張完全等寬水平卡片」，改採雙欄非對稱分割或交錯版型。
- **整併響應式斷點**：
  - `max-width: 900px`（平板／觸控裝置）
  - `max-width: 680px`（手機直屏 — 多欄一律折疊為單欄，零水平捲軸）
  - `max-height: 520px and (orientation: landscape)`（手機橫屏緊湊 HUD／GM 面板）
  - `max-height: 450px and (orientation: landscape)`（超矮橫屏如 `844×390` — 加入頁與掌機手把等比收斂）
- **最小觸控目標**：行動裝置所有可點擊按鈕至少 `44×44px`（視覺較小的圖示鈕須透過 `::before` 透明擴展熱區，或比照手把 `pad-outer` 外擴 `-16px`）。

## 6. Motion & Interaction

- **Easing / Spring 基準**：模擬 `stiffness: 100, damping: 20` 的沉穩阻尼曲線 — CSS 統一使用 `cubic-bezier(0.22, 1, 0.36, 1)`，按鈕回饋 `70ms`–`120ms`，面板滑入 `180ms`–`240ms`，血條滑動 `140ms ease-out`。
- **GPU 效能紀律**：僅動畫化 `transform`（`translate3d` / `scale`）與 `opacity`（嚴禁動畫化 `top`、`left`、`width`、`height` 做位移動畫；微紋理僅掛載於固定偽元素）。
- **環境微動態**：僅於「活躍狀態」保留極低干擾的呼吸微動（如選取目標箭頭微幅浮動、雷達待機連線燈號狀態變化）；靜止清單採層疊進場而非瞬間閃現。
- **無障礙保護**：強制包含 `@media (prefers-reduced-motion: reduce)` 關閉所有非必要轉場與動畫。

## 7. Anti-Patterns (Banned — 嚴禁事項)

- **禁止紫羅蘭／霓虹光暈**：嚴禁紫色漸層按鈕、紫字黑底與任何彩色外發光（Outer Glow）陰影。
- **禁止純黑 (`#000000`)**：最深底色必須為帶暖/苔色偏的 `#0D1311`。
- **禁止混用四套色系**：新寫與重構元件不得再引入 `#0284C7` 天藍 CTA、舊青綠 `#0F766E` 或冷海軍藍 `#0F1D2C` 視窗底色。
- **禁止 `<= 10px` 蟻字**：所有可閱讀文字至少 `11px`（表單與說明至少 `14px`）。
- **禁止過量嵌套卡片**：避免三層以上圓角框中框；用細線分隔與留白建立層次。
- **禁止 AI 罐頭元素與文案**：新精修 UI 框體不濫用 Emoji 當圖示（優先採精簡內嵌 SVG 線條圖示）；禁用「Elevate / Seamless / Unleash / 劃時代」等空洞行銷詞、假數據／假系統指標區塊、`LABEL // YEAR` 排版、以及「向下滑動探索」等冗餘提示。
- **禁止 `Inter`、通用襯線體與自訂滑鼠游標**。
- **禁止 `h-screen` / 無防呆單擊破壞按鈕 / 佔滿畫面無關的 3 欄等寬卡片**。

## 8. 現有程式碼收斂遷移路線圖

*(供後續實作重構依序執行，降低回歸風險)*

1. **建立 `:root` 統一 Design Tokens（`src/styles/game.css` 頂部）**：補齊本文件 YAML 中定義的 `--surface-*`、`--brass-*`、`--ink-*`、`--radius-*`、`--font-mono` 與語意色變數。
2. **清理重複定義**：整併 `.gm-panel`（4 處：`3888, 4083, 4376, 4572`）、`.gm-btn`（2 處：`657, 680`）與 `#field-log`（4 處：`3790, 4071, 4079, 4584`）為單一權威區塊，並同步修正 `1280×720` 下 GM 面板底緣與技能盤距離。
3. **退場舊色系**：
   - 首領血條 `--boss-violet`（`game.css:11, 591`）與菁英紫框（`CombatOverlay2D.ts:407`）改為 Ember Crimson (`#D95C52`) 與 Antique Brass (`#C9A35D`)。
   - 外觀／商店彈窗（`game.css:4092–4367`）從 `#0F1D2C` 海軍藍遷至 `#211912` / `#18211D` 深棕黃銅風。
   - 主 HUD 淺奶油卡片與 `#0284C7` 按鈕依階段遷至統一 token（或明確保留「晝間輕透明」變體但統一邊框、字級與主色）。
4. **字級與高度基準升級**：批次將 `7.5–10px` 字級拉升至 `>= 11px`；將 `#game-root` 與全高彈窗改為 `100dvh`。

## 9. 3D 電影感場景比例、生態豐富度與空間音效規範（v2.1）

*(與 `src/entities/ActorSprites.ts`、`src/entities/CombatWorld3D.ts`、`src/world/SouthwindHighlands.ts`、`src/core/Renderer.ts`、`src/audio/SoundManager.ts` 同步)*

- **RO 寫實人怪比例系統**：
  - 英雄縮放 `HERO_WORLD_SCALE = 0.72`（約 `1.93m`）、隊友 `0.70`、NPC `0.72`，讓人物自然融入門扉、木橋、草叢與遺跡尺度。
  - 一般魔物 `baseNormalizedH = clamp(1.52 + frameHeight / 165, 1.88, 2.85)` × 體型倍率（小 `0.88`／中 `1.04`／大 `1.25`，上限 `3.05m`）；菁英 `×1.22`；首領 `×1.72`（上限 `4.35m`），營造壓迫感與層次。
- **開闊王房動線（無拱門遮擋）**：北側王房階梯移除大型鳥居拱門與橫幅碰撞，僅保留低矮石雕扶手，確保鏡頭視線從階梯一路無阻礙望向聖壇首領。
- **電影感刷怪區域小景（0 額外 Draw Call）**：於 8 處離路怪群側翼佈置石碑廢墟、戰場殘旗與插地大劍、偵察木箱營地、礦晶簇及 **動態暖光火盆**，搭配加厚草花簇、火盆上升火星與 42 顆漂浮螢光微塵。
- **電影級後製調色（`Renderer.ts`）**：`uBloomStrength: 0.25`、`uContrast: 1.16`、`uSaturation: 1.07`、`uVignette: 0.30`、`uSharpen: 0.36`，強化暖日亮部與冷靛陰影層次。
- **經典 RO 立體聲空間打擊音效（`SoundManager.ts`）**：
  - 獨立 `0.54s` 短空間早期反射立體聲殘響匯流排（`sfxRevSend: 0.28`）。
  - 依鏡頭左右軸計算 `StereoPannerNode` 左右聲道與距離衰減，讓劍擊、雙刃交替（L/R `±0.24`）、弓弦著彈、元素爆鳴、暴擊裝甲裂響與魔物擊殺具真實 3D 空間感。

