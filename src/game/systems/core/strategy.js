import { AI_ACTION_MAP, AI_CONDITION_MAP, AI_STRATEGY_MAX_RULES, AI_STRATEGY_PRESET_MAP } from '../../constants.js'
import { cloneAiStrategy, normalizeAiRule, normalizeAiStrategy } from '../../save.js'
import { nextId, dist, pointToSegmentDist, pointInTelegraph } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ---- v6 phase D: AFK AI strategy editor (presets + up to 6 priority rules) ----

/** @this {GameEngine} */
export function setAiStrategyPreset(presetId) {
  const def = AI_STRATEGY_PRESET_MAP[presetId]
  if (!def) return false
  this.aiStrategy = cloneAiStrategy({ preset: def.id, rules: def.rules })
  this._syncActivePreset()
  this._notify(`已套用掛機策略：${def.name}`, '#72ebff')
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function setAiStrategyRules(rules) {
  if (!Array.isArray(rules)) return false
  this.aiStrategy = normalizeAiStrategy({ preset: 'custom', rules })
  this._syncActivePreset()
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function addAiRule(rule = null) {
  const cur = this.aiStrategy?.rules || []
  if (cur.length >= AI_STRATEGY_MAX_RULES) return false
  const fallback = {
    id: nextId('airule'),
    enabled: true,
    condition: { type: 'hp_below', value: 55 },
    action: { type: 'cast_slot', value: '4' },
  }
  const norm = normalizeAiRule(rule ? { id: nextId('airule'), ...rule } : fallback, cur.length)
  if (!norm) return false
  this.aiStrategy = {
    preset: 'custom',
    rules: [...cur.map((r) => ({ ...r, condition: { ...r.condition }, action: { ...r.action } })), norm],
  }
  this._syncActivePreset()
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function updateAiRule(index, patch) {
  const cur = this.aiStrategy?.rules || []
  if (!Number.isInteger(index) || index < 0 || index >= cur.length || !patch || typeof patch !== 'object') return false
  const existing = cur[index]
  const nextCond = patch.condition
    ? {
        type: patch.condition.type ?? existing.condition.type,
        value:
          patch.condition.type && patch.condition.type !== existing.condition.type && patch.condition.value === undefined
            ? AI_CONDITION_MAP[patch.condition.type]?.defaultValue ?? null
            : patch.condition.value !== undefined
              ? patch.condition.value
              : existing.condition.value,
      }
    : { ...existing.condition }
  const nextAct = patch.action
    ? {
        type: patch.action.type ?? existing.action.type,
        value:
          patch.action.type && patch.action.type !== existing.action.type && patch.action.value === undefined
            ? AI_ACTION_MAP[patch.action.type]?.defaultValue ?? null
            : patch.action.value !== undefined
              ? patch.action.value
              : existing.action.value,
      }
    : { ...existing.action }
  const merged = normalizeAiRule(
    {
      id: existing.id,
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : existing.enabled,
      condition: nextCond,
      action: nextAct,
    },
    index
  )
  if (!merged) return false
  const nextRules = cur.map((r, i) => (i === index ? merged : { ...r, condition: { ...r.condition }, action: { ...r.action } }))
  this.aiStrategy = { preset: 'custom', rules: nextRules }
  this._syncActivePreset()
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function removeAiRule(index) {
  const cur = this.aiStrategy?.rules || []
  if (!Number.isInteger(index) || index < 0 || index >= cur.length) return false
  const nextRules = cur
    .filter((_, i) => i !== index)
    .map((r) => ({ ...r, condition: { ...r.condition }, action: { ...r.action } }))
  this.aiStrategy = { preset: 'custom', rules: nextRules }
  this._syncActivePreset()
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function moveAiRule(index, dir) {
  const cur = this.aiStrategy?.rules || []
  const step = dir < 0 ? -1 : dir > 0 ? 1 : 0
  const targetIdx = index + step
  if (!step || !Number.isInteger(index) || index < 0 || index >= cur.length || targetIdx < 0 || targetIdx >= cur.length) {
    return false
  }
  const nextRules = cur.map((r) => ({ ...r, condition: { ...r.condition }, action: { ...r.action } }))
  const tmp = nextRules[index]
  nextRules[index] = nextRules[targetIdx]
  nextRules[targetIdx] = tmp
  this.aiStrategy = { preset: 'custom', rules: nextRules }
  this._syncActivePreset()
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function _mobMatchesTargetType(mob, targetType) {
  if (!mob || !mob.alive) return false
  if (targetType === 'boss') return mob.kind === 'boss'
  if (targetType === 'priest') return mob.kind === 'warden'
  if (targetType === 'elite_plus') return mob.kind === 'boss' || mob.kind === 'warden' || Boolean(mob.affix) || mob.kind === 'guardian'
  return true
}

/** @this {GameEngine} */
export function _mobHasStatus(mob, statusId) {
  if (!mob || !mob.alive) return false
  if (statusId === 'mark') return (mob.markTimer || 0) > 0
  if (statusId === 'frozen') return (mob.frozenTimer || 0) > 0
  return Boolean(mob.statuses && mob.statuses[statusId] && mob.statuses[statusId].stacks > 0)
}

/** @this {GameEngine} */
export function _evalAiCondition(cond, ctx) {
  if (!cond) return false
  switch (cond.type) {
    case 'hp_below':
      return ctx.hpPct * 100 < (cond.value ?? 55)
    case 'has_shield':
      return ctx.hasShield
    case 'no_shield':
      return !ctx.hasShield
    case 'nearby_gte':
      return ctx.nearbyCount >= (cond.value ?? 3)
    case 'target_is':
      return Boolean(ctx.target && this._mobMatchesTargetType(ctx.target, cond.value))
    case 'target_has_status':
      return Boolean(ctx.target && this._mobHasStatus(ctx.target, cond.value))
    case 'resonance_full':
      return ctx.resonanceFull
    default:
      return false
  }
}

/** @this {GameEngine} */
export function _getAiFocusPreference(target, alive) {
  const rules = this.aiStrategy?.rules || []
  if (rules.length === 0) return null
  const hero = this.hero
  const hpPct = hero.maxHp > 0 ? hero.hp / hero.maxHp : 1
  const nearbyCount = alive.filter((m) => dist(hero.x, hero.y, m.x, m.y) <= 16 + m.radius).length
  const ctx = {
    hpPct,
    hasShield: hero.shield > 0,
    nearbyCount,
    target,
    resonanceFull: this.resonance >= this._ultCost() && this.cooldowns.ult <= 0,
  }
  for (const r of rules) {
    if (!r || !r.enabled || r.action?.type !== 'focus_target') continue
    if (this._evalAiCondition(r.condition, ctx)) return r.action.value || 'elite_plus'
  }
  return null
}

// Auto-battle skill AI (v6 phase B + phase D custom strategy rules):
// Evaluates user-defined strategy rules top-down first (when not in expert test mode),
// then falls back to each skill's default rule from SKILLS_V6 §2. One cast per call (every 0.38 s).
/** @this {GameEngine} */
export function _autoCastSkills(target, expert) {
  const hero = this.hero
  const slotOf = (id) => this._slotKeyOf(id)
  const d = dist(hero.x, hero.y, target.x, target.y)
  const hpPct = hero.maxHp > 0 ? hero.hp / hero.maxHp : 1
  const alive = this.mobs.filter((m) => m.alive)
  const countWithin = (r) => alive.filter((m) => dist(hero.x, hero.y, m.x, m.y) <= r + m.radius).length
  const strong = target.kind === 'boss' || Boolean(target.affix) || target.kind === 'guardian' || target.kind === 'warden'

  const skippedSlots = new Set()
  let holdUltForElite = false
  const rules = !expert && Array.isArray(this.aiStrategy?.rules) ? this.aiStrategy.rules : []
  const aiCtx =
    rules.length > 0
      ? {
          hpPct,
          hasShield: hero.shield > 0,
          nearbyCount: countWithin(16),
          target,
          resonanceFull: this.resonance >= this._ultCost() && this.cooldowns.ult <= 0,
        }
      : null

  if (aiCtx) {
    for (const r of rules) {
      if (!r || !r.enabled) continue
      if (!this._evalAiCondition(r.condition, aiCtx)) continue
      if (r.action?.type === 'skip_slot' && r.action.value) skippedSlots.add(String(r.action.value))
      else if (r.action?.type === 'hold_ult_elite') holdUltForElite = true
    }
  }

  const ready = (id) => {
    const k = slotOf(id)
    return k !== null && !skippedSlots.has(k) && (this.cooldowns[k] || 0) <= 0
  }
  const cast = (id) => this.castSkill(slotOf(id), { auto: true, exact: expert })

  if (this.resonance >= this._ultCost() && this.cooldowns.ult <= 0 && (!holdUltForElite || strong)) {
    this.castUltimate()
    return
  }

  // Priority custom cast_slot rules (top to bottom)
  if (aiCtx) {
    for (const r of rules) {
      if (!r || !r.enabled || r.action?.type !== 'cast_slot') continue
      if (!this._evalAiCondition(r.condition, aiCtx)) continue
      const slotKey = String(r.action.value || '')
      if (!slotKey || skippedSlots.has(slotKey) || (this.cooldowns[slotKey] || 0) > 0) continue
      if (this.castSkill(slotKey, { auto: true, exact: expert })) return
    }
  }
  if (ready('heal') && hpPct < 0.55) return void cast('heal')
  if (ready('sanctuary') && d <= 20) return void cast('sanctuary')
  if (ready('blood_fury') && hpPct > 0.6 && strong && d <= 20) return void cast('blood_fury')
  if (ready('shield') && hero.shield <= 0 && d <= 22) return void cast('shield')
  if (ready('decoy') && countWithin(14) >= 4) return void cast('decoy')
  if (ready('summon') && this.sentinels.length === 0) return void cast('summon')
  if (ready('blade_orbit') && this.orbitBlades.length === 0 && d <= 22) return void cast('blade_orbit')
  if (ready('gravity_well') || ready('meteor')) {
    const cl = this._densestClusterPoint(13)
    if (cl && dist(hero.x, hero.y, cl.x, cl.y) <= 48) {
      if (ready('gravity_well') && cl.count >= 3) return void cast('gravity_well')
      if (ready('meteor') && (cl.count >= 2 || strong)) return void cast('meteor')
    }
  }
  if (ready('thunder_field') && d <= 18) return void cast('thunder_field')
  if (ready('whirl') && countWithin(13) >= 3) return void cast('whirl')
  if (ready('arc_chain') && (countWithin(34) >= 2 || target.kind === 'boss')) return void cast('arc_chain')
  if (ready('rift_pierce')) {
    // gap closer: only when the target is not already in melee range, or when a line of enemies is worth piercing
    const ang = Math.atan2(target.y - hero.y, target.x - hero.x)
    const ex = hero.x + Math.cos(ang) * 16
    const ey = hero.y + Math.sin(ang) * 16
    const line = alive.filter((m) => pointToSegmentDist(m.x, m.y, hero.x, hero.y, ex, ey) <= 4 + m.radius).length
    if ((d >= 8 && d <= 30) || line >= 2) return void cast('rift_pierce')
  }
  // 裂界爆 goes first against a marked target (it detonates the mark), otherwise 星蝕斬 leads
  if (ready('nova') && d <= 22 && target.markTimer > 0) return void cast('nova')
  if (ready('slash') && d <= (this._getSkillRune('slash') === 'tri_wave' ? 34 : 19)) return void cast('slash')
  if (ready('nova') && d <= 22) return void cast('nova')
}

// True when auto-battle decided (30% roll, once per telegraph) to stand and parry this telegraph
// instead of walking out of it.
/** @this {GameEngine} */
export function _autoParryPlanned(t) {
  const slot = this._slotKeyOf('parry')
  if (slot === null) return false
  if (this.hero.parryTimer > 0 && this._autoParryRolls[t.id]) return true // mid-stance: keep standing
  if ((this.cooldowns[slot] || 0) > 0 || this.hero.parryTimer > 0) return false
  if (!(t.id in this._autoParryRolls)) {
    const chance = this._autoPlayStyle === 'expert' ? this._expertSkill : 0.3
    this._autoParryRolls[t.id] = Math.random() < chance
    const keys = Object.keys(this._autoParryRolls)
    if (keys.length > 60) delete this._autoParryRolls[keys[0]]
  }
  return this._autoParryRolls[t.id]
}

// 反擊架式 for auto-battle: rolls once per incoming telegraph and only then casts at the right moment
// (30% for the AFK AI; the 'expert' test stand-in uses its read skill).
/** @this {GameEngine} */
export function _autoParry() {
  const slot = this._slotKeyOf('parry')
  if (slot === null || (this.cooldowns[slot] || 0) > 0 || this.hero.parryTimer > 0) return
  for (const t of this.telegraphs) {
    if (t.noDamage || t.shape === 'safezone') continue
    const remaining = t.duration - t.elapsed
    if (remaining > 0.4 || remaining < 0.06) continue
    if (!pointInTelegraph(t, this.hero.x, this.hero.y, 0.5)) continue
    if (this._autoParryPlanned(t)) {
      this.castSkill(slot, { auto: true, exact: true })
      return
    }
  }
}
