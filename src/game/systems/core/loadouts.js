import { CORE_TALENT_MAP, LOADOUT_TEXT, MAX_PRESETS, PASSIVE_MAP, PASSIVE_SLOT_COUNT, PRESET_NAME_MAX, DUAL_RUNE_MAP, RUNE_LEGACY_MAP, SKILL_LIBRARY, SKILL_MAP, SKILL_RUNES } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { cloneAiStrategy, cloneDualRunes, hasSummonSkill, makePreset, normalizeAiStrategy, normalizeSkillDualRunes } from '../../save.js'
import { RESPEC_GOLD_COST } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== SKILLS, RUNES & TRAINER (v6 phase B) ====================

// Loadout edits are refused while a combat wave is running (hub and cleared / transition are fine).
/** @this {GameEngine} */
export function _canEditLoadout() {
  return this.scene === 'hub' || this.waveState !== 'combat'
}

/** @this {GameEngine} */
export function _skillUnlockMet(def) {
  const u = def.unlock
  if (!u || u.kind === 'start') return true
  if (u.kind === 'level') return this.level >= u.value
  if (u.kind === 'boss') return Boolean(this.zoneProgress[u.value] && this.zoneProgress[u.value].cleared)
  if (u.kind === 'tower') return this.highestTowerFloor >= u.value
  if (u.kind === 'slot') return this.coreSlotOpen
  return false
}

// { unlocked, level, equippedSlot (0..4 or -1), canUnlock, lockReason (string or null), rune }
/** @this {GameEngine} */
export function getSkillState(id) {
  const def = SKILL_MAP[id]
  if (!def) return null
  const unlocked = Boolean(this.unlockedSkills[id])
  const cost = def.unlockCost || { sp: 0, gold: 0 }
  const met = this._skillUnlockMet(def)
  const affordable = this.skillPoints >= (cost.sp || 0) && this.gold >= (cost.gold || 0)
  let lockReason = null
  if (!unlocked) {
    if (!met) lockReason = `解鎖條件：${def.unlock.label}`
    else if (!affordable) lockReason = `需要 ${cost.sp} 技能點與 ${cost.gold} 星幣`
  }
  return {
    unlocked,
    level: this.skillLevels[id] || 1,
    equippedSlot: this.loadout.indexOf(id),
    canUnlock: !unlocked && met && affordable,
    lockReason,
    rune: this.skillRunes[id] || 'default',
    chargeable: this.isSkillChargeable(id),
  }
}

// Unlocks a skill: condition (level / zone boss first clear / tower floor) + 1 SP + gold.
// Returns false when already unlocked, the condition is unmet or it cannot be afforded.
/** @this {GameEngine} */
export function unlockSkill(id) {
  soundEngine.unlock()
  const def = SKILL_MAP[this._skillId(id)]
  if (!def || this.unlockedSkills[def.id]) return false
  if (!this._skillUnlockMet(def)) {
    this._notify(`尚未達成解鎖條件：${def.unlock.label}`, '#ff7a95')
    return false
  }
  const cost = def.unlockCost || { sp: 0, gold: 0 }
  if (this.skillPoints < (cost.sp || 0)) {
    this._notify(`技能點數不足（需要 ${cost.sp} 點）`, '#ff7a95')
    return false
  }
  if (this.gold < (cost.gold || 0)) {
    this._notify(`星幣不足（需要 ${cost.gold} 星幣）`, '#ff7a95')
    return false
  }
  this.skillPoints -= cost.sp || 0
  this.gold -= cost.gold || 0
  this.unlockedSkills[def.id] = true
  soundEngine.playBlessing()
  this._notify(`已解鎖技能【${def.name}】！`, def.color)
  this._saveState()
  return true
}

