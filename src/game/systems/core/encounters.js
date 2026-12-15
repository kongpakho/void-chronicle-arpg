import { ECONOMY, ELITE_AFFIXES, EXPLORE_ZONES, MOB_ATTACKS, MOB_TEMPLATES, RIFT_ANOMALIES, WORLD_BOUNDS, clamp, getBossConfig } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { shuffleCopy } from '../../rng.js'
import { ZONE_ATK_EXPONENT, nextId, SHRINE_DEFS } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== MOB, WAVE, CHEST & SHRINE SPAWNING ====================

/** @this {GameEngine} */
export function _spawnMob(kind, x, y, opts = {}) {
  const tpl = MOB_TEMPLATES[kind] || MOB_TEMPLATES.crawler
  const mode = opts.scaleMode || this.stageModeId
  let hpScale = 1.0
  let atkScale = 1.0
  let levelNum = 1
  let tierNum = 1

  if (mode === 'explore' || mode === 'zone_boss') {
    const zone = EXPLORE_ZONES.find((z) => z.id === this.activeZoneId) || EXPLORE_ZONES[0]
    // Zone Boss fights scale like a deep explore wave (wave 7) on top of their own multipliers
    const waveEq = mode === 'zone_boss' ? 7 : this.wave
    tierNum = zone.dropTier
    // v4: zone strength scales with its recommended CP (zone 1 = 1.0x), so CP gates zones
    const zoneScale = zone.recCp / EXPLORE_ZONES[0].recCp
    const waveRamp = 1 + Math.min(12, Math.max(0, waveEq - 1)) * 0.045
    hpScale = zoneScale * waveRamp
    atkScale = Math.pow(zoneScale, ZONE_ATK_EXPONENT) * (1 + Math.min(10, Math.max(0, waveEq - 1)) * 0.025)
    levelNum = Math.max(1, zone.dropTier * 2 + Math.floor((waveEq - 1) / 3) + (mode === 'zone_boss' ? 2 : 0))
    if (mode === 'explore') {
      hpScale *= ECONOMY.exploreHpMult
      atkScale *= ECONOMY.exploreAtkMult * Math.pow(zoneScale, ECONOMY.exploreAtkZoneExp)
    }
  } else {
    // Tower & Trial tight scaling: 1 + (floor - 1) * 0.24 HP & 1 + (floor - 1) * 0.19 ATK
    const floor = Math.max(1, opts.floor || this.towerFloor || this.riftDepth || 1)
    tierNum = Math.max(1, Math.floor(floor / 2) + 1)
    hpScale = 1 + (floor - 1) * 0.24
    atkScale = 1 + (floor - 1) * 0.19
    levelNum = floor * 2 + (kind === 'boss' ? 2 : 0)
  }

  let maxHp = Math.round(tpl.baseHp * hpScale * (opts.hpMult || 1.0))
  const maxStagger =
    kind === 'boss'
      ? Math.round(170 + tierNum * 28)
      : kind === 'guardian' || kind === 'charger'
        ? 75
        : kind === 'treasure_imp'
          ? 35
          : kind === 'spore_nest'
            ? 60
            : 40

  let name = tpl.name
  let color = tpl.color
  let speed = tpl.speed
  let bossId = null
  let bossTitle = null
  let phase2Color = '#ff3864'
  let patterns = null

  if (kind === 'boss') {
    const cfg = getBossConfig(tierNum, opts.forcedBossId || null)
    bossId = cfg.id
    name = cfg.name
    bossTitle = cfg.title
    color = cfg.color
    phase2Color = cfg.phase2Color
    patterns = cfg.patterns
  }

  let affix = null
  let affixLabel = null
  let affixColor = null
  if (opts.rollAffix && kind !== 'boss' && kind !== 'treasure_imp') {
    const rolled = ELITE_AFFIXES[Math.floor(Math.random() * ELITE_AFFIXES.length)]
    if (rolled) {
      affix = rolled.id
      affixLabel = rolled.label
      affixColor = rolled.color
      name = `[${rolled.label}] ${name}`
      maxHp = Math.round(maxHp * rolled.hpMult)
      speed *= rolled.speedMult
    }
  }

  return {
    id: nextId('mob'),
    name,
    kind: tpl.kind,
    bossId,
    bossTitle,
    level: levelNum,
    color,
    _phase2Color: phase2Color,
    _patterns: patterns,
    affix,
    affixLabel,
    affixColor,
    _affixTimer: 2.5 + Math.random() * 2.0,
    _isMini: Boolean(opts.isMini),
    x: clamp(x, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3),
    y: clamp(y, WORLD_BOUNDS.minY + 3, WORLD_BOUNDS.maxY - 3),
    vx: 0,
    vy: 0,
    hp: maxHp,
    maxHp,
    stagger: maxStagger,
    maxStagger,
    stunTimer: 0,
    frostTimer: 0, // legacy mirror of the chill timer (renderer tint), see _tickMobStatuses
    phase: 1,
    markTimer: 0,
    // v6 statuses
    statuses: {},
    frozenTimer: 0,
    meltTimer: 0,
    affinityId: kind === 'boss' && !opts.zoneElite ? opts.affinityId || bossId : null,
    _reactCd: {},
    _shockCd: 0,
    _burnTick: 0,
    _dotText: 0,
    _dotTextTimer: 0,
    hitFlash: 0,
    radius: tpl.radius * (opts.scale || 1.0),
    attackAnim: 0,
    attackDuration: 0.38,
    windupTimer: 0,
    windupDuration: 0,
    animState: 'idle',
    stridePhase: Math.random() * Math.PI * 2,
    lungeAngle: 0,
    _stepTimer: 0,
    scale: opts.scale || (kind === 'boss' ? 1.35 : 1.0),
    alive: true,
    _atkCd: (1.1 + Math.random() * 1.0) * (affix === 'swift' ? 0.8 : 1.0),
    _patternIdx: 0,
    _patternCd: 2.6,
    _speed: speed,
    _preferredDist: tpl.preferredDist,
    _baseAtk: Math.round(tpl.baseAtk * atkScale * (opts.atkMult || 1.0)),
    _exp: Math.max(1, Math.round(tpl.exp * ECONOMY.killExpMult * (1 + (tierNum - 1) * 0.22) * (opts.isMini ? 0.45 : 1.0))),
    _gold: Math.max(1, Math.round((tpl.gold || 16) * ECONOMY.killGoldMult * (1 + (tierNum - 1) * 0.2) * (opts.isMini ? 0.4 : 1.0))),
    _crystals: Math.max(1, Math.round((tpl.crystals || 3) * ECONOMY.killCrystalMult * (1 + (tierNum - 1) * 0.18) * (opts.isMini ? 0.4 : 1.0))),
    _isZoneElite: Boolean(opts.zoneElite),
    // v5 combat state
    hurtTimer: 0,
    staggered: false,
    staggeredTimer: 0,
    guardActive: tpl.kind === 'guardian',
    guardAngle: Math.PI,
    guardArc: MOB_ATTACKS.guardian.frontArc,
    wardShield: affix === 'shielded' ? Math.round(maxHp * 0.3) : 0,
    wardShieldMax: affix === 'shielded' ? Math.round(maxHp * 0.3) : 0,
    wardShieldTimer: affix === 'shielded' ? 8.0 : 0,
    wardShieldSourceId: null,
    brokenTimer: 0,
    brokenDuration: MOB_ATTACKS.boss.brokenDuration,
    invulnTimer: 0,
    enraged: false,
    _shieldCd: tpl.kind === 'warden' ? 2.5 + Math.random() * 1.5 : 0,
    _lastPattern: null,
    // early content kinds
    _spawnCd: tpl.kind === 'spore_nest' ? MOB_ATTACKS.spore_nest.firstSpawn : 0,
    _parentNestId: opts.parentNestId || null,
    _staggerDmgMult: null,
    _punishCounted: false,
  }
}

