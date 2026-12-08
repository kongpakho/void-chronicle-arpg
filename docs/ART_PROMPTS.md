# 角色姿勢圖提示詞

給其他 AI 生圖工具用（ChatGPT、Gemini、Midjourney 等）。共 23 張。

## 怎麼用

1. **每張都附上參考圖。** 把 `public/sprites/` 裡對應的原圖（例如畫 `hound_attack` 時附 `hound.png`）一起上傳，並貼上「共用前綴 + 該圖的姿勢描述」。新怪物（archer、warden）先生成底圖，之後的姿勢圖就用新底圖當參考。
2. **背景：** 能輸出透明背景最好；不行的話請要求**純白 #FFFFFF** 背景，下面的處理腳本會自動去背。
3. **檔名照表格存成 PNG**，全部放進 `public/sprites/`。尺寸不用管，腳本會統一成 512×512。
4. 放好後在專案資料夾執行：
   ```powershell
   python scripts/prep_sprites.py
   ```
   它會去背、置中、縮放成 512×512，並更新 `public/sprites/poses.json`。之後 `npx vite` 啟動遊戲就會用上新圖。少了哪張都沒關係，遊戲會退回用原圖。

## 共用前綴（每張都先貼這段）

```
Use the attached image as the character reference. Draw the SAME character: same design, colors, armor details, proportions and art style (bold clean dark ink outlines, cel-shaded, glossy highlights, dark sci-fi fantasy game sprite). Same camera angle and same facing direction as the reference. Full body, centered, the whole character fits inside the frame with about 8% margin, nothing cropped. Keep the character about the same size in frame as the reference. Transparent background (if not possible: flat pure white #FFFFFF background). No ground shadow, no text, no frame, no scenery. Square 1:1 image.
```

## 主角 hero（參考 `hero.png`，面向右）

| 檔名 | 姿勢描述（貼在前綴後面） |
|---|---|
| `hero_windup.png` | `Pose: wind-up before a big sword slash. The knight crouches lower, twists the torso back, and raises the golden sword behind the shoulder with both hands; cape swept back; faint purple energy gathering on the blade.` |
| `hero_attack.png` | `Pose: mid-slash. The knight lunges forward to the right, sword swung in a wide horizontal arc in front of the body, arms extended, cape flowing behind; a bright golden motion streak along the blade edge only.` |
| `hero_hurt.png` | `Pose: taking a hit. The knight recoils backward to the left, head turned away, guard up with the sword held defensively, knees bent, cape flung forward; no blood.` |

## 裂痕爬獸 crawler（參考 `crawler.png`，面向右）

| 檔名 | 姿勢描述 |
|---|---|
| `crawler_windup.png` | `Pose: preparing to bite. The insect rears its front half up, front legs lifted, mandibles opened wide, glowing purple mouth brighter, body coiled back on the rear legs.` |
| `crawler_attack.png` | `Pose: lunging bite. The insect springs forward to the right, body low and stretched, mandibles snapping shut at the front, legs splayed for the jump.` |
| `crawler_hurt.png` | `Pose: hit and recoiling. The insect flinches backward to the left, legs curled in, shell plates slightly cracked with purple light leaking, antenna bent.` |

## 黯晶獵犬 hound（參考 `hound.png`，面向右）

| 檔名 | 姿勢描述 |
|---|---|
| `hound_windup.png` | `Pose: crouched ready to charge. The crystal wolf lowers its chest to the ground, hind legs coiled, head low and forward, eyes glowing brighter cyan, crystal spikes on its back flared up.` |
| `hound_attack.png` | `Pose: dashing bite. The wolf is fully stretched in a horizontal leap to the right, jaws wide open, front paws reaching forward, crystal spikes trailing behind.` |
| `hound_hurt.png` | `Pose: stunned after a hit. The wolf stumbles sideways, head down, legs buckling, a few crystal shards breaking off its back.` |

## 殘響守衛 guardian（參考 `guardian.png`，正面；蓄力圖 `guardian_windup.png` 已有）

