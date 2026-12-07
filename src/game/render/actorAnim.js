// Renderer-side animation state for combat actors.
//
// The engine only exposes instantaneous state (position, hp, timers). This tracker
// remembers a little history per actor id so the renderer can add procedural
// motion that the engine knows nothing about: spawn-in, hit knockback/flash,
// crit punch, smoothed lean, death dissolve. It never writes to the engine.

const DEATH_POOL_SIZE = 32
const SPAWN_DURATION = 0.42
const HIT_DURATION = 0.22
const CRIT_DURATION = 0.2
const MAX_SEEN_FLOATS = 160

function isMobDead(mob) {
  return mob.alive === false || !(mob.hp > 0)
}

export function isMobRenderable(mob) {
  return Boolean(mob) && !isMobDead(mob)
}

export function easeOutBack(t) {
  const c1 = 1.70158
  const c3 = c1 + 1
  const x = t - 1
  return 1 + c3 * x * x * x + c1 * x * x
}

function makeMobState(id, hp) {
  return {
    id,
    frame: 0,
    age: 0,
    lastHp: hp,
    hit: 0,
    hitDx: 0,
    hitDy: 0,
    crit: 0,
    lean: 0,
    lift: 0,
    dead: false,
  }
}

function makeDeathSlot() {
  return {
    active: false,
    seed: 0,
    x: 0,
    y: 0,
    kind: 'crawler',
    flip: 1,
    color: '#ffffff',
    isBoss: false,
    isHero: false,
    t: 0,
    dur: 0.6,
  }
}

export class ActorAnimator {
  constructor() {
    this.mobs = new Map()
    this.frame = 0
    this.deaths = Array.from({ length: DEATH_POOL_SIZE }, makeDeathSlot)
    this.seenFloats = new Set()
    this.punch = 0
    this.hero = {
      age: 1,
      lastHp: null,
      hit: 0,
      hitDx: 0,
      hitDy: 0,
      lean: 0,
      lift: 0,
      wasDead: false,
    }
    this._seed = 1
  }

  reset() {
    this.mobs.clear()
    this.seenFloats.clear()
    for (let i = 0; i < this.deaths.length; i += 1) this.deaths[i].active = false
    this.punch = 0
    this.hero.lastHp = null
    this.hero.hit = 0
    this.hero.age = 0
    this.hero.lift = 0
    this.hero.wasDead = false
  }

  getMob(id) {
    return this.mobs.get(id) || null
  }

  _spawnDeath(x, y, kind, flip, color, isBoss, isHero) {
    let slot = null
    let oldest = null
    for (let i = 0; i < this.deaths.length; i += 1) {
      const d = this.deaths[i]
      if (!d.active) {
        slot = d
        break
      }
      if (!oldest || d.t / d.dur > oldest.t / oldest.dur) oldest = d
    }
    if (!slot) slot = oldest
    this._seed += 1
    slot.active = true
    slot.seed = this._seed * 13.37
    slot.x = x
    slot.y = y
    slot.kind = kind
    slot.flip = flip
    slot.color = color || '#ffffff'
    slot.isBoss = isBoss
    slot.isHero = isHero
    slot.t = 0
    slot.dur = isBoss ? 1.4 : isHero ? 0.9 : 0.62
  }

