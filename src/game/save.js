// Save / load / migration. v4 adds materials, zone progression and AFK state;
// v5 (skills v6 phase B) moves skills / runes to skill ids and adds the 5-slot loadout, passives, core talent
// and loadout presets (all optional fields: v5 saves written before wave 2 get them built on load).
import {
  AI_ACTION_MAP,
  AI_CONDITION_MAP,
  AI_FOCUS_TARGETS,
  AI_STATUS_OPTIONS,
  AI_STRATEGY_MAX_RULES,
  AI_STRATEGY_PRESET_MAP,
  AI_TARGET_TYPES,
  CORE_TALENT_MAP,
  DEFAULT_AI_STRATEGY,
  DEFAULT_LOADOUT,
  DEFAULT_PRESETS,
  DUAL_RUNE_MAP,
  EQUIP_SLOTS,
  EXPLORE_ZONES,
  GUILD_BUFFS,
  INITIAL_QUESTS,
  LEGACY_SKILL_KEYS,
  MATERIALS,
  MAX_PRESETS,
  PASSIVE_MAP,
  PASSIVE_SLOT_COUNT,
  PRESET_NAME_MAX,
  PROMOTED_RUNES,
  RUNE_LEGACY_MAP,
  RUNE_MAX_RANK,
  SHOP_ITEMS,
  SKILL_LIBRARY,
  SKILL_MAP,
  SKILL_RUNES,
  clamp,
  expForLevel,
  createStarterEquipment,
} from './constants.js'
import { MAX_ENHANCE, normalizeItem } from './items.js'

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
    out[z.id] = { unlocked: !z.unlockAfter, cleared: false, clears: 0, wave: 1 }
  }
  return out
}

// ---------------------------------------------------------------------------
// Unified Slot Enhancement helpers (gear v7)
// ---------------------------------------------------------------------------

export function emptySlotEnhance() {
  return Object.fromEntries(EQUIP_SLOTS.map((s) => [s.key, 0]))
}

export function normalizeSlotEnhance(rawSlotEnhance, equipment = null) {
  const out = emptySlotEnhance()
  for (const s of EQUIP_SLOTS) {
    let val = 0
    if (rawSlotEnhance && typeof rawSlotEnhance === 'object') {
      const n = Math.floor(Number(rawSlotEnhance[s.key]))
      if (Number.isFinite(n) && n > 0) val = clamp(n, 0, MAX_ENHANCE)
    }
    // Seamless migration from legacy per-item enhancement on equipped gear
    const eqEnh = Math.floor(Number(equipment?.[s.key]?.enhance) || 0)
    if (Number.isFinite(eqEnh) && eqEnh > val) {
      val = clamp(eqEnh, 0, MAX_ENHANCE)
    }
    out[s.key] = val
  }
  return out
}

// ---------------------------------------------------------------------------
// Dual rune helpers (skills v6 phase C)
// ---------------------------------------------------------------------------

export function emptyDualRunes() {
  return Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, { form: null, effect: null }]))
}

export function cloneDualRunes(map) {
  const out = emptyDualRunes()
  if (!map || typeof map !== 'object') return out
  for (const def of SKILL_LIBRARY) {
    const entry = map[def.id]
    if (entry && typeof entry === 'object') {
      out[def.id] = { form: entry.form || null, effect: entry.effect || null }
    }
  }
  return out
}

export function normalizeUnlockedDualRunes(rawDual, legacyUnlockedRunes) {
  const out = {}
  if (rawDual && typeof rawDual === 'object') {
    for (const [id, rank] of Object.entries(rawDual)) {
      const n = Math.floor(Number(rank))
      if (DUAL_RUNE_MAP[id] && Number.isFinite(n) && n >= 1) {
        out[id] = clamp(n, 1, RUNE_MAX_RANK)
      }
    }
  }
  if (legacyUnlockedRunes && typeof legacyUnlockedRunes === 'object') {
    for (const list of Object.values(legacyUnlockedRunes)) {
      if (!Array.isArray(list)) continue
      for (const oldId of list) {
        const mapped = RUNE_LEGACY_MAP[oldId]
        if (mapped && DUAL_RUNE_MAP[mapped.id] && !out[mapped.id]) {
          out[mapped.id] = 1
        }
      }
    }
  }
  return out
}

