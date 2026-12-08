// Pure AFK / offline farming model. No engine, no DOM.
//
// Per-kill reward expectations mirror the live explore loop in engine.js
// (_spawnExploreWave / _handleMobDeath / _openChest), so AFK income stays
// close to what auto-battle earns while the tab is open.

import {
  ECONOMY,
  EXPLORE_DROPS,
  EXPLORE_ZONES,
  MATERIALS,
  MOB_TEMPLATES,
  OFFLINE_REWARD_RULES,
  CORE_TUNING,
  PASSIVE_TUNING,
  RARITIES,
  clamp,
  generateItem,
  getItemPower,
} from './constants.js'
import { getItemSalvageCrystals, getItemSellGold, isAutoSold, rarityRank } from './items.js'
import { createRng } from './rng.js'

// Live AFK auto-battle kills/min at efficiency 1.0 per zone tier, measured with a headless
// auto-battle sim after the v5 combat pass (telegraphed enemy attacks, guardians / archers /
// wardens; the AFK AI reacts late and never perfect-dodges, so it is slower than good manual play).
// v6 phase B ult-share rebalance (lower ult frequency, higher active skill multipliers).
// Early content pass (zones 1-2: bombers, spore nests + hatchlings, chargers, snipers, wave events): zone 1 re-measured 35.
export const KILLS_PER_MIN_BY_TIER = [35.0, 34.0, 42.5, 40.5]
// Below recCp, kill pace falls off as efficiency^exp (low zones punish under-gearing harder).
const PACE_EXP_BY_TIER = [2.0, 1.1, 0.75, 0.65]
const PACE_OVER_SLOPE = 0.7
// Per-tier corrections so the idle model tracks live auto-battle within ~±10%
// (live loses some pickups to wave transitions, splitter minis give reduced rewards, etc.).
const CALIBRATION_BY_TIER = [
  { gold: 1.0, exp: 1.0, crystals: 1.0, items: 1.0 },
  { gold: 0.86, exp: 0.88, crystals: 0.88, items: 1.0 },
  { gold: 0.84, exp: 0.87, crystals: 0.84, items: 0.8 },
  { gold: 0.88, exp: 0.88, crystals: 0.88, items: 1.0 },
]
// Live pickup misses some gold piles (magnet range); per-tier gold correction lives in CALIBRATION_BY_TIER.
export const IDLE_GOLD_CALIBRATION = 1.0

const MAX_SIMULATED_ITEMS = 4000

// ---------------------------------------------------------------------------
// Material drop tables (shared by live combat and the idle model)
// ---------------------------------------------------------------------------

// Expected materials for one kill: { common, rare }.
export function expectedKillMaterials(kind, isElite = false) {
  if (kind === 'boss') return { common: 6, rare: 1.5 }
  if (kind === 'treasure_imp') return { common: 3, rare: 0.5 }
  if (isElite) return { common: 2.5, rare: 0.35 }
  if (kind === 'guardian') return { common: 2, rare: 0.15 }
  return { common: 1.35, rare: 0.08 }
}

// Rolls the materials for one live kill. Returns { [materialId]: qty } (may be empty).
export function rollKillMaterials(zone, kind, isElite = false, rand = Math.random) {
  if (!zone || !zone.commonMaterial) return {}
  const out = {}
  let common = 0
  let rare = 0
  if (kind === 'boss') {
    common = 6
    rare = 1 + (rand() < 0.5 ? 1 : 0)
  } else if (kind === 'treasure_imp') {
    common = 3
    rare = rand() < 0.5 ? 1 : 0
  } else if (isElite) {
    common = 2 + (rand() < 0.5 ? 1 : 0)
    rare = rand() < 0.35 ? 1 : 0
  } else if (kind === 'guardian') {
    common = 2
    rare = rand() < 0.15 ? 1 : 0
  } else {
    common = 1 + (rand() < 0.35 ? 1 : 0)
    rare = rand() < 0.08 ? 1 : 0
  }
  if (common > 0) out[zone.commonMaterial] = common
  if (rare > 0) out[zone.rareMaterial] = rare
  return out
}

// ---------------------------------------------------------------------------
// Explore wave composition (one 3-wave cycle: 2 normal waves + 1 elite-boss wave)
// ---------------------------------------------------------------------------

