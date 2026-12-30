# 交接文件（給接手的 AI / 開發者）

## A2「第四聲鐘響」獨立試玩場

**暫停開發，保留現況。** 下次先讀 [十輪複核與復現步驟](docs/A2-REVIEW.md)。首要問題是迴響的畫面位置與命中判定不一致。待辦均尚未實施，請保留原始錄影與存檔相容性。

Phase 2.1 至 2.6 在本機分支 codex/a2-fourth-bell。a2.html 與 index.html 共同建置，原遠征仍用原場景。見 [A2 操作與驗收](docs/A2.md)。a2/encounter.mjs 共用 campaignDuel，使用獨立場界與首領數值。改動速度或傷害後先跑 node tests/engine/v11-a2.mjs，重查時間軸、工坊片段與音畫同步。

以[俯視夾擊概念圖](outputs/art-direction/A2-pincer.png)和[實機驗收表](outputs/art-direction/README.md)為準。雨夜鐘樓、溼石鐘面、紫披風騎士與青色迴響從兩側出劍，暖金與青色劍路在守鐘者身上交會。其他地城風格尚未決定。目前是美術定向，v11.22 尚未套用。

## v11.22 技能重演、共鳴與夾擊

每段技能以當下的範圍和威力記錄在 Frame.pulse。echoSkill.ts 共用命中判定，combat.ts 的 remember 只讓主分身重演技能，換位時一起平移尚未播放的範圍。C、X 為 50%，R 為 35%，V 只記首擊作為共鳴標記。技能與普攻可以互相配對，沿用處決、星印與首領階段規則。

驗證用 node tests/engine/v11-echo-skill.mjs。另跑 pnpm run test:v11、test:echo、typecheck、build。練習場選長劍第一戰技，先 C，滿四秒後 E 接 X，觀察共鳴提示和架勢。

## v11.21 OpenGame 普攻

[素材準備與驗證](docs/OPENGAME.md)。由 stage.ts 載入本機動作，openGameCuts.ts 按命中時間分段取樣。weaponMotion.ts 在握柄過渡前套用手腕路徑，knight.ts 每幀先還原上身再混合新姿勢。普攻期間停用重疊的 CMU 揮擊，保留走跑、腳步與技能。沒有動作包時沿用原版。

## v11.20 世界與戰鬥特效

`play.ts` 在清除每個模擬步的事件前呼叫 `world.observeEffects`。`worldEvents.ts` 依命中、星技、技能和首領事件排出最多八個效果。`worldEffects.ts` 負責戰場光跡和簡化畫質，`worldPool.ts` 管理重用和釋放。一般戰鬥最多三個世界特效模組同時出現，技能或預警期間限制為一個。武器模組另計。`town.ts` 處理星門、鐵匠鋪、等級及遠征裝備獎勵。

