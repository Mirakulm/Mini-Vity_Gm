# 《蒼嵐物語》v3 參考基準技術拆解與 Milestone 1 執行計畫 (`BENCHMARK_AUDIT.md`)

> 本報告依據 Google Drive `Game/` 資料夾內的設計藍圖《蒼嵐物語_v3_分階段架構設計與Vity執行藍圖》及四份參考基準壓縮包（`潮壁飛行.zip`、`Arcana_Trials_3D_v1.0.zip`、`逆潮行動.zip`、`index.zip`）實碼拆解整理而成，作為 v3「黃金 2.5D 混合渲染架構（3D 粉彩高質感場景 × 高清 Q 版多動作角色）」之畫質與效能規格基準。

---

## 一、四款參考標竿作品全景技術盤點

### 總覽比較表

| 作品檔案 | 引擎與包裝形式 | 外部／靜態資源策略 | 核心陰影與光源策略 | 材質／Shader 核心手段 | 後處理與泛光方案 | 鏡頭與手機效能防護 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`潮壁飛行.html`**<br>《潮壁飛行｜TIDEFLIGHT》 | Three.js `r180`（Tree-shaken ES Bundle）｜單檔 ~1.67 MB | 2 張 `image/webp`（主視覺＋天空貼圖）＋ 全場純程序 3D 海港城邦 | **零每幀開銷「高度投影日照圖 (`shade`)」**（載入期光柵化 `2048²` `DataTexture`，GLSL `sunlit(p)` 1 次查詢） | `8×8` `Canvas2D` 材質圖集 + `textureGrad()` 消除接縫滲色；頂點 `tint` + `tag`；白晝⇄晚霞 `mood` 窗燈切換；4 波海面 Shader | 無 `EffectComposer`；Shader 內建微對比 `(c-.5)*1.045+.5` ＋ `THREE.Points` 四角星芒粒子 ＋ `96²` 加法光暈 | Pixel Budget `[0.61M, 1.32M, 2.74M]` ＋ 偵測幀時 `>1/33s` 達 `1.4s` 自動降檔 |
| **`Arcana_Trials_3D_v1.0.html`**<br>《咒術試煉｜無晝之海》 | Three.js WebGL2｜單檔 ~0.99 MB | **0 張圖片資源**（100% 純 JS/GLSL 程序生成） | **一次性烘焙 `2048²` `DepthTexture` + 4-tap 軟陰影** ＋ 每幀依距離權重排序挑出 **4 盞動態點光源 `pLights[4]`** | `Sculpt` 幾何編譯器依 `kind` (`0..8`) 分派金屬反射、岩石雜訊、GPU 風動草葉、Fresnel 輪廓光；FBM 雲海與星河日蝕天空盒 | 無全螢幕後處理；`GlowBatch(3000)` 單批次 Instanced 光暈 ＋ `Stream(53000)` 動態頂點池繪製 3D 刀光弧線與光束 | Pixel Cap `[0.785M, 1.84M, 3.38M]` ＋ `slowScale` 40 幀動態解析度縮放 ＋ 螢幕空間 Dither `cutaway` 防遮擋 |
| **`逆潮行動.html`**<br>《逆潮行動｜TIDESHIFT》 | Three.js｜單檔 ~4.64 MB | 3 張背景圖 + 1 張 KeyArt + 程序材質與 `2048²` 招牌 Atlas | `PCFSoftShadowMap`（`2048`/`3072`）設 **`shadowMap.autoUpdate = false`** 凍結靜態陰影，僅必要幀更新 | `Batch + Kit` 依材質分桶合併與幾何邊緣倒角 `bev`；`Atlas` 動態繪製中文霓虹；地面 `onBeforeCompile` 注入平面水窪鏡面反射 | **自寫 `lightPass` 1/4 解析度泛光**（`dims >> 2`、`depthBuffer: false`、7-tap 閾值模糊＋暗角），低畫質旁路關閉 | Pixel Budget `[1.04M, 2.19M, 3.56M]`；低畫質關閉水窪反射與泛光 Pass |
| **`index.html`**<br>《破陣行｜烽火三關》 | Three.js｜單檔 ~10.03 MB | 2 張介面圖 + 1 份 WOFF 字型，戰場 3D 場景全程序生成 | `PCFSoftShadowMap`（`1024`/`2048`）＋ **`InstancedMesh(360)` 全場單位地面接觸軟陰影** | **`2048×2816` 手繪級多層草皮石板程序紋理**（31,200 碎石＋6,300 落葉＋Film Grain）＋ `onBeforeCompile` 風吹 3D 草浪與關節 `InstancedMesh` 人物 | 雙霧化遠山環（`fog: false` 3 層無霧剪影山脈）＋ 飄落花瓣 `Points` ＋ 火焰 `ShaderMaterial` | 2.5D 斜俯視相機（`51°` 橫屏／`61°`＋`1.28x` 拉遠直屏），螢幕橢圓 Dither `reveal` 遮擋揭露 |

