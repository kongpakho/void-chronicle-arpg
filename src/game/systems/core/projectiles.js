import { MOB_ATTACKS, clamp } from '../../constants.js'
import { nextId, dist, pointInTelegraph } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _updateTelegraphs(dt) {
  // Snapshot: resolving a telegraph can cancel others (parry counters / stagger breaks filter the array)
  const pending = this.telegraphs.slice().reverse()
  for (const t of pending) {
    const i = this.telegraphs.indexOf(t)
    if (i < 0) continue
    t.elapsed += dt
    if (t.elapsed < t.duration) continue

    this.telegraphs.splice(i, 1)

    const owner = t.ownerId ? this.mobs.find((m) => m.id === t.ownerId && m.alive) : null
    if (t.ownerId && !owner && t._kind !== 'storm') continue // owner died mid-windup: attack cancelled
    if (owner) {
      owner.windupTimer = 0
      owner.attackAnim = owner.kind === 'boss' ? 0.52 : 0.42
      owner.attackDuration = owner.attackAnim
      owner.animState = 'attack'
    }

    const hitHero = !t.noDamage && pointInTelegraph(t, this.hero.x, this.hero.y)

    if (t.shape === 'safezone') {
      this._spawnVfx({ type: 'nova', x: t.x, y: t.y, radius: t.radius, color: '#52f0ff', duration: 0.5 })
      this._flashScreen('#4fc3ff', 0.34)
      if (!hitHero) {
        this._gainResonance(12)
        this._spawnFloatingText('✦ 安全區庇護！+12 共鳴', this.hero.x, this.hero.y - 5, '#52f0ff', 15, true, false, 'status')
      }
    } else if (t._kind === 'volley') {
      this._fireBossVolley(owner, t._volley)
    } else if (t._kind === 'archerAim') {
      if (owner) {
        const A = MOB_ATTACKS.archer
        for (let k = 0; k < A.shots; k++) {
          const a = t.angle + (k - (A.shots - 1) / 2) * A.spread
          this.projectiles.push({
            id: nextId('proj'),
            x: owner.x,
            y: owner.y,
            prevX: owner.x,
            prevY: owner.y,
            vx: Math.cos(a) * A.projSpeed,
            vy: Math.sin(a) * A.projSpeed,
            color: owner.color,
            size: 2.2,
            friendly: false,
            trail: [],
            kind: 'arrow',
            _src: this._damageSource(owner, 'archerAim'),
            _dmg: owner._baseAtk * A.dmg,
            _life: A.projLife,
          })
        }
      }
    } else if (t.shape === 'circle') {
      this._spawnVfx({ type: t.eclipse ? 'meteor' : 'nova', x: t.x, y: t.y, radius: t.radius, color: t.color, duration: 0.42 })
      this._spawnParticles(t.x, t.y, t._kind === 'deathBurst' ? 8 : 14, t.color, 'spark', 20)
    } else if (t.shape === 'cone') {
      this._spawnVfx({ type: 'slash', x: t.x, y: t.y, angle: t.angle, radius: t.radius, color: t.color, duration: 0.26 })
    } else if (t.shape === 'line') {
      if (t._kind === 'chargerRush' && owner) {
        for (let k = 0; k < 4; k++) {
          const f = k / 4
          this.afterimages.push({
            x: t.x + (t.x2 - t.x) * f,
            y: t.y + (t.y2 - t.y) * f,
            facing: owner.facing,
            alpha: 0.55 - k * 0.1,
            life: 0.3,
            maxLife: 0.3,
            color: owner.color,
            mobId: owner.id,
          })
        }
        owner.x = t.x2
        owner.y = t.y2
        const C = MOB_ATTACKS.charger
        owner.staggeredTimer = C.stunOnWall
        owner.staggered = true
        owner._staggerDmgMult = C.stunDmgTaken
        owner._punishCounted = false
        owner._atkCd = Math.max(owner._atkCd, C.stunOnWall + 0.8)
        this._addShake(0.4)
        this._spawnVfx({ type: 'ring', x: t.x2, y: t.y2, radius: 9, color: '#ffb36b', duration: 0.45 })
        this._spawnParticles(t.x2, t.y2, 16, '#ffb36b', 'spark', 22)
        this._spawnFloatingText('撞牆暈眩！必定暴擊・傷害 +50%', owner.x, owner.y - owner.radius - 3, '#ffd36b', 14, true, false, 'status')
      } else if (t._kind === 'houndDash' && owner) {
        // The hound lunges along its line; a miss leaves it staggered and vulnerable
        for (let k = 0; k < 3; k++) {
          const f = k / 3
          this.afterimages.push({
            x: t.x + (t.x2 - t.x) * f,
            y: t.y + (t.y2 - t.y) * f,
            facing: owner.facing,
            alpha: 0.5 - k * 0.12,
            life: 0.25,
            maxLife: 0.25,
            color: owner.color,
            mobId: owner.id,
          })
        }
        owner.x = t.x2
        owner.y = t.y2
        if (!hitHero) {
          owner.staggeredTimer = MOB_ATTACKS.hound.staggerOnMiss
          owner.staggered = true
          owner._atkCd = Math.max(owner._atkCd, MOB_ATTACKS.hound.staggerOnMiss + 0.4)
          this._spawnFloatingText('踉蹌！', owner.x, owner.y - owner.radius - 3, '#9ff3ff', 13, false, false, 'status')
        }
      } else {
        this._spawnVfx({
          type: 'beam',
          x: t.x,
          y: t.y,
          x2: t.x2,
          y2: t.y2,
          radius: t.width || 7.5,
          color: t.color,
          duration: 0.38,
        })
      }
    } else if (t.shape === 'ring') {
      this._spawnVfx({ type: 'ring', x: t.x, y: t.y, radius: t.radius, color: t.color, duration: 0.45 })
    }

    if (t._kind === 'bomberBlast') this._resolveBomberBlast(t, owner)
    if (t._envMobPct) this._hazardHitMobs(t)
    if (t._podId) this.hazards = this.hazards.filter((hz) => hz.id !== t._podId)

    if (!t.noDamage) this._addShake(t._kind === 'bite' || t._kind === 'deathBurst' ? 0.14 : 0.32)
    if (hitHero) {
      // 反擊架式: a telegraph landing during the stance is cancelled and countered
      if (!this._tryParry(t.ownerId || null)) {
        this._lastResolvedKind = t._kind
        this._damageHero(t._dmg || 35, this._damageSource(owner, t._kind))
      }
    }
  }
}

