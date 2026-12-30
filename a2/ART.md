# 第四聲鐘響 · A2 鐘樓

在專案根目錄執行 `pnpm exec vite --host 127.0.0.1 --port 5187`，開啟以下路徑。已匯出的 GLB 和 WebP 可直接使用。

| 畫面 | 路徑 | 本機 Chrome 實拍 |
|---|---|---|
| A2 空景構圖 | /a2.html?mode=empty&clean | [空景](../outputs/a2/transept.png) |
| 初版正面 | /a2.html?mode=empty&clean&original | [初版](../outputs/a2/baseline.png) |
| 新版正面 | /a2.html?mode=empty&clean&front | [同鏡位](../outputs/a2/transept-front.png) |
| 鐘身近景 | /a2.html?mode=demo&clean&pause | [近景](../outputs/a2/transept-bell.png) |
| 戰鬥 | /a2.html?mode=play | [戰鬥](../outputs/a2/transept-play.png) |
| 戰鬥演示 | /a2.html?mode=demo&frame=750&pause&clean | [演示中段](../outputs/a2/transept-action.png) |
| 低畫質 | /a2.html?mode=empty&clean&low | [低畫質空景](../outputs/a2/transept-low.png) |

[第二輪斜視空景](../outputs/a2/cloister.png) 與 [第二輪正面](../outputs/a2/cloister-front.png) 保留供對照。第三輪兩個鏡位都沿用第二輪參數。

## 實戰走位與披風

[同鏡位比較，左舊右新](../outputs/a2/drapery-compare.mp4) · [新版慢放](../outputs/a2/drapery.mp4) · [夾擊命中](../outputs/a2/drapery-impact.png)

- 在 `/a2.html?mode=play` 繞著 Boss 換向、向牆角移動，再按 E 重演。普通接觸保留沿牆方向的移動，Boss 蓄力期間不受推擠。翻滾、突進仍可穿越。迴響的避讓只改畫面，重演位置、換位與判定仍讀取錄影資料，近身時兩者可能有偏差。
- `weight.js` 在原骨架上加速、煞停、側傾及回身。披風延遲跟隨肩線轉動與落地速度。`cast.js` 等三人完成當格姿勢，再由 `drapery.js` 依身體與武器膠囊推開布料。`mantle.ts` 修整被手腕拉長的布褶。
- 執行 `node tests/engine/v11-a2-drapery.mjs` 檢查 128 個場邊接觸案例、完整演武與貼身轉向。披風檢查採用獨立的身體膠囊，略過固定領口，逐頂點與穿戴者及其他在場角色比較。每個角色每格最多各記一次自身與他人碰撞。演武的 3,042 個姿勢中，原有 580 個自身接觸和 79 個他人接觸，新版兩項皆為零。額外 1,319 個貼身姿勢也通過。
- 這些測試未涵蓋全部三角面、披風互碰或背鐘鏤空邊緣。另以 `node tests/engine/v11-a2-clearance.mjs` 檢查 40 段動作的兵器、護甲和地面。

## 第三輪製作筆記

- 前景的 `10 Crossing` 包含兩座分層石柱和尖拱雕飾。遠景的 `11 Nave` 在原有拱廊後補上扶壁、牆體與窗格。圓柱只對稜角大於 1.12 弧度的雙面邊做倒角。
- 玫瑰窗中心在 (-6.53, 3.69, -10.36)。移動窗戶時同步調整體積霧、聚光燈和水面高光的位置。鎖鏈、遠處教堂不投射即時陰影，避免細長陰影穿過戰鬥區。
- 地面烘焙加入剝落、凹坑和礦脈。水面和地面共用高度與粗糙度來界定水窪，低畫質仍使用相同的粗糙度分布。

## 地面與建築

- `scripts/a2_paving.py` 在 Blender 內使用 NumPy 和 FFmpeg 烘焙 32 公尺見方、3072 × 3072 的石板貼圖，包含不等寬石板、破角、細裂和低窪。三張 flags 貼圖共用 UV。ARM 的紅、綠、藍通道分別儲存環境遮蔽、粗糙度和地面高度。
- `scripts/a2-abbey.py` 的 rim 控制石欄和地板邊界。遊戲從匯出的地板取得輪廓，只對平面反射使用簡化網格。牆面滲水、青苔和黃銅磨損在 `a2/abbey.js` 內設定。
- 只修改建築時，可在下方 Blender 指令末尾加上 `-- --reuse-paving`。第一次建置或調整地面時必須完整烘焙，讓本機高度快取與發布圖一致。

