import { WORLD_BOUNDS, clamp } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { nextId, dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// Weighted by distance / HP instead of a fixed rotation, so the player has to read the boss.
/** @this {GameEngine} */
export function _pickBossPattern(boss) {
  const patterns = boss._patterns || ['meteors', 'beam', 'ringNova']
  const d = dist(this.hero.x, this.hero.y, boss.x, boss.y)
  const hpPct = boss.hp / Math.max(1, boss.maxHp)
  const weightOf = (name) => {
    let w = 1
    if (name === 'meteors') w = d > 16 ? 1.4 : 0.9
    else if (name === 'beam') w = d > 18 ? 1.6 : 0.7
    else if (name === 'ringNova') w = d >= 10 && d <= 26 ? 1.6 : 0.5
    else if (name === 'crossBeam') w = 1.1
    else if (name === 'safeZone') w = hpPct < 0.75 ? 1.3 : 0.6
    else if (name === 'homingOrbs') w = d > 14 ? 1.4 : 0.8
    else if (name === 'spiralBarrage') w = boss.phase === 2 ? 1.5 : 0.9
    else if (name === 'vortexBurst') w = d < 18 ? 1.6 : 0.6
    else if (name === 'orbitalSweep') w = d > 15 ? 1.5 : 0.9
    else if (name === 'coreOverload') w = hpPct < 0.75 ? 1.3 : 0.5
    else if (name === 'turretBarrage') w = boss.phase === 2 ? 1.4 : 1.0
    if (name === boss._lastPattern) w *= 0.25
    return w
  }
  const weights = patterns.map(weightOf)
  const total = weights.reduce((a, b) => a + b, 0)
  let roll = Math.random() * total
  for (let i = 0; i < patterns.length; i++) {
    roll -= weights[i]
    if (roll <= 0) return patterns[i]
  }
  return patterns[patterns.length - 1]
}

// Fires a boss projectile volley once its charge telegraph resolves.
/** @this {GameEngine} */
export function _fireBossVolley(boss, patternName) {
  if (!boss || !boss.alive) return
  if (patternName === 'homingOrbs') {
    boss.attackAnim = 0.5
    boss.attackDuration = 0.5
    const count = boss.phase === 2 ? 6 : 5
    const baseAng = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x)
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) / 2) * 0.42
      const spd = 16
      this.projectiles.push({
        id: nextId('proj'),
        x: boss.x,
        y: boss.y,
        prevX: boss.x,
        prevY: boss.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: '#5ed8ff',
        size: 2.8,
        friendly: false,
        homing: true,
        trail: [],
        _dmg: boss._baseAtk * 0.9,
        _life: 4.2,
      })
    }
  } else if (patternName === 'spiralBarrage') {
    boss.attackAnim = 0.55
    boss.attackDuration = 0.55
    const count = boss.phase === 2 ? 16 : 12
    const startAng = this.time * 1.3
    for (let i = 0; i < count; i++) {
      const ang = startAng + (i / count) * Math.PI * 2
      const spd = 19
      this.projectiles.push({
        id: nextId('proj'),
        x: boss.x,
        y: boss.y,
        prevX: boss.x,
        prevY: boss.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: '#ff52b8',
        size: 2.5,
        friendly: false,
        trail: [],
        _spiralTurn: 0.45,
        _dmg: boss._baseAtk * 0.85,
        _life: 3.8,
      })
    }
  } else if (patternName === 'turretBarrage') {
    boss.attackAnim = 0.6
    boss.attackDuration = 0.6
    const pods = boss.phase === 2 ? 4 : 3
    for (let p = 0; p < pods; p++) {
      const podAng = (p / pods) * Math.PI * 2 + this.time * 0.7
      const px = clamp(boss.x + Math.cos(podAng) * 15, WORLD_BOUNDS.minX + 4, WORLD_BOUNDS.maxX - 4)
      const py = clamp(boss.y + Math.sin(podAng) * 12, WORLD_BOUNDS.minY + 4, WORLD_BOUNDS.maxY - 4)
      this._spawnVfx({ type: 'ring', x: px, y: py, radius: 5.5, color: '#56e8a6', duration: 0.55 })
      const aim = Math.atan2(this.hero.y - py, this.hero.x - px)
      for (const offset of [-0.26, 0.26]) {
        const a = aim + offset
        const spd = 15.5
        this.projectiles.push({
          id: nextId('proj'),
          x: px,
          y: py,
          prevX: px,
          prevY: py,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          color: '#56e8a6',
          size: 2.3,
          friendly: false,
          trail: [],
          _dmg: boss._baseAtk * 0.55,
          _life: 3.2,
        })
      }
    }
    soundEngine.playLightning()
  }
}

