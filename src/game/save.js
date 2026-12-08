// Save / load / migration. v4 adds materials, zone progression and AFK state;
// v5 (skills v6 phase B) moves skills / runes to skill ids and adds the 5-slot loadout.
import {
  DEFAULT_LOADOUT,
  EQUIP_SLOTS,
  EXPLORE_ZONES,
  GUILD_BUFFS,
  INITIAL_QUESTS,
  LEGACY_SKILL_KEYS,
  MATERIALS,
  PROMOTED_RUNES,
  SHOP_ITEMS,
  SKILL_LIBRARY,
  SKILL_MAP,
  SKILL_RUNES,
  clamp,
  expForLevel,
  createStarterEquipment,
} from './constants.js'
import { normalizeItem } from './items.js'

export const SAVE_VERSION = 5
export const SAVE_KEY = 'void_chronicle_save_v5'
export const V4_SAVE_KEY = 'void_chronicle_save_v4'
export const V3_SAVE_KEY = 'void_chronicle_save_v3'
export const LEGACY_SAVE_KEY = 'void_chronicle_save_v1'

const BASE_MAX_INVENTORY = 120

function getStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj))
}

export function defaultZoneProgress() {
  const out = {}
  for (const z of EXPLORE_ZONES) {
    out[z.id] = { unlocked: !z.unlockAfter, cleared: false, clears: 0 }
  }
  return out
}

export function migrateV3toV4(data) {
  return {
    ...data,
    version: 4,
    materials: {},
    zoneProgress: null, // engine grandfathers unlocks from CP after loading gear
    lastSeen: null,
    afkState: null,
    lastAfkZoneId: null,
    pendingOfflineReward: null,
    _migratedFromV3: true,
  }
}

// v4 -> v5 (skills v6 phase B, SKILLS_V6.md §8 / §14 B6). Keys '1'..'5' become skill ids, the old runes
// that were promoted to skills unlock those skills, and the loadout is the 5 original skills in their
// original keys. SP, gold, cores and every unlock are kept. Loadout presets are created by the engine
// (wave 2) from the migrated config when the save has none.
export function migrateV4toV5(data) {
  const oldLevels = data.skillLevels && typeof data.skillLevels === 'object' ? data.skillLevels : {}
  const oldRunes = data.skillRunes && typeof data.skillRunes === 'object' ? data.skillRunes : {}
  const oldUnlocked = data.unlockedRunes && typeof data.unlockedRunes === 'object' ? data.unlockedRunes : {}

  const unlockedSkills = Object.fromEntries(SKILL_LIBRARY.filter((s) => s.unlock.kind === 'start').map((s) => [s.id, true]))
  const skillLevels = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, 1]))
  const skillRunes = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, 'default']))
  const unlockedRunes = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, ['default']]))

  for (const [key, sid] of Object.entries(LEGACY_SKILL_KEYS)) {
    const lvl = Math.floor(Number(oldLevels[key]))
    if (Number.isFinite(lvl)) skillLevels[sid] = clamp(lvl, 1, 10)
    const validIds = new Set((SKILL_RUNES[sid] || []).map((r) => r.id))
    const list = Array.isArray(oldUnlocked[key]) ? oldUnlocked[key] : []
    for (const runeId of list) {
      const promoted = PROMOTED_RUNES[runeId]
      if (promoted && promoted.from === key) unlockedSkills[promoted.skillId] = true
      else if (validIds.has(runeId) && !unlockedRunes[sid].includes(runeId)) unlockedRunes[sid].push(runeId)
    }
    const equipped = oldRunes[key]
    const eqPromoted = PROMOTED_RUNES[equipped]
    if (eqPromoted && eqPromoted.from === key) unlockedSkills[eqPromoted.skillId] = true
    else if (unlockedRunes[sid].includes(equipped)) skillRunes[sid] = equipped
  }

  return {
    ...data,
    version: 5,
    loadout: [...DEFAULT_LOADOUT],
    unlockedSkills,
    skillLevels,
    skillRunes,
    unlockedRunes,
    _migratedFromV4: true,
  }
}

/**
 * Reads the newest save available.
 * @returns {{ data: object|null, migratedFrom: 3|4|null, legacyV1: boolean }}
 */
export function readSave(storage = getStorage()) {
  const result = { data: null, migratedFrom: null, legacyV1: false }
  if (!storage) return result
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      if (data && typeof data === 'object') result.data = data
      return result
    }
    // The v4 / v3 keys are left in place as a backup; the engine writes v5 from now on.
    const rawV4 = storage.getItem(V4_SAVE_KEY)
    if (rawV4) {
      const data = JSON.parse(rawV4)
      if (data && typeof data === 'object') {
        result.data = migrateV4toV5(data)
        result.migratedFrom = 4
      }
      return result
    }
    const rawV3 = storage.getItem(V3_SAVE_KEY)
    if (rawV3) {
      const data = JSON.parse(rawV3)
      if (data && typeof data === 'object') {
        result.data = migrateV4toV5(migrateV3toV4(data))
        result.migratedFrom = 3
      }
      return result
    }
    if (storage.getItem(LEGACY_SAVE_KEY)) result.legacyV1 = true
  } catch {
    // Corrupt save: start fresh
  }
  return result
}