## 逐格精修與穿模檢查

目前工作檔為 `art_raw/a2/Polished.blend`。[逐格對照](../outputs/a2/frame-review.html) 和 [同步影片](../outputs/a2/polished40-compare.mp4) 要放在同一個資料夾。左側為 Ensemble，右側為 Polished，兩側採用相同的固定輸入。格號從 0 起算。每秒 24 格的影片對應 60 Hz 原始動作，可按方向鍵前後逐格查看。

- 行者三連斬保留連續 Action。其餘招式各有獨立 Action。精修加入出力前的反向動作、命中後胸肩延遲和回穩。骨架層保留原有接觸時間和腳步定位。深蹲時膝甲朝外旋轉，避免膝尖埋入地面。
- `a2/clearance.js` 依照剛性蒙皮的護甲支點校正離地高度，並調整劍與錘柄的持握方向。這些修正在遊戲中生效。Blender 工作檔使用代用武器，單獨播放不含即時避讓。
- `tests/engine/v11-a2-clearance.mjs` 會檢查 40 段獨立動畫和完整演武。它取樣三條武器縱線與剛性護甲三角面的交叉，另檢查錘頭內部與護甲、武器及披風最低點。刻意排除握柄手和持劍前臂。這是離散取樣，未覆蓋全部布料自碰撞及任意玩家走位。
- 若要由 Ensemble 重建 Polished，執行 `scripts/a2-polish.py`。這會覆寫 Polished，編輯既有工作檔時只需執行下列匯出和驗證。

~~~powershell
$env:BLENDER_USER_RESOURCES=Join-Path (Get-Location) 'art_raw/a2/blender-user'
$blender='./art_raw/a2/tools/blender-4.5.18-windows-x64/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P scripts/a2-export-actions.py -- --polished
node tests/engine/v11-a2-clearance.mjs
node tests/engine/v11-a2-clearance.mjs --json
node tests/engine/v11-a2-clearance.mjs --replay --json
~~~

## 三人全身動作

37 招逐招慢放 (`outputs/a2/ensemble-37.mp4`) 使用遊戲角色、骨架及動畫層，以固定測試輸入展示 13 段行者、16 段迴響、8 段守鐘人動作。每個來源格播放一次，24 fps 相當於原速的 40%。演武實拍 (`outputs/a2/ensemble.mp4`) 和 左舊右新對照 (`outputs/a2/ensemble-compare.mp4`) 使用四段相同演武輸入，關閉戰鬥特效並保留慢動作，供檢視支撐腳及交鋒位置。

- 前一輪的工作檔為 `art_raw/a2/Ensemble.blend`。開檔預覽三人的夾擊。切換單招時在 Action Editor 選擇對應角色名稱，按片段設定播放範圍。行者普攻沿用 `Single sword - J1 J2 J3`，匯出器分割這條連續動畫。其他 37 個 Action 的 `footwork` 屬性分左右腳儲存步法，欄位依序為起步格、落腳格、橫向位置、前後位置、抬腳高度，長度以公分表示。
- `scripts/a2-ensemble.py` 在上一輪骨架上分別編排承重、轉髖、胸肩延遲與回正。遊戲依實際前衝及碰撞修正足底，迴響升空時解除固定，落地後重新取支撐位置。傳送或超出腿長時會重新選取落點。
- 若已編輯 Ensemble，請直接使用以下匯出命令。重新執行 `scripts/a2-ensemble.py` 將以 SingleSword 為底稿重建工作檔。後面章節的 `--sword` 與未附參數指令只用於重建之前的版本。

~~~powershell
$env:BLENDER_USER_RESOURCES=Join-Path (Get-Location) 'art_raw/a2/blender-user'
$blender='./art_raw/a2/tools/blender-4.5.18-windows-x64/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P scripts/a2-export-actions.py -- --ensemble
node tests/engine/v11-a2-ensemble.mjs
node tests/engine/v11-a2-motion.mjs
~~~

