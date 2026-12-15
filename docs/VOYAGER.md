# 立體星界

## 本機執行

使用 pnpm install --frozen-lockfile 安裝相依套件。pnpm dev 會開啟開發伺服器。pnpm build 會先執行 3D 模組的 TypeScript 檢查，再建置到 dist。以 pnpm preview 載入打包結果。網頁需經 HTTP 提供。

## 如何運作

- React 的 App 只掛載一個場景。ThreeArena 和 PixiArena 分別按需載入。切換畫面會移除舊場景，保留同一個 GameEngine 實例。WebGL 2 初始化失敗時會嘗試回到經典畫面。
- src/game/engine.js 保留建構、初始狀態及每步更新的順序。src/game/systems/core 依責任拆分舊引擎與新增的操作、房間流程。每個模組匯出的函式會註冊為 GameEngine 的方法，重名會在載入時報錯。私有輔助函式留在模組內。
- src/three/state.ts 描述場景使用的戰鬥資料。引擎的平面座標 x、y 在場景對應 x、z。高度用於造型與特效。stage.ts 用正交鏡頭追蹤角色，以固定 1/60 秒更新，單幀最多追趕六步。手動作戰開選單會暫停。探索掛機繼續由原有離線系統計算。
- batch.ts 依形狀和材質合併實例。citadel.ts、pavement.ts 建立星界聖所，actors.ts 以分層關節矩陣控制盔甲、四肢、披風與翅膀。frontier.ts 處理四種環境、寶箱、投射物和可擊碎的水晶。overlay.ts 以獨立地面貼圖呈現預警，姓名與數字在螢幕層繪製。
- fragments.ts 按需載入 Rapier，計算碎片重力、旋轉、碰撞與反彈。傷害、移動及敵人 AI 沿用平面規則。無法載入物理模組時仍可進行戰鬥。
- 角色進度沿用 void_chronicle_save_v5。畫面偏好另存於 void.view。若舊版已把 J 或 K 指派給技能，會保留原鍵位並為新動作選未佔用的按鍵。從設定檢視實際對應。

## 兩套畫面的維護方針

3D 是主要畫面。經典 2D（PixiArena）凍結為相容模式，在 WebGL 2 無法使用時自動接手，也可從右上角手動切換。

- 新的敵人、技能特效、場景與介面只需要做在 3D（src/three）。2D 不必跟進，也不要為了 2D 增加新素材。
- 2D 只要求能正常遊玩：遊戲規則都在引擎裡，兩邊共用；2D 遇到沒有對應圖像的東西時要退回替代畫法，不能報錯。
- 新增敵人種類時，在 src/game/render/poses.js 的 KIND_FALLBACK 給它一個借用的圖像與色調即可。tests/engine/classic2d.mjs 會檢查每種敵人都有 2D 圖像。
- 若之後決定完全移除 2D，WebGL 2 失敗時需改成顯示提示畫面，並刪除 PixiArena、src/game/render 與 public/sprites 中只有 2D 使用的素材。

## 程式碼閱讀指引

- src/three 的模型由 Batch.add 與 Batch.joint 逐幀組成。模型裡的數字是局部位移與尺寸（世界單位，英雄約 8 單位高），不是調校值；調校值集中在各檔開頭的具名常數，例如 stage.ts 的鏡頭與縮放、fragments.ts 的碎片物理。
- Batch.add 的最後一個參數是材質：SOLID、EMISSIVE、GLOW、SHADE，說明在 batch.ts 開頭。
- 引擎模組的每個匯出函式都標有 `@this {GameEngine}`，src/game/engine-methods.d.ts 把它們併入 GameEngine 型別。編輯器因此能從 this.xxx() 或 engine.xxx() 跳到定義。新增模組時，同時加到 engine.js 的註冊清單與 engine-methods.d.ts；tests/engine/editor-types.mjs 會檢查兩邊一致。

## 驗證

執行 pnpm test:engine 可跑完整測試。只檢查新增規則可執行 node tests/engine/expedition.mjs。測試涵蓋三擊、星印、格擋窗口、反擊、角色邊界、休整與險途、行走選路、倒數、結算防重複、失敗重試與舊版熱鍵。

瀏覽器驗證時，可依次進入主城、點傳送門、使用滾輪與 WASD、進遠征、按 Esc 比較前後倒數、完成一次選路、擊敗第二階段首領，最後從結算重試。切換到 2D 再切回來，確認角色進度和地點相同。另以窄畫面檢查按鈕和搖桿。