export function writeSave(payload, storage = getStorage()) {
  if (!storage) return false
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ ...payload, version: SAVE_VERSION }))
    return true
  } catch {
    return false
  }
}

export function clearSave(storage = getStorage()) {
  if (!storage) return
  for (const key of [SAVE_KEY, V4_SAVE_KEY, V3_SAVE_KEY]) {
    try {
      storage.removeItem(key)
    } catch {
      // ignore
    }
  }
}

export function buildSavePayload(engine) {
  return {
    level: engine.level,
    exp: engine.exp,
    expMax: engine.expMax,
    gold: engine.gold,
    crystals: engine.crystals,
    cores: engine.cores,
    skillPoints: engine.skillPoints,
    highestTowerFloor: engine.highestTowerFloor,
    towerFloor: engine.towerFloor,
    auto: engine.auto,
    veteranGiftClaimed: engine._veteranGiftClaimed,
    shopPurchases: engine.shopPurchases,
    activeElixirs: engine.activeElixirs,
    enhancePity: engine.enhancePity,
    settings: engine.settings,
    equipment: engine.equipment,
    inventory: engine.inventory,
    loadout: engine.loadout,
    unlockedSkills: engine.unlockedSkills,
    skillLevels: engine.skillLevels,
    skillRunes: engine.skillRunes,
    unlockedRunes: engine.unlockedRunes,
    guildBuffLevels: engine.guildBuffLevels,
    quests: engine.quests,
    statsTotals: engine.statsTotals,
    // v4
    materials: engine.materials,
    zoneProgress: engine.zoneProgress,
    // While the tab is hidden, offline time counts from the moment it was hidden
    lastSeen: engine._hiddenAt || Date.now(),
    afkState: engine._isAfkFarming()
      ? { zoneId: engine.activeZoneId, since: engine.farmSession ? engine.farmSession.startedAt : Date.now() }
      : null,
    lastAfkZoneId: engine.afkZoneId,
    pendingOfflineReward: engine.pendingOfflineReward,
  }
}

