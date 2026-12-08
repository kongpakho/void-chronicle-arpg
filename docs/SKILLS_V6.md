# 技能系統 v6 設計稿（待審）

> 狀態：**已確認方向（2026-12-07）。** 數字都是起始值，實作後會用模擬重新校準。
> 決定記錄在最後一節。

## 0. 目標

| 現況 | 目標 |
|---|---|
| 5 個固定技能，符文三選一，大約 243 種組合，大多只是數值取捨 | 16 個技能選 5 個帶上場，每個技能 2 個符文槽，玩法明顯分流 |
| 只有「星蝕印記」一種狀態，技能之間幾乎沒有互動 | 5 種狀態關鍵字 + 4 種連鎖反應，技能、套裝、威能都圍繞它們互相牽動 |
| 手動和自動的按法一樣：冷卻好了就按 | 連攜、蓄力、取消、格擋等手動技巧，有明確的上限 |
| 掛機只能開或關 | 可以自訂掛機 AI 策略 |

設計原則：
1. **每個技能回答一個問題：** 「我什麼時候、為什麼要按它？」答案只有「冷卻好了」的技能要重做。
2. **組合比數值重要：** 符文改變技能的形狀或附加狀態，不只是 +10%。
3. **掛機能玩，手動更強：** 預設的掛機 AI 維持目前的掛機效率，手動高手比它快 30～50%。
4. **沿用現有內容：** 舊的 15 個符文大多升格為獨立技能或新符文，玩家已經解鎖的東西不會消失。

---

## 1. 狀態關鍵字

技能、符文、套裝和威能都透過這 5 種狀態互動。

| 狀態 | 圖示 | 施加方式 | 效果 | 持續 / 上限 |
|---|---|---|---|---|
| **印記** | ✦ | 星蝕斬等 | 承受傷害 +18%（沿用現有規則） | 6 秒，不疊層 |
| **灼燒** | 🔥 | 星隕術、荊棘、灼燒符文 | 每層每秒造成 12% ATK | 4 秒（每次施加刷新），最多 5 層 |
| **感電** | ⚡ | 雷鏈、斷空突刺、感電符文 | 被技能命中時，放電打 1 個鄰近敵人（35% ATK，每 0.5 秒最多一次） | 5 秒，最多 3 層（層數 = 放電目標數） |
| **凍結** | ❄ | 相位分身、閃現星雷、凍結符文 | 每層減速 12%；疊滿 5 層變**冰封**：一般怪定身 1.5 秒、精英 0.75 秒；頭目不會冰封，改為破韌 +20 | 4 秒，最多 5 層 |
| **破韌** | ⬡ | 大多數技能都會累積 | 沿用現有破韌條；打滿後倒地（頭目為 4 秒 broken） | — |

### 連鎖反應

對**已有 A 狀態**的目標施加 **B 狀態**時觸發，並消耗兩種狀態。每個目標每種反應有 1 秒冷卻。

| 反應 | 條件 | 效果 |
|---|---|---|
| **碎裂** | 凍結 ≥ 3 層 + 感電 | 以目標為中心爆炸，造成 1.6× ATK 範圍傷害，破韌 +25 |
| **引爆** | 印記 + 灼燒 | 立刻結算剩餘的灼燒傷害 ×1.5，並把 2 層灼燒擴散給周圍 10 單位內的敵人 |
| **超載** | 灼燒 + 感電 | 造成 0.9× ATK 小範圍爆炸，擊退敵人，回復 8 共鳴 |
| **融解** | 凍結 + 灼燒 | 造成 1.2× ATK，目標 3 秒內承傷 +15%（可與印記疊加） |

**常駐規則：處刑。** 對倒地或冰封中的目標，命中必定暴擊。

現有的「裂界爆引爆印記 +1.15×」保留，作為裂界爆專屬的效果，不算連鎖反應。

---

## 2. 技能庫（16 個）

帶上場 **5 個主動技能**（按鍵 1～5，和現在相同），加上固定的 **閃現（Space）** 和 **終極（R）**。

標記說明：🆕 = 新技能；⬆ = 由舊符文升格；其餘為現有技能（數值沿用）。

### 斬擊（近戰）

| 技能 | 冷卻 | 效果 | 狀態 | 手動技巧 / AI 用法 |
|---|---|---|---|---|
| **星蝕斬** | 3.4 s | 前方扇形 1.85× | 施加印記 | 主力填充技。AI：射程內就放 |
| **斷空突刺** ⬆（幻影突刺） | 6 s | 向前直線突進 16 單位，穿透 1.6× | 每個命中施加 1 層感電 | **可蓄力**（最長 1 秒）：距離 +50%、傷害 2.4×。AI：不蓄力，用來拉近距離 |
| **旋刃風暴** 🆕 | 9 s | 2.5 秒內持續旋轉，每 0.25 秒 0.32×，期間移速 -20% | 破韌量高（每次命中 +6） | 可以邊轉邊走位閃預警。AI：附近有 3 隻以上敵人才放 |

### 法術（範圍）

