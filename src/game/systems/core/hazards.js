import { EXPLORE_WAVE_EVENTS, EXPLORE_WAVE_MILESTONES, WAVE_EVENT_TUNING, ZONE_HAZARDS, MOB_ATTACKS, RARITIES, WORLD_BOUNDS, clamp, generateItem } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { nextId, dist, pointInTelegraph } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ---------- zone field mechanics (ZONE_HAZARDS, exploration and rift expeditions) ----------

// Lays out this wave's hazards for the zone (bogs / vents / pods move each wave; the fault is a timer).
/** @this {GameEngine} */
export function _setupHazards(zone) {
  this.hazards = []
  this._heroInBog = false
  const H = zone ? ZONE_HAZARDS[zone.id] : null
  this._hazardDef = H || null
  if (!H) return
  // hero damage scales like the zone's mobs at this wave (hound reference attack)
  this._hazardAtk = this._spawnMob('hound', 50, 50, this.stageModeId === 'expedition'
    ? {scaleMode:'tower',floor:this.riftDepth} : {scaleMode:'explore'})._baseAtk
  const spots = []
  const place = (n, gap) => {
    const out = []
    for (let i = 0; i < n; i++) {
      let best = null
      for (let tries = 0; tries < 30; tries++) {
        const x = WORLD_BOUNDS.minX + 12 + Math.random() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 24)
        const y = WORLD_BOUNDS.minY + 12 + Math.random() * (WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY - 24)
        const okHero = dist(x, y, this.hero.x, this.hero.y) >= 12
        const okOthers = spots.every((s) => dist(x, y, s.x, s.y) >= gap)
        best = { x, y }
        if (okHero && okOthers) break
      }
      spots.push(best)
      out.push(best)
    }
    return out
  }
  if (H.kind === 'bog') {
    for (const p of place(H.count, H.radius * 2.2)) this.hazards.push({ id: nextId('hz'), kind: 'bog', x: p.x, y: p.y, radius: H.radius })
  } else if (H.kind === 'vent') {
    place(H.count, H.radius * 2.4).forEach((p, i) => {
      this.hazards.push({ id: nextId('hz'), kind: 'vent', x: p.x, y: p.y, radius: H.radius, cd: 2.2 + i * (H.interval / H.count), charge: 0 })
    })
  } else if (H.kind === 'pod') {
    for (const p of place(H.count, 16)) this.hazards.push({ id: nextId('hz'), kind: 'pod', x: p.x, y: p.y, radius: H.radius, armed: false })
  } else if (H.kind === 'fault') {
    this._hazardTimer = H.interval * 0.6
  }
  if (this._hazardAnnouncedZone !== zone.id) {
    this._hazardAnnouncedZone = zone.id
    this._pushChat('系統', `場地機制「${H.icon} ${H.name}」：${H.desc}`, 'system')
  }
}

/** @this {GameEngine} */
export function _inBog(x, y) {
  for (const hz of this.hazards) if (hz.kind === 'bog' && dist(x, y, hz.x, hz.y) <= hz.radius) return true
  return false
}

/** @this {GameEngine} */
export function _updateHazards(dt) {
  const H = this._hazardDef
  if (!H || this.scene !== 'combat' || !['explore','expedition'].includes(this.stageModeId)) {
    this._heroInBog = false
    return
  }
  if (H.kind === 'bog') {
    this._heroInBog = this._inBog(this.hero.x, this.hero.y)
    return
  }
  if (this.hero.isDead || this.waveState !== 'combat') return
  const dmg = (this._hazardAtk || 30) * H.dmg
  if (H.kind === 'fault') {
    this._hazardTimer -= dt
    if (this._hazardTimer <= 0) {
      this._hazardTimer = H.interval * (0.85 + Math.random() * 0.3)
      this._spawnFaultLine(H, dmg)
    }
  } else if (H.kind === 'vent') {
    for (const v of this.hazards) {
      if (v.kind !== 'vent') continue
      v.cd -= dt
      v.charge = clamp(1 - v.cd / 1.6, 0, 1)
      if (v.cd <= 0) {
        v.cd = H.interval * (0.85 + Math.random() * 0.3)
        soundEngine.playTelegraph()
        this.telegraphs.push({
          id: nextId('tel'),
          shape: 'circle',
          x: v.x,
          y: v.y,
          radius: H.radius,
          elapsed: 0,
          duration: H.windup,
          color: '#ff6a3d',
          ownerId: null,
          _dmg: dmg,
          _kind: 'ventEruption',
          _envMobPct: H.mobPct,
          _envElitePct: H.elitePct,
          _envBurn: H.burnStacks,
        })
      }
    }
  } else if (H.kind === 'pod') {
    for (const pod of this.hazards) {
      if (pod.kind !== 'pod' || pod.armed) continue
      if (dist(this.hero.x, this.hero.y, pod.x, pod.y) > H.triggerDist) continue
      pod.armed = true
      soundEngine.playTelegraph()
      this.telegraphs.push({
        id: nextId('tel'),
        shape: 'circle',
        x: pod.x,
        y: pod.y,
        radius: H.blastRadius,
        elapsed: 0,
        duration: H.fuse,
        color: '#ffd36b',
        ownerId: null,
        _dmg: dmg,
        _kind: 'podBlast',
        _podId: pod.id,
        _envMobPct: H.mobPct,
        _envElitePct: H.elitePct,
      })
      this._spawnFloatingText('⚠ 殘骸艙啟動！快退開', pod.x, pod.y - 5, '#ffd36b', 14, true, false, 'status')
    }
  }
}