export function normalizeSkillDualRunes(rawDual, legacySkillRunes, unlockedDual) {
  const out = emptyDualRunes()
  const hasNew = rawDual && typeof rawDual === 'object'
  for (const def of SKILL_LIBRARY) {
    let form = null
    let effect = null
    const entry = hasNew ? rawDual[def.id] : null
    if (entry && typeof entry === 'object') {
      const fDef = DUAL_RUNE_MAP[entry.form]
      if (fDef && fDef.slot === 'form' && fDef.skillType === def.type && unlockedDual[fDef.id] >= 1) {
        form = fDef.id
      }
      const eDef = DUAL_RUNE_MAP[entry.effect]
      if (eDef && eDef.slot === 'effect' && unlockedDual[eDef.id] >= 1) {
        effect = eDef.id
      }
    } else if (legacySkillRunes && typeof legacySkillRunes === 'object') {
      const mapped = RUNE_LEGACY_MAP[legacySkillRunes[def.id]]
      if (mapped && unlockedDual[mapped.id] >= 1) {
        const rDef = DUAL_RUNE_MAP[mapped.id]
        if (rDef && rDef.slot === 'form' && rDef.skillType === def.type) form = rDef.id
        else if (rDef && rDef.slot === 'effect') effect = rDef.id
      }
    }
    out[def.id] = { form, effect }
  }
  return out
}

// ---------------------------------------------------------------------------
// AFK AI strategy helpers (skills v6 phase D)
// ---------------------------------------------------------------------------

const VALID_SLOTS = new Set(['1', '2', '3', '4', '5'])
const VALID_TARGET_TYPES = new Set(AI_TARGET_TYPES.map((t) => t.id))
const VALID_FOCUS_TARGETS = new Set(AI_FOCUS_TARGETS.map((t) => t.id))
const VALID_STATUS_IDS = new Set(AI_STATUS_OPTIONS.map((s) => s.id))

export function normalizeAiRule(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null
  const cType = raw.condition?.type
  const aType = raw.action?.type
  const cDef = AI_CONDITION_MAP[cType]
  const aDef = AI_ACTION_MAP[aType]
  if (!cDef || !aDef) return null

  let cVal = null
  if (cDef.valueKind === 'pct' || cDef.valueKind === 'count') {
    const n = Math.round(Number(raw.condition?.value))
    cVal = Number.isFinite(n) ? clamp(n, cDef.min, cDef.max) : cDef.defaultValue
  } else if (cDef.valueKind === 'target_type') {
    cVal = VALID_TARGET_TYPES.has(raw.condition?.value) ? raw.condition.value : cDef.defaultValue
  } else if (cDef.valueKind === 'status') {
    cVal = VALID_STATUS_IDS.has(raw.condition?.value) ? raw.condition.value : cDef.defaultValue
  }

  let aVal = null
  if (aDef.valueKind === 'slot') {
    const s = String(raw.action?.value ?? '')
    aVal = VALID_SLOTS.has(s) ? s : aDef.defaultValue
  } else if (aDef.valueKind === 'focus_target') {
    aVal = VALID_FOCUS_TARGETS.has(raw.action?.value) ? raw.action.value : aDef.defaultValue
  }

  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 24) : `rule_${idx + 1}`
  return {
    id,
    enabled: raw.enabled !== false,
    condition: { type: cType, value: cVal },
    action: { type: aType, value: aVal },
  }
}

export function normalizeAiStrategy(raw) {
  if (!raw || typeof raw !== 'object') {
    return { preset: DEFAULT_AI_STRATEGY.preset, rules: [] }
  }
  const preset =
    raw.preset === 'custom' || AI_STRATEGY_PRESET_MAP[raw.preset]
      ? raw.preset
      : DEFAULT_AI_STRATEGY.preset
  const rawRules = Array.isArray(raw.rules)
    ? raw.rules
    : AI_STRATEGY_PRESET_MAP[preset]?.rules || []
  const rules = []
  for (let i = 0; i < rawRules.length && rules.length < AI_STRATEGY_MAX_RULES; i++) {
    const norm = normalizeAiRule(rawRules[i], i)
    if (norm) rules.push(norm)
  }
  return { preset, rules }
}

export function cloneAiStrategy(strategy) {
  const norm = normalizeAiStrategy(strategy)
  return {
    preset: norm.preset,
    rules: norm.rules.map((r) => ({
      id: r.id,
      enabled: r.enabled,
      condition: { ...r.condition },
      action: { ...r.action },
    })),
  }
}

// ---------------------------------------------------------------------------
// Loadout presets (pure helpers; the engine owns the live copy)
// preset = { id, name, autoApply: 'explore' | 'combat' | null, loadout[5], skillRunes{}, skillDualRunes{}, passives[3], coreTalent, aiStrategy }
// ---------------------------------------------------------------------------