| 技能 | 冷卻 | 效果 | 狀態 | 手動技巧 / AI 用法 |
|---|---|---|---|---|
| **裂界爆** | 6.8 s | 以自身為中心爆發 1.65× | 引爆印記 +1.15×，破韌 | AI：目標有印記時優先放 |
| **星隕術** 🆕 | 11 s | 在**滑鼠位置**延遲 1 秒落下，大範圍 2.8× | 施加 2 層灼燒 | **可蓄力**：範圍 +40%。AI：對準最大的怪群 |
| **雷鏈** 🆕 | 5 s | 閃電在 5 個目標間跳躍，每跳 0.9× | 每跳施加 1 層感電 | 和凍結搭配打碎裂。AI：附近有 2 隻以上敵人就放 |
| **雷暴場** ⬆（星淵雷暴場） | 10 s | 4 秒落雷領域，隨機劈落高暴擊天雷 | 施加感電 | 把怪拉進場內是手動的價值。AI：在原地放 |

### 防禦

| 技能 | 冷卻 | 效果 | 狀態 | 手動技巧 / AI 用法 |
|---|---|---|---|---|
| **虛空盾** | 10.5 s | 34% 最大生命的護盾，持續 6.5 秒，震退周圍 | — | AI：無護盾且血量 < 70% 時放 |
| **反擊架式** 🆕 | 7 s | 0.6 秒的架式。期間被預警攻擊命中 → 完全抵消，反擊 2.2×，共鳴 +15，破韌 +40 | 反擊附帶印記 | **純手動技能**：時機對了是全遊戲最強的防禦；沒擋到東西，冷卻只算 3 秒。AI：只有 30% 機率抓對時機 |
| **相位分身** 🆕 | 12 s | 原地留下分身 4 秒，吸引敵人攻擊；自身移速 +30% 持續 1.5 秒。分身消失時爆炸 1.2× | 爆炸施加 2 層凍結 | 用來甩開包圍、把怪聚在一起。AI：被 4 隻以上敵人包圍時放 |

### 召喚

| 技能 | 冷卻 | 效果 | 狀態 | 手動技巧 / AI 用法 |
|---|---|---|---|---|
| **星光哨兵** | 14.5 s | 召喚自動射擊的哨兵 12 秒 | — | AI：沒有召喚物時放 |
| **星刃陣** ⬆（星刃護衛陣） | 13 s | 3 把光劍繞身切割，破韌高 | — | 適合貼身流 |
| **重力井** ⬆（黑洞奇點） | 12 s | 在**滑鼠位置**生成 3.6 秒黑洞，拉扯聚怪並持續傷害 | 每秒施加 1 層凍結 | 先聚怪再接範圍技。AI：對準最大的怪群 |

### 輔助

| 技能 | 冷卻 | 效果 | 狀態 | 手動技巧 / AI 用法 |
|---|---|---|---|---|
| **靈能脈衝** | 9.5 s | 恢復 28% 生命並擊退周圍 | — | AI：血量 < 55% 時放 |
| **星靈聖域** ⬆ | 12 s | 5 秒法陣，站在裡面每秒回血 6%、攻擊 +26% | — | 考驗站位。AI：在原地放 |
| **血怒超載** ⬆ | 15 s | 獻祭 18% 當前生命，6 秒內攻擊 +36%、暴傷 +35%、吸血 9% | — | 留給破韌窗口或頭目倒地時用。AI：血量 > 60% 且目標是精英以上才放 |

### 技能等級與解鎖

- **技能等級** 1～10，維持用技能點升級。每級傷害或效果 +8%；Lv.5 冷卻 -10%；Lv.10 解鎖該技能的專屬強化（例如雷鏈 Lv.10：跳躍次數 +2）。
- **解鎖來源**（解鎖時花 1 技能點 + 星幣）：

| 來源 | 解鎖的技能 |
|---|---|
| 一開始就有 | 星蝕斬、裂界爆、虛空盾、星光哨兵、靈能脈衝 |
| Lv.4 / Lv.8 | 雷鏈 / 旋刃風暴 |
| 第 1 區頭目首殺 | 斷空突刺、反擊架式 |
| 第 2 區頭目首殺 | 星隕術、重力井 |
| 第 3 區頭目首殺 | 相位分身、雷暴場 |
| 第 4 區頭目首殺 | 血怒超載 |
| 高塔第 10 層 / 第 20 層 | 星刃陣 / 星靈聖域 |

- **更換技能：** 在據點或戰鬥外都可以更換，戰鬥中不能換。

---

## 3. 符文雙槽

每個技能有兩個符文槽：**形態**改變技能的形狀，**效果**附加狀態或特性。
符文是**全域解鎖**：解鎖一次，所有可用的技能都能裝；同一個符文可以同時裝在不同技能上。

### 形態符文（依技能類型）