執行 `pnpm run test:v11` 和 `pnpm run build`。在 Vite 開啟 [109 款 WebGL 測試](http://127.0.0.1:5175/tests/vfx/library.html?audit)、[世界特效](http://127.0.0.1:5175/tests/vfx/world.html)及[流暢模式](http://127.0.0.1:5175/tests/vfx/world.html?low)。圖鑑的繪製次數只代表獨立測試場景。遊戲使用原來的 Three.js r180，外部庫的全部檔案及授權範圍見[來源說明](vendor/00gamedevs/README.md)。

## v11.19 五武器技能特效

`src/three/echo/weaponLibrary.ts` 按武器載入 [00GameDevs 的五個 MIT 模組](vendor/00gamedevs/README.md)，只讀取招式時間、方向和範圍。`weaponSkillFX.ts` 保留 C 武技預警和命中輪廓，`techniqueAccents.ts` 為 15 招 X 和 5 招 V 加上武器專屬效果。沿用 Three.js r180 及 v11 存檔。

執行 `pnpm run test:v11`、`pnpm run build`，再用 Vite 開啟 [WebGL 圖鑑](http://127.0.0.1:5175/tests/vfx/index.html)檢查 25 招、著色器和資源釋放。加上 `?solo` 可只看外部模組，未使用外部模組的格子會是空白。更新 Three.js 或模組時需重測，尤其是首次施放和低階裝置。

## v11.18 本機整合版

在 `codex/void-chronicle-3d` 的 v10.9 基準上開發。先讀[版本順序與驗收](docs/V11.md)、[移動與擊飛](docs/KINETICS.md)及[蝕月地城攻略](docs/SAGA.md)。v11.0 至 v11.18 使用同一入口 `?v=11`，v10.9 與獨立破勢試煉仍保留。下方 v10.9 的「下一步」是歷史紀錄。

- `stage.ts` 在進入 v11 時並行載入 GLB、CMU 動捕和 Rapier。後兩者可分別回退。`art.mocap` 供 `mocapMotion.ts`、`strikeCapture.ts` 取樣。重建步驟和致謝見[動捕來源](docs/MOCAP_SOURCES.md)。
- `ragdollRuntime.ts` 管理人形的物理生命週期，`ragdollHound.ts` 處理骨犬。傷害與擊飛時序仍由 60 Hz 戰鬥模擬決定。改骨架或判定後請跑 `node tests/engine/v11-performance-flow.mjs` 比對五種載入組合，見[實戰指南與量測](docs/PERFORMANCE.md)。

- `locomotion.ts` 處理 60 Hz 自由跑動。`gait.ts`、`footContacts.ts` 固定支撐腳，`heroBalance.ts`、`weaponMotion.ts` 和 `mantle.ts` 處理重心、握持及布料。殘響重播已記錄的座標與面向，避免再跑一次移動積分。
- `impulse.ts` 以場地碰撞解算水平推力，`tumble.ts` 驅動浮空、倒地、起身及硬直保護，技能暈眩另計。`hurtMotion.ts` 與 `fallMotion.ts` 將命中方位和物理狀態套入角色骨架。觸地只發出一次 `land`，不造成額外傷害。槍兵陪練走 `sparring.ts` 的獨立破勢戰鬥，不讀寫遠征。

- `campaign.readExtra` 將結構完整、含九或十個模組的舊版 `extra.version=1` 資料升級到版本 2，補上技能、蝕月地城和裝備進化。版本 2 必須完整通過驗證。測試遷移請使用獨立連接埠及測試存檔。
- `techniques.ts` 管理五把武器的招式、升級和選用狀態。`techniqueCast.ts`、`techniqueMotion.ts` 和 `techniqueFX.ts` 共用戰鬥時序。`evolution.ts` 保存寶石與幻化設定，依穿戴裝備計算套裝加成，`evolutionLook.ts` 處理外觀。
- `eclipse.ts` 管理五戰路線和獎勵，`eclipseAI.ts`、`eclipseBoss.ts` 與 `eclipseZones.ts` 負責攻擊和預警。`eclipseCourt.ts`、`eclipseLook.ts` 在既有場地與模型上建立地城及三階段造型。以 `node tests/engine/v11-saga-flow.mjs --extended` 驗證兩種模式的跨系統流程。

- [武器庫](docs/WEAPONS.md)以 `arsenal.ts` 管理持有、鍛造和結算掉落。`campaign.readExtra` 讀取只有原九個模組的舊存檔時，補上長劍。已存在但損壞的武器紀錄仍會拒絕載入。遠征只讀取存檔中的裝備，網址的 `weapon` 僅供練習與預覽。
- `Duel.weapon` 仍是共用的鐵匠等級。`Duel.weaponId` 與 `Frame.weapon` 指定武器種類。`weapons.ts` 記錄每段攻擊與武技的時序，`weaponArt.ts` 和 `weaponFX.ts` 依同一戰鬥幀判定及繪製。`weaponMotion.ts` 將模型掛到角色手部，`clashAfterimage.ts` 在換武器後重建殘影。

- [星技與裝備](docs/ARTS.md)分為遠征和預覽。遠征用 `campaign.ts` 從背包取得穿戴狀態，鑄王練習和模型檢視用 `fittingSet` 提供外觀。預覽不寫入裝備或提供屬性加成。
- `astral.ts` 定義星技的傷害時點，`combat.ts` 執行判定，`heroMotion.ts` 和 `astralFX.ts` 依戰鬥時間播放動作與光效。`wornKit.ts` 在原角色骨架掛接四個部位，`gearWake.ts` 處理拖尾與足跡。`showcase.ts` 依部位與品質讀取裝備圖集。

- 在 `src/three/echo/` 中，`expansion.ts` 定義模組介面，`campaign.ts` 註冊十三個持久化模組，`handbook.ts` 與 `guide.ts` 顯示手冊。開發新模組時請同時處理資料驗證、升級與測試。
- `adventure.ts` 控制出發、房間、結算與加成。`journey.ts` 會先複製、驗證、寫入，再更新介面。獎勵只在結算交易發放。保留 `saves.ts` 中的兩個獨立儲存位置，勿在載入失敗時直接覆蓋舊檔。
- `clash.ts` 共用破勢核心，透過 `standaloneClash` 分開試煉選招與遠征星印。解謎房使用一般 Duel。地城差異集中在 `reef.ts`、`reefLook.ts`、`spire.ts`。
- 新增 `pnpm run test:v11`。整合測試位於 `tests/engine/v11-integration.mjs`，檢查進行中舊檔遷移、跨分頁衝突、四路線存檔與領獎。v12.0 尚待真人平衡測試、實機驗收、載入效能分析及發行。

## 2026-12-29　v10.9 GitHub 存檔點

目前可試玩版本為 [`6fc4bfc`](https://github.com/kongpakho/void-chronicle-arpg/commit/6fc4bfced6e87c78a056458e3ab777473162c31c)，包含從 v9.1 基準 `2d06145` 接續的整套 v10.0 至 v10.9、破勢試煉與擴建戰場。交接文件及戰場手冊在後續的文件提交。接手請先核對 `git status --short --branch` 與 `git log -2 --oneline`。

- **分支**　[`codex/void-chronicle-3d`](https://github.com/kongpakho/void-chronicle-arpg/tree/codex/void-chronicle-3d) 對應既有 [PR #1](https://github.com/kongpakho/void-chronicle-arpg/pull/1)，目標為 `master`。本次僅保存至開發分支，未合併或部署 GitHub Pages。
- **重現試玩**　使用 Node.js 24、pnpm 11。首次取回專案先執行 `pnpm install --frozen-lockfile`，再執行 `pnpm run build` 和 `pnpm run preview --host 127.0.0.1 --port 5202 --strictPort`。進入 [星界聖所](http://127.0.0.1:5202/?v=10) 按 M，或直接進入 [破勢試煉](http://127.0.0.1:5202/?v=10&mode=clash)。遊戲只需已封裝的 `public/echo/`，不依賴本機原始素材庫。
- **存檔**　遠征讀寫 `void-chronicle:echo:v10`，格式版本 1。試煉選招只在該局生效，不會改動遠征存檔。保留舊版入口與各自的存檔。瀏覽器進度跟隨來源，切換主機或連接埠前可在聖所匯出備份。
- **驗證**　已從 Git 暫存區單獨匯出遊戲檔案，沿用本機安裝的依賴。建置、`pnpm run test:echo`（27 組）、`pnpm run test:engine`（21 組）及 `node tests/engine/echo-adventure.mjs --extended`（192 趟）皆通過。Vite 仍提示部分分塊超過 500 kB。瀏覽器已通過試煉三戰，驗證遠征外圈、觸控模擬及跨模式回到遠征。
- **下一步**　先保留此版本。下輪可優先比較普通遠征與試煉的首分鐘操作、命中回饋和重玩意願，再決定哪些招式移植到遠征。實體手機長時間幀率、不同裝置音效及真人對新戰鬥節奏的評價尚待驗證。

## 破勢試煉與戰場擴建

新招式、鐵衛撞柱和鑄王熔甲只在試煉。擴大場地、掩體、傳送盤、噴口與小地圖已同步遠征戰鬥房。原本戰場約 136 平方公尺，扣除斜角和實柱後，禮拜堂、鐘樓、熔爐分別約 351、356、416 平方公尺。舊三關速玩、練習、謎題及舊版保留原尺寸。

以下相對於 `src/three/echo/`。

- `journey.ts:134` 聖所入口，`play.ts:29` 獨立建立試煉。`clash.ts:15` 三戰、硬直、破勢和本房重試，`swordplay.ts:41` 按下、放開、連段和取消，`duelWindow.ts:6` 對招，`clashAI.ts:190` 尋路與衝鋒。改手感要一起檢查實際骨架、`clashCut.ts`、`clashAfterimage.ts`、`clashLens.ts`、`audio.ts` 和輸入回歸。
- `courts.ts:12` 場地資料，`:67` 位移碰撞。`combat.ts:111` 套用場地，`:626` 傳送，`:646` 噴口。`adventure.ts:41` 遠征陣型與箱桶。`world.ts:148`、`stage.ts:75` 切換地面與遠景，`courtView.ts:198`、`courtHUD.ts:124` 顯示地形及小地圖。改邊界後應複測射線、舊房切換、失敗重試與殘響位移。
- 取回專案後，用瀏覽器開啟 [戰場手冊](outputs/clash/fieldbook.html) 可切換改動前後的實機畫面。GitHub 上可直接讀取 [驗證紀錄](outputs/clash/QA.md)、[固定輸入比較](outputs/clash/balance.txt) 與 [操作說明](docs/ECHO.md)。舊試玩輸出、原始素材和個人設定保留在本機。

## 先前紀錄　2026-12-29　v10.9 時之殘響

已完成 v10.5 至 v10.9 的角色、戰鬥回饋、場景、鑄王演出、戰鬥介面及畫質調節。[玩法](docs/ECHO.md) 與上述存檔點已涵蓋後續變更。當時的本機對照及測試證據在 `outputs/v10.9/compare.html`、`outputs/v10.9/QA.md`。

以下相對於 `src/three/echo/`。

- `play.ts:180` 接收戰鬥事件，`:203` 管理主迴圈，`:236` 在聖所介面出現前先繪製第一幀。`combat.ts:593` 保留 60 Hz 和 240 格記憶，`:258` 設定轉階熔印，`:621` 跟隨敵方時鐘爆發。遠征資料仍用 `vault.ts` 原格式。
- `mantle.ts:49` 披風和 `:201` 羽飾，`reactions.ts:26` 受力與倒地，`studioOutfit.ts:7` 模型試裝。`impact.ts:18` 產生接觸資料，`:41` 計算命中停頓。`battleMix.ts:26` 沿用 arsenal.mp3 混音，`world.ts:122` 同步角色、劍軌、鏡頭與特效。
- `direction.ts:14` 控制登場、慢動作與結尾，`forgeShot.ts:63` 控制鏡頭與預警。`battleReadout.ts:7` 處理核心狀態，`:17` 標記分身，`:36` 處理傷害浮字。`play.ts:34` 套用設定，`preferences.ts:15` 讀取獨立偏好。畫質由 `pacing.ts` 與 `stage.ts` 共管。
- 已通過建置、17 組 v10、21 組舊版、192 趟延伸遠征以及 1,218 組固定輸入測試。在瀏覽器走完三關速玩、常層五房、跨次載入及領獎，重測直橫觸控、兩種擊倒和 240 個鏡頭案例。隔離測試的 5204、5209 已關閉。
- 待驗證實機手機持續效能、不同音訊裝置的混音與真人平衡。Vite 仍有大分塊提示。首幀初始化已併入載入階段，若要縮短約 2.4 秒的本機啟動時間，先量測著色器與貼圖上傳。

## 先前紀錄　2026-12-29　v10.4 時之殘響

已接完原路線圖的 v10.0 至 v10.4。操作見 [玩家說明](docs/ECHO.md)，當時的驗收紀錄保存在本機 `outputs/v10-final/QA.md`。

### 入口與進度

- `src/main.jsx:1` 分流。`?v=10` 現在由星界聖所出發，`?v=10&mode=trial` 保留三關速玩，`?v=10&mode=practice` 保留鑄王練習，`?v=10&view=models&model=twin` 進模型檢視。根網址仍走 v9。可用 `pnpm dev` 啟動開發版，或在 `pnpm run build` 後執行 `pnpm exec vite preview --host 127.0.0.1 --strictPort --port 5202` 重開本機預覽。
- 以下檔案位於 `src/three/echo/`。`play.ts:15` 管理共用迴圈，`journey.ts:42` 和 `journey.ts:188` 切換聖所、決策與戰鬥。`town.ts:29` 處理走動和互動，`sanctuary.ts:167` 組裝主城，`emberDoor.ts:104` 在通關後開啟燼星門。
- `adventure.ts:30` 開局、`:40` 佈陣、`:88` 結算房間、`:178` 暫停回城、`:203` 驗證遠征。`combat.ts:570` 每秒步進 60 次，`field.ts:14` 處理物件和機關，`fieldView.ts:196` 與 `deepView.ts:78` 建立分岔場景及深層變化。決策畫面於 `journeyUI.ts:169`。
- `progression.ts:89` 計算永久加成，`facilities.ts:105` 負責四個設施。`vault.ts:15` 將人物和一次遠征合併寫入 `void-chronicle:echo:v10`，`archive.ts:22` 提供備份。存檔限定目前來源。房間內中斷時從入口繼續，清場搜索中按「存檔回城」則會保留該房進度。角色整備與委託領獎在結算後開放。

### 驗收與待辦

- `pnpm run test:echo` 11 組、`node tests/engine/echo-adventure.mjs --extended` 192 局、`pnpm run test:engine` 21 組及 `pnpm run build` 通過。`tests/engine/f12.mjs` 隔離舊版音高隨機取樣和場地神龕造成的測量偏差，保留既有 ±15% 門檻，獨立連跑六次一致。
- 正式版在本機瀏覽器分別走通「常層、事件、機關」與「深層、迴廊、精英」，另驗證存讀檔、換裝、三種結算、觸控和舊入口。驗收專用 5204 已停止。5202 保留供本機遊玩。
- 尚待實體手機效能及長時間遊玩平衡驗證。Vite 有大分塊提醒。v11 多世界留待後續規劃。

## 先前紀錄　2026-12-29　v10.2 本機試玩

在 `codex/void-chronicle-3d` 的 v10.1 工作檔上接續開發。當時的試玩入口為 `?v=10`，採用單局狀態，與 v9 的存檔和跨分頁鎖分開。目前的入口見 [試玩說明](docs/ECHO.md)。下方 v9 分支及線上版本資訊為當時紀錄。

- `src/three/echo/combat.ts` 和 `sigils.ts` 處理三派、四秒重演、星印和抽選。1 劍聖、2 殘響、3 時空，E 重演，F 發動一次流派技。前兩戰後各選一枚，R 每局一次重抽。戰間可換派，已取得的星印繼續生效。
- `hud.ts`、`sigilBook.ts`、`controls.ts` 與 `play.ts` 負責顯示、圖鑑、鍵鼠及多指操作。`world.ts`、`stage.ts`、`knight.ts` 和 `bladeTrail.ts` 重用三具獨立骨架與劍軌，`effects.ts`、`pathMarks.ts` 及 `audio.ts` 處理招式回饋。`?v=10&view=models&model=twin` 可同場比較三個模型。
- 接續時可從 `src/three/echo/sigils.ts:78` 的抽選、`combat.ts:414` 的流派技、`combat.ts:456` 的重演、`combat.ts:534` 的時間步進及 `world.ts:111` 的實戰繪製開始。暫停和圖鑑入口見 `hud.ts:107`、`sigilBook.ts:21`。
- Node 24 執行 `pnpm run test:echo`、`pnpm run test:engine` 和 `pnpm run build` 均通過。正式版本機三關已通關，當時的畫面與驗收紀錄在本機 `outputs/v10.2-playtest/QA.md`。手機當時只驗證瀏覽器模擬。戰鬥數值仍供試玩，原路線圖下一階段是 v10.3 地城探索與事件。

## 先前的 v9 紀錄

> 最後更新：2026-12-15　｜　最新進度：**v9.0 立體星界與裂隙遠征**（Three.js 3D 聖所與戰場、J 三段連擊／K 精準格擋與反擊、四重深境「裂隙遠征」、引擎拆成 `systems/core/` 33 個模組；可切回經典 2D）；v8.0 星蝕突圍（90 秒三波試煉、手繪場景與標題）。v9 已試玩檢查，發現 5 個待修問題，見第 6 節。
> ⚠️ v8／v9 在分支 `codex/void-chronicle-3d`，已推送並開成 PR #1（https://github.com/kongpakho/void-chronicle-arpg/pull/1），**尚未併入 master**；線上 GitHub Pages 仍是 v7.4，合併後才會部署 3D 版。
> 先讀這份，再依需要讀 `docs/` 裡的設計文件（3D 架構看 `docs/VOYAGER.md`）。

## 1. 專案是什麼

單機 ARPG 原型，技術是 **React 19 + Three.js 0.180（3D，TypeScript）+ Pixi.js 8（經典 2D）+ Rapier（碎片物理）+ Vite 8**，全部在瀏覽器執行，存檔放在 `localStorage`。預設是 3D 畫面，右上角可切到 2D，兩邊共用同一個 `GameEngine` 與存檔。

核心玩法分兩半：
- **掛機刷素材：** 只有探索區能開自動戰鬥。離線和背景分頁也會累積收益，上限 12 小時。
- **親手討伐：** 區域頭目（討伐戰）、深淵高塔、限時試煉都不能自動。用刷到的素材鍛造討伐印記挑戰頭目；首殺會解鎖下一區、新技能和被動。

## 2. 怎麼跑

```powershell
npx vite --port 5199          # 開發伺服器 → http://localhost:5199/
npm run build                 # 正式建置：先 tsc --noEmit 檢查 src/three/*.ts，再 vite build（輸出到 dist/）
npm run typecheck             # 只跑 3D 模組的型別檢查
npm run test:engine           # 引擎測試：smoke / v5 / a6 / b7 / b8 / c9 / d10 / e11 / f12 / g13 / h14 / i15 / j16 / k17 / l18 / m19 / n20 / eclipse / expedition / editor-types / classic2d，全綠才算通過
python scripts/prep_sprites.py  # 新姿勢圖放進 public/sprites/ 後執行：去背、512×512、更新 poses.json
python scripts/make_mob_art.py  # 從自有角色圖產生衍生魔物圖與第 2～4 區配色（public/sprites/derived/），改過原圖後重跑
```

- 套件管理用 pnpm 10（CI 用 `pnpm install --frozen-lockfile`）。改依賴後要用 `npx pnpm@10 install` 更新 `pnpm-lock.yaml`，否則 CI 會失敗。
- 遊戲內除錯：在左下「戰鬥紀錄」輸入框輸入 `/mats` 可取得素材，輸入 `/runes` 可解鎖／升階全部 24 顆雙槽符文。
- 存檔 key：`void_chronicle_save_v5`（`src/game/save.js` 負責 v3 → v4 → v5 遷移）。畫面偏好另存 `void.view`（`3d`／`classic`）。其他 key：`void_chronicle_backup_v5_0..2`（自動備份）、`void_chronicle_backup_v5_safety`（匯入／還原／重置前備份）、`void_chronicle_corrupt_<時間>`（讀不出來的主存檔原文）、`void_chronicle_meta`（上次匯出時間）、`void_chronicle_tab_lock`（多分頁鎖）。
- 存檔只存在「這個瀏覽器 + 這個網址」：localhost 和 GitHub Pages 是兩份不同的存檔，要用 ⚙ 設定 →「存檔管理」匯出再匯入。

## 3. 檔案地圖

| 路徑 | 內容 |
|---|---|
| `src/game/engine.js`（v9 起約 670 行） | `GameEngine` 只保留建構、初始狀態與每步更新順序 |
| `src/game/systems/core/*.js`（v9） | 依職責拆出的引擎模組（32 個註冊成方法，另有 `shared.js` 放共用常數與工具；例如 `skills`、`damage`、`enemies`、`bosses`、`loot`、`forge`、`waves`、`zones`、`trials`、`expedition`、`controls`、`movement`）。每個匯出函式會註冊成 `GameEngine` 方法，重名在載入時報錯；私有輔助函式留在模組內。每個匯出函式標 `/** @this {GameEngine} */` |
| `src/game/engine-methods.d.ts` | 編輯器型別：把各模組函式併入 `GameEngine`，讓 `this.xxx()`／`engine.xxx()` 能跳到定義。新增模組要同時加到這裡與 `engine.js` 的註冊清單（`editor-types.mjs` 會檢查） |
| `src/game/systems/*.js` | 較早拆出的模組：`deathRecap.js`（戰敗回顧與戰術提示）、`achievements.js`（12 項永久成就評估）、`cpReport.js`（戰力分析與 4+2 套裝搜尋） |
| `src/three/*.ts`（v9） | 3D 渲染：`stage`（正交鏡頭、固定 1/60 秒更新）、`citadel`／`pavement`（星界聖所）、`actors`（分層關節角色）、`frontier`（四種戰場環境、寶箱、投射物）、`overlay`（地面預警、螢幕層文字）、`batch`（實例合併）、`fragments`（Rapier 碎片物理，載入失敗也能玩）、`state`（場景資料型別） |
| `src/components/ThreeArena.jsx`、`VoyagerHud.jsx`、`src/voyager.css`（v9） | 3D 場景掛載（按需載入，WebGL 2 失敗退回 2D）與 3D 版 HUD（裂隙遠征／星蝕突圍入口、功能列、出擊） |
| `src/components/EclipseTrial.jsx`、`src/eclipse.css`、`src/components/title.css`（v8） | 星蝕突圍介面與標題畫面 |
| `src/game/gamepad.js` | 標準 Gamepad API 橋接（左搖桿／十字鍵 360° 移動、按鍵施放與長按蓄力、終極技、切目標、掛機） |
| `src/game/constants.js` | 所有資料與數值：區域、怪物、技能庫 `SKILL_LIBRARY`、被動 `PASSIVE_LIBRARY`、核心天賦 `CORE_TALENTS`、狀態 `STATUS_DEFS`、反應 `REACTION_DEFS`、經濟 `ECONOMY`、平衡參數 `*_TUNING` |
| `src/game/idle.js` | 純函式：掛機收益估算（`estimateFarmRate`、`simulateIdle`、掛機被動 `afkPassiveEffects`）。**改戰鬥強度後要重新校準這裡** |
| `src/game/save.js` | 存檔序列化、載入、版本遷移 |
| `src/game/rng.js`、`items.js`、`audio.js` | 可設種子的亂數、物品工具、音效 |
| `src/game/PixiArena.jsx` | 經典 2D 的 Pixi 渲染主檔（每幀讀引擎狀態來畫）。**已凍結為相容模式**，見第 7 節 |
| `src/game/render/*.js` | 渲染輔助：`zoneDecals`（戰場地面裝飾）、`actorAnim`（程序動畫）、`arenaFx`、`poses`（姿勢圖載入）、`statusFx`（狀態與反應特效）、`skillFx`（新技能特效）、`zoneScenery`（四區場景物件、環境粒子與場地機制）、`mobState`、`draw` |
| `src/App.jsx` | 主介面（HUD、技能列、據點、戰鬥 UI） |
| `src/components/` | `GameIcon`、`SystemModal`（系統視窗主框架）、`SettingsPanel`（設定、音量、自訂快捷鍵與手把說明）、`BountyArchivePanel`（懸賞／成就／圖鑑三合一面版）、`OnboardingUI`（標題開場、新手指引、行動快捷列與 `TouchJoystick` 虛擬搖桿）、`SkillsPanel` / `PresetBar` / `PassivesSection` / `AiStrategySection`、`AfkUI`、`CombatUI`、`StatusUI` |
| `src/styles.css`、`src/panels.css` | 樣式 |
| `public/sprites/` | 角色圖（512×512 透明 PNG）與 `poses.json`；`derived/` 是 `make_mob_art.py` 產生的衍生圖（384 WebP）與 `derived.json` |
| `src/components/itemArt.js` | 裝備名稱 → 底材圖示對照（`ITEM_NOUNS` 每個名詞一個圖示）、魔物圖示名稱 |
| `src/components/ZoneArt.jsx`、`HeroPaperdoll.jsx` | 區域插畫與星域航線（程式繪製 SVG）、角色頁紙娃娃 |
| `tests/engine/` | 引擎測試（node 直接跑，會 stub 掉 localStorage）。`loadouts.mjs`、`bal8.mjs`、`live8.mjs`、`rates.mjs` 是平衡量測腳本 |
| `scripts/prep_sprites.py` | 姿勢圖處理 |
| `.github/workflows/deploy.yml` | GitHub Pages 自動建置與部署（已公開啟用：`https://kongpakho.github.io/void-chronicle-arpg/`） |

## 4. 設計文件

| 文件 | 內容 |
|---|---|
| `docs/DESIGN.md` | v4 核心循環：素材、區域解鎖、討伐戰、掛機規則、離線收益、經濟平衡 |
| `docs/COMBAT_V5.md` | v5 戰鬥：怪物預警與定位、戰鬥介面、姿勢圖規格 |
| `docs/SKILLS_V6.md` | **v6 技能系統（目前進行中）**：狀態與反應、16 技能、符文雙槽、手動技巧、掛機 AI 策略、被動與預設、套裝改版、頭目抗性；第 12 節是分期，第 14 節是 B 期實作契約，第 15 節是實作差異與已知問題 |
| `docs/ART_PROMPTS.md` | 姿勢圖的 AI 生圖提示詞 |
| `docs/VOYAGER.md` | v9 3D 架構：場景掛載、引擎模組註冊、座標對應、渲染分層、物理、存檔與熱鍵相容、驗證步驟 |
| `docs/ECLIPSE_ART.md` | v8／v9 手繪場景素材（`public/textures/*.webp`）與生圖提示詞 |

## 5. 進度

| 階段 | 狀態 | commit |
|---|---|---|
| v4 核心循環（掛機、素材、討伐戰、離線收益） | ✅ | `a320f7a` |
| v5 戰鬥（預警、怪物定位、新怪物、戰鬥 UI、姿勢圖） | ✅ | `d88e299` |
| v6 A 期：狀態、反應、處刑、套裝與威能改版、頭目抗性 | ✅ | `061fd54` |
| v6 B 期：16 技能庫、5 格配置、11 新技能、15 被動、5 核心天賦、3 組預設、存檔 v5 | ✅ | `222108e`、`22cc518` |
| v6 C 期：符文雙槽（形態 + 效果）、符文掉落與升階 | ✅ | `c11beb3` |
| v6 D 期：連攜、蓄力、取消、掛機 AI 策略編輯器 | ✅ | `ebd0067` |
| 裝備與套裝 v7：統一部位強化、總強化套裝共鳴、8 大套裝與全關卡漸進品質掉落 | ✅ | `17b1be7` |
| 高塔從最高樓層續打、探索區記住波次 | ✅ | `5d411b2`、`3e557eb` |
| v7.1：套裝價值計入 CP、換裝整體 CP 預覽；技能頁改版 | ✅ | `2a207e4` |
| 存檔安全：匯出／匯入、本機備份、損毀保護、多分頁鎖、寫入失敗提示 | ✅ | `a2d6883` |
| 前期內容：4 種新敵人、波次事件、波次里程碑、4 個新懸賞 | ✅ | `3078f48` |
| 戰鬥地圖：四區專屬場景物件、環境粒子與場地機制 | ✅ | `3ad7ba3` |
| 視覺素材（Antigravity）：Game-icons 介面圖示、四區地面材質、Kenney 粒子、Effekseer 技能特效 | ✅ | `d6de94d` |
| 美術擴充：48 種裝備底材圖示與稀有度框、衍生魔物圖與區域配色、菁英光邊、區域插畫與航線、角色紙娃娃與套裝光環 | ✅ | `be6c8a2` |
| 美術擴充第 2 批：頭目區域配色、戰場地面裝飾 | ✅ | `b3325b7` |
| v7.2 產品化全面打磨（P0 Bug/規則/合規、標題與新手引導、效能、音畫與終局內容） | ✅ | `3996216` |
| v7.3 架構重構與體驗優化（系統模組拆分、stats 快取、神話保底、自訂鍵位、手把、觸控搖桿） | ✅ | `3996216` |
| v7.4 試玩打磨（批量清理防呆、手機版版面、視窗固定高度、研究頁預覽、文案清理） | ✅ | `3996216` |
| v8.0 星蝕突圍（90 秒三波、完美閃避星隕、手繪場景、標題改版） | ✅ 本機分支 | `73304a2` |
| v9.0 立體星界（Three.js 3D、連擊／格擋／反擊、裂隙遠征、引擎拆 33 模組） | ✅ PR #1 待合併，有待修問題 | `dbedac9` |
| v9.1 3D 程式碼可讀性、引擎模組編輯器型別、2D 凍結方針 | ✅ PR #1 待合併 | 見 PR #1 |

## 6. 待辦（建議順序）

1. **v9 待修問題（2026-12-15 試玩發現，使用者決定暫不修）：**
   1. **裂隙遠征獎勵過高（最優先）：** 免費入場、沒有每日上限、獎勵不隨等級縮放（`systems/core/expedition.js` 的 `_updateExpedition`：1000＋500×險途星幣、150＋75×險途星晶，險途 ≥2 給核心；頭目照常掉裝）。實測 Lv.1 角色亂按約 130 秒通關四層，拿 1,500 星幣、225 星晶與 2 件傳說裝備，等於跳過「刷素材 → 鍛造討伐印記 → 打頭目」的主循環。可考慮：每日首通才給全額、獎勵依最高通關區縮放、或頭目只掉低一階裝備。
   2. **新按鍵沒寫進說明：** J 連擊、K 格擋沒出現在暫停指南的核心熱鍵（`App.jsx` 約 2658 行）、底部按鍵提示（`App.jsx` 約 1975 行）和新手引導（`OnboardingUI.jsx` 第 78、117 行）。
   3. **孢囊巢位置：** 第 1 深境的孢囊巢生在場地圓圈外的左上角，一半被頂部列蓋住，新手可能找不到要清的目標（`_startChamber` 的固定排位 `20 + (i % 3) * 30`、`24 + …`）。
   4. **戰鬥文字重疊：** 打頭目時「破韌」「倒地」與傷害數字疊在同一位置，讀不出來（3D 的 `src/three/overlay.ts`）。
   5. **2D／3D 切換警告：** 離開 2D 時 PixiJS 警告 `TextureSource managed by Assets was destroyed instead of unloaded`（每次約 5～10 則）。重新進入 2D 畫面仍正常，屬於清理方式問題。
2. **v8／v9 分支：** 決定何時合併 PR #1（`codex/void-chronicle-3d` → master）。PR 不跑 CI（工作流程只在推送 master 時觸發），合併後才會建置、測試並部署 3D 版。
3. **下一步建議：** 找 3～5 位沒玩過的人實測前 30 分鐘體驗（標題開場 → 3D 聖所 → 引導 → 探索掛機／裂隙遠征 → 首殺深淵鑄王），收集真實流失與難度曲線回饋。
4. **包體大小（選做）：** v9 建置 chunk：`rapier` 2.2 MB（按需載入）、主程式 `index` 836 KB、3D `stage` 527 KB、`vendor-pixi` 576 KB。可把 `SystemModal` 各分頁改成 `React.lazy`。
5. **掛機自動出售（待決定）：** 設定裡的「低階裝備自動出售／分解」仍會處理比身上更強的裝備（`l18` 測試依賴此行為）。一鍵批量清理已加防呆，自動出售要不要比照辦理需要決定。

### 已完成／已決定事項（2026-12-15 · v9.1 程式碼整理）
- ✅ **3D 程式碼可讀性**：`src/three/*.ts` 用 TypeScript 語言服務安全改名（`e`→`sim`、`b`→`batch`、`h`→`actor`／`hero`、`m`→`mob`、`t`→`time`、`c`→`color`／`ctx`、`T`→`THREE` 等），用 TypeScript 內建格式化補上空格；鏡頭、縮放、震動、畫素預算、碎片物理、標籤字型等調校值改為檔頭具名常數；`Batch.add` 材質參數改用 `SOLID`／`EMISSIVE`／`GLOW`／`SHADE`；`batch.ts`、`actors.ts`、`citadel.ts`、`frontier.ts`、`overlay.ts` 加上說明。只改名稱與排版，畫面行為不變。
- ✅ **引擎模組可跳轉**：各模組匯出函式標 `/** @this {GameEngine} */`，新增 `src/game/engine-methods.d.ts` 把它們併入 `GameEngine` 型別；`tsconfig.json` 改為也涵蓋 `src/**/*.js(x)`（`checkJs` 關閉，不做型別檢查，只供編輯器解析）。新增 `tests/engine/editor-types.mjs` 檢查清單一致。
- ✅ **2D 凍結方針**：3D 為主要畫面、2D 為相容模式（見第 7 節），按鈕提示已註明；新增 `tests/engine/classic2d.mjs` 檢查每種敵人都有 2D 圖像。

### v9.0 試玩檢查紀錄（2026-12-15）
- 測試：`npm run test:engine` 19 組全綠、`tsc --noEmit` 無錯、`vite build` 成功（只有 chunk 大小警告）。
- 實機（Playwright，1440×900 與 390×844）：主控台 0 錯誤；3D 聖所約 94 FPS；WASD 走動、滾輪縮放正常；裂隙遠征連擊、技能、終極技、清場選路（倒數暫停）、險途、頭目、結算與返回據點都正常；Esc 暫停時倒數停止；2D ↔ 3D 來回兩次，角色與存檔一致（`void.view` 正確切換）；手機版 3D 聖所按鈕與功能列都在畫面內。
- 唯一警告：Rapier 初始化參數已棄用（`using deprecated parameters for the initialization function`），不影響運作。
- 發現的問題列在上方待辦第 1 項。

### 已完成／已決定事項（2026-12-15 · v7.4 試玩打磨）
- ✅ **防呆**：背包「清理精良以下／清理史詩以下」不再賣掉比身上裝備更強的物品（`_isGearUpgrade`），預覽與通知會顯示「保留 N 件提升」。
- ✅ **手機版（≤ 560px）**：頂欄改成純圖示按鈕並隱藏鍵盤說明鈕；底欄改兩列（經驗＋AUTO／完整 7 顆技能），原本技能 3～5 與終極技會被裁到畫面外；系統視窗頁尾貨幣不再斷字、關閉鈕縮短；觸控裝置隱藏鍵盤操作說明條，新手引導第 2 步改用觸控文案。
- ✅ **系統視窗固定高度**：寬版視窗改為固定高度，切換分頁（商店 → 研究、背包 → 鍛造）不再忽大忽小、重新置中。
- ✅ **研究頁**：每項研究加上 10 格進度、「目前／下一級」實際加成（`GUILD_BUFFS[].bonusText`，數值與引擎一致並有測試）與資源缺口提示。
- ✅ **文案與標籤**：金幣／星晶掉落不再顯示「[傳說] +4G」（稀有度標籤只給裝備）；移除被動「連攜大師」「蓄能」殘留的「（D 期啟用）」；新角色顯示「深淵高塔：尚未挑戰」而非「第 0 層」；商店素材兌換列改成圖示＋名稱＋持有量並排；一鍵套裝「最高」標籤不再壓到標題。
- ✅ **測試**：新增 `tests/engine/n20.mjs`（14 項）；`b8` 改為檢查 D 期字樣已移除；修正 `d10` 蓄力傷害測試偶發失敗（改為只量釋放那一下的傷害）。

### 已完成／已決定事項（2026-12-15 · v7.2 產品化打磨）
- ✅ **P0 介面與規則止血**：
  - 修復 `.skill-slot` 因 `overflow: hidden` 裁切底欄技能 Tooltip、閃現取消徽章與蓄力環（改用內層 `background-position` 掃光）；
  - 修復探索區／高塔／試煉陣亡時看不到 `<DeathRecap>` 死因回顧與探索退波提示；
  - 修復高塔 4.5s 原地免費復活堆屍漏洞與試煉死亡後計時器照跑躺贏漏洞（高塔改為不可原地復活、試煉死亡直接結算失敗）；
  - 正式版瀏覽器停用 `/mats`、`/runes`、`/gift`、`/chest`、`/heal` 作弊指令（保留開發環境與 Node 測試可用，且 `/heal` 不可在討伐戰復活）；
  - 背包滿保護：神話裝備、保底獎勵（頭目／試煉）與套裝升級不再靜默賤賣或分解，滿鎖定背包時暫時超載保留並提示；
  - 商店盲盒與限時試煉階級改同步「高塔與最高通關探索區」較高者；
  - 修正傳送門未解鎖卡片中間大空白與技能頁切換掛機 AI 視窗縮水跳動；
  - 關閉 `settings.effects` 時真正停用 `EffekseerOverlay` 並加入 `webglcontextlost` 保護。
- ✅ **合規、設定、品牌統一與效能優化**：
  - 設定頁新增正式 **CC BY 3.0 / CC0 / MIT 素材授權與致謝頁**、**主音量／音效／音樂三軌滑桿**、**低階裝備自動「出售／分解」模式切換**、**全螢幕切換**與「展開全部進階系統」開關；
  - 清理殘留品牌與開發期痕跡：統一為 `VOID CHRONICLE // 遺跡戰線`、支援角色自訂名稱（預設「星界行者」，取代 `mumu`）、修正稀有素材 v4 過時文案與動態終極技共鳴提示；
  - 背包 `filteredInventory`、`bulkPreviews`、`equipPreviews` 改由 `bagRev`/`gearRev` 驅動，消除 15Hz HUD 輪詢造成的背包重算雪崩，並優化蓄力期間不重複輪詢；Vite 設定 `manualChunks` 拆分 `vendor-pixi` 與 `vendor-react`；
  - 新增 `≤ 880px` 窄螢幕行動快捷列（迷你血條＋6 大系統入口）。
- ✅ **新手前 30 分鐘體驗**：新增 `OnboardingUI.jsx`，包含新存檔專屬暗黑科幻標題開場卡（含取名）、4 步非侵入式互動引導條，以及 Lv.1 初期右側系統列漸進式解鎖（5 核心入口＋一鍵展開）。
- ✅ **中後期內容與終局收束**：
  - 修復空殼 `shielded` 菁英詞綴（進場 30% 護盾＋每 8 秒再生）；
  - 補齊第 3–4 區專屬 `specialMobs` 與波次事件（`crimson_snipers`、`void_phalanx`），高塔與狂潮試煉隨層數漸進導入新怪池；
  - 新增第 4 區最終頭目專屬原型 `flagship`（星艦審判長）與 3 個專屬招式（`orbitalSweep`、`coreOverload`、`turretBarrage`），各區頭目二階段改召主題援軍，首次擊破第 4 區觸發「全區域制霸」通關榮耀結算；
  - 懸賞頁擴充為「日常懸賞 / 成就里程碑（12 項）/ 怪物與頭目圖鑑（14 種）」三分頁。
- ✅ **音效與美術升級**：
  - `audio.js` 全面重製：加入演算法立體聲混響（ConvolverNode）、母帶壓縮防爆音、高頻音效節流、4 種元素連鎖反應專屬音效，以及 5 種場景主題動態程序配樂（據點＋4 區＋頭目戰鼓點）；
  - 補齊 5 隻正式手繪魔物底圖（`spore_nest`、`bomber`、`sniper`、`charger`、`treasure_imp`）與 3 張缺漏姿勢圖（`hero_hurt`、`crawler_attack`、`hound_hurt`；僅剩 `boss_hurt`、`archer_hurt` 待下次補生），重跑 `prep_sprites.py` 與 `make_mob_art.py`；
  - 新增 `tests/engine/l18.mjs`（41 項斷言）並將核心引擎測試接入 GitHub Actions CI。

### 已完成／已決定事項（2026-12-11）
- ✅ **美術擴充（不花錢、不侵權）**：素材只用 Game-icons.net（CC BY 3.0，已記在 `CREDITS.md`）和程式自製。
  - **裝備**：`ITEM_NOUNS` 每個部位從 4 種擴成 8 種底材，共 48 個圖示（`item_*.svg`）；`itemArt.js` 依名稱字尾對應，舊存檔不用遷移，對不到的名稱退回部位圖示。`ItemIcon` 是稀有度框：史詩脈動、傳說／神話掃光、神話彩虹邊、右下角套裝寶石、左上階級。背包卡片、檢視卡、角色頁、強化與重鑄的部位格都改用它。
  - **魔物**：`scripts/make_mob_art.py` 從自有角色圖產生衍生圖：爆裂爬獸（爬獸換色＋發光爆囊）、裂地衝鋒者（獵犬換色＋雙角）、斷層狙擊手（射手換洋紅色）、孢囊巢（從零繪製），以及爬獸／獵犬／守衛／射手／祭司在第 2～4 區的配色（金／緋紅／翡翠）。選圖順序：區域配色 > 正式圖 > 衍生圖 > 借圖換色；以後放進正式圖（例如 `bomber.png`）會自動優先使用，但正式圖沒有區域配色，要重跑腳本。區域配色進入該區時才載入（`ensureZoneVariants`）。另外加了菁英詞綴色光邊與個體大小 ±5%。傳送門出沒敵種、目標鎖定縮圖也用上新圖。
  - **地圖**：傳送門每張區域卡片頂部有程式繪製的 SVG 插畫（紫曜水晶尖塔、蒼穹斷柱與符文環、緋紅火山與岩漿、翡翠墜毀艦體），未解鎖的變灰並標示；上方加了「星域航線」，顯示解鎖、掛機中、已討伐，點擊捲到該卡片。
  - **角色**：角色頁改為紙娃娃（左右 6 格裝備、點擊前往部位強化），光環顏色依件數最多的套裝（2 件以上），否則依最高稀有度；戰鬥中同樣條件會讓主角帶套裝色光邊（`getGearLook`，在 `items.js`）。
  - 新增 `tests/engine/j16.mjs`（92 項）。
  - **頭目區域配色**（第 2 批）：`make_mob_art.py` 的 `BOSS_HUES` 只把頭目的紅色盔甲換色（色相窗口，黑色部分不動）：第 2 區蒼藍、第 3 區深紫、第 4 區翡翠，512 px，含蓄力／攻擊姿勢。用換色圖時不再套舊的頭目原型色調，二階段光環改用 `BOSS_ZONE_GLOW` 的區域色。高塔依樓層主題同樣套用。
  - **戰場地面裝飾**（第 2 批）：`render/zoneDecals.js` 的 `ZoneDecalLayer`，畫在地面材質之上、場景物件與預警之下。紫曜：發光裂紋、嵌地水晶、碎石；蒼穹：破碎石板與符文圈、斷柱碎塊、金色斷層；緋紅：岩漿殼裂紋、焦痕、玄武岩柱頂、餘燼；翡翠：船體鋼板（鉚釘、警示條紋）、電纜、碎件。每波（高塔每層）換一次排列、淡入 0.8 秒；只在重排或視窗大小改變時重畫，平時只隨鏡頭平移，發光層呼吸。刻意偏暗、避免高飽和，以免和攻擊預警或場地機制混淆；中央半徑 7 留空。
  - **主角換裝外觀**（第 3 批）：`make_mob_art.py` 的 `HERO_LOOKS` 把主角圖切成 3 個區域（色相窗口＋劍刃限 x≥280），產生 512 px 的重新上色覆蓋層（`derived/hero[_pose]__<區域>_<外觀>.webp`，3 個姿勢 × 16 種外觀）。對應規則在 `items.js` 的 `getHeroLook`：劍刃看武器稀有度（普通鋼灰、精良青、史詩紫、傳說＝原圖金、神話緋紅＋發光脈動），披風／髮飾／垂帶看件數最多的套裝（2 件以上，8 套各一色，沒套裝＝原圖紫），盔甲光紋看頭盔與胸甲較高的稀有度（精良＝原圖青）。戰鬥與據點的主角都會疊上覆蓋層（`drawHeroLookLayers`），外觀改變時才載入需要的圖；角色頁紙娃娃用 `HeroFigure`（堆疊圖片），背包檢視卡在會改變外觀時顯示「換上後外觀」前後對照。只改顯示，存檔不變。
  - 尚未做：頭盔、護腕等部位的造型變化（目前只換顏色，不換形狀）。
- ✅ **電影級光影**（第 4 批，設定「電影級光影」`settings.cinematic`，預設開，存檔自動補預設值）：
  - 泛光：`PixiArena.jsx` 把 `renderGlows`／`renderVfx` 多畫一份到加上 `BlurFilter` 的加亮圖層（`glowBloomGraphics` 透明度 0.45、`vfxBloomGraphics` 0.4；更強會讓大招蓋住角色），整個舞台加 `ColorMatrixFilter`（對比 +0.14、飽和 +0.16）。這兩個函式沒有副作用，所以可以畫兩次。
  - `render/atmosphere.js`：用 Kenney 煙霧粒子做的地面流動霧氣（依區域主題上色、邊緣淡入淡出），主角腳下依裝備外觀上色的光圈，場地中央微弱裂隙光。都在地面層，不會蓋住預警。
  - `App.jsx` 的 `.arena-cinema`（純 CSS）：暗角、上下壓暗、斜向光束掃過、細微底片顆粒；血量 30% 以下時紅色心跳邊框（關掉電影級光影也保留）。
  - 介面：頂欄底部流動彩色光線、面板邊框旋轉光點、戰場外框呼吸光、技能格就緒時掃光與懸停浮起、傳送門按鈕掃光；都有 `prefers-reduced-motion` 關閉。
  - 目標鎖定標籤補上孢囊巢、爆裂爬獸、斷層狙擊手、裂地衝鋒者的中文名（原本顯示英文代號）。
  - 沒加外部套件：`pixi-filters` 想裝但本機 `node_modules` 是 pnpm 11 安裝的、CI 要 pnpm 10 的 lockfile，改用 Pixi 內建濾鏡。
- ✅ **技能頁易用化**（`k17.mjs` 增至 73 項）：主動技能分頁頂部新增 `SkillGuide`：技能點數與規則白話說明（每級效果 +8%、Lv.5 冷卻 -10%）、「一鍵分配技能點」（`engine.autoSpendSkillPoints()`：只加已裝備技能，先把全部升到 Lv.5，再補最低的，滿級停止並保留剩餘點數）、下一步建議（可負擔的解鎖、下一個該升的技能，各有一鍵按鈕；點圖示看詳情）、目前配置的連攜（由已裝備技能的狀態與 `REACTION_DEFS` 算出：已能觸發的反應、差一種狀態的反應並指出可換上哪個技能）、「？名詞說明」（狀態、連攜反應、技能類型、符文槽的白話解釋）。另外：配置預設收合成一行（顯示目前預設，點開管理），升級按鈕直接寫「效果 +8%」或「+8%・冷卻-10%」，沒有任何雙槽符文時每列只顯示「符文：尚未取得」（滑鼠提示怎麼取得）。
- ✅ **一鍵套裝搭配**（`k17.mjs` 增至 67 項）：`engine.getSetLoadouts()` 對每個套裝在「已裝備＋背包」裡搜尋整體戰力（含套裝效果）最高、穿 4 件該套（不足 4 件就穿全部，至少 2 件）的組合，其餘部位用最佳散件或另一套 2 件補（4+2）；另有「散裝」＝每部位挑屬性最高、不管套裝。每個套裝試 15 種部位組合 × 8 種補位，約 1 千次戰力計算、實測約 3 ms。回傳每個選項的戰力、差值、要換幾件、各部位物品 id，最高者標 `best`。`engine.equipLoadout(items, label)` 一次穿上（換下的回背包）。介面 `LoadoutPicker`：角色頁戰力分析區（含搭配說明）與背包工具列（精簡版）各一排按鈕，已穿著的反灰、戰力下降的顯示紅字。
- ✅ **UX／關卡／戰力系統 v2**（第 5 批，`tests/engine/k17.mjs` 51 項）：
  - **死因回顧**：`_damageHero(dmg, source)`，來源由 `_damageSource(owner, attackKind)` 產生（場地機制用 `HAZARD_ATTACKS` 命名）；最近 5 秒受擊記在 `_recentHits`。陣亡時 `lastDeath`（`hud.lastDeath`）記下兇手、招式（`DEATH_ATTACK_LABELS`）、致命傷害、5 秒內總傷與主要來源，以及招式專屬提示（`DEATH_TIPS`；沒有對應時依被圍攻與否給通用提示）。探索區重塑橫幅直接顯示「被【X】的「招式」擊倒」與提示；討伐失敗結算卡有 `DeathRecap` 區塊。
  - **連續陣亡退波**（`EXPLORE_PULLBACK`：同一波陣亡 2 次退回 2 波）：`_noteExploreDeath()` 判定、`revive()` 執行；掛機續打點跟著退，里程碑不受影響，不會低於第 1 波。
  - **下一波預告**：清波時 `_waveClearPreview()` 先擲下一波的事件（存在 `_nextWaveEvent`，生成時沿用，所以預告一定準），橫幅列出事件、菁英波、下一個未領的里程碑。菁英波（每 3 波）沒有事件。
  - **掉落提示**：同種貨幣 3 秒內與前 4 筆內任一筆合併並移到最上面，星幣／星晶交替不再洗版。
  - **傷害數字**：同一位置（±2.5）0.35 秒內的新數字左右交錯、逐步上移。
  - **戰力系統 v2**：`getCpReport()` 回傳戰力來源（攻擊／生命／防禦／暴擊／急速依屬性戰力比例拆分＋套裝）與提升建議（背包每部位最佳替換、每部位下一級強化的確切戰力增幅與花費／成功率、差 1 件就啟動的套裝），可負擔的排前面；`autoEquipBest()` 依整體戰力（含套裝）貪婪換裝。角色頁新增 `CpAnalysis`（比例條、建議列一鍵換上／強化／去打造、一鍵最佳裝備），背包工具列有「一鍵最佳裝備」。戰力變動時畫面上方彈出「戰力 A → B ▲N」（`App.jsx` 用 portal 掛到 body，避免被系統視窗蓋住；只用 box-shadow 動畫，因為新插入的 fixed 元素用 transform／opacity 進場動畫在測試瀏覽器會卡在第一格）。

### 已完成／已決定事項（2026-12-08）
- ✅ **戰鬥地圖加強（第 1、2 層）**（原本四區是同一個場地換配色，地圖對玩法沒有影響）：
  - 第 1 層（只改渲染）：`render/zoneScenery.js` 依 `ZONE_THEMES[].id` 畫場景物件（紫曜蘑菇／蒼穹斷柱與符文環／緋紅岩漿裂縫與玄武岩／翡翠船體殘骸與閃燈）與環境粒子，只在戰鬥場景顯示，場地中央保持淨空。
  - 第 2 層（`ZONE_HAZARDS`，只在探索區；討伐戰、高塔、試煉沒有）：第 1 區孢子沼澤（減速 35%，敵我皆是）、第 2 區斷層噴發（約 7.5 秒一條牆到牆預警線，通常穿過主角）、第 3 區岩漿裂口（3 個輪流爆發，附 2 層灼燒）、第 4 區不穩定殘骸艙（主角靠近啟動 1.4 秒引信，半徑 9.5）。也打怪物（`mobPct`，菁英只吃 `elitePct`，寶箱小鬼免疫），可以引怪；主角受到的傷害依當波怪物攻擊力縮放。每波重新擺放；引擎欄位：`engine.hazards`、`_hazardDef`、`_setupHazards()`、`_updateHazards()`、`_hazardHitMobs()`；HUD `hud.hazard`；傳送門卡片與戰鬥左上角都有說明。
  - 殘骸艙原本半徑 13、引信 1.2 秒：實測走路跑不出去，改為 9.5／1.4 秒。
  - 掛機收益重新量測（`live8.mjs`，四區、0.85／1.0／1.3 倍戰力）：估算／實際 0.90～1.20，不需重調。第 4 區 1.3 倍戰力時素材估算偏高約 20%。
  - DPS 量測腳本（`f12.mjs`、`bal8.mjs`、`loadouts.mjs`）會關掉場地機制（`e._hazardDef = null; e.hazards = []`），否則斷層噴發會打到測試木樁；之後新寫的 DPS 量測也要這樣做。
  - 新增 `tests/engine/i15.mjs`（40 項）。
  - 第 3 層（障礙物／掩體、碰撞與尋路）尚未做，建議等新手引導與真人試玩回饋後再評估。
- ✅ **前期內容擴充**（第 1 區約 40 分鐘、第 2 區約 2～3 小時，原本只有 3～4 種重複敵人）：
  - 新敵人（`MOB_TEMPLATES` / `MOB_ATTACKS`）：第 1 區 `bomber` 爆裂爬獸（1 秒引信圓圈後自爆，也炸傷周圍怪物 35% 最大生命；引信中被擊殺則取消）、`spore_nest` 孢囊巢（不移動，每 6 秒孵一隻迷你爬獸，最多 3 隻；掛機 AI 優先打）；第 2 區 `sniper` 斷層狙擊手（保持距離，1.35 秒瞄準線後貫穿光束）、`charger` 裂地衝鋒者（衝到牆邊後暈眩 1.5 秒，受傷 +50%，暈眩算「倒地」所以必定暴擊）。目前借圖換色（`render/poses.js` 的 `KIND_FALLBACK`），生圖提示詞在 `docs/ART_PROMPTS.md`。
  - 區域設定新增 `specialMobs`（第 1 區 40% 加一個孢囊巢、第 2 區 45% 加一個射手）與 `waveEvents`；`EXPLORE_WAVE_EVENTS`（伏擊、孢囊巢穴、星盜潮、菁英雙人組、衝鋒陣列），第 4 波起普通波次 30% 觸發（`WAVE_EVENT_TUNING`），測試可用 `engine._forceWaveEvent` 固定或關閉。
  - `EXPLORE_WAVE_MILESTONES`：每區首次清除第 5／10／15 波給星晶（× 區域 tier）＋保底套裝（史詩／傳說），第 15 波再 +1 技能點；跳過的會在下次清波時補發；記錄在 `zoneProgress[zone].milestones`（存檔已處理），傳送門卡片顯示。
  - 新懸賞：`break_nest`、`wave_push`、`flawless_elite`、`punish_charger`（`unlockZoneId: 'frontier_azure'`，未解鎖時顯示鎖定）。
  - `idle.js`：波次組成加入 `specialMobs` 與孢囊幼獸（迷你獎勵），第 1 區 `KILLS_PER_MIN_BY_TIER` 32 → 35；`live8.mjs` 量測第 1～2 區估算／實際 0.90～1.07。第 2 區在 1.0× 建議戰力掛機約每 4 分鐘陣亡 0.7 次（改版前沒量過，無從比較）。
  - 新增 `tests/engine/h14.mjs`（53 項）。
- ✅ **存檔安全**（以遊戲開發商角度評估後的第一優先：進度只綁在一個瀏覽器、損毀或多分頁都會默默丟進度）：
  - `save.js`：`encodeSaveCode` / `encodeSaveFile` / `decodeSaveText`（`VC5.<base64url>.<FNV-1a 校驗碼>` 或 `.json` 檔，也接受原始存檔 JSON；v3／v4 自動遷移；較新版本、校驗碼不符、缺欄位都會拒絕並給玩家看得懂的訊息）、`writeBackup` / `listBackups`（3 個自動槽輪替 + 1 個安全槽）、`readSave` 讀到損毀主存檔時先 `quarantineCorruptSave` 再改用最新備份、`claimTabLock` / `releaseTabLock`（localStorage 心跳，TTL 15 秒）。
  - 引擎：`exportSave()`、`previewImportSave(text)`、`importSave(text)`、`getSaveBackups()`、`restoreSaveBackup(key)`、`getSaveSafetyInfo()`、`setSaveGuard(fn)`、`blockSaves()`；匯入／還原會先備份、把 `lastSeen` 設成現在（不發離線收益），然後停止存檔等頁面重新載入；`_saveState()` 寫入失敗會提示一次；每 10 分鐘自動備份；`resetSave()` 前先備份。
  - 介面：`src/components/SaveManager.jsx`（設定頁「存檔管理」）；`App.jsx` 管分頁鎖（分頁 id 放 sessionStorage，重新整理不會鎖住自己），失去鎖時顯示全畫面提示，可「改在這個分頁玩」（強制接手後重新載入）。
  - 新增 `tests/engine/g13.mjs`（60 項）。
  - 尚未做：雲端同步（需要後端與帳號）。
- ✅ **v7.1 套裝價值計入 CP**（玩家原本會在「高 CP 散件」和「湊套裝」之間猶豫，因為舊 CP 看不到套裝增傷、卻會扣套裝代價）：
  - `SET_CP_VALUE` / `getSetCpBonus()`（`constants.js`）：每套 2 件、4 件、4 件＋覺醒 III 的 CP 加成比例，共鳴 I／II 內插；技能配置觸發不了時只算 `offFit` 比例（星雷要感電、永霜要凍結〔聖域 4 件＋防禦技也算〕、血蝕要灼燒、影蝕要印記、星艦要星光哨兵／星刃陣、星鑄要可蓄力技能）。沒穿套裝時 CP 不變，`recCp`、`idle.js`、頭目平衡都不用重調。
  - 數值用固定種子的掛機模擬校準（散件要加多少 ATK 才打得出同樣輸出，扣掉套裝急速已算進屬性 CP 的部分）；血蝕是設計估計值（吸血／低血爆發在不受傷的模擬量不到）。
  - 引擎：`_computeStats()` 回傳 `cp`、`statCp`、`setCpBonus`、`setCpParts`；新增 `previewEquipCp(itemId)`、`getEquipCpPreviews()`、`getSetLoadoutFit(setId)`；`_rawCpOnly` 是量測用開關。
  - 介面：背包比較改顯示「目前角色戰力 → 換上後」、套裝件數變化（失去／啟動幾件效果）、「拆套」標記與技能配置不符提示；右側欄套裝卡與角色頁顯示套裝戰力加成。
  - `getItemPower` 權重改成與角色屬性 CP 一致（ATK 3.4、HP 0.42、DEF 3.0、暴擊 14、急速 10）。
  - 新增 `tests/engine/f12.mjs`（43 項，含 6 組實測：4 件套與等 CP 散件的輸出比都在 ±15% 內）。
- ✅ **技能頁改版**：分成「主動技能／被動與天賦／掛機 AI」3 個分頁；主動技能與被動改左右兩欄（左：配置列，固定在畫面上，直接顯示類型、冷卻、狀態、符文名稱與「升級」按鈕；右：清單與詳情卡）；被動空狀態會提示最近的解鎖條件；用語改為「已裝備・1 鍵」「什麼時候自動換成這組」。只改介面，引擎與存檔不變。
- ✅ **裝備與套裝 v7 改版**：
  - **統一部位強化（`slotEnhance`）**：6 大裝備槽位統一升級（`0..+15`，最高總和 `+90`），換裝 100% 無損繼承且背包直接以純基礎數值公平比對；舊存檔已裝備的 `item.enhance` 自動遷移至 `slotEnhance`。
  - **總部位強化解鎖套裝共鳴**：`SET_RESONANCE_TIERS`（總強化 `+12 共鳴 I` 減半 2 件代價並強化核心、`+24 共鳴 II` 強化 4 件聯動、`+42 完全覺醒` 移除 4 件代價並解鎖終極覺醒）。
  - **擴充至 8 大套裝**：保留並升級星雷／血蝕／聖域／星艦，新增 **永霜（凍結碎裂）**、**影蝕（印記連攜處刑）**、**星鑄（蓄力破韌反擊）**、**時潮（冷卻共鳴法術）** 4 套。
  - **全關卡全套裝掉落 + 推圖品質曲線**：解除各區綁定單一套裝，全 4 區均等掉落全 8 大套裝，推圖改由高 Tier 與漸進稀有度權重驅動（第 4 區 T10 精良保底、零白裝、傳說 28% / 神話 12%）；鐵匠定向打造全 8 套通用任一區稀有素材；新增 `tests/engine/e11.mjs`（76 項斷言全綠）。
- ✅ **v6 D 期（手動技巧與掛機 AI 策略編輯器）**：實作連攜層數（0.8s 接異類技能 +1 層、每層 +6%、2.5s 歸零，接上被動 `chain_master` 上限 4→6 層）、長按蓄力（`rift_pierce` 距離 +50% / 傷害 ×1.5、`meteor` 範圍 +40%、`heavy_strike` 短按 ×1.45 → 滿蓄 ×1.8，接上被動 `focus` 蓄力時間 ×0.6 與滿蓄破韌 +30）、閃現取消（收招硬直中閃現立即取消並 +5 共鳴）、掛機 AI 策略編輯器（均衡／安全／爆發 3 預設 + 最多 6 條優先規則、7 條件 × 4 動作、與 Preset 與 v5 存檔雙向同步）、主角蓄力發光與 `dash_cancel` / `charge_release` 特效，以及 `tests/engine/d10.mjs`（124 項斷言全綠）。
- ✅ **v6 C 期（符文雙槽、掉落與升階）**：實作 15 顆形態符文 + 9 顆效果符文全域解鎖與 1→2→3 階升階（2 階 +25%、3 階 +50%、代價不變，滿階補償 120 星晶）、區域頭目掉效果符文／高塔每 5 層與試煉掉形態符文、舊符文無損遷移至雙槽、技能頁雙槽選擇器與結算掉落橫幅、5 種形態 VFX（`whirlwind_slash`、`aftershock`、`guard_burst`、`guardian_aura`、`support_share`）與 `tests/engine/c9.mjs`（150 項斷言全綠）。
- ✅ **終極技比重與主動技重平衡**：`EXTRA_SKILLS.ult.cd` 拉長至 7s（共鳴核心減半）、普攻／擊殺／技能共鳴調降、終極單柱倍率調至 `0.62×`（破韌 `12`），同步提高主動技能倍率與元素親和（狀態／反應傷害 +75%、對帶元素狀態目標傷害 +40%，模擬達 +19～26%），並重新校準 `ZONE_BOSS_CONFIG` 與 `idle.js`（`KILLS_PER_MIN_BY_TIER` 與 `idleKillMult.resonance_core`）。
- ✅ **UI 小修**：技能頁核心天賦槽改讀 `hud.coreSlotRule`；`skillData.effectiveCd` 優先讀 `hud.cooldownMax` 並補上 Lv.5 `-10%` 冷卻與雙槽冷卻修正。
- ✅ **已決定：掛機收益**：暫時維持 v5 後的現狀不調回。
- ✅ **已決定：GitHub Pages**：已轉為公開倉庫並啟用 GitHub Actions Pages 部署（`https://kongpakho.github.io/void-chronicle-arpg/`）。

## 7. 工作慣例（請沿用）

- **使用者偏好：**
  - 用繁體中文溝通。
  - 子代理用 **Sonnet、high 強度**，每份任務說明要完整寫明：讀哪些文件、擁有哪些檔案、欄位契約、測試與建置指令。
  - 一般瀏覽用 Claude in Chrome；跑測試腳本才用 Playwright。
- **多代理並行時依檔案分工，避免互相覆蓋：**

  | 角色 | 擁有的檔案 |
  |---|---|
  | 引擎 | `src/game/*.js`、`src/game/systems/**`（不含渲染） |
  | 介面 | `src/App.jsx`、`src/components/**`、CSS |
  | 2D 渲染 | `src/game/PixiArena.jsx`、`src/game/render/**` |
  | 3D 渲染 | `src/three/**`（TypeScript，改完跑 `npm run typecheck`） |

- **畫面方針（2026-12-15 決定）：** 3D 是主要畫面，經典 2D 凍結為相容模式（WebGL 2 失敗時接手，也可手動切換）。新敵人、技能特效、場景只做 3D；2D 只要能玩、不報錯。新增敵人種類時在 `render/poses.js` 的 `KIND_FALLBACK` 給一個借用圖像（`classic2d.mjs` 會檢查）。細節見 `docs/VOYAGER.md`「兩套畫面的維護方針」。
- **3D 程式碼風格：** 調校值放在檔案開頭的具名常數；模型裡的數字是局部尺寸，不必命名。`Batch.add` 的材質參數用 `SOLID`／`EMISSIVE`／`GLOW`／`SHADE`。

  兩個代理不能同時改 `engine.js`，必要時分波進行。先把欄位名稱寫成契約（參考 `docs/SKILLS_V6.md` 第 14 節），各代理照契約做；介面和渲染一律用 optional chaining，引擎還沒加的欄位也不能 crash。
- **每期的驗收標準：**
  1. `npm run test:engine` 全綠，並新增該期的測試（例如 `c9.mjs`）。
  2. `npx vite build` 成功。
  3. 實際在瀏覽器試玩，console 沒有錯誤。
  4. 平衡：
     - 掛機估算（`idle.js`）和實際打怪差距在 ±25% 以內；
     - 合理的技能配置之間，輸出差距在 ±15% 以內；
     - 區域頭目在 1.0× 建議戰力時勝率約 25～35%，1.3× 時約 90%（測試用 `engine._autoPlayStyle = 'expert'`）。
- **Git：**
  - 每期一個 commit，結尾加 `Co-Authored-By` 行，推送到 `origin master`。
  - `.playwright-mcp/`、`art_raw/`、`dist/`、`node_modules/` 都已列在 `.gitignore`。
- **存檔相容：** 改存檔結構時要寫遷移，不能讓玩家遺失技能點、星幣或已解鎖的內容。