---

### 1.1 重點深潛：《潮壁飛行.html》場景華麗度、光影與粒子拆解

1. **單一主著色器 × 頂點材質標籤（Draw Call 極簡化）**
   - 整座海港城邦的石牆、木屋檐、鐘樓、拱橋與燈籠全部透過幾何建構器寫入合併的 `BufferGeometry`，以頂點屬性 `tint`（基礎色）與 `tag`（`0..39` 材質與動態識別碼）區分不同物件，交由同一套 `m1 / g1` Shader 繪製。
   - **Mipmap 抗滲色圖集取樣**：`8×8` 格的 `Canvas2D` 手繪紋理圖集不直接 `texture2D`，而是以 `textureGrad(atlas, uv, dFdx(at)*.125, dFdy(at)*.125)` 手動壓縮導數，徹底杜絕接縫處的遠景模糊與邊緣漏色。
2. **「零每幀 GPU 陰影成本」的地形日照投影（Height-Projected Sun Shadow）**
   - 載入關卡時，程式在 CPU 端沿太陽逆方向向量 `Ki = [.84, 1., -.52]`，把所有靜態建築方塊的斜向投影高度光柵化寫入一張 `2048×2048` 單通道 `DataTexture` (`shade`)。
   - Fragment Shader 只需一行 `sunlit(vec3 p)`（查表比對當前點高度 `y` 與投影高度 `z`，再以 `smoothstep(y-.2, y+1., z)` 平滑過渡），即可讓全城建築與崖壁在地面與海面上投射出精準柔和的斜影，**每幀渲染零 ShadowMap Pass 開銷**。
3. **色彩豐富的冷暖互補光照與雙時段氛圍系統（`mood`）**
   - 背光面從不乘上死黑，而是混入天空冷藍（`cold = mix(vec3(.44,.53,.70), vec3(.56,.67,.84), up*.7+low*.3)`）；向陽面則乘上暖金光（`warm = vec3(1.22,1.14,1.04)`），角色額外加上暖金 Fresnel 輪廓光 `pow(1.-abs(dot(N,eye)), 3.)`。
   - 當 `mood`（`0..1`）拉高至黃昏晚霞時，同一套材質會以座標 Hash 隨機點亮建築窗戶內部的暖橘燈火（`smoothstep(.43,.5,rnd)`），並將空氣霧與海面波光無縫暈染成暮紫與夕陽金。
4. **四波干涉海面與程序化星芒粒子**
   - `1100×1100` 海面由 `wave(q)` 疊加 4 組不同頻率與方向的正餘弦波，層次包含：深青→粉藍淺海混色、泡沫波紋線 `line`、岸際環形白沫 `foam`、視角邊緣 Fresnel 泛白、建築投入海面的日照陰影 `sunlit(p)`、距離霧融與夕陽閃爍波光 `gleam`。
   - 粒子以 `THREE.Points` 寫入距離縮放頂點大小 `gl_PointSize = clamp(.24*span/max(.5,-p.z), 1., 25.)`，Fragment 運算 `a.x*a.y*5.+r*.61` 產生乾淨俐落的**十字星芒（Sparkle）**，完全無需高耗能全螢幕 Bloom。

### 1.2 重點深潛：《Arcana_Trials_3D_v1.0.html》3D 表現與零貼圖特效系統拆解

1. **`Sculpt` 程序化建模與 9 類材質著色統一管線（`surfaceVS` / `surfaceFS`）**
   - 完全不依賴外部 `.glb` 或圖片檔，以 `lathe`（旋轉體）、`beam`（空間變徑管）、`torus`（環）、`fin`（帶脊羽翼）與 `star` 建構精美遺跡、晶柱與角色。
   - 透過頂點屬性 `kind`（`LIT=0, METAL=1, GLOW=2, GRASS=3, ROCK=4, FABRIC=5, WIND=6, LEAF=7, RUNE=8`）在單一著色器內分派高光反射、岩石 FBM 三頻混色、金屬天空帶狀反光（`reflect(ray,n).y`）與草葉／旗幟／樹冠 GPU 頂點風擺。
