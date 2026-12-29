# 真人動作捕捉來源與重取方式

《時之殘響》v11.18 的離線動作素材取自卡內基美隆大學圖形實驗室的真人動作捕捉資料庫。原資料為 ASF／AMC，Bruce Hahne 在 cgspeed 發布了適用於 MotionBuilder 的 BVH 轉檔。此專案從 [una-dinosauria/cmu-mocap 的固定版本](https://github.com/una-dinosauria/cmu-mocap/tree/09a07f54f3bbb58797325f009282d0b2048a2871) 取得下列三個片段。動作分類依據[轉檔索引](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/cmu-mocap-index-text.txt)。

## 片段清單

| BVH 原檔 | 動作 | 檔案位元組 | 總幀數 | 可用動作幀（含首尾） |
| --- | --- | ---: | ---: | --- |
| [02_01.bvh](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871/data/002/02_01.bvh) | 步行 | 260091 | 344 | 1–343 |
| [02_03.bvh](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871/data/002/02_03.bvh) | 跑步 | 135012 | 174 | 1–173 |
| [02_07.bvh](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871/data/002/02_07.bvh) | 劍術 | 1706582 | 2252 | 1–2251 |

幀號從 0 起算。第 0 幀是轉檔者加入的 T 字校準姿勢，面向正 Z 軸。動作從第 1 幀開始，每幀約 0.0083333 秒，對應原始 120 Hz 取樣。表中是完整素材範圍，角色重定向時可再剪取步態循環與揮擊。三檔均有 31 個帶通道的關節，共 96 個數值通道。根節點 `Hips` 先記錄 X、Y、Z 位置，旋轉依 Z、Y、X 順序讀取。手指和拇指通道不代表實際量測的手部細節。[BVH 轉檔說明](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt)

## 離線素材工作流程

在專案根目錄以 Python 3.8 以上執行。腳本只使用標準函式庫，從固定版本補齊缺檔，並驗證已存在的檔案。

```powershell
python scripts/fetch_mocap.py
python scripts/fetch_mocap.py --verify-only
```

原檔存於 Git 已忽略的 `art_raw/kinetics/`，不放入瀏覽器公開目錄。第二行可以離線執行。[重取腳本](../scripts/fetch_mocap.py) 逐檔核對位元組數、SHA-256、取樣間隔、幀數與通道數。請保留原始換行符號，避免編輯器重新儲存造成指紋變動。

若本機某個檔案驗證失敗，可只重取該片段。下載內容會先通過驗證才取代舊檔。

```powershell
python scripts/fetch_mocap.py --refresh --clip 02_03
```

安裝遊戲依賴後，如需重建角色動作，執行 `node scripts/retarget_mocap.mjs`。這一步會依照[重定向腳本](../scripts/retarget_mocap.mjs)的剪輯區間，將原始動作套用到 `public/echo/knight.glb` 的角色骨架，更新 `public/echo/mocap.json`。

## 使用條件與致謝

CMU 允許將動作資料用於商業產品，禁止直接轉售資料本身或轉檔版本，並要求避免爬取資料庫。Bruce Hahne 對此 BVH 轉檔未另加限制。[CMU 官方說明](https://mocap.cs.cmu.edu/)、[轉檔者的使用說明](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt)

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

致謝文字沿用 [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) 的建議。
