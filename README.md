# VOID CHRONICLE // 遺跡戰線

一款以 **React 19 + PixiJS 8 + Vite** 打造的暗黑科幻奇幻單機動作 RPG（ARPG），結合「探索區掛機刷素材」與「手動操作頭目討伐 / 深淵高塔」雙循環玩法。

> 線上試玩（啟用 GitHub Pages 後可用）：`https://kongpakho.github.io/void-chronicle-arpg/`

---

## v8.0 星蝕突圍

在據點按「星蝕突圍」即可免費入場，不消耗準備好的合劑。三波共用 90 秒，最後要擊敗緋紅噬星者和援軍。這場挑戰不會解鎖探索區。

- 頭上的藍色箭頭標示你的位置。變成金色並出現「閃現」時按空白鍵，完美閃避可召喚星隕反擊。
- 清完前兩波各選一枚星印，選擇時倒數暫停。進入下一波會重置冷卻並回復 25% 生命。離開或重試會清除本局星印。
- 通關獲得 1,000 分，每剩一秒加 20 分，前五次完美閃避各加 100 分。最高分隨存檔保存。
- 按 Esc 暫停手動戰鬥並開啟指南，再按一次繼續。自動探索期間開選單仍會繼續掛機。
- 舊存檔直接進入據點。桌面版按左上角星芒可重看開場。戰鬥時按右邊「戰備」可展開或收起詳細資料。

[場景素材與生成提示詞](docs/ECLIPSE_ART.md)

## 核心特色

- **雙核心循環（掛機 × 手動挑戰）**
  - **探索區掛機（AFK Farming）**：自動戰鬥刷取區域素材、金幣、裝備與經驗；支援背景分頁與離線收益結算（最長 12 小時）。
  - **手動討伐戰與高塔（Manual Challenge）**：以探索素材鍛造討伐印記挑戰區域頭目，解鎖下一張地圖、專屬戰利品與神話／套裝鍛造。
- **預警動作戰鬥與怪物職責分工**
  - 怪物具備清晰的攻擊前搖預警與角色姿勢切換（待命 / 蓄力 / 攻擊 / 受擊），並區分近戰、衝鋒、重裝守衛、遠程射手（`archer`）與護盾祭司（`warden`）。
- **狀態系統、元素連鎖與深度構築**
  - 16 種主動技能 × 24 顆雙槽符文（形態＋效果 1～3 階）× 15 被動 × 5 核心天賦 × 8 大套裝共鳴（統一部位強化無損繼承），支援印記、灼燒、感電、凍結、破韌處刑、連攜蓄力、閃現取消與掛機 AI 策略編輯器。
- **多層次視聽與產品級保護**
  - PixiJS 8 + Effekseer 3D 技能特效 + 四區專屬場地機制與場景、Web Audio 立體聲混響多層音效與分區動態配樂、4 步新手引導與漸進解鎖、成就與怪物圖鑑，以及含校驗碼匯出／匯入、自動備份與多分頁鎖的存檔保護系統。

---

## 快速開始

### 環境需求
- Node.js 20+（建議 22+）
- `pnpm`（或 `npm`）
- Python 3 + Pillow（僅處理新精靈圖時需要）

### 本機開發
```bash
pnpm install
pnpm run dev
```

### 正式建置與預覽
```bash
pnpm run build
pnpm run preview
```

---

## 基本操作

| 按鍵 | 功能 |
|---|---|
| `W / A / S / D` 或方向鍵 / 滑鼠點擊 | 移動角色 |
| `1` ~ `5` | 施放主動技能 |
| `Space` | 閃現迴避 |
| `R` | 終極技能 |

---

## 美術精靈處理工作流

專案內的 2D 角色姿勢圖集中於 `public/sprites/`：

1. 依 [`docs/ART_PROMPTS.md`](docs/ART_PROMPTS.md) 生成並放入對應檔名至 `public/sprites/`（支援透明底或純白 `#FFFFFF` 背景）。
2. 執行後處理腳本：
   ```bash
   python scripts/prep_sprites.py
   ```
   腳本會自動完成：
   - 外部純白背景與**封閉純白內孔**去背（保留發光核心）
   - 1px 白邊淨化與 512×512 等比置中縮放
   - 將原始非 PNG 圖檔備份至 `art_raw/`
   - 重新生成 `public/sprites/poses.json` 清單

---

## 專案結構

```text
├── .github/workflows/deploy.yml  # GitHub Pages 自動建置與部署
├── docs/
│   ├── DESIGN.md                 # 核心循環與離線掛機設計 (v4)
│   ├── COMBAT_V5.md              # 預警戰鬥與怪物職責設計 (v5)
│   ├── SKILLS_V6.md              # 技能庫、狀態反應與雙符文設計 (v6)
│   └── ART_PROMPTS.md            # 角色姿勢圖生圖指引
├── public/sprites/               # 512×512 透明 PNG 精靈圖與 poses.json
├── scripts/prep_sprites.py       # 精靈圖去背、縮放與 manifest 生成腳本
├── src/
│   ├── App.jsx                   # 主介面與 HUD 狀態串接
│   ├── components/               # 戰鬥、狀態、掛機與系統視窗 UI
│   └── game/
│       ├── engine.js             # 遊戲核心戰鬥引擎與存檔狀態
│       ├── PixiArena.jsx         # PixiJS 8 戰場渲染器
│       ├── constants.js          # 區域、怪物、技能、裝備常數定義
│       ├── idle.js / rng.js      # 離線模擬與可重現亂數
│       ├── save.js / audio.js    # 存檔遷移與音效系統
│       └── render/               # 精靈姿勢、動畫與戰場特效模組
└── vite.config.js                # Vite 設定（含相對路徑 base 支援子路徑部署）
```

---

## 啟用 GitHub Pages 步驟

1. 前往 GitHub 專案的 **Settings → Pages**。
2. 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
3. 推送到 `master`（或在 **Actions** 頁手動觸發 `Build and Deploy to GitHub Pages`）即可自動上線。