export function makePreset(id, name, autoApply, cfg) {
  return {
    id,
    name,
    autoApply: autoApply === 'explore' || autoApply === 'combat' ? autoApply : null,
    loadout: [...cfg.loadout],
    skillRunes: { ...cfg.skillRunes },
    skillDualRunes: cloneDualRunes(cfg.skillDualRunes),
    passives: Array.from({ length: PASSIVE_SLOT_COUNT }, (_, i) => (cfg.passives && cfg.passives[i]) || null),
    coreTalent: cfg.coreTalent || null,
    aiStrategy: cloneAiStrategy(cfg.aiStrategy),
  }
}

// The two starting presets (掛機 = explore, 討伐 = combat), both copies of cfg.
export function buildDefaultPresets(cfg) {
  return DEFAULT_PRESETS.map((d, i) => makePreset(`p${i + 1}`, d.name, d.autoApply, cfg))
}

export function hasSummonSkill(loadout) {
  return loadout.some((id) => SKILL_MAP[id] && SKILL_MAP[id].type === 'summon')
}

/**
 * Validates presets read from a save. Returns the cleaned list, or null when nothing usable was saved.
 * ctx: { unlockedSkills, unlockedRunes, unlockedPassives, unlockedCore, fallback: { loadout, skillRunes } }
 */