| 類型 | 符文 | 效果 |
|---|---|---|
| 斬擊 | 三連劍氣（舊符文） | 改為遠程穿透 3 道，每道 0.72× |
| 斬擊 | 重擊 | 可蓄力 1 秒：傷害 ×1.8，冷卻 +30% |
| 斬擊 | 迴旋 | 範圍變成 360°，傷害 -15% |
| 法術 | 擴散 | 範圍 +40%，傷害 -20% |
| 法術 | 集中 | 範圍 -40%，傷害 +45%，破韌 +50% |
| 法術 | 迴響 | 0.55 秒後追加一次 65% 威力的餘震 |
| 防禦 | 爆裂 | 效果結束時爆炸，傷害 = 剩餘護盾量 ×1.0 |
| 防禦 | 荊棘（舊符文星炎荊棘） | 期間每秒對周圍施加 1 層灼燒 |
| 防禦 | 疾行 | 期間移速 +25% |
| 召喚 | 重砲（舊符文軌道重砲） | 改射貫穿雷射，間隔 1.5 秒 |
| 召喚 | 群集 | 數量 +1，單體傷害 -30% |
| 召喚 | 守護 | 召喚物吸引敵人攻擊 |
| 輔助 | 持久 | 效果時間 +50%，強度 -25% |
| 輔助 | 爆發 | 效果時間 -50%，強度 +40% |
| 輔助 | 共享 | 範圍內的召喚物也獲得效果 |

### 效果符文（任何技能可用）

| 符文 | 效果 | 代價 |
|---|---|---|
| 灼燒 | 命中施加 1 層灼燒 | 技能傷害 -10% |
| 感電 | 命中施加 1 層感電 | 技能傷害 -10% |
| 凍結 | 命中施加 2 層凍結 | 技能傷害 -10% |
| 印記 | 命中施加印記 | 冷卻 +10% |
| 吸血 | 傷害的 6% 回復為生命 | — |
| 回饋 | 擊殺返還該技能 1 秒冷卻 | — |
| 共鳴 | 命中時共鳴獲取 +50% | — |
| 破韌 | 破韌 +40% | — |
| 時序（舊符文時空加速） | 冷卻 -20% | 傷害 -15% |

### 取得與升階

- **取得：** 效果符文從區域頭目掉落，每區的掉落池偏向該區的屬性；形態符文從高塔每 5 層和限時試煉掉落。舊存檔已解鎖的符文直接轉換（見第 8 節）。
- **升階：** 重複取得同一個符文會升階，最高 3 階。2 階效果 +25%，3 階效果 +50%（代價不變）。

---

## 4. 手動技巧

| 機制 | 規則 | 手動 vs 自動 |
|---|---|---|
| **連攜** | 技能放完後 0.8 秒內接**另一個類型**的技能 → 連攜 +1 層（最多 4 層），每層讓下一個技能傷害 +6%。2.5 秒沒接上就歸零 | AI 按固定順序放，平均只有 1 層；手動可以維持 3～4 層 |
| **蓄力** | 斷空突刺、星隕術和裝了「重擊」形態的技能可以長按，最長 1 秒；技能按鈕上顯示蓄力圈 | AI 不蓄力 |
| **取消** | 技能收招時按閃現可以立刻取消硬直，取消成功 +5 共鳴 | AI 不取消 |
| **格擋** | 反擊架式（見第 2 節） | AI 只有 30% 機率抓對時機 |
| **指定落點** | 星隕術和重力井以滑鼠位置為中心 | AI 自動對準最大的怪群，但會晚約 0.3 秒 |

---

## 5. 掛機 AI 策略

在「技能」頁加一個「掛機策略」區，最多 6 條規則，由上往下優先判斷：

- **條件：** 自身血量 < X% ／ 有護盾 ／ 沒有護盾 ／ 附近敵人 ≥ N ／ 目標是精英、頭目或祭司 ／ 目標有某狀態 ／ 共鳴已滿
- **動作：** 施放技能 N ／ 不要施放技能 N ／ 優先攻擊某類敵人 ／ 保留終極技給精英以上

另外提供 3 個預設策略：

| 預設 | 行為 |
|---|---|
| **均衡**（預設） | 等同目前的 AI 行為 |
| **安全** | 優先防禦和治療，血量低時後撤 |
| **爆發** | 優先打精英和祭司，終極技只用在精英以上 |

---

## 5.5 被動技能與配置預設

被動是**選擇**而不是數值樹：每個被動都要改變打法。永久的純 % 成長留給「研究」。

### 結構
- **3 個一般被動槽 + 1 個核心天賦槽**。核心天賦槽在 Lv.10 或第 2 區頭目首殺後開放（先達成者）。
- 解鎖方式和主動技能相同（等級、頭目首殺、高塔層數），解鎖花 2 技能點 + 星幣。被動不分等級。
- 戰鬥外隨時可換。

### 一般被動（15 個）

| 類別 | 被動 | 效果 | 解鎖 |
|---|---|---|---|
| 狀態 | 餘燼 | 灼燒上限 +2；帶灼燒的敵人死亡時，把灼燒層數擴散給 8 單位內的敵人 | Lv.6 |
| 狀態 | 永凍 | 4 層凍結即冰封，冰封時間 +30% | 第 1 區頭目 |
| 狀態 | 導體 | 感電放電 +1 目標，放電命中也能觸發反應 | Lv.12 |
| 狀態 | 烙印 | 印記持續 10 秒；帶印記的目標死亡時，印記轉移到最近的敵人 | 一開始 |
| 戰技 | 連攜大師 | 連攜上限從 4 層變 6 層 | 第 2 區頭目 |
| 戰技 | 完美主義 | 完美閃避或格擋後 3 秒，所有冷卻 2 倍速運轉 | 高塔第 5 層 |
| 戰技 | 處刑者 | 「處刑」必暴規則也適用於生命低於 20% 的目標 | 第 3 區頭目 |
| 戰技 | 蓄能 | 蓄力時間 -40%，滿蓄力額外破韌 +30 | 高塔第 15 層 |
| 生存 | 不屈 | 受到致命傷時保留 1 點生命並獲得 1 秒無敵，冷卻 60 秒 | Lv.8 |
| 生存 | 護盾轉化 | 護盾吸收傷害的 20% 轉為共鳴 | 一開始 |
| 生存 | 回春 | 每次觸發連鎖反應回復 2% 最大生命 | Lv.16 |
| 召喚 | 指揮官 | 召喚物數量 +1，自身技能傷害 -10% | 第 4 區頭目 |
| 掛機 | 自動化協議 | **只在自動戰鬥時有效**：擊殺效率 +12% | 一開始 |
| 掛機 | 拾荒者 | **只在自動戰鬥時有效**：素材掉落 +15% | Lv.10 |
| 掛機 | 節能模式 | 離線收益上限 +4 小時（12 → 16 小時） | 高塔第 10 層 |