| 檔名 | 姿勢描述 |
|---|---|
| `guardian_attack.png` | `Pose: ground slam impact. Both floating stone fists smash down together in front of the body, torso leaning forward, the golden cross core blazing, a short burst of golden sparks at the fists only.` |
| `guardian_hurt.png` | `Pose: staggered. The construct tilts backward, fists drifting apart, the golden ring behind it askew, the chest core flickering dimmer, small cracks glowing on the armor.` |

## 深淵鑄王 boss（參考 `boss.png`，正面）

| 檔名 | 姿勢描述 |
|---|---|
| `boss_windup.png` | `Pose: charging a heavy attack. The horned demon lord raises one clawed fist high above the head, the other arm pulled back, the molten rings behind the shoulders glowing intensely, chest core blazing magenta.` |
| `boss_attack.png` | `Pose: smashing claw strike. The demon lord brings the raised claw down and forward in a heavy swing, body leaning into it, cape and armor plates swinging, molten glow trailing the claw.` |
| `boss_hurt.png` | `Pose: reeling from a heavy blow. The demon lord staggers back, one arm shielding the face, armor cracked with molten light, halo rings dimmed and tilted.` |

## 召喚哨兵 sentinel（參考 `sentinel.png`）

| 檔名 | 姿勢描述 |
|---|---|
| `sentinel_attack.png` | `Pose: firing. The winged star drone tilts forward, wings spread wider, the pink star crystal in the center blazing bright with a small muzzle-flash glow, golden rings spinning faster.` |

## 新怪物：星痕射手 archer（遠程，面向右）

先生成底圖，再用它當參考畫三個姿勢。底圖**不要**附參考圖，改用下面的完整描述。

| 檔名 | 提示詞 |
|---|---|
| `archer.png` | `Game sprite, bold clean dark ink outlines, cel-shaded, glossy highlights, dark sci-fi fantasy style. A slender void archer creature: dark navy chitin armor with glowing cyan crystal shards on the shoulders, a hooded insect-like head with three glowing cyan eyes, holding a long curved crystal bow. Standing ready, three-quarter view facing right. Full body, centered, about 8% margin, nothing cropped. Transparent background (if not possible: flat pure white #FFFFFF). No ground shadow, no text. Square 1:1.` |
| `archer_windup.png` | 前綴 + `Pose: drawing the bow. Bow raised to the right, string pulled back to the cheek, a glowing cyan crystal arrow nocked, body leaning back slightly.` |
| `archer_attack.png` | 前綴 + `Pose: just released. Bow arm extended to the right, string snapped forward, drawing arm thrown back, a faint cyan flash at the bow only (no arrow in the image).` |
| `archer_hurt.png` | 前綴 + `Pose: hit. The archer recoils back to the left, bow lowered, head turned away, one crystal shard cracked.` |

## 新怪物：虛空祭司 warden（支援，正面）

| 檔名 | 提示詞 |
|---|---|
| `warden.png` | `Game sprite, bold clean dark ink outlines, cel-shaded, glossy highlights, dark sci-fi fantasy style. A floating void priest: tall robed figure in deep violet and black robes with gold trim, no visible legs (robe tapers into wisps), a mask-like face with a single glowing teal eye, holding a staff topped with a hexagonal teal crystal, small hexagonal shield runes orbiting around it. Front view. Full body, centered, about 8% margin, nothing cropped. Transparent background (if not possible: flat pure white #FFFFFF). No ground shadow, no text. Square 1:1.` |
| `warden_windup.png` | 前綴 + `Pose: channeling. Staff raised overhead with both hands, the hexagonal crystal glowing bright teal, the orbiting runes spinning closer and brighter.` |
| `warden_attack.png` | 前綴 + `Pose: casting a protective shield. Staff thrust forward toward the viewer, a translucent teal hexagonal barrier blooming from the crystal, robe billowing outward.` |
| `warden_hurt.png` | 前綴 + `Pose: hit. The priest jerks backward, staff knocked aside, mask cracked with teal light leaking, runes scattered.` |

## 前期新怪物（第 1～2 區）

這 4 種目前借用其他怪物的圖並換色（`src/game/render/poses.js` 的 `KIND_FALLBACK`），補上底圖後就會自動改用。底圖不要附參考圖；姿勢圖用新底圖當參考，並貼上共用前綴。

### 孢囊巢 spore_nest（不會移動，會孵出小爬獸，正面）

