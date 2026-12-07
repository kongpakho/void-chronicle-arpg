# VOID CHRONICLE — Core Loop Design v4

The game is a single-player ARPG with two clearly separated halves:

- **掛機刷素材 (AFK farming)** — Explore zones only. Auto-battle farms zone materials,
  gold, exp and gear. Progress continues while the tab is in the background and while
  the game is closed (offline rewards).
- **親手討伐 (manual challenge)** — Zone Boss fights (討伐戰), the Abyss Tower and the
  timed trials. Auto-battle is not allowed here. Bosses gate zone progression, and they
  are entered by spending materials farmed while AFK.

```
 Explore zone (AFK)  ──materials──▶  forge 討伐印記 (sigil)  ──▶  Zone Boss (manual)
        ▲                                                            │
        └──────── first clear unlocks the next zone + trophy ◀───────┘
 Trophies / rare materials ──▶ high-end crafting (targeted set gear, mythic, enhance +11~15)
```

## 1. Materials

Defined in `src/game/constants.js` as `MATERIALS` (map by id) and `MATERIAL_LIST`.
Each material: `{ id, name, icon, color, tier, zoneId, kind: 'common'|'rare'|'trophy', desc }`.

| Zone | common | rare | trophy (boss only) |
|---|---|---|---|
| frontier_obsidian 紫曜外圍荒野 | `shard_obsidian` 紫曜碎晶 | `core_storm` 雷核殘片 | `trophy_forgelord` 鑄王熔心 |
| frontier_azure 蒼穹斷層遺跡 | `quartz_azure` 蒼穹石英 | `seal_arbiter` 審判徽記 | `trophy_arbiter` 審判者光環 |
| frontier_crimson 緋紅星淵裂口 | `blood_crystal` 緋紅血晶 | `devourer_fang` 噬星之牙 | `trophy_devourer` 噬星者心臟 |
| frontier_emerald 翡翠古星艦骸 | `hull_alloy` 古艦合金 | `ship_chip` 星艦晶片 | `trophy_flagship` 旗艦星核 |

- Every mob kill in an explore zone drops common materials (1–2, elites/affixed more).
  Rare materials drop at ~8% per kill (elites ~35%, the every-3rd-wave zone elite boss 100%).
  Materials go straight into the materials stash (no ground pickup, no bag slots).
- Each zone also gets `bossSigilCost: { [commonId]: N, [rareId]: M }` and `unlockAfter`
  (previous zone id or null) in `EXPLORE_ZONES`.

## 2. Zone progression and Zone Boss (討伐戰)

- Zone 1 is open. Zone n unlocks when zone n-1's boss has been cleared at least once.
- New stage mode `zone_boss` (add to `STAGE_MODES`). `enterZoneBoss(zoneId)` costs that
  zone's `bossSigilCost` (refused with a notice if the player can't pay or the zone is locked).
  Single arena: the zone's boss (`zone.bossId`, emerald uses a stronger `arbiter` variant),
  plus a few adds in phase 2. Scaled harder than the explore elite boss, tuned around `zone.recCp`.
- Win: trophy ×1 (first clear ×2), 1 guaranteed legendary of the zone's `targetSet`, gold,
  crystals; first clear unlocks the next zone. Lose (death): no revive; the fight ends as failed
  (the sigil is spent).
- Tower and trials stay as they are, but manual only.

## 3. Auto-battle rules

- `auto` works **only in `stageModeId === 'explore'`**. `toggleAuto()` anywhere else refuses
  with a notice. Entering any non-explore mode suspends auto; entering explore restores the
  player's preference.
- Explore + auto = an AFK farming session. The engine tracks
  `farmSession = { zoneId, startedAt, seconds, kills, exp, gold, crystals, items, materials: {id: qty}, deaths }`,
  reset on entering a zone.
- When the bag is full during auto, new gear is auto-salvaged (never locked items, never
  something better than equipped in that slot). Auto never stalls.
- Death while auto in explore: existing auto-revive, the session continues.

## 4. Offline and background progress

Pure module `src/game/idle.js` (no engine, no DOM), plus the seeded RNG `src/game/rng.js`.

- `estimateFarmRate({ cp, level, zone, lootMult })` → per-minute
  `{ kills, exp, gold, crystals, materials: {id: qty}, itemRolls, efficiency }`.
  `efficiency = clamp(cp / zone.recCp, 0.15, 1.35)`, with a steep penalty below 0.6.
  Base pace: about 18 kills/min at efficiency 1.0. Use the same per-kill values as live combat,
  so AFK rates match live farming within ±25%.
- `simulateIdle(rate, seconds, rng, { maxItems, tier, preferredSetId })` → reward bundle
  `{ seconds, kills, exp, gold, crystals, materials, items: [...], salvagedCount, salvagedCrystals }`.
  Expected values with light variance. Generates at most `maxItems` items (bag space);
  the rest are converted to crystals.