掛機類被動也算進離線收益（`idle.js` 的估算要讀取它們）。

### 核心天賦（5 個，改變規則、有代價）

| 核心天賦 | 效果 | 代價 | 解鎖 |
|---|---|---|---|
| 玻璃大砲 | 傷害 +35% | 最大生命 -30% | 槽位開放時 |
| 元素親和 | 每次施加狀態多 1 層 | 不帶狀態的傷害 -15% | 第 2 區頭目 |
| 孤狼 | 自身傷害 +25% | 不能帶召喚類技能 | 高塔第 20 層 |
| 守夜人 | 破韌 +80%，倒地時間 +50% | 無法暴擊 | 第 3 區頭目 |
| 共鳴核心 | 每 50 共鳴可放一次 60% 威力的終極技 | 無法放完整的終極技 | 第 4 區頭目 |

### 配置預設
- 最多存 **3 組**完整配置：主動技能 5 格、每個技能的符文、被動 3 格、核心天賦、掛機策略。
- 每組可以命名，並可設為「探索區自動套用」或「討伐戰 / 高塔自動套用」。
- 新存檔預設兩組：「掛機」（探索區自動套用）和「討伐」（討伐戰 / 高塔自動套用），內容相同，讓玩家自己調。

---

## 6. 套裝與傳說威能改版

改成和狀態關鍵字連動，讓裝備選擇和技能配置互相影響。

### 套裝

| 套裝 | 2 件 | 4 件 |
|---|---|---|
| **星雷**（感電流） | 感電放電傷害 +40%、技能傷害 +10%（代價：最大生命 -8%） | 對感電目標暴擊時直接觸發**超載**，不需要灼燒；移速 +15%（代價：防禦 -15%） |
| **血蝕**（灼燒 / 吸血流） | 灼燒層數上限 +2、吸血 5%（代價：護盾強度 -25%） | 生命低於 55% 時，**引爆**和**融解**傷害 +60%（代價：承受傷害 +12%） |
| **聖域**（防禦 / 凍結流） | 最大生命 +22%、護盾強度 +30%（代價：移速 -8%） | 施放防禦技能時對周圍施加 2 層凍結，破韌效率 +45%（代價：暴傷 -18%） |
| **星艦**（召喚流） | 召喚物威力 +32%、冷卻 -12%（代價：本體普攻 -15%） | 召喚物的攻擊會施加你最後使用的效果符文狀態；召喚物數量 +1（代價：斬擊技能威力 -15%） |

### 傳說威能

| 威能 | 新效果 |
|---|---|
| 雷霆連鎖 | 感電放電額外跳 2 個目標 |
| 星墜天罰 | 施放主動技能時 35% 機率落下星隕，並施加 2 層灼燒 |
| 血蝕星汲 | 不變 |
| 終焉處決 | 對倒地或冰封的目標傷害 +38%，擊殺返還全技能 0.9 秒冷卻 |
| 裂界迴響 | 改為對所有法術技能生效（原本只限裂界爆） |
| 哨兵超載 | 不變 |
| 閃現星雷 | 星雷爆炸改為施加 3 層凍結 |
| 極霜碎裂 | **碎裂**反應傷害 +50%、範圍 +30% |

另外，高塔祝福新增 4 個關鍵字祝福，例如「灼燒層數上限 +2」、「感電放電必定暴擊」。

---

## 7. 頭目抗性與弱點

讓「換技能配置去打頭目」有意義，也讓討伐戰更像準備好再上的挑戰。

| 頭目 | 抗性 | 弱點 |
|---|---|---|
| 深淵鑄王（第 1 區） | 灼燒效果 -50% | 凍結 2 倍累積 |
| 蒼穹審判者（第 2 區） | 感電效果 -50% | 灼燒傷害 +30% |
| 緋紅噬星者（第 3 區） | 不會被拉扯（重力井對牠無效） | 印記承傷改為 +30% |
| 旗艦（第 4 區） | 凍結效果 -50% | 感電放電 +2 目標 |

頭目卡片上會顯示抗性和弱點。探索區的一般怪沒有抗性，所以掛機用的配置不受影響。

---

## 8. 存檔遷移（v4 → v5）