2. **載入期太陽深度圖烘焙（`bakeShadows(2048)`）＋ Top-4 動態點光源槽位（`pLights[4]`）**
   - 關卡載入時用 `OrthographicCamera` 對 `staticRoot` 渲染一次 `2048×2048` `DepthTexture` 並保存 `shadowMatrix`，執行期在 `surfaceFS` 做 4-tap PCF 軟陰影取樣；所有動態腳色／怪物以地面圓盤軟陰影貼花（`blob`）呈現接觸陰影，完全避開每幀陰影重繪開銷。
   - 場上發光燈籠與技能火花先集中於 `lightFx`，每幀篩選距離玩家最近最強的 **4 盞點光源** 填入 `pLights[4]` / `pColors[4]`，以極低算力實現會隨招式輝映周圍草地的真實即時照亮。
3. **太陽前向散射高度霧與 FBM 天空盒**
   - `skyFS` 在 GPU 即時算雙層風吹卷雲與日照銀邊、多環日蝕刻線、繁星銀河與極光，並在最後混入 `(hash(gl_FragCoord.xy)-.5)/260.` Dither 消除任何色彩斷階。
   - `fog()` 計算高度指數霧同時加入太陽方向前向散射 `pow(max(0., dot(ray, sunDir)), 10.)`，讓面向光源的遠景帶出夢幻空氣輝光。
4. **`cutaway` 視線圓柱 Dither 防遮擋**
   - 當高大石柱或樹冠落於 `cameraPosition` 與 `heroLoc` 連線上（距離 `< 11` 且圓柱半徑 `b < 1.42`），直接在 Fragment Shader 以螢幕像素雜訊 `hash(floor(gl_FragCoord.xy)) > alpha` 進行半透明剔除（`discard`），保持主角永遠清晰可視且免除透明排序閃爍。
5. **雙池零 GC 3D 特效引擎（`GlowBatch` + `Stream`）**
   - **`GlowBatch(cap=3000)`**：`InstancedBufferGeometry` 單一 Draw Call 渲染 3,000 顆加法光暈、鑽石星芒與柔塵（4 種內建程序形狀，無須貼圖切換）。
   - **`Stream(cap=53000)`**：預先配置 `Float32Array` + `DynamicDrawUsage`，每幀將 3D 弧形刀光（`flare.arc`）與 Billboard 光束（`flare.beam`）寫入同一條緩衝區，透過 `setDrawRange` 與 `addUpdateRange` **以 1 次 Draw Call 完成全場技能幾何特效**。

### 1.3 `逆潮行動.html` 與 `index.html` 補充關鍵借鏡

- **手繪質感地表貼圖公式（`index.html` -> `groundTexture`）**：使用 `2048×2816` 離線 Canvas2D 依序疊繪大面積草地漸層 → 295 筆筆觸色塊 → 微旋轉具黑框與高光亮邊的石磚路徑 → 中央符文刻紋 → 31,200 顆微碎石噪點 → 6,300 片落葉與花瓣 → 全圖 Film Grain（±16 灰階隨機擾動），讓單張低多邊形平面具備極高的手繪插畫細膩度。
- **1/4 解析度輕量雙 Pass 泛光（`逆潮行動.html` -> `lightPass`）**：捨棄重型多 Pass `EffectComposer`，僅開 `dims >> 2` 小尺寸無深度緩衝目標進行閾值萃取與 7-tap 可分離模糊再線性疊加回主畫面，中高階裝置即可擁有柔和泛光而不掉幀。
- **直／橫屏自適應 2.5D 運鏡（`index.html` -> `FieldView`）**：偵測 `w / h < 1`（手機直屏）時自動將 FOV 從 `51°` 擴張至 `61°` 並將相機距離拉遠 `1.28x`，確保直屏下左右視野依然寬廣不壓迫。

---

## 二、畫面「高級感」的 5 個核心技術關鍵

1. **【引擎與幾何批次】程序化合併（Batch Merging）＋ 單一 Ubershader 驅動**
   - 將靜態地形、石磚、遺跡與大量重複植物合併或 `InstancedMesh` 化，透過頂點顏色與材質標籤（`kind` / `tag`）區分屬性，把場景 Draw Calls 壓制在 **35 次以內**，釋放大量幀預算給高品質著色器運算。