## 單手劍三連斬

固定鏡頭實機 (`outputs/a2/footwork.mp4`) 和 舊版在左、新版在右的步法對照 (`outputs/a2/footwork-compare.mp4`) 使用同一塊石板作為參照。演武參數 `?mode=demo&portrait=hero&view=footwork&frame=237&clean` 專供第一套三連斬使用，鏡頭留在原地。

- `scripts/a2-sword.py` 重新編排重心、腰肩與視線。Hero 的 `swordSteps` 屬性存放每隻腳的起步格、著地格、左右與前後位置、抬腳高度，距離以公分表示。`a2/footwork.js` 在遊戲中保留支撐腳的世界座標，依實際前衝距離修正骨盆，急轉、傳送或超出腿長時重新落腳。單按 J 放開後分步回到待機。
- `tests/engine/v11-a2-motion.mjs` 同時檢查七個換步區間的支撐腳水平漂移、抬腳高度、相對於控制器的骨盆位移、轉肩、單刀收腳及連段銜接。

上一輪的 側面實機 (`outputs/a2/single-sword.mp4`) 與 正面新舊對照 (`outputs/a2/sword-compare.mp4`) 先以原速播放，再播四分之一速。演武用 `?mode=demo&portrait=hero&view=blade&frame=237&clean` 查看完整劍路，拖曳可調角度。