| 舊資料 | 轉換成 |
|---|---|
| 技能 1～5 的等級 | 對應技能（星蝕斬、裂界爆、虛空盾、靈能脈衝、星光哨兵）的等級 |
| 已解鎖：幻影突刺 / 星淵雷暴場 / 黑洞奇點 / 星靈聖域 / 血怒超載 / 星刃護衛陣 | 直接解鎖對應技能 |
| 已解鎖：三連劍氣 / 軌道重砲 / 星炎荊棘 | 解鎖對應的形態符文 |
| 已解鎖：時空加速 | 解鎖「時序」效果符文 |
| 舊的技能配置 | 5 格依序帶上星蝕斬、裂界爆、虛空盾、靈能脈衝、星光哨兵，按鍵和現在完全一樣 |

技能點不會損失。

---

## 9. 介面需求

- **技能頁重做：**
  - 技能庫依 5 類分組顯示，鎖住的技能顯示解鎖條件。
  - 5 個配置格，點選或拖曳放入。
  - 每個技能顯示 2 個符文槽，點開可選已解鎖的符文。
  - 狀態關鍵字和反應的說明表。
- **戰鬥 HUD：**
  - 目標身上的狀態圖示，顯示層數和剩餘時間。
  - 連攜計數（×1～×4）。
  - 技能按鈕顯示蓄力圈。
  - 反應觸發時的飄字，用 `status` 類別，例如「碎裂！」。
- **討伐戰卡片：** 顯示頭目的抗性和弱點。
- **掛機策略編輯器**（第 5 節）。
- **被動與配置預設：** 被動槽、核心天賦槽、配置預設的切換與命名（第 5.5 節）。

## 10. 畫面需求

- **狀態外觀：** 灼燒是火苗粒子，感電是電火花，凍結依層數加深藍色，冰封時包上冰塊。
- **反應特效：** 4 種反應各一個特效。
- **新技能特效：** 旋刃風暴、斷空突刺的直線殘影、星隕術落點預示、雷鏈電弧、反擊架式成功時的閃光、相位分身的半透明殘影。
- **主角：** 蓄力時身上發光。

---

## 11. 平衡目標（實作後用模擬校準）

- 在同樣的裝備下，任何合理的 5 技能配置，單體 DPS 和清怪 DPS 都要落在彼此 ±15% 以內，不能有一套明顯最強。
- 專門圍繞反應設計的配置，比沒有反應的配置強 15～30%。
- 預設「均衡」策略的掛機效率維持現在的水準，`idle.js` 的估算繼續有效。
- 手動高手（模擬中的 expert 打法）比掛機快 30～50%。

## 12. 實作分期

每一期都由引擎、介面、畫面三個子代理並行實作，做完我實測後再 commit。

| 期 | 內容 |
|---|---|
| A | 狀態關鍵字、連鎖反應、現有 5 個技能和套裝 / 威能改版、頭目抗性與弱點 |
| B | 技能庫、5 格配置、11 個新技能、被動技能與核心天賦、配置預設、存檔遷移 |
| C | 符文雙槽、符文掉落與升階 |
| D | 連攜、蓄力、取消、掛機 AI 策略 |

---

## 13. 決定記錄

| 問題 | 決定 |
|---|---|
| 主動技能格數 | **5 格**（按鍵 1～5，和現在相同） |
| 更換技能的時機 | 戰鬥外隨時可換 |
| 符文的形式 | 全域解鎖，不佔背包 |
| 反擊架式的 AI | 30% 機率抓對時機 |
| 頭目抗性與弱點 | 要做 |
| 分期 | 照 A → D 依序做 |

---

## 14. Phase B implementation contract (for the engine / UI / renderer agents)

Phase B = §2 skill pool + 5-slot loadout + the 11 new/promoted skills, §5.5 passives + core talents + loadout presets, §8 save migration.
Not in phase B: §3 dual runes (phase C), §4 charge/chain/cancel and §5 AI strategy (phase D).
Charge-capable skills (斷空突刺, 星隕術) cast uncharged in phase B.

Phase B runs in two waves so two agents never edit `engine.js` at the same time:
- **Wave 1:** skill pool, loadout, new skills, migration of skills/runes (engine + UI + renderer in parallel).
- **Wave 2:** passives, core talents, presets (engine + UI in parallel), built on top of wave 1.

### B1. Skill data (`constants.js`)

```js
export const SKILL_TYPES = { slash: '斬擊', spell: '法術', guard: '防禦', summon: '召喚', support: '輔助' }
export const SKILL_LIBRARY = [ // 16 entries
  { id, name, icon, type /* key of SKILL_TYPES */, color, cd, range, mult, desc,
    targeting /* 'self' | 'target' | 'mouse' */, statuses /* status ids it applies, e.g. ['shock'] */,
    unlock: { kind: 'start' | 'level' | 'boss' | 'tower', value /* level number, zone id, or floor */ , label /* e.g. '第 1 區頭目首殺' */ },
    unlockCost: { sp, gold }, // { sp: 0, gold: 0 } for start skills
    legacyKey /* '1'..'5' for the 5 original skills, else undefined */ },
]
export const SKILL_MAP = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, s]))
```

Skill ids:

| id | name | origin |
|---|---|---|
| `slash` | 星蝕斬 | existing (legacyKey '1') |
| `nova` | 裂界爆 | existing ('2') |
| `shield` | 虛空盾 | existing ('3') |
| `heal` | 靈能脈衝 | existing ('4') |
| `summon` | 星光哨兵 | existing ('5') |
| `rift_pierce` | 斷空突刺 | promoted from rune `shadow_pierce` |
| `whirl` | 旋刃風暴 | new |
| `meteor` | 星隕術 | new |
| `arc_chain` | 雷鏈 | new |
| `thunder_field` | 雷暴場 | promoted from rune `thunder_field` |
| `parry` | 反擊架式 | new |
| `decoy` | 相位分身 | new |
| `blade_orbit` | 星刃陣 | promoted from rune `blade_orbit` |
| `gravity_well` | 重力井 | promoted from rune `black_hole` |
| `sanctuary` | 星靈聖域 | promoted from rune `sanctuary` |
| `blood_fury` | 血怒超載 | promoted from rune `blood_fury` |

- `SKILL_RUNES` becomes keyed by **skill id** and keeps only the old runes that were not promoted:
  `slash: [default, tri_wave]`, `shield: [default, flame_thorns, chrono_haste]`, `summon: [default, railgun]`, every other skill `[default]`.
  (Phase C replaces this with dual runes.)
- Keep exporting `SKILLS` as the 5 original skills (with `key`) for any code not yet migrated, but new code uses `SKILL_LIBRARY`.

### B2. Engine state and methods (wave 1)

- `engine.loadout`: array of 5 skill ids; slot index 0–4 ↔ keys '1'–'5'. Default `['slash','nova','shield','heal','summon']`.
- `engine.unlockedSkills`: `{ [skillId]: true }`; `engine.skillLevels`: `{ [skillId]: 1..10 }` (now keyed by id).
- `engine.skillRunes` / `engine.unlockedRunes`: keyed by skill id.
- `engine.cooldowns`: still keyed by slot key `'1'..'5'` plus `dash`, `ult` (so existing HUD code keeps working). Cooldown follows the skill: on `equipSkill` the slot gets that skill's remaining cooldown (track per id in `engine.skillCooldowns`).
- `castSkill(key)`: key `'1'..'5'` → `loadout[key-1]`. Mouse-targeted skills (`meteor`, `gravity_well`) use the last `setPointerWorld` position; auto-battle aims at the densest cluster.
- `unlockSkill(id)` → bool (checks unlock condition, SP, gold).
- `equipSkill(slotIndex, id)` → bool. Only when `scene === 'hub'` or `waveState` is not `'combat'`; if the skill is already in another slot, swap the two slots.
- `upgradeSkill(idOrLegacyKey)`, `setSkillRune(skillId, runeId)`, `unlockSkillRune(skillId, runeId)` accept skill ids (legacy keys map through `legacyKey`).
- Auto-battle uses each skill per the "AI 用法" column in §2, regardless of slot.
- `parry` (反擊架式): `hero.parryTimer` > 0 during the 0.6 s stance; a telegraph or projectile that would hit the hero during the stance is cancelled → counter hit 2.2×, +15 resonance, +40 stagger, applies mark; if nothing was parried, the cooldown is set to 3 s. Auto-battle succeeds 30% of the time (it casts at the right moment only on a 30% roll).
- `decoy` (相位分身): `engine.decoys = [{ id, x, y, life, maxLife }]`; mobs target the decoy while it exists; on expiry it explodes 1.2× and applies 2 chill.

### B3. New VFX entries (`engine.vfx`, aged like existing entries)

| type | fields | used by |
|---|---|---|
| `whirl` | `x, y, radius, color` — follows the hero while `hero.whirlTimer > 0` | 旋刃風暴 |
| `pierce` | `x1, y1, x2, y2, width, color` | 斷空突刺 dash trail |
| `meteor` (existing) | reuse; add `delay` (seconds before impact) so the renderer can show a falling star and a landing marker | 星隕術 |
| `lightning` (existing) | reuse for each 雷鏈 jump | 雷鏈 |
| `parry_stance` | `x, y, color` — while `hero.parryTimer > 0` | 反擊架式 |
| `parry_success` | `x, y, color` | 反擊架式 on a successful parry |
| existing black-hole / thunder-field / sanctuary / blade-orbit / blood-fury visuals | keep, now triggered by the promoted skills | promoted skills |

Decoys are drawn from `engine.decoys` (translucent hero sprite with a fading timer ring).

### B4. HUD (wave 1)

```js
loadout: ['slash', ...],                 // 5 ids
skills: { [id]: { unlocked, level, equippedSlot /* 0..4 or -1 */, canUnlock, lockReason /* string or null */, rune } },
skillRunes, unlockedRunes,               // keyed by skill id
canEditLoadout: boolean,                 // false during combat waves
cooldowns: { '1'..'5', dash, ult },      // unchanged keys
```

### B5. Passives, core talents, presets (wave 2)

```js
export const PASSIVE_LIBRARY = [ // 15, per §5.5
  { id, name, icon, category /* 'status'|'combat'|'survival'|'summon'|'afk' */, desc, afkOnly /* bool */,
    unlock: { kind, value, label }, unlockCost: { sp: 2, gold } } ]
export const CORE_TALENTS = [ // 5, per §5.5
  { id, name, icon, desc, cost /* downside text */, unlock: { kind, value, label }, unlockCost: { sp: 2, gold } } ]
```