2. **【材質與紋理】多層 Canvas2D 手繪質感 × GPU 微雜訊 × 幾何微倒角**
   - 嚴禁直接渲染純色多邊形；地表由手繪級 Canvas2D 漸層筆觸＋石縫磨損＋Film Grain 構成，岩壁與建築在 Fragment Shader 疊加世界座標 FBM 高頻雜訊，邊角施加適度倒角（Bevel）捕捉高光，使畫面立刻脫離廉價積木感。
3. **【光源與大氣 Shader】冷暖互補色彩照明 × 零每幀消耗靜態烘焙軟陰影 × 前向散射霧氣**
   - 暗部必帶通透天光藍紫調、受光面帶暖金色偏與柔和 Fresnel 輪廓光；靜態太陽陰影於載入期烘焙（Depth Atlas 或 Height Map），動態角色輔以接地軟陰影圓盤；遠景搭配含太陽 Mie 前向散射的指數高度霧與動態 FBM 雲海天空盒，一次拉滿景深層次。
4. **【特效與後處理】原生高對比著色 ＋ 零 GC 單批次光暈／絲帶池，取代重型全螢幕 Post-Processing**
   - 在 Shader 輸出端直接做好色階平衡與天空 Dither，發光質感以 `GlowBatch`（加法星芒貼圖）與動態點光源 `pLights[4]` 照亮地面來呈現，並以單緩衝區 `Stream` 繪製 3D 立體弧形斬擊與法陣，兼具視覺炸裂感與手機 60fps 穩定性。
5. **【鏡頭運鏡】幀率無關指數阻尼 ＋ 前瞻視野 ＋ 直橫屏動態補償 ＋ 螢幕 Dither 防遮擋**
   - 採用 `1 - exp(-k * dt)` 指數平滑跟隨、動態前瞻偏移與受擊／技能短暫 FOV 微衝擊；當前景巨樹或石柱遮擋人物時自動以螢幕像素 Hash Dither 柔化挖空，維持戰鬥視線絕對清晰。

---

## 三、《蒼嵐物語》v3（3D 粉彩高質感場景 × 高清 Q 版多動作角色）借鏡架構設計

結合上述技術盤點與藍圖「RO 黃金 2.5D 混合管線」，v3 核心架構定案如下：

1. **單一 Three.js WebGL2 統一渲染管線（3D 場景 × 3D 空間 Billboard 高清角色）**
   - 不另起 2D Canvas 疊層，主角與怪物以 **帶透明剪裁與受光調整的 3D Upright Billboard** 直接站立於 3D 高低起伏地形上（隨距離微小透視縮放、真實 3D 深度前後遮擋、支援橋上／岸下高低差與地面接觸軟陰影）。
2. **RO 粉彩奇幻「冷暖光影 ＋ 動態點光」著色規範**
   - 延續亮麗粉彩奇幻色盤（主光暖杏晨光 `#fff3d6`、天光冷調粉藍 `#8da7d8`、草坡反彈薄荷綠 `#bce5cb`），使陰影清爽治癒不灰暗；保留 `pLights[4]` 動態點光機制，讓發光水晶傳送陣與後續技能爆發能即時映亮主角與週遭地面。
3. **一次性靜態陰影烘焙 ＋ GPU 風動立體植被**
   - 場景載入時執行 1 次 `2048×2048` 太陽正交深度烘焙並鎖定靜態更新；3,500～6,000 株立體草葉與花叢以 `InstancedMesh` 配合 `onBeforeCompile` / 自訂 Vertex Shader 在 GPU 產生波浪風場。
4. **預留外部 Grok 高清角色動作圖集與 3D 刀光池**
   - 沿用並擴充 `public/assets/manifest.json` 規格，支援「多動作橫排圖集（Action Strip：`Idle`, `Run`, `Attack_1..3`, `Skill_Cast`, `Release`, `Dash`, `Hit`）」與「單張高清去背圖＋程式 3D Billboard 骨架演出」無縫切換，搭配 `Stream` 3D 弧形光刃與 `GlowBatch` 星塵池。

---

## 四、手機瀏覽器最容易掉幀踩雷的 3 個邊界風險與預設解法

