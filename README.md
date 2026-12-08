# VOID CHRONICLE // 遺跡戰線

一款以 **React 19 + PixiJS 8 + Vite** 打造的暗黑科幻奇幻單機動作 RPG（ARPG），結合「探索區掛機刷素材」與「手動操作頭目討伐 / 深淵高塔」雙循環玩法。

> 線上試玩（啟用 GitHub Pages 後可用）：`https://kongpakho.github.io/void-chronicle-arpg/`

---

## 核心特色

- **雙核心循環（掛機 × 手動挑戰）**
  - **探索區掛機（AFK Farming）**：自動戰鬥刷取區域素材、金幣、裝備與經驗；支援背景分頁與離線收益結算（最長 12 小時）。
  - **手動討伐戰與高塔（Manual Challenge）**：以探索素材鍛造討伐印記挑戰區域頭目，解鎖下一張地圖、專屬戰利品與神話／套裝鍛造。
- **預警動作戰鬥與怪物職責分工**
  - 怪物具備清晰的攻擊前搖預警與角色姿勢切換（待命 / 蓄力 / 攻擊 / 受擊），並區分近戰、衝鋒、重裝守衛、遠程射手（`archer`）與護盾祭司（`warden`）。
- **狀態系統與連鎖反應（Skills v6 進行中）**
  - 整合印記、灼燒、感電、凍結、破韌等狀態關鍵字與碎裂、引爆、超載、融解等連鎖反應，搭配頭目屬性親和與破韌處刑機制。
- **PixiJS 8 戰場渲染**
  - 獨立的精靈姿勢載入與淡入淡出切換系統（`poses.json` manifest 驅動，缺圖自動退回底圖，無 404 噪音）。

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
