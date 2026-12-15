import { DUAL_RUNE_TUNING, SKILL_TUNING, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { shuffleCopy } from '../../rng.js'
import { dist, pointToSegmentDist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _updateDelayedEvents(dt) {
  for (let i = this._delayedEvents.length - 1; i >= 0; i--) {
    const ev = this._delayedEvents[i]
    ev.delay -= dt
    if (ev.delay <= 0) {
      this._delayedEvents.splice(i, 1)
      if (typeof ev.fn === 'function') ev.fn()
    }
  }
}

/** @this {GameEngine} */
export function _updateMeteorRain(dt) {
  const stacks = this._getBlessingStacks('meteor_rain')
  if (stacks <= 0 || this.hero.isDead || this.waveState !== 'combat') return
  this._meteorRainTimer -= dt
  if (this._meteorRainTimer <= 0) {
    this._meteorRainTimer = Math.max(1.5, 4.0 / (1 + (stacks - 1) * 0.3))
    const alive = this.mobs.filter((m) => m.alive)
    if (alive.length > 0) {
      const pick = alive[Math.floor(Math.random() * alive.length)]
      this._dropMeteorAt(pick.x, pick.y, 1.25 + (stacks - 1) * 0.35, '#ff6e94', 11)
    }
  }
}

/** @this {GameEngine} */
export function _updateUltStrikes(dt) {
  const ultBonus = 1 + this._getBlessingStacks('ult_overcharge') * 0.35
  for (let i = this._ultStrikes.length - 1; i >= 0; i--) {
    const s = this._ultStrikes[i]
    s.delay -= dt
    if (s.delay <= 0) {
      this._ultStrikes.splice(i, 1)
      this._spawnVfx({
        type: 'pillar',
        x: s.x,
        y: s.y,
        radius: 9.5,
        color: '#ffd670',
        duration: 0.45,
      })
      this._spawnParticles(s.x, s.y, 12, '#ffd670', 'spark', 20)
      this._addShake(0.35)
      for (const mob of this.mobs) {
        if (mob.alive && dist(s.x, s.y, mob.x, mob.y) <= 10.5 + mob.radius) {
          this._damageMob(mob, SKILL_TUNING.ultStrikeMult * ultBonus * (s.power ?? 1), { isSkill: true, staggerDmg: SKILL_TUNING.ultStrikeStagger, color: '#ffd670', isUlt: true, srcX: s.x, srcY: s.y })
        }
      }
    }
  }
}

/** @this {GameEngine} */
export function _updateZones(dt) {
  for (let i = this.zones.length - 1; i >= 0; i--) {
    const z = this.zones[i]
    z.life -= dt

    if (z.kind === 'black_hole') {
      for (const mob of this.mobs) {
        if (!mob.alive) continue
        if (this._getAffinityMods(mob).noPull) continue
        const d = dist(z.x, z.y, mob.x, mob.y)
        if (d <= z.radius + mob.radius && d > 1.8) {
          const pullStrength = mob.kind === 'boss' ? 4.5 : 13.5
          const ang = Math.atan2(z.y - mob.y, z.x - mob.x)
          mob.x = clamp(mob.x + Math.cos(ang) * pullStrength * dt, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
          mob.y = clamp(mob.y + Math.sin(ang) * pullStrength * dt, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
        }
      }
      z._tickTimer -= dt
      z._chillTimer = (z._chillTimer ?? 1.0) - dt
      const chillNow = z._chillTimer <= 0
      if (chillNow) z._chillTimer += 1.0
      if (z._tickTimer <= 0) {
        z._tickTimer = 0.5
        this._spawnVfx({ type: 'ring', x: z.x, y: z.y, radius: z.radius * 0.7, color: '#9d66ff', duration: 0.3 })
        for (const mob of this.mobs.slice()) {
          if (mob.alive && dist(z.x, z.y, mob.x, mob.y) <= z.radius + mob.radius) {
            this._damageMob(mob, z._dmgMult || 0.62, {
              isSkill: true,
              isProc: true,
              staggerDmg: 8,
              color: '#9d66ff',
              sourceSkillId: z._sourceSkillId || 'gravity_well',
            })
          }
        }
      }
      if (z._railgun) {
        z._railTimer = (z._railTimer ?? 1.5) - dt
        if (z._railTimer <= 0) {
          z._railTimer = DUAL_RUNE_TUNING.railgunInterval
          const nearest = this._findNearestMob(z.x, z.y, 60)
          if (nearest) {
            const ang = Math.atan2(nearest.y - z.y, nearest.x - z.x)
            const x2 = z.x + Math.cos(ang) * 72
            const y2 = z.y + Math.sin(ang) * 72
            this._spawnVfx({ type: 'beam', x: z.x, y: z.y, x2, y2, radius: 5, color: '#ffd26b', duration: 0.3 })
            soundEngine.playLightning()
            for (const mob of this.mobs.slice()) {
              if (mob.alive && pointToSegmentDist(mob.x, mob.y, z.x, z.y, x2, y2) <= 3.6 + mob.radius) {
                this._damageMob(mob, (z._dmgMult || 0.62) * 1.6, {
                  isSkill: true,
                  isSummon: true,
                  staggerDmg: 10,
                  color: '#ffd26b',
                  sourceSkillId: z._sourceSkillId || 'gravity_well',
                })
              }
            }
          }
        }
      }
      // 黑洞奇點: 1 層「凍結」 per second to everything inside
      if (chillNow) {
        for (const mob of this.mobs.slice()) {
          if (mob.alive && dist(z.x, z.y, mob.x, mob.y) <= z.radius + mob.radius) {
            this._applyStatus(mob, 'chill', 1)
          }
        }
      }
    } else if (z.kind === 'thunder_field') {
      z._tickTimer -= dt
      if (z._tickTimer <= 0) {
        z._tickTimer = 0.65
        const inside = this.mobs.filter((m) => m.alive && dist(z.x, z.y, m.x, m.y) <= z.radius + m.radius)
        const targets = shuffleCopy(inside).slice(0, 3)
        if (targets.length > 0) {
          soundEngine.playLightning()
          for (const mob of targets) {
            const skyX = mob.x + (Math.random() - 0.5) * 5
            const skyY = Math.max(2, mob.y - 24)
            const pts = this._buildLightningPoints(skyX, skyY, mob.x, mob.y, 7, 2.5)
            this._spawnVfx({
              type: 'lightning',
              x: skyX,
              y: skyY,
              x2: mob.x,
              y2: mob.y,
              points: pts,
              color: '#66e4ff',
              duration: 0.3,
            })
            this._damageMob(mob, z._dmgMult || 0.92, {
              isSkill: true,
              isProc: true,
              staggerDmg: 0, // Trade-off: Thunder Field has no stagger burst
              color: '#66e4ff',
              bonusCritChance: 22,
              statuses: { shock: 1 },
              sourceSkillId: z._sourceSkillId || 'thunder_field',
            })
          }
        }
      }
    } else if (z.kind === 'sanctuary') {
      z._tickTimer -= dt
      if (z._tickTimer <= 0 && !this.hero.isDead) {
        z._tickTimer = 0.5
        if (dist(this.hero.x, this.hero.y, z.x, z.y) <= z.radius) {
          const healAmt = Math.max(1, Math.round(this.hero.maxHp * 0.03 * (z._healMult || 1))) // 6% maxHp/sec
          if (this.hero.hp < this.hero.maxHp) {
            this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
            this._spawnFloatingText(`+${healAmt}`, this.hero.x, this.hero.y - 4.5, '#71e0a0', 12, false, false, 'heal')
          }
        }
      }
    }

    if (z.life <= 0) {
      this.zones.splice(i, 1)
      if (z.kind === 'dash_bomb') {
        soundEngine.playNova()
        this._addShake(0.4)
        this._spawnVfx({ type: 'nova', x: z.x, y: z.y, radius: z.radius, color: '#72ebff', duration: 0.44 })
        this._spawnParticles(z.x, z.y, 18, '#72ebff', 'diamond', 22)
        for (const mob of this.mobs) {
          if (mob.alive && dist(z.x, z.y, mob.x, mob.y) <= z.radius + mob.radius) {
            this._damageMob(mob, 1.45, {
              isSkill: true,
              isProc: true,
              staggerDmg: 28,
              color: '#72ebff',
              statuses: { chill: 3 },
            })
          }
        }
      }
    }
  }
}