| # | 高風險掉幀／崩潰陷阱 | 觸發原因與實測影響 | v3 預設防呆與架構級解法 |
| :---: | :--- | :--- | :--- |
| **1** | **旗艦機高 DPR 像素填充爆炸 ＋ 全螢幕 Bloom 過熱降頻** | 現代手機常見 `DPR = 3` 且豎屏／高解析螢幕總像素破 300 萬，若再疊加 `EffectComposer` + `UnrealBloomPass` 多層 Blur，Fragment Shader 負荷倍增，數十秒內觸發手機散熱降頻掉至 20fps。 | **Pixel-Budget DPR 動態限流 ＋ FPS 看門狗**：以 `Math.min(dpr, cap, Math.sqrt(pixelBudget / (W * H)))` 直接鎖定最高渲染總像素（流暢約 78 萬、均衡約 165 萬、精緻約 265 萬）；連續 40 幀平均幀時高於門檻時自動降調縮放比例。全域預設關閉昂貴全螢幕 Bloom，改用預烘焙星芒貼圖與 Shader 高光對比（桌面高畫質可選 1/4 解析度輕量 Pass）。 |
| **2** | **每幀重繪動態 ShadowMap ＋ 零散 Mesh 造成 Draw Calls 破百** | 每棵樹、每顆石頭與每株草若各建一個 `THREE.Mesh`，加上每幀對整個 3D 地形重跑動態 `ShadowMap` Pass，手機 CPU/GPU Draw Call 提交直接卡死。 | **Draw Calls `< 35` 硬指標 ＋ 一次性陰影烘焙**：所有靜態建築／地形／石柱按材質合併進少數 `BufferGeometry`，草花／欄柵／浮島石塊全面採用 `InstancedMesh`；太陽陰影於進入地圖時一次性烘焙至 `DepthTexture` 並凍結，移動人物與怪物僅使用單一 `InstancedMesh` 地面投影圓盤（騰空高度越高則陰影越小越淡）。 |
| **3** | **2.5D 斜視角大量半透明物件（紙片人／樹冠／草葉／水波／粒子）Overdraw 與排序閃爍 ＋ iOS Context Lost** | 紙片人與樹葉若開標準 `transparent: true`，不僅需 CPU 每幀對上千物件深度排序，還會產生嚴重的 Alpha 混合錯誤（人物透穿樹葉）與重複繪製填滿頻寬；大量 GC 粒子亦會瞬間觸發 Safari 記憶體警告或 `webglcontextlost`。 | **Cutout 深度寫入 ＋ 預分配物件池 ＋ Context Lost 守護**：角色紙片、花草與蓬鬆櫻花樹冠以 `alphaTest` 搭配 WebGL2 `alphaToCoverage` 直接寫入 Z-Buffer（不走半透明排序），前景遮擋採螢幕像素 Hash `discard`；粒子與 3D 刀光嚴格採用預分配固定容量 `Float32Array` 池（零執行期 GC、`depthWrite: false`、限制單點最大螢幕半徑 `<= 25px`），並監聽 `webglcontextlost` 自動暫停與恢復重烘。 |

---

## 五、Milestone 1 實作計畫：「南風高地」單一 3D 極致畫質標竿場景

> **範圍嚴格鎖定**：依藍圖要求，Milestone 1 **只做 1 張「南風高地（Southwind Highlands）」3D 粉彩奇幻標竿場景**，不實作怪物、傷害戰鬥、科技樹或複雜 RPG HUD，全力把「環境光影、地表質感、水域表現、植被層次與攝影機運鏡」拉齊《潮壁飛行》／《Arcana Trials 3D》等級，並通過自動多機位截圖自檢後才進入 Milestone 2。

### 5.1 模組架構規劃（`src/v3/` 獨立隔離開發，不破壞既有線上 v2）

