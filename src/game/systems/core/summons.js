import { DUAL_RUNE_TUNING, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { nextId, dist, pointToSegmentDist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _updateSentinels(dt) {
  const overdrive = this._hasAspect('sentinel_overdrive')
  const dmgBoost = overdrive ? 1.28 : 1.0
  const rateMult = overdrive ? 1.25 : 1.0

  for (let i = this.sentinels.length - 1; i >= 0; i--) {
    const s = this.sentinels[i]
    s.life -= dt
    if (s.life <= 0) {
      this.sentinels.splice(i, 1)
      continue
    }
    if (s.fireFlash > 0) s.fireFlash = Math.max(0, s.fireFlash - dt)

    s.angle += dt * 1.9
    const desiredX = clamp(this.hero.x + Math.cos(s.angle) * 7.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
    const desiredY = clamp(this.hero.y + Math.sin(s.angle) * 6.2, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
    s.x += (desiredX - s.x) * Math.min(1, dt * 8)
    s.y += (desiredY - s.y) * Math.min(1, dt * 8)

    s._fireTimer -= dt
    if (s._fireTimer <= 0) {
      const nearest = this._findNearestMob(s.x, s.y, s.mode === 'railgun' ? 60 : 38)
      if (nearest) {
        const ang = Math.atan2(nearest.y - s.y, nearest.x - s.x)
        s.aimAngle = ang
        s.fireFlash = 0.24

        if (s.mode === 'railgun') {
          // Trade-off: slower 1.5s interval, full-line piercing beam
          s._fireTimer = 1.5 / rateMult
          const beamLen = 78
          const x2 = s.x + Math.cos(ang) * beamLen
          const y2 = s.y + Math.sin(ang) * beamLen
          this._spawnVfx({
            type: 'beam',
            x: s.x,
            y: s.y,
            x2,
            y2,
            radius: 5.5,
            color: '#ffd26b',
            duration: 0.34,
          })
          soundEngine.playLightning()
          for (const mob of this.mobs) {
            if (mob.alive && pointToSegmentDist(mob.x, mob.y, s.x, s.y, x2, y2) <= 3.6 + mob.radius) {
              this._damageMob(mob, (s._dmgMult || 0.55) * 1.55 * dmgBoost, {
                isSkill: true,
                isSummon: true,
                staggerDmg: 12,
                color: '#ffd26b',
                sourceSkillId: s._sourceSkillId || 'summon',
              })
            }
          }
        } else {
          s._fireTimer = 0.7 / rateMult
          const spd = 48
          this.projectiles.push({
            id: nextId('proj'),
            x: s.x,
            y: s.y,
            prevX: s.x,
            prevY: s.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            color: '#ff7a95',
            size: 2.2,
            friendly: true,
            trail: [],
            _targetId: nearest.id,
            _mult: (s._dmgMult || 0.55) * dmgBoost,
            _stagger: 5,
            _isSummon: true,
            _sourceSkillId: s._sourceSkillId || 'summon',
            _life: 1.5,
          })
        }
      } else {
        s._fireTimer = 0.25
      }
    }
  }
}

/** @this {GameEngine} */
export function _updateOrbitBlades(dt) {
  const overdrive = this._hasAspect('sentinel_overdrive')
  const dmgBoost = overdrive ? 1.28 : 1.0
  const spinSpeed = overdrive ? 5.4 : 4.2
  const hitCd = overdrive ? 0.3 : 0.4

  for (let i = this.orbitBlades.length - 1; i >= 0; i--) {
    const b = this.orbitBlades[i]
    b.life -= dt
    if (b.life <= 0) {
      this.orbitBlades.splice(i, 1)
      continue
    }

    b.angle += dt * spinSpeed
    const r = b.radius || 9.5
    b.x = clamp(this.hero.x + Math.cos(b.angle) * r, WORLD_BOUNDS.minX + 1, WORLD_BOUNDS.maxX - 1)
    b.y = clamp(this.hero.y + Math.sin(b.angle) * r, WORLD_BOUNDS.minY + 1, WORLD_BOUNDS.maxY - 1)

    for (const mid of Object.keys(b._hitCooldowns)) {
      b._hitCooldowns[mid] -= dt
      if (b._hitCooldowns[mid] <= 0) delete b._hitCooldowns[mid]
    }

    for (const mob of this.mobs) {
      if (!mob.alive || b._hitCooldowns[mob.id]) continue
      if (dist(b.x, b.y, mob.x, mob.y) <= mob.radius + 2.6) {
        b._hitCooldowns[mob.id] = hitCd
        this._spawnParticles(mob.x, mob.y, 5, '#7bf0ff', 'spark', 15)
        this._damageMob(mob, (b._dmgMult || 0.65) * dmgBoost, {
          isSkill: true,
          isSummon: true,
          staggerDmg: 10,
          color: b.color || '#7bf0ff',
          sourceSkillId: b._sourceSkillId || 'blade_orbit',
        })
      }
    }
    if (b._railgun) {
      b._railTimer = (b._railTimer ?? 1.5) - dt
      if (b._railTimer <= 0) {
        b._railTimer = DUAL_RUNE_TUNING.railgunInterval
        const nearest = this._findNearestMob(b.x, b.y, 55)
        if (nearest) {
          const ang = Math.atan2(nearest.y - b.y, nearest.x - b.x)
          const x2 = b.x + Math.cos(ang) * 68
          const y2 = b.y + Math.sin(ang) * 68
          this._spawnVfx({ type: 'beam', x: b.x, y: b.y, x2, y2, radius: 4.5, color: '#ffd26b', duration: 0.28 })
          soundEngine.playLightning()
          for (const mob of this.mobs.slice()) {
            if (mob.alive && pointToSegmentDist(mob.x, mob.y, b.x, b.y, x2, y2) <= 3.4 + mob.radius) {
              this._damageMob(mob, (b._dmgMult || 0.65) * 1.35 * dmgBoost, {
                isSkill: true,
                isSummon: true,
                staggerDmg: 9,
                color: '#ffd26b',
                sourceSkillId: b._sourceSkillId || 'blade_orbit',
              })
            }
          }
        }
      }
    }
  }
}
