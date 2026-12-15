import { EQUIP_SLOTS, GEAR_SET_LIST, ITEM_ASPECTS, SKILL_MAP, clamp, getSetResonanceTier as tierForEnhancement, SET_CP_NEEDS, SET_CP_VALUE } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { MAX_ENHANCE } from '../../items.js'
import { buildCpReport, buildSetLoadouts } from '../../systems/cpReport.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _getGearSetCounts() {
  const counts = {}
  for (const def of GEAR_SET_LIST) counts[def.id] = 0
  for (const item of Object.values(this.equipment)) {
    if (item && item.setId && counts[item.setId] !== undefined) {
      counts[item.setId] += 1
    }
  }
  return counts
}

// ---- gear v7: unified slot enhancement & set resonance tiers ----

/** @this {GameEngine} */
export function getSlotEnhance(slotKey) {
  const slotLvl = Math.floor(Number(this.slotEnhance?.[slotKey]) || 0)
  const itemLvl = Math.floor(Number(this.equipment?.[slotKey]?.enhance) || 0)
  return clamp(Math.max(slotLvl, itemLvl), 0, MAX_ENHANCE)
}

/** @this {GameEngine} */
export function getTotalSlotEnhance() {
  let sum = 0
  for (const s of EQUIP_SLOTS) sum += this.getSlotEnhance(s.key)
  return sum
}

/** @this {GameEngine} */
export function getSetResonanceTier() {
  return tierForEnhancement(this.getTotalSlotEnhance())
}

/** @this {GameEngine} */
export function getActiveSets() {
  const counts = this._getGearSetCounts()
  const totalSlotEnhance = this.getTotalSlotEnhance()
  const resonanceTier = tierForEnhancement(totalSlotEnhance)
  return GEAR_SET_LIST.map((def) => {
    const count = counts[def.id] || 0
    const has2 = count >= 2
    const has4 = count >= 4
    return {
      ...def,
      count,
      has2,
      has4,
      resonanceTier,
      totalSlotEnhance,
      res1Active: has2 && resonanceTier >= 1,
      res2Active: has4 && resonanceTier >= 2,
      res3Active: has4 && resonanceTier >= 3,
    }
  }).filter((s) => s.count > 0)
}

// gear v7.1: whether the current loadout can trigger a set requirement (SET_CP_VALUE.needs)
/** @this {GameEngine} */
export function _loadoutCanTrigger(needs, { bastion4 = false } = {}) {
  if (!needs) return true
  const ids = (this.loadout || []).filter(Boolean)
  switch (needs) {
    case 'shock':
    case 'burn':
    case 'mark':
      return ids.some((id) => SKILL_MAP[id]?.statuses?.includes(needs))
    case 'chill':
      // 聖域 4 件: defensive skills also apply 凍結
      return ids.some((id) => SKILL_MAP[id]?.statuses?.includes('chill') || (bastion4 && SKILL_MAP[id]?.type === 'guard'))
    case 'sentinel':
      return ids.includes('summon') || ids.includes('blade_orbit')
    case 'charge':
      return ids.some((id) => this.isSkillChargeable(id))
    default:
      return true
  }
}

/** { needs, needsLabel, fit } — whether the current loadout can trigger this set's value (SET_CP_VALUE). */
/** @this {GameEngine} */
export function getSetLoadoutFit(setId) {
  const def = SET_CP_VALUE[setId]
  if (!def) return null
  const bastion4 = (this._getGearSetCounts().bastion || 0) >= 4
  return {
    needs: def.needs,
    needsLabel: def.needs ? SET_CP_NEEDS[def.needs] : null,
    fit: this._loadoutCanTrigger(def.needs, { bastion4 }),
  }
}

// Set count changes when `item` replaces whatever is in its slot; thresholds crossed are 2 / 4 pieces.
/** @this {GameEngine} */
export function _diffSetCounts(before, after) {
  const changes = []
  for (const def of GEAR_SET_LIST) {
    const from = before[def.id] || 0
    const to = after[def.id] || 0
    if (from === to) continue
    const lost = from >= 4 && to < 4 ? 4 : from >= 2 && to < 2 ? 2 : 0
    const gained = to >= 4 && from < 4 ? 4 : to >= 2 && from < 2 ? 2 : 0
    changes.push({ setId: def.id, name: def.name, short: def.short, icon: def.icon, color: def.color, from, to, lost, gained })
  }
  return changes
}

/** @this {GameEngine} */
export function _previewEquipWith(item, baseStats, baseCounts) {
  const slot = item.slot
  const prev = this.equipment[slot] || null
  let after
  let afterCounts
  this.equipment[slot] = item
  try {
    after = this._computeStats()
    afterCounts = this._getGearSetCounts()
  } finally {
    this.equipment[slot] = prev
  }
  return {
    itemId: item.id,
    slot,
    cpBefore: baseStats.cp,
    cpAfter: after.cp,
    delta: after.cp - baseStats.cp,
    statDelta: after.statCp - baseStats.statCp,
    setBonusBefore: baseStats.setCpBonus,
    setBonusAfter: after.setCpBonus,
    setChanges: this._diffSetCounts(baseCounts, afterCounts),
  }
}

