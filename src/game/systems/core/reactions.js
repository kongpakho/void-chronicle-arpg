import { BOSS_AFFINITIES, MOB_ATTACKS, PASSIVE_TUNING, REACTION_DEFS, STATUS_DEFS, STATUS_RULES, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { NO_MODS, REACTION_ORDER, dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== v6 STATUSES, REACTIONS ====================

// HUD copy of a mob's statuses: { burn?: { stacks, timer }, shock?, chill? } (timer in seconds, 1 decimal)
/** @this {GameEngine} */
export function _statusSnapshot(mob) {
  const out = {}
  for (const id of Object.keys(mob.statuses || {})) {
    const st = mob.statuses[id]
    if (st) out[id] = { stacks: st.stacks, timer: Number(st.timer.toFixed(1)) }
  }
  return out
}

/** @this {GameEngine} */
export function _getAffinityMods(mob) {
  return (mob && mob.affinityId && BOSS_AFFINITIES[mob.affinityId]?.mods) || NO_MODS
}

// 倒地 / 冰封: stagger-break stun, boss broken window, hound miss stagger, frozen
/** @this {GameEngine} */
export function _isDowned(mob) {
  return mob.stunTimer > 0 || mob.brokenTimer > 0 || mob.frozenTimer > 0 || mob.staggeredTimer > 0
}

// Shared stagger-bar damage (damage hits, reactions, boss freeze). amount is already scaled.
/** @this {GameEngine} */
export function _applyStaggerDamage(mob, finalStagger) {
  const BA = MOB_ATTACKS.boss
  if (mob.stunTimer <= 0 && mob.maxStagger > 0 && finalStagger > 0) {
    mob.stagger = Math.max(0, mob.stagger - finalStagger)
    if (mob.stagger <= 0) {
      if (mob.kind === 'boss') {
        // Boss break window: stunned, takes extra damage; an ultimate now hits even harder
        const downMult = this._computeStats().downTimeMult // 守夜人: +50% down time
        mob.stunTimer = BA.brokenDuration * downMult
        mob.brokenTimer = BA.brokenDuration * downMult
        mob.brokenDuration = BA.brokenDuration * downMult
        mob.windupTimer = 0
        this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)
        this._spawnFloatingText('⚡ 破韌！頭目倒地', mob.x, mob.y - mob.radius - 3.5, '#72ebff', 18, true, true, 'status')
        this._notify('頭目破韌！4 秒內承受傷害 +50%，此時施放終極技威力 +50%！', '#72ebff')
        this._flashScreen('#72ebff', 0.28)
        this._cameraZoomPulse = Math.max(this._cameraZoomPulse || 0, 1.0)
        soundEngine.playBreak?.(true)
      } else {
        mob.stunTimer = 2.1 * this._computeStats().downTimeMult
        this._spawnFloatingText('⚡ 護韌擊破！', mob.x, mob.y - mob.radius - 3.5, '#72ebff', 17, true, true, 'status')
        this._cameraZoomPulse = Math.max(this._cameraZoomPulse || 0, 0.42)
        soundEngine.playBreak?.(false)
      }
      this._spawnParticles(mob.x, mob.y, 18, '#72ebff', 'diamond', 24)
      this._addShake(0.45)
      this._hitStop(MOB_ATTACKS.hitStop * 1.2)
      // Bastion Awakening III: breaking an enemy restores 12% max HP as shield
      const bStats = this._computeStats()
      if (bStats.bastionBreakShieldPct > 0 && !this.hero.isDead) {
        const shGain = Math.round(this.hero.maxHp * bStats.bastionBreakShieldPct * bStats.shieldMult)
        this.hero.shield = Math.min(Math.round(this.hero.maxHp * 0.65 * bStats.shieldMult), this.hero.shield + shGain)
        this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
        this.hero.shieldTimer = Math.max(this.hero.shieldTimer, 5.0)
      }
    }
  }
}

// Applies a status (mark | burn | shock | chill) and resolves any reaction it completes.
// opts.noReact: skip reactions (burn spread); opts.record: remember it as "last status applied".
/** @this {GameEngine} */
export function _applyStatus(mob, id, stacks = 1, { noReact = false, record = true } = {}) {
  if (!mob || !mob.alive || !(stacks > 0) || mob.invulnTimer > 0) return false
  if (!mob.statuses) mob.statuses = {}
  const stats = this._computeStats()
  const mods = this._getAffinityMods(mob)
  const SR = STATUS_RULES
  if (id !== 'mark') stacks += stats.extraStatusStacks // 元素親和: +1 stack per application
  if (id === 'mark') {
    mob.markTimer = Math.max(mob.markTimer, stats.markDuration)
  } else if (id === 'burn') {
    const cap = STATUS_DEFS.burn.maxStacks + stats.burnCapBonus
    const cur = mob.statuses.burn
    mob.statuses.burn = { stacks: Math.min(cap, (cur ? cur.stacks : 0) + stacks), timer: STATUS_DEFS.burn.duration }
    if (!cur) mob._burnTick = SR.burn.tick
  } else if (id === 'shock') {
    const cur = mob.statuses.shock
    mob.statuses.shock = {
      stacks: Math.min(STATUS_DEFS.shock.maxStacks, (cur ? cur.stacks : 0) + stacks),
      timer: STATUS_DEFS.shock.duration,
    }
  } else if (id === 'chill') {
    if (mob.frozenTimer > 0) return false // already frozen: no further chill
    const add = Math.round((stacks + stats.chillStackBonus) * (mods.chillStacks || 1))
    const cur = mob.statuses.chill
    mob.statuses.chill = {
      stacks: Math.min(STATUS_DEFS.chill.maxStacks, (cur ? cur.stacks : 0) + add),
      timer: STATUS_DEFS.chill.duration,
    }
  } else {
    return false
  }
  if (record) this._lastStatusId = id
  if (!noReact) this._checkReactions(mob, id)
  if (id === 'chill' && mob.alive && mob.statuses.chill && mob.statuses.chill.stacks >= stats.chillFreezeAt) {
    this._applyFreeze(mob)
  }
  return true
}

// Reaction priority when one application completes several: shatter > detonate > overload > melt
/** @this {GameEngine} */
export function _checkReactions(mob, appliedId) {
  const st = mob.statuses
  const has = { mark: mob.markTimer > 0, burn: Boolean(st.burn), shock: Boolean(st.shock), chill: Boolean(st.chill) }
  for (const rid of REACTION_ORDER) {
    const req = REACTION_DEFS[rid].requires
    if (!req.includes(appliedId)) continue
    if (!req.every((k) => has[k])) continue
    if (rid === 'shatter' && st.chill.stacks < STATUS_RULES.shatter.minChill) continue
    if ((mob._reactCd[rid] || 0) > 0) continue
    this._triggerReaction(mob, rid)
    return true
  }
  return false
}

// forced: Storm 4pc overload (needs only 感電). Consumes both statuses and starts the 1 s cooldown.
/** @this {GameEngine} */
export function _triggerReaction(mob, rid, { forced = false } = {}) {
  if (!mob.alive || (mob._reactCd[rid] || 0) > 0) return false
  const R = STATUS_RULES
  const def = REACTION_DEFS[rid]
  const stats = this._computeStats()
  const st = mob.statuses
  mob._reactCd[rid] = R.reactionCooldown
  let rMult = stats.reactionDmgMult
  if (rid === 'detonate' || rid === 'melt') rMult *= stats.bloodReactionMult
  const x = mob.x
  const y = mob.y
  const common = { isSkill: true, isProc: true, isReaction: true, color: def.color }
  soundEngine.playReaction?.(rid)
  let radius = 8

  if (rid === 'shatter') {
    const aspect = this._hasAspect('frost_shatter')
    radius = R.shatter.radius * (aspect ? 1.3 : 1)
    delete st.chill
    delete st.shock
    const mult = R.shatter.mult * (aspect ? 1.5 : 1) * (stats.frostShatterMult || 1) * rMult
    const shatterStagger = R.shatter.stagger + (stats.frostShatterStaggerBonus || 0)
    for (const other of this.mobs.slice()) {
      if (other.alive && dist(x, y, other.x, other.y) <= radius + other.radius) {
        this._damageMob(other, mult, { ...common, staggerDmg: shatterStagger })
      }
    }
  } else if (rid === 'detonate') {
    radius = R.detonate.radius
    const burn = st.burn
    const remaining = burn ? R.burn.dpsPct * burn.stacks * burn.timer : 0
    const burnMod = this._getAffinityMods(mob).burnDmg ?? 1
    mob.markTimer = 0
    delete st.burn
    this._damageMob(mob, Math.max(0.2, remaining * R.detonate.burnMult * burnMod) * rMult, { ...common, staggerDmg: 6 })
    for (const other of this.mobs) {
      if (other.alive && other.id !== mob.id && dist(x, y, other.x, other.y) <= R.detonate.spreadRadius + other.radius) {
        this._applyStatus(other, 'burn', R.detonate.spreadStacks, { noReact: true, record: false })
      }
    }
    radius = R.detonate.spreadRadius
  } else if (rid === 'overload') {
    radius = R.overload.radius
    delete st.shock
    if (!forced || st.burn) delete st.burn
    this._gainResonance(R.overload.resonance + (stats.stormOverloadResBonus || 0))
    for (const other of this.mobs.slice()) {
      if (other.alive && dist(x, y, other.x, other.y) <= radius + other.radius) {
        this._damageMob(other, R.overload.mult * rMult, { ...common, staggerDmg: 8 })
        if (other.alive && other.kind !== 'boss') {
          const ang = Math.atan2(other.y - y, other.x - x)
          other.x = clamp(other.x + Math.cos(ang) * R.overload.knockback, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
          other.y = clamp(other.y + Math.sin(ang) * R.overload.knockback, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
        }
      }
    }
  } else if (rid === 'melt') {
    radius = R.melt.radius
    delete st.chill
    delete st.burn
    this._damageMob(mob, R.melt.mult * rMult, { ...common, staggerDmg: 8 })
    if (mob.alive) mob.meltTimer = R.melt.duration
  }

  if (stats.rejuvenate && !this.hero.isDead) {
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + Math.round(this.hero.maxHp * PASSIVE_TUNING.rejuvenateHealPct))
  }
  soundEngine.playNova()
  this._addShake(0.3)
  this._spawnVfx({ type: 'reaction', reaction: rid, x, y, radius, color: def.color, duration: 0.55 })
  this._spawnParticles(x, y, 14, def.color, 'diamond', 22)
  this._spawnFloatingText(`${def.name}！`, x, y - mob.radius - 4, def.color, 16, true, false, 'status')
  return true
}

/** @this {GameEngine} */
export function _applyFreeze(mob) {
  const mods = this._getAffinityMods(mob)
  delete mob.statuses.chill
  if (mob.kind === 'boss') {
    // Bosses never freeze: the cold shock breaks their poise instead
    const stats = this._computeStats()
    this._applyStaggerDamage(mob, STATUS_RULES.chill.bossStagger * (mods.chillSlow ?? 1) * stats.staggerMult)
    this._spawnFloatingText('❄ 寒潮衝擊！', mob.x, mob.y - mob.radius - 4, '#88f0ff', 15, true, false, 'status')
  } else {
    mob.frozenTimer = (mob.affix ? STATUS_RULES.chill.freezeElite : STATUS_RULES.chill.freezeNormal) * this._computeStats().chillFreezeMult
    mob.windupTimer = 0
    this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)
    mob.vx = 0
    mob.vy = 0
    this._spawnFloatingText('❄ 冰封！', mob.x, mob.y - mob.radius - 4, '#88f0ff', 15, true, false, 'status')
  }
  this._spawnParticles(mob.x, mob.y, 12, '#88f0ff', 'diamond', 18)
}

// 感電: a skill hit on a shocked target discharges to nearby enemies (1 per stack).
/** @this {GameEngine} */
export function _dischargeShock(source) {
  const sh = source.statuses && source.statuses.shock
  if (!sh || source._shockCd > 0) return
  const R = STATUS_RULES
  const mods = this._getAffinityMods(source)
  const stats = this._computeStats()
  const extra =
    (this._hasAspect('chain_lightning') ? 2 : 0) +
    (mods.shockExtraTargets || 0) +
    (stats.stormExtraTargets || 0)
  const targets = this.mobs
    .filter((m) => m.alive && m.id !== source.id && dist(source.x, source.y, m.x, m.y) <= R.shock.range)
    .sort((a, b) => dist(source.x, source.y, a.x, a.y) - dist(source.x, source.y, b.x, b.y))
    .slice(0, sh.stacks + extra + stats.conductorExtra)
  if (targets.length === 0) return
  source._shockCd = R.shock.interval
  soundEngine.playLightning()
  const mult = R.shock.dischargeMult * stats.dischargeDmgMult * (mods.shockDmg ?? 1)
  for (const t of targets) {
    this._spawnVfx({
      type: 'lightning',
      x: source.x,
      y: source.y,
      x2: t.x,
      y2: t.y,
      points: this._buildLightningPoints(source.x, source.y, t.x, t.y, 6, 2.0),
      color: '#6ceeff',
      duration: 0.28,
    })
    this._damageMob(t, mult, {
      isSkill: true,
      isProc: true,
      isDischarge: true,
      staggerDmg: 3,
      color: '#6ceeff',
      guaranteedCrit: stats.dischargeCrit,
    })
    // 導體: a discharge that lands on a burning / deeply chilled enemy completes the reaction
    if (stats.conductor && t.alive && t.statuses && (t.statuses.burn || (t.statuses.chill && t.statuses.chill.stacks >= STATUS_RULES.shatter.minChill))) {
      this._applyStatus(t, 'shock', 1, { record: false })
    }
  }
}

// Damage over time (burn): no crit, no combo, no hit flash. Returns the damage dealt.
/** @this {GameEngine} */
export function _dealDot(mob, mult, color = '#ff8a5c') {
  if (!mob.alive || this.scene !== 'combat' || mob.invulnTimer > 0) return 0
  const stats = this._computeStats()
  const BA = MOB_ATTACKS.boss
  const mods = this._getAffinityMods(mob)
  const markMult = mob.markTimer > 0 ? 1 + (mods.markDmgTaken ?? STATUS_RULES.markDmgTaken) : 1.0
  const meltMult = mob.meltTimer > 0 ? 1 + STATUS_RULES.melt.dmgTaken : 1.0
  const shatterStacks = this._getBlessingStacks('shatter_breaker')
  const stunMult = mob.brokenTimer > 0
    ? BA.brokenDmgTaken + shatterStacks * 0.25
    : mob.stunTimer > 0 ? 1.45 + shatterStacks * 0.25 : 1.0
  const staggeredMult = mob.staggeredTimer > 0 ? mob._staggerDmgMult || MOB_ATTACKS.hound.staggerDmgTaken : 1.0
  let dmg = Math.max(1, Math.round(stats.atk * mult * stats.afkDmgMult * markMult * meltMult * stunMult * staggeredMult))
  if (mob.wardShield > 0) {
    const soak = Math.min(mob.wardShield, dmg)
    mob.wardShield -= soak
    dmg -= soak
    if (mob.wardShield <= 0) {
      mob.wardShield = 0
      mob.wardShieldTimer = 0
    }
  }
  mob.hp = Math.max(0, mob.hp - dmg)
  this._dpsSamples.push({ t: this.time, dmg })
  mob._dotText += dmg
  if (mob.hp <= 0) {
    this._handleMobDeath(mob)
  }
  return dmg
}

// Per-frame status upkeep for a living mob: timers, burn DoT, cooldowns.
/** @this {GameEngine} */
export function _tickMobStatuses(mob, dt) {
  const st = mob.statuses
  if (mob._shockCd > 0) mob._shockCd = Math.max(0, mob._shockCd - dt)
  if (mob.meltTimer > 0) mob.meltTimer = Math.max(0, mob.meltTimer - dt)
  if (mob.frozenTimer > 0) mob.frozenTimer = Math.max(0, mob.frozenTimer - dt)
  for (const rid of REACTION_ORDER) {
    if (mob._reactCd[rid] > 0) mob._reactCd[rid] = Math.max(0, mob._reactCd[rid] - dt)
  }
  if (st.shock) {
    st.shock.timer -= dt
    if (st.shock.timer <= 0) delete st.shock
  }
  if (st.chill) {
    st.chill.timer -= dt
    if (st.chill.timer <= 0) delete st.chill
  }
  mob.frostTimer = st.chill ? st.chill.timer : 0
  if (st.burn) {
    const tick = STATUS_RULES.burn.tick
    mob._burnTick -= dt
    while (mob._burnTick <= 0 && mob.alive && st.burn) {
      mob._burnTick += tick
      const burnMod = (this._getAffinityMods(mob).burnDmg ?? 1) * this._computeStats().burnDmgMult
      this._dealDot(mob, STATUS_RULES.burn.dpsPct * st.burn.stacks * tick * burnMod)
    }
    if (mob.alive && st.burn) {
      st.burn.timer -= dt
      if (st.burn.timer <= 0) delete st.burn
    }
  }
  if (!mob.alive) return
  if (mob._dotText > 0) {
    mob._dotTextTimer -= dt
    if (mob._dotTextTimer <= 0) {
      mob._dotTextTimer = 1.0
      this._spawnFloatingText(String(Math.round(mob._dotText)), mob.x, mob.y - mob.radius - 1, '#ff8a5c', 11, false, false, 'dmg')
      mob._dotText = 0
    }
  }
}