| 檔名 | 提示詞 |
|---|---|
| `spore_nest.png` | `Game sprite, bold clean dark ink outlines, cel-shaded, glossy highlights, dark sci-fi fantasy style. A pulsing alien spore nest rooted in the ground: a bulbous violet organic sac covered in dark chitin plates, with glowing magenta egg pods and thin crystal veins, a few small claws twitching inside half-open pods. Front view, low and wide. Full body, centered, about 8% margin, nothing cropped. Transparent background (if not possible: flat pure white #FFFFFF). No ground shadow, no text. Square 1:1.` |
| `spore_nest_windup.png` | 前綴 + `Pose: about to hatch. The sac swells larger, the egg pods glow bright magenta and bulge outward, cracks of light across the chitin plates.` |
| `spore_nest_attack.png` | 前綴 + `Pose: hatching. One pod bursts open at the top with a puff of violet spores, the sac contracting.` |
| `spore_nest_hurt.png` | 前綴 + `Pose: hit. The sac caves in on one side, plates cracked, a pod deflated, violet fluid sparks.` |

### 爆裂爬獸 bomber（衝過來自爆，面向右）

| 檔名 | 提示詞 |
|---|---|
| `bomber.png` | `Game sprite, bold clean dark ink outlines, cel-shaded, glossy highlights, dark sci-fi fantasy style. A small fast insect creature with a swollen glowing orange abdomen full of unstable energy, dark charcoal chitin legs, cracked shell leaking orange light, tiny angry red eyes. Running pose, three-quarter view facing right. Full body, centered, about 8% margin, nothing cropped. Transparent background (if not possible: flat pure white #FFFFFF). No ground shadow, no text. Square 1:1.` |
| `bomber_windup.png` | 前綴 + `Pose: fuse lit. The creature stops and crouches, abdomen swelling and glowing white-hot orange, cracks widening, legs braced.` |

### 斷層狙擊手 sniper（遠距離光束，面向右）

| 檔名 | 提示詞 |
|---|---|
| `sniper.png` | `Game sprite, bold clean dark ink outlines, cel-shaded, glossy highlights, dark sci-fi fantasy style. A tall thin void marksman: pale cyan crystal armor plates over a dark navy body, a long crystal rifle-like lance with a glowing cyan lens, a visor with a single targeting eye. Standing, three-quarter view facing right. Full body, centered, about 8% margin, nothing cropped. Transparent background (if not possible: flat pure white #FFFFFF). No ground shadow, no text. Square 1:1.` |
| `sniper_windup.png` | 前綴 + `Pose: aiming. Kneeling on one knee, lance leveled to the right at shoulder height, the lens glowing bright cyan, visor eye narrowed.` |
| `sniper_attack.png` | 前綴 + `Pose: firing. Lance recoiling backward, a bright cyan flash at the lens tip only (no beam in the image).` |

### 裂地衝鋒者 charger（直線衝鋒、撞牆暈眩，面向右）

| 檔名 | 提示詞 |
|---|---|
| `charger.png` | `Game sprite, bold clean dark ink outlines, cel-shaded, glossy highlights, dark sci-fi fantasy style. A heavy armored beast like a rhino crossed with a beetle: thick burnt-orange and black armor plates, a huge crystal ram horn on the head, glowing amber cracks along the back, short powerful legs. Standing, three-quarter view facing right. Full body, centered, about 8% margin, nothing cropped. Transparent background (if not possible: flat pure white #FFFFFF). No ground shadow, no text. Square 1:1.` |
| `charger_windup.png` | 前綴 + `Pose: preparing to charge. Head lowered with the horn pointed right, front legs scraping the ground, back arched, amber cracks glowing brighter.` |
| `charger_hurt.png` | 前綴 + `Pose: dazed after hitting a wall. Head tilted down and to the side, horn chipped, legs wobbly, small stars of light circling above the head.` |

## 檢查清單

- [ ] 角色大小、方向和原圖一致（換姿勢時不會忽大忽小、左右翻轉）
- [ ] 沒有地面陰影、文字、背景場景
- [ ] 檔名完全照表格（全小寫、底線）
- [ ] 放進 `public/sprites/` 後執行 `python scripts/prep_sprites.py`
