import * as C from '../game/constants.js'

// ============================================================================
// Skill library helpers (skills v6 phase B). UI code goes through these so it
// works with the 16-skill SKILL_LIBRARY and degrades to the legacy 5-skill
// SKILLS list when the new constants are missing.
// ============================================================================

export const DEFAULT_SKILL_TYPES = {
  slash: '斬擊',
  spell: '法術',
  guard: '防禦',
  summon: '召喚',
  support: '輔助',
}

export const SKILL_TYPE_LIST = Object.keys(C.SKILL_TYPES || DEFAULT_SKILL_TYPES)
export const SKILL_TYPE_LABELS = C.SKILL_TYPES || DEFAULT_SKILL_TYPES

// legacy `SKILLS[].type` (display strings) -> new type keys
const LEGACY_TYPE_KEY = {
  斬擊: 'slash',
  範圍: 'spell',
  法術: 'spell',
  護盾: 'guard',
  防禦: 'guard',
  治療: 'support',
  輔助: 'support',
  召喚: 'summon',
}

export const DEFAULT_LOADOUT = ['slash', 'nova', 'shield', 'heal', 'summon']

function normalizeSkill(raw) {
  const typeKey = SKILL_TYPE_LABELS[raw.type] ? raw.type : LEGACY_TYPE_KEY[raw.type] || 'support'
  return {
    ...raw,
    type: typeKey,
    typeLabel: SKILL_TYPE_LABELS[typeKey] || raw.type,
    targeting: raw.targeting || 'target',
    statuses: Array.isArray(raw.statuses) ? raw.statuses : [],
    legacyKey: raw.legacyKey ?? raw.key,
    unlock: raw.unlock || { kind: 'start', value: 0, label: '初始技能' },
    unlockCost: raw.unlockCost || { sp: 0, gold: 0 },
  }
}

const RAW_LIST = Array.isArray(C.SKILL_LIBRARY) && C.SKILL_LIBRARY.length > 0 ? C.SKILL_LIBRARY : C.SKILLS || []

export const SKILL_LIST = RAW_LIST.map(normalizeSkill)
export const SKILL_BY_ID = Object.fromEntries(SKILL_LIST.map((s) => [s.id, s]))
export const HAS_LIBRARY = Array.isArray(C.SKILL_LIBRARY) && C.SKILL_LIBRARY.length > 0

export function getSkill(id) {
  return (id && SKILL_BY_ID[id]) || null
}

/** The 5 equipped skill ids (slot 0-4 <-> keys 1-5). */
export function getLoadout(hud) {
  const raw = Array.isArray(hud?.loadout) ? hud.loadout : DEFAULT_LOADOUT
  return Array.from({ length: 5 }, (_, i) => raw[i] || null)
}

/** hud.skills[id] with a legacy fallback when the engine does not provide it yet. */
export function getSkillState(hud, id) {
  const skill = SKILL_BY_ID[id]
  const loadout = getLoadout(hud)
  const given = hud?.skills?.[id]
  const legacyKey = skill?.legacyKey
  const levelFallback = hud?.skillLevels?.[id] ?? (legacyKey ? hud?.skillLevels?.[legacyKey] : undefined) ?? 1
  const runeFallback = hud?.skillRunes?.[id] ?? (legacyKey ? hud?.skillRunes?.[legacyKey] : undefined) ?? 'default'
  if (given) {
    return {
      unlocked: given.unlocked !== false,
      level: given.level || levelFallback,
      equippedSlot: given.equippedSlot ?? loadout.indexOf(id),
      canUnlock: Boolean(given.canUnlock),
      lockReason: given.lockReason || null,
      rune: given.rune || runeFallback,
    }
  }
  const slot = loadout.indexOf(id)
  return {
    unlocked: HAS_LIBRARY ? slot >= 0 : true,
    level: levelFallback,
    equippedSlot: slot,
    canUnlock: false,
    lockReason: null,
    rune: runeFallback,
  }
}

/** Rune list for a skill (skill-id keyed, legacy key-keyed as fallback). */
export function getSkillRunes(id) {
  const table = C.SKILL_RUNES || {}
  const skill = SKILL_BY_ID[id]
  return table[id] || (skill?.legacyKey ? table[skill.legacyKey] : null) || []
}

export function getUnlockedRuneIds(hud, id) {
  const skill = SKILL_BY_ID[id]
  return hud?.unlockedRunes?.[id] || (skill?.legacyKey ? hud?.unlockedRunes?.[skill.legacyKey] : null) || ['default']
}

/** Cooldown shown in UI: prefers live hud.cooldownMax when equipped, else mirrors engine formula (haste + Lv.5 -10%). */
export function effectiveCd(skill, hud) {
  if (!skill || !Number.isFinite(skill.cd)) return 0
  const st = getSkillState(hud, skill.id)
  if (st.equippedSlot >= 0) {
    const slotMax = hud?.cooldownMax?.[String(st.equippedSlot + 1)]
    if (Number.isFinite(slotMax) && slotMax > 0) return slotMax
  }
  const lvMult = (st.level || 1) >= 5 ? 0.9 : 1
  return (skill.cd * lvMult) / (1 + (hud?.stats?.haste || 0) / 140)
}