Passive ids: `ember, permafrost, conductor, brand, chain_master, perfectionist, executioner, focus, undying, shield_convert, rejuvenate, commander, automation, scavenger, power_saving`.
Core talent ids: `glass_cannon, elemental_affinity, lone_wolf, night_watch, resonance_core`.

Engine:
- `engine.unlockedPassives`, `engine.passives` (3 ids or null), `engine.coreTalent` (id or null), `engine.coreSlotOpen` (Lv.10 or zone 2 boss cleared).
- `unlockPassive(id)`, `equipPassive(slotIndex 0..2, id|null)`, `unlockCoreTalent(id)`, `equipCoreTalent(id|null)`; same out-of-combat rule as `equipSkill`.
- `lone_wolf` blocks equipping summon-type skills (and refuses to equip while one is equipped).
- AFK passives also apply to the offline / background estimate in `idle.js` (`automation` +12% kills, `scavenger` +15% materials, `power_saving` raises the offline cap from 12 h to 16 h).
- Presets: `engine.presets = [{ id, name, autoApply /* 'explore' | 'combat' | null */, loadout, skillRunes, passives, coreTalent }]` (max 3), `engine.activePresetId`. Editing the loadout/passives edits the active preset. `selectPreset(id)`, `renamePreset(id, name)`, `setPresetAutoApply(id, mode)`, `createPreset(name)` (copy of active, max 3), `deletePreset(id)` (not the last one). Entering an explore zone switches to the preset marked `explore`; entering a zone boss / tower / trial switches to the one marked `combat`.
- New saves start with two presets: 「掛機」 (`explore`) and 「討伐」 (`combat`), identical contents.
- HUD adds: `passives, coreTalent, coreSlotOpen, passiveState: { [id]: { unlocked, canUnlock, lockReason, equippedSlot } }, coreState: { [id]: { unlocked, canUnlock, lockReason, equipped } }, presets, activePresetId`.

### B6. Save migration
Bump the save version. v4 → v5 per §8: legacy key-based levels/runes → id-based; promoted runes the player had unlocked → `unlockedSkills`; default loadout = the 5 original skills in their original keys; presets created from the current config. Never lose SP, gold or unlocks.

## 15. 實作差異紀錄（B 期）

實作與模擬校準後，和前面章節不同的地方：

| 項目 | 設計稿 | 實際 | 原因 |
|---|---|---|---|
| 星隕術倍率 | 2.8× | 3.7× | 配置之間的輸出要落在 ±15% |
| 雷暴場每道雷 | 0.92× | 2.3× | 同上 |
| 雷鏈每跳 | 0.9× | 0.6×（同一目標重複命中 0.5×） | 同上 |
| 相位分身爆炸 | 1.2× | 2.2× | 同上 |
| 血怒超載 | 冷卻 15 s、攻擊 +36% | 冷卻 18 s、攻擊 +24% | 原本明顯超標 |
| 星靈聖域 | 冷卻 12 s、攻擊 +26% | 冷卻 14 s、攻擊 +18% | 同上 |
| 護盾轉化 | 吸收傷害 20% 轉共鳴 | 每吸收 1% 最大生命 = 0.5 共鳴 | 原規則在 0～100 的共鳴量表上幾乎沒效果 |
| 守夜人 | 無法暴擊 | 保留「處刑」暴擊，倒地目標額外承傷 +10% | 原規則讓天賦只值 +2% |
| 共鳴核心 | 50 共鳴放 60% 終極 | 50 共鳴放 90% 終極且終極冷卻減半 | 配合終極比重下調後校準至約 +17～23% |
| 元素親和 | 施加狀態 +1 層、無狀態傷害 -15% | 額外增加狀態／連鎖反應傷害 +75%、對帶元素狀態目標傷害 +40% | 讓元素親和在反應配裝達到 +20～30% 核心天賦目標 |
| 終極技與共鳴 | `ult.cd` 1.5s、每柱 0.72× / 18 破韌 | `ult.cd` 7s、每柱 0.62× / 12 破韌，普攻／擊殺／技能共鳴下調並提高主動技能倍率 | 壓低終極技過度佔比，讓主動技與狀態反應成為主體 |
| 自動化協議 | 擊殺效率 +12% | 傷害 +8% 且波次間隔 1.8 → 0.9 s | 純傷害加成只換到 +5% 擊殺 |
| 節能模式 | 僅掛機時生效 | 一直生效 | 離線收益本來就只來自掛機 |
| 連攜大師、蓄能 | — | 資料已在，效果待 D 期啟用 | 依賴 D 期機制 |

備註：終極技佔比過高與「元素親和」收益偏低問題已於 2026-12-08 完成重平衡並重新校準 `idle.js` 與區域頭目數值。

---

## 16. Phase C 實作契約與差異紀錄（雙符文槽、掉落與升階）