- 本機 `art_raw/a2/SingleSword.blend` 的 Hero 使用 `Single sword - J1 J2 J3`，共 32 個主要姿勢。參考 [Renaissance Fence 的斜斬、反向上撩與換架](https://renfence.com.au/bolognese-swordsmanship/bolognese-sword-buckler-curriculum-lesson-2/)，再依遊戲節奏調整。第 5、25、50 格命中，第 18、39 格為兩招共享的銜接姿勢。每段首尾都納入匯出。
- 遊戲沿用原有控制器、接觸時間和腳底校正。主角三段普攻由 Blender 的手腕方向控制劍刃，暫停追蹤目標。其他動作沿用原有流程。上一版 `Convergence.blend` 保留三人共擊的工作區。
- 若需回到單手劍階段，匯出請使用下方的 `--sword`。省略參數會改為輸出上一輪共擊版本。若只調整三連斬，直接修改 SingleSword 的連續 Action，毋須再次建立工作檔。

## Blender 骨骼動畫與共擊

實機片段 (`outputs/a2/convergence.mp4`) 和 前後對照 (`outputs/a2/convergence-compare.mp4`) 使用同一演武時間軸。左側為上一輪，右側為本輪。演武走位往外拉開，因此夾擊之後的 AI 反應也可能不同。兩支皆為 24 fps 無聲剪輯，保留演武慢動作。[第一刀](../outputs/a2/convergence-hit.png)、[夾擊](../outputs/a2/convergence.png)、[落錘](../outputs/a2/convergence-hammer.png) 分別對應側視演武第 480、483、735 格。

- 在 Blender 4.5 開啟本機 `art_raw/a2/Convergence.blend`，第 0–30 格是三人共擊的工作區。第 9 格主角出劍，第 12 格迴響加入，第 15 格 Boss 卸力，第 21 格迴響落地。角色使用基礎蒙皮與武器代用模型，盔甲、髮束、披風和特效由遊戲繪製。
- Action Editor 的 `A2.hero.*`、`A2.echo.*` 各 16 段，`A2.boss.*` 共 8 段。從既有關鍵姿勢起稿，透過 Blender Python 設定骨盆、脊椎、鎖骨、手臂、頸部等骨骼曲線。三段 pincer 另外編排重心、轉肩、握柄和視線。編輯單招時依 Action 長度調整播放範圍，保留名稱和起迄格。
- 匯出器重新開啟存檔，逐格讀取 Blender 求值後相對父骨骼的旋轉和骨盆位置，打包到 `public/a2/convergence.bin`。前 4 位元組是小端序 JSON 標頭長度。後續資料為 60 Hz 的 int16 軌道。位置單位 0.1 mm，旋轉為 XYZW 四元數。
- `actions.mjs` 負責取樣，`weight.js` 保留足底 IK、握劍瞄準和轉招。雙側夾擊需同時符合站位與施法條件，雙劍追蹤當格的左肩甲。其他夾擊使用各招原有的時序和相應的 Blender Action。移動、翻滾、召喚、交換及受創疊加動作繼續使用前一輪系統。可用 `&oldMotion` 關閉 Blender 層作比較。
- 重新匯出既有工作檔只執行下面第一組。第二組會從頭建立工作檔並覆寫人工修改，使用前請另存原稿。

~~~powershell
$env:BLENDER_USER_RESOURCES=Join-Path (Get-Location) 'art_raw/a2/blender-user'
$blender='./art_raw/a2/tools/blender-4.5.18-windows-x64/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P scripts/a2-export-actions.py -- --sword
node tests/engine/v11-a2-motion.mjs
~~~

~~~powershell
node scripts/a2-blocking.mjs
& $blender -b --factory-startup --python-exit-code 1 -P scripts/a2-actions.py
& $blender -b --factory-startup --python-exit-code 1 -P scripts/a2-sword.py
& $blender -b --factory-startup --python-exit-code 1 -P scripts/a2-export-actions.py -- --sword
~~~

## 前一輪戰鬥動作與命中演出

逐招實機剪輯 (`outputs/a2/keyframes.mp4`) 涵蓋連斬、夾擊、落錘和劍陣，長 12.17 秒。左右對照 (`outputs/a2/keyframes-comparison.mp4`) 左側是上一輪，右側是本輪，以同一演武格同步播放。

上一輪 5.5 秒實機預覽 (`outputs/a2/weight.mp4`) 採用演武時間軸第 432 至 760 格，1280 × 720，24 fps，無聲。包含原本演武的慢動作段落。實戰不套用演武時間軸。

| 段落 | 加在 /a2.html 後方的參數 | 實拍 |
|---|---|---|
| 交鋒火花 | ?mode=demo&frame=477&view=flank&pause&clean | [火花](../outputs/a2/keyframes-pincer.png) |
| 首次夾擊 | ?mode=demo&frame=483&view=flank&pause&clean | [命中](../outputs/a2/keyframes-impact.png) |
| 排除光效 | ?mode=demo&frame=483&view=flank&pause&clean&models | [站姿](../outputs/a2/keyframes-stance.png) |
| 連擊 | ?mode=demo&frame=625&view=flank&pause&clean | [斬擊](../outputs/a2/keyframes-sword.png) |
| 落錘 | ?mode=demo&frame=735&view=flank&pause&clean | [落地](../outputs/a2/keyframes-hammer.png) |

- `keyframes.mjs` 按每秒 60 格手工編排主角及迴響各 15 段、Boss 7 段，另有 9 段疊加動作。前者含骨盆、肩轉、握點、武器角度和落腳，後者依序為格數、脊椎前傾、胸部旋轉及側傾、頭部俯仰和武器側傾。移動、翻滾的基礎動作及披風模擬沿用既有系統。
- `sample.mjs` 以保形三次插值取樣。優先採用戰鬥的命中時間，未指定時使用該招自訂的命中格。Boss 的預警類型與時長決定錘法，調整預警時須同步核對 `hammerClip`。
- `stroke.mjs` 以角色各自的動作表控制刀光，日冕劍陣在第 12、24、36 格分別出刀。傷害、連段與錄影位置仍由戰鬥模擬決定。
- `weight.js` 把左右腳、握柄和膝蓋目標交給既有逆向運動學求解器，下一次取樣前先復原骨架。只有新版 A2 角色啟用這層修正和額外披風慣性。
- `contact.mjs` 合併同一擊的重複演出事件。場景在更新骨架後從刀刃取樣火花，保留原本的紅色危險區。畫面減動選項會停用衝擊鏡頭、噴濺和刀光拖尾。
- 執行 `node tests/engine/v11-a2-keyframes.mjs` 檢查各招映射、插值邊界和接觸時間。
- 在專案根目錄執行 `node tests/engine/v11-a2-motion.mjs` 驗證雙腳支撐、迴響騰空、重錘行程及重新開始的姿勢一致性。

## 角色造型

A2 使用 `public/a2/vestments.glb`。主角和迴響共用 Vesper 的板甲輪廓，分別綁定在自己的骨架。Sexton 的背鐘掛在第三節脊椎，指針獨立轉動。服裝和武器使用原角色的動畫與碰撞資料。手指、靴子、內襯及胸口機關沿用既有模型，披風和馬尾沿用動態模擬。

| 預覽 | 加在 /a2.html 後方的參數 | 實拍 |
|---|---|---|
| 主角 | ?mode=demo&frame=204&portrait=hero&pause&clean | [銀甲](../outputs/a2/cast-hero.png) |
| 迴響 | ?mode=demo&frame=474&portrait=echo&pause&clean | [迴響](../outputs/a2/cast-echo.png) |
| Boss | ?mode=demo&frame=204&portrait=boss&pause&clean | [重甲](../outputs/a2/cast-boss.png) |
| 造型階段夾擊存檔 | 動作精修前 | [含光效](../outputs/a2/flank-impact.png) |
| 模型比較 | ?mode=demo&frame=483&view=flank&models&pause&clean | [新造型](../outputs/a2/cast-flank.png) 與 [舊造型](../outputs/a2/cast-before.png) |

`portrait` 會在演示中暫時隱藏其他角色和招式光效，`back` 可轉到背面。迴響需要在錄影重演期間才能看見。`models` 只在演示模式隱藏戰鬥特效。`oldCast` 使用舊造型，`original` 同時使用初版空景和舊造型。

單獨重建裝備時，在專案根目錄執行以下指令。Blender 工作檔 `art_raw/a2/Vestments.blend` 將部件分開排列以便查看。匯出的 GLB 保留各個骨骼的局部座標，勿直接使用展開後的工作檔覆蓋 GLB。

~~~powershell
$env:BLENDER_USER_RESOURCES=Join-Path (Get-Location) 'art_raw/a2/config'
& './art_raw/a2/tools/blender-4.5.18-windows-x64/blender.exe' -b --factory-startup --python-exit-code 1 -P scripts/a2-vestments.py
node tests/engine/v11-a2-vestments.mjs
~~~

## 重建

Windows x64 需 PowerShell、支援 libwebp 的 FFmpeg 和網路。從專案根目錄執行 `./scripts/a2-setup.ps1`。腳本核對 Blender 官方 ZIP 的 SHA256 和 Poly Haven 每張來源圖的 MD5。重新執行會覆寫本機素材、FourthBell.blend、Vestments.blend 和發布資產。手工改模前請另存副本。

已有原圖時只需在 PowerShell 執行以下指令。

~~~powershell
$env:BLENDER_USER_RESOURCES=Join-Path (Get-Location) 'art_raw/a2/config'
& './art_raw/a2/tools/blender-4.5.18-windows-x64/blender.exe' -b --factory-startup --python-exit-code 1 -P scripts/a2-abbey.py
~~~

- [Blender 4.5.18 LTS 免安裝版](https://download.blender.org/release/Blender4.5/blender-4.5.18-windows-x64.zip) 和工作檔 `art_raw/a2/FourthBell.blend` 留在本機。發布檔放在 `public/a2`。
- [Stone Pathway 02](https://polyhaven.com/a/stone_pathway_02) 和 [Monastery Stone Floor](https://polyhaven.com/a/monastery_stone_floor) 由 Amal Kumar 製作。[Mossy Rock](https://polyhaven.com/a/mossy_rock) 由 Rob Tuytel 製作。三套均為 [Poly Haven CC0](https://polyhaven.com/license)。
- Blender 腳本產生幾何、材質槽和預覽色。實際 PBR 貼圖、時鐘、燈光、倒影、遠景和雨霧由 abbey.js 載入。若調整地面 UV，須同步更新 waterPlane 的平面座標換算，讓積水對準石縫。
- 低畫質參數 `&low` 關閉平面反射和投影，減少雨絲。缺少 HDR 多重採樣支援的裝置使用直接渲染，略過後製體積霧和反射。低畫質仍載入同一組模型和貼圖。
- [A2 原始概念圖](../outputs/art-direction/A2-pincer.png) 用來比較斜向構圖、鐘面位置及冷暖明暗。空景預覽使用斜視角，遊玩保留既有相機與操控方向。
