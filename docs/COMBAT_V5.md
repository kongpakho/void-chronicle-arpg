# Combat v5: readable enemies, cleaner combat UI, pose sprites

Goal: every enemy hit can be read and dodged, each monster plays differently, the combat
screen is easier to read, and actors switch between pose images instead of one static picture.

## 1. Monsters (engine)

**Every enemy attack has a windup and a telegraph.** No more instant-hit melee, including
the boss's basic attack. Damage lands when the telegraph finishes, if the hero is inside it.
Dash i-frames dodge it, and dodging inside a telegraph counts as a perfect dodge.

| Kind | Role | Signature |
|---|---|---|
| `crawler` 裂痕爬獸 | swarm | Short bite (cone telegraph, 0.35 s). On death: small burst circle (0.6 s) that hurts the hero. |
| `hound` 黯晶獵犬 | charger | Line dash bite (long thin `line` telegraph, 0.5 s), then dashes along it. A miss leaves it `staggered` 1.2 s and taking +30% damage. |
| `guardian` 殘響守衛 | tank | Keeps the slam. Gains a frontal guard: hits from the front (±60°) deal −60%; hits from behind deal full damage. |
| `archer` 星痕射手 (new) | ranged | Keeps about 22 units away and backs off. Fires a 3-shot spread of slow projectiles after a 0.45 s line telegraph. |
| `warden` 虛空祭司 (new) | support | Stays behind other mobs. Every 6 s it shields allies within 18 units (25% max HP, 5 s). Auto-targeting prefers it. |

- Zone mob lists: zone 1 `crawler, hound, archer`; zone 2 `hound, guardian, archer`;
  zone 3 `crawler, hound, guardian, warden`; zone 4 `hound, guardian, archer, warden`.
  Add `MOB_TEMPLATES` entries for the new kinds.
- Boss: basic attack gets a cone telegraph. Pattern choice is weighted by distance and HP
  instead of a fixed rotation. Phase 2 transition: 1.5 s invulnerable, shockwave, banner.
  A full stagger bar puts the boss in `broken` state for 4 s (stunned, +50% damage taken);
  an ultimate cast during `broken` deals +50%. Zone bosses enrage after 150 s (+40% damage, faster patterns).
- **Hit-stop:** heavy hits (crits on bosses, stagger breaks, perfect dodges) briefly drop `timeScale`
  to about 0.05 for 50–80 ms. The existing timeScale recovery brings it back.
- **Auto-battle AI:** steps out of telegraphs with a short reaction delay (about 0.25 s), never perfect
  dodges on purpose, and prefers wardens. Manual play should clearly beat auto.
- After the changes, re-measure live vs idle (`idle.js`) and keep them within ±25%; keep the deaths-vs-CP
  shape and the zone boss tuning (lose at 1.0× recCp, win around 1.3×).

## 2. Combat text and feeds (engine → renderer/UI)

- Every floating text gets `cat`: `'dmg' | 'crit' | 'heal' | 'status' | 'loot'`.
- Loot pickups stop making floating text. They go to `engine.lootFeed` (last 8, ttl 6 s):
  `{ id, text, color, rarity, time }`, exposed as `hud.lootFeed`.
- Status texts (護韌擊破 etc.): the same text within 0.6 s near the same spot is merged.
- Banners queue: only one is shown at a time.
- `hud.nextGoal`: `{ label, zoneId, kind: 'sigil'|'boss'|'zone', items: [{ id, have, need }], pct }`.
  It points at the sigil for the highest unlocked zone whose boss isn't cleared; if everything open is
  cleared, it points at the next zone's recCp.

## 3. Pose sprites (renderer + art)

- Files: `public/sprites/{key}_{pose}.png`, 512×512 transparent PNG, same framing and facing as the base image.
  Keys: `hero, crawler, hound, guardian, boss, sentinel, archer, warden`. Poses: `windup, attack, hurt`
  (the base `{key}.png` is idle/move).
- `public/sprites/poses.json` lists what exists, e.g. `{ "guardian": ["windup"] }`. The renderer loads only
  what is listed (no 404 noise); a missing pose falls back to the base image. The existing
  `guardian_cast.png` becomes `guardian_windup.png`.
- Engine sets `animState` on mobs and the hero: `'idle' | 'move' | 'windup' | 'attack' | 'hurt'`
  (`hurt` for about 0.18 s after taking a hit; it does not override windup/attack).
- New kinds without art (`archer`, `warden`) fall back to an existing sprite with a tint until art exists.

## 4. Combat UI

- In combat, the left rail (quests, log) collapses to a small toggle; the arena gets the space.
- Loot feed: a small list at the side of the arena from `hud.lootFeed`, colored by rarity.
- Next-goal bar from `hud.nextGoal`, visible in the hub and in explore.
- Fewer entry points: keep the in-hub NPCs and the right-rail menu; remove the bottom station bar
  and the big duplicate portal button. Group the modal's 10 tabs into 4 groups with sub-tabs:
  角色 (角色, 技能), 裝備 (背包, 素材, 鍛造), 據點 (商店, 研究, 懸賞), 出擊 (傳送門), plus 設定 as an icon.
- Bag: an upgrade/downgrade arrow (by item power vs the equipped item in that slot), and a
  side-by-side compare on hover/tap.

## 5. File ownership

| Owner | Files |
|---|---|
| Engine | `src/game/engine.js`, `src/game/constants.js`, `src/game/idle.js`, `src/game/save.js`, `src/game/items.js`, `src/game/rng.js`, `src/game/audio.js` |
| UI | `src/App.jsx`, `src/components/**`, `src/styles.css`, `src/panels.css` |
| Renderer | `src/game/PixiArena.jsx`, `src/game/render/**` |
| Coordinator | `public/sprites/**` (incl. `poses.json`), `docs/**` |
