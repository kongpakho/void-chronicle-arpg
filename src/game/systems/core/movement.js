import { HUB_STATIONS, AI_STRATEGY_PRESET_MAP, MOB_ATTACKS, SKILL_TUNING, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { MAX_PARTICLES, nextId, dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _updateHeroAnimState() {
  const h = this.hero
  const busy = h.actionTimer > 0 && ['attack', 'slash', 'nova', 'ult', 'summon', 'heal', 'shield'].includes(h.action)
  if (h.isDead) h.animState = 'hurt'
  else if (busy) h.animState = 'attack'
  else if (h.hurtTimer > 0) h.animState = 'hurt'
  else if (Math.hypot(h.vx || 0, h.vy || 0) > 0.5 || h.dashTimer > 0) h.animState = 'move'
  else h.animState = 'idle'
}

/** @this {GameEngine} */
export function _updateCamera(dtReal) {
  if (this.scene === 'hub') {
    this.camera.x = this.camera.y = 50
    return
  }
  const targetCamX = clamp(this.hero.x, 42, 58)
  const targetCamY = clamp(this.hero.y, 42, 58)
  const lerpAmt = 1 - Math.exp(-7.5 * dtReal)
  this.camera.x = clamp(this.camera.x + (targetCamX - this.camera.x) * lerpAmt, 42, 58)
  this.camera.y = clamp(this.camera.y + (targetCamY - this.camera.y) * lerpAmt, 42, 58)
}

/** @this {GameEngine} */
export function _updateHeroHub(dt) {
  const baseSpeed = 24
  let vx = 0
  let vy = 0
  const kx = (this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)
  const ky = (this.keys.s || this.keys.arrowdown ? 1 : 0) - (this.keys.w || this.keys.arrowup ? 1 : 0)
  const ax = this._analogMove?.x || 0
  const ay = this._analogMove?.y || 0

  if (kx !== 0 || ky !== 0) {
    const len = Math.hypot(kx, ky)
    vx = (kx / len) * baseSpeed
    vy = (ky / len) * baseSpeed
    this.moveMarker = null
  } else if (ax !== 0 || ay !== 0) {
    vx = ax * baseSpeed
    vy = ay * baseSpeed
    this.moveMarker = null
  } else if (this.moveMarker) {
    this.moveMarker.life -= dt
    const dx = this.moveMarker.x - this.hero.x
    const dy = this.moveMarker.y - this.hero.y
    const d = Math.hypot(dx, dy)
    if (d <= 1.2 || this.moveMarker.life <= 0) {
      this.moveMarker = null
    } else {
      vx = (dx / d) * baseSpeed
      vy = (dy / d) * baseSpeed
    }
  }

  this.hero.vx = vx
  this.hero.vy = vy
  if (vx !== 0 || vy !== 0) {
    this.hero.x = clamp(this.hero.x + vx * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
    this.hero.y = clamp(this.hero.y + vy * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
    this._boundHub()
    this.hero.stridePhase += dt * 11
    if (Math.abs(vx) > 0.5) this.hero.facing = vx >= 0 ? 'right' : 'left'
    this.hero.aimAngle = Math.atan2(vy, vx)
    this.hero.action = 'move'
  } else if (this.hero.action === 'move' && this.hero.actionTimer <= 0) {
    this.hero.action = 'idle'
  }

  this.hero.cloakTrail.unshift({ x: this.hero.x, y: this.hero.y })
  if (this.hero.cloakTrail.length > 8) this.hero.cloakTrail.length = 8
}

/** @this {GameEngine} */
export function _updateHeroCombat(dt) {
  this._updateManualTech(dt)

  if (this.hero.isDead) {
    if (this.stageModeId !== 'explore') return
    this._reviveTimer -= dt
    if (this._reviveTimer <= 0) {
      this.revive()
    }
    return
  }

  if (this._vortexPull) {
    this._vortexPull.timer -= dt
    if (this._vortexPull.timer <= 0) {
      this._vortexPull = null
    } else if (this.hero.iFrames <= 0) {
      const d = dist(this.hero.x, this.hero.y, this._vortexPull.x, this._vortexPull.y)
      if (d > 2.5) {
        const ang = Math.atan2(this._vortexPull.y - this.hero.y, this._vortexPull.x - this.hero.x)
        this.hero.x = clamp(this.hero.x + Math.cos(ang) * this._vortexPull.strength * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
        this.hero.y = clamp(this.hero.y + Math.sin(ang) * this._vortexPull.strength * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
      }
    }
  }

  const stats = this._computeStats()
  const baseSpeed = 23.5 * stats.moveSpeedMult
  let vx = 0
  let vy = 0
  let manualMove = false

  const kx = (this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)
  const ky = (this.keys.s || this.keys.arrowdown ? 1 : 0) - (this.keys.w || this.keys.arrowup ? 1 : 0)
  const ax = this._analogMove?.x || 0
  const ay = this._analogMove?.y || 0

  if (kx !== 0 || ky !== 0) {
    const len = Math.hypot(kx, ky)
    vx = (kx / len) * baseSpeed
    vy = (ky / len) * baseSpeed
    manualMove = true
  } else if (ax !== 0 || ay !== 0) {
    vx = ax * baseSpeed
    vy = ay * baseSpeed
    manualMove = true
    this.moveMarker = null
  } else if (this.moveMarker) {
    this.moveMarker.life -= dt
    const dx = this.moveMarker.x - this.hero.x
    const dy = this.moveMarker.y - this.hero.y
    const d = Math.hypot(dx, dy)
    if (d <= 1.2 || this.moveMarker.life <= 0) {
      this.moveMarker = null
    } else {
      vx = (dx / d) * baseSpeed
      vy = (dy / d) * baseSpeed
      manualMove = true
    }
  }

  const target = this._ensureValidTarget()
  const autoOn = !manualMove && this._autoActive() && this.waveState === 'combat'
  const expert = this._autoPlayStyle === 'expert'
  let threat = autoOn ? this._telegraphThreateningHero(expert ? 1.2 : 0.6) : null
  if (threat && expert) {
    if (!(threat.id in this._expertRolls)) this._expertRolls[threat.id] = Math.random() < this._expertSkill
    if (!this._expertRolls[threat.id]) threat = null // a missed read: stays in and takes the hit
  }
  if (threat && autoOn && !threat.noDamage && this._autoParryPlanned(threat)) threat = null // holds ground for the parry
  if (threat) {
    this._autoTelegraphTime += dt
  } else {
    this._autoTelegraphTime = 0
  }
  if (autoOn) {
    const safeZoneTel = this.telegraphs.find((t) => t.shape === 'safezone')
    if (safeZoneTel && dist(this.hero.x, this.hero.y, safeZoneTel.x, safeZoneTel.y) > safeZoneTel.radius - 1.5) {
      const ang = Math.atan2(safeZoneTel.y - this.hero.y, safeZoneTel.x - this.hero.x)
      vx = Math.cos(ang) * baseSpeed
      vy = Math.sin(ang) * baseSpeed
    } else if (threat && expert && this.cooldowns.dash <= 0 && threat.duration - threat.elapsed <= 0.3) {
      // Test-only stand-in for good manual play: dodge late inside the telegraph (perfect dodge)
      this.dash({ dir: this._escapeDirection(threat) })
    } else if (threat && (expert || this._autoTelegraphTime >= MOB_ATTACKS.autoReaction)) {
      // AFK auto-battle: notices late, walks out, sometimes dashes at the last moment
      const esc = this._escapeDirection(threat)
      vx = esc.dx * baseSpeed
      vy = esc.dy * baseSpeed
      const remaining = threat.duration - threat.elapsed
      if (!expert && remaining < 0.18 && this.cooldowns.dash <= 0 && this._autoDashRolled !== threat.id) {
        this._autoDashRolled = threat.id
        if (Math.random() < MOB_ATTACKS.autoDashChance) this.dash({ noPerfect: true, noCancel: true, dir: esc })
      }
    } else if (this.chests.length > 0 && (!target || this.stageModeId === 'treasure')) {
      const ch = this.chests[0]
      const ang = Math.atan2(ch.y - this.hero.y, ch.x - this.hero.x)
      vx = Math.cos(ang) * baseSpeed * 0.96
      vy = Math.sin(ang) * baseSpeed * 0.96
    } else if (target) {
      const d = dist(this.hero.x, this.hero.y, target.x, target.y)
      const stratPreset = !expert ? AI_STRATEGY_PRESET_MAP[this.aiStrategy?.preset] : null
      const retreatPct = stratPreset ? stratPreset.retreatHpPct || 0 : 0
      const hpPct = this.hero.maxHp > 0 ? this.hero.hp / this.hero.maxHp : 1
      if (retreatPct > 0 && hpPct < retreatPct && d < 15) {
        const awayAng = Math.atan2(this.hero.y - target.y, this.hero.x - target.x)
        vx = Math.cos(awayAng) * baseSpeed * 0.92
        vy = Math.sin(awayAng) * baseSpeed * 0.92
      } else if (d > 10.5) {
        const ang = Math.atan2(target.y - this.hero.y, target.x - this.hero.x)
        vx = Math.cos(ang) * baseSpeed * 0.92
        vy = Math.sin(ang) * baseSpeed * 0.92
      }
    }
  }

  this.hero.vx = vx
  this.hero.vy = vy
  if (vx !== 0 || vy !== 0) {
    this.hero.x = clamp(this.hero.x + vx * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
    this.hero.y = clamp(this.hero.y + vy * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
    const moveSpd = Math.hypot(vx, vy)
    this.hero.stridePhase += dt * (9.5 + moveSpd * 0.14)
    this.hero._footstepTimer -= dt
    if (this.hero._footstepTimer <= 0) {
      this.hero._footstepTimer = 0.21
      if (this.settings.effects) {
        this.particles.push({
          x: this.hero.x - (vx / Math.max(1, moveSpd)) * 1.4,
          y: this.hero.y + 0.8,
          vx: -vx * 0.14 + (Math.random() - 0.5) * 4,
          vy: -vy * 0.14 - 2.5,
          size: 2.2 + Math.random() * 1.4,
          color: this.hero.speedBoostTimer > 0 ? '#72f0ff' : '#a994ff',
          alpha: 0.65,
          life: 0.28,
          maxLife: 0.28,
          shape: 'dot',
        })
        if (this.particles.length > MAX_PARTICLES) this.particles.shift()
      }
    }
    if (Math.abs(vx) > 0.5) this.hero.facing = vx >= 0 ? 'right' : 'left'
    if (this.hero.action === 'idle') this.hero.action = 'move'
  } else if (this.hero.action === 'move' && this.hero.actionTimer <= 0) {
    this.hero.action = 'idle'
  }

  this.hero.cloakTrail.unshift({ x: this.hero.x, y: this.hero.y })
  if (this.hero.cloakTrail.length > 8) this.hero.cloakTrail.length = 8

  // Basic attacks
  this._basicAtkTimer = Math.max(0, this._basicAtkTimer - dt)
  if (target && !manualMove && (autoOn || !(this.duel.held || this.duel.padHeld)) && this.duel.guard <= 0 && this.waveState === 'combat') {
    const d = dist(this.hero.x, this.hero.y, target.x, target.y)
    this.hero.aimAngle = Math.atan2(target.y - this.hero.y, target.x - this.hero.x)
    this.hero.facing = target.x >= this.hero.x ? 'right' : 'left'

    if (d <= 14.5 + target.radius && this._basicAtkTimer <= 0) {
      const chronoAtkMult = this._chronoTimer > 0 ? 1.4 : 1.0
      const anomalyAtkMult = this.anomalyId === 'hyper_gravity' ? 1.2 : 1.0
      const cd = 0.6 / ((1 + stats.haste / 100) * chronoAtkMult * anomalyAtkMult)
      this._basicAtkTimer = cd
      this.hero.action = 'attack'
      this.hero.actionTimer = 0.34
      this.hero.actionDuration = 0.34
      this.hero.comboStep = (this.hero.comboStep + 1) % 3
      this._basicAtkCount += 1
      soundEngine.playSlash(this.hero.comboStep)
      const slashColors = ['#f7d58b', '#7beeff', '#d49cff']
      this._spawnVfx({
        type: 'slash',
        x: this.hero.x,
        y: this.hero.y,
        angle: this.hero.aimAngle,
        radius: this.hero.comboStep === 2 ? 16.5 : 13.5,
        color: slashColors[this.hero.comboStep] || '#f7d58b',
        duration: 0.28,
      })
      this._gainResonance(SKILL_TUNING.basicResonance)
      this._damageMob(target, SKILL_TUNING.basicMultBase + this.hero.comboStep * SKILL_TUNING.basicMultStep, {
        isBasic: true,
        staggerDmg: 8,
        color: slashColors[this.hero.comboStep] || '#f7d58b',
      })

      this._triggerSwordAura()
    }
  }

  // Assisted Auto-Skills inside combat (when toggled on)
  if (autoOn && this.hero.parryTimer <= 0) this._autoParry()
  if (this._autoActive() && target && this.waveState === 'combat') {
    this._autoSkillTimer -= dt
    if (this._autoSkillTimer <= 0) {
      this._autoSkillTimer = 0.38
      this._autoCastSkills(target, expert)
    }
  }
}

/** @this {GameEngine} */
export function _triggerSwordAura() {
  // Sword Aura Blessing: every 3rd basic attack fires piercing golden wave
  const swordAuraStacks = this._getBlessingStacks('sword_aura')
  if (swordAuraStacks > 0 && this._basicAtkCount % 3 === 0) {
    this.projectiles.push({
      id: nextId('proj'),
      x: this.hero.x,
      y: this.hero.y,
      prevX: this.hero.x,
      prevY: this.hero.y,
      vx: Math.cos(this.hero.aimAngle) * 48,
      vy: Math.sin(this.hero.aimAngle) * 48,
      angle: this.hero.aimAngle,
      color: '#f4b860',
      size: 3.6,
      friendly: true,
      piercing: true,
      kind: 'crescent',
      trail: [],
      _hitIds: [],
      _mult: 1.05 + (swordAuraStacks - 1) * 0.35,
      _stagger: 9,
      _life: 1.15,
    })
  }
}

/** @this {GameEngine} */
export function _boundHub() {
  if (this.scene !== 'hub') return
  for (const station of HUB_STATIONS) {
    const dx = this.hero.x - station.x, dy = this.hero.y - station.y
    const d = Math.hypot(dx, dy)
    const clearance = station.radius - .5
    if (d >= clearance) continue
    this.hero.x = station.x + (d > .001 ? dx / d : 0) * clearance
    this.hero.y = station.y + (d > .001 ? dy / d : 1) * clearance
    this.moveMarker = null
  }
  const dx = this.hero.x - 50, dy = this.hero.y - 52
  const d = Math.hypot(dx, dy)
  if (d > 40) {
    this.hero.x = 50 + 40 * dx / d
    this.hero.y = 52 + 40 * dy / d
    this.moveMarker = null
  }
}