// A fault line across the arena, usually through the hero (always dodgeable: 1.4 s windup).
/** @this {GameEngine} */
export function _spawnFaultLine(H, dmg) {
  const through = Math.random() < 0.7
    ? { x: this.hero.x, y: this.hero.y }
    : { x: 30 + Math.random() * 40, y: 30 + Math.random() * 40 }
  const angle = [0, Math.PI / 2, Math.PI / 4, (3 * Math.PI) / 4][Math.floor(Math.random() * 4)] + (Math.random() - 0.5) * 0.3
  const cx = Math.cos(angle)
  const cy = Math.sin(angle)
  const reach = (sign) => {
    const tx = cx * sign > 1e-6 ? (WORLD_BOUNDS.maxX - through.x) / (cx * sign) : cx * sign < -1e-6 ? (WORLD_BOUNDS.minX - through.x) / (cx * sign) : Infinity
    const ty = cy * sign > 1e-6 ? (WORLD_BOUNDS.maxY - through.y) / (cy * sign) : cy * sign < -1e-6 ? (WORLD_BOUNDS.minY - through.y) / (cy * sign) : Infinity
    return Math.min(tx, ty)
  }
  const back = reach(-1)
  const fwd = reach(1)
  const x = through.x - cx * back
  const y = through.y - cy * back
  const x2 = through.x + cx * fwd
  const y2 = through.y + cy * fwd
  soundEngine.playTelegraph()
  this.telegraphs.push({
    id: nextId('tel'),
    shape: 'line',
    x,
    y,
    x2,
    y2,
    angle,
    length: Math.hypot(x2 - x, y2 - y),
    width: H.width,
    elapsed: 0,
    duration: H.windup,
    color: '#ffd45c',
    ownerId: null,
    _dmg: dmg,
    _kind: 'faultEruption',
    _envMobPct: H.mobPct,
    _envElitePct: H.elitePct,
  })
}

// Field hazards hit mobs too (share of max HP; zone elites take elitePct). Imps are immune.
/** @this {GameEngine} */
export function _hazardHitMobs(t) {
  for (const m of this.mobs) {
    if (!m.alive || m.kind === 'treasure_imp') continue
    if (!pointInTelegraph(t, m.x, m.y, m.radius * 0.5)) continue
    const pct = m.kind === 'boss' ? (t._envElitePct ?? t._envMobPct / 3) : t._envMobPct
    const dmg = Math.max(1, Math.round(m.maxHp * pct))
    m.hp -= dmg
    m.hitFlash = 0.12
    this._spawnFloatingText(`-${dmg}`, m.x, m.y - m.radius - 2, t.color || '#ffd45c', 12, false, false)
    if (m.hp <= 0) {
      m.hp = 0
      this._handleMobDeath(m)
    } else if (t._envBurn) {
      this._applyStatus(m, 'burn', t._envBurn, { record: false })
    }
  }
}

// A wave event for this explore wave, or null (EXPLORE_WAVE_EVENTS / zone.waveEvents).
// Tests can force one with engine._forceWaveEvent = 'ambush' (or false to disable events).
/** @this {GameEngine} */
export function _rollWaveEvent(zone, waveNum = this.wave) {
  const list = Array.isArray(zone?.waveEvents) ? zone.waveEvents : []
  if (this._forceWaveEvent === false || list.length === 0) return null
  if (typeof this._forceWaveEvent === 'string') return EXPLORE_WAVE_EVENTS[this._forceWaveEvent] || null
  if (waveNum < WAVE_EVENT_TUNING.minWave || Math.random() >= WAVE_EVENT_TUNING.chance) return null
  return EXPLORE_WAVE_EVENTS[list[Math.floor(Math.random() * list.length)]] || null
}

// Level design: the wave-clear banner previews the next wave (event rolled now and kept for
// the spawn, elite wave, next unclaimed milestone) so the player can prepare.
/** @this {GameEngine} */
export function _waveClearPreview() {
  const zone = this._getZone(this.activeZoneId)
  const nextW = this.wave + 1
  // elite waves (every 3rd) have no wave event
  const event = nextW % 3 === 0 ? null : this._rollWaveEvent(zone, nextW)
  this._nextWaveEvent = { wave: nextW, event }
  const parts = []
  if (event) parts.push(`⚡ 下一波事件【${event.name}】${event.desc}`)
  if (nextW % 3 === 0) parts.push('⚠ 下一波出現區域菁英')
  const prog = zone ? this.zoneProgress[zone.id] : null
  const ms = EXPLORE_WAVE_MILESTONES.find((m) => m.wave >= nextW && !(prog?.milestones || []).includes(m.wave))
  if (ms) parts.push(ms.wave === nextW ? `🏁 清除第 ${ms.wave} 波可領里程碑獎勵` : `🏁 距離第 ${ms.wave} 波里程碑還有 ${ms.wave - this.wave} 波`)
  return parts.length ? parts.join('　') : '新一波邊境異獸逼近中...'
}

