import { MOB_ATTACKS, STATUS_RULES, WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { nextId, dist, angleDiff } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _findNearestMob(x, y, maxRange = Infinity) {
  let best = null
  let bestD = maxRange
  for (const m of this.mobs) {
    if (!m.alive) continue
    const d = dist(x, y, m.x, m.y)
    if (d < bestD) {
      bestD = d
      best = m
    }
  }
  return best
}

/** @this {GameEngine} */
export function _updateMobs(dt) {
  const anomalySpeed = this.anomalyId === 'hyper_gravity' ? 1.2 : 1.0

  for (const mob of this.mobs) {
    if (!mob.alive) continue
    if (mob.hitFlash > 0) mob.hitFlash = Math.max(0, mob.hitFlash - dt)
    if (mob.markTimer > 0) mob.markTimer = Math.max(0, mob.markTimer - dt)
    this._tickMobStatuses(mob, dt)
    if (!mob.alive) continue
    if (mob.attackAnim > 0) mob.attackAnim = Math.max(0, mob.attackAnim - dt)
    if (mob.windupTimer > 0) mob.windupTimer = Math.max(0, mob.windupTimer - dt)
    if (mob.hurtTimer > 0) mob.hurtTimer = Math.max(0, mob.hurtTimer - dt)
    if (mob.brokenTimer > 0) mob.brokenTimer = Math.max(0, mob.brokenTimer - dt)
    if (mob.invulnTimer > 0) mob.invulnTimer = Math.max(0, mob.invulnTimer - dt)
    if (mob.wardShieldTimer > 0) {
      mob.wardShieldTimer = Math.max(0, mob.wardShieldTimer - dt)
      if (mob.wardShieldTimer <= 0) {
        mob.wardShield = 0
        mob.wardShieldSourceId = null
      }
    }
    if (mob.kind === 'guardian') mob.guardActive = mob.stunTimer <= 0 && mob.staggeredTimer <= 0

    if (mob.stunTimer > 0) {
      mob.stunTimer = Math.max(0, mob.stunTimer - dt)
      if (mob.stunTimer <= 0) {
        mob.stagger = mob.maxStagger
        mob.brokenTimer = 0
      }
      mob.vx = 0
      mob.vy = 0
      mob.animState = 'stunned'
      continue
    }

    if (mob.staggeredTimer > 0) {
      mob.staggeredTimer = Math.max(0, mob.staggeredTimer - dt)
      mob.staggered = mob.staggeredTimer > 0
      mob.vx = 0
      mob.vy = 0
      mob.animState = 'stunned'
      continue
    }

    // 冰封: frozen solid (frozenTimer ticks down in _tickMobStatuses)
    if (mob.frozenTimer > 0) {
      mob.vx = 0
      mob.vy = 0
      mob.animState = 'stunned'
      continue
    }

    if (this.hero.isDead) {
      mob.vx = 0
      mob.vy = 0
      mob.animState = 'idle'
      continue
    }

    // 凍結: -12% move speed per stack (scaled by boss chill resistance)
    const chillStacks = mob.statuses.chill ? mob.statuses.chill.stacks : 0
    const frostMult = chillStacks > 0
      ? Math.max(0.1, 1 - chillStacks * STATUS_RULES.chill.slowPerStack * (this._getAffinityMods(mob).chillSlow ?? 1))
      : 1.0

    if (mob.kind === 'spore_nest') {
      this._updateSporeNest(mob, dt)
      continue
    }

    if (mob.kind === 'treasure_imp') {
      let fx = mob.x - this.hero.x
      let fy = mob.y - this.hero.y
      const d = Math.max(0.01, Math.hypot(fx, fy))
      fx /= d
      fy /= d
      if (mob.x < WORLD_BOUNDS.minX + 10) fx += 0.9
      if (mob.x > WORLD_BOUNDS.maxX - 10) fx -= 0.9
      if (mob.y < WORLD_BOUNDS.minY + 10) fy += 0.9
      if (mob.y > WORLD_BOUNDS.maxY - 10) fy -= 0.9
      const flen = Math.max(0.01, Math.hypot(fx, fy))
      const spd = mob._speed * frostMult * anomalySpeed
      mob.vx = (fx / flen) * spd
      mob.vy = (fy / flen) * spd
      mob.x = clamp(mob.x + mob.vx * dt, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3)
      mob.y = clamp(mob.y + mob.vy * dt, WORLD_BOUNDS.minY + 3, WORLD_BOUNDS.maxY - 3)
      mob.facing = mob.vx >= 0 ? 'right' : 'left'
      mob.stridePhase = (mob.stridePhase || 0) + dt * 16 * frostMult
      mob.animState = 'move'
      mob._stepTimer -= dt
      if (mob._stepTimer <= 0 && this.settings.effects) {
        mob._stepTimer = 0.16
        this._spawnParticles(mob.x, mob.y, 2, '#ffd670', 'diamond', 8)
      }
      continue
    }

    // 相位分身 / 守護召喚物: mobs chase decoys first, then nearby taunting summons
    let focus = this.decoys.length > 0 ? this.decoys[0] : null
    if (!focus) {
      for (const s of this.sentinels) {
        if (s.taunt && dist(mob.x, mob.y, s.x, s.y) <= (s.tauntRadius || 24) + mob.radius) {
          focus = s
          break
        }
      }
    }
    if (!focus) {
      for (const z of this.zones) {
        if (z.kind === 'black_hole' && z.taunt && dist(mob.x, mob.y, z.x, z.y) <= (z.tauntRadius || 24) + mob.radius) {
          focus = z
          break
        }
      }
    }
    if (!focus) focus = this.hero
    this._mobFocus = focus
    const dx = focus.x - mob.x
    const dy = focus.y - mob.y
    const d = Math.max(0.01, Math.hypot(dx, dy))
    const nx = dx / d
    const ny = dy / d
    mob.facing = dx >= 0 ? 'right' : 'left'
    mob.lungeAngle = Math.atan2(dy, dx)

    const bogMult = this._hazardDef?.kind === 'bog' && mob.kind !== 'boss' && this._inBog(mob.x, mob.y) ? this._hazardDef.slow : 1
    const speedMult = (mob.kind === 'boss' && mob.phase === 2 ? 1.25 : 1.0) * frostMult * anomalySpeed * bogMult
    // Guardians turn their guarded front slowly (locked while winding up) so you can get behind them
    if (mob.kind === 'guardian' && mob.windupTimer <= 0) {
      const turn = MOB_ATTACKS.guardian.guardTurn * dt
      mob.guardAngle += clamp(angleDiff(mob.lungeAngle, mob.guardAngle), -turn, turn)
    }
    // Where this mob wants to move: (mvx, mvy) unit direction, or null to hold
    let mvx = 0
    let mvy = 0
    let wantsMove = false
    if (mob.windupTimer <= 0) {
      if (mob.kind === 'archer' || mob.kind === 'sniper') {
        if (d < MOB_ATTACKS[mob.kind].retreatDist) {
          mvx = -nx
          mvy = -ny
          wantsMove = true
        } else if (d > mob._preferredDist) {
          mvx = nx
          mvy = ny
          wantsMove = true
        }
      } else if (mob.kind === 'warden') {
        const others = this.mobs.filter((m) => m.alive && m.id !== mob.id && m.kind !== 'warden')
        let tx
        let ty
        if (others.length > 0) {
          let cx = 0
          let cy = 0
          for (const o of others) {
            cx += o.x
            cy += o.y
          }
          cx /= others.length
          cy /= others.length
          const ax = cx - focus.x
          const ay = cy - focus.y
          const al = Math.max(0.01, Math.hypot(ax, ay))
          tx = cx + (ax / al) * MOB_ATTACKS.warden.behindDist
          ty = cy + (ay / al) * MOB_ATTACKS.warden.behindDist
        } else {
          tx = focus.x - nx * mob._preferredDist
          ty = focus.y - ny * mob._preferredDist
        }
        tx = clamp(tx, WORLD_BOUNDS.minX + 4, WORLD_BOUNDS.maxX - 4)
        ty = clamp(ty, WORLD_BOUNDS.minY + 4, WORLD_BOUNDS.maxY - 4)
        const wd = Math.hypot(tx - mob.x, ty - mob.y)
        if (wd > 2) {
          mvx = (tx - mob.x) / wd
          mvy = (ty - mob.y) / wd
          wantsMove = true
        }
      } else if (d > mob._preferredDist) {
        mvx = nx
        mvy = ny
        wantsMove = true
      }
    }
    if (wantsMove) {
      mob.vx = mvx * mob._speed * speedMult
      mob.vy = mvy * mob._speed * speedMult
      mob.x = clamp(mob.x + mob.vx * dt, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
      mob.y = clamp(mob.y + mob.vy * dt, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
      const strideRate = mob.kind === 'hound' ? 12.5 : mob.kind === 'crawler' ? 14.5 : mob.kind === 'boss' ? 5.2 : 6.2
      mob.stridePhase = (mob.stridePhase || 0) + dt * strideRate * speedMult
      mob._stepTimer = (mob._stepTimer || 0) - dt
      if (mob._stepTimer <= 0 && this.settings.effects) {
        mob._stepTimer = mob.kind === 'boss' ? 0.52 : 0.34
        if (mob.kind === 'boss') {
          this._spawnVfx({
            type: 'ring',
            x: mob.x,
            y: mob.y + 1.2,
            radius: 5.5,
            color: mob.phase === 2 ? mob._phase2Color || '#ff4477' : mob.color,
            duration: 0.35,
          })
        }
      }
    } else {
      mob.vx = 0
      mob.vy = 0
    }

    if (mob.affix === 'vortex' || mob.affix === 'storm' || mob.affix === 'shielded') {
      mob._affixTimer -= dt
      if (mob._affixTimer <= 0) {
        if (mob.affix === 'shielded') {
          mob._affixTimer = 8.0
          if (mob.wardShield <= 0) {
            const amt = Math.max(1, Math.round(mob.maxHp * 0.28))
            mob.wardShield = amt
            mob.wardShieldMax = Math.max(mob.wardShieldMax || 0, amt)
            mob.wardShieldTimer = 6.5
            this._spawnVfx({ type: 'shield', x: mob.x, y: mob.y, radius: mob.radius * 2.2, color: '#8ef5ff', duration: 0.45 })
            this._spawnFloatingText('🛡護盾再生', mob.x, mob.y - mob.radius - 3, '#8ef5ff', 12, false, false, 'status')
          }
        } else if (mob.affix === 'vortex' && d <= 26) {
          mob._affixTimer = 4.8
          this._vortexPull = { x: mob.x, y: mob.y, timer: 0.65, strength: 10 }
          this._spawnVfx({ type: 'ring', x: mob.x, y: mob.y, radius: 14, color: '#c07dff', duration: 0.45 })
        } else if (mob.affix === 'storm' && d <= 30) {
          mob._affixTimer = 3.9
          soundEngine.playTelegraph()
          this.telegraphs.push({
            id: nextId('tel'),
            shape: 'circle',
            x: focus.x,
            y: focus.y,
            radius: 5.2,
            elapsed: 0,
            duration: 1.05,
            color: '#ffe070',
            ownerId: mob.id,
            _dmg: mob._baseAtk * 1.15,
            _kind: 'storm',
          })
        } else {
          mob._affixTimer = 1.2
        }
      }
    }

    mob._atkCd -= dt
    if (mob.kind === 'boss') mob._patternCd -= dt
    if (mob.kind === 'warden') mob._shieldCd -= dt
    this._updateMobAttack(mob, d)

    if (mob.attackAnim > 0) mob.animState = 'attack'
    else if (mob.windupTimer > 0) mob.animState = 'windup'
    else if (mob.hurtTimer > 0) mob.animState = 'hurt'
    else if (Math.hypot(mob.vx, mob.vy) > 0.5) mob.animState = 'move'
    else mob.animState = 'idle'
  }
}

// Starts a telegraphed attack for this mob if it is ready. Every enemy hit goes through a
// telegraph; damage is resolved in _updateTelegraphs.
/** @this {GameEngine} */
export function _pushMobTelegraph(mob, windup, tel) {
  mob.windupTimer = windup
  mob.windupDuration = windup
  this.telegraphs.push({
    id: nextId('tel'),
    elapsed: 0,
    duration: windup,
    ownerId: mob.id,
    ...tel,
  })
}

/** @this {GameEngine} */
export function _updateMobAttack(mob, d) {
  if (mob.windupTimer > 0) return
  const fx = this._mobFocus ? this._mobFocus.x : this.hero.x
  const fy = this._mobFocus ? this._mobFocus.y : this.hero.y
  const ang = mob.lungeAngle
  if (mob.kind === 'boss') {
    const BA = MOB_ATTACKS.boss
    if (mob._isZoneBoss && !mob.enraged && this._bossFightTime >= BA.enrageAt) {
      mob.enraged = true
      mob._baseAtk = Math.round(mob._baseAtk * BA.enrageAtk)
      this._flashScreen('#ff3858', 0.3)
      this._setBanner(`⚠ ${mob.name}｜狂怒！`, `討伐超過 ${BA.enrageAt} 秒・頭目傷害 +40% 且招式加快`, 3.0, true)
    }
    if (mob._patternCd <= 0) {
      this._triggerBossPattern(mob)
      mob._patternCd = (mob.phase === 2 ? 2.7 : 3.6) * (mob.enraged ? BA.enragePatternCd : 1)
    } else if (d <= BA.meleeTrigger && mob._atkCd <= 0) {
      mob._atkCd = BA.meleeCd
      soundEngine.playTelegraph()
      this._pushMobTelegraph(mob, BA.meleeWindup * (mob.phase === 2 ? 0.85 : 1), {
        shape: 'cone',
        x: mob.x,
        y: mob.y,
        angle: ang,
        radius: BA.coneRange,
        arc: BA.arc,
        color: mob.color,
        _dmg: mob._baseAtk * BA.dmg,
        _kind: 'bossMelee',
      })
    }
    return
  }

  if (mob.kind === 'bomber') {
    const A = MOB_ATTACKS.bomber
    // one-shot fuse: once lit it never re-arms (the blast kills it)
    if (!mob._fuseLit && d <= mob.radius + A.trigger) {
      mob._fuseLit = true
      soundEngine.playTelegraph()
      this._pushMobTelegraph(mob, A.windup, {
        shape: 'circle',
        x: mob.x,
        y: mob.y,
        radius: A.radius,
        color: '#ff6a2b',
        _dmg: mob._baseAtk * A.dmg,
        _kind: 'bomberBlast',
      })
      this._spawnFloatingText('⚠ 引信點燃！', mob.x, mob.y - mob.radius - 3, '#ff9a5c', 13, false, false, 'status')
    }
    return
  }

  if (mob.kind === 'sniper') {
    const A = MOB_ATTACKS.sniper
    if (d <= A.trigger && mob._atkCd <= 0) {
      mob._atkCd = A.cd * (mob.affix === 'swift' ? 0.8 : 1.0)
      soundEngine.playTelegraph()
      this._pushMobTelegraph(mob, A.windup, {
        shape: 'line',
        x: mob.x,
        y: mob.y,
        x2: mob.x + Math.cos(ang) * A.length,
        y2: mob.y + Math.sin(ang) * A.length,
        angle: ang,
        length: A.length,
        width: A.width,
        color: mob.color,
        _dmg: mob._baseAtk * A.dmg,
        _kind: 'sniperBeam',
      })
    }
    return
  }

  if (mob.kind === 'charger') {
    const A = MOB_ATTACKS.charger
    if (d <= A.trigger && mob._atkCd <= 0) {
      mob._atkCd = A.cd * (mob.affix === 'swift' ? 0.8 : 1.0)
      // the charge runs all the way to the arena wall
      const cx = Math.cos(ang)
      const cy = Math.sin(ang)
      const toX = cx > 1e-6 ? (WORLD_BOUNDS.maxX - 3 - mob.x) / cx : cx < -1e-6 ? (WORLD_BOUNDS.minX + 3 - mob.x) / cx : Infinity
      const toY = cy > 1e-6 ? (WORLD_BOUNDS.maxY - 3 - mob.y) / cy : cy < -1e-6 ? (WORLD_BOUNDS.minY + 3 - mob.y) / cy : Infinity
      const length = Math.max(6, Math.min(toX, toY))
      soundEngine.playTelegraph()
      this._pushMobTelegraph(mob, A.windup, {
        shape: 'line',
        x: mob.x,
        y: mob.y,
        x2: mob.x + cx * length,
        y2: mob.y + cy * length,
        angle: ang,
        length,
        width: A.width,
        color: mob.color,
        _dmg: mob._baseAtk * A.dmg,
        _kind: 'chargerRush',
      })
    }
    return
  }

  if (mob.kind === 'guardian') {
    const G = MOB_ATTACKS.guardian
    if (d <= G.trigger && mob._atkCd <= 0) {
      mob._atkCd = mob.affix === 'swift' ? G.cd * 0.8 : G.cd
      soundEngine.playTelegraph()
      this._pushMobTelegraph(mob, G.windup, {
        shape: 'circle',
        x: fx,
        y: fy,
        radius: G.radius,
        color: '#ff607c',
        _dmg: mob._baseAtk * G.dmg,
        _kind: 'slam',
      })
    }
    return
  }

  if (mob.kind === 'crawler') {
    const A = MOB_ATTACKS.crawler
    if (d <= mob.radius + A.trigger && mob._atkCd <= 0) {
      mob._atkCd = A.cd * (mob.affix === 'swift' ? 0.78 : 1.0)
      this._pushMobTelegraph(mob, A.windup, {
        shape: 'cone',
        x: mob.x,
        y: mob.y,
        angle: ang,
        radius: A.coneRange * (mob.scale || 1),
        arc: A.arc,
        color: mob.color,
        _dmg: mob._baseAtk * A.dmg,
        _kind: 'bite',
      })
    }
    return
  }

  if (mob.kind === 'hound') {
    const A = MOB_ATTACKS.hound
    if (d <= A.trigger && mob._atkCd <= 0) {
      mob._atkCd = A.cd * (mob.affix === 'swift' ? 0.78 : 1.0)
      const length = Math.min(A.maxLength, d + A.overshoot)
      const x2 = clamp(mob.x + Math.cos(ang) * length, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
      const y2 = clamp(mob.y + Math.sin(ang) * length, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
      this._pushMobTelegraph(mob, A.windup, {
        shape: 'line',
        x: mob.x,
        y: mob.y,
        x2,
        y2,
        angle: ang,
        length: Math.hypot(x2 - mob.x, y2 - mob.y),
        width: A.width,
        color: mob.color,
        _dmg: mob._baseAtk * A.dmg,
        _kind: 'houndDash',
      })
    }
    return
  }

  if (mob.kind === 'archer') {
    const A = MOB_ATTACKS.archer
    if (d <= A.trigger && mob._atkCd <= 0) {
      mob._atkCd = A.cd * (mob.affix === 'swift' ? 0.78 : 1.0)
      const x2 = mob.x + Math.cos(ang) * A.aimLength
      const y2 = mob.y + Math.sin(ang) * A.aimLength
      this._pushMobTelegraph(mob, A.windup, {
        shape: 'line',
        x: mob.x,
        y: mob.y,
        x2,
        y2,
        angle: ang,
        length: A.aimLength,
        width: A.aimWidth,
        color: mob.color,
        noDamage: true,
        _dmg: 0,
        _kind: 'archerAim',
      })
    }
    return
  }

  if (mob.kind === 'warden') {
    const A = MOB_ATTACKS.warden
    if (mob._shieldCd <= 0) {
      mob._shieldCd = A.shieldCd
      let shielded = 0
      for (const ally of this.mobs) {
        if (!ally.alive || ally.id === mob.id || ally.kind === 'treasure_imp') continue
        if (dist(mob.x, mob.y, ally.x, ally.y) > A.shieldRadius + ally.radius) continue
        const amount = Math.round(ally.maxHp * A.shieldPct)
        ally.wardShield = Math.max(ally.wardShield || 0, amount)
        ally.wardShieldMax = Math.max(ally.wardShieldMax || 0, ally.wardShield)
        ally.wardShieldTimer = A.shieldDuration
        ally.wardShieldSourceId = mob.id
        shielded += 1
      }
      mob.attackAnim = 0.4
      mob.attackDuration = 0.4
      this._spawnVfx({ type: 'ring', x: mob.x, y: mob.y, radius: A.shieldRadius, color: '#8f7bff', duration: 0.5 })
      if (shielded > 0) {
        this._spawnFloatingText('虛空護盾！', mob.x, mob.y - mob.radius - 3, '#a99bff', 14, false, false, 'status')
      }
      return
    }
    if (d <= A.trigger && mob._atkCd <= 0) {
      mob._atkCd = A.cd
      this._pushMobTelegraph(mob, A.windup, {
        shape: 'circle',
        x: fx,
        y: fy,
        radius: A.radius,
        color: '#8f7bff',
        _dmg: mob._baseAtk * A.dmg,
        _kind: 'wardenOrb',
      })
    }
  }
}