- **Offline:** while the player is in explore with auto on, the save stores
  `afkState: { zoneId, since }` and `lastSeen` (updated on every autosave and on `beforeunload`).
  On load, if `afkState` exists and more than 60 s have passed, compute the reward
  (cap 12 h; the first 2 h at 100%, then 70%) into `pendingOfflineReward`. The game starts in the
  hub; the UI shows a popup.
- **Background tab:** `engine.setPageHidden(hidden)` is called by the UI on `visibilitychange`.
  If farming when hidden, remember the timestamp; when visible again after more than 15 s,
  compute the reward the same way (no cap except 12 h) into `pendingOfflineReward` with
  `source: 'background'`, and keep the live session going.
- `claimOfflineReward()` applies the bundle (exp → levels, currencies, materials, items into the
  bag) and clears it. `resumeAfk()` enters `afkState.zoneId` with auto on.

## 5. Material sinks

- `craftEquipment(slot, setId, mythic)`: targeted set crafting also costs rare materials of the
  zone whose `targetSet === setId`; mythic crafting costs one trophy of the highest cleared zone.
  Costs are exposed via `getCraftCost(...)` and `hud.craftCosts` in the existing shape plus a
  `materials: {id: qty}` field.
- `enhanceSlot`: levels +11 to +15 also cost a trophy (any; the engine picks the lowest tier
  available), exposed in `getEnhanceInfo(slot).materials`.
- `MATERIAL_EXCHANGE` at the merchant: 10 common → 1 rare of the same zone (`exchangeMaterial(fromId)`).

## 6. Cleanup

- Remove the fake MMO players: no `allies` (keep `engine.allies = []` so the renderer is safe),
  no fake chat chatter. The chat becomes a **戰鬥紀錄 / system log** (system + loot + combat
  messages); `/help`-style commands may stay.
- Remove the `toggleAfk` stub and `afk` field.
- Save key goes to `void_chronicle_save_v4` with migration from v3 (keep everything, add an
  empty materials stash; zone 1 is open, and zones whose recCp is under 85% of the player's CP
  are unlocked as grandfathering).

## 7. Engine API contract (UI and renderer depend on this)

New or changed engine methods:

| Method | Notes |
|---|---|
| `enterZoneBoss(zoneId)` → bool | |
| `getZoneBossInfo(zoneId)` → `{ unlocked, cleared, clears, cost: {id:qty}, canAfford }` | |
| `exchangeMaterial(fromId)` → bool | |
| `claimOfflineReward()` | |
| `dismissOfflineReward()` | same as claim (rewards are never lost) |
| `resumeAfk()` → bool | |
| `setPageHidden(hidden: bool)` | |
| `markUnload()` | called on `beforeunload`; saves `lastSeen` + `afkState` |
| `toggleAuto()` | now refuses outside explore |

New `getHudSnapshot()` fields (all existing fields keep their names):

```js
materials: { [id]: qty },
zoneProgress: { [zoneId]: { unlocked, cleared, clears } },
autoAllowed: boolean,          // stageModeId === 'explore'
farmSession: null | { zoneId, seconds, kills, exp, gold, crystals, items, materials, deaths, perHour: { exp, gold, crystals, materials } },
pendingOfflineReward: null | { source: 'offline'|'background', seconds, kills, exp, gold, crystals, materials, items: [itemSummary], salvagedCount, salvagedCrystals, zoneId, efficiency },
canResumeAfk: boolean,
afkZoneId: string|null,
zoneBossInfo: { [zoneId]: getZoneBossInfo(zoneId) },
```

`hud.chat` stays, as the system log. `hud.alliesMini` stays as an empty array.

## 8. File ownership (for parallel work)

| Owner | Files |
|---|---|
| Engine | `src/game/engine.js`, `src/game/constants.js`, new `src/game/*.js` (except the renderer), `src/game/audio.js` |
| UI | `src/App.jsx`, `src/components/**`, `src/styles.css`, `src/panels.css` |
| Renderer | `src/game/PixiArena.jsx`, new `src/game/render/**` |

Nobody edits files outside their row.

## 9. Balance notes (v4 rebalance)

- Most numbers live in `constants.js`: `ECONOMY`, `econScale(tier)`, `expForLevel(level)`, `EXPLORE_DROPS`.
- AFK at a zone's recCp: about 20k / 39k / 81k / 131k gold per hour and 30–60 items per hour.
  The idle estimate matches live farming within ±10% for kills, exp, gold and materials.
- Fresh player: about Lv.7 and the zone 1 boss after roughly 20 minutes; about Lv.17 after 2 hours; Lv.26 or more takes days.
- Explore mobs cause deaths below about 0.75× recCp and none at or above recCp. Zone bosses are lost at 1.0× recCp and won at about 1.3×.
- Cores do not drop from AFK. Enhancing past +5 needs manual content (tower, trials, quests). This is intentional.