/** @this {GameEngine} */
export function _triggerBossPattern(boss) {
  const patternName = this._pickBossPattern(boss)
  boss._lastPattern = patternName
  boss._patternIdx += 1

  const baseDur = boss.phase === 2 ? 1.2 : 1.4
  boss.windupTimer = baseDur
  boss.windupDuration = baseDur
  boss.animState = 'windup'
  soundEngine.playTelegraph()

  if (patternName === 'meteors') {
    const count = boss.phase === 2 ? 4 : 3
    for (let i = 0; i < count; i++) {
      const tx = i === 0 ? this.hero.x : clamp(this.hero.x + (Math.random() - 0.5) * 26, WORLD_BOUNDS.minX + 6, WORLD_BOUNDS.maxX - 6)
      const ty = i === 0 ? this.hero.y : clamp(this.hero.y + (Math.random() - 0.5) * 20, WORLD_BOUNDS.minY + 6, WORLD_BOUNDS.maxY - 6)
      this.telegraphs.push({
        id: nextId('tel'),
        shape: 'circle',
        x: tx,
        y: ty,
        radius: 8.5,
        elapsed: 0,
        duration: boss.phase === 2 ? 1.15 : 1.35,
        color: '#ff4b75',
        ownerId: boss.id,
        _dmg: boss._baseAtk * 1.45,
        _kind: 'meteor',
      })
    }
  } else if (patternName === 'beam') {
    const ang = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x)
    const len = 54
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'line',
      x: boss.x,
      y: boss.y,
      x2: boss.x + Math.cos(ang) * len,
      y2: boss.y + Math.sin(ang) * len,
      angle: ang,
      length: len,
      radius: len,
      width: 7.5,
      elapsed: 0,
      duration: boss.phase === 2 ? 1.25 : 1.45,
      color: '#ff5286',
      ownerId: boss.id,
      _dmg: boss._baseAtk * 1.65,
      _kind: 'beam',
    })
  } else if (patternName === 'ringNova') {
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'ring',
      x: boss.x,
      y: boss.y,
      innerRadius: 11,
      radius: 26,
      elapsed: 0,
      duration: boss.phase === 2 ? 1.2 : 1.4,
      color: '#ff6b98',
      ownerId: boss.id,
      _dmg: boss._baseAtk * 1.55,
      _kind: 'ringNova',
    })
  } else if (patternName === 'crossBeam') {
    const cx = this.hero.x
    const cy = this.hero.y
    const baseAng = boss.phase === 2 ? Math.PI / 4 : 0
    const halfLen = 40
    const dur = boss.phase === 2 ? 1.25 : 1.45
    for (const ang of [baseAng, baseAng + Math.PI / 2]) {
      this.telegraphs.push({
        id: nextId('tel'),
        shape: 'line',
        x: cx - Math.cos(ang) * halfLen,
        y: cy - Math.sin(ang) * halfLen,
        x2: cx + Math.cos(ang) * halfLen,
        y2: cy + Math.sin(ang) * halfLen,
        angle: ang,
        length: halfLen * 2,
        radius: halfLen * 2,
        width: 7.0,
        elapsed: 0,
        duration: dur,
        color: '#4fc3ff',
        ownerId: boss.id,
        _dmg: boss._baseAtk * 1.65,
        _kind: 'beam',
      })
    }
  } else if (patternName === 'safeZone') {
    const ang = Math.random() * Math.PI * 2
    const distFromHero = 12 + Math.random() * 6
    const sx = clamp(this.hero.x + Math.cos(ang) * distFromHero, WORLD_BOUNDS.minX + 12, WORLD_BOUNDS.maxX - 12)
    const sy = clamp(this.hero.y + Math.sin(ang) * distFromHero, WORLD_BOUNDS.minY + 12, WORLD_BOUNDS.maxY - 12)
    const dur = boss.phase === 2 ? 1.9 : 2.2
    boss.windupTimer = dur
    boss.windupDuration = dur
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'safezone',
      x: sx,
      y: sy,
      radius: 9.5,
      elapsed: 0,
      duration: dur,
      color: '#52f0ff',
      ownerId: boss.id,
      _dmg: boss._baseAtk * 1.9,
      _kind: 'safezone',
    })
    this._spawnFloatingText('⚠ 進入蒼穹安全區！', sx, sy - 6, '#52f0ff', 16, true, true)
  } else if (patternName === 'homingOrbs' || patternName === 'spiralBarrage') {
    // Charge-up marker; the volley fires when it resolves (see _fireBossVolley)
    const charge = boss.phase === 2 ? 0.55 : 0.7
    boss.windupTimer = charge
    boss.windupDuration = charge
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'circle',
      x: boss.x,
      y: boss.y,
      radius: boss.radius + 5,
      elapsed: 0,
      duration: charge,
      color: patternName === 'homingOrbs' ? '#5ed8ff' : '#ff52b8',
      ownerId: boss.id,
      noDamage: true,
      _dmg: 0,
      _kind: 'volley',
      _volley: patternName,
    })
  } else if (patternName === 'vortexBurst') {
    this._vortexPull = { x: boss.x, y: boss.y, timer: 1.1, strength: 13 }
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'circle',
      x: boss.x,
      y: boss.y,
      radius: 16,
      elapsed: 0,
      duration: 1.25,
      color: '#c94cff',
      ownerId: boss.id,
      _dmg: boss._baseAtk * 1.7,
      _kind: 'vortexBurst',
    })
    this._spawnFloatingText('⚠ 引力吞噬！快閃現逃離！', boss.x, boss.y - 6, '#d58aff', 15, true, true)
  } else if (patternName === 'orbitalSweep') {
    // Flagship signature 1: twin flanking orbital beams + central focus beam in phase 2
    const ang = Math.atan2(this.hero.y - boss.y, this.hero.x - boss.x)
    const len = 56
    const dur = boss.phase === 2 ? 1.25 : 1.45
    const offsets = boss.phase === 2 ? [-0.36, 0, 0.36] : [-0.32, 0.32]
    for (const off of offsets) {
      const a = ang + off
      this.telegraphs.push({
        id: nextId('tel'),
        shape: 'line',
        x: boss.x,
        y: boss.y,
        x2: boss.x + Math.cos(a) * len,
        y2: boss.y + Math.sin(a) * len,
        angle: a,
        length: len,
        radius: len,
        width: 5.2,
        elapsed: 0,
        duration: dur,
        color: '#56e8a6',
        ownerId: boss.id,
        _dmg: boss._baseAtk * 1.35,
        _kind: 'orbitalSweep',
      })
    }
    this._spawnFloatingText('⚠ 軌道雙光束鎖定！', boss.x, boss.y - 7, '#56e8a6', 15, true, true)
  } else if (patternName === 'coreOverload') {
    // Flagship signature 2: safe pocket overload
    const ang = Math.random() * Math.PI * 2
    const sx = clamp(this.hero.x + Math.cos(ang) * 14, WORLD_BOUNDS.minX + 12, WORLD_BOUNDS.maxX - 12)
    const sy = clamp(this.hero.y + Math.sin(ang) * 12, WORLD_BOUNDS.minY + 12, WORLD_BOUNDS.maxY - 12)
    const dur = boss.phase === 2 ? 1.9 : 2.2
    boss.windupTimer = dur
    boss.windupDuration = dur
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'safezone',
      x: sx,
      y: sy,
      radius: 10.0,
      elapsed: 0,
      duration: dur,
      color: '#56e8a6',
      ownerId: boss.id,
      _dmg: boss._baseAtk * 1.75,
      _kind: 'coreOverload',
    })
    this._spawnFloatingText('⚠ 星核超載！快進翡翠安全區！', sx, sy - 6, '#56e8a6', 16, true, true)
  } else if (patternName === 'turretBarrage') {
    // Flagship signature 3: deploy orbital turret nodes that unleash coordinated volleys
    const charge = boss.phase === 2 ? 0.65 : 0.8
    boss.windupTimer = charge
    boss.windupDuration = charge
    this.telegraphs.push({
      id: nextId('tel'),
      shape: 'circle',
      x: boss.x,
      y: boss.y,
      radius: boss.radius + 5.5,
      elapsed: 0,
      duration: charge,
      color: '#ffd670',
      ownerId: boss.id,
      noDamage: true,
      _dmg: 0,
      _kind: 'volley',
      _volley: 'turretBarrage',
    })
    this._spawnFloatingText('⚠ 艦載炮陣展開！', boss.x, boss.y - 7, '#ffd670', 15, true, true)
  }
}