function exploreCycle(zone) {
  const kills = []
  const count = 5 + (zone.tier >= 3 ? 1 : 0)
  for (let w = 0; w < 2; w++) {
    for (let i = 0; i < count; i++) {
      const kind = zone.mobs[i % zone.mobs.length]
      const eliteChance = (zone.tier >= 2 && kind === 'guardian') ? 1 : zone.tier >= 3 ? 0.35 : 0
      kills.push({ kind, weight: 1, eliteChance })
    }
    kills.push({ kind: 'treasure_imp', weight: Math.min(1, 0.18 + zone.tier * 0.04), eliteChance: 0 })
    // early content: extra spawns; a spore nest also hatches ~1.5 mini crawlers before it dies
    for (const sp of zone.specialMobs || []) {
      kills.push({ kind: sp.kind, weight: sp.chance, eliteChance: 0 })
      if (sp.kind === 'spore_nest') kills.push({ kind: 'crawler', weight: sp.chance * 1.5, eliteChance: 0, mini: true })
    }
  }
  // Boss wave: boss + 2 escorts + 2 phase-2 crawlers
  kills.push({ kind: 'boss', weight: 1, eliteChance: 0 })
  zone.mobs.slice(0, 2).forEach((kind) => kills.push({ kind, weight: 1, eliteChance: zone.tier >= 2 ? 1 : 0 }))
  kills.push({ kind: 'crawler', weight: 2, eliteChance: 0 })
  return kills
}

// Expected rewards for one average kill in a zone (before pace / efficiency).
export function expectedPerKill(zone, { lootLevel = 0 } = {}) {
  const tierNum = zone.dropTier
  const goldMult = (1 + lootLevel * 0.1) * (zone.goldBonus || 1)
  const cycle = exploreCycle(zone)
  let totalWeight = 0
  const acc = { exp: 0, gold: 0, crystals: 0, items: 0, chestItems: 0, common: 0, rare: 0 }

  for (const entry of cycle) {
    const tpl = MOB_TEMPLATES[entry.kind] || MOB_TEMPLATES.crawler
    const w = entry.weight
    totalWeight += w
    // mini (nest-hatched) crawlers pay reduced rewards, same as engine _spawnMob isMini
    const mExp = entry.mini ? 0.45 : 1
    const mLoot = entry.mini ? 0.4 : 1
    const exp = Math.max(1, Math.round(tpl.exp * ECONOMY.killExpMult * (1 + (tierNum - 1) * 0.22) * mExp))
    const gold = Math.max(1, Math.round((tpl.gold || 16) * ECONOMY.killGoldMult * (1 + (tierNum - 1) * 0.2) * mLoot))
    const crystals = Math.max(1, Math.round((tpl.crystals || 3) * ECONOMY.killCrystalMult * (1 + (tierNum - 1) * 0.18) * mLoot))
    acc.exp += exp * w

    if (entry.kind === 'treasure_imp') {
      // Explore imps: gold/crystal burst + sometimes one regular-rarity item
      acc.gold += Math.max(2, gold * 1.8 * goldMult) * w
      acc.crystals += Math.max(1, crystals * 1.6) * w
      acc.items += EXPLORE_DROPS.impItem * w
    } else {
      acc.gold += Math.max(1, gold * goldMult) * w
      const crystalChance = entry.kind === 'boss' || entry.kind === 'guardian' ? 1 : 0.45
      acc.crystals += crystals * crystalChance * w
      const dropChance = entry.kind === 'boss'
        ? EXPLORE_DROPS.eliteItem
        : entry.kind === 'guardian'
          ? EXPLORE_DROPS.guardianItem
          : EXPLORE_DROPS.normalItem * (1 + lootLevel * 0.1)
      acc.items += Math.min(1, dropChance) * w
      if (entry.kind === 'boss') {
        // Zone elite: occasional chest (1-2 epic+ items)
        const p = EXPLORE_DROPS.eliteChestChance
        acc.gold += p * Math.max(2, (120 + tierNum * 35) * ECONOMY.killGoldMult * goldMult)
        acc.crystals += p * Math.max(1, (26 + tierNum * 8) * ECONOMY.killCrystalMult)
        acc.chestItems += p * EXPLORE_DROPS.eliteChestItems
      }
    }

    const eliteMats = expectedKillMaterials(entry.kind, true)
    const plainMats = expectedKillMaterials(entry.kind, false)
    acc.common += (eliteMats.common * entry.eliteChance + plainMats.common * (1 - entry.eliteChance)) * w
    acc.rare += (eliteMats.rare * entry.eliteChance + plainMats.rare * (1 - entry.eliteChance)) * w
  }

  const out = {}
  for (const k of Object.keys(acc)) out[k] = acc[k] / totalWeight
  return out
}

// ---------------------------------------------------------------------------
// AFK passives (skills v6 wave 2): automation / scavenger / power_saving feed the idle model
// ---------------------------------------------------------------------------

/**
 * Multipliers the equipped passives give the AFK / offline estimate.
 * @param {string[]} passiveIds equipped passive ids (null / unknown entries are ignored)
 * @param {string|null} coreTalent equipped core talent id
 * @returns {{ killMult: number, matMult: number, capSeconds: number }}
 */