/** @this {GameEngine} */
export function _spawnEdgeMob(kind, idx, total, opts = {}) {
  const angle = (idx / Math.max(1, total)) * Math.PI * 2 + Math.random() * 0.55
  const r = 24 + Math.random() * 14
  const x = clamp(this.hero.x + Math.cos(angle) * r, WORLD_BOUNDS.minX + 4, WORLD_BOUNDS.maxX - 4)
  const y = clamp(this.hero.y + Math.sin(angle) * r * 0.78, WORLD_BOUNDS.minY + 4, WORLD_BOUNDS.maxY - 4)
  return this._spawnMob(kind, x, y, opts)
}

/** @this {GameEngine} */
export function _spawnExploreWave(waveNum) {
  const zone = EXPLORE_ZONES.find((z) => z.id === this.activeZoneId) || EXPLORE_ZONES[0]
  this.wave = Math.max(1, waveNum)
  const prog = this.zoneProgress[zone.id] || { unlocked: true, cleared: false, clears: 0, wave: 1 }
  if (this.wave > (prog.wave || 1)) {
    prog.wave = this.wave
    this.zoneProgress[zone.id] = prog
  }
  this.waveState = 'combat'
  this.telegraphs = []
  this.projectiles = this.projectiles.filter((p) => p.friendly)
  this.mobs = []
  this._setupHazards(zone)

  const isBossWave = this.wave % 3 === 0
  if (isBossWave) {
    const bossCfg = getBossConfig(zone.tier, zone.bossId)
    const bossX = clamp(this.hero.x < 50 ? 72 : 28, WORLD_BOUNDS.minX + 8, WORLD_BOUNDS.maxX - 8)
    const bossY = 44
    const boss = this._spawnMob('boss', bossX, bossY, {
      scaleMode: 'explore',
      forcedBossId: zone.bossId,
      hpMult: 0.92,
      zoneElite: true,
    })
    // The explore elite is a vanguard of the zone boss, not the 討伐戰 boss itself
    boss.name = zone.eliteName || `${bossCfg.name}的先遣`
    boss.bossTitle = 'Zone Elite'
    this.mobs.push(boss)
    this.waveEvent = null
    // 試煉｜無傷菁英: any damage taken while this elite lives breaks the streak
    this._flawlessEliteId = boss.id
    this._flawlessEliteHit = false
    const escorts = zone.mobs.slice(0, 2)
    escorts.forEach((k, idx) => {
      this.mobs.push(
        this._spawnMob(k, bossX + (idx === 0 ? -12 : 12), bossY + (idx === 0 ? 10 : -10), {
          scaleMode: 'explore',
          rollAffix: zone.tier >= 2,
        })
      )
    })
    this.targetId = boss.id
    soundEngine.setBossIntensity(true)
    soundEngine.playBossRoar()
    this._addShake(0.6)
    this._setBanner(`⚠ 區域菁英｜${boss.name}`, `${zone.name} 第 ${this.wave} 波・${bossCfg.name}的先遣部隊`, 3.0, true)
  } else {
    const count = 5 + (zone.tier >= 3 ? 1 : 0)
    // the event announced on the previous wave-clear banner, if any (see _waveClearPreview)
  const pre = this._nextWaveEvent
  this._nextWaveEvent = null
  const event = pre && pre.wave === this.wave && typeof this._forceWaveEvent !== 'string' ? pre.event : this._rollWaveEvent(zone)
    this.waveEvent = event ? { id: event.id, name: event.name, color: event.color } : null
    const spawnNormal = (n, forceAffix = false) => {
      // random start in the roster so short event waves still rotate through every kind
      const offset = n < zone.mobs.length ? Math.floor(Math.random() * zone.mobs.length) : 0
      for (let i = 0; i < n; i++) {
        const k = zone.mobs[(i + offset) % zone.mobs.length]
        const rollAffix = forceAffix || (zone.tier >= 2 && k === 'guardian') || (zone.tier >= 3 && Math.random() < 0.35)
        this.mobs.push(this._spawnEdgeMob(k, i, n, { scaleMode: 'explore', rollAffix }))
      }
    }
    const spawnImp = () => this.mobs.push(this._spawnEdgeMob('treasure_imp', Math.floor(Math.random() * 6), 6, { scaleMode: 'explore' }))

    if (!event) {
      spawnNormal(count)
      for (const sp of zone.specialMobs || []) {
        if (this.wave >= (sp.minWave || 1) && Math.random() < sp.chance) {
          this.mobs.push(this._spawnEdgeMob(sp.kind, Math.floor(Math.random() * 6), 6, { scaleMode: 'explore' }))
        }
      }
      if (Math.random() < 0.18 + zone.tier * 0.04) {
        spawnImp()
        this._notify('💎 虛空星盜出沒！快擊倒它搶奪秘寶！', '#ffd670')
      }
      this._setBanner(`${zone.name}｜第 ${this.wave} 波`, `${zone.qualityLabel || '全系列套裝掉落'}・隨時可撤回據點`, 2.4)
    } else {
      if (event.id === 'ambush') {
        // tight ring around the hero
        const n = count + 2
        for (let i = 0; i < n; i++) {
          const k = zone.mobs[i % zone.mobs.length]
          const a = (i / n) * Math.PI * 2 + Math.random() * 0.3
          const r = 15 + Math.random() * 3
          this.mobs.push(
            this._spawnMob(k, this.hero.x + Math.cos(a) * r, this.hero.y + Math.sin(a) * r * 0.8, {
              scaleMode: 'explore',
              rollAffix: zone.tier >= 2 && k === 'guardian',
            })
          )
        }
      } else if (event.id === 'nest_cluster') {
        for (let i = 0; i < 2; i++) this.mobs.push(this._spawnEdgeMob('spore_nest', i * 3, 6, { scaleMode: 'explore' }))
        spawnNormal(3)
      } else if (event.id === 'imp_rush') {
        spawnNormal(3)
        for (let i = 0; i < 3; i++) spawnImp()
      } else if (event.id === 'elite_duo') {
        spawnNormal(2)
        spawnNormal(2, true)
      } else if (event.id === 'charge_line') {
        for (let i = 0; i < 3; i++) this.mobs.push(this._spawnEdgeMob('charger', i * 2, 6, { scaleMode: 'explore' }))
        spawnNormal(2)
      } else if (event.id === 'crimson_snipers') {
        for (let i = 0; i < 2; i++) this.mobs.push(this._spawnEdgeMob('sniper', i * 3, 6, { scaleMode: 'explore', rollAffix: i === 0 }))
        this.mobs.push(this._spawnEdgeMob('warden', 2, 6, { scaleMode: 'explore' }))
        spawnNormal(2)
      } else if (event.id === 'void_phalanx') {
        for (let i = 0; i < 2; i++) this.mobs.push(this._spawnEdgeMob('guardian', i * 2, 6, { scaleMode: 'explore', rollAffix: true }))
        this.mobs.push(this._spawnEdgeMob('warden', 3, 6, { scaleMode: 'explore' }))
        this.mobs.push(this._spawnEdgeMob('sniper', 5, 6, { scaleMode: 'explore' }))
      } else {
        spawnNormal(count)
      }
      soundEngine.playTelegraph()
      this._setBanner(`⚡ 波次事件｜${event.name}`, `${zone.name} 第 ${this.wave} 波・${event.desc}`, 2.8, true)
      this._pushChat('戰鬥', `波次事件「${event.name}」：${event.desc}`, 'combat')
    }
    soundEngine.setBossIntensity(false)
  }

  this._ensureValidTarget()
}

