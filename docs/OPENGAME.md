# v11.21 五武器普攻

[OpenGame 角色資料庫](https://github.com/opengamehq/game-character-database)的 [9 段來源動畫](https://github.com/opengamehq/game-character-database/blob/main/data/animations.json)轉成 11 段騎士動作。長劍使用三段連斬及經典模式的內外斬，巨劍使用三段重武器揮擊，雙刀、長槍和法杖各使用一段動作搭配原有連招。轉身與手腕軌跡依照遊戲的命中幀調速，腳步、武器握點和移動距離由遊戲控制。

## 新環境

安裝專案相依套件後，在專案根目錄執行以下命令，再啟動或重啟 Vite。

```sh
node scripts/retarget_opengame.mjs --fetch
pnpm run test:v11
pnpm run build
```

腳本只下載缺少的 GLB，並比對 SHA-256 前 16 碼。若網路無法下載，從上方目錄取得腳本 hashes 列出的檔案，按動畫 ID 存為 `art_raw/opengame/<id>.glb`，執行 `node scripts/retarget_opengame.mjs` 即可離線轉換。

依 [OpenGame 授權](https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md)，原檔和轉換後的 knight.json 保留於 Git 忽略目錄，請勿單獨散發。建置時 Vite 將騎士動作編入遊戲，遊玩時無需連線素材站。

## 驗證

開啟 `tests/vfx/strikes.html`，暫停後切換「OpenGame」和「原版」比較同一格。進入 v11 練習場可檢查 canvas 的 `data-strikes`。已載入時為 `opengame`，缺檔時為 `procedural`，此時測試會跳過 OpenGame 專項，仍檢查原版動作。動作室使用破勢模式，實戰位移和命中停頓請在練習場確認。