/** @this {GameEngine} */
export function _updateProjectiles(dt) {
  for (let i = this.projectiles.length - 1; i >= 0; i--) {
    const p = this.projectiles[i]
    p._life -= dt
    if (p._life <= 0) {
      this.projectiles.splice(i, 1)
      continue
    }

    p.prevX = p.x
    p.prevY = p.y
    p.trail.unshift({ x: p.x, y: p.y })
    if (p.trail.length > 6) p.trail.length = 6

    if (p.friendly && p._targetId && !p.piercing) {
      const target = this.mobs.find((m) => m.id === p._targetId && m.alive)
      if (target) {
        const ang = Math.atan2(target.y - p.y, target.x - p.x)
        const spd = Math.hypot(p.vx, p.vy)
        p.vx = Math.cos(ang) * spd
        p.vy = Math.sin(ang) * spd
      }
    }

    if (!p.friendly && p.homing && !this.hero.isDead) {
      const curAng = Math.atan2(p.vy, p.vx)
      const targetAng = Math.atan2(this.hero.y - p.y, this.hero.x - p.x)
      const diff = Math.atan2(Math.sin(targetAng - curAng), Math.cos(targetAng - curAng))
      const nextAng = curAng + clamp(diff, -1.6 * dt, 1.6 * dt)
      const spd = Math.hypot(p.vx, p.vy)
      p.vx = Math.cos(nextAng) * spd
      p.vy = Math.sin(nextAng) * spd
    }

    if (!p.friendly && p._spiralTurn) {
      const curAng = Math.atan2(p.vy, p.vx) + p._spiralTurn * dt
      const spd = Math.hypot(p.vx, p.vy)
      p.vx = Math.cos(curAng) * spd
      p.vy = Math.sin(curAng) * spd
    }

    p.x += p.vx * dt
    p.y += p.vy * dt

    if (p.friendly) {
      if (p.piercing) {
        const hitList = p._hitIds || (p._hitIds = [])
        for (const mob of this.mobs) {
          if (!mob.alive || hitList.includes(mob.id)) continue
          if (dist(p.x, p.y, mob.x, mob.y) <= mob.radius + (p.size || 2.5)) {
            hitList.push(mob.id)
            this._damageMob(mob, p._mult || 1.0, {
              isSkill: true,
              isSkill1: Boolean(p._isSkill1),
              isSummon: Boolean(p._isSummon),
              staggerDmg: p._stagger || 10,
              color: p.color,
              applyMark: Boolean(p._applyMark),
              srcX: p.prevX,
              srcY: p.prevY,
              sourceSkillId: p._sourceSkillId || null,
            })
          }
        }
      } else {
        let hit = null
        for (const mob of this.mobs) {
          if (mob.alive && dist(p.x, p.y, mob.x, mob.y) <= mob.radius + 1.6) {
            hit = mob
            break
          }
        }
        if (hit) {
          this._damageMob(hit, p._mult || 0.55, {
            isSkill: true,
            isSummon: Boolean(p._isSummon),
            staggerDmg: p._stagger || 5,
            color: p.color,
            srcX: p.prevX,
            srcY: p.prevY,
            sourceSkillId: p._sourceSkillId || null,
          })
          this.projectiles.splice(i, 1)
        }
      }
    } else if (!this.hero.isDead && dist(p.x, p.y, this.hero.x, this.hero.y) <= 3.2) {
      if (!this._tryParry(null)) this._damageHero(p._dmg || 20, p._src || { attack: p.kind === 'arrow' ? 'archerAim' : 'projectile' })
      this.projectiles.splice(i, 1)
    }
  }
}