/** @this {GameEngine} */
export function _spawnTowerWave(waveNum) {
  this.wave = clamp(waveNum, 1, 2)
  this.waveState = 'combat'
  this.telegraphs = []
  this.projectiles = this.projectiles.filter((p) => p.friendly)
  this.mobs = []

  const isBossFloor = this.towerFloor % 5 === 0
  const anom = RIFT_ANOMALIES.find((a) => a.id === this.anomalyId) || RIFT_ANOMALIES[0]
  const anomSuffix = anom.id !== 'none' ? ` · 異常：${anom.name}` : ''

  if (this.wave === 1) {
    const pack =
      this.towerFloor >= 12
        ? ['hound', 'guardian', 'archer', 'warden', 'sniper', 'charger']
        : this.towerFloor >= 7
          ? ['crawler', 'hound', 'guardian', 'archer', 'warden', 'bomber']
          : this.towerFloor >= 4
            ? ['crawler', 'hound', 'archer', 'guardian', 'bomber']
            : ['crawler', 'crawler', 'hound', 'archer', 'hound']
    pack.forEach((k, i) => {
      const rollAffix = this.towerFloor >= 3 && (k === 'guardian' || k === 'charger' || Math.random() < 0.25)
      this.mobs.push(this._spawnEdgeMob(k, i, pack.length, { scaleMode: 'tower', floor: this.towerFloor, rollAffix }))
    })
    soundEngine.setBossIntensity(false)
    this._setBanner(
      `深淵高塔 第 ${this.towerFloor} 層｜WAVE 1/2`,
      `${isBossFloor ? '⚠ 守關頭目層前哨' : '先遣守軍來襲'}${anomSuffix}`,
      2.5
    )
  } else if (isBossFloor) {
    const bossIdx = Math.max(1, Math.floor(this.towerFloor / 5))
    const bossCfg = getBossConfig(bossIdx)
    const bossX = clamp(this.hero.x < 50 ? 72 : 28, WORLD_BOUNDS.minX + 8, WORLD_BOUNDS.maxX - 8)
    const bossY = 44
    const boss = this._spawnMob('boss', bossX, bossY, {
      scaleMode: 'tower',
      floor: this.towerFloor,
      forcedBossId: bossCfg.id,
    })
    this.mobs.push(boss)
    this.mobs.push(
      this._spawnMob('guardian', bossX - 12, bossY + 11, {
        scaleMode: 'tower',
        floor: this.towerFloor,
        rollAffix: true,
      })
    )
    this.mobs.push(
      this._spawnMob(this.towerFloor >= 10 ? 'warden' : 'hound', bossX + 12, bossY - 10, {
        scaleMode: 'tower',
        floor: this.towerFloor,
        rollAffix: this.towerFloor >= 10,
      })
    )
    this.targetId = boss.id
    soundEngine.setBossIntensity(true)
    soundEngine.playBossRoar()
    this._addShake(0.7)
    this._setBanner(
      `⚠ 守關頭目｜${bossCfg.name}`,
      `深淵高塔 第 ${this.towerFloor} 層・擊破必獲 ❖ 星淵核心！`,
      3.2,
      true
    )
  } else {
    const pack =
      this.towerFloor >= 10
        ? ['guardian', 'charger', 'warden', 'sniper', 'bomber']
        : this.towerFloor >= 5
          ? ['hound', 'guardian', 'archer', 'warden', 'charger']
          : ['crawler', 'hound', 'archer', 'guardian', 'guardian']
    pack.forEach((k, i) => {
      const rollAffix = k === 'guardian' || k === 'charger' || (this.towerFloor >= 4 && Math.random() < 0.35)
      this.mobs.push(this._spawnEdgeMob(k, i, pack.length, { scaleMode: 'tower', floor: this.towerFloor, rollAffix }))
    })
    if (Math.random() < 0.25) {
      this.mobs.push(this._spawnEdgeMob('treasure_imp', 0, 1, { scaleMode: 'tower', floor: this.towerFloor }))
      this._notify('💎 虛空星盜闖入高塔！', '#ffd670')
    }
    soundEngine.setBossIntensity(false)
    this._setBanner(`深淵高塔 第 ${this.towerFloor} 層｜WAVE 2/2`, `菁英守衛集結${anomSuffix}`, 2.5)
  }

  this._ensureValidTarget()
}