/** Whole-build CP if this bag item were equipped (set pieces gained / lost included). */
/** @this {GameEngine} */
export function previewEquipCp(itemId) {
  const item = this.inventory.find((it) => it && it.id === itemId)
  if (!item || !item.slot || !EQUIP_SLOTS.some((s) => s.key === item.slot)) return null
  return this._previewEquipWith(item, this._computeStats(), this._getGearSetCounts())
}

/** previewEquipCp for every bag item: { [itemId]: preview } (one base stat pass). */
/** @this {GameEngine} */
export function getEquipCpPreviews() {
  const base = this._computeStats()
  const counts = this._getGearSetCounts()
  const out = {}
  for (const item of this.inventory) {
    if (!item || !item.slot || !EQUIP_SLOTS.some((s) => s.key === item.slot)) continue
    out[item.id] = this._previewEquipWith(item, base, counts)
  }
  return out
}

/**
 * CP system v2: where the CP comes from and the best next steps to raise it.
 */
/** @this {GameEngine} */
export function getCpReport() {
  return buildCpReport(this)
}

// ---- set loadouts: one-click "wear this set" builds -------------------------------------

/** @this {GameEngine} */
export function _loadoutCandidates() {
  const bySlot = {}
  for (const slotDef of EQUIP_SLOTS) {
    const list = []
    if (this.equipment[slotDef.key]) list.push(this.equipment[slotDef.key])
    for (const it of this.inventory) if (it && it.slot === slotDef.key) list.push(it)
    bySlot[slotDef.key] = list
  }
  return bySlot
}

/** @this {GameEngine} */
export function _evalLoadoutCp(map) {
  const saved = this.equipment
  this.equipment = { ...saved, ...map }
  try {
    return this._computeStats().cp
  } finally {
    this.equipment = saved
  }
}

/** @this {GameEngine} */
export function getSetLoadouts() {
  return buildSetLoadouts(this)
}

/** Wear a loadout from getSetLoadouts(): { slot: itemId }. Returns { swaps, gain }. */
/** @this {GameEngine} */
export function equipLoadout(items, label = '') {
  soundEngine.unlock()
  const before = this._computeStats().cp
  let swaps = 0
  this._quietEquip = true
  try {
    for (const [slot, id] of Object.entries(items || {})) {
      if (!id || this.equipment[slot]?.id === id) continue
      const it = this.inventory.find((x) => x && x.id === id && x.slot === slot)
      if (it && this.equipItem(id)) swaps += 1
    }
  } finally {
    this._quietEquip = false
  }
  const gain = this._computeStats().cp - before
  if (swaps > 0) {
    soundEngine.playEquip()
    this._notify(`已換上${label ? `「${label}」` : ''}搭配（${swaps} 件），戰力 ${gain >= 0 ? '+' : ''}${gain.toLocaleString()}`, gain >= 0 ? '#6df2b0' : '#ffb36b')
    this._saveState()
  } else {
    this._notify('身上已經是這套搭配', '#9ad7ff')
  }
  return { swaps, gain }
}

/** Equip the best bag item for every slot (greedy on whole-build CP). Returns { swaps, gain }. */
/** @this {GameEngine} */
export function autoEquipBest() {
  soundEngine.unlock()
  const before = this._computeStats().cp
  let swaps = 0
  this._quietEquip = true
  try {
    for (let guard = 0; guard < EQUIP_SLOTS.length * 2; guard += 1) {
      const best = Object.values(this.getEquipCpPreviews()).reduce((a, pv) => (pv.delta > (a?.delta || 0) ? pv : a), null)
      if (!best) break
      if (!this.equipItem(best.itemId)) break
      swaps += 1
    }
  } finally {
    this._quietEquip = false
  }
  const gain = this._computeStats().cp - before
  if (swaps > 0) {
    soundEngine.playEquip()
    this._notify(`已換上 ${swaps} 件更好的裝備，戰力 +${gain.toLocaleString()}`, '#6df2b0')
    this._saveState()
  } else {
    this._notify('目前身上已是最佳搭配', '#9ad7ff')
  }
  return { swaps, gain }
}

/** @this {GameEngine} */
export function _getActiveAspectIdSet() {
  const set = new Set()
  for (const item of Object.values(this.equipment)) {
    if (item && item.aspect && ITEM_ASPECTS[item.aspect]) {
      set.add(item.aspect)
    }
  }
  return set
}

/** @this {GameEngine} */
export function _hasAspect(aspectId) {
  return this._getActiveAspectIdSet().has(aspectId)
}

/** @this {GameEngine} */
export function getActiveAspects() {
  const ids = Array.from(this._getActiveAspectIdSet())
  return ids.map((id) => ({ ...ITEM_ASPECTS[id] }))
}