  // dt is real (unscaled) seconds since the previous frame.
  update(engine, dt, getFacing) {
    this.frame += 1
    const frame = this.frame
    const hero = engine.hero
    const mobs = engine.mobs || []

    // Crit detection from engine floating texts (new ids with isCrit)
    const floats = engine.floatingTexts || []
    for (let i = 0; i < floats.length; i += 1) {
      const ft = floats[i]
      if (!ft || !(ft.isCrit || ft.cat === 'crit') || ft.id == null || this.seenFloats.has(ft.id)) continue
      this.seenFloats.add(ft.id)
      let best = null
      let bestD = 49
      for (let k = 0; k < mobs.length; k += 1) {
        const m = mobs[k]
        if (!m) continue
        const dx = m.x - ft.x
        const dy = m.y - (ft.y + (m.radius || 3) + 1)
        const d2 = dx * dx + dy * dy
        if (d2 < bestD) {
          bestD = d2
          best = m
        }
      }
      if (best) {
        const st = this.mobs.get(best.id)
        if (st) st.crit = 1
        this.punch = Math.max(this.punch, best.kind === 'boss' ? 1 : 0.55)
      }
    }
    if (this.seenFloats.size > MAX_SEEN_FLOATS) {
      this.seenFloats.clear()
      for (let i = 0; i < floats.length; i += 1) {
        if (floats[i] && floats[i].id != null) this.seenFloats.add(floats[i].id)
      }
    }

    // Mobs
    const hx = hero ? hero.x : 50
    const hy = hero ? hero.y : 50
    for (let i = 0; i < mobs.length; i += 1) {
      const mob = mobs[i]
      if (!mob || mob.id == null) continue
      const dead = isMobDead(mob)
      let st = this.mobs.get(mob.id)
      if (!st) {
        if (dead) continue
        st = makeMobState(mob.id, mob.hp)
        this.mobs.set(mob.id, st)
      }
      st.frame = frame
      if (dead) {
        if (!st.dead) {
          st.dead = true
          this._spawnDeath(mob.x, mob.y, mob.kind, getFacing(mob), mob.color, mob.kind === 'boss', false)
          if (mob.kind === 'boss') this.punch = Math.max(this.punch, 1)
        }
        continue
      }
      st.age += dt
      if (mob.hp < st.lastHp - 0.01) {
        const dx = mob.x - hx
        const dy = mob.y - hy
        const len = Math.hypot(dx, dy) || 1
        st.hit = 1
        st.hitDx = dx / len
        st.hitDy = dy / len
        const maxHp = mob.maxHp || 1
        if ((st.lastHp - mob.hp) / maxHp > 0.12) st.crit = Math.max(st.crit, 0.7)
      }
      st.lastHp = mob.hp
      st.hit = Math.max(0, st.hit - dt / HIT_DURATION)
      st.crit = Math.max(0, st.crit - dt / CRIT_DURATION)
      const targetLean = Math.max(-1, Math.min(1, (mob.vx || 0) / 18))
      st.lean += (targetLean - st.lean) * Math.min(1, dt * 8)
    }
    // Sweep states whose actor left the engine's array
    for (const [id, st] of this.mobs) {
      if (st.frame !== frame) this.mobs.delete(id)
    }

    // Hero
    const hs = this.hero
    if (hero) {
      if (hero.isDead) {
        if (!hs.wasDead) {
          hs.wasDead = true
          this._spawnDeath(hero.x, hero.y, 'hero', getFacing(hero), '#72ebff', false, true)
        }
      } else {
        if (hs.wasDead) {
          hs.wasDead = false
          hs.age = 0
          hs.lastHp = hero.hp
        }
        hs.age += dt
        if (hs.lastHp != null && hero.hp < hs.lastHp - 0.01) {
          hs.hit = 1
          // Knock away from the nearest living mob
          let nx = 0
          let ny = 0
          let best = Infinity
          for (let i = 0; i < mobs.length; i += 1) {
            const m = mobs[i]
            if (!m || isMobDead(m)) continue
            const dx = hero.x - m.x
            const dy = hero.y - m.y
            const d2 = dx * dx + dy * dy
            if (d2 < best) {
              best = d2
              nx = dx
              ny = dy
            }
          }
          const len = Math.hypot(nx, ny) || 1
          hs.hitDx = nx / len
          hs.hitDy = ny / len
        }
        hs.lastHp = hero.hp
        hs.hit = Math.max(0, hs.hit - dt / HIT_DURATION)
        const targetLean = Math.max(-1, Math.min(1, (hero.vx || 0) / 24))
        hs.lean += (targetLean - hs.lean) * Math.min(1, dt * 9)
      }
    }

    // Death effects
    for (let i = 0; i < this.deaths.length; i += 1) {
      const d = this.deaths[i]
      if (!d.active) continue
      d.t += dt
      if (d.t >= d.dur) d.active = false
    }

    this.punch = Math.max(0, this.punch - dt * 5.5)
  }
}

export function spawnProgress(age) {
  return age >= SPAWN_DURATION ? 1 : Math.max(0, age / SPAWN_DURATION)
}