export function afkPassiveEffects(passiveIds = [], coreTalent = null) {
  const has = (id) => Array.isArray(passiveIds) && passiveIds.includes(id)
  return {
    // core talents: CP already covers most of their effect; idleKillMult is the residual fitted to live auto-battle
    killMult: (has('automation') ? PASSIVE_TUNING.automationKills : 1) * ((CORE_TUNING.idleKillMult && CORE_TUNING.idleKillMult[coreTalent]) || 1),
    matMult: has('scavenger') ? PASSIVE_TUNING.scavengerMats : 1,
    capSeconds: has('power_saving') ? PASSIVE_TUNING.powerSavingCapSeconds : OFFLINE_REWARD_RULES.capSeconds,
  }
}

// ---------------------------------------------------------------------------
// Farm rate
// ---------------------------------------------------------------------------

// Pace multiplier from efficiency (cp / recCp), fitted to live auto-battle (deaths included).
export function paceFromEfficiency(efficiency, tier = 1) {
  const e = clamp(efficiency, 0.15, 1.35)
  if (e >= 1) return 1 + (e - 1) * PACE_OVER_SLOPE
  const exp = PACE_EXP_BY_TIER[clamp(tier, 1, PACE_EXP_BY_TIER.length) - 1]
  return Math.pow(e, exp)
}

/**
 * Per-minute farming rate for a zone.
 * @returns {{ kills, exp, gold, crystals, materials: Object<string, number>, itemRolls, chestItemRolls, efficiency, pace, zoneId }}
 */
export function estimateFarmRate({ cp = 0, level = 1, zone, lootMult = 1, lootLevel = 0, killMult = 1, matMult = 1 } = {}) {
  const z = typeof zone === 'string' ? EXPLORE_ZONES.find((x) => x.id === zone) : zone
  if (!z) return null
  const efficiency = clamp((cp || 0) / Math.max(1, z.recCp), 0.15, 1.35)
  const pace = paceFromEfficiency(efficiency, z.tier)
  const kills = KILLS_PER_MIN_BY_TIER[clamp(z.tier, 1, KILLS_PER_MIN_BY_TIER.length) - 1] * pace * killMult
  const per = expectedPerKill(z, { lootLevel })
  const cal = CALIBRATION_BY_TIER[clamp(z.tier, 1, CALIBRATION_BY_TIER.length) - 1]
  // Under-geared players also lose time to deaths/revives: income scales with pace already.
  void level
  return {
    zoneId: z.id,
    efficiency: Number(efficiency.toFixed(3)),
    pace: Number(pace.toFixed(3)),
    kills,
    exp: per.exp * kills * cal.exp,
    gold: per.gold * kills * lootMult * IDLE_GOLD_CALIBRATION * cal.gold,
    crystals: per.crystals * kills * cal.crystals,
    itemRolls: per.items * kills * cal.items,
    chestItemRolls: per.chestItems * kills * cal.items,
    materials: {
      [z.commonMaterial]: per.common * kills * matMult,
      [z.rareMaterial]: per.rare * kills * matMult,
    },
  }
}

// Seconds of farming that actually pay out for an offline gap (cap + reduced rate after the full-rate window).
export function effectiveOfflineSeconds(seconds, { applyReduction = true, capSeconds = OFFLINE_REWARD_RULES.capSeconds } = {}) {
  const s = clamp(seconds, 0, capSeconds)
  if (!applyReduction) return s
  const full = Math.min(s, OFFLINE_REWARD_RULES.fullRateSeconds)
  return full + Math.max(0, s - OFFLINE_REWARD_RULES.fullRateSeconds) * OFFLINE_REWARD_RULES.reducedRate
}

function rollChestRarity(dropTier, bias, rand) {
  const roll = rand()
  if (dropTier >= 4 && roll < Math.min(0.28, 0.05 + bias * 0.7)) return 'mythic'
  if (roll < Math.min(0.55, 0.25 + bias)) return 'legendary'
  return 'epic'
}

/**
 * Simulates `seconds` of AFK farming at `rate`.
 * opts: { maxItems, tier, preferredSetId, bonusHighRate, autoSellRarity, equipment }
 * Returns a reward bundle. `gold` and `crystals` are totals that already include
 * `soldGold` and `salvagedCrystals`.
 */
