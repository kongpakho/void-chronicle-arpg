import { MANUAL_TECH_TUNING, PASSIVE_TUNING, DUAL_RUNE_TUNING, SKILL_MAP, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ---- helpers shared by the skill casts ----

// Densest enemy cluster within `radius`: { x, y, count } (centroid of the members), or null.
/** @this {GameEngine} */
export function _densestClusterPoint(radius = 13) {
  const alive = this.mobs.filter((m) => m.alive && m.kind !== 'treasure_imp')
  const pool = alive.length > 0 ? alive : this.mobs.filter((m) => m.alive)
  let best = null
  for (const m of pool) {
    let count = 0
    let n = 0
    let sx = 0
    let sy = 0
    for (const o of pool) {
      if (dist(m.x, m.y, o.x, o.y) <= radius) {
        count += o.kind === 'boss' ? 3 : 1
        n += 1
        sx += o.x
        sy += o.y
      }
    }
    const dh = dist(this.hero.x, this.hero.y, m.x, m.y)
    if (!best || count > best.count || (count === best.count && dh < best.dh)) {
      best = { x: sx / n, y: sy / n, count, dh }
    }
  }
  return best ? { x: best.x, y: best.y, count: best.count } : null
}

// Where a mouse-targeted skill lands: explicit aim > auto cluster > pointer position.
/** @this {GameEngine} */
export function _resolveSkillAim(opts, radius, fallbackTarget) {
  if (opts.aim) return { x: opts.aim.x, y: opts.aim.y }
  if (opts.auto) {
    const c = this._densestClusterPoint(radius)
    if (c) return { x: c.x, y: c.y }
    if (fallbackTarget) return { x: fallbackTarget.x, y: fallbackTarget.y }
  }
  return {
    x: clamp(this.pointerWorld.x, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3),
    y: clamp(this.pointerWorld.y, WORLD_BOUNDS.minY + 3, WORLD_BOUNDS.maxY - 3),
  }
}

// ---- v6 phase D: manual techniques (chain, charge, dash-cancel) ----

/** @this {GameEngine} */
export function isSkillChargeable(keyOrSkillId) {
  const id = SKILL_MAP[keyOrSkillId] ? keyOrSkillId : this._slotSkillId(keyOrSkillId)
  if (!id) return false
  if (id === 'rift_pierce' || id === 'meteor') return true
  const def = SKILL_MAP[id]
  if (def && def.type === 'slash') {
    const pair = this.getSkillDualRunes(id)
    if (pair.form === 'heavy_strike' && this.getDualRuneRank('heavy_strike') >= 1) return true
  }
  return false
}

/** @this {GameEngine} */
export function getSkillChargeMaxTime() {
  const mult = this._computeStats().chargeTimeMult || 1
  return Number((MANUAL_TECH_TUNING.chargeMaxTime * mult).toFixed(2))
}

/** @this {GameEngine} */
export function beginSkillInput(key) {
  if (this._trialPaused()) return false
  soundEngine.unlock()
  if (this.scene !== 'combat') return this.castSkill(key)
  const k = String(key)
  const skillId = this._slotSkillId(k)
  const skill = skillId ? SKILL_MAP[skillId] : null
  if (!skill || this.hero.isDead) return false
  if ((this.cooldowns[k] || 0) > 0) return false
  if (!this.isSkillChargeable(skillId)) return this.castSkill(k)
  if (this._chargeState && this._chargeState.key === k) return true
  const maxTime = this.getSkillChargeMaxTime()
  this._chargeState = {
    key: k,
    skillId,
    elapsed: 0,
    maxTime,
    holdAfterFull: 0,
    ratio: 0,
    full: false,
    color: skill.color || '#ffd870',
  }
  this.hero.chargeRatio = 0
  this.hero.chargeFull = false
  this.hero.chargeColor = this._chargeState.color
  return true
}

/** @this {GameEngine} */
export function releaseSkillInput(key = null, opts = {}) {
  if (!this._chargeState) return false
  if (key != null && String(key) !== this._chargeState.key) return false
  const st = this._chargeState
  this._chargeState = null
  this.hero.chargeRatio = 0
  this.hero.chargeFull = false
  this.hero.chargeColor = null
  const ratio = st.elapsed < MANUAL_TECH_TUNING.chargeTapThreshold ? 0 : st.ratio
  return this.castSkill(st.key, { ...opts, chargeRatio: ratio })
}

/** @this {GameEngine} */
export function cancelSkillCharge() {
  if (!this._chargeState) return false
  this._chargeState = null
  this.hero.chargeRatio = 0
  this.hero.chargeFull = false
  this.hero.chargeColor = null
  return true
}

/** @this {GameEngine} */
export function _updateManualTech(dt) {
  if (this._chainWindow > 0) this._chainWindow = Math.max(0, this._chainWindow - dt)
  if (this._chainTimer > 0) {
    this._chainTimer = Math.max(0, this._chainTimer - dt)
    if (this._chainTimer <= 0) {
      this._chainStacks = 0
      this._chainLastType = null
      this._chainWindow = 0
    }
  }
  if (this._skillRecoveryTimer > 0) {
    this._skillRecoveryTimer = Math.max(0, this._skillRecoveryTimer - dt)
    if (this._skillRecoveryTimer <= 0) this._cancelableSkillId = null
  }
  if (this._cancelFlashTimer > 0) this._cancelFlashTimer = Math.max(0, this._cancelFlashTimer - dt)

  if (this._chargeState) {
    const st = this._chargeState
    if (this.hero.isDead || this.scene !== 'combat') {
      this.cancelSkillCharge()
      return
    }
    st.elapsed += dt
    st.ratio = clamp(st.elapsed / Math.max(0.1, st.maxTime), 0, 1)
    const wasFull = st.full
    st.full = st.ratio >= 0.999
    this.hero.chargeRatio = st.ratio
    this.hero.chargeFull = st.full
    this.hero.chargeColor = st.color
    if (st.full && !wasFull) {
      soundEngine.playEquip()
      this._spawnParticles(this.hero.x, this.hero.y, 10, '#ffd870', 'diamond', 14)
    }
    if (st.full) {
      st.holdAfterFull += dt
      if (st.holdAfterFull >= MANUAL_TECH_TUNING.chargeHoldAutoRelease) {
        this.releaseSkillInput(st.key)
      }
    }
  } else if (this.hero.chargeRatio > 0 || this.hero.chargeFull) {
    this.hero.chargeRatio = 0
    this.hero.chargeFull = false
    this.hero.chargeColor = null
  }
}

// key: loadout slot '1'..'5'. opts: { auto: true } (auto-battle: clustered aim, 0.3 s late),
// { aim: { x, y } } overrides the mouse position for mouse-targeted skills,
// { chargeRatio: 0..1 } applies charge scaling for chargeable skills.
/** @this {GameEngine} */
export function castSkill(key, opts = {}) {
  if (this._trialPaused()) return false
  soundEngine.unlock()
  if (this.scene !== 'combat') {
    this._notify('據點為安全區，請前往星界傳送門出擊！', '#72ebff')
    return false
  }
  const k = String(key)
  const skillId = this._slotSkillId(k)
  const skill = skillId ? SKILL_MAP[skillId] : null
  if (!skill || this.hero.isDead) return false
  if ((this.cooldowns[k] || 0) > 0) return false

  if (this._chargeState) this.cancelSkillCharge()

  const levelMult = this._skillLevelMult(skillId)
  const lvl = this.skillLevels[skillId] || 1
  const rune = this._getSkillRune(skillId)
  const chargeRatio = this.isSkillChargeable(skillId) ? clamp(Number(opts.chargeRatio) || 0, 0, 1) : 0
  const fullCharge = chargeRatio >= 0.99
  const mods = this.getEffectiveSkillMods(skillId, { chargeRatio })
  const stats = this._computeStats()
  const target = this._ensureValidTarget()

  // Chain lightning needs something to jump to: refuse without spending the cooldown
  if (skillId === 'arc_chain' && !this._findNearestMob(this.hero.x, this.hero.y, skill.range * mods.rangeMult + 6)) return false

  // v6 phase D + v7 sets: Chain combo — chaining a different skill type within 0.8 s increments stacks
  const chainMax = stats.chainMaxStacks
  if (this._chainTimer > 0 && this._chainWindow > 0 && this._chainLastType && this._chainLastType !== skill.type) {
    this._chainStacks = Math.min(chainMax, this._chainStacks + 1)
  }
  const perStack = MANUAL_TECH_TUNING.chainDmgPerStack + (stats.chainDmgPerStackBonus || 0)
  const chainMult = 1 + this._chainStacks * perStack
  mods.dmgMult *= chainMult
  this._chainLastType = skill.type
  this._chainWindow = MANUAL_TECH_TUNING.chainWindow
  this._chainTimer = MANUAL_TECH_TUNING.chainDecay

  // v6 phase D + v7 Titan set: Charge scaling for 斷空突刺 / 星隕術 & 蓄能 / 星鑄
  if (skillId === 'rift_pierce' && chargeRatio > 0) {
    mods.dmgMult *= 1 + (MANUAL_TECH_TUNING.riftPierceChargeDmgMult - 1) * chargeRatio
  }
  if (skillId === 'meteor' && chargeRatio > 0) {
    mods.rangeMult *= 1 + MANUAL_TECH_TUNING.meteorChargeRadiusBonus * chargeRatio
  }
  if (fullCharge && stats.titanFullChargeDmgMult > 1) {
    mods.dmgMult *= stats.titanFullChargeDmgMult
  }
  const chargeStaggerBonus =
    (fullCharge && this._hasPassive('focus') ? PASSIVE_TUNING.focusStagger : 0) +
    (fullCharge ? stats.titanFullChargeStaggerBonus || 0 : 0)
  const chargeGuaranteedCrit = Boolean(fullCharge && stats.titanFullChargeAwaken)
  if (fullCharge && stats.titanFullChargeAwaken) {
    this._gainResonance(10) // 星鑄覺醒 III: 滿蓄力回復 10 共鳴並必暴
  }
  if (fullCharge) {
    this._spawnVfx({
      type: 'charge_release',
      x: this.hero.x,
      y: this.hero.y,
      radius: 14,
      color: skill.color || '#ffd870',
      duration: 0.42,
    })
    this._spawnParticles(this.hero.x, this.hero.y, 16, '#ffd870', 'diamond', 20)
    this._spawnFloatingText(
      chargeStaggerBonus > 0 ? `◎ 滿蓄力！破韌 +${chargeStaggerBonus}` : '◎ 滿蓄力！',
      this.hero.x,
      this.hero.y - 6.5,
      '#ffd870',
      15,
      true,
      false,
      'status'
    )
  }

  // Apply exact Rune & Set CD trade-offs (legacy + phase C dual runes + v7 Titan/Chrono sets)
  let baseCd = this._skillBaseCd(skillId)
  if (skillId === 'slash' && rune === 'tri_wave' && !mods.form) baseCd += 0.8
  if (skillId === 'shield' && rune === 'flame_thorns' && !mods.form) baseCd += 1.5
  if (skillId === 'summon' && rune === 'railgun' && !mods.form) baseCd += 2.5
  baseCd *= mods.cdMult * (stats.titanCdPenaltyMult || 1)
  if ((skill.type === 'spell' || skill.type === 'support') && stats.chronoSpellSupportCdMult < 1) {
    baseCd *= stats.chronoSpellSupportCdMult
  }

  const cdFactor = 1 / (1 + stats.haste / 120)
  let finalCd = Number((baseCd * cdFactor).toFixed(2))
  if (stats.chronoCastRefundChance > 0 && Math.random() < stats.chronoCastRefundChance) {
    finalCd = Number((finalCd * 0.85).toFixed(2)) // 時潮共鳴 II: 25% 機率立即返還 15% 冷卻
  }
  this.cooldowns[k] = finalCd
  this._cooldownMax[k] = finalCd
  this.skillCooldowns[skillId] = finalCd
  this._gainResonance(skill.resonance)
  this._castResonancePending =
    mods.resonanceMult > 1 ? { skillId, bonus: skill.resonance * (mods.resonanceMult - 1) } : null

  if (target) {
    this.hero.aimAngle = Math.atan2(target.y - this.hero.y, target.x - this.hero.x)
    this.hero.facing = target.x >= this.hero.x ? 'right' : 'left'
  }

  const ctx = {
    k,
    skillId,
    skill,
    lvl,
    levelMult,
    rune,
    mods,
    stats,
    target,
    opts,
    cdFactor,
    chargeRatio,
    fullCharge,
    chargeStaggerBonus,
    chargeGuaranteedCrit,
    echo: null,
  }
  switch (skillId) {
    case 'slash':
      this._castSlash(ctx)
      break
    case 'nova':
      this._castNova(ctx)
      break
    case 'shield':
      this._castShield(ctx)
      break
    case 'heal':
      this._castHeal(ctx)
      break
    case 'summon':
      this._castSummon(ctx)
      break
    case 'rift_pierce':
      this._castRiftPierce(ctx)
      break
    case 'whirl':
      this._castWhirl(ctx)
      break
    case 'meteor':
      this._castMeteor(ctx)
      break
    case 'arc_chain':
      this._castArcChain(ctx)
      break
    case 'thunder_field':
      this._castThunderField(ctx)
      break
    case 'parry':
      this._castParry(ctx)
      break
    case 'decoy':
      this._castDecoy(ctx)
      break
    case 'blade_orbit':
      this._castBladeOrbit(ctx)
      break
    case 'gravity_well':
      this._castGravityWell(ctx)
      break
    case 'sanctuary':
      this._castSanctuary(ctx)
      break
    case 'blood_fury':
      this._castBloodFury(ctx)
      break
    default:
      break
  }

  // 裂界迴響 aspect: every spell-type skill leaves a 65% aftershock 0.55 s later
  if (ctx.echo && skill.type === 'spell' && this._hasAspect('nova_echo')) this._queueSpellEcho(ctx)
  // v6 phase C: 迴響 form rune adds a 0.55 s aftershock (scales with rune rank)
  if (ctx.echo && skill.type === 'spell' && mods.aftershockMult > 0) {
    this._queueSpellEcho(ctx, { mult: mods.aftershockMult, isRuneAftershock: true })
  }
  // v6 phase C: guard form runes (荊棘 / 疾行 / 爆裂) apply across all guard skills
  if (skill.type === 'guard') {
    const guardDur = skillId === 'shield' ? 6.5 : skillId === 'decoy' ? 4.0 : 2.5
    if (mods.hasThorns) {
      this._flameThornsTimer = Math.max(this._flameThornsTimer, guardDur)
      this._flameThornsTick = Math.min(this._flameThornsTick || 0.35, 0.35)
      this._flameThornsBurn = Math.min(this._flameThornsBurn || 0.5, 0.5)
      this._thornsLegacy = false
      this._thornsRadius = DUAL_RUNE_TUNING.thornsRadius * mods.thornsScale
      this._thornsMult = DUAL_RUNE_TUNING.thornsTickMult * mods.thornsScale
    }
    if (mods.swiftGuardBonus > 0) {
      this._swiftGuardTimer = Math.max(this._swiftGuardTimer, guardDur)
      this._swiftGuardBonus = mods.swiftGuardBonus
    }
    if (mods.burstGuardScale > 0 && skillId === 'shield') {
      this._burstGuardPending = { skillId, scale: mods.burstGuardScale, levelMult, dmgMult: mods.dmgMult }
    }
  }
  // v6 phase C: support 共享 form rune empowers active summons and draws link VFX
  if (skill.type === 'support' && mods.shareSummonBonus > 0) {
    this._triggerSupportShare(mods.shareSummonBonus, 6.0 * mods.durMult, skill.color)
  }

  // Meteor Proc Aspect: 35% chance on skill cast -> 1.3x AoE
  if (this._hasAspect('meteor_proc') && Math.random() < 0.35) {
    const mTarget = target && target.alive ? target : this._findNearestMob(this.hero.x, this.hero.y, 45)
    if (mTarget) {
      this._dropMeteorAt(mTarget.x, mTarget.y, 1.3, '#ff945e', 12, 2)
    }
  }

  // v6 phase D: open dash-cancel recovery window
  this._skillRecoveryTimer = Math.max(MANUAL_TECH_TUNING.cancelMinRecovery, this.hero.actionTimer || 0)
  this._cancelableSkillId = skillId

  return true
}