/** @this {GameEngine} */
export function _spawnChest(x, y, rarity = 'legendary', opts = {}) {
  const cx = clamp(x, WORLD_BOUNDS.minX + 6, WORLD_BOUNDS.maxX - 6)
  const cy = clamp(y, WORLD_BOUNDS.minY + 6, WORLD_BOUNDS.maxY - 6)
  const chest = {
    id: nextId('chest'),
    x: cx,
    y: cy,
    rarity,
    opened: false,
    age: 0,
    label: rarity === 'mythic' ? '神話秘寶箱' : '黃金秘寶箱',
    itemCount: opts.itemCount ?? null,
  }
  this.chests.push(chest)
  this._spawnVfx({ type: 'ring', x: cx, y: cy, radius: 9, color: '#ffd670', duration: 0.45 })
  this._spawnParticles(cx, cy, 12, '#ffd670', 'diamond', 16)
  return chest
}

/** @this {GameEngine} */
export function _spawnStageShrines() {
  this.shrines = []
  const kinds = shuffleCopy(['fury', 'heal', 'bomb'])
  const count = Math.random() < 0.55 ? 2 : 1
  for (let i = 0; i < count; i++) {
    const def = SHRINE_DEFS[kinds[i]]
    const sx = i === 0 ? 22 + Math.random() * 16 : 62 + Math.random() * 16
    const sy = 26 + Math.random() * 46
    this.shrines.push({
      id: nextId('shrine'),
      kind: def.kind,
      name: def.name,
      icon: def.icon,
      color: def.color,
      x: clamp(sx, WORLD_BOUNDS.minX + 7, WORLD_BOUNDS.maxX - 7),
      y: clamp(sy, WORLD_BOUNDS.minY + 7, WORLD_BOUNDS.maxY - 7),
      radius: 4.5,
      used: false,
      age: 0,
    })
  }
}