export function normalizePresets(raw, ctx) {
  if (!Array.isArray(raw)) return null
  const out = []
  const usedIds = new Set()
  const usedMarks = new Set()
  for (const r of raw) {
    if (out.length >= MAX_PRESETS) break
    if (!r || typeof r !== 'object') continue
    let id = typeof r.id === 'string' && r.id && !usedIds.has(r.id) ? r.id : null
    for (let n = 1; !id; n++) if (!usedIds.has(`p${n}`)) id = `p${n}`
    usedIds.add(id)
    const name = (typeof r.name === 'string' ? r.name.trim() : '').slice(0, PRESET_NAME_MAX) || `配置 ${out.length + 1}`
    const mark = (r.autoApply === 'explore' || r.autoApply === 'combat') && !usedMarks.has(r.autoApply) ? r.autoApply : null
    if (mark) usedMarks.add(mark)
    const ids = Array.isArray(r.loadout) ? r.loadout.slice(0, 5) : []
    const loadoutOk = ids.length === 5 && ids.every((x) => SKILL_MAP[x] && ctx.unlockedSkills[x]) && new Set(ids).size === 5
    const loadout = loadoutOk ? ids : [...ctx.fallback.loadout]
    const skillRunes = {}
    for (const def of SKILL_LIBRARY) {
      const cand = r.skillRunes && r.skillRunes[def.id]
      skillRunes[def.id] = (ctx.unlockedRunes[def.id] || ['default']).includes(cand) ? cand : 'default'
    }
    const skillDualRunes = normalizeSkillDualRunes(
      r.skillDualRunes,
      skillRunes,
      ctx.unlockedDualRunes || {}
    )
    const seen = new Set()
    const passives = Array.from({ length: PASSIVE_SLOT_COUNT }, (_, i) => {
      const pid = Array.isArray(r.passives) ? r.passives[i] : null
      if (!PASSIVE_MAP[pid] || !ctx.unlockedPassives[pid] || seen.has(pid)) return null
      seen.add(pid)
      return pid
    })
    let coreTalent = CORE_TALENT_MAP[r.coreTalent] && ctx.unlockedCore[r.coreTalent] ? r.coreTalent : null
    if (coreTalent === 'lone_wolf' && hasSummonSkill(loadout)) coreTalent = null
    const aiStrategy = normalizeAiStrategy(r.aiStrategy || ctx.fallback?.aiStrategy)
    out.push({ id, name, autoApply: mark, loadout: [...loadout], skillRunes, skillDualRunes, passives, coreTalent, aiStrategy })
  }
  return out.length > 0 ? out : null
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
// original keys. SP, gold, cores and every unlock are kept. The two starting presets are built from the
// migrated config (the engine also builds them on load for v5 saves that predate presets).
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

  const loadout = [...DEFAULT_LOADOUT]
  const unlockedDualRunes = normalizeUnlockedDualRunes(null, unlockedRunes)
  const skillDualRunes = normalizeSkillDualRunes(null, skillRunes, unlockedDualRunes)
  return {
    ...data,
    version: 5,
    loadout,
    unlockedSkills,
    skillLevels,
    skillRunes,
    unlockedRunes,
    unlockedDualRunes,
    skillDualRunes,
    // wave 2: no passives yet; the two starting presets are built from the migrated config
    unlockedPassives: {},
    passives: Array(PASSIVE_SLOT_COUNT).fill(null),
    coreTalent: null,
    aiStrategy: cloneAiStrategy(DEFAULT_AI_STRATEGY),
    presets: buildDefaultPresets({ loadout, skillRunes, skillDualRunes, passives: [], coreTalent: null, aiStrategy: DEFAULT_AI_STRATEGY }),
    activePresetId: 'p1',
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
  if (typeof engine._syncActivePreset === 'function') engine._syncActivePreset()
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
    slotEnhance: engine.slotEnhance,
    settings: engine.settings,
    equipment: engine.equipment,
    inventory: engine.inventory,
    loadout: engine.loadout,
    unlockedSkills: engine.unlockedSkills,
    skillLevels: engine.skillLevels,
    skillRunes: engine.skillRunes,
    unlockedRunes: engine.unlockedRunes,
    // skills v6 phase C: dual runes
    unlockedDualRunes: engine.unlockedDualRunes,
    skillDualRunes: engine.skillDualRunes,
    // skills v6 wave 2
    unlockedPassives: engine.unlockedPassives,
    unlockedCoreTalents: engine.unlockedCoreTalents,
    passives: engine.passives,
    coreTalent: engine.coreTalent,
    // skills v6 phase D: AFK AI strategy
    aiStrategy: engine.aiStrategy,
    presets: engine.presets,
    activePresetId: engine.activePresetId,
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

  // gear v7: unified slot enhancement (automatically migrates legacy item.enhance on equipped gear)
  engine.slotEnhance = normalizeSlotEnhance(data.slotEnhance, engine.equipment)
  for (const s of EQUIP_SLOTS) {
    if (engine.equipment[s.key]) engine.equipment[s.key].enhance = 0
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

  // ---- skills v6 phase C: dual rune slots (migrates legacy runes on first load) ----
  engine.unlockedDualRunes = normalizeUnlockedDualRunes(data.unlockedDualRunes, engine.unlockedRunes)
  engine.skillDualRunes = normalizeSkillDualRunes(data.skillDualRunes, engine.skillRunes, engine.unlockedDualRunes)

  // ---- skills v6 wave 2: passives, core talent, presets ----
  if (data.unlockedPassives && typeof data.unlockedPassives === 'object') {
    for (const id of Object.keys(PASSIVE_MAP)) {
      if (data.unlockedPassives[id]) engine.unlockedPassives[id] = true
    }
  }
  if (Array.isArray(data.passives)) {
    const seen = new Set()
    engine.passives = Array.from({ length: PASSIVE_SLOT_COUNT }, (_, i) => {
      const id = data.passives[i]
      if (!PASSIVE_MAP[id] || !engine.unlockedPassives[id] || seen.has(id)) return null
      seen.add(id)
      return id
    })
  }
  if (data.unlockedCoreTalents && typeof data.unlockedCoreTalents === 'object') {
    for (const id of Object.keys(CORE_TALENT_MAP)) {
      if (data.unlockedCoreTalents[id]) engine.unlockedCoreTalents[id] = true
    }
  }
  if (CORE_TALENT_MAP[data.coreTalent] && engine.unlockedCoreTalents[data.coreTalent]) {
    engine.coreTalent = data.coreTalent
  }
  // lone_wolf never coexists with a summon-type skill: drop the talent (it stays unlocked)
  if (engine.coreTalent === 'lone_wolf' && hasSummonSkill(engine.loadout)) engine.coreTalent = null

  // ---- skills v6 phase D: AFK AI strategy ----
  engine.aiStrategy = normalizeAiStrategy(data.aiStrategy)

  const cfg = {
    loadout: engine.loadout,
    skillRunes: engine.skillRunes,
    skillDualRunes: engine.skillDualRunes,
    passives: engine.passives,
    coreTalent: engine.coreTalent,
    aiStrategy: engine.aiStrategy,
  }
  const presets = normalizePresets(data.presets, {
    unlockedSkills: engine.unlockedSkills,
    unlockedRunes: engine.unlockedRunes,
    unlockedDualRunes: engine.unlockedDualRunes,
    unlockedPassives: engine.unlockedPassives,
    unlockedCore: engine.unlockedCoreTalents,
    fallback: cfg,
  })
  engine.presets = presets || buildDefaultPresets(cfg)
  engine.activePresetId = engine.presets.some((pr) => pr.id === data.activePresetId) ? data.activePresetId : engine.presets[0].id
  // the live config is the source of truth: the active preset mirrors it
  engine._syncActivePreset()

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
          wave: Math.max(1, Math.floor(Number(saved.wave) || 1)),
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