// Puts an unlocked skill into loadout slot 0..4 (= key '1'..'5'). If the skill is already in another
// slot the two slots swap. Cooldowns follow the skill. Refused during combat waves.
/** @this {GameEngine} */
export function equipSkill(slotIndex, id) {
  soundEngine.unlock()
  const slot = Number(slotIndex)
  const skillId = this._skillId(id)
  if (!Number.isInteger(slot) || slot < 0 || slot > 4 || !SKILL_MAP[skillId]) return false
  if (!this.unlockedSkills[skillId]) {
    this._notify('技能尚未解鎖', '#ff7a95')
    return false
  }
  if (!this._canEditLoadout()) {
    this._notify('戰鬥中無法更換技能，請在據點或戰鬥間隔調整', '#ff7a95')
    return false
  }
  if (this.coreTalent === 'lone_wolf' && SKILL_MAP[skillId].type === 'summon') {
    this._notify(LOADOUT_TEXT.loneWolfBlocksSummon, '#ff7a95')
    return false
  }
  if (this.loadout[slot] === skillId) return true
  this._syncSkillCooldowns()
  const from = this.loadout.indexOf(skillId)
  if (from >= 0) {
    const a = String(slot + 1)
    const b = String(from + 1)
    ;[this.loadout[slot], this.loadout[from]] = [this.loadout[from], this.loadout[slot]]
    ;[this.cooldowns[a], this.cooldowns[b]] = [this.cooldowns[b], this.cooldowns[a]]
  } else {
    this.loadout[slot] = skillId
    this.cooldowns[String(slot + 1)] = this.skillCooldowns[skillId] || 0
  }
  this._syncSkillCooldowns()
  this._syncActivePreset()
  soundEngine.playEquip()
  this._notify(`${SKILL_MAP[skillId].name} 已裝備到技能 ${slot + 1}`, SKILL_MAP[skillId].color)
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function unlockSkillRune(skillKey, runeId) {
  soundEngine.unlock()
  const k = this._skillId(skillKey)
  const list = SKILL_RUNES[k]
  if (!list) return false
  const runeDef = list.find((r) => r.id === runeId)
  if (!runeDef) return false

  const unlocked = this.unlockedRunes[k] || ['default']
  if (unlocked.includes(runeId)) {
    return this.setSkillRune(k, runeId)
  }

  const cost = runeDef.unlockCost || {}
  const needSp = cost.sp || 0
  const needGold = cost.gold || 0
  const needCores = cost.cores || 0

  if (this.skillPoints < needSp) {
    this._notify(`技能點數不足（需要 ${needSp} 點）`, '#ff7a95')
    return false
  }
  if (this.gold < needGold) {
    this._notify(`星幣不足（需要 ${needGold} 星幣）`, '#ff7a95')
    return false
  }
  if (this.cores < needCores) {
    this._notify(`星淵核心不足（需要 ${needCores} 顆）`, '#ff7a95')
    return false
  }

  this.skillPoints -= needSp
  this.gold -= needGold
  this.cores -= needCores
  unlocked.push(runeId)
  this.unlockedRunes[k] = unlocked
  this.skillRunes[k] = runeId
  const mapped = RUNE_LEGACY_MAP[runeId]
  if (mapped && DUAL_RUNE_MAP[mapped.id]) {
    if (!this.unlockedDualRunes[mapped.id]) this.unlockedDualRunes[mapped.id] = 1
    const pair = this.skillDualRunes[k] || { form: null, effect: null }
    pair[mapped.slot] = mapped.id
    this.skillDualRunes[k] = pair
  }
  this._syncActivePreset()

  const sk = SKILL_MAP[k]
  soundEngine.playBlessing()
  this._notify(`已解鎖並裝備 ${sk ? sk.name : '技能'} 符文：【${runeDef.name}】！`, runeDef.color)
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function setSkillRune(skillKey, runeId) {
  soundEngine.unlock()
  const k = this._skillId(skillKey)
  const list = SKILL_RUNES[k]
  if (!list) return false
  const runeDef = list.find((r) => r.id === runeId)
  if (!runeDef) return false

  const unlocked = this.unlockedRunes[k] || ['default']
  if (!unlocked.includes(runeId)) {
    this._notify(`符文【${runeDef.name}】尚未解鎖`, '#ff7a95')
    return false
  }

  this.skillRunes[k] = runeId
  if (runeId === 'default') {
    const pair = this.skillDualRunes[k]
    if (pair) {
      if (pair.form === 'tri_wave' || pair.form === 'thorns' || pair.form === 'railgun') pair.form = null
      if (pair.effect === 'haste') pair.effect = null
    }
  } else {
    const mapped = RUNE_LEGACY_MAP[runeId]
    if (mapped && DUAL_RUNE_MAP[mapped.id]) {
      if (!this.unlockedDualRunes[mapped.id]) this.unlockedDualRunes[mapped.id] = 1
      const pair = this.skillDualRunes[k] || { form: null, effect: null }
      pair[mapped.slot] = mapped.id
      this.skillDualRunes[k] = pair
    }
  }
  this._syncActivePreset()
  const sk = SKILL_MAP[k]
  soundEngine.playEquip()
  this._notify(`${sk ? sk.name : '技能'}符文切換：【${runeDef.name}】`, runeDef.color)
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function upgradeSkill(skillKey) {
  soundEngine.unlock()
  const k = this._skillId(skillKey)
  if (!SKILL_MAP[k] || !this.unlockedSkills[k]) return false
  if (this.skillPoints <= 0) {
    this._notify('技能點數不足', '#ff7a95')
    return false
  }
  if ((this.skillLevels[k] || 1) >= 10) return false
  this.skillPoints -= 1
  this.skillLevels[k] = (this.skillLevels[k] || 1) + 1
  soundEngine.playLevelUp()
  this._notify(`${SKILL_MAP[k].name} 提升至 Lv.${this.skillLevels[k]}`, '#ffd870')
  this._saveState()
  return true
}

// Skill points: which equipped skill to raise next. Below Lv.5 the lowest level goes first (Lv.5
// also cuts the cooldown 10%), then the lowest level overall; ties keep the loadout order.
/** @this {GameEngine} */
export function _nextSkillToUpgrade() {
  const ids = this.loadout.filter((id) => id && SKILL_MAP[id] && this.unlockedSkills[id] && (this.skillLevels[id] || 1) < 10)
  if (ids.length === 0) return null
  const lv = (id) => this.skillLevels[id] || 1
  const below5 = ids.filter((id) => lv(id) < 5)
  const pool = below5.length ? below5 : ids
  return pool.reduce((best, id) => (lv(id) < lv(best) ? id : best), pool[0])
}

/** Spends every skill point on the equipped skills (see _nextSkillToUpgrade). Returns { spent, levels }. */
/** @this {GameEngine} */
export function autoSpendSkillPoints() {
  soundEngine.unlock()
  let spent = 0
  const levels = {}
  while (this.skillPoints > 0) {
    const id = this._nextSkillToUpgrade()
    if (!id) break
    this.skillPoints -= 1
    this.skillLevels[id] = (this.skillLevels[id] || 1) + 1
    levels[id] = this.skillLevels[id]
    spent += 1
  }
  if (spent > 0) {
    soundEngine.playLevelUp()
    const parts = Object.entries(levels).map(([id, l]) => `${SKILL_MAP[id].name} Lv.${l}`)
    this._notify(`已分配 ${spent} 技能點：${parts.join('、')}`, '#ffd870')
    this._saveState()
  } else {
    this._notify(this.skillPoints > 0 ? '已裝備的技能都已滿級' : '沒有可分配的技能點', '#c4bddb')
  }
  return { spent, levels }
}

/** @this {GameEngine} */
export function respecSkills() {
  soundEngine.unlock()
  let spent = 0
  for (const k of Object.keys(this.skillLevels)) {
    spent += Math.max(0, (this.skillLevels[k] || 1) - 1)
  }
  if (spent <= 0) {
    this._notify('所有技能皆為 Lv.1，無需洗點', '#c4bddb')
    return false
  }
  if (this.gold < RESPEC_GOLD_COST) {
    this._notify(`星幣不足（技能洗點需 ${RESPEC_GOLD_COST} 星幣）`, '#ff7a95')
    return false
  }
  this.gold -= RESPEC_GOLD_COST
  for (const k of Object.keys(this.skillLevels)) {
    this.skillLevels[k] = 1
  }
  this.skillPoints += spent
  soundEngine.playBlessing()
  this._notify(`技能洗點完成！已返還 ${spent} 點技能點`, '#c47dff')
  this._saveState()
  return true
}

// ==================== PASSIVES, CORE TALENTS & PRESETS (v6 phase B wave 2) ====================

/** @this {GameEngine} */
export function _refuse(text) {
  this._notify(text, '#ff7a95')
  return false
}

// { unlocked, canUnlock, lockReason (string or null), equippedSlot (0..2 or -1) }
/** @this {GameEngine} */
export function getPassiveState(id) {
  const def = PASSIVE_MAP[id]
  if (!def) return null
  const unlocked = Boolean(this.unlockedPassives[id])
  const met = this._skillUnlockMet(def)
  const cost = def.unlockCost
  const affordable = this.skillPoints >= cost.sp && this.gold >= cost.gold
  let lockReason = null
  if (!unlocked) {
    if (!met) lockReason = `解鎖條件：${def.unlock.label}`
    else if (!affordable) lockReason = `需要 ${cost.sp} 技能點與 ${cost.gold} 星幣`
  }
  return { unlocked, canUnlock: !unlocked && met && affordable, lockReason, equippedSlot: this.passives.indexOf(id) }
}

// { unlocked, canUnlock, lockReason, equipped }
/** @this {GameEngine} */
export function getCoreState(id) {
  const def = CORE_TALENT_MAP[id]
  if (!def) return null
  const unlocked = Boolean(this.unlockedCoreTalents[id])
  const met = this._skillUnlockMet(def)
  const cost = def.unlockCost
  const affordable = this.skillPoints >= cost.sp && this.gold >= cost.gold
  let lockReason = null
  if (!unlocked) {
    if (!met) lockReason = `解鎖條件：${def.unlock.label}`
    else if (!affordable) lockReason = `需要 ${cost.sp} 技能點與 ${cost.gold} 星幣`
  }
  return { unlocked, canUnlock: !unlocked && met && affordable, lockReason, equipped: this.coreTalent === id }
}

/** @this {GameEngine} */
export function _unlockWithCost(def, label, onDone) {
  if (!this._skillUnlockMet(def)) return this._refuse(`尚未達成解鎖條件：${def.unlock.label}`)
  const cost = def.unlockCost
  if (this.skillPoints < cost.sp) return this._refuse(`技能點數不足（需要 ${cost.sp} 點）`)
  if (this.gold < cost.gold) return this._refuse(`星幣不足（需要 ${cost.gold} 星幣）`)
  this.skillPoints -= cost.sp
  this.gold -= cost.gold
  onDone()
  soundEngine.playBlessing()
  this._notify(`已解鎖${label}【${def.name}】！`, '#ffd870')
  this._saveState()
  return true
}

// 2 SP + gold once the condition (level / zone boss first clear / tower floor) is met. False when refused.
/** @this {GameEngine} */
export function unlockPassive(id) {
  soundEngine.unlock()
  const def = PASSIVE_MAP[id]
  if (!def || this.unlockedPassives[id]) return false
  return this._unlockWithCost(def, '被動', () => {
    this.unlockedPassives[id] = true
  })
}

/** @this {GameEngine} */
export function unlockCoreTalent(id) {
  soundEngine.unlock()
  const def = CORE_TALENT_MAP[id]
  if (!def || this.unlockedCoreTalents[id]) return false
  return this._unlockWithCost(def, '核心天賦', () => {
    this.unlockedCoreTalents[id] = true
  })
}

// Common tail of every loadout edit: mirror into the active preset, refresh max HP (core talents), save.
/** @this {GameEngine} */
export function _afterLoadoutEdit() {
  this._syncActivePreset()
  this._recomputeMaxHp(false)
  this._saveState()
}

// Puts a passive into slot 0..2, or empties the slot with id = null. A passive already in another slot
// swaps places. Refused during combat waves. Returns false (with a notification) on refusal.
/** @this {GameEngine} */
export function equipPassive(slotIndex, id) {
  soundEngine.unlock()
  const slot = Number(slotIndex)
  if (!Number.isInteger(slot) || slot < 0 || slot >= PASSIVE_SLOT_COUNT) return false
  const clearing = id === null || id === undefined || id === ''
  if (!clearing) {
    if (!PASSIVE_MAP[id]) return false
    if (!this.unlockedPassives[id]) return this._refuse(LOADOUT_TEXT.passiveLocked)
  }
  if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
  if (clearing) {
    if (!this.passives[slot]) return true
    this.passives[slot] = null
  } else {
    if (this.passives[slot] === id) return true
    const from = this.passives.indexOf(id)
    if (from >= 0) [this.passives[slot], this.passives[from]] = [this.passives[from], this.passives[slot]]
    else this.passives[slot] = id
    this._notify(`${PASSIVE_MAP[id].name} 已裝備到被動 ${slot + 1}`, '#8cf5c8')
  }
  soundEngine.playEquip()
  this._afterLoadoutEdit()
  return true
}

// Equips the core talent (null = unequip). Needs the slot to be open; 孤狼 refuses while a summon-type
// skill is in the loadout.
/** @this {GameEngine} */
export function equipCoreTalent(id) {
  soundEngine.unlock()
  const clearing = id === null || id === undefined || id === ''
  if (!clearing) {
    if (!CORE_TALENT_MAP[id]) return false
    if (!this.unlockedCoreTalents[id]) return this._refuse(LOADOUT_TEXT.coreLocked)
    if (!this.coreSlotOpen) return this._refuse(LOADOUT_TEXT.coreSlotClosed)
  }
  if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
  if (clearing) {
    if (!this.coreTalent) return true
    this.coreTalent = null
  } else {
    if (this.coreTalent === id) return true
    if (id === 'lone_wolf' && hasSummonSkill(this.loadout)) return this._refuse(LOADOUT_TEXT.loneWolfNeedsNoSummon)
    this.coreTalent = id
    this._notify(`核心天賦：【${CORE_TALENT_MAP[id].name}】`, '#ffd870')
  }
  soundEngine.playEquip()
  this._afterLoadoutEdit()
  return true
}

// ---- presets: up to 3 full configurations (loadout, runes, passives, core talent) ----

// The live config is the source of truth; the active preset just mirrors it.
/** @this {GameEngine} */
export function _syncActivePreset() {
  const p = this.presets.find((x) => x.id === this.activePresetId)
  if (!p) return
  p.loadout = [...this.loadout]
  p.skillRunes = { ...this.skillRunes }
  p.skillDualRunes = cloneDualRunes(this.skillDualRunes)
  p.passives = [...this.passives]
  p.coreTalent = this.coreTalent
  p.aiStrategy = cloneAiStrategy(this.aiStrategy)
}

// Loads a preset into the live config (ignores the combat rule: callers check it). Anything no longer
// valid (locked, duplicate, lone_wolf + summon) falls back instead of corrupting the loadout.
/** @this {GameEngine} */
export function _applyPresetConfig(preset) {
  this._syncSkillCooldowns()
  const ids = Array.isArray(preset.loadout) ? preset.loadout.slice(0, 5) : []
  const ok = ids.length === 5 && new Set(ids).size === 5 && ids.every((id) => SKILL_MAP[id] && this.unlockedSkills[id])
  if (ok) {
    this.loadout = [...ids]
    for (let i = 0; i < 5; i++) this.cooldowns[String(i + 1)] = this.skillCooldowns[this.loadout[i]] || 0
    this._syncSkillCooldowns()
  }
  for (const def of SKILL_LIBRARY) {
    const r = preset.skillRunes && preset.skillRunes[def.id]
    this.skillRunes[def.id] = (this.unlockedRunes[def.id] || ['default']).includes(r) ? r : 'default'
  }
  this.skillDualRunes = normalizeSkillDualRunes(preset.skillDualRunes, this.skillRunes, this.unlockedDualRunes)
  const seen = new Set()
  this.passives = Array.from({ length: PASSIVE_SLOT_COUNT }, (_, i) => {
    const pid = Array.isArray(preset.passives) ? preset.passives[i] : null
    if (!PASSIVE_MAP[pid] || !this.unlockedPassives[pid] || seen.has(pid)) return null
    seen.add(pid)
    return pid
  })
  let core = CORE_TALENT_MAP[preset.coreTalent] && this.unlockedCoreTalents[preset.coreTalent] ? preset.coreTalent : null
  if (core === 'lone_wolf' && hasSummonSkill(this.loadout)) core = null
  this.coreTalent = core
  this.aiStrategy = normalizeAiStrategy(preset.aiStrategy)
  this._recomputeMaxHp(false)
  this._syncActivePreset()
}

// Entering an explore zone ('explore') or a zone boss / tower / trial ('combat') switches to the preset
// carrying that mark. Silent no-op when none does or it is already active.
/** @this {GameEngine} */
export function _autoApplyPreset(mode) {
  const p = this.presets.find((x) => x.autoApply === mode)
  if (!p || p.id === this.activePresetId) return false
  this._syncActivePreset()
  this.activePresetId = p.id
  this._applyPresetConfig(p)
  this._notify(`已自動套用配置「${p.name}」`, '#8cf5c8')
  return true
}

/** @this {GameEngine} */
export function selectPreset(id) {
  soundEngine.unlock()
  const p = this.presets.find((x) => x.id === id)
  if (!p) return this._refuse(LOADOUT_TEXT.presetMissing)
  if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
  if (id === this.activePresetId) return true
  this._syncActivePreset()
  this.activePresetId = id
  this._applyPresetConfig(p)
  soundEngine.playEquip()
  this._notify(`已切換配置：${p.name}`, '#8cf5c8')
  this._saveState()
  return true
}

// Allowed during combat (does not touch the live config). Names are trimmed to PRESET_NAME_MAX characters.
/** @this {GameEngine} */
export function renamePreset(id, name) {
  const p = this.presets.find((x) => x.id === id)
  if (!p) return this._refuse(LOADOUT_TEXT.presetMissing)
  const clean = Array.from(String(name ?? '').trim()).slice(0, PRESET_NAME_MAX).join('')
  if (!clean) return this._refuse(LOADOUT_TEXT.presetBadName)
  p.name = clean
  this._saveState()
  return true
}

// mode: 'explore' | 'combat' | null. A mode lives on one preset only: setting it clears it elsewhere.
// Allowed during combat.
/** @this {GameEngine} */
export function setPresetAutoApply(id, mode) {
  const p = this.presets.find((x) => x.id === id)
  if (!p) return this._refuse(LOADOUT_TEXT.presetMissing)
  const m = mode === 'explore' || mode === 'combat' ? mode : null
  if (m) for (const other of this.presets) if (other.autoApply === m) other.autoApply = null
  p.autoApply = m
  this._saveState()
  return true
}

// New preset = copy of the active one (no auto-apply mark); it becomes the active preset.
/** @this {GameEngine} */
export function createPreset(name) {
  soundEngine.unlock()
  if (this.presets.length >= MAX_PRESETS) return this._refuse(LOADOUT_TEXT.presetMax)
  if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
  this._syncActivePreset()
  let n = 1
  while (this.presets.some((x) => x.id === `p${n}`)) n += 1
  const clean = Array.from(String(name ?? '').trim()).slice(0, PRESET_NAME_MAX).join('') || `配置 ${this.presets.length + 1}`
  const preset = makePreset(`p${n}`, clean, null, {
    loadout: this.loadout,
    skillRunes: this.skillRunes,
    skillDualRunes: this.skillDualRunes,
    passives: this.passives,
    coreTalent: this.coreTalent,
    aiStrategy: this.aiStrategy,
  })
  this.presets.push(preset)
  this.activePresetId = preset.id
  soundEngine.playEquip()
  this._notify(`已建立配置「${clean}」`, '#8cf5c8')
  this._saveState()
  return true
}

// Never the last one. Deleting the active preset switches to the first remaining one.
/** @this {GameEngine} */
export function deletePreset(id) {
  soundEngine.unlock()
  const idx = this.presets.findIndex((x) => x.id === id)
  if (idx < 0) return this._refuse(LOADOUT_TEXT.presetMissing)
  if (this.presets.length <= 1) return this._refuse(LOADOUT_TEXT.presetLast)
  if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
  this._syncActivePreset()
  const [removed] = this.presets.splice(idx, 1)
  if (removed.id === this.activePresetId) {
    this.activePresetId = this.presets[0].id
    this._applyPresetConfig(this.presets[0])
  }
  this._notify(`已刪除配置「${removed.name}」`, '#c4bddb')
  this._saveState()
  return true
}
