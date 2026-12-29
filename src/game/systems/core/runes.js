import { BLESSINGS, CORE_TUNING, LOADOUT_TEXT, PASSIVE_MAP, DUAL_RUNE_MAP, DUAL_RUNE_TUNING, EFFECT_RUNES, FORM_RUNES, LEGACY_SKILL_KEYS, RUNE_MAX_RANK, RUNE_OVERFLOW_CRYSTALS, RUNE_RANK_MULT, SKILL_MAP, ZONE_RUNE_POOLS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== BUILD HELPERS: GEAR SETS, ASPECTS, BLESSINGS, RUNES ====================

/** @this {GameEngine} */
export function _getBlessingStacks(id) {
  return this.blessings[id] || 0
}

// Accepts a skill id or a legacy key ('1'..'5' = the 5 original skills, not loadout slots).
/** @this {GameEngine} */
export function _skillId(idOrKey) {
  const k = String(idOrKey)
  return LEGACY_SKILL_KEYS[k] || k
}

/** @this {GameEngine} */
export function _getSkillRune(idOrKey) {
  return this.skillRunes[this._skillId(idOrKey)] || 'default'
}

// ---- v6 phase C: dual rune slots (15 form + 9 effect, global unlock rank 1..3) ----
/** @this {GameEngine} */
export function getDualRuneRank(runeId) {
  return this.unlockedDualRunes[runeId] || 0
}

/** @this {GameEngine} */
export function getSkillDualRunes(idOrKey) {
  const k = this._skillId(idOrKey)
  return this.skillDualRunes[k] || { form: null, effect: null }
}

/** @this {GameEngine} */
export function getEffectiveSkillMods(idOrKey, opts = {}) {
  const k = this._skillId(idOrKey)
  const def = SKILL_MAP[k]
  const pair = this.getSkillDualRunes(k)
  const T = DUAL_RUNE_TUNING
  const form = pair.form && DUAL_RUNE_MAP[pair.form]?.skillType === def?.type && this.getDualRuneRank(pair.form) >= 1 ? pair.form : null
  const effect = pair.effect && DUAL_RUNE_MAP[pair.effect]?.slot === 'effect' && this.getDualRuneRank(pair.effect) >= 1 ? pair.effect : null
  const formRank = form ? this.getDualRuneRank(form) : 0
  const effectRank = effect ? this.getDualRuneRank(effect) : 0
  const formScale = formRank > 0 ? RUNE_RANK_MULT[formRank - 1] : 1
  const effectScale = effectRank > 0 ? RUNE_RANK_MULT[effectRank - 1] : 1
  const chargeRatio = clamp(Number(opts.chargeRatio) || 0, 0, 1)

  let dmgMult = 1
  let cdMult = 1
  let rangeMult = 1
  let staggerMult = 1
  let durMult = 1
  let powerMult = 1
  let isFullCircle = false
  let triWaveMult = 0
  let aftershockMult = 0
  let burstGuardScale = 0
  let hasThorns = false
  let thornsScale = 1
  let swiftGuardBonus = 0
  let hasRailgun = false
  let railgunScale = 1
  let swarmExtra = 0
  let hasGuardianTaunt = false
  let tauntRadius = 0
  let shareSummonBonus = 0

  // Form rune modifiers
  if (form === 'tri_wave') {
    triWaveMult = T.triWaveMult * formScale
  } else if (form === 'heavy_strike') {
    // phase D: uncharged tap deals heavyStrikeMult (1.45x); full 1 s charge scales up to heavyStrikeFullMult (1.8x)
    const rawHeavy = T.heavyStrikeMult + (T.heavyStrikeFullMult - T.heavyStrikeMult) * chargeRatio
    dmgMult *= 1 + (rawHeavy - 1) * formScale
    cdMult *= T.heavyStrikeCdMult
  } else if (form === 'whirlwind') {
    isFullCircle = true
    rangeMult *= 1 + T.whirlwindRadiusBonus * formScale
    dmgMult *= T.whirlwindDmgMult
  } else if (form === 'spread') {
    rangeMult *= 1 + T.spreadRadiusBonus * formScale
    dmgMult *= T.spreadDmgMult
  } else if (form === 'focus_cast') {
    rangeMult *= T.focusRadiusMult
    dmgMult *= 1 + T.focusDmgBonus * formScale
    staggerMult *= 1 + T.focusStaggerBonus * formScale
  } else if (form === 'aftershock') {
    aftershockMult = T.aftershockMult * formScale
  } else if (form === 'burst_guard') {
    burstGuardScale = formScale
  } else if (form === 'thorns') {
    hasThorns = true
    thornsScale = formScale
  } else if (form === 'swift_guard') {
    swiftGuardBonus = T.swiftGuardMoveBonus * formScale
  } else if (form === 'railgun') {
    hasRailgun = true
    railgunScale = formScale
  } else if (form === 'swarm') {
    swarmExtra = T.swarmExtraCount
    dmgMult *= T.swarmDmgMult
    durMult *= 1 + (formRank - 1) * T.swarmDurBonusPerRank
  } else if (form === 'guardian_summon') {
    hasGuardianTaunt = true
    tauntRadius = T.guardianTauntRadius * formScale
  } else if (form === 'endure') {
    durMult *= 1 + T.endureDurBonus * formScale
    powerMult *= T.endurePowerMult
  } else if (form === 'surge') {
    durMult *= T.surgeDurMult
    powerMult *= 1 + T.surgePowerBonus * formScale
  } else if (form === 'share') {
    shareSummonBonus = T.shareSummonBonus * formScale
  }

  // Effect rune modifiers
  let extraStatuses = null
  let extraMark = false
  let markDurationBonus = 0
  let leechPct = 0
  let feedbackRefund = 0
  let resonanceMult = 1
  let effectStatusId = null

  if (effect === 'burn') {
    extraStatuses = { burn: effectRank >= 3 ? 2 : 1 }
    effectStatusId = 'burn'
    dmgMult *= T.statusDmgPenalty
  } else if (effect === 'shock') {
    extraStatuses = { shock: effectRank >= 3 ? 2 : 1 }
    effectStatusId = 'shock'
    dmgMult *= T.statusDmgPenalty
  } else if (effect === 'chill') {
    extraStatuses = { chill: effectRank >= 3 ? 3 : 2 }
    effectStatusId = 'chill'
    dmgMult *= T.statusDmgPenalty
  } else if (effect === 'mark') {
    extraMark = true
    effectStatusId = 'mark'
    markDurationBonus = (effectRank - 1) * 1.5
    cdMult *= T.markCdPenalty
  } else if (effect === 'leech') {
    leechPct = T.leechPct * effectScale
  } else if (effect === 'feedback') {
    feedbackRefund = T.feedbackCdRefund * effectScale
  } else if (effect === 'resonance') {
    resonanceMult = 1 + T.resonanceBonus * effectScale
  } else if (effect === 'breaker') {
    staggerMult *= 1 + T.breakerStaggerBonus * effectScale
  } else if (effect === 'haste') {
    cdMult *= Math.max(0.5, 1 - T.hasteCdReduction * effectScale)
    dmgMult *= T.hasteDmgPenalty
  }

  return {
    form,
    formRank,
    formScale,
    effect,
    effectRank,
    effectScale,
    dmgMult,
    cdMult,
    rangeMult,
    staggerMult,
    durMult,
    powerMult,
    isFullCircle,
    triWaveMult,
    aftershockMult,
    burstGuardScale,
    hasThorns,
    thornsScale,
    swiftGuardBonus,
    hasRailgun,
    railgunScale,
    swarmExtra,
    hasGuardianTaunt,
    tauntRadius,
    shareSummonBonus,
    extraStatuses,
    extraMark,
    markDurationBonus,
    leechPct,
    feedbackRefund,
    resonanceMult,
    effectStatusId,
  }
}

/** @this {GameEngine} */
export function equipSkillRune(skillId, slot, runeId) {
  soundEngine.unlock()
  const k = this._skillId(skillId)
  const sk = SKILL_MAP[k]
  if (!sk) return false
  if (slot !== 'form' && slot !== 'effect') return false
  if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)

  const cur = this.skillDualRunes[k] || { form: null, effect: null }
  if (!runeId) {
    cur[slot] = null
    this.skillDualRunes[k] = cur
    if (slot === 'form' && this.skillRunes[k] !== 'default') this.skillRunes[k] = 'default'
    this._syncActivePreset()
    soundEngine.playEquip()
    this._notify(`已卸下 ${sk.name} 的${slot === 'form' ? '形態' : '效果'}符文`, '#c4bddb')
    this._saveState()
    return true
  }

  const rDef = DUAL_RUNE_MAP[runeId]
  if (!rDef || rDef.slot !== slot) return false
  if (slot === 'form' && rDef.skillType !== sk.type) {
    this._notify(`形態符文【${rDef.name}】僅適用於${rDef.skillType}類技能`, '#ff7a95')
    return false
  }
  const rank = this.getDualRuneRank(runeId)
  if (rank < 1) {
    this._notify(`符文【${rDef.name}】尚未解鎖（${rDef.sourceLabel}）`, '#ff7a95')
    return false
  }

  cur[slot] = runeId
  this.skillDualRunes[k] = cur
  this._syncActivePreset()
  soundEngine.playEquip()
  this._notify(`${sk.name} 裝備${slot === 'form' ? '形態' : '效果'}符文：【${rDef.name} ${rank}階】`, rDef.color)
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function grantRuneDrop(runeId) {
  const rDef = DUAL_RUNE_MAP[runeId]
  if (!rDef) return null
  const prevRank = this.getDualRuneRank(runeId)
  if (prevRank >= RUNE_MAX_RANK) {
    this.crystals += RUNE_OVERFLOW_CRYSTALS
    const out = {
      runeId,
      name: rDef.name,
      icon: rDef.icon,
      color: rDef.color,
      slot: rDef.slot,
      prevRank,
      newRank: prevRank,
      isNew: false,
      overflowCrystals: RUNE_OVERFLOW_CRYSTALS,
    }
    this._pushLootFeed(`💠 ${rDef.name} 已滿階 → +${RUNE_OVERFLOW_CRYSTALS} 星晶`, rDef.color)
    this._notify(`符文【${rDef.name}】已達 3 階，轉化為 +${RUNE_OVERFLOW_CRYSTALS} 星晶`, rDef.color)
    return out
  }
  const newRank = prevRank + 1
  this.unlockedDualRunes[runeId] = newRank
  const isNew = prevRank === 0
  const out = {
    runeId,
    name: rDef.name,
    icon: rDef.icon,
    color: rDef.color,
    slot: rDef.slot,
    prevRank,
    newRank,
    isNew,
    overflowCrystals: 0,
  }
  const slotLabel = rDef.slot === 'form' ? '形態符文' : '效果符文'
  const tag = isNew ? `獲得新${slotLabel}` : `${slotLabel}升階`
  this._pushLootFeed(`${rDef.icon} ${tag}：${rDef.name}（${newRank}階）`, rDef.color)
  this._notify(`${tag}：【${rDef.name}】${isNew ? '1 階' : `${prevRank} → ${newRank} 階`}！`, rDef.color)
  this._pushChat('戰利', `${tag}：【${rDef.name}】${newRank} 階！`, 'loot')
  return out
}

/** @this {GameEngine} */
export function _rollEffectRune(zoneId) {
  const weights = ZONE_RUNE_POOLS[zoneId] || ZONE_RUNE_POOLS.frontier_obsidian
  const candidates = EFFECT_RUNES.filter((r) => this.getDualRuneRank(r.id) < RUNE_MAX_RANK)
  const pool = candidates.length > 0 ? candidates : EFFECT_RUNES
  const total = pool.reduce((sum, r) => sum + (weights[r.id] || 1), 0)
  let pick = Math.random() * total
  for (const r of pool) {
    pick -= weights[r.id] || 1
    if (pick <= 0) return this.grantRuneDrop(r.id)
  }
  return this.grantRuneDrop(pool[0].id)
}

/** @this {GameEngine} */
export function _rollFormRune() {
  const candidates = FORM_RUNES.filter((r) => this.getDualRuneRank(r.id) < RUNE_MAX_RANK)
  const pool = candidates.length > 0 ? candidates : FORM_RUNES
  const chosen = pool[Math.floor(Math.random() * pool.length)]
  return this.grantRuneDrop(chosen.id)
}

// Skill id equipped in slot key '1'..'5' (or null)
/** @this {GameEngine} */
export function _slotSkillId(key) {
  const i = Number(key) - 1
  return Number.isInteger(i) && i >= 0 && i < 5 ? this.loadout[i] || null : null
}

/** @this {GameEngine} */
export function _slotKeyOf(skillId) {
  const i = this.loadout.indexOf(skillId)
  return i >= 0 ? String(i + 1) : null
}

// ---- passives / core talents (v6 phase B wave 2) ----

// Core talent slot: Lv.10 or the zone 2 boss cleared, whichever comes first.
// Equipped, ignoring afkOnly
/** @this {GameEngine} */
export function _hasPassive(id) {
  return this.passives.includes(id)
}

// Equipped and in effect right now (afkOnly passives need the auto-battle to be running)
/** @this {GameEngine} */
export function _passiveOn(id) {
  return this.passives.includes(id) && (!PASSIVE_MAP[id].afkOnly || this._autoActive())
}

/** @this {GameEngine} */
export function _ultCost() {
  return this.coreTalent === 'resonance_core' ? CORE_TUNING.resonanceCoreCost : 100
}

// +8% per level
/** @this {GameEngine} */
export function _skillLevelMult(skillId) {
  return 1 + ((this.skillLevels[skillId] || 1) - 1) * 0.08
}

// Lv.5 cuts cooldowns by 10%
/** @this {GameEngine} */
export function _skillBaseCd(skillId) {
  const def = SKILL_MAP[skillId]
  const lvl = this.skillLevels[skillId] || 1
  return def.cd * (lvl >= 5 ? 0.9 : 1)
}

// Subtract seconds from every skill cooldown (refunds): slot values and swapped-out skills.
/** @this {GameEngine} */
export function _reduceSkillCooldowns(seconds) {
  for (const k of ['1', '2', '3', '4', '5']) {
    this.cooldowns[k] = Math.max(0, (this.cooldowns[k] || 0) - seconds)
  }
  for (const id of Object.keys(this.skillCooldowns)) {
    this.skillCooldowns[id] = Math.max(0, (this.skillCooldowns[id] || 0) - seconds)
  }
  this._syncSkillCooldowns()
}

// Keep skillCooldowns[id] equal to the live slot cooldown of equipped skills.
/** @this {GameEngine} */
export function _syncSkillCooldowns() {
  for (let i = 0; i < 5; i++) {
    const id = this.loadout[i]
    if (id) this.skillCooldowns[id] = this.cooldowns[String(i + 1)] || 0
  }
}

/** @this {GameEngine} */
export function _hasCombatElixir(elixirId) {
  return this.combatElixirs.includes(elixirId)
}
