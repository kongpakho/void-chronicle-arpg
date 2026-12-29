# 素材授權與致謝（Asset Credits & Licenses）

## 時之殘響 v11.18 真人動作捕捉

步行、跑步及劍術片段來自 [Carnegie Mellon University Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/)，資料庫由 NSF EIA-0196217 資助。使用 Bruce Hahne（cgspeed）轉換的 BVH，取自 [una-dinosauria/cmu-mocap 固定版本](https://github.com/una-dinosauria/cmu-mocap/tree/09a07f54f3bbb58797325f009282d0b2048a2871)。詳見[片段來源、重建與使用說明](docs/MOCAP_SOURCES.md)。

## 時之殘響 v11.13 至 v11.16 技能與裝備進化

以 OpenAI 圖像生成工具製作[技能圖集](public/echo/techniques.png)與[裝備進化圖集](public/echo/evolution.png)，分別收錄 20 格及 16 格原創圖示。蝕月地城的星盤、拱門和首領配件由 Three.js 建立，沿用既有場景材質和角色骨架。

## 時之殘響 v11.12 武器

本版以 OpenAI 圖像生成工具製作[武器圖集](public/echo/weapons.png)，含五種武器與一格鍛造圖案。長劍沿用原有造型，雙刀、巨劍、長槍與法杖由 `weaponModels.ts` 建立模型。

## 時之殘響 v11.11 裝備

本版以 OpenAI 圖像生成工具製作[裝備圖集](public/echo/gear.png)，收錄四個部位、每個部位四種品質的原創插圖。3D 裝備由專案程式建立幾何形狀，掛接至既有角色骨架。

以下列出其他素材的來源與授權。

## 1. 介面、技能、裝備、素材與狀態向量圖示

- **來源**：[Game-icons.net](https://game-icons.net/)（GitHub：`game-icons/icons`）
- **授權**：[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)（可商用，需標註原作者）
- **放置位置**：`src/assets/icons/*.svg`（介面、技能、套裝、素材、狀態共 59 個圖示，經由 `src/components/GameIcon.jsx` 載入並以 CSS `currentColor` 著色；裝備與魔物圖示見 1b）
- **使用之原作者**：
  - **Lorc**（https://lorcblog.blogspot.com/）：`sword-clash`, `implosion`, `energy-shield`, `satellite`, `piercing-sword`, `whirlwind`, `meteor-impact`, `thunder-struck`, `shield-echoes`, `mirror-mirror`, `black-hole-bolas`, `magic-portal`, `sprint`, `orbital-rays`, `broadsword`, `visored-helm`, `breastplate`, `crystal-shine`, `lightning-trio`, `drop`, `snowflake-2`, `eclipse`, `anvil-impact`, `hourglass`, `crystal-growth`, `tesla-coil`, `volcano`, `emerald`, `scales`, `angel-wings`, `crystal-cluster`, `heart-organ`, `microchip`, `snowflake-1`, `cracked-shield`, `ice-cube`, `portal`, `knapsack`, `anvil`, `scroll-unfurled`, `crystal-ball`
  - **Delapouite**（https://delapouite.com/）：`heart-beats`, `enrage`, `bracer`, `ring`, `castle`, `starfighter`, `metal-plate`, `star-gate`, `crosshair`, `knight-banner`, `coins`, `spell-book`
  - **Skoll**：`orbit`, `fangs`
  - **Willdabeast**（https://willdabeast.deviantart.com/）：`chain-lightning`
  - **Carl Olsen**（https://twitter.com/unstoppableCarl）：`flame`
  - **sbed**（http://opengameart.org/content/95-game-icons）：`electric`
  - **Faithtoken**：`minerals`

### 1b. 裝備底材與魔物圖示（2026-12-11 新增 61 個，同樣來自 Game-icons.net，CC BY 3.0）

- **放置位置**：`src/assets/icons/item_*.svg`（48 種裝備底材，對應 `ITEM_NOUNS`，由 `src/components/itemArt.js` 依裝備名稱對應）、`src/assets/icons/mob_*.svg`（12 種魔物 + 菁英標記）
- **處理方式**：只保留原圖的路徑資料，改為 `currentColor` 上色；下載腳本會略過其他內容
- **使用之原作者**：
  - **Lorc**（https://lorcblog.blogspot.com/）：`energy-sword`, `rune-sword`, `crescent-blade`, `reaper-scythe`, `barbed-spear`, `crossed-swords`, `sharp-crown`, `horned-helm`, `heavy-helm`, `layered-armor`, `spiked-armor`, `leather-vest`, `robe`, `mailed-fist`, `thor-fist`, `double-ringed-orb`, `engagement-ring`, `gem-pendant`, `gem-chain`, `floating-crystal`, `unstable-orb`, `concentration-orb`, `angular-spider`, `hound`, `daemon-skull`, `imp`, `tesla-turret`, `sparky-bomb`, `crowned-skull`
  - **Delapouite**（https://delapouite.com/）：`two-handed-sword`, `magic-axe`, `astronaut-helmet`, `warlock-hood`, `imperial-crown`, `mecha-mask`, `samurai-helmet`, `chest-armor`, `cape-armor`, `heart-armor`, `spiked-shoulder-armor`, `gauntlet`, `bracer`, `winter-gloves`, `armor-punch`, `gloves`, `power-ring`, `diamond-ring`, `globe-ring`, `frozen-ring`, `atom-core`, `heart-battery`, `planet-core`, `dragon-orb`, `metal-golem-head`, `archer`, `mushrooms-cluster`, `charging-bull`
  - **Skoll**：`bracers`
  - **sbed**（http://opengameart.org/content/95-game-icons）：`reactor`, `rifle`
  - **DarkZaitzev**（http://darkzaitzev.deviantart.com/）：`hooded-figure`

### 1c. 本專案自製（非外部素材）

- **衍生魔物圖**：`public/sprites/derived/*.webp` 由 `scripts/make_mob_art.py` 從本專案自有角色圖重新上色、加繪部件產生（爆裂爬獸、裂地衝鋒者、斷層狙擊手、孢囊巢，以及第 2～4 區的魔物與頭目配色變體）
- **戰場地面裝飾**：`src/game/render/zoneDecals.js` 以程式繪製
- **區域插畫與星域航線**：`src/components/ZoneArt.jsx` 以程式繪製的 SVG
- **裝備稀有度框、角色紙娃娃與光環**：CSS 與程式繪製

## 2. 四區戰鬥地圖無縫地面材質

- **來源**：[ambientCG](https://ambientcg.com/)
- **授權**：[CC0 1.0 Universal (Public Domain)](https://creativecommons.org/publicdomain/zero/1.0/)
- **放置位置**：`public/textures/floor_*.webp`（經縮放為 512×512 WebP 並進行區域色調調整）
- **對應材質編號**：
  - 紫曜裂谷（`obsidian-rift`）：[Rock031](https://ambientcg.com/view?id=Rock031)
  - 蒼穹斷層（`azure-fault`）：[Tiles141](https://ambientcg.com/view?id=Tiles141)
  - 緋紅星淵（`crimson-abyss`）：[Lava004](https://ambientcg.com/view?id=Lava004)
  - 翡翠星遺（`emerald-ruins`）：[MetalPlates006](https://ambientcg.com/view?id=MetalPlates006)

## 3. 戰場環境與技能特效粒子精靈

- **來源**：[Kenney — Particle Pack](https://kenney.nl/assets/particle-pack)
- **授權**：[CC0 1.0 Universal (Public Domain)](https://creativecommons.org/publicdomain/zero/1.0/)
- **放置位置**：`public/textures/particles/*.png`（經最佳化為 128×128 透明 PNG：`flare`, `star`, `spark`, `smoke`, `ring`, `magic`, `twirl`, `scorch`, `flame`, `trace`）

## 4. 技能 3D 即時粒子特效（Effekseer · MIT 引擎 + 100% CC0 官方範例包）

- **引擎執行期**：[EffekseerForWebGL 1.70e](https://github.com/effekseer/EffekseerForWebGL)（**MIT License**，放置於 `public/effekseer/`，由 `src/game/render/effekseerOverlay.js` 載入）
- **特效素材授權**：全部皆為 [CC0 1.0 Universal (Public Domain)](https://creativecommons.org/publicdomain/zero/1.0/)（免費可商用、免署名），來源為 [Effekseer 官方貢獻特效庫](https://effekseer.github.io/en/contribute.html)
- **放置位置**：`public/vfx/` 與 `public/vfx/manifest.json`（25 組技能與元素反應對應特效）：
  - **tktk01（CC0）**：`Sword1`（星蝕斬）
  - **tktk02（CC0）**：`Dark2`（裂界爆）、`Spear4`（斷空突刺）、`Fire7`（星隕術）、`Fire6`（引爆反應）、`Light3`（反擊成功）、`Light4`（星穹審判）、`Claw2`（敵人利爪）
  - **Pierre02（CC0）**：`Sword_Sacredlight`（星刃陣）、`Sword_Storm`（旋刃風暴）、`Sword_Ember`（融解反應）、`Benediction`（星光哨兵召喚）、`LossOfBlood`（血怒超載）
  - **MAGICALxSPIRAL（CC0）**：`Thunder2`（雷鏈）、`Thunder3`（超載反應）、`MagicArea`（星靈聖域）、`IcicleBroken`（碎裂反應）
  - **NextSoft01（CC0）**：`MagicShield`（虛空盾）、`MagicHeal2`（靈能脈衝）、`MagicThunder`（雷暴場）、`MagicCold`（相位分身冰爆）、`MagicDark`（重力井）
  - **AndrewFM01（CC0）**：`actionLines_shockwave`（虛空閃現）、`hit_eff`（命中打擊）、`blue_laser`（貫穿光束）

## v8.0 星蝕突圍

[標題、觀測據點、四區戰場與五座設施圖集](docs/ECLIPSE_ART.md) 使用 OpenAI 內建 image_gen 生成。主角設計參考專案既有的 `public/sprites/hero.png`。

## v10.9 時之殘響

- Quaternius 的 [Universal Base Characters](https://quaternius.itch.io/universal-base-characters)、[Universal Animation Library](https://quaternius.itch.io/universal-animation-library) 和 [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2) 採用 Standard 版，授權為 CC0 1.0。遊戲擷取人形身體、骨架及 12 段動作，另以程式製作裝備。
- [Poly Haven](https://polyhaven.com/license) 的材質、環境光和建築陳設採用 CC0 1.0，包含星界聖所的石板、木材、大理石、城門、箱桶、提燈和黃昏天空。各素材來源、用途與重新封裝方式見 [時之殘響說明](docs/ECHO.md)。
- `public/echo/arsenal.mp3` 收錄以 OpenAI Sound 為本作生成的六組原創戰鬥音效，涵蓋揮劍、擋盾、受擊、交刃、落錘與時間波動。由 `scripts/pack_echo_sfx.py` 剪輯、調整音量並封裝。
- v10.5 至 v10.9 沿用這些素材。盔甲、錘面、劍身銘紋、披風刺繡、鑄爐機械與熔印以程式製作。戰鬥聲音依動作、力度與位置即時混合。