/** Applies a (v5-shaped) save object onto a freshly defaulted engine. */
export function applySaveData(engine, data) {
  if (!data || typeof data !== 'object') return

  if (typeof data.level === 'number') engine.level = Math.max(1, Math.floor(data.level))
  if (typeof data.exp === 'number') engine.exp = Math.max(0, data.exp)
  // v4.1: the exp curve is derived from level (older saves stored a different scale)
  engine.expMax = expForLevel(engine.level)
  if (engine.exp >= engine.expMax) engine.exp = engine.expMax - 1
  if (typeof data.gold === 'number') engine.gold = Math.max(0, Math.floor(data.gold))
  if (typeof data.crystals === 'number') engine.crystals = Math.max(0, Math.floor(data.crystals))
  if (typeof data.cores === 'number') engine.cores = Math.max(0, Math.floor(data.cores))
  if (typeof data.skillPoints === 'number') engine.skillPoints = Math.max(0, Math.floor(data.skillPoints))
  if (typeof data.highestTowerFloor === 'number') engine.highestTowerFloor = Math.max(0, Math.floor(data.highestTowerFloor))
  if (typeof data.towerFloor === 'number') engine.towerFloor = clamp(Math.floor(data.towerFloor), 1, engine.highestTowerFloor + 1)
  if (typeof data.auto === 'boolean') engine.auto = data.auto
  if (typeof data.veteranGiftClaimed === 'boolean') engine._veteranGiftClaimed = data.veteranGiftClaimed

  if (data.shopPurchases && typeof data.shopPurchases === 'object') {
    const bagExp = clamp(Math.floor(data.shopPurchases.bag_expand || 0), 0, 2)
    engine.shopPurchases = { ...engine.shopPurchases, ...data.shopPurchases, bag_expand: bagExp }
    engine.maxInventory = BASE_MAX_INVENTORY + bagExp * 40
  }

  if (Array.isArray(data.activeElixirs)) {
    const validIds = new Set(SHOP_ITEMS.filter((i) => i.kind === 'elixir').map((i) => i.id))
    engine.activeElixirs = Array.from(new Set(data.activeElixirs.filter((id) => validIds.has(id))))
  }

  if (data.enhancePity && typeof data.enhancePity === 'object') {
    for (const s of EQUIP_SLOTS) {
      engine.enhancePity[s.key] = Math.max(0, Math.floor(data.enhancePity[s.key] || 0))
    }
  }

  if (data.settings && typeof data.settings === 'object') {
    const validAutoSell = ['off', 'common', 'rare']
    engine.settings = {
      ...engine.settings,
      ...data.settings,
      autoSellRarity: validAutoSell.includes(data.settings.autoSellRarity) ? data.settings.autoSellRarity : 'off',
    }
  }

  if (data.equipment && typeof data.equipment === 'object') {
    const merged = { ...createStarterEquipment(), ...data.equipment }
    for (const slotKey of Object.keys(merged)) {
      if (merged[slotKey]) merged[slotKey] = normalizeItem(merged[slotKey])
    }
    engine.equipment = merged
  }

  if (Array.isArray(data.inventory)) {
    engine.inventory = data.inventory.slice(0, engine.maxInventory).map((it) => normalizeItem(it))
  }

  if (data.unlockedSkills && typeof data.unlockedSkills === 'object') {
    for (const def of SKILL_LIBRARY) {
      if (data.unlockedSkills[def.id]) engine.unlockedSkills[def.id] = true
    }
  }

  if (data.skillLevels && typeof data.skillLevels === 'object') {
    for (const k of Object.keys(engine.skillLevels)) {
      const val = Number(data.skillLevels[k])
      if (Number.isFinite(val)) engine.skillLevels[k] = clamp(Math.floor(val), 1, 10)
    }
  }

  if (Array.isArray(data.loadout)) {
    const ids = data.loadout.slice(0, 5)
    const valid = ids.length === 5 && ids.every((id) => SKILL_MAP[id] && engine.unlockedSkills[id]) && new Set(ids).size === 5
    engine.loadout = valid ? [...ids] : [...DEFAULT_LOADOUT]
  }

  if (data.unlockedRunes && typeof data.unlockedRunes === 'object') {
    for (const k of Object.keys(engine.unlockedRunes)) {
      const validIds = new Set((SKILL_RUNES[k] || []).map((r) => r.id))
      const saved = Array.isArray(data.unlockedRunes[k]) ? data.unlockedRunes[k] : []
      engine.unlockedRunes[k] = Array.from(new Set(['default', ...saved.filter((id) => validIds.has(id))]))
    }
  }

  if (data.skillRunes && typeof data.skillRunes === 'object') {
    for (const k of Object.keys(engine.skillRunes)) {
      const candidate = data.skillRunes[k]
      engine.skillRunes[k] = (engine.unlockedRunes[k] || ['default']).includes(candidate) ? candidate : 'default'
    }
  }

  if (data.guildBuffLevels && typeof data.guildBuffLevels === 'object') {
    for (const def of GUILD_BUFFS) {
      const val = Number(data.guildBuffLevels[def.id])
      if (Number.isFinite(val)) engine.guildBuffLevels[def.id] = clamp(Math.floor(val), 0, def.maxLevel)
    }
  }

  if (Array.isArray(data.quests) && data.quests.length > 0) {
    const byId = new Map(data.quests.map((q) => [q.id, q]))
    engine.quests = INITIAL_QUESTS.map((base) => {
      const saved = byId.get(base.id)
      if (!saved) return deepClone(base)
      return {
        ...deepClone(base),
        ...saved,
        rewardGold: typeof saved.rewardGold === 'number' ? saved.rewardGold : base.rewardGold,
        rewardCrystals: typeof saved.rewardCrystals === 'number' ? saved.rewardCrystals : base.rewardCrystals,
        rewardCores: typeof saved.rewardCores === 'number' ? saved.rewardCores : base.rewardCores,
        rewardExp: typeof saved.rewardExp === 'number' ? saved.rewardExp : base.rewardExp,
      }
    })
  }

  if (data.statsTotals && typeof data.statsTotals === 'object') {
    engine.statsTotals = { ...engine.statsTotals, ...data.statsTotals }
  }

  // ---- v4 fields ----
  if (data.materials && typeof data.materials === 'object') {
    const mats = {}
    for (const [id, qty] of Object.entries(data.materials)) {
      const n = Math.floor(Number(qty))
      if (MATERIALS[id] && Number.isFinite(n) && n > 0) mats[id] = n
    }
    engine.materials = mats
  }

  if (data.zoneProgress && typeof data.zoneProgress === 'object') {
    const base = defaultZoneProgress()
    for (const z of EXPLORE_ZONES) {
      const saved = data.zoneProgress[z.id]
      if (saved && typeof saved === 'object') {
        base[z.id] = {
          unlocked: Boolean(saved.unlocked) || base[z.id].unlocked,
          cleared: Boolean(saved.cleared),
          clears: Math.max(0, Math.floor(saved.clears || 0)),
        }
      }
    }
    engine.zoneProgress = base
  }

  if (typeof data.lastAfkZoneId === 'string' && EXPLORE_ZONES.some((z) => z.id === data.lastAfkZoneId)) {
    engine.afkZoneId = data.lastAfkZoneId
  }

  if (data.pendingOfflineReward && typeof data.pendingOfflineReward === 'object') {
    const p = data.pendingOfflineReward
    engine.pendingOfflineReward = {
      ...p,
      items: Array.isArray(p.items) ? p.items.map((it) => normalizeItem(it)) : [],
      materials: p.materials && typeof p.materials === 'object' ? { ...p.materials } : {},
    }
  }
}