| 模組路徑 | 核心職責與關鍵實作規格 |
| :--- | :--- |
| `src/v3/core/Renderer.ts` | 建立 WebGL2 `WebGLRenderer`（`ACESFilmic` / 線性色彩管線校準）、Pixel-Budget 動態 DPR 縮放、40 幀 FPS 看門狗、一次性 `2048²` `PCFSoftShadowMap` 靜態烘焙管理、`webglcontextlost` 自動恢復與 Draw Call／Triangles／FPS 即時讀數。 |
| `src/v3/shaders/PastelAtmosphere.ts` | 粉彩奇幻 FBM 動態雲海天空盒（蔚藍天頂 → 暖杏粉白地平線、日照雲邊銀邊、雙重柔光日輪、防色帶 Dither），並支持晴晝 ⇄ 晚霞滑順切換（`mood: 0..1`）；輸出含高度衰減與太陽方向 Mie 前向散射的全域指數霧函數。 |
| `src/v3/shaders/PastelSurface.ts` | RO 粉彩冷暖雙色調統一地表／岩壁／遺跡著色器：整合 `2048×2048` Canvas2D 多層手繪風草坡與微斜石板古道紋理（含石縫高光、散落櫻瓣與 Film Grain）、懸崖三頻岩層微雜訊、頂點高度陰影取樣與 `pLights[4]` 動態點光、以及螢幕空間 Hash Dither `cutaway` 防遮擋挖空。 |
| `src/v3/shaders/CrystalWater.ts` | 參考 `潮壁飛行` 升級為 RO 粉彩版的四波干涉清澈溪流與水潭 Shader：淺灘翡翠薄荷藍（`#66e3d4`）→ 深水晴空青藍（`#2896c8`）、雙層波紋泡沫線、岸際白沫 `foam`、視角 Fresnel、水面陽光星點 `gleam` 與即時接岸陰影。 |
| `src/v3/world/SouthwindHighlands.ts` | **三段高低差立體地形與視覺地標建構**：<br>1. **下層翡翠溪谷 & 拱形木石橋**：貼合地形等高線的水岸凹谷、可通視溪流與倒角石墩木橋。<br>2. **中層蜿蜒石板古道 & 風動粉櫻花海**：順山勢起伏的草坡台地、`InstancedMesh` **3,500～5,500 株 GPU 風動立體草葉與小白花**、圓潤多層粉紅櫻花樹與暖綠喬木。<br>3. **上層古代風之遺跡高台 & 蒼嵐共鳴水晶祭壇**：苔蘚石柱遺跡圍繞發光水晶主壇（懸浮緩轉雙層金色符文環＋核心發光水晶＋動態點光源映照石階）、遠景 **3 層漸層剪影山脈＋浮空遠島**。<br>4. **單批次氛圍粒子（`GlowBatch`）**：高空飄落粉櫻花瓣與祭壇周圍緩升青金色魔法星塵。 |
| `src/v3/camera/ShowcaseCamera.ts` | 黃金 RO 2.5D 斜俯視預設運鏡 ＋ 一鍵自動電影巡禮軌道（Showcase Orbit）＋ 手動拖曳旋轉／雙指縮放（指數阻尼平滑、直橫屏 FOV/距離自動補償），左下／右上僅放置極簡可收折「機位預設 / 時段 / 畫質 / 統計」檢視膠囊。 |

### 5.2 自動截圖自檢與多輪迭代驗收流程（Automated Visual QA Loop）

1. **確定性檢視接口**：在頁面掛載 `window.__V3_BENCHMARK__`，提供：
   - `setCameraPreset('gameplay25d' | 'panorama' | 'waterBridge' | 'crystalAltar')`
   - `setMood(value: number)`（測試白晝與黃昏暖霞表現）
   - `getStats()`（回傳即時 `drawCalls`、`triangles`、`fps`、`dpr`、`canvasWidth`、`canvasHeight`）
2. **多解析度自動化截圖腳本**：啟動 Vite 開發伺服器後，透過瀏覽器代理自動在三種裝置尺寸拍攝 4 大標竿機位：
   - Desktop `1280×720`（2.5D 預設遊戲視角、全景鳥瞰、水岸木橋、水晶祭壇＋黃昏氛圍）
   - Mobile Portrait `390×844`（驗證直屏自動 FOV/距離補償與膠囊不重疊）
   - Mobile Landscape `844×390`（驗證橫屏視野與 60fps 穩定配置）
3. **強制驗收門檻（未過關則重調 Shader 與材質重拍，不草率過關）**：
   - [ ] **質感驗收**：地表石磚與草坡呈現清晰手繪筆觸與冷暖對比，無單調純色塊或硬邊方塊感。
   - [ ] **光影驗收**：暗部呈柔和藍紫／薄荷冷調、樹木與石柱在地面與水面投射清晰斜影，水晶祭壇確實照亮周圍台階。
   - [ ] **水體與粒子**：溪流具明顯層次波紋、岸邊白沫與陽光閃爍；櫻花瓣與星塵粒徑柔和自然且無方塊破圖。
   - [ ] **效能與零錯誤**：`drawCalls < 35`、`0` Console／WebGL 報錯、直橫屏均無 UI 裁切或重疊。