// First-time wave milestones for the active explore zone (skipped ones pay out too).
/** @this {GameEngine} */
export function _checkWaveMilestones() {
  const zone = this._getZone(this.activeZoneId)
  const prog = zone ? this.zoneProgress[zone.id] : null
  if (!prog) return []
  if (!Array.isArray(prog.milestones)) prog.milestones = []
  const paid = []
  for (const ms of EXPLORE_WAVE_MILESTONES) {
    if (this.wave < ms.wave || prog.milestones.includes(ms.wave)) continue
    prog.milestones.push(ms.wave)
    const crystals = ms.crystalsPerTier * zone.tier
    this.crystals += crystals
    if (ms.skillPoints) this.skillPoints += ms.skillPoints
    let item = null
    for (let i = 0; i < 12 && (!item || !item.setId); i++) item = generateItem(zone.dropTier, ms.rarity, null, 0, null)
    this._storeItemOrSalvage(item)
    const rarityInfo = RARITIES[item.rarity] || RARITIES.rare
    const spTxt = ms.skillPoints ? ` / +${ms.skillPoints} 技能點` : ''
    const msg = `🏁 ${zone.name} 第 ${ms.wave} 波里程碑：+${crystals} 星晶${spTxt}，獲得 [${rarityInfo.label}] ${item.name}`
    this._notify(msg, '#ffd670')
    this._pushChat('系統', msg, 'system')
    this._pushLootFeed(`🏁 第 ${ms.wave} 波里程碑：${item.name}`, rarityInfo.color, item.rarity)
    soundEngine.playLoot(item.rarity)
    paid.push({ wave: ms.wave, crystals, skillPoints: ms.skillPoints || 0, itemId: item.id })
  }
  if (paid.length) this._saveState()
  return paid
}

/** @this {GameEngine} */
export function _updateSporeNest(mob, dt) {
  const A = MOB_ATTACKS.spore_nest
  mob.vx = 0
  mob.vy = 0
  mob.stridePhase = (mob.stridePhase || 0) + dt * 2.2
  mob._spawnCd -= dt
  if (mob._spawnCd <= 0) {
    mob._spawnCd = A.spawnCd
    const children = this.mobs.filter((m) => m.alive && m._parentNestId === mob.id).length
    if (children < A.maxChildren) {
      const a = Math.random() * Math.PI * 2
      const scaleOpts = this._isZoneScaledMode()
        ? { scaleMode: this.stageModeId }
        : { scaleMode: 'tower', floor: this.towerFloor || this.riftDepth }
      const child = this._spawnMob('crawler', mob.x + Math.cos(a) * 5, mob.y + Math.sin(a) * 5, {
        ...scaleOpts,
        hpMult: A.childHpMult,
        scale: A.childScale,
        isMini: true,
        parentNestId: mob.id,
      })
      child.name = '孢囊幼獸'
      this.mobs.push(child)
      mob.attackAnim = 0.45
      mob.attackDuration = 0.45
      this._spawnVfx({ type: 'ring', x: mob.x, y: mob.y, radius: 7, color: mob.color, duration: 0.4 })
      if (this.settings.effects) this._spawnParticles(mob.x, mob.y, 8, '#d59bff', 'diamond', 14)
    }
  }
  // pulses faster right before it hatches
  mob.animState = mob.attackAnim > 0 ? 'attack' : mob._spawnCd < 0.8 ? 'windup' : 'idle'
  mob.windupTimer = 0
}

// 爆裂爬獸: the blast also hurts nearby mobs (not elites / imps), then the bomber is gone.
/** @this {GameEngine} */
export function _resolveBomberBlast(t, owner) {
  const A = MOB_ATTACKS.bomber
  this._spawnVfx({ type: 'nova', x: t.x, y: t.y, radius: t.radius * 1.15, color: '#ffb36b', duration: 0.5 })
  if (this.settings.effects) this._spawnParticles(t.x, t.y, 22, '#ff7a3d', 'spark', 28)
  for (const m of this.mobs) {
    if (!m.alive || m === owner || m.kind === 'boss' || m.kind === 'treasure_imp') continue
    if (dist(m.x, m.y, t.x, t.y) > t.radius + m.radius) continue
    const dmg = Math.max(1, Math.round(m.maxHp * A.mobDmgPct))
    m.hp -= dmg
    m.hitFlash = 0.12
    this._spawnFloatingText(`-${dmg}`, m.x, m.y - m.radius - 2, '#ff9a5c', 12, false, false)
    if (m.hp <= 0) {
      m.hp = 0
      this._handleMobDeath(m)
    }
  }
  if (owner && owner.alive) {
    owner.hp = 0
    this._handleMobDeath(owner)
  }
}