export function simulateIdle(rate, seconds, rand = createRng(), opts = {}) {
  const {
    maxItems = 0,
    tier = 1,
    preferredSetId = null,
    bonusHighRate = 0,
    autoSellRarity = 'off',
    equipment = null,
  } = opts
  const r = typeof rand === 'function' ? rand : createRng()
  const vary = r.vary || ((x, spread = 0.08) => x * (1 - spread + r() * spread * 2))
  const roundS = r.roundStochastic || ((x) => Math.floor(x) + (r() < x - Math.floor(x) ? 1 : 0))
  const minutes = Math.max(0, seconds) / 60

  const bundle = {
    seconds: Math.round(seconds),
    kills: 0,
    exp: 0,
    gold: 0,
    crystals: 0,
    materials: {},
    items: [],
    itemsFound: 0,
    soldCount: 0,
    soldGold: 0,
    salvagedCount: 0,
    salvagedCrystals: 0,
    zoneId: rate ? rate.zoneId : null,
    efficiency: rate ? rate.efficiency : 0,
  }
  if (!rate || minutes <= 0) return bundle

  bundle.kills = Math.round(vary(rate.kills * minutes))
  bundle.exp = Math.round(vary(rate.exp * minutes))
  bundle.gold = Math.round(vary(rate.gold * minutes))
  bundle.crystals = Math.round(vary(rate.crystals * minutes))
  for (const [id, perMin] of Object.entries(rate.materials || {})) {
    if (!MATERIALS[id]) continue
    const qty = roundS(vary(perMin * minutes, 0.12))
    if (qty > 0) bundle.materials[id] = qty
  }

  // Gear
  const normalCount = roundS(vary(rate.itemRolls * minutes, 0.1))
  const chestCount = roundS(vary((rate.chestItemRolls || 0) * minutes, 0.1))
  const totalCount = normalCount + chestCount
  bundle.itemsFound = totalCount
  const genCount = Math.min(totalCount, MAX_SIMULATED_ITEMS)
  const chestShare = totalCount > 0 ? chestCount / totalCount : 0
  const generated = []
  for (let i = 0; i < genCount; i++) {
    const fromChest = r() < chestShare
    const rarity = fromChest ? rollChestRarity(tier, bonusHighRate, r) : null
    generated.push(generateItem(tier, rarity, null, bonusHighRate, preferredSetId, r))
  }

  const keep = []
  let salvageCrystalsSum = 0
  for (const item of generated) {
    if (isAutoSold(item, autoSellRarity)) {
      bundle.soldCount += 1
      bundle.soldGold += getItemSellGold(item)
      continue
    }
    keep.push(item)
  }

  // Keep the best items that fit in the bag; prefer upgrades over equipped gear.
  const score = (item) => {
    const eq = equipment ? equipment[item.slot] : null
    const upgrade = eq && getItemPower(item) > getItemPower(eq) ? 100000 : 0
    return upgrade + rarityRank(item.rarity) * 10000 + getItemPower(item)
  }
  keep.sort((a, b) => score(b) - score(a))
  const room = Math.max(0, Math.floor(maxItems))
  bundle.items = keep.slice(0, room)
  for (const item of keep.slice(room)) {
    bundle.salvagedCount += 1
    const c = getItemSalvageCrystals(item)
    bundle.salvagedCrystals += c
    salvageCrystalsSum += c
  }

  // Items beyond the simulation cap are salvaged at the average generated value.
  const overflow = totalCount - genCount
  if (overflow > 0) {
    const avg = genCount > 0
      ? generated.reduce((s, it) => s + getItemSalvageCrystals(it), 0) / genCount
      : (RARITIES.rare.salvageCrystals || 10)
    const extra = Math.round(avg * overflow)
    bundle.salvagedCount += overflow
    bundle.salvagedCrystals += extra
    salvageCrystalsSum += extra
  }

  bundle.gold += bundle.soldGold
  bundle.crystals += salvageCrystalsSum
  return bundle
}

// Merges two reward bundles (e.g. an unclaimed offline reward + a new background reward).
export function mergeRewardBundles(a, b) {
  if (!a) return b
  if (!b) return a
  const materials = { ...(a.materials || {}) }
  for (const [id, qty] of Object.entries(b.materials || {})) {
    materials[id] = (materials[id] || 0) + qty
  }
  const sum = (k) => (a[k] || 0) + (b[k] || 0)
  return {
    ...a,
    source: a.source === 'offline' || b.source === 'offline' ? 'offline' : b.source || a.source,
    seconds: sum('seconds'),
    effectiveSeconds: sum('effectiveSeconds'),
    kills: sum('kills'),
    exp: sum('exp'),
    gold: sum('gold'),
    crystals: sum('crystals'),
    materials,
    items: [...(a.items || []), ...(b.items || [])],
    itemsFound: sum('itemsFound'),
    soldCount: sum('soldCount'),
    soldGold: sum('soldGold'),
    salvagedCount: sum('salvagedCount'),
    salvagedCrystals: sum('salvagedCrystals'),
    zoneId: b.zoneId || a.zoneId,
    efficiency: b.efficiency ?? a.efficiency,
  }
}
