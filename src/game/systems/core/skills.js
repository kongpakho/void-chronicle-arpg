import { CORE_TUNING, EXTRA_SKILLS, MANUAL_TECH_TUNING, PASSIVE_TUNING, DUAL_RUNE_TUNING, SKILL_TUNING, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { nextId, dist, pointToSegmentDist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _triggerGuardBurst(skillId, shieldLeft, scale = 1, levelMult = 1, dmgMult = 1) {
  if (this.scene !== 'combat') return
  const stats = this._computeStats()
  const radius = DUAL_RUNE_TUNING.burstGuardRadius * (1 + (scale - 1) * 0.4)
  const rawFromShield = shieldLeft > 0 ? shieldLeft * DUAL_RUNE_TUNING.burstGuardShieldMult * scale : 0
  const mult =
    rawFromShield > 0
      ? Math.max(0.5, (rawFromShield / Math.max(1, stats.atk)) * dmgMult)
      : DUAL_RUNE_TUNING.burstGuardFallbackMult * scale * levelMult * dmgMult
  soundEngine.playNova()
  this._addShake(0.38)
  this._spawnVfx({ type: 'guard_burst', x: this.hero.x, y: this.hero.y, radius, color: '#ffd166', duration: 0.48 })
  this._spawnParticles(this.hero.x, this.hero.y, 18, '#ffd166', 'spark', 22)
  this._spawnFloatingText('✹ 護盾爆裂！', this.hero.x, this.hero.y - 5, '#ffd166', 15, true, false)
  for (const mob of this.mobs.slice()) {
    if (mob.alive && dist(this.hero.x, this.hero.y, mob.x, mob.y) <= radius + mob.radius) {
      this._damageMob(mob, mult, {
        isSkill: true,
        isProc: true,
        staggerDmg: 16,
        color: '#ffd166',
        sourceSkillId: skillId,
      })
    }
  }
}

/** @this {GameEngine} */
export function _triggerSupportShare(bonus, dur, color = '#a8f0ff') {
  this._shareSummonTimer = Math.max(this._shareSummonTimer, dur)
  this._shareSummonBonus = Math.max(this._shareSummonBonus, bonus)
  const links = [
    ...this.sentinels.map((s) => ({ x: s.x, y: s.y })),
    ...this.orbitBlades.slice(0, 3).map((b) => ({ x: b.x, y: b.y })),
    ...this.zones.filter((z) => z.kind === 'black_hole').map((z) => ({ x: z.x, y: z.y })),
  ]
  for (const t of links) {
    this._spawnVfx({
      type: 'support_share',
      x1: this.hero.x,
      y1: this.hero.y,
      x2: t.x,
      y2: t.y,
      color,
      duration: 0.65,
    })
  }
}

/** @this {GameEngine} */
export function _fireTriWave(skillId, levelMult, mods, baseMult, color = '#6ceeff', extraStagger = 0) {
  this._addShake(0.24)
  this._spawnVfx({
    type: 'slash',
    x: this.hero.x,
    y: this.hero.y,
    angle: this.hero.aimAngle,
    radius: 14,
    color,
    duration: 0.28,
  })
  const waveMult = (baseMult || DUAL_RUNE_TUNING.triWaveMult) * levelMult * mods.dmgMult
  const spreads = [-0.22, 0, 0.22]
  for (const offset of spreads) {
    const ang = this.hero.aimAngle + offset
    this.projectiles.push({
      id: nextId('proj'),
      x: this.hero.x,
      y: this.hero.y,
      prevX: this.hero.x,
      prevY: this.hero.y,
      vx: Math.cos(ang) * 46,
      vy: Math.sin(ang) * 46,
      angle: ang,
      color,
      size: 3.4,
      friendly: true,
      piercing: true,
      kind: 'crescent',
      trail: [],
      _hitIds: [],
      _mult: waveMult,
      _stagger: 10 + (extraStagger || 0),
      _applyMark: false,
      _isSkill1: true,
      _sourceSkillId: skillId,
      _life: 1.15,
    })
  }
}

/** @this {GameEngine} */
export function _queueSpellEcho(ctx, { mult = 0.65, isRuneAftershock = false } = {}) {
  const { skillId, levelMult, mods, echo } = ctx
  const delay = (isRuneAftershock ? DUAL_RUNE_TUNING.aftershockDelay : 0.55) + (echo.delay || 0)
  const r = echo.radius * 0.9
  if (isRuneAftershock) {
    this._spawnVfx({ type: 'aftershock', x: echo.x, y: echo.y, radius: r, color: '#d49cff', duration: delay + 0.45, delay })
  }
  this._delayedEvents.push({
    delay,
    fn: () => {
      if (this.scene !== 'combat') return
      soundEngine.playNova()
      this._addShake(0.3)
      this._spawnVfx({
        type: isRuneAftershock ? 'aftershock' : 'nova',
        x: echo.x,
        y: echo.y,
        radius: r,
        color: '#d49cff',
        duration: 0.45,
        delay: 0,
      })
      this._spawnParticles(echo.x, echo.y, 16, '#d49cff', 'diamond', 20)
      this._spawnFloatingText(isRuneAftershock ? '◈ 餘震！' : '◈ 裂界迴響！', echo.x, echo.y - 5, '#d49cff', 14, true, false)
      for (const mob of this.mobs.slice()) {
        if (mob.alive && dist(echo.x, echo.y, mob.x, mob.y) <= r + mob.radius) {
          this._damageMob(mob, echo.mult * mult * levelMult * (mods ? mods.dmgMult : 1), {
            isSkill: true,
            isProc: true,
            staggerDmg: 16,
            color: '#d49cff',
            sourceSkillId: isRuneAftershock ? skillId : null,
          })
        }
      }
    },
  })
}

/** @this {GameEngine} */
export function _castSlash({ skillId, skill, levelMult, rune, mods, chargeStaggerBonus, chargeGuaranteedCrit }) {
  this.hero.action = 'slash'
  this.hero.actionTimer = 0.42
  this.hero.actionDuration = 0.42
  this.hero.comboStep = (this.hero.comboStep + 1) % 3
  soundEngine.playSlash(this.hero.comboStep)

  if (mods.triWaveMult > 0 || (rune === 'tri_wave' && !mods.form)) {
    this._fireTriWave(skillId, levelMult, mods, mods.triWaveMult || 0.72, '#6ceeff', chargeStaggerBonus || 0)
  } else {
    const range = skill.range * mods.rangeMult
    this._addShake(0.28)
    this._spawnVfx({
      type: mods.isFullCircle ? 'whirlwind_slash' : 'slash',
      x: this.hero.x,
      y: this.hero.y,
      angle: this.hero.aimAngle,
      radius: range,
      color: skill.color,
      duration: 0.36,
    })

    for (const mob of this.mobs.slice()) {
      if (!mob.alive) continue
      const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
      if (d > range + mob.radius) continue
      const angToMob = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
      const diff = Math.abs(Math.atan2(Math.sin(angToMob - this.hero.aimAngle), Math.cos(angToMob - this.hero.aimAngle)))
      if (mods.isFullCircle || d <= 8 || diff <= 1.25) {
        this._damageMob(mob, skill.mult * levelMult * mods.dmgMult, {
          isSkill: true,
          isSkill1: true,
          staggerDmg: 16 + (chargeStaggerBonus || 0),
          color: skill.color,
          applyMark: true,
          guaranteedCrit: Boolean(chargeGuaranteedCrit),
          sourceSkillId: skillId,
        })
      }
    }
  }
}

/** @this {GameEngine} */
export function _castNova(ctx) {
  const { skillId, skill, levelMult, mods } = ctx
  this.hero.action = 'nova'
  this.hero.actionTimer = 0.48
  this.hero.actionDuration = 0.48
  const castX = this.hero.x
  const castY = this.hero.y
  const radius = skill.range * mods.rangeMult
  soundEngine.playNova()
  this._addShake(0.45)
  this._flashScreen('#b17bff', 0.16)
  this._spawnVfx({
    type: 'nova',
    x: castX,
    y: castY,
    radius,
    color: skill.color,
    duration: 0.5,
  })
  this._spawnParticles(castX, castY, 20, skill.color, 'diamond', 24)

  for (const mob of this.mobs.slice()) {
    if (!mob.alive) continue
    if (dist(castX, castY, mob.x, mob.y) <= radius + mob.radius) {
      const marked = mob.markTimer > 0
      const totalMult = (skill.mult + (marked ? 1.15 : 0)) * levelMult * mods.dmgMult
      if (marked) {
        mob.markTimer = 0
        this._spawnFloatingText('◈ 星蝕碎裂！', mob.x, mob.y - mob.radius - 4, '#e0a8ff', 14, true, false)
      }
      this._damageMob(mob, totalMult, {
        isSkill: true,
        staggerDmg: 30,
        color: skill.color,
        sourceSkillId: skillId,
      })
    }
  }
  ctx.echo = { x: castX, y: castY, radius, mult: skill.mult }
}

/** @this {GameEngine} */
export function _castShield({ skillId, skill, levelMult, rune, mods, stats }) {
  this.hero.action = 'shield'
  this.hero.actionTimer = 0.35
  this.hero.actionDuration = 0.35

  const legacyChrono = rune === 'chrono_haste' && !mods.effect
  const legacyThorns = rune === 'flame_thorns' && !mods.form
  const shieldPct = legacyChrono ? 0.16 : skill.mult
  const shieldAmt = Math.round(this.hero.maxHp * shieldPct * levelMult * stats.shieldMult)
  this.hero.shield = shieldAmt
  this.hero.maxShield = Math.max(shieldAmt, this.hero.maxShield)
  this.hero.shieldTimer = legacyChrono ? 6.0 : 6.5
  if (rune === 'default' && !mods.form) {
    this.hero.speedBoostTimer = 3.5
  }
  soundEngine.playShield()

  const vfxColor = legacyThorns || mods.hasThorns ? '#ff8a5c' : legacyChrono ? '#88f7ff' : skill.color
  this._spawnVfx({
    type: 'shield',
    x: this.hero.x,
    y: this.hero.y,
    radius: skill.range,
    color: vfxColor,
    duration: 0.5,
  })

  if (legacyThorns) {
    this._flameThornsTimer = 6.5
    this._flameThornsTick = 0.35
    this._flameThornsBurn = 0.5
    this._thornsLegacy = true
    this._thornsRadius = 13.5
    this._thornsMult = 0.58 * levelMult
    this._spawnFloatingText(`星炎荊棘盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, '#ff8a5c', 14, true, false)
  } else if (legacyChrono) {
    this._chronoTimer = 6.0
    this._spawnFloatingText(`時空加速盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, '#88f7ff', 14, true, false)
  } else {
    this._spawnFloatingText(`虛空護盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, vfxColor, 14, false, false)
  }

  for (const mob of this.mobs.slice()) {
    if (!mob.alive) continue
    const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
    if (d <= skill.range + mob.radius) {
      const pushAng = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
      mob.x = clamp(mob.x + Math.cos(pushAng) * 4.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
      mob.y = clamp(mob.y + Math.sin(pushAng) * 4.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
      this._damageMob(mob, 0.7 * levelMult * mods.dmgMult, {
        isSkill: true,
        staggerDmg: 14,
        color: vfxColor,
        statuses: stats.bastionChillOnDefense ? { chill: stats.bastionChillStacks || 2 } : null, // Bastion 4pc (+1 at Res II)
        sourceSkillId: skillId,
      })
    }
  }
}

/** @this {GameEngine} */
export function _castHeal({ skillId, skill, levelMult, mods }) {
  this.hero.action = 'heal'
  this.hero.actionTimer = 0.38
  this.hero.actionDuration = 0.38
  soundEngine.playHeal()

  const healAmt = Math.round(this.hero.maxHp * skill.mult * levelMult * mods.powerMult)
  this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
  if (mods.durMult > 1) {
    const hotDur = Number((4.0 * mods.durMult).toFixed(2))
    this._healHotTimer = hotDur
    this._healHotTick = 0.5
    this._healHotAmt = Math.max(1, Math.round(this.hero.maxHp * 0.025 * levelMult))
  }
  this._spawnVfx({
    type: 'heal',
    x: this.hero.x,
    y: this.hero.y,
    radius: skill.range,
    color: skill.color,
    duration: 0.55,
  })
  this._spawnParticles(this.hero.x, this.hero.y, 16, '#71e0a0', 'cross', 16)
  this._spawnFloatingText(`+${healAmt} HP`, this.hero.x, this.hero.y - 5, '#71e0a0', 15, true, false, 'heal')

  for (const mob of this.mobs.slice()) {
    if (!mob.alive) continue
    const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
    if (d <= skill.range + mob.radius) {
      const pushAng = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
      mob.x = clamp(mob.x + Math.cos(pushAng) * 5.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
      mob.y = clamp(mob.y + Math.sin(pushAng) * 5.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
      this._damageMob(mob, 0.95 * levelMult * mods.dmgMult, {
        isSkill: true,
        staggerDmg: 16,
        color: skill.color,
        sourceSkillId: skillId,
      })
    }
  }
}

/** @this {GameEngine} */
export function _castSummon({ skillId, skill, lvl, levelMult, rune, mods, stats }) {
  this.hero.action = 'summon'
  this.hero.actionTimer = 0.44
  this.hero.actionDuration = 0.44
  soundEngine.playSummon()

  const count = (lvl >= 4 ? 2 : 1) + stats.summonCapBonus + mods.swarmExtra
  const isRail = mods.hasRailgun || (rune === 'railgun' && !mods.form)
  const mode = isRail ? 'railgun' : 'default'
  const sentLife = Number((12.0 * stats.summonDurMult * mods.durMult).toFixed(1))
  this.sentinels = []
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + this.time
    this.sentinels.push({
      id: nextId('sentinel'),
      mode,
      x: clamp(this.hero.x + Math.cos(ang) * 7, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
      y: clamp(this.hero.y + Math.sin(ang) * 6, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
      angle: ang,
      life: sentLife,
      maxLife: sentLife,
      fireFlash: 0,
      taunt: mods.hasGuardianTaunt,
      tauntRadius: mods.tauntRadius,
      _fireTimer: 0.3 + i * 0.25,
      _dmgMult: skill.mult * levelMult * stats.summonDmgMult * mods.dmgMult * (isRail ? mods.railgunScale : 1),
      _sourceSkillId: skillId,
    })
  }
  const vfxCol = mode === 'railgun' ? '#ffd26b' : mods.hasGuardianTaunt ? '#88d8ff' : skill.color
  this._spawnVfx({ type: 'summon', x: this.hero.x, y: this.hero.y, radius: 11, color: vfxCol, duration: 0.5 })
  this._spawnFloatingText(
    mode === 'railgun' ? `召喚軌道重砲塔 ×${count}` : `召喚星光哨兵 ×${count}`,
    this.hero.x,
    this.hero.y - 5.5,
    vfxCol,
    14,
    true,
    false
  )
}

/** @this {GameEngine} */
export function _castBladeOrbit({ skillId, skill, lvl, levelMult, mods, stats }) {
  this.hero.action = 'summon'
  this.hero.actionTimer = 0.44
  this.hero.actionDuration = 0.44
  soundEngine.playSummon()
  const bladeCount = 3 + (lvl >= 4 ? 1 : 0) + stats.summonCapBonus + mods.swarmExtra
  const bladeLife = Number((10.5 * stats.summonDurMult * mods.durMult).toFixed(1))
  this.orbitBlades = []
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2
    this.orbitBlades.push({
      id: nextId('blade'),
      x: clamp(this.hero.x + Math.cos(ang) * 9.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
      y: clamp(this.hero.y + Math.sin(ang) * 9.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
      angle: ang,
      radius: 9.5,
      life: bladeLife,
      maxLife: bladeLife,
      color: mods.hasRailgun ? '#ffd26b' : skill.color,
      taunt: mods.hasGuardianTaunt,
      tauntRadius: mods.tauntRadius,
      _railgun: mods.hasRailgun,
      _railTimer: 0.5 + i * 0.4,
      _dmgMult: skill.mult * levelMult * stats.summonDmgMult * mods.dmgMult * (mods.hasRailgun ? mods.railgunScale : 1),
      _hitCooldowns: {},
      _sourceSkillId: skillId,
    })
  }
  this._spawnVfx({ type: 'summon', x: this.hero.x, y: this.hero.y, radius: 12, color: skill.color, duration: 0.5 })
  this._spawnFloatingText(`星刃陣 ×${bladeCount}`, this.hero.x, this.hero.y - 5.5, skill.color, 14, true, false)
}

// 斷空突刺: straight dash of 16 units (up to 24 when full-charged), pierces everything on the line, 1 shock each.
/** @this {GameEngine} */
export function _castRiftPierce({ skillId, skill, levelMult, mods, target, chargeRatio, chargeStaggerBonus, chargeGuaranteedCrit }) {
  if (mods.triWaveMult > 0) {
    this.hero.action = 'slash'
    this.hero.actionTimer = 0.36
    this.hero.actionDuration = 0.36
    soundEngine.playSlash(2)
    this._fireTriWave(skillId, levelMult, mods, mods.triWaveMult, skill.color, chargeStaggerBonus || 0)
    return
  }
  const startX = this.hero.x
  const startY = this.hero.y
  const ang = target ? Math.atan2(target.y - startY, target.x - startX) : this.hero.aimAngle
  const len = 16 * (1 + MANUAL_TECH_TUNING.riftPierceChargeRangeBonus * (chargeRatio || 0))
  const destX = clamp(startX + Math.cos(ang) * len, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
  const destY = clamp(startY + Math.sin(ang) * len, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
  const width = 8 * mods.rangeMult

  this.hero.action = 'slash'
  this.hero.actionTimer = 0.34
  this.hero.actionDuration = 0.34
  soundEngine.playDash()
  this._addShake(0.38)
  for (let i = 0; i < 4; i++) {
    const t = i / 4
    this.afterimages.push({
      x: startX + (destX - startX) * t,
      y: startY + (destY - startY) * t,
      facing: this.hero.facing,
      alpha: 0.78 - i * 0.14,
      life: 0.34,
      maxLife: 0.34,
      color: skill.color,
    })
  }
  this._spawnVfx({
    type: mods.isFullCircle ? 'whirlwind_slash' : 'pierce',
    x: destX,
    y: destY,
    radius: 13 * mods.rangeMult,
    x1: startX,
    y1: startY,
    x2: destX,
    y2: destY,
    width,
    color: skill.color,
    duration: 0.4,
  })
  for (const mob of this.mobs.slice()) {
    if (!mob.alive) continue
    const inLine = pointToSegmentDist(mob.x, mob.y, startX, startY, destX, destY) <= width / 2 + mob.radius
    const inRing = mods.isFullCircle && dist(destX, destY, mob.x, mob.y) <= 13 * mods.rangeMult + mob.radius
    if (inLine || inRing) {
      this._damageMob(mob, skill.mult * levelMult * mods.dmgMult, {
        isSkill: true,
        isSkill1: true,
        staggerDmg: 14 + (chargeStaggerBonus || 0),
        color: skill.color,
        statuses: { shock: 1 },
        guaranteedCrit: Boolean(chargeGuaranteedCrit),
        srcX: startX,
        srcY: startY,
        sourceSkillId: skillId,
      })
    }
  }
  this.hero.x = destX
  this.hero.y = destY
  this.hero.iFrames = Math.max(this.hero.iFrames, 0.22)
  this.hero.dashTimer = Math.max(this.hero.dashTimer, 0.18)
  this.hero.aimAngle = ang
  this.moveMarker = null
  this._spawnParticles(destX, destY, 14, skill.color, 'spark', 22)
}

// 旋刃風暴: 2.5 s spin (hero.whirlTimer), ticks every 0.25 s from _updateWhirl.
/** @this {GameEngine} */
export function _castWhirl({ skillId, skill, lvl, levelMult, mods, chargeStaggerBonus }) {
  if (mods.triWaveMult > 0) {
    this.hero.action = 'slash'
    this.hero.actionTimer = 0.38
    this.hero.actionDuration = 0.38
    soundEngine.playSlash(1)
    this._fireTriWave(skillId, levelMult, mods, mods.triWaveMult * 1.4, skill.color, chargeStaggerBonus || 0)
    return
  }
  const dur = 2.5 + (lvl >= 10 ? 0.5 : 0)
  const radius = skill.range * mods.rangeMult
  this.hero.whirlTimer = dur
  this._whirlTick = 0.1
  this._whirlMult = skill.mult * levelMult * mods.dmgMult
  this._whirlRadius = radius
  this._whirlColor = skill.color
  this._whirlSkillId = skillId
  this._whirlFirstTickStagger = chargeStaggerBonus || 0
  this.hero.action = 'slash'
  this.hero.actionTimer = 0.3
  this.hero.actionDuration = 0.3
  soundEngine.playSlash(1)
  this._addShake(0.3)
  this._spawnVfx({ type: 'whirl', x: this.hero.x, y: this.hero.y, radius, color: skill.color, duration: dur })
  const v = this.vfx[this.vfx.length - 1]
  this._whirlVfx = v && v.type === 'whirl' ? v : null
  this._spawnFloatingText('❂ 旋刃風暴！', this.hero.x, this.hero.y - 5, skill.color, 15, true, false)
}

/** @this {GameEngine} */
export function _updateWhirl(dt) {
  const h = this.hero
  if (!(h.whirlTimer > 0)) return
  if (h.isDead) {
    h.whirlTimer = 0
    this._whirlVfx = null
    return
  }
  h.whirlTimer = Math.max(0, h.whirlTimer - dt)
  if (this._whirlVfx) {
    this._whirlVfx.x = h.x
    this._whirlVfx.y = h.y
  }
  this._whirlTick -= dt
  while (this._whirlTick <= 0) {
    this._whirlTick += 0.25
    h.action = 'slash'
    h.actionTimer = 0.3
    h.actionDuration = 0.3
    h.comboStep = (h.comboStep + 1) % 3
    const bonusStagger = this._whirlFirstTickStagger || 0
    this._whirlFirstTickStagger = 0
    for (const mob of this.mobs.slice()) {
      if (mob.alive && dist(h.x, h.y, mob.x, mob.y) <= this._whirlRadius + mob.radius) {
        this._damageMob(mob, this._whirlMult, {
          isSkill: true,
          isSkill1: true,
          staggerDmg: SKILL_TUNING.whirlStagger + bonusStagger,
          color: this._whirlColor,
          srcX: h.x,
          srcY: h.y,
          sourceSkillId: this._whirlSkillId || 'whirl',
        })
      }
    }
  }
  if (h.whirlTimer <= 0) this._whirlVfx = null
}

// 星隕術: mouse-targeted, lands after 1 s (auto-battle aims 0.3 s late), 2 burn.
/** @this {GameEngine} */
export function _castMeteor(ctx) {
  const { skillId, skill, levelMult, mods, target, opts, chargeStaggerBonus, chargeGuaranteedCrit } = ctx
  const radius = skill.range * mods.rangeMult
  const p = this._resolveSkillAim(opts, radius, target)
  const delay = 1.0 + (opts.auto && !opts.exact ? 0.3 : 0)
  const x = clamp(p.x, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3)
  const y = clamp(p.y, WORLD_BOUNDS.minY + 3, WORLD_BOUNDS.maxY - 3)
  this.hero.action = 'nova'
  this.hero.actionTimer = 0.4
  this.hero.actionDuration = 0.4
  soundEngine.playNova()
  this.hero.aimAngle = Math.atan2(y - this.hero.y, x - this.hero.x)
  this._spawnVfx({ type: 'meteor', x, y, radius, color: skill.color, duration: delay + 0.55, delay })
  this._spawnFloatingText('☄ 星隕術！', x, y - 6, skill.color, 15, true, false)
  this._delayedEvents.push({
    delay,
    fn: () => {
      if (this.scene !== 'combat') return
      this._spawnParticles(x, y, 24, skill.color, 'spark', 26)
      this._addShake(0.55)
      soundEngine.playNova()
      for (const mob of this.mobs.slice()) {
        if (mob.alive && dist(x, y, mob.x, mob.y) <= radius + mob.radius) {
          this._damageMob(mob, skill.mult * levelMult * mods.dmgMult, {
            isSkill: true,
            staggerDmg: 22 + (chargeStaggerBonus || 0),
            color: skill.color,
            statuses: { burn: 2 },
            guaranteedCrit: Boolean(chargeGuaranteedCrit),
            srcX: x,
            srcY: y,
            sourceSkillId: skillId,
          })
        }
      }
    },
  })
  ctx.echo = { x, y, radius, mult: skill.mult, delay }
}

// 雷鏈: up to 5 targets (7 at Lv.10), per hop, 1 shock per hop.
/** @this {GameEngine} */
export function _castArcChain(ctx) {
  const { skillId, skill, lvl, levelMult, mods, target } = ctx
  const jumps = 5 + (lvl >= 10 ? 2 : 0)
  const maxFirst = skill.range * mods.rangeMult + 6
  const hopRange = 22 * mods.rangeMult
  this.hero.action = 'nova'
  this.hero.actionTimer = 0.36
  this.hero.actionDuration = 0.36
  soundEngine.playLightning()
  let first = target && target.alive && dist(this.hero.x, this.hero.y, target.x, target.y) <= maxFirst + target.radius ? target : null
  if (!first) first = this._findNearestMob(this.hero.x, this.hero.y, maxFirst)
  if (!first) return
  const hitCount = new Map()
  let curX = this.hero.x
  let curY = this.hero.y
  let last = null
  let cur = first
  for (let i = 0; i < jumps && cur; i++) {
    const fromX = curX
    const fromY = curY
    const repeat = hitCount.get(cur.id) || 0
    this._spawnVfx({
      type: 'lightning',
      chain: true,
      hop: i,
      fromX,
      fromY,
      x: cur.x,
      y: cur.y,
      x2: cur.x,
      y2: cur.y,
      from: { x: fromX, y: fromY },
      to: { x: cur.x, y: cur.y },
      points: this._buildLightningPoints(fromX, fromY, cur.x, cur.y, 6, 2.0),
      color: skill.color,
      duration: 0.34,
    })
    hitCount.set(cur.id, repeat + 1)
    curX = cur.x
    curY = cur.y
    last = cur
    this._damageMob(cur, skill.mult * levelMult * mods.dmgMult * (repeat > 0 ? 0.5 : 1), {
      isSkill: true,
      staggerDmg: 8,
      color: skill.color,
      statuses: { shock: 1 },
      srcX: fromX,
      srcY: fromY,
      sourceSkillId: skillId,
    })
    const pool = this.mobs.filter((m) => m.alive && m.id !== last.id && dist(curX, curY, m.x, m.y) <= hopRange + m.radius)
    const fresh = pool.filter((m) => !hitCount.has(m.id))
    const choices = fresh.length > 0 ? fresh : pool
    choices.sort((a, b) => dist(curX, curY, a.x, a.y) - dist(curX, curY, b.x, b.y))
    cur = choices[0] || (last.alive && this.mobs.filter((m) => m.alive).length === 1 ? last : null)
  }
  ctx.echo = { x: first.x, y: first.y, radius: 12 * mods.rangeMult, mult: skill.mult }
}

/** @this {GameEngine} */
export function _castThunderField(ctx) {
  const { skillId, skill, lvl, levelMult, mods } = ctx
  this.hero.action = 'nova'
  this.hero.actionTimer = 0.4
  this.hero.actionDuration = 0.4
  const life = 4.0 + (lvl >= 10 ? 1 : 0)
  const radius = skill.range * mods.rangeMult
  soundEngine.playLightning()
  this._addShake(0.3)
  this.zones.push({
    id: nextId('zone'),
    kind: 'thunder_field',
    x: this.hero.x,
    y: this.hero.y,
    radius,
    life,
    maxLife: life,
    color: skill.color,
    _tickTimer: 0.12,
    _dmgMult: skill.mult * levelMult * mods.dmgMult,
    _sourceSkillId: skillId,
  })
  this._spawnFloatingText('⚡ 雷暴場！', this.hero.x, this.hero.y - 5, skill.color, 15, true, false)
  ctx.echo = { x: this.hero.x, y: this.hero.y, radius: radius * 0.6, mult: skill.mult }
}

/** @this {GameEngine} */
export function _castGravityWell(ctx) {
  const { skillId, skill, levelMult, mods, target, opts } = ctx
  const p = this._resolveSkillAim(opts, skill.range, target)
  const spawn = () => {
    if (this.scene !== 'combat') return
    const count = 1 + mods.swarmExtra
    const life = Number((3.6 * mods.durMult).toFixed(2))
    soundEngine.playNova()
    this._addShake(0.34)
    for (let i = 0; i < count; i++) {
      const ox = i === 0 ? 0 : (i % 2 === 1 ? 10 : -10)
      const oy = i === 0 ? 0 : 6
      const zx = clamp(p.x + ox, WORLD_BOUNDS.minX + 6, WORLD_BOUNDS.maxX - 6)
      const zy = clamp(p.y + oy, WORLD_BOUNDS.minY + 6, WORLD_BOUNDS.maxY - 6)
      this.zones.push({
        id: nextId('zone'),
        kind: 'black_hole',
        x: zx,
        y: zy,
        radius: skill.range,
        life,
        maxLife: life,
        color: mods.hasRailgun ? '#ffd26b' : skill.color,
        taunt: mods.hasGuardianTaunt,
        tauntRadius: mods.tauntRadius,
        _railgun: mods.hasRailgun,
        _railTimer: 0.6,
        _tickTimer: 0.12,
        _dmgMult: skill.mult * levelMult * mods.dmgMult * (mods.hasRailgun ? mods.railgunScale : 1),
        _sourceSkillId: skillId,
      })
    }
    this._spawnFloatingText(count > 1 ? `◉ 雙重重力井！` : '◉ 重力井展開！', p.x, p.y - 5, '#b88aff', 15, true, false)
  }
  this.hero.action = 'summon'
  this.hero.actionTimer = 0.4
  this.hero.actionDuration = 0.4
  if (opts.auto && !opts.exact) this._delayedEvents.push({ delay: 0.3, fn: spawn })
  else spawn()
}

/** @this {GameEngine} */
export function _castSanctuary({ skill, levelMult, mods }) {
  this.hero.action = 'heal'
  this.hero.actionTimer = 0.38
  this.hero.actionDuration = 0.38
  soundEngine.playHeal()
  const life = Number((5.0 * mods.durMult).toFixed(2))
  this.zones.push({
    id: nextId('zone'),
    kind: 'sanctuary',
    x: this.hero.x,
    y: this.hero.y,
    radius: skill.range,
    life,
    maxLife: life,
    color: '#71e0a0',
    _tickTimer: 0.5,
    _healMult: levelMult * mods.powerMult,
    _powerMult: mods.powerMult,
  })
  this._spawnVfx({ type: 'heal', x: this.hero.x, y: this.hero.y, radius: skill.range, color: skill.color, duration: 0.55 })
  this._spawnParticles(this.hero.x, this.hero.y, 16, skill.color, 'cross', 16)
  this._spawnFloatingText(
    `✚ 星靈聖域展開 (+${Math.round(SKILL_TUNING.sanctuaryAtk * mods.powerMult * 100)}% 攻擊)`,
    this.hero.x,
    this.hero.y - 5,
    skill.color,
    15,
    true,
    false
  )
}

/** @this {GameEngine} */
export function _castBloodFury({ skill, mods }) {
  this.hero.action = 'heal'
  this.hero.actionTimer = 0.38
  this.hero.actionDuration = 0.38
  soundEngine.playHeal()
  const hpCost = Math.floor(this.hero.hp * 0.18)
  this.hero.hp = Math.max(1, this.hero.hp - hpCost)
  this._bloodFuryTimer = Number((6.0 * mods.durMult).toFixed(2))
  this._bloodFuryPowerMult = mods.powerMult
  this._spawnVfx({ type: 'nova', x: this.hero.x, y: this.hero.y, radius: 14, color: skill.color, duration: 0.45 })
  this._spawnParticles(this.hero.x, this.hero.y, 18, skill.color, 'spark', 20)
  this._spawnFloatingText(`🩸 血怒超載 (-${hpCost} HP / DEF -25%)`, this.hero.x, this.hero.y - 5, skill.color, 14, true, false)
}

// 反擊架式: 0.6 s stance. Cooldown drops to 3 s total if nothing was parried (see _updateParry).
/** @this {GameEngine} */
export function _castParry({ k, skillId, skill, lvl, levelMult, mods, cdFactor }) {
  const dur = 0.6 + (lvl >= 10 ? 0.15 : 0)
  this.hero.parryTimer = dur
  this._parryState = {
    slotKey: k,
    skillId,
    success: false,
    mult: skill.mult * levelMult * mods.dmgMult,
    cdFactor,
    dur,
    color: skill.color,
    burstScale: mods.burstGuardScale,
    levelMult,
    dmgMult: mods.dmgMult,
  }
  this.hero.action = 'shield'
  this.hero.actionTimer = dur
  this.hero.actionDuration = dur
  soundEngine.playShield()
  this._spawnVfx({ type: 'parry_stance', x: this.hero.x, y: this.hero.y, color: skill.color, duration: dur })
  const v = this.vfx[this.vfx.length - 1]
  this._parryVfx = v && v.type === 'parry_stance' ? v : null
}

/** @this {GameEngine} */
export function _updateParry(dt) {
  const h = this.hero
  if (!(h.parryTimer > 0)) return
  h.parryTimer = Math.max(0, h.parryTimer - dt)
  if (this._parryVfx) {
    this._parryVfx.x = h.x
    this._parryVfx.y = h.y
  }
  if (h.isDead) h.parryTimer = 0
  if (h.parryTimer <= 0) {
    const st = this._parryState
    if (st && !st.success) {
      const left = Math.max(0, 3 * st.cdFactor - st.dur)
      if (this.cooldowns[st.slotKey] > left) this.cooldowns[st.slotKey] = left
      const id = this._slotSkillId(st.slotKey)
      if (id) this.skillCooldowns[id] = this.cooldowns[st.slotKey]
    }
    if (st && st.burstScale > 0 && !h.isDead) {
      this._triggerGuardBurst(st.skillId || 'parry', h.shield, st.burstScale, st.levelMult || 1, st.dmgMult || 1)
    }
    this._parryState = null
    this._parryVfx = null
  }
}

/** @this {GameEngine} */
export function _tryParry(attackerId = null) {
  if (!(this.hero.parryTimer > 0) || this.hero.isDead) return false
  const st = this._parryState
  if (st && !st.success) {
    st.success = true
    if (this._hasPassive('perfectionist')) this._perfectTimer = PASSIVE_TUNING.perfectionistDuration
    let victim = attackerId ? this.mobs.find((m) => m.id === attackerId && m.alive) : null
    if (!victim) victim = this._findNearestMob(this.hero.x, this.hero.y, 60)
    this._gainResonance(15)
    this.hero.iFrames = Math.max(this.hero.iFrames, 0.35)
    this._hitStop(0.07)
    this._flashScreen('#ffe08a', 0.3)
    this._addShake(0.4)
    soundEngine.playPerfectDodge()
    this._spawnVfx({ type: 'parry_success', x: this.hero.x, y: this.hero.y, color: st.color, duration: 0.45 })
    this._spawnParticles(this.hero.x, this.hero.y, 16, st.color, 'spark', 24)
    this._spawnFloatingText('⛨ 格擋成功！', this.hero.x, this.hero.y - 6, st.color, 17, true, false, 'status')
    if (victim) {
      const pStats = this._computeStats()
      this._damageMob(victim, st.mult * (pStats.titanParryDmgMult || 1), {
        isSkill: true,
        staggerDmg: 40,
        color: st.color,
        applyMark: true,
        sourceSkillId: st.skillId || 'parry',
      })
    }
  }
  return true
}

// 相位分身: leaves a decoy for 4 s; mobs chase it. Explodes + 2 chill when it expires.
/** @this {GameEngine} */
export function _castDecoy({ skillId, skill, lvl, levelMult, mods }) {
  const life = 4 + (lvl >= 10 ? 1 : 0)
  this.hero.action = 'shield'
  this.hero.actionTimer = 0.3
  this.hero.actionDuration = 0.3
  this._decoyHasteTimer = 1.5
  soundEngine.playDash()
  this.decoys = [
    {
      id: nextId('decoy'),
      x: this.hero.x,
      y: this.hero.y,
      life,
      maxLife: life,
      facing: this.hero.facing,
      color: skill.color,
      radius: skill.range,
      _mult: skill.mult * levelMult * mods.dmgMult,
      _sourceSkillId: skillId,
      _burstScale: mods.burstGuardScale,
      _levelMult: levelMult,
      _dmgMult: mods.dmgMult,
    },
  ]
  this._spawnVfx({ type: 'ring', x: this.hero.x, y: this.hero.y, radius: 10, color: skill.color, duration: 0.4 })
  this._spawnParticles(this.hero.x, this.hero.y, 14, skill.color, 'diamond', 20)
  for (let i = 0; i < 3; i++) {
    this.afterimages.push({
      x: this.hero.x,
      y: this.hero.y,
      facing: this.hero.facing,
      alpha: 0.6,
      life: 0.3,
      maxLife: 0.3,
      color: skill.color,
    })
  }
  this._spawnFloatingText('❖ 相位分身', this.hero.x, this.hero.y - 5, skill.color, 14, true, false)
}

/** @this {GameEngine} */
export function _updateDecoys(dt) {
  for (let i = this.decoys.length - 1; i >= 0; i--) {
    const d = this.decoys[i]
    d.life -= dt
    if (d.life > 0) continue
    this.decoys.splice(i, 1)
    soundEngine.playNova()
    this._addShake(0.3)
    this._spawnVfx({ type: 'nova', x: d.x, y: d.y, radius: d.radius, color: d.color, duration: 0.45 })
    this._spawnParticles(d.x, d.y, 16, d.color, 'diamond', 22)
    for (const mob of this.mobs.slice()) {
      if (mob.alive && dist(d.x, d.y, mob.x, mob.y) <= d.radius + mob.radius) {
        this._damageMob(mob, d._mult, {
          isSkill: true,
          staggerDmg: 14,
          color: d.color,
          statuses: { chill: 2 },
          srcX: d.x,
          srcY: d.y,
          sourceSkillId: d._sourceSkillId || 'decoy',
        })
      }
    }
    if (d._burstScale > 0 && !this.hero.isDead) {
      this._triggerGuardBurst(d._sourceSkillId || 'decoy', this.hero.shield, d._burstScale, d._levelMult || 1, d._dmgMult || 1)
    }
  }
}

/** @this {GameEngine} */
export function castUltimate() {
  if (this._trialPaused()) return false
  soundEngine.unlock()
  if (this.scene !== 'combat') {
    this._notify('據點為安全區，請先出擊戰鬥！', '#ffd670')
    return false
  }
  const ultCost = this._ultCost()
  const coreUlt = this.coreTalent === 'resonance_core' // 共鳴核心: 60% power for every 50 resonance
  if (this.hero.isDead || this.resonance < ultCost || this.cooldowns.ult > 0) return false

  const ultStats = this._computeStats()
  this.resonance = coreUlt ? Math.max(0, this.resonance - ultCost) : 0
  const baseUltCd = coreUlt ? EXTRA_SKILLS.ult.cd * 0.5 : EXTRA_SKILLS.ult.cd
  this.cooldowns.ult = Number((baseUltCd * (ultStats.chronoUltCdMult || 1)).toFixed(2))
  if (ultStats.chronoUltBuffOnCast) this._chronoUltBuffTimer = 4.0 // 時潮覺醒 III: 終極技後 4s +20% 全傷害
  this.hero.iFrames = Math.max(this.hero.iFrames, 1.0)
  this.hero.action = 'ult'
  this.hero.actionTimer = 1.15
  this.hero.actionDuration = 1.15

  soundEngine.playUltimate()
  this._flashScreen('#ffd670', 0.4)
  this._addShake(0.85)
  this._spawnFloatingText('✴ 星穹審判 ✴', this.hero.x, this.hero.y - 7, '#ffd670', 20, true, true)

  const target = this._ensureValidTarget()
  const cx = target ? target.x : this.hero.x
  const cy = target ? target.y : this.hero.y

  this._spawnVfx({
    type: 'ultCircle',
    x: cx,
    y: cy,
    radius: 26,
    color: '#ffd670',
    duration: 1.05,
  })

  const alive = this.mobs.filter((m) => m.alive)
  for (let i = 0; i < 7; i++) {
    const m = alive.length > 0 ? alive[i % alive.length] : null
    const px = m ? m.x + (Math.random() - 0.5) * 4 : cx + (Math.random() - 0.5) * 18
    const py = m ? m.y + (Math.random() - 0.5) * 4 : cy + (Math.random() - 0.5) * 14
    this._ultStrikes.push({
      delay: i * 0.11,
      x: clamp(px, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3),
      y: clamp(py, WORLD_BOUNDS.minY + 3, WORLD_BOUNDS.maxY - 3),
      power: coreUlt ? CORE_TUNING.resonanceCorePower : 1,
    })
  }

  return true
}