- **資料常數（`constants.js`）**：新增 `FORM_RUNES`（15 顆，5 類各 3 顆）、`EFFECT_RUNES`（9 顆）、`DUAL_RUNE_LIST` / `DUAL_RUNE_MAP` / `FORM_RUNES_BY_TYPE`、`RUNE_MAX_RANK = 3`、`RUNE_RANK_MULT = [1, 1.25, 1.5]`、`RUNE_OVERFLOW_CRYSTALS = 120`、`RUNE_LEGACY_MAP`、`ZONE_RUNE_POOLS`、`DUAL_RUNE_TUNING`。
- **引擎狀態與 API（`engine.js`）**：`unlockedDualRunes`（`{ [runeId]: 1..3 }`）、`skillDualRunes`（`{ [skillId]: { form, effect } }`）、`equipSkillRune(skillId, slot, runeId)`、`grantRuneDrop(runeId)`、`getEffectiveSkillMods(skillId)`；HUD 暴露 `unlockedDualRunes`、`skillDualRunes` 與 `lastClearSummary.runeDrop`。
- **掉落來源**：區域頭目通關掉落 1 顆效果符文（依 `ZONE_RUNE_POOLS` 區域偏向加權）；高塔每 5 層（`floor % 5 === 0`）與限時試煉（`survival` / `treasure` / `boss_rush`）通關掉落 1 顆形態符文；重複掉落升階至 3 階，已滿 3 階補償 120 星晶。
- **存檔遷移（`save.js`）**：沿用 `void_chronicle_save_v5` 擴充可選欄位，載入舊 v3 / v4 / v5 存檔時自動將 `tri_wave`、`flame_thorns`、`railgun`、`chrono_haste` 遷移為對應新符文 1 階並保留至 preset。
- **重擊形態（`heavy_strike`）**：長按蓄力屬 D 期範圍；C 期先實作直接生效的高爆發版（`×1.45`、冷卻 `+30%`）並保留 `// phase D` hook。
- **渲染 VFX（`skillFx.js` / `PixiArena.jsx`）**：新增 `whirlwind_slash`、`aftershock`、`guard_burst`、`support_share` 與 `guardian_summon` 嘲諷光環（`drawGuardianAura`）。
- **測試（`tests/engine/c9.mjs`）**：150 項斷言全綠，已併入 `npm run test:engine`。

---

## 17. Phase D 實作契約與完成紀錄（手動技巧與掛機 AI 策略編輯器）

- **資料常數（`constants.js`）**：新增 `MANUAL_TECH_TUNING`、`AI_STRATEGY_MAX_RULES = 6`、`AI_TARGET_TYPES`、`AI_FOCUS_TARGETS`、`AI_STATUS_OPTIONS`、`AI_CONDITION_DEFS`（7 條件）、`AI_ACTION_DEFS`（4 動作）、`AI_STRATEGY_PRESETS`（均衡／安全／爆發 3 預設）、`DEFAULT_AI_STRATEGY`；`DUAL_RUNE_TUNING` 補入 `heavyStrikeFullMult = 1.8`。
- **手動技巧狀態機（`engine.js`）**：
  - **連攜（Chain）**：`0.8s` 內接不同類型技能 `+1` 層（基礎上限 `4`，`chain_master` 升至 `6`），每層下一技傷害 `+6%`，`2.5s` 未接上歸零；HUD 暴露 `chain`。
  - **蓄力（Charge）**：`beginSkillInput` / `releaseSkillInput` / `cancelSkillCharge` 與 `isSkillChargeable`（涵蓋 `rift_pierce`、`meteor` 與裝備 `heavy_strike` 的斬擊技）；短按 `< 0.12s` 為 0% 瞬發，長按滿 `1.0s`（`focus` 被動為 `0.6s`）觸發滿蓄力特效與 `focus` 破韌 `+30`（滿蓄持續握持超過 `2.0s` 自動安全釋放）；`heavy_strike` 短按維持 `1.45×`、滿蓄達 `1.8×`（隨階級縮放）；HUD 暴露 `charge` 與 `skills[id].chargeable`，`hero` 暴露 `chargeRatio` / `chargeFull` / `chargeColor`。
  - **閃現取消（Dash Cancel）**：技能收招窗內手動閃現立即清除後搖並回復 `+5` 共鳴、累計 `statsTotals.dashCancels` 並觸發 `dash_cancel` VFX；AFK 自動閃現傳入 `noCancel: true` 不觸發取消獎勵；HUD 暴露 `canCancel`。
- **掛機 AI 策略編輯器（`engine.js` / `save.js` / `AiStrategySection.jsx`）**：
  - 支援 `balanced`（行為與原掛機 AI 完全一致，維持 `idle.js` 誤差 ±6% 內）、`safe`（低血量 `< 45%` 拉開距離並優先防禦治療）、`burst`（鎖定精英以上並保留終極技）與 `custom`（最多 6 條優先規則、支援即時增刪／排序／啟停）。
  - 維持 `void_chronicle_save_v5` 向後相容，將 `aiStrategy` 同步保存於存檔與每個配置預設（`presets[i]`）。
- **介面與視覺特效**：`App.jsx` 支援鍵盤與指標長按蓄力、快捷欄蓄力環／`蓄` 徽章／閃現 `取消` 提示與戰鬥 `CHAIN` 計數膠囊；`PixiArena.jsx` & `skillFx.js` 新增主角蓄力聚能發光與 `dash_cancel`、`charge_release` 特效。
- **測試（`tests/engine/d10.mjs`）**：124 項斷言全綠，已併入 `npm run test:engine`（全套 7 支測試 `smoke`～`d10` 全綠）。
