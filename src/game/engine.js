import {
  BLESSINGS,
  BOSS_ROSTER,
  ECONOMY,
  EXPLORE_DROPS,
  ELITE_AFFIXES,
  EQUIP_SLOTS,
  EXPLORE_ZONES,
  EXTRA_SKILLS,
  GEAR_SETS,
  GEAR_SET_LIST,
  GUILD_BUFFS,
  HUB_STATIONS,
  INITIAL_QUESTS,
  ITEM_ASPECTS,
  MATERIALS,
  MATERIAL_EXCHANGE,
  MOB_TEMPLATES,
  OFFLINE_REWARD_RULES,
  RARITIES,
  RIFT_ANOMALIES,
  SET_CRAFT_MATERIAL,
  SHOP_ITEMS,
  SKILLS,
  SKILL_RUNES,
  STAGE_MODES,
  TRIAL_MODES,
  WORLD_BOUNDS,
  ZONE_BOSS_CONFIG,
  clamp,
  createStarterEquipment,
  econScale,
  expForLevel,
  generateItem,
  getBossConfig,
  getComboRank,
  getItemPower,
  getZoneTheme,
  rollRandomAspect,
} from './constants.js'
import { soundEngine } from './audio.js'
import { createRng, shuffleCopy } from './rng.js'
import {
  MAX_ENHANCE,
  getItemSalvageCrystals,
  getItemSellGold,
  isAutoSold,
  itemSummary,
  normalizeItem,
} from './items.js'
import {
  effectiveOfflineSeconds,
  estimateFarmRate,
  mergeRewardBundles,
  rollKillMaterials,
  simulateIdle,
} from './idle.js'
import { applySaveData, buildSavePayload, clearSave, defaultZoneProgress, readSave, writeSave } from './save.js'

const MAX_PARTICLES = 300
const MAX_FLOATING_TEXTS = 44
const BASE_MAX_INVENTORY = 120
const MAX_CHAT = 60
const ENHANCE_TROPHY_FROM = 10 // levels +11..+15 also cost one boss trophy
const ZONE_ORDER = EXPLORE_ZONES.map((z) => z.id)
const ZONE_ATK_EXPONENT = 1.0 // mob damage vs zone recommended CP
const RESPEC_GOLD_COST = ECONOMY.respecGold

let uidCounter = 1
function nextId(prefix = 'id') {
  uidCounter += 1
  return `${prefix}-${uidCounter}`
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1)
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq <= 1e-6) return dist(px, py, x1, y1)
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1)
  return dist(px, py, x1 + t * dx, y1 + t * dy)
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj))
}

const SHRINE_DEFS = {
  fury: { kind: 'fury', name: '狂暴星柱', icon: '🔥', color: '#ff835c' },
  heal: { kind: 'heal', name: '治癒星泉', icon: '✚', color: '#71e0a0' },
  bomb: { kind: 'bomb', name: '裂隙爆晶', icon: '💥', color: '#72ebff' },
}

export class GameEngine {
  constructor() {
    this._initDefaults()
    this._loadSave()
    this._recomputeMaxHp(true)
    this._enterHubState(false)
    this._pushChat('系統', '歡迎來到 VOID CHRONICLE 4.0。探索區可開啟自動戰鬥掛機刷素材；討伐戰與高塔需親手挑戰。輸入 /help 查看指令。', 'system')
    this._applyLoadedSaveMeta()
    if (this._pendingVeteranNotice) {
      this._pendingVeteranNotice = false
      const msg = '🎉 偵測到 2.0 遺跡戰線老兵紀錄！已發放【老兵轉生禮包】：+800 星幣、+120 星晶、+2 星淵核心、+3 技能點！'
      this._notify(msg, '#ffd670')
      this._pushChat('系統', msg, 'system')
      this._saveState()
    }
  }

  _initDefaults() {
    this.time = 0
    this.timeScale = 1.0
    this.camera = { x: 50, y: 50 }
    this.screenShake = 0
    this.screenFlash = { color: '#ffffff', alpha: 0 }

    // 3.0 Hub vs Combat Scene & Progression
    this.scene = 'hub' // 'hub' | 'combat'
    this.stageModeId = 'hub'
    this.waveState = 'hub' // 'hub' | 'combat' | 'transition' | 'cleared' | 'failed'
    this.activeZoneId = null
    this.activeTrialId = null
    this.towerFloor = 1
    this.highestTowerFloor = 0
    this.riftDepth = 1
    this.zoneThemeIndex = 1
    this.wave = 1
    this.maxWave = 0
    this._waveTimer = 0
    this.stageTimer = 0
    this.stageKills = 0
    this.anomalyId = 'none'
    this.lastClearSummary = null

    this.bannerText = ''
    this.bannerSub = ''
    this._bannerTimer = 0

    // Run-scoped Tower blessings (reset when returning to Hub)
    this.blessings = {}
    this.pendingBlessings = []
    this.routeChoices = []

    // 3-Currency Economy & Progression
    this.level = 1
    this.exp = 0
    this.expMax = expForLevel(1)
    this.gold = 1200
    this.crystals = 150
    this.cores = 0
    this.skillPoints = 1
    this.resonance = 0
    this._veteranGiftClaimed = false
    this._pendingVeteranNotice = false

    // Inventory, Blacksmith Pity & Merchant
    this.maxInventory = BASE_MAX_INVENTORY
    this.shopPurchases = { bag_expand: 0 }
    this.activeElixirs = [] // Bought in Hub, consumed into combatElixirs upon entering combat
    this.combatElixirs = [] // Active for current sortie, cleared on returnToHub
    this.enhancePity = {
      weapon: 0,
      helm: 0,
      armor: 0,
      bracer: 0,
      ring: 0,
      core: 0,
    }

    // Auto-battle preference. It only takes effect inside explore zones (AFK farming).
    this.auto = false

    // v4: materials, zone progression & AFK farming
    this.materials = {}
    this.zoneProgress = defaultZoneProgress()
    this.farmSession = null
    this.pendingOfflineReward = null
    this.afkZoneId = null
    this._pageHidden = false
    this._hiddenAt = null
    this._hiddenZoneId = null
    this._loadedSaveMeta = null
    this._rng = createRng(Date.now() ^ 0x5f3759df)

    this.combo = 0
    this._comboTimer = 0

    this.settings = {
      effects: true,
      numbers: true,
      pickup: true,
      sfx: true,
      bgm: false,
      shake: true,
      autoSellRarity: 'off', // 'off' | 'common' | 'rare'
    }

    this.equipment = createStarterEquipment()
    this.inventory = []
    this.skillLevels = { '1': 1, '2': 1, '3': 1, '4': 1, '5': 1 }
    this.skillRunes = { '1': 'default', '2': 'default', '3': 'default', '4': 'default', '5': 'default' }
    this.unlockedRunes = {
      '1': ['default'],
      '2': ['default'],
      '3': ['default'],
      '4': ['default'],
      '5': ['default'],
    }
    this.guildBuffLevels = { atkAura: 0, critArray: 0, lootMatrix: 0 }
    this.quests = deepClone(INITIAL_QUESTS)

    this.cooldowns = {
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0,
      '5': 0,
      dash: 0,
      ult: 0,
    }

    this.statsTotals = {
      totalKills: 0,
      bossesSlain: 0,
      maxCombo: 0,
      perfectDodges: 0,
    }

    this._dpsSamples = []
    this._critBuffTimer = 0
    this._dashCritTimer = 0
    this._flameThornsTimer = 0
    this._flameThornsTick = 0
    this._chronoTimer = 0
    this._bloodFuryTimer = 0
    this._furyShrineTimer = 0
    this._shadowVulnTimer = 0
    this._basicAtkTimer = 0
    this._basicAtkCount = 0
    this._meteorRainTimer = 4.0
    this._autoSkillTimer = 0.4
    this._saveTimer = 0
    this._reviveTimer = 0
    this._survivalSpawnTimer = 0
    this._vortexPull = null
    this._ultStrikes = []
    this._delayedEvents = []

    this.hero = {
      x: 50,
      y: 56,
      vx: 0,
      vy: 0,
      facing: 'right',
      aimAngle: 0,
      hp: 340,
      maxHp: 340,
      shield: 0,
      maxShield: 0,
      shieldTimer: 0,
      speedBoostTimer: 0,
      iFrames: 0,
      dashTimer: 0,
      action: 'idle',
      actionTimer: 0,
      actionDuration: 0.3,
      comboStep: 0,
      stridePhase: 0,
      _footstepTimer: 0,
      hitFlash: 0,
      cloakTrail: [],
      isDead: false,
    }

    this.keys = {
      w: false,
      a: false,
      s: false,
      d: false,
      arrowup: false,
      arrowdown: false,
      arrowleft: false,
      arrowright: false,
    }

    this.pointerWorld = { x: 56, y: 50 }
    this.moveMarker = null
    this.targetId = null

    this.mobs = []
    this.allies = [] // v4: single-player, no fake MMO allies (renderer reads this)
    this.sentinels = []
    this.orbitBlades = []
    this.zones = []
    this.chests = []
    this.shrines = []
    this.lootDrops = []
    this.telegraphs = []
    this.projectiles = []
    this.vfx = []
    this.particles = []
    this.afterimages = []
    this.floatingTexts = []
    this.chat = []
    this.notifications = []
  }

  // ==================== SAVE / LOAD & 2.0 VETERAN MIGRATION ====================

  _normalizeItem(item) {
    return normalizeItem(item)
  }

  _loadSave() {
    const { data, migratedFrom, legacyV1 } = readSave()
    if (!data) {
      if (legacyV1) {
        // One-time Veteran Migration Gift if 2.0 save exists!
        this.gold += 800
        this.crystals += 120
        this.cores += 2
        this.skillPoints += 3
        this._veteranGiftClaimed = true
        this._pendingVeteranNotice = true
      }
      return
    }
    try {
      applySaveData(this, data)
      this._loadedSaveMeta = {
        migratedFrom,
        lastSeen: typeof data.lastSeen === 'number' ? data.lastSeen : null,
        afkState: data.afkState && typeof data.afkState === 'object' ? data.afkState : null,
        needsZoneGrandfather: Boolean(data._migratedFromV3) || !data.zoneProgress,
      }
    } catch {
      // Ignore corrupt save data
    }
    soundEngine.setSfxEnabled(this.settings.sfx)
    soundEngine.setBgmEnabled(this.settings.bgm)
  }

  _saveState() {
    writeSave(buildSavePayload(this))
  }

  resetSave() {
    clearSave()
    this._initDefaults()
    this._recomputeMaxHp(true)
    this._enterHubState(false)
    soundEngine.setBossIntensity(false)
    this._notify('已重置遊戲存檔', '#70e8ff')
    this._pushChat('系統', '已重置存檔，回到星墜觀測據點。', 'system')
  }

  // ==================== BUILD HELPERS: GEAR SETS, ASPECTS, BLESSINGS, RUNES ====================

  _getBlessingStacks(id) {
    return this.blessings[id] || 0
  }

  _getSkillRune(skillKey) {
    return this.skillRunes[String(skillKey)] || 'default'
  }

  _hasCombatElixir(elixirId) {
    return this.combatElixirs.includes(elixirId)
  }

  _getGearSetCounts() {
    const counts = {}
    for (const def of GEAR_SET_LIST) counts[def.id] = 0
    for (const item of Object.values(this.equipment)) {
      if (item && item.setId && counts[item.setId] !== undefined) {
        counts[item.setId] += 1
      }
    }
    return counts
  }

  getActiveSets() {
    const counts = this._getGearSetCounts()
    return GEAR_SET_LIST.map((def) => {
      const count = counts[def.id] || 0
      return {
        ...def,
        count,
        has2: count >= 2,
        has4: count >= 4,
      }
    }).filter((s) => s.count > 0)
  }

  _getActiveAspectIdSet() {
    const set = new Set()
    for (const item of Object.values(this.equipment)) {
      if (item && item.aspect && ITEM_ASPECTS[item.aspect]) {
        set.add(item.aspect)
      }
    }
    const counts = this._getGearSetCounts()
    if ((counts.storm || 0) >= 4 || this._getBlessingStacks('crit_storm') > 0) {
      set.add('chain_lightning')
    }
    return set
  }

  _hasAspect(aspectId) {
    return this._getActiveAspectIdSet().has(aspectId)
  }

  getActiveAspects() {
    const ids = Array.from(this._getActiveAspectIdSet())
    return ids.map((id) => ({ ...ITEM_ASPECTS[id] }))
  }

  _isHeroInSanctuary() {
    for (const z of this.zones) {
      if (z.kind === 'sanctuary' && dist(this.hero.x, this.hero.y, z.x, z.y) <= z.radius) {
        return true
      }
    }
    return false
  }

  _gainResonance(baseAmount) {
    if (baseAmount <= 0) return
    const ultStacks = this._getBlessingStacks('ult_overcharge')
    let mult = 1 + ultStacks * 0.35
    if (this.anomalyId === 'resonance_surge') {
      mult *= 1.5
    }
    this.resonance = clamp(this.resonance + baseAmount * mult, 0, 100)
  }

  _getBonusHighRarityRate() {
    const lootLvl = this.guildBuffLevels.lootMatrix || 0
    const fortuneStacks = this._getBlessingStacks('loot_fortune')
    const anomalyBonus = this.anomalyId === 'golden_tide' ? 0.05 : 0
    const elixirBonus = this._hasCombatElixir('elixir_fortune') ? 0.07 : 0
    return lootLvl * 0.008 + fortuneStacks * 0.04 + anomalyBonus + elixirBonus
  }

  _getGoldDropMult() {
    const lootLvl = this.guildBuffLevels.lootMatrix || 0
    const fortuneStacks = this._getBlessingStacks('loot_fortune')
    const anomalyMult = this.anomalyId === 'golden_tide' ? 1.45 : 1.0
    const elixirMult = this._hasCombatElixir('elixir_fortune') ? 1.45 : 1.0
    const zoneBonus =
      this._isZoneScaledMode()
        ? (EXPLORE_ZONES.find((z) => z.id === this.activeZoneId)?.goldBonus || 1.0)
        : 1.0
    return (1 + lootLvl * 0.1) * (1 + fortuneStacks * 0.3) * anomalyMult * elixirMult * zoneBonus
  }

  _buildLightningPoints(x1, y1, x2, y2, segments = 6, jitter = 2.4) {
    const pts = [{ x: x1, y: y1 }]
    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.max(0.01, Math.hypot(dx, dy))
    const px = -dy / len
    const py = dx / len
    for (let i = 1; i < segments; i++) {
      const t = i / segments
      const offset = (Math.random() - 0.5) * 2 * jitter
      pts.push({
        x: x1 + dx * t + px * offset,
        y: y1 + dy * t + py * offset,
      })
    }
    pts.push({ x: x2, y: y2 })
    return pts
  }

  // ==================== GROUNDED 3.0 ARPG STATS & TRADE-OFFS ====================

  _computeStats() {
    const eqList = Object.values(this.equipment).filter(Boolean)
    let eqAtk = 0
    let eqHp = 0
    let eqDef = 0
    let eqCrit = 0
    let eqHaste = 0
    let setBonusCount = 0

    for (const item of eqList) {
      const enhMult = 1 + (item.enhance || 0) * 0.11
      eqAtk += (item.atk || 0) * enhMult
      eqHp += (item.hp || 0) * enhMult
      eqDef += (item.def || 0) * enhMult
      eqCrit += item.crit || 0
      eqHaste += item.haste || 0
      if (item.setId) setBonusCount += 1
    }

    const setCounts = this._getGearSetCounts()
    const storm2 = (setCounts.storm || 0) >= 2
    const storm4 = (setCounts.storm || 0) >= 4
    const blood2 = (setCounts.blood || 0) >= 2
    const blood4 = (setCounts.blood || 0) >= 4
    const bastion2 = (setCounts.bastion || 0) >= 2
    const bastion4 = (setCounts.bastion || 0) >= 4
    const fleet2 = (setCounts.fleet || 0) >= 2
    const fleet4 = (setCounts.fleet || 0) >= 4

    const isLowHp = this.hero.maxHp > 0 && this.hero.hp < this.hero.maxHp * 0.55
    const isShielded = this.hero.shield > 0

    // Base Lv.1 Hero stats (grounded progression)
    const baseHp = 340 + (this.level - 1) * 26
    const baseAtk = 26 + (this.level - 1) * 4.5
    const baseDef = 10 + (this.level - 1) * 2

    // Multipliers & Trade-off Cons
    let atkMult = 1 + (this.guildBuffLevels.atkAura || 0) * 0.04
    atkMult *= 1 + this._getBlessingStacks('atk_surge') * 0.14
    if (blood2) atkMult *= 1.18
    if (this._hasCombatElixir('elixir_fury')) atkMult *= 1.22

    let combatAtkBonus = 1.0
    if (this._isHeroInSanctuary()) combatAtkBonus += 0.26
    if (this._bloodFuryTimer > 0) combatAtkBonus += 0.36
    if (this._furyShrineTimer > 0) combatAtkBonus += 0.4
    const atk = Math.max(1, Math.round((baseAtk + eqAtk) * atkMult * combatAtkBonus))

    let hpMult = 1 + this._getBlessingStacks('vital_aegis') * 0.18
    if (storm2) hpMult *= 0.92 // Storm 2pc Con: -8% maxHp
    if (bastion2) hpMult *= 1.22 // Bastion 2pc Pro: +22% maxHp
    if (this._hasCombatElixir('elixir_bastion')) hpMult *= 1.25
    const maxHp = Math.max(100, Math.round((baseHp + eqHp) * hpMult))

    let defMult = 1.0
    if (storm4) defMult *= 0.85 // Storm 4pc Con: -15% DEF
    if (this._bloodFuryTimer > 0) defMult *= 0.75 // Blood Fury Con: -25% DEF
    if (this._hasCombatElixir('elixir_bastion')) defMult *= 1.25
    const def = Math.max(0, Math.round((baseDef + eqDef) * defMult))

    // Crit Chance: capped at 75% unless temporary Perfect Dodge / Dash Master buff pushes higher!
    const critArrayLvl = this.guildBuffLevels.critArray || 0
    const critStormStacks = this._getBlessingStacks('crit_storm')
    const anomalyCrit = this.anomalyId === 'crit_festival' ? 12 : 0
    const staticCrit = clamp(
      8 + eqCrit + critArrayLvl * 1.5 + critStormStacks * 6 + anomalyCrit + (storm2 ? 10 : 0),
      5,
      75
    )
    const tempCrit = (this._critBuffTimer > 0 ? 35 : 0) + (this._dashCritTimer > 0 ? 25 : 0)
    const critChance = clamp(staticCrit + tempCrit, 5, 100)

    const anomalyCritMult = this.anomalyId === 'crit_festival' ? 0.25 : 0
    const rawCritMult =
      1.55 +
      critArrayLvl * 0.05 +
      critStormStacks * 0.18 +
      anomalyCritMult +
      (this._hasCombatElixir('elixir_fury') ? 0.25 : 0) +
      (this._bloodFuryTimer > 0 ? 0.35 : 0) +
      (blood4 && isLowHp ? 0.3 : 0) -
      (bastion4 ? 0.18 : 0) // Bastion 4pc Con: -18% critMult
    const critMult = Number(Math.max(1.2, rawCritMult).toFixed(2))

    const cdAccelStacks = this._getBlessingStacks('cd_accel')
    const shrineHaste = this._furyShrineTimer > 0 ? 40 : 0
    const haste = Math.min(120, Math.round(eqHaste + (fleet2 ? 12 : 0) + cdAccelStacks * 18 + shrineHaste))

    // Secondary Build Modifiers
    let shieldMult = 1 + this._getBlessingStacks('vital_aegis') * 0.28
    if (blood2) shieldMult *= 0.75 // Blood 2pc Con: -25% shieldMult
    if (bastion2) shieldMult *= 1.3 // Bastion 2pc Pro: +30% shieldMult
    if (this._hasCombatElixir('elixir_bastion')) shieldMult *= 1.3

    let moveSpeedMult = 1.0
    if (storm4) moveSpeedMult *= 1.15 // Storm 4pc Pro: +15% speed
    if (bastion2) moveSpeedMult *= 0.92 // Bastion 2pc Con: -8% speed
    if (this._flameThornsTimer > 0 && isShielded) moveSpeedMult *= 0.88 // Flame Thorns Con: -12% speed while shielded
    if (this.hero.speedBoostTimer > 0) moveSpeedMult *= 1.16
    if (this.anomalyId === 'hyper_gravity') moveSpeedMult *= 1.2

    let dmgTakenMult = 1.0
    if (blood4) dmgTakenMult *= 1.12 // Blood 4pc Con: +12% dmg taken
    if (this._shadowVulnTimer > 0) dmgTakenMult *= 1.15 // Shadow Pierce Con: +15% dmg taken for 2s

    let lifestealPct = 0
    if (blood2) lifestealPct += 0.05
    if (this._hasAspect('lifesteal')) lifestealPct += 0.05
    if (this._bloodFuryTimer > 0) lifestealPct += 0.09

    const skillDmgMult = 1 + (storm2 ? 0.14 : 0)
    const basicDmgMult = fleet2 ? 0.85 : 1.0 // Fleet 2pc Con: -15% basic attack dmg
    const skill1DmgMult = fleet4 ? 0.85 : 1.0 // Fleet 4pc Con: -15% skill 1 dmg
    const summonDmgMult = (fleet2 ? 1.32 : 1.0) * (1 + this._getBlessingStacks('sentinel_fleet') * 0.22)
    const summonCapBonus = (fleet4 ? 1 : 0) + this._getBlessingStacks('sentinel_fleet')
    const summonDurMult = fleet4 ? 1.35 : 1.0
    const lowHpDmgMult = blood4 && isLowHp ? 1.32 : 1.0
    const staggerMult = 1 + this._getBlessingStacks('shatter_breaker') * 0.35 + (bastion4 && isShielded ? 0.45 : 0)
    const bastionThornsActive = bastion4 && isShielded

    const cp = Math.round(atk * 3.4 + maxHp * 0.42 + def * 3.0 + critChance * 14 + haste * 10 + (critMult - 1) * 120)

    const cutoff = this.time - 5.0
    this._dpsSamples = this._dpsSamples.filter((s) => s.t >= cutoff)
    const dmgSum = this._dpsSamples.reduce((acc, s) => acc + s.dmg, 0)
    const dps = Math.round(dmgSum / 5)

    return {
      cp,
      atk,
      def,
      maxHp,
      critChance: Number(critChance.toFixed(1)),
      critMult,
      haste,
      dps,
      shieldMult: Number(shieldMult.toFixed(2)),
      moveSpeedPct: Math.round(moveSpeedMult * 100),
      moveSpeedMult,
      dmgTakenMult,
      dmgTakenPct: Math.round(dmgTakenMult * 100),
      lifestealPct: Number((lifestealPct * 100).toFixed(1)),
      lifestealRate: lifestealPct,
      skillDmgMult,
      basicDmgMult,
      skill1DmgMult,
      summonDmgMult,
      summonCapBonus,
      summonDurMult,
      lowHpDmgMult,
      staggerMult,
      bastionThornsActive,
      totalKills: this.statsTotals.totalKills,
      bossesSlain: this.statsTotals.bossesSlain,
      maxCombo: this.statsTotals.maxCombo,
      perfectDodges: this.statsTotals.perfectDodges,
      setBonusCount,
    }
  }

  _recomputeMaxHp(fullHeal = false) {
    const stats = this._computeStats()
    const prevMax = this.hero.maxHp || stats.maxHp
    this.hero.maxHp = stats.maxHp
    if (fullHeal) {
      this.hero.hp = stats.maxHp
    } else if (prevMax > 0) {
      const ratio = this.hero.hp / prevMax
      this.hero.hp = clamp(Math.round(ratio * stats.maxHp), 1, stats.maxHp)
    }
  }

  _grantExp(amount) {
    if (amount <= 0) return
    this.exp += amount
    let leveled = false
    while (this.exp >= this.expMax) {
      this.exp -= this.expMax
      this.level += 1
      this.skillPoints += 1
      this.expMax = expForLevel(this.level)
      leveled = true
    }
    if (leveled) {
      this._recomputeMaxHp(true)
      soundEngine.playLevelUp()
      this._spawnFloatingText(`LEVEL UP! Lv.${this.level}`, this.hero.x, this.hero.y - 6, '#ffd870', 18, true, true)
      this._spawnParticles(this.hero.x, this.hero.y, 24, '#ffd870', 'diamond', 22)
      this._notify(`等級提升至 Lv.${this.level}！獲得 +1 技能點`, '#ffd870')
      this._pushChat('系統', `恭喜升級至 Lv.${this.level}，生命已完全恢復並獲得 1 點技能點！`, 'system')
    }
  }

  _incrementQuest(questId, delta = 1) {
    for (const q of this.quests) {
      if (q.id === questId && !q.claimed) {
        q.progress = Math.min(q.goal, q.progress + delta)
      }
    }
  }

  // ==================== HUB & COMBAT SCENE TRANSITIONS ====================

  _clearCombatEntities() {
    this.mobs = []
    this.telegraphs = []
    this.projectiles = []
    this.zones = []
    this.chests = []
    this.shrines = []
    this.lootDrops = []
    this.sentinels = []
    this.orbitBlades = []
    this.vfx = []
    this.particles = []
    this.afterimages = []
    this._ultStrikes = []
    this._delayedEvents = []
    this._vortexPull = null
    this.targetId = null
    this.moveMarker = null
  }

  _clearTempCombatTimers() {
    this._critBuffTimer = 0
    this._dashCritTimer = 0
    this._flameThornsTimer = 0
    this._flameThornsTick = 0
    this._chronoTimer = 0
    this._bloodFuryTimer = 0
    this._furyShrineTimer = 0
    this._shadowVulnTimer = 0
    this._basicAtkTimer = 0
    this._basicAtkCount = 0
    this._meteorRainTimer = 4.0
    this._autoSkillTimer = 0.35
    this._survivalSpawnTimer = 0
    this._reviveTimer = 0
    this.combo = 0
    this._comboTimer = 0
  }

  _resetHeroForScene(fullHeal = true) {
    this.hero.x = 50
    this.hero.y = 56
    this.hero.vx = 0
    this.hero.vy = 0
    this.hero.isDead = false
    this.hero.action = 'idle'
    this.hero.actionTimer = 0
    this.hero.shield = 0
    this.hero.maxShield = 0
    this.hero.shieldTimer = 0
    this.hero.speedBoostTimer = 0
    this.hero.iFrames = 0
    this.hero.dashTimer = 0
    this.hero.cloakTrail = []
    for (const k of Object.keys(this.cooldowns)) {
      this.cooldowns[k] = 0
    }
    this._recomputeMaxHp(fullHeal)
  }

  _consumeActiveElixirsForCombat(preserveExisting = false) {
    if (!preserveExisting) {
      this.combatElixirs = []
    }
    if (this.activeElixirs.length > 0) {
      const merged = new Set([...this.combatElixirs, ...this.activeElixirs])
      this.combatElixirs = Array.from(merged)
      const names = this.activeElixirs
        .map((id) => SHOP_ITEMS.find((s) => s.id === id)?.name)
        .filter(Boolean)
      this.activeElixirs = []
      if (names.length > 0) {
        this._notify(`🧪 戰鬥合劑生效：${names.join('、')}`, '#71e0a0')
      }
    }
  }

  _enterHubState(showBanner = true) {
    this.scene = 'hub'
    this.stageModeId = 'hub'
    this.waveState = 'hub'
    this.activeZoneId = null
    this.activeTrialId = null
    this.anomalyId = 'none'
    this.zoneThemeIndex = 1
    this.riftDepth = Math.max(1, this.highestTowerFloor + 1)
    this.wave = 1
    this.maxWave = 0
    this.stageTimer = 0
    this.stageKills = 0
    this.blessings = {}
    this.pendingBlessings = []
    this.routeChoices = []
    this.combatElixirs = []
    this.lastClearSummary = null
    this.farmSession = null
    this.resonance = Math.min(this.resonance, 100)

    this._clearCombatEntities()
    this._clearTempCombatTimers()
    this._resetHeroForScene(true)


    soundEngine.setBossIntensity(false)
    if (showBanner) {
      this._setBanner('星墜觀測據點｜SANCTUARY', '安全整備區・鍛造強化、交易補給、配置符文後再次出擊！', 2.4)
    }
  }

  returnToHub() {
    soundEngine.unlock()
    this._enterHubState(true)
    soundEngine.playUiClick()
    this._notify('已撤回星墜觀測據點，狀態已完全恢復', '#ffd670')
    this._saveState()
    return true
  }

  enterExplore(zoneId = 'frontier_obsidian') {
    soundEngine.unlock()
    const zone = EXPLORE_ZONES.find((z) => z.id === zoneId) || EXPLORE_ZONES[0]
    if (!this._isZoneUnlocked(zone.id)) {
      const prev = this._getZone(zone.unlockAfter)
      this._notify(`【${zone.name}】尚未開放：需先擊破「${prev ? prev.name : '前一區域'}」的區域頭目`, '#ff7a95')
      return false
    }
    this.scene = 'combat'
    this.stageModeId = 'explore'
    this.activeZoneId = zone.id
    this.activeTrialId = null
    this.zoneThemeIndex = zone.themeIndex
    this.riftDepth = zone.dropTier
    this.anomalyId = 'none'
    this.wave = 1
    this.maxWave = 0 // endless frontier waves
    this.waveState = 'combat'
    this.stageTimer = 0
    this.stageKills = 0
    this.blessings = {}
    this.pendingBlessings = []
    this.routeChoices = []
    this.lastClearSummary = null

    this._consumeActiveElixirsForCombat(false)
    this._clearCombatEntities()
    this._clearTempCombatTimers()
    this._resetHeroForScene(true)
    this._spawnStageShrines()
    this._spawnExploreWave(1)
    this._startFarmSession(zone.id)
    this.afkZoneId = zone.id

    soundEngine.playLevelUp()
    this._saveState()
    return true
  }

  enterTower(floor = 1, keepRunProgress = false) {
    soundEngine.unlock()
    const maxAllowed = this.highestTowerFloor + 1
    const targetFloor = clamp(Math.floor(floor || 1), 1, maxAllowed)

    this.scene = 'combat'
    this.stageModeId = 'tower'
    this.farmSession = null
    this.towerFloor = targetFloor
    this.activeZoneId = null
    this.activeTrialId = null
    this.riftDepth = targetFloor
    this.zoneThemeIndex = (Math.floor((targetFloor - 1) / 3) % 4) + 1
    this.wave = 1
    this.maxWave = 2
    this.waveState = 'combat'
    this.stageTimer = 0
    this.stageKills = 0
    this.pendingBlessings = []
    this.routeChoices = []
    this.lastClearSummary = null

    if (!keepRunProgress) {
      this.blessings = {}
      this._consumeActiveElixirsForCombat(false)
    } else {
      this._consumeActiveElixirsForCombat(true)
    }

    // Roll Rift Anomaly on Floor >= 2
    const nonNone = RIFT_ANOMALIES.filter((a) => a.id !== 'none')
    if (targetFloor >= 2 && Math.random() < 0.65) {
      this.anomalyId = nonNone[Math.floor(Math.random() * nonNone.length)].id
    } else {
      this.anomalyId = 'none'
    }

    this._clearCombatEntities()
    this._clearTempCombatTimers()
    this._resetHeroForScene(!keepRunProgress)
    if (keepRunProgress) {
      // Climbing to next floor heals 40% maxHp for tactical continuity
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + Math.round(this.hero.maxHp * 0.4))
    }

    this._spawnStageShrines()
    if (this.anomalyId === 'golden_tide') {
      this._spawnChest(50 + (Math.random() - 0.5) * 26, 40 + (Math.random() - 0.5) * 16, 'legendary')
    }
    this._spawnTowerWave(1)

    soundEngine.playLevelUp()
    this._saveState()
    return true
  }

  climbNextTowerFloor() {
    soundEngine.unlock()
    if (this.pendingBlessings.length > 0) {
      const pick = this.pendingBlessings[Math.floor(Math.random() * this.pendingBlessings.length)]
      this.pickBlessing(pick.id)
    }
    const nextFloor = Math.min(this.towerFloor + 1, this.highestTowerFloor + 1)
    return this.enterTower(nextFloor, true)
  }

  enterTrial(trialId) {
    soundEngine.unlock()
    const trial = TRIAL_MODES.find((t) => t.id === trialId)
    if (!trial) return false

    if (this.gold < trial.entryGold) {
      this._notify(`星幣不足（入場費需 ${trial.entryGold} 星幣）`, '#ff7a95')
      return false
    }

    this.gold -= trial.entryGold
    soundEngine.playCoin()

    const trialTier = Math.max(1, this.highestTowerFloor + 1)
    this.scene = 'combat'
    this.stageModeId = trial.id
    this.farmSession = null
    this.activeTrialId = trial.id
    this.activeZoneId = null
    this.riftDepth = trialTier
    this.zoneThemeIndex = trial.id === 'survival' ? 2 : trial.id === 'treasure' ? 4 : 3
    this.anomalyId = 'none'
    this.wave = 1
    this.maxWave = 1
    this.waveState = 'combat'
    this.stageKills = 0
    this.stageTimer = trial.duration
    this.blessings = {}
    this.pendingBlessings = []
    this.routeChoices = []
    this.lastClearSummary = null

    this._consumeActiveElixirsForCombat(false)
    this._clearCombatEntities()
    this._clearTempCombatTimers()
    this._resetHeroForScene(true)
    this._spawnStageShrines()

    if (trial.id === 'survival') {
      const initPack = ['crawler', 'crawler', 'hound', 'hound', 'hound', 'guardian']
      initPack.forEach((k, i) => {
        const rollAffix = k === 'guardian' || Math.random() < 0.3
        this.mobs.push(this._spawnEdgeMob(k, i, initPack.length, { rollAffix, scaleMode: 'tower', floor: trialTier }))
      })
      soundEngine.setBossIntensity(false)
      this._setBanner('⏱ 30秒狂潮試煉｜開始！', '撐過 30 秒並盡可能擊殺菁英怪潮！', 2.8)
    } else if (trial.id === 'treasure') {
      for (let i = 0; i < 4; i++) {
        this.mobs.push(this._spawnEdgeMob('treasure_imp', i, 4, { scaleMode: 'tower', floor: trialTier }))
      }
      const guards = ['crawler', 'hound', 'crawler']
      guards.forEach((k, i) =>
        this.mobs.push(this._spawnEdgeMob(k, i, guards.length, { scaleMode: 'tower', floor: trialTier }))
      )
      this._spawnChest(26, 32, 'legendary')
      this._spawnChest(74, 32, 'legendary')
      this._spawnChest(50, 76, trialTier >= 4 ? 'mythic' : 'legendary')
      soundEngine.setBossIntensity(false)
      soundEngine.playChest()
      this._setBanner('💎 星穹財寶秘境｜24秒衝刺！', '追擊 4 隻虛空星盜＆開啟全部秘寶箱！', 3.0)
    } else if (trial.id === 'boss_rush') {
      const bossCfg = getBossConfig(trialTier)
      const bossX = 72
      const bossY = 44
      const boss = this._spawnMob('boss', bossX, bossY, {
        scaleMode: 'tower',
        floor: trialTier,
        hpMult: 1.38,
        atkMult: 1.15,
        forcedBossId: bossCfg.id,
      })
      this.mobs.push(boss)
      this.mobs.push(
        this._spawnMob('guardian', bossX - 13, bossY + 11, {
          rollAffix: true,
          scaleMode: 'tower',
          floor: trialTier,
          hpMult: 0.9,
        })
      )
      this.mobs.push(
        this._spawnMob('hound', bossX + 12, bossY - 10, {
          rollAffix: true,
          scaleMode: 'tower',
          floor: trialTier,
        })
      )
      this.targetId = boss.id
      soundEngine.setBossIntensity(true)
      soundEngine.playBossRoar()
      this._addShake(0.75)
      this._setBanner(`☠ 首領限時強襲｜${bossCfg.name}`, '限時 60 秒討伐！勝利必獲 ❖ 星淵核心 ×2！', 3.4)
    }

    this._ensureValidTarget()
    this._saveState()
    return true
  }

  // ==================== v4: ZONES, MATERIALS, ZONE BOSS & AFK FARMING ====================

  _getZone(zoneId) {
    if (!zoneId) return null
    return EXPLORE_ZONES.find((z) => z.id === zoneId) || null
  }

  _isZoneScaledMode() {
    return this.stageModeId === 'explore' || this.stageModeId === 'zone_boss'
  }

  // Auto-battle only drives the hero inside explore zones.
  _autoActive() {
    return this.auto && this.stageModeId === 'explore'
  }

  _isAfkFarming() {
    return this.scene === 'combat' && this.stageModeId === 'explore' && this.auto && Boolean(this.activeZoneId)
  }

  _isZoneUnlocked(zoneId) {
    const zone = this._getZone(zoneId)
    if (!zone) return false
    const prog = this.zoneProgress[zone.id]
    if (prog && prog.unlocked) return true
    if (!zone.unlockAfter) return true
    return Boolean(this.zoneProgress[zone.unlockAfter]?.cleared)
  }

  _highestClearedZone() {
    let best = null
    for (const z of EXPLORE_ZONES) {
      if (this.zoneProgress[z.id]?.cleared) best = z
    }
    return best
  }

  _hasMaterials(cost) {
    if (!cost) return true
    for (const [id, qty] of Object.entries(cost)) {
      if ((this.materials[id] || 0) < qty) return false
    }
    return true
  }

  _spendMaterials(cost) {
    if (!this._hasMaterials(cost)) return false
    for (const [id, qty] of Object.entries(cost || {})) {
      this.materials[id] = (this.materials[id] || 0) - qty
      if (this.materials[id] <= 0) delete this.materials[id]
    }
    return true
  }

  _describeMissingMaterials(cost) {
    const parts = []
    for (const [id, qty] of Object.entries(cost || {})) {
      const have = this.materials[id] || 0
      if (have < qty) parts.push(`${MATERIALS[id]?.name || id} ${have}/${qty}`)
    }
    return parts.join('、')
  }

  _addMaterials(map, { track = false, x = null, y = null } = {}) {
    if (!map) return
    for (const [id, rawQty] of Object.entries(map)) {
      const qty = Math.floor(rawQty)
      if (!MATERIALS[id] || !(qty > 0)) continue
      this.materials[id] = (this.materials[id] || 0) + qty
      if (track && this.farmSession) {
        this.farmSession.materials[id] = (this.farmSession.materials[id] || 0) + qty
      }
      const def = MATERIALS[id]
      if (x !== null && def.kind !== 'common' && this.settings.numbers !== false) {
        this._spawnFloatingText(`${def.icon} ${def.name} +${qty}`, x, y - 5.5, def.color, 13, true, false)
      }
    }
  }

  _trackFarm(field, amount) {
    if (!this.farmSession || this.stageModeId !== 'explore' || !(amount > 0)) return
    this.farmSession[field] = (this.farmSession[field] || 0) + amount
  }

  _startFarmSession(zoneId) {
    this.farmSession = {
      zoneId,
      startedAt: Date.now(),
      seconds: 0,
      kills: 0,
      exp: 0,
      gold: 0,
      crystals: 0,
      items: 0,
      materials: {},
      deaths: 0,
    }
  }

  _getFarmSessionSnapshot() {
    const s = this.farmSession
    if (!s || this.stageModeId !== 'explore') return null
    const secs = s.seconds
    const perHourOf = (v) => (secs >= 10 ? Math.round((v / secs) * 3600) : 0)
    const matsPerHour = {}
    for (const [id, qty] of Object.entries(s.materials)) matsPerHour[id] = perHourOf(qty)
    return {
      zoneId: s.zoneId,
      startedAt: s.startedAt,
      seconds: Math.round(secs),
      kills: s.kills,
      exp: Math.round(s.exp),
      gold: Math.round(s.gold),
      crystals: Math.round(s.crystals),
      items: s.items,
      materials: { ...s.materials },
      deaths: s.deaths,
      perHour: {
        kills: perHourOf(s.kills),
        exp: perHourOf(s.exp),
        gold: perHourOf(s.gold),
        crystals: perHourOf(s.crystals),
        materials: matsPerHour,
      },
    }
  }

  // Never salvages locked items or something better than what is equipped in that slot.
  _storeItemOrSalvage(item) {
    if (!item) return { stored: false, salvaged: false, crystals: 0 }
    if (this.inventory.length < this.maxInventory) {
      this.inventory.unshift(item)
      return { stored: true, salvaged: false, crystals: 0 }
    }
    const isUpgrade = (it) => {
      const eq = this.equipment[it.slot]
      return !eq || getItemPower(it) > getItemPower(eq)
    }
    if (!isUpgrade(item)) {
      const c = this._getItemSalvageCrystals(item)
      this.crystals += c
      return { stored: false, salvaged: true, crystals: c }
    }
    let worstIdx = -1
    let worstScore = Infinity
    this.inventory.forEach((it, idx) => {
      if (!it || it.locked || isUpgrade(it)) return
      const score = (RARITIES[it.rarity]?.rank || 1) * 100000 + getItemPower(it)
      if (score < worstScore) {
        worstScore = score
        worstIdx = idx
      }
    })
    if (worstIdx < 0) {
      // Bag is full of locked items / upgrades: keep the bag as is.
      const c = this._getItemSalvageCrystals(item)
      this.crystals += c
      return { stored: false, salvaged: true, crystals: c }
    }
    const [removed] = this.inventory.splice(worstIdx, 1)
    const c = this._getItemSalvageCrystals(removed)
    this.crystals += c
    this.inventory.unshift(item)
    return { stored: true, salvaged: true, crystals: c, removed }
  }

  getZoneBossInfo(zoneId) {
    const zone = this._getZone(zoneId)
    if (!zone) return null
    const prog = this.zoneProgress[zone.id] || { cleared: false, clears: 0 }
    const unlocked = this._isZoneUnlocked(zone.id)
    const cost = { ...(zone.bossSigilCost || {}) }
    const bossCfg = getBossConfig(zone.tier, zone.bossId)
    const cfg = ZONE_BOSS_CONFIG[zone.id] || {}
    return {
      zoneId: zone.id,
      unlocked,
      cleared: Boolean(prog.cleared),
      clears: prog.clears || 0,
      cost,
      canAfford: unlocked && this._hasMaterials(cost),
      bossId: zone.bossId,
      bossName: `${bossCfg.name}${cfg.nameSuffix || ''}`,
      trophyId: zone.trophyMaterial,
      recCp: Math.round(zone.recCp * (cfg.recBossCpMult || 1.3)),
    }
  }

  enterZoneBoss(zoneId) {
    soundEngine.unlock()
    const zone = this._getZone(zoneId)
    if (!zone) return false
    if (!this._isZoneUnlocked(zone.id)) {
      this._notify(`【${zone.name}】尚未開放`, '#ff7a95')
      return false
    }
    const cost = zone.bossSigilCost || {}
    if (!this._hasMaterials(cost)) {
      this._notify(`討伐印記素材不足：${this._describeMissingMaterials(cost)}`, '#ff7a95')
      return false
    }
    this._spendMaterials(cost)

    this.scene = 'combat'
    this.stageModeId = 'zone_boss'
    this.activeZoneId = zone.id
    this.activeTrialId = null
    this.zoneThemeIndex = zone.themeIndex
    this.riftDepth = zone.dropTier
    this.anomalyId = 'none'
    this.wave = 1
    this.maxWave = 1
    this.waveState = 'combat'
    this.stageTimer = 0
    this.stageKills = 0
    this.blessings = {}
    this.pendingBlessings = []
    this.routeChoices = []
    this.lastClearSummary = null
    this.farmSession = null

    this._zoneBossFailPending = false
    this._consumeActiveElixirsForCombat(false)
    this._clearCombatEntities()
    this._clearTempCombatTimers()
    this._resetHeroForScene(true)
    this._spawnStageShrines()

    const cfg = ZONE_BOSS_CONFIG[zone.id] || { hpMult: 2, atkMult: 1, nameSuffix: '' }
    const bossX = 72
    const bossY = 44
    const boss = this._spawnMob('boss', bossX, bossY, {
      scaleMode: 'zone_boss',
      forcedBossId: zone.bossId,
      hpMult: cfg.hpMult,
      atkMult: cfg.atkMult,
    })
    if (cfg.nameSuffix) boss.name = `${boss.name}${cfg.nameSuffix}`
    boss._isZoneBoss = true
    this.mobs.push(boss)
    this.mobs.push(
      this._spawnMob(zone.mobs[0], bossX - 13, bossY + 11, { scaleMode: 'zone_boss', rollAffix: zone.tier >= 2 })
    )
    this.targetId = boss.id

    soundEngine.setBossIntensity(true)
    soundEngine.playBossRoar()
    this._addShake(0.75)
    const prog = this.zoneProgress[zone.id]
    this._setBanner(
      `⚔ 區域討伐戰｜${boss.name}`,
      prog?.cleared ? '再次討伐可獲得戰利品與傳說裝備・陣亡即失敗' : '首次擊破將開放下一區域・陣亡即失敗（無法復活）',
      3.4
    )
    this._pushChat('系統', `已消耗討伐印記，開始挑戰【${zone.name}】區域頭目「${boss.name}」。`, 'combat')
    this._ensureValidTarget()
    this._saveState()
    return true
  }

  _triggerZoneBossCleared() {
    const zone = this._getZone(this.activeZoneId)
    if (!zone) return
    this.waveState = 'cleared'
    this.telegraphs = []
    this._vortexPull = null
    soundEngine.setBossIntensity(false)

    const prog = this.zoneProgress[zone.id] || { unlocked: true, cleared: false, clears: 0 }
    const firstClear = !prog.cleared
    prog.cleared = true
    prog.unlocked = true
    prog.clears = (prog.clears || 0) + 1
    this.zoneProgress[zone.id] = prog

    const mats = {
      [zone.trophyMaterial]: firstClear ? 2 : 1,
      [zone.rareMaterial]: firstClear ? 5 : 3,
    }
    this._addMaterials(mats)

    const cfg = ZONE_BOSS_CONFIG[zone.id] || { goldReward: 400, crystalReward: 60 }
    const gold = Math.round(cfg.goldReward * (firstClear ? 1.5 : 1))
    const crystals = Math.round(cfg.crystalReward * (firstClear ? 1.5 : 1))
    this.gold += gold
    this.crystals += crystals

    const trophyItem = generateItem(zone.dropTier + 1, 'legendary', null, 0.1, zone.targetSet)
    if (trophyItem.setId !== zone.targetSet && GEAR_SETS[zone.targetSet]) {
      trophyItem.setId = zone.targetSet
      trophyItem.name = `${GEAR_SETS[zone.targetSet].short}·${trophyItem.name.replace(/^[^·]+·/, '')}`
    }
    this._storeItemOrSalvage(trophyItem)

    let unlockedZoneId = null
    const next = EXPLORE_ZONES.find((z) => z.unlockAfter === zone.id)
    if (next) {
      const np = this.zoneProgress[next.id] || { unlocked: false, cleared: false, clears: 0 }
      if (!np.unlocked) {
        np.unlocked = true
        this.zoneProgress[next.id] = np
        unlockedZoneId = next.id
      }
    }

    this.lastClearSummary = {
      mode: 'zone_boss',
      zoneId: zone.id,
      firstClear,
      failed: false,
      gold,
      crystals,
      cores: 0,
      kills: this.stageKills,
      materials: mats,
      trophyItem,
      unlockedZoneId,
    }

    soundEngine.playLevelUp()
    soundEngine.playBlessing()
    const trophyDef = MATERIALS[zone.trophyMaterial]
    this._setBanner(
      `⚔ 區域討伐成功！`,
      `${trophyDef.icon} ${trophyDef.name} ×${mats[zone.trophyMaterial]} · +${gold}G · [傳說] ${trophyItem.name}`,
      4.6
    )
    this._notify(`討伐成功！獲得 ${trophyDef.name} ×${mats[zone.trophyMaterial]} 與 ${trophyItem.name}`, '#ffd870')
    if (unlockedZoneId) {
      const nz = this._getZone(unlockedZoneId)
      this._notify(`🗺 新區域開放：${nz.name}！`, nz.color)
      this._pushChat('系統', `區域頭目已擊破，新探索區【${nz.name}】已開放！`, 'system')
    }
    this._saveState()
  }

  _failZoneBoss() {
    const zone = this._getZone(this.activeZoneId)
    for (const m of this.mobs) m.alive = false
    this.telegraphs = []
    this.projectiles = []
    this._vortexPull = null
    this.waveState = 'failed'
    soundEngine.setBossIntensity(false)
    this.lastClearSummary = {
      mode: 'zone_boss',
      zoneId: zone ? zone.id : null,
      firstClear: false,
      failed: true,
      gold: 0,
      crystals: 0,
      cores: 0,
      kills: this.stageKills,
      materials: {},
    }
    this._setBanner('討伐失敗｜英雄倒下', '討伐印記已消耗・撤回據點強化後再次挑戰', 4.5)
    this._notify('區域討伐失敗，請撤回據點強化裝備後再挑戰！', '#ff5f7a')
    this._saveState()
  }

  exchangeMaterial(fromId) {
    soundEngine.unlock()
    const ex = MATERIAL_EXCHANGE.find((e) => e.fromId === fromId)
    if (!ex) return false
    const have = this.materials[ex.fromId] || 0
    if (have < ex.ratio) {
      this._notify(`${MATERIALS[ex.fromId].name} 不足（需要 ${ex.ratio}）`, '#ff7a95')
      return false
    }
    this._spendMaterials({ [ex.fromId]: ex.ratio })
    this._addMaterials({ [ex.toId]: 1 })
    soundEngine.playCoin()
    this._notify(`素材兌換：${MATERIALS[ex.fromId].name} ×${ex.ratio} → ${MATERIALS[ex.toId].name} ×1`, MATERIALS[ex.toId].color)
    this._saveState()
    return true
  }

  // ---------- Offline & background rewards ----------

  _computeIdleReward(zoneId, seconds, source, applyReduction) {
    const zone = this._getZone(zoneId)
    if (!zone || !(seconds > 0)) return null
    const stats = this._computeStats()
    const lootLevel = this.guildBuffLevels.lootMatrix || 0
    const rate = estimateFarmRate({ cp: stats.cp, level: this.level, zone, lootMult: 1, lootLevel })
    const capped = Math.min(seconds, OFFLINE_REWARD_RULES.capSeconds)
    const effective = effectiveOfflineSeconds(capped, { applyReduction })
    const pendingItems = this.pendingOfflineReward?.items?.length || 0
    const bundle = simulateIdle(rate, effective, this._rng, {
      maxItems: Math.max(0, this.maxInventory - this.inventory.length - pendingItems),
      tier: zone.dropTier,
      preferredSetId: zone.targetSet,
      bonusHighRate: lootLevel * 0.008,
      autoSellRarity: this.settings.autoSellRarity,
      equipment: this.equipment,
    })
    bundle.source = source
    bundle.seconds = Math.round(capped)
    bundle.effectiveSeconds = Math.round(effective)
    bundle.zoneId = zone.id
    bundle.efficiency = rate.efficiency
    return bundle
  }

  _queueIdleReward(bundle) {
    if (!bundle) return
    this.pendingOfflineReward = mergeRewardBundles(this.pendingOfflineReward, bundle)
  }

  _applyLoadedSaveMeta() {
    const meta = this._loadedSaveMeta
    this._loadedSaveMeta = null
    if (!meta) return

    if (meta.needsZoneGrandfather) {
      const cp = this._computeStats().cp
      const unlocked = []
      for (const z of EXPLORE_ZONES) {
        const prog = this.zoneProgress[z.id]
        if (prog && !prog.unlocked && cp >= z.recCp * 0.85) {
          prog.unlocked = true
          unlocked.push(z.name)
        }
      }
      if (unlocked.length > 0) {
        this._pushChat('系統', `存檔升級至 4.0：依戰力已開放探索區【${unlocked.join('、')}】。`, 'system')
      }
    }

    if (meta.afkState && typeof meta.afkState.zoneId === 'string' && this._getZone(meta.afkState.zoneId)) {
      this.afkZoneId = meta.afkState.zoneId
      const elapsed = meta.lastSeen ? (Date.now() - meta.lastSeen) / 1000 : 0
      if (elapsed >= OFFLINE_REWARD_RULES.minOfflineSeconds) {
        const bundle = this._computeIdleReward(meta.afkState.zoneId, elapsed, 'offline', true)
        this._queueIdleReward(bundle)
        if (bundle) {
          const zone = this._getZone(bundle.zoneId)
          this._pushChat(
            '系統',
            `離線掛機 ${Math.round(bundle.seconds / 60)} 分鐘（${zone.name}）：擊殺 ${bundle.kills}，收益待領取。`,
            'system'
          )
        }
      }
    }
    this._saveState() // afkState is cleared now that we are in the hub: no double payout
  }

  claimOfflineReward() {
    soundEngine.unlock()
    const r = this.pendingOfflineReward
    if (!r) return null
    this.pendingOfflineReward = null

    this.gold += r.gold || 0
    this.crystals += r.crystals || 0
    this._addMaterials(r.materials || {})
    let stored = 0
    let extraCrystals = 0
    for (const item of r.items || []) {
      const res = this._storeItemOrSalvage(normalizeItem(item))
      if (res.stored) stored += 1
      if (res.salvaged) extraCrystals += res.crystals
    }
    this.statsTotals.totalKills += r.kills || 0
    this._incrementQuest('slay_mobs', r.kills || 0)
    this._grantExp(r.exp || 0)

    if (r.source === 'background' && this.farmSession && this.farmSession.zoneId === r.zoneId && this.stageModeId === 'explore') {
      const s = this.farmSession
      s.seconds += r.seconds || 0
      s.kills += r.kills || 0
      s.exp += r.exp || 0
      s.gold += r.gold || 0
      s.crystals += (r.crystals || 0) + extraCrystals
      s.items += r.itemsFound || 0
      for (const [id, qty] of Object.entries(r.materials || {})) {
        s.materials[id] = (s.materials[id] || 0) + qty
      }
    }

    soundEngine.playCoin()
    soundEngine.playLoot('legendary')
    const label = r.source === 'background' ? '背景掛機' : '離線掛機'
    this._notify(`${label}收益已領取：+${r.gold}G、+${r.crystals} 星晶、裝備 ${stored} 件`, '#ffd870')
    this._pushChat(
      '系統',
      `${label}收益：擊殺 ${r.kills}、經驗 +${r.exp}、星幣 +${r.gold}、星晶 +${r.crystals}、裝備入包 ${stored} 件（分解 ${r.salvagedCount || 0} 件）。`,
      'loot'
    )
    this._saveState()
    return { ...r, storedItems: stored }
  }

  dismissOfflineReward() {
    // Rewards are never lost: dismissing claims them.
    return this.claimOfflineReward()
  }

  resumeAfk() {
    soundEngine.unlock()
    const zoneId = this.afkZoneId
    if (!zoneId || !this._isZoneUnlocked(zoneId)) return false
    const ok = this.enterExplore(zoneId)
    if (ok) {
      this.auto = true
      this._notify('已恢復自動掛機', '#71e0a0')
      this._saveState()
    }
    return ok
  }

  setPageHidden(hidden) {
    const isHidden = Boolean(hidden)
    if (isHidden === this._pageHidden) return
    this._pageHidden = isHidden
    if (isHidden) {
      if (this._isAfkFarming()) {
        this._hiddenAt = Date.now()
        this._hiddenZoneId = this.activeZoneId
      }
      this._saveState()
      return
    }
    if (this._hiddenAt) {
      const elapsed = (Date.now() - this._hiddenAt) / 1000
      const zoneId = this._hiddenZoneId
      this._hiddenAt = null
      this._hiddenZoneId = null
      if (elapsed >= OFFLINE_REWARD_RULES.minBackgroundSeconds && zoneId) {
        const bundle = this._computeIdleReward(zoneId, elapsed, 'background', false)
        this._queueIdleReward(bundle)
        if (bundle) {
          this._notify(`背景掛機 ${Math.round(bundle.seconds / 60)} 分鐘收益待領取！`, '#71e0a0')
        }
        this._saveState()
      }
    }
  }

  markUnload() {
    this._saveState()
  }


  // ==================== MOB, WAVE, CHEST & SHRINE SPAWNING ====================

  _spawnMob(kind, x, y, opts = {}) {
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
        : kind === 'guardian'
          ? 75
          : kind === 'treasure_imp'
            ? 35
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
      frostTimer: 0,
      phase: 1,
      markTimer: 0,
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
    }
  }

  _spawnEdgeMob(kind, idx, total, opts = {}) {
    const angle = (idx / Math.max(1, total)) * Math.PI * 2 + Math.random() * 0.55
    const r = 24 + Math.random() * 14
    const x = clamp(this.hero.x + Math.cos(angle) * r, WORLD_BOUNDS.minX + 4, WORLD_BOUNDS.maxX - 4)
    const y = clamp(this.hero.y + Math.sin(angle) * r * 0.78, WORLD_BOUNDS.minY + 4, WORLD_BOUNDS.maxY - 4)
    return this._spawnMob(kind, x, y, opts)
  }

  _spawnExploreWave(waveNum) {
    const zone = EXPLORE_ZONES.find((z) => z.id === this.activeZoneId) || EXPLORE_ZONES[0]
    this.wave = Math.max(1, waveNum)
    this.waveState = 'combat'
    this.telegraphs = []
    this.projectiles = this.projectiles.filter((p) => p.friendly)
    this.mobs = []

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
      this._setBanner(`⚠ 區域菁英｜${boss.name}`, `${zone.name} 第 ${this.wave} 波・${bossCfg.name}的先遣部隊`, 3.0)
    } else {
      const count = 5 + (zone.tier >= 3 ? 1 : 0)
      for (let i = 0; i < count; i++) {
        const k = zone.mobs[i % zone.mobs.length]
        const rollAffix = (zone.tier >= 2 && k === 'guardian') || (zone.tier >= 3 && Math.random() < 0.35)
        this.mobs.push(this._spawnEdgeMob(k, i, count, { scaleMode: 'explore', rollAffix }))
      }
      if (Math.random() < 0.18 + zone.tier * 0.04) {
        this.mobs.push(this._spawnEdgeMob('treasure_imp', 0, 1, { scaleMode: 'explore' }))
        this._notify('💎 虛空星盜出沒！快擊倒它搶奪秘寶！', '#ffd670')
      }
      soundEngine.setBossIntensity(false)
      const setName = GEAR_SETS[zone.targetSet]?.name || ''
      this._setBanner(`${zone.name}｜第 ${this.wave} 波`, `定向產出：【${setName}】・隨時可撤回據點`, 2.4)
    }

    this._ensureValidTarget()
  }

  _spawnTowerWave(waveNum) {
    this.wave = clamp(waveNum, 1, 2)
    this.waveState = 'combat'
    this.telegraphs = []
    this.projectiles = this.projectiles.filter((p) => p.friendly)
    this.mobs = []

    const isBossFloor = this.towerFloor % 5 === 0
    const anom = RIFT_ANOMALIES.find((a) => a.id === this.anomalyId) || RIFT_ANOMALIES[0]
    const anomSuffix = anom.id !== 'none' ? ` · 異常：${anom.name}` : ''

    if (this.wave === 1) {
      const pack = this.towerFloor >= 4
        ? ['crawler', 'crawler', 'hound', 'hound', 'guardian']
        : ['crawler', 'crawler', 'crawler', 'hound', 'hound']
      pack.forEach((k, i) => {
        const rollAffix = this.towerFloor >= 3 && (k === 'guardian' || Math.random() < 0.25)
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
        this._spawnMob('hound', bossX + 12, bossY - 10, {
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
        3.2
      )
    } else {
      const pack = ['crawler', 'hound', 'hound', 'guardian', 'guardian']
      pack.forEach((k, i) => {
        const rollAffix = k === 'guardian' || (this.towerFloor >= 4 && Math.random() < 0.35)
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

  _spawnChest(x, y, rarity = 'legendary', opts = {}) {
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

  _spawnStageShrines() {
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

  _setBanner(title, sub = '', duration = 2.4) {
    this.bannerText = title
    this.bannerSub = sub
    this._bannerTimer = duration
  }

  _ensureValidTarget() {
    if (this.scene === 'hub') {
      this.targetId = null
      return null
    }
    const alive = this.mobs.filter((m) => m.alive)
    if (alive.length === 0) {
      this.targetId = null
      return null
    }
    const existing = alive.find((m) => m.id === this.targetId)
    if (existing) return existing

    const boss = alive.find((m) => m.kind === 'boss')
    if (boss) {
      this.targetId = boss.id
      return boss
    }
    if (this.stageModeId === 'treasure') {
      const imp = alive.find((m) => m.kind === 'treasure_imp')
      if (imp) {
        this.targetId = imp.id
        return imp
      }
    }

    let best = alive[0]
    let bestD = dist(this.hero.x, this.hero.y, best.x, best.y)
    for (let i = 1; i < alive.length; i++) {
      const d = dist(this.hero.x, this.hero.y, alive[i].x, alive[i].y)
      if (d < bestD) {
        bestD = d
        best = alive[i]
      }
    }
    this.targetId = best.id
    return best
  }

  // ==================== VFX / FEEDBACK HELPERS ====================

  _addShake(amount) {
    if (!this.settings.shake) return
    this.screenShake = clamp(Math.max(this.screenShake, amount), 0, 1.5)
  }

  _flashScreen(color, alpha) {
    if (!this.settings.effects) return
    this.screenFlash = { color, alpha: clamp(alpha, 0, 0.8) }
  }

  _spawnFloatingText(text, x, y, color = '#ffffff', size = 14, isCrit = false, isBanner = false) {
    if (!this.settings.numbers && !isBanner) return
    this.floatingTexts.push({
      id: nextId('ft'),
      text,
      x: x + (Math.random() - 0.5) * 2.2,
      y,
      vy: isBanner ? -5.5 : isCrit ? -11 : -8.5,
      color,
      size,
      life: isBanner ? 1.5 : 0.95,
      maxLife: isBanner ? 1.5 : 0.95,
      isCrit,
      isBanner,
    })
    if (this.floatingTexts.length > MAX_FLOATING_TEXTS) {
      this.floatingTexts.splice(0, this.floatingTexts.length - MAX_FLOATING_TEXTS)
    }
  }

  _spawnParticles(x, y, count, color, shape = 'dot', speed = 16) {
    if (!this.settings.effects) return
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift()
      }
      const ang = Math.random() * Math.PI * 2
      const spd = (0.35 + Math.random() * 0.85) * speed
      const maxLife = 0.28 + Math.random() * 0.42
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.8 + Math.random() * 2.6,
        color,
        alpha: 1,
        life: maxLife,
        maxLife,
        shape,
      })
    }
  }

  _spawnVfx(vfxObj) {
    if (!this.settings.effects && vfxObj.type !== 'ultCircle') return
    this.vfx.push({
      id: nextId('vfx'),
      elapsed: 0,
      ...vfxObj,
    })
  }

  _notify(text, color = '#70e8ff') {
    this.notifications.unshift({
      id: nextId('notif'),
      text,
      color,
      time: this.time,
      _ttl: 4.5,
    })
    if (this.notifications.length > 5) {
      this.notifications.length = 5
    }
  }

  _pushChat(sender, text, channel = 'system') {
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    this.chat.push({
      id: nextId('chat'),
      sender,
      text,
      channel,
      time: `${hh}:${mm}`,
    })
    if (this.chat.length > MAX_CHAT) {
      this.chat.splice(0, this.chat.length - MAX_CHAT)
    }
  }

  // ==================== LOOT, CHESTS & SHRINES ====================

  _getCurrentDropTier() {
    if (this._isZoneScaledMode()) {
      const zone = EXPLORE_ZONES.find((z) => z.id === this.activeZoneId)
      return zone ? zone.dropTier : 1
    }
    if (this.stageModeId === 'tower') {
      return Math.max(1, Math.floor(this.towerFloor / 2) + 1)
    }
    return Math.max(1, Math.floor((this.highestTowerFloor + 1) / 2) + 1)
  }

  _getCurrentPreferredSetId() {
    if (this._isZoneScaledMode()) {
      return EXPLORE_ZONES.find((z) => z.id === this.activeZoneId)?.targetSet || null
    }
    return null
  }

  _spawnLootFountain(x, y, itemCount = 3, goldTotal = 160, crystalTotal = 32, highTierBias = 0.1) {
    const goldMult = this._getGoldDropMult()
    const finalGold = Math.max(2, Math.round(goldTotal * goldMult))
    const finalCrystals = Math.max(1, Math.round(crystalTotal * (1 + this._getBlessingStacks('loot_fortune') * 0.25)))

    // Scatter Gold & Crystal piles
    for (let i = 0; i < 2; i++) {
      const ang = Math.random() * Math.PI * 2
      const r = 3 + Math.random() * 4.5
      this.lootDrops.push({
        id: nextId('loot'),
        x: clamp(x + Math.cos(ang) * r, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
        y: clamp(y + Math.sin(ang) * r, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
        rarity: 'legendary',
        label: `星幣 +${Math.round(finalGold / 2)}`,
        isGold: true,
        gold: Math.round(finalGold / 2),
        isCrystal: false,
        crystals: 0,
        item: null,
        age: 0,
        magnet: false,
      })
    }

    {
      const ang = Math.random() * Math.PI * 2
      this.lootDrops.push({
        id: nextId('loot'),
        x: clamp(x + Math.cos(ang) * 4, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
        y: clamp(y + Math.sin(ang) * 4, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
        rarity: 'rare',
        label: `星晶 +${finalCrystals}`,
        isGold: false,
        gold: 0,
        isCrystal: true,
        crystals: finalCrystals,
        item: null,
        age: 0,
        magnet: false,
      })
    }

    const dropTier = this._getCurrentDropTier()
    const prefSet = this._getCurrentPreferredSetId()
    const bonusRate = this._getBonusHighRarityRate() + highTierBias
    for (let i = 0; i < itemCount; i++) {
      const ang = (i / Math.max(1, itemCount)) * Math.PI * 2 + Math.random() * 0.6
      const r = 4.2 + Math.random() * 4.8
      let forcedRarity = null
      const roll = Math.random()
      if (dropTier >= 4 && roll < Math.min(0.28, 0.05 + bonusRate * 0.7)) {
        forcedRarity = 'mythic'
      } else if (roll < Math.min(0.55, 0.25 + bonusRate)) {
        forcedRarity = 'legendary'
      } else {
        forcedRarity = 'epic'
      }
      const item = generateItem(dropTier, forcedRarity, null, bonusRate, prefSet)
      this.lootDrops.push({
        id: nextId('loot'),
        x: clamp(x + Math.cos(ang) * r, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
        y: clamp(y + Math.sin(ang) * r, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
        rarity: item.rarity,
        label: item.name,
        isGold: false,
        gold: 0,
        isCrystal: false,
        crystals: 0,
        item,
        age: 0,
        magnet: false,
      })
    }
  }

  _openChest(chest) {
    if (!chest || chest.opened) return
    chest.opened = true
    const idx = this.chests.findIndex((c) => c.id === chest.id)
    if (idx >= 0) this.chests.splice(idx, 1)

    soundEngine.playChest()
    this._flashScreen('#ffd670', 0.28)
    this._addShake(0.45)
    this._spawnVfx({ type: 'nova', x: chest.x, y: chest.y, radius: 13, color: '#ffd670', duration: 0.48 })
    this._spawnParticles(chest.x, chest.y, 26, '#ffd670', 'diamond', 24)
    this._spawnFloatingText('✦ 秘寶噴泉開啟！ ✦', chest.x, chest.y - 5, '#ffd870', 17, true, true)

    const dropTier = this._getCurrentDropTier()
    const count = chest.itemCount ?? 2 + Math.floor(Math.random() * 2) // 2..3 items
    const goldTotal = (120 + dropTier * 35) * ECONOMY.killGoldMult
    const crystalTotal = (26 + dropTier * 8) * ECONOMY.killCrystalMult
    const bias = chest.itemCount != null ? 0 : chest.rarity === 'mythic' ? 0.2 : 0.1
    this._spawnLootFountain(chest.x, chest.y, count, goldTotal, crystalTotal, bias)
  }

  _activateShrine(shrine) {
    if (!shrine || shrine.used) return
    shrine.used = true
    const idx = this.shrines.findIndex((s) => s.id === shrine.id)
    if (idx >= 0) this.shrines.splice(idx, 1)

    if (shrine.kind === 'fury') {
      this._furyShrineTimer = 10.0
      soundEngine.playBlessing()
      this._flashScreen('#ff835c', 0.24)
      this._spawnVfx({ type: 'nova', x: shrine.x, y: shrine.y, radius: 14, color: '#ff835c', duration: 0.48 })
      this._spawnParticles(shrine.x, shrine.y, 22, '#ff835c', 'spark', 22)
      this._spawnFloatingText('🔥 狂暴星柱：攻擊+40% 急速+40% (10s)', shrine.x, shrine.y - 5, '#ff945e', 15, true, true)
      this._notify('啟動【狂暴星柱】！10 秒內攻擊力與急速大幅提升！', '#ff835c')
    } else if (shrine.kind === 'heal') {
      const stats = this._computeStats()
      const healAmt = Math.round(this.hero.maxHp * 0.45)
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
      const shieldAmt = Math.round(this.hero.maxHp * 0.35 * stats.shieldMult)
      this.hero.shield = Math.max(this.hero.shield, shieldAmt)
      this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
      this.hero.shieldTimer = Math.max(this.hero.shieldTimer, 6.5)
      soundEngine.playHeal()
      this._spawnVfx({ type: 'heal', x: shrine.x, y: shrine.y, radius: 15, color: '#71e0a0', duration: 0.55 })
      this._spawnParticles(shrine.x, shrine.y, 20, '#71e0a0', 'cross', 18)
      this._spawnFloatingText(`✚ 治癒星泉：+${healAmt} HP & 護盾`, shrine.x, shrine.y - 5, '#71e0a0', 15, true, true)
      this._notify('啟動【治癒星泉】！回復 45% 生命並展開護盾！', '#71e0a0')
    } else if (shrine.kind === 'bomb') {
      soundEngine.playNova()
      this._flashScreen('#72ebff', 0.32)
      this._addShake(0.7)
      this._spawnVfx({ type: 'nova', x: shrine.x, y: shrine.y, radius: 22, color: '#72ebff', duration: 0.55 })
      this._spawnParticles(shrine.x, shrine.y, 30, '#72ebff', 'diamond', 28)
      this._spawnFloatingText('💥 裂隙爆晶引爆！', shrine.x, shrine.y - 5, '#72ebff', 17, true, true)
      for (const mob of this.mobs) {
        if (mob.alive && dist(shrine.x, shrine.y, mob.x, mob.y) <= 22 + mob.radius) {
          this._damageMob(mob, 2.8, {
            isSkill: true,
            isProc: true,
            staggerDmg: 45,
            color: '#72ebff',
          })
        }
      }
    }
  }

  // ==================== DAMAGE & COMBAT ====================

  _dropMeteorAt(x, y, mult = 1.3, color = '#ff945e', radius = 12) {
    this._spawnVfx({
      type: 'meteor',
      x,
      y,
      radius,
      color,
      duration: 0.55,
    })
    this._spawnParticles(x, y, 18, color, 'spark', 22)
    this._addShake(0.36)
    soundEngine.playNova()
    for (const mob of this.mobs) {
      if (mob.alive && dist(x, y, mob.x, mob.y) <= radius + mob.radius) {
        this._damageMob(mob, mult, { isSkill: true, isProc: true, staggerDmg: 16, color })
      }
    }
  }

  _triggerChainLightning(sourceMob) {
    const candidates = this.mobs
      .filter((m) => m.alive && m.id !== sourceMob.id && dist(sourceMob.x, sourceMob.y, m.x, m.y) <= 21)
      .sort((a, b) => dist(sourceMob.x, sourceMob.y, a.x, a.y) - dist(sourceMob.x, sourceMob.y, b.x, b.y))
      .slice(0, 3)

    if (candidates.length === 0) return

    soundEngine.playLightning()
    let prevX = sourceMob.x
    let prevY = sourceMob.y
    for (const target of candidates) {
      const pts = this._buildLightningPoints(prevX, prevY, target.x, target.y, 6, 2.0)
      this._spawnVfx({
        type: 'lightning',
        x: prevX,
        y: prevY,
        x2: target.x,
        y2: target.y,
        points: pts,
        color: '#6ceeff',
        duration: 0.28,
      })
      this._damageMob(target, 0.55, {
        isSkill: true,
        isProc: true,
        staggerDmg: 4,
        color: '#6ceeff',
      })
      prevX = target.x
      prevY = target.y
    }
  }

  _damageMob(
    mob,
    mult,
    {
      isSkill = false,
      isBasic = false,
      isSummon = false,
      isSkill1 = false,
      isProc = false,
      staggerDmg = 10,
      color = '#ffd870',
      applyMark = false,
      isCounter = false,
      guaranteedCrit = false,
      bonusCritChance = 0,
    } = {}
  ) {
    if (!mob || !mob.alive || this.scene !== 'combat') return 0
    const stats = this._computeStats()
    const rankInfo = getComboRank(this.combo)
    const comboMult = 1 + rankInfo.bonusPct / 100
    const markMult = mob.markTimer > 0 ? 1.18 : 1.0
    const shatterStacks = this._getBlessingStacks('shatter_breaker')
    const stunMult = mob.stunTimer > 0 ? 1.45 + shatterStacks * 0.25 : 1.0
    const executeMult = this._hasAspect('execute') && mob.hp < mob.maxHp * 0.3 ? 1.38 : 1.0

    // Gear set damage specialization & trade-offs
    let sourceMult = stats.lowHpDmgMult
    if (isSkill && !isSummon) sourceMult *= stats.skillDmgMult
    if (isBasic) sourceMult *= stats.basicDmgMult
    if (isSkill1) sourceMult *= stats.skill1DmgMult

    const effectiveCritChance = clamp(stats.critChance + bonusCritChance, 0, 100)
    const isCrit = guaranteedCrit || isCounter || Math.random() * 100 < effectiveCritChance
    const critFactor = isCrit ? stats.critMult : 1.0
    const variance = 0.94 + Math.random() * 0.12

    const dmg = Math.max(
      1,
      Math.round(stats.atk * mult * sourceMult * comboMult * markMult * stunMult * executeMult * critFactor * variance)
    )
    mob.hp = Math.max(0, mob.hp - dmg)
    mob.hitFlash = 0.16

    if (applyMark) {
      mob.markTimer = Math.max(mob.markTimer, 6.0)
    }

    if (isSkill && !isProc && this._hasAspect('frost_shatter')) {
      mob.frostTimer = Math.max(mob.frostTimer || 0, 2.5)
    }

    // Lifesteal (Blood 2pc +5%, Lifesteal Aspect +5% with shield overflow, Blood Fury +9%)
    if (stats.lifestealRate > 0 && !this.hero.isDead) {
      const healRaw = Math.max(1, Math.round(dmg * stats.lifestealRate))
      const missingHp = Math.max(0, this.hero.maxHp - this.hero.hp)
      const hpGain = Math.min(missingHp, healRaw)
      this.hero.hp += hpGain
      const overflow = healRaw - hpGain
      if (this._hasAspect('lifesteal') && overflow > 0) {
        const cap = Math.round(this.hero.maxHp * 0.45 * stats.shieldMult)
        if (this.hero.shield < cap) {
          this.hero.shield = Math.min(cap, this.hero.shield + overflow)
          this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
          this.hero.shieldTimer = Math.max(this.hero.shieldTimer, 5.0)
        }
      }
    }

    // Stagger mechanic (boosted by Shatter Breaker blessing & Bastion 4pc while shielded)
    const finalStagger = staggerDmg * stats.staggerMult
    if (mob.stunTimer <= 0 && mob.maxStagger > 0 && finalStagger > 0) {
      mob.stagger = Math.max(0, mob.stagger - finalStagger)
      if (mob.stagger <= 0) {
        mob.stunTimer = mob.kind === 'boss' ? 3.2 : 2.1
        this._spawnFloatingText('⚡ 護韌擊破！', mob.x, mob.y - mob.radius - 3.5, '#72ebff', 17, true, true)
        this._spawnParticles(mob.x, mob.y, 18, '#72ebff', 'diamond', 24)
        this._addShake(0.45)
      }
    }

    // Boss Phase 2 transition at <= 50% HP
    if (mob.kind === 'boss' && mob.phase === 1 && mob.hp > 0 && mob.hp <= mob.maxHp * 0.5) {
      mob.phase = 2
      mob.color = mob._phase2Color || '#ff3864'
      soundEngine.playBossRoar()
      this._flashScreen(mob.color, 0.34)
      this._addShake(0.8)
      this._setBanner(`⚠ ${mob.name}｜狂暴二階段！`, '頭目攻勢強化並召喚裂隙援軍！', 2.8)
      this._spawnFloatingText('狂暴二階段覺醒！', mob.x, mob.y - mob.radius - 5, mob.color, 18, true, true)
      const scaleOpts = this._isZoneScaledMode()
        ? { scaleMode: this.stageModeId }
        : { scaleMode: 'tower', floor: this.towerFloor || this.riftDepth }
      this.mobs.push(this._spawnMob('crawler', mob.x - 10, mob.y + 8, scaleOpts))
      this.mobs.push(this._spawnMob('crawler', mob.x + 10, mob.y - 8, scaleOpts))
    }

    this.combo += 1
    this._comboTimer = 4.2
    if (this.combo > this.statsTotals.maxCombo) {
      this.statsTotals.maxCombo = this.combo
    }
    this._dpsSamples.push({ t: this.time, dmg })

    const textColor = isCrit ? '#ffd666' : isSkill ? color : '#ffffff'
    const textLabel = isCrit ? `✦ ${dmg}` : `${dmg}`
    this._spawnFloatingText(textLabel, mob.x, mob.y - mob.radius - 1, textColor, isCrit ? 16 : 13, isCrit, false)
    this._spawnParticles(mob.x, mob.y, isCrit ? 8 : 4, textColor, isCrit ? 'spark' : 'dot', isCrit ? 19 : 13)
    soundEngine.playHit(isCrit)

    if (isCrit && !isProc && this._hasAspect('chain_lightning')) {
      this._triggerChainLightning(mob)
    }

    if (mob.hp <= 0) {
      this._handleMobDeath(mob)
    }
    return dmg
  }

  _handleMobDeath(mob) {
    if (!mob.alive) return
    mob.alive = false
    this.statsTotals.totalKills += 1
    this.stageKills += 1
    this._incrementQuest('slay_mobs', 1)

    // Execute Aspect: refund 0.9s off all skill CDs
    if (this._hasAspect('execute')) {
      for (const s of SKILLS) {
        this.cooldowns[s.key] = Math.max(0, (this.cooldowns[s.key] || 0) - 0.9)
      }
    }

    // Vampiric Nova Blessing: +5% HP & +3 resonance per stack
    const vampStacks = this._getBlessingStacks('vampiric_nova')
    if (vampStacks > 0 && !this.hero.isDead) {
      const healAmt = Math.round(this.hero.maxHp * 0.05 * vampStacks)
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
      this._gainResonance(3 * vampStacks)
    }

    // Frost Shatter Aspect: 0.95x ice shatter wave
    if (this._hasAspect('frost_shatter') && (mob.frostTimer || 0) > 0) {
      this._spawnVfx({ type: 'nova', x: mob.x, y: mob.y, radius: 14, color: '#88f0ff', duration: 0.42 })
      this._spawnParticles(mob.x, mob.y, 16, '#88f0ff', 'diamond', 22)
      this._spawnFloatingText('❄ 極霜碎裂！', mob.x, mob.y - 4, '#88f0ff', 14, true, false)
      for (const other of this.mobs) {
        if (other.alive && other.id !== mob.id && dist(mob.x, mob.y, other.x, other.y) <= 14 + other.radius) {
          this._damageMob(other, 0.95, { isSkill: true, isProc: true, staggerDmg: 14, color: '#88f0ff' })
        }
      }
    }

    // Splitter Elite Affix
    if (mob.affix === 'splitter' && !mob._isMini) {
      this._spawnFloatingText('分裂！', mob.x, mob.y - 3, '#ff70a0', 13, false, false)
      const baseOpts = this._isZoneScaledMode()
          ? { scaleMode: this.stageModeId, hpMult: 0.42, scale: 0.72, isMini: true }
          : { scaleMode: 'tower', floor: this.towerFloor || this.riftDepth, hpMult: 0.42, scale: 0.72, isMini: true }
      this.mobs.push(this._spawnMob('crawler', mob.x - 4, mob.y + 3, baseOpts))
      this.mobs.push(this._spawnMob('crawler', mob.x + 4, mob.y - 3, baseOpts))
    }

    if (mob.kind === 'boss' && mob._isZoneElite) {
      // Explore zone elite (every 3rd wave): not the real zone boss, so no 討伐 wording or boss quest credit
      soundEngine.setBossIntensity(false)
      this._flashScreen('#ffd670', 0.22)
      this._addShake(0.6)
      if (Math.random() < EXPLORE_DROPS.eliteChestChance) {
        this._notify(`擊退「${mob.name}」！遺落了一個秘寶箱！`, '#ffd870')
        this._spawnChest(mob.x, mob.y, 'legendary', { itemCount: 1 + (Math.random() < EXPLORE_DROPS.eliteChestItems - 1 ? 1 : 0) })
      } else {
        this._notify(`擊退「${mob.name}」！`, '#ffd870')
      }
    } else if (mob.kind === 'boss') {
      this.statsTotals.bossesSlain += 1
      this._incrementQuest('slay_boss', 1)
      soundEngine.setBossIntensity(false)
      this._flashScreen('#ffd670', 0.36)
      this._addShake(0.9)
      this._notify(`已討伐「${mob.name}」！秘寶箱與戰利品降臨戰場！`, '#ffd870')
      const chestRarity =
        this.stageModeId === 'boss_rush' || this._getCurrentDropTier() >= 6 ? 'mythic' : 'legendary'
      this._spawnChest(mob.x, mob.y, chestRarity)
    }

    this._spawnParticles(
      mob.x,
      mob.y,
      mob.kind === 'boss' ? 32 : 14,
      mob.color,
      'diamond',
      mob.kind === 'boss' ? 28 : 18
    )
    this._grantExp(mob._exp)
    this._gainResonance(mob.kind === 'boss' ? 28 : 6)

    // v4: zone materials go straight into the stash (explore only)
    if (this.stageModeId === 'explore') {
      const zone = this._getZone(this.activeZoneId)
      const mats = rollKillMaterials(zone, mob.kind, Boolean(mob.affix), Math.random)
      this._addMaterials(mats, { track: true, x: mob.x, y: mob.y })
      if (this.farmSession) {
        this.farmSession.kills += 1
        this.farmSession.exp += mob._exp
      }
    }

    if (mob.kind === 'treasure_imp') {
      soundEngine.playChest()
      this._flashScreen('#ffd670', 0.25)
      this._spawnFloatingText('💎 星盜秘寶噴發！', mob.x, mob.y - 5, '#ffd870', 16, true, true)
      if (this.stageModeId === 'explore') {
        // Explore imps: a gold/crystal burst and sometimes one regular-rarity item
        this._spawnLootFountain(mob.x, mob.y, 0, mob._gold * 1.8, mob._crystals * 1.6, 0)
        if (Math.random() < EXPLORE_DROPS.impItem) this._dropRegularItem(mob)
      } else {
        const count = 2 + (Math.random() < 0.5 ? 1 : 0)
        this._spawnLootFountain(mob.x, mob.y, count, mob._gold * 1.8, mob._crystals * 1.6, 0.14)
      }
    } else {
      const goldMult = this._getGoldDropMult()
      const goldAmount = Math.max(1, Math.round(mob._gold * goldMult))
      this.lootDrops.push({
        id: nextId('loot'),
        x: clamp(mob.x + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
        y: clamp(mob.y + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
        rarity: 'legendary',
        label: `+${goldAmount}G`,
        isGold: true,
        gold: goldAmount,
        isCrystal: false,
        crystals: 0,
        item: null,
        age: 0,
        magnet: false,
      })

      // Crystal drop on Guardians, Bosses, or 45% of normal mobs
      if (mob.kind === 'boss' || mob.kind === 'guardian' || Math.random() < 0.45) {
        const crystalAmount = Math.max(
          1,
          Math.round(mob._crystals * (1 + this._getBlessingStacks('loot_fortune') * 0.25))
        )
        this.lootDrops.push({
          id: nextId('loot'),
          x: clamp(mob.x + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
          y: clamp(mob.y + (Math.random() - 0.5) * 3.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
          rarity: 'rare',
          label: `星晶 +${crystalAmount}`,
          isGold: false,
          gold: 0,
          isCrystal: true,
          crystals: crystalAmount,
          item: null,
          age: 0,
          magnet: false,
        })
      }

      const lootLvl = this.guildBuffLevels.lootMatrix || 0
      const fortuneStacks = this._getBlessingStacks('loot_fortune')
      const elixirDropMult = this._hasCombatElixir('elixir_fortune') ? 1.45 : 1.0
      const inExplore = this.stageModeId === 'explore'
      const baseDropChance = inExplore
        ? (mob.kind === 'boss'
          ? EXPLORE_DROPS.eliteItem
          : mob.kind === 'guardian'
            ? EXPLORE_DROPS.guardianItem * (1 + fortuneStacks * 0.2)
            : EXPLORE_DROPS.normalItem * (1 + lootLvl * 0.1))
        : mob.kind === 'boss'
          ? 1.0
          : mob.kind === 'guardian'
            ? 0.45 + fortuneStacks * 0.08
            : 0.2 + lootLvl * 0.02 + (this.anomalyId === 'golden_tide' ? 0.1 : 0)
      const finalDropChance = Math.min(1.0, baseDropChance * elixirDropMult)

      if (Math.random() < finalDropChance) {
        const dropTier = this._getCurrentDropTier()
        const bonusRate = this._getBonusHighRarityRate()
        const prefSet = this._getCurrentPreferredSetId()
        let forcedRarity = null
        if (mob.kind === 'boss' && !mob._isZoneElite) {
          if (this.stageModeId === 'boss_rush') {
            forcedRarity = Math.random() < Math.min(0.45, 0.24 + bonusRate) ? 'mythic' : 'legendary'
          } else {
            const roll = Math.random()
            if (dropTier >= 4 && roll < Math.min(0.25, 0.06 + bonusRate)) forcedRarity = 'mythic'
            else if (roll < 0.52 + bonusRate) forcedRarity = 'legendary'
            else forcedRarity = 'epic'
          }
        }
        const item = generateItem(dropTier, forcedRarity, null, bonusRate, prefSet)
        this.lootDrops.push({
          id: nextId('loot'),
          x: clamp(mob.x + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
          y: clamp(mob.y + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
          rarity: item.rarity,
          label: item.name,
          isGold: false,
          gold: 0,
          isCrystal: false,
          crystals: 0,
          item,
          age: 0,
          magnet: false,
        })
      }
    }

    this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)

    if (this.targetId === mob.id) {
      this._ensureValidTarget()
    }
  }

  _dropRegularItem(mob) {
    const item = generateItem(this._getCurrentDropTier(), null, null, this._getBonusHighRarityRate(), this._getCurrentPreferredSetId())
    this.lootDrops.push({
      id: nextId('loot'),
      x: clamp(mob.x + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2),
      y: clamp(mob.y + (Math.random() - 0.5) * 4.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2),
      rarity: item.rarity,
      label: item.name,
      isGold: false,
      gold: 0,
      isCrystal: false,
      crystals: 0,
      item,
      age: 0,
      magnet: false,
    })
  }

  _damageHero(rawDmg) {
    if (this.scene !== 'combat' || this.hero.isDead || this.hero.iFrames > 0) return

    const stats = this._computeStats()
    const scaledRaw = rawDmg * stats.dmgTakenMult
    const mitigated = Math.max(2, Math.round(scaledRaw * (100 / (100 + stats.def * 1.3))))

    const wasShielded = this.hero.shield > 0
    let absorbed = 0
    let hpDmg = mitigated
    if (this.hero.shield > 0) {
      absorbed = Math.min(this.hero.shield, mitigated)
      this.hero.shield -= absorbed
      hpDmg = mitigated - absorbed
      if (this.hero.shield <= 0) {
        this.hero.shield = 0
        this.hero.shieldTimer = 0
      }
    }

    // Bastion 4pc Thorns Pulse while shielded!
    if (wasShielded && stats.bastionThornsActive) {
      this._spawnVfx({ type: 'ring', x: this.hero.x, y: this.hero.y, radius: 13, color: '#71e0a0', duration: 0.3 })
      for (const mob of this.mobs) {
        if (mob.alive && dist(this.hero.x, this.hero.y, mob.x, mob.y) <= 13 + mob.radius) {
          this._damageMob(mob, 0.5, { isSkill: true, isProc: true, staggerDmg: 10, color: '#71e0a0' })
        }
      }
    }

    // Flame Thorns Rune counter-bolts whenever hit!
    if (this._flameThornsTimer > 0 && wasShielded) {
      const lvl = this.skillLevels['3'] || 1
      const levelMult = 1 + (lvl - 1) * 0.14
      const bastionBoost = stats.bastionThornsActive ? 1.5 : 1.0
      const nearby = this.mobs
        .filter((m) => m.alive)
        .sort((a, b) => dist(this.hero.x, this.hero.y, a.x, a.y) - dist(this.hero.x, this.hero.y, b.x, b.y))
        .slice(0, 2)
      for (const target of nearby) {
        const ang = Math.atan2(target.y - this.hero.y, target.x - this.hero.x)
        this.projectiles.push({
          id: nextId('proj'),
          x: this.hero.x,
          y: this.hero.y,
          prevX: this.hero.x,
          prevY: this.hero.y,
          vx: Math.cos(ang) * 44,
          vy: Math.sin(ang) * 44,
          color: '#ff8a5c',
          size: 2.5,
          friendly: true,
          trail: [],
          _targetId: target.id,
          _mult: 0.72 * levelMult * bastionBoost,
          _stagger: 9,
          _life: 1.5,
        })
      }
    }

    soundEngine.playPlayerHit(hpDmg === 0)

    if (absorbed > 0 && hpDmg === 0) {
      this._spawnFloatingText(`護盾吸收 ${absorbed}`, this.hero.x, this.hero.y - 4.5, '#5ed8e8', 13, false, false)
      this._spawnParticles(this.hero.x, this.hero.y, 8, '#5ed8e8', 'spark', 15)
    } else if (hpDmg > 0) {
      this.hero.hp = Math.max(0, this.hero.hp - hpDmg)
      this.hero.hitFlash = 0.25
      this.hero.action = 'hit'
      this.hero.actionTimer = 0.2
      this.hero.actionDuration = 0.2
      this._addShake(0.32)
      this._flashScreen('#ff3858', 0.22)
      const label = absorbed > 0 ? `-${hpDmg} (盾-${absorbed})` : `-${hpDmg}`
      this._spawnFloatingText(label, this.hero.x, this.hero.y - 4.5, '#ff5f7a', 14, false, false)
    }

    if (this.hero.hp <= 0) {
      this.hero.isDead = true
      this.hero.action = 'hit'
      this.combo = 0
      if (this.stageModeId === 'zone_boss') {
        // Resolved in _updateWaveFlow: never clear entity arrays from inside their update loops
        this._zoneBossFailPending = true
        return
      }
      if (this.farmSession && this.stageModeId === 'explore') this.farmSession.deaths += 1
      this._reviveTimer = 4.5
      this._setBanner('意識中斷｜星穹重塑中...', '4.5 秒後原地重塑，或點擊撤回據點重整裝備', 4.5)
      this._pushChat('系統', '英雄戰敗，正在啟動緊急星穹重塑...', 'combat')
    }
  }

  _getItemSellGold(item) {
    return getItemSellGold(item)
  }

  _getItemSalvageCrystals(item) {
    return getItemSalvageCrystals(item)
  }

  _collectLoot(loot) {
    if (loot.isGold) {
      this.gold += loot.gold
      this._trackFarm('gold', loot.gold)
      this._spawnFloatingText(`+${loot.gold}G`, loot.x, loot.y - 3, '#ffd670', 13, false, false)
      soundEngine.playCoin()
      return
    }
    if (loot.isCrystal) {
      this.crystals += loot.crystals
      this._trackFarm('crystals', loot.crystals)
      this._spawnFloatingText(`+${loot.crystals} 星晶`, loot.x, loot.y - 3, '#72ebff', 13, false, false)
      soundEngine.playLoot('rare')
      return
    }
    if (loot.item) {
      const item = loot.item
      const rarityInfo = RARITIES[item.rarity] || RARITIES.common
      this._trackFarm('items', 1)

      // Auto-Sell Filter
      if (isAutoSold(item, this.settings.autoSellRarity)) {
        const gain = this._getItemSellGold(item)
        this.gold += gain
        this._trackFarm('gold', gain)
        soundEngine.playCoin()
        this._spawnFloatingText(`+${gain}G (自動售)`, loot.x, loot.y - 3, '#ffd670', 13, false, false)
        return
      }

      soundEngine.playLoot(item.rarity)
      const stored = this._storeItemOrSalvage(item)
      if (!stored.stored) {
        this._trackFarm('crystals', stored.crystals)
        this._spawnFloatingText(`背包已滿・自動分解 +${stored.crystals} 星晶`, loot.x, loot.y - 3, '#72ebff', 13, false, false)
      } else {
        if (stored.salvaged) {
          this._trackFarm('crystals', stored.crystals)
          this._spawnFloatingText(`背包已滿・分解舊裝 +${stored.crystals} 星晶`, loot.x, loot.y - 1, '#72ebff', 12, false, false)
        }
        this._spawnFloatingText(`獲得 [${rarityInfo.label}] ${item.name}`, loot.x, loot.y - 3.5, rarityInfo.color, 14, true, false)
        if (item.rarity === 'mythic') {
          this._notify(`✦ 獲得神話裝備：${item.name}！`, rarityInfo.color)
          this._pushChat('戰利品', `獲得神話裝備【${item.name}】！`, 'loot')
        } else if (item.rarity === 'legendary') {
          this._notify(`獲得傳說裝備：${item.name}！`, rarityInfo.color)
        }
      }
    }
  }

  // ==================== PUBLIC PLAYER ACTIONS & INTERACTION ====================

  setKey(key, isDown) {
    const k = String(key || '').toLowerCase()
    if (k in this.keys) {
      this.keys[k] = Boolean(isDown)
      if (isDown) {
        this.moveMarker = null
      }
    }
  }

  setPointerWorld(wx, wy) {
    this.pointerWorld.x = clamp(wx, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
    this.pointerWorld.y = clamp(wy, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
  }

  hitTestArena(wx, wy) {
    if (this.scene === 'hub') {
      for (const st of HUB_STATIONS) {
        if (dist(wx, wy, st.x, st.y) <= st.radius + 2.5) {
          return 'station'
        }
      }
      return null
    }

    for (const loot of this.lootDrops) {
      if (dist(wx, wy, loot.x, loot.y) <= 4.2) return 'loot'
    }
    for (const chest of this.chests) {
      if (!chest.opened && dist(wx, wy, chest.x, chest.y) <= 5.2) return 'chest'
    }
    for (const shrine of this.shrines) {
      if (!shrine.used && dist(wx, wy, shrine.x, shrine.y) <= shrine.radius + 1.5) return 'shrine'
    }
    for (const mob of this.mobs) {
      if (mob.alive && dist(wx, wy, mob.x, mob.y) <= mob.radius + 3.2) return 'mob'
    }
    return null
  }

  handleArenaClick(wx, wy) {
    soundEngine.unlock()
    const cx = clamp(wx, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
    const cy = clamp(wy, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
    this.setPointerWorld(cx, cy)

    if (this.scene === 'hub') {
      let clickedStation = null
      let bestDist = Infinity
      for (const st of HUB_STATIONS) {
        const d = dist(cx, cy, st.x, st.y)
        if (d <= st.radius + 2.5 && d < bestDist) {
          bestDist = d
          clickedStation = st
        }
      }
      if (clickedStation) {
        const ang = Math.atan2(this.hero.y - clickedStation.y, this.hero.x - clickedStation.x)
        const approachX = clamp(
          clickedStation.x + Math.cos(ang) * Math.max(3, clickedStation.radius * 0.65),
          WORLD_BOUNDS.minX,
          WORLD_BOUNDS.maxX
        )
        const approachY = clamp(
          clickedStation.y + Math.sin(ang) * Math.max(3, clickedStation.radius * 0.65),
          WORLD_BOUNDS.minY,
          WORLD_BOUNDS.maxY
        )
        this.moveMarker = { x: approachX, y: approachY, life: 3.0 }
        this.hero.aimAngle = Math.atan2(clickedStation.y - this.hero.y, clickedStation.x - this.hero.x)
        this.hero.facing = clickedStation.x >= this.hero.x ? 'right' : 'left'
        soundEngine.playUiClick()
        return `station:${clickedStation.panel}`
      }

      this.moveMarker = { x: cx, y: cy, life: 2.8 }
      this.hero.aimAngle = Math.atan2(cy - this.hero.y, cx - this.hero.x)
      this.hero.facing = cx >= this.hero.x ? 'right' : 'left'
      return 'move'
    }

    // Combat scene clicks
    let clickedLootIdx = -1
    let bestLootD = 4.5
    this.lootDrops.forEach((l, idx) => {
      const d = dist(cx, cy, l.x, l.y)
      if (d <= bestLootD) {
        bestLootD = d
        clickedLootIdx = idx
      }
    })
    if (clickedLootIdx >= 0) {
      const [loot] = this.lootDrops.splice(clickedLootIdx, 1)
      this._collectLoot(loot)
      return 'loot'
    }

    for (const chest of this.chests) {
      if (!chest.opened && dist(cx, cy, chest.x, chest.y) <= 5.5) {
        this._openChest(chest)
        return 'chest'
      }
    }

    for (const shrine of this.shrines) {
      if (!shrine.used && dist(cx, cy, shrine.x, shrine.y) <= shrine.radius + 2.0) {
        this._activateShrine(shrine)
        return 'shrine'
      }
    }

    let clickedMob = null
    let bestMobD = Infinity
    for (const mob of this.mobs) {
      if (!mob.alive) continue
      const d = dist(cx, cy, mob.x, mob.y)
      if (d <= mob.radius + 3.5 && d < bestMobD) {
        bestMobD = d
        clickedMob = mob
      }
    }
    if (clickedMob) {
      this.targetId = clickedMob.id
      this.hero.aimAngle = Math.atan2(clickedMob.y - this.hero.y, clickedMob.x - this.hero.x)
      this.hero.facing = clickedMob.x >= this.hero.x ? 'right' : 'left'
      this.moveMarker = null
      soundEngine.playUiClick()
      return 'mob'
    }

    this.moveMarker = { x: cx, y: cy, life: 1.6 }
    this.hero.aimAngle = Math.atan2(cy - this.hero.y, cx - this.hero.x)
    this.hero.facing = cx >= this.hero.x ? 'right' : 'left'
    return 'move'
  }

  cycleTarget() {
    soundEngine.unlock()
    if (this.scene !== 'combat') return
    const alive = this.mobs.filter((m) => m.alive)
    if (alive.length === 0) {
      this.targetId = null
      return
    }
    const idx = alive.findIndex((m) => m.id === this.targetId)
    const next = alive[(idx + 1) % alive.length]
    this.targetId = next.id
    soundEngine.playUiClick()
  }

  // ==================== SKILLS, RUNES & TRAINER ====================

  unlockSkillRune(skillKey, runeId) {
    soundEngine.unlock()
    const k = String(skillKey)
    const list = SKILL_RUNES[k]
    if (!list) return false
    const runeDef = list.find((r) => r.id === runeId)
    if (!runeDef) return false

    const unlocked = this.unlockedRunes[k] || ['default']
    if (unlocked.includes(runeId)) {
      return this.setSkillRune(k, runeId)
    }

    const cost = runeDef.unlockCost || {}
    const needSp = cost.sp || 0
    const needGold = cost.gold || 0
    const needCores = cost.cores || 0

    if (this.skillPoints < needSp) {
      this._notify(`技能點數不足（需要 ${needSp} 點）`, '#ff7a95')
      return false
    }
    if (this.gold < needGold) {
      this._notify(`星幣不足（需要 ${needGold} 星幣）`, '#ff7a95')
      return false
    }
    if (this.cores < needCores) {
      this._notify(`星淵核心不足（需要 ${needCores} 顆）`, '#ff7a95')
      return false
    }

    this.skillPoints -= needSp
    this.gold -= needGold
    this.cores -= needCores
    unlocked.push(runeId)
    this.unlockedRunes[k] = unlocked
    this.skillRunes[k] = runeId

    const sk = SKILLS.find((s) => s.key === k)
    soundEngine.playBlessing()
    this._notify(`已解鎖並裝備 ${sk ? sk.name : '技能'} 符文：【${runeDef.name}】！`, runeDef.color)
    this._saveState()
    return true
  }

  setSkillRune(skillKey, runeId) {
    soundEngine.unlock()
    const k = String(skillKey)
    const list = SKILL_RUNES[k]
    if (!list) return false
    const runeDef = list.find((r) => r.id === runeId)
    if (!runeDef) return false

    const unlocked = this.unlockedRunes[k] || ['default']
    if (!unlocked.includes(runeId)) {
      this._notify(`符文【${runeDef.name}】尚未解鎖`, '#ff7a95')
      return false
    }

    this.skillRunes[k] = runeId
    const sk = SKILLS.find((s) => s.key === k)
    soundEngine.playEquip()
    this._notify(`${sk ? sk.name : '技能'}符文切換：【${runeDef.name}】`, runeDef.color)
    this._saveState()
    return true
  }

  upgradeSkill(skillKey) {
    soundEngine.unlock()
    const k = String(skillKey)
    if (!(k in this.skillLevels)) return false
    if (this.skillPoints <= 0) {
      this._notify('技能點數不足', '#ff7a95')
      return false
    }
    if (this.skillLevels[k] >= 10) return false
    this.skillPoints -= 1
    this.skillLevels[k] += 1
    soundEngine.playLevelUp()
    const sk = SKILLS.find((s) => s.key === k)
    this._notify(`${sk ? sk.name : '技能'} 提升至 Lv.${this.skillLevels[k]}`, '#ffd870')
    this._saveState()
    return true
  }

  respecSkills() {
    soundEngine.unlock()
    let spent = 0
    for (const k of Object.keys(this.skillLevels)) {
      spent += Math.max(0, (this.skillLevels[k] || 1) - 1)
    }
    if (spent <= 0) {
      this._notify('所有技能皆為 Lv.1，無需洗點', '#c4bddb')
      return false
    }
    if (this.gold < RESPEC_GOLD_COST) {
      this._notify(`星幣不足（技能洗點需 ${RESPEC_GOLD_COST} 星幣）`, '#ff7a95')
      return false
    }
    this.gold -= RESPEC_GOLD_COST
    for (const k of Object.keys(this.skillLevels)) {
      this.skillLevels[k] = 1
    }
    this.skillPoints += spent
    soundEngine.playBlessing()
    this._notify(`技能洗點完成！已返還 ${spent} 點技能點`, '#c47dff')
    this._saveState()
    return true
  }

  // ==================== BLACKSMITH (ENHANCE + PITY, CRAFT, REFORGE) ====================

  getEnhanceInfo(slotKey) {
    const item = this.equipment[slotKey] || null
    if (!item) return null
    const enh = item.enhance || 0
    const tier = item.tier || 1
    const isMax = enh >= MAX_ENHANCE
    const costGold = isMax ? 0 : Math.round(600 * (enh + 1) * econScale(tier))
    const costCrystals = isMax ? 0 : Math.round((60 + enh * 50) * econScale(tier))
    const costCores = isMax ? 0 : enh >= 9 ? 2 : enh >= 5 ? 1 : 0
    const baseRate = enh < 4 ? 100 : Math.max(30, 90 - (enh - 3) * 8)
    const pityCount = this.enhancePity[slotKey] || 0
    const pityBonus = pityCount * 12
    const successRate = isMax ? 0 : Math.min(100, baseRate + pityBonus)
    const materials = {}
    if (!isMax && enh >= ENHANCE_TROPHY_FROM) {
      materials[this._pickTrophyForEnhance()] = 1
    }
    const canAfford =
      !isMax &&
      this.gold >= costGold &&
      this.crystals >= costCrystals &&
      this.cores >= costCores &&
      this._hasMaterials(materials)

    return {
      slotKey,
      item,
      enhance: enh,
      maxEnhance: MAX_ENHANCE,
      isMax,
      costGold,
      costCrystals,
      costCores,
      baseRate,
      pityCount,
      pityBonus,
      successRate,
      materials,
      canAfford,
    }
  }

  // Lowest-tier boss trophy the player owns (falls back to zone 1's trophy for display).
  _pickTrophyForEnhance() {
    for (const z of EXPLORE_ZONES) {
      if ((this.materials[z.trophyMaterial] || 0) > 0) return z.trophyMaterial
    }
    return EXPLORE_ZONES[0].trophyMaterial
  }

  enhanceSlot(slotKey) {
    soundEngine.unlock()
    const info = this.getEnhanceInfo(slotKey)
    if (!info || !info.item) return { ok: false, success: false }
    if (info.isMax) {
      this._notify(`${info.item.name} 已達最高強化 +${MAX_ENHANCE}`, '#ffd670')
      return { ok: false, success: false }
    }
    if (this.gold < info.costGold) {
      this._notify(`星幣不足（需要 ${info.costGold}）`, '#ff7a95')
      return { ok: false, success: false }
    }
    if (this.crystals < info.costCrystals) {
      this._notify(`星晶不足（需要 ${info.costCrystals}）`, '#ff7a95')
      return { ok: false, success: false }
    }
    if (this.cores < info.costCores) {
      this._notify(`星淵核心不足（需要 ${info.costCores}）`, '#ff7a95')
      return { ok: false, success: false }
    }
    if (!this._hasMaterials(info.materials)) {
      this._notify(`+11 以上強化需要區域頭目戰利品：${this._describeMissingMaterials(info.materials)}`, '#ff7a95')
      return { ok: false, success: false }
    }

    this._spendMaterials(info.materials)
    this.gold -= info.costGold
    this.crystals -= info.costCrystals
    this.cores -= info.costCores

    const succeeded = Math.random() * 100 < info.successRate
    if (succeeded) {
      info.item.enhance = (info.item.enhance || 0) + 1
      this.enhancePity[slotKey] = 0
      this._recomputeMaxHp(false)
      soundEngine.playForge(true)
      this._notify(`⚒ 鍛造突破成功！${info.item.name} 強化至 +${info.item.enhance}！`, '#ffd870')
      this._saveState()
      return { ok: true, success: true, enhance: info.item.enhance }
    }

    // Non-destructive failure + +12% pity bonus
    this.enhancePity[slotKey] = (this.enhancePity[slotKey] || 0) + 1
    const nextRate = Math.min(100, info.baseRate + this.enhancePity[slotKey] * 12)
    soundEngine.playForge(false)
    this._notify(`⚒ 強化未突破（裝備未受損），保底成功率提升至 ${nextRate}%！`, '#ff9d5c')
    this._saveState()
    return { ok: true, success: false, enhance: info.item.enhance }
  }

  getCraftCost(guaranteedMythic = false, setId = null) {
    const towerTier = Math.max(1, Math.floor(this.highestTowerFloor / 2) + 1)
    const cleared = this._highestClearedZone()
    const tier = Math.max(towerTier, cleared ? cleared.dropTier : 1)
    const cost = guaranteedMythic
      ? { tier, gold: Math.round(25000 * econScale(tier)), crystals: Math.round(1500 * econScale(tier)), cores: 3 }
      : { tier, gold: Math.round(4000 * econScale(tier)), crystals: Math.round(300 * econScale(tier)), cores: 0 }
    const materials = {}
    const setMat = setId ? SET_CRAFT_MATERIAL[setId] : null
    if (setMat) {
      materials[setMat.materialId] = guaranteedMythic ? setMat.qty * 2 : setMat.qty
    }
    let requiresBossClear = false
    if (guaranteedMythic) {
      if (cleared) {
        materials[cleared.trophyMaterial] = (materials[cleared.trophyMaterial] || 0) + 1
      } else {
        requiresBossClear = true
      }
    }
    cost.setId = setMat ? setId : null
    cost.materials = materials
    cost.requiresBossClear = requiresBossClear
    cost.canAfford =
      !requiresBossClear &&
      this.gold >= cost.gold &&
      this.crystals >= cost.crystals &&
      this.cores >= cost.cores &&
      this._hasMaterials(materials)
    return cost
  }

  craftEquipment(slotKey, setId = null, guaranteedMythic = false) {
    soundEngine.unlock()
    if (!EQUIP_SLOTS.some((s) => s.key === slotKey)) return null
    if (this.inventory.length >= this.maxInventory) {
      this._notify('背包已滿，請先清理或擴充背包', '#ff7a95')
      return null
    }

    const validSetIdForCost = setId && GEAR_SETS[setId] ? setId : null
    const cost = this.getCraftCost(guaranteedMythic, validSetIdForCost)
    if (cost.requiresBossClear) {
      this._notify('神話打造需要區域頭目戰利品：請先擊破任一區域頭目', '#ff7a95')
      return null
    }
    if (!this._hasMaterials(cost.materials)) {
      this._notify(`素材不足：${this._describeMissingMaterials(cost.materials)}`, '#ff7a95')
      return null
    }
    if (this.gold < cost.gold) {
      this._notify(`星幣不足（需要 ${cost.gold}）`, '#ff7a95')
      return null
    }
    if (this.crystals < cost.crystals) {
      this._notify(`星晶不足（需要 ${cost.crystals}）`, '#ff7a95')
      return null
    }
    if (this.cores < cost.cores) {
      this._notify(`星淵核心不足（需要 ${cost.cores}）`, '#ff7a95')
      return null
    }

    this._spendMaterials(cost.materials)
    this.gold -= cost.gold
    this.crystals -= cost.crystals
    this.cores -= cost.cores

    const rarity = guaranteedMythic
      ? Math.random() < 0.4
        ? 'mythic'
        : 'legendary'
      : Math.random() < 0.25
        ? 'legendary'
        : 'epic'

    const validSetId = setId && GEAR_SETS[setId] ? setId : null
    const item = generateItem(cost.tier, rarity, slotKey, 0, validSetId)

    // Targeted set crafting guarantees the exact chosen set!
    if (validSetId && item.setId !== validSetId) {
      item.setId = validSetId
      const setShort = GEAR_SETS[validSetId].short
      const stripped = item.name.replace(/^[^·]+·/, '')
      item.name = `${setShort}·${stripped}`
    }

    this.inventory.unshift(item)
    soundEngine.playForge(true)
    soundEngine.playLoot(item.rarity)
    const rInfo = RARITIES[item.rarity]
    this._notify(`⚒ 打造成功！獲得 [${rInfo.label}] ${item.name}`, rInfo.color)
    this._saveState()
    return item
  }

  getReforgeCost(slotKey) {
    const item = this.equipment[slotKey]
    const count = item ? item.reforgeCount || 0 : 0
    const scale = econScale(item ? item.tier || 1 : 1)
    return {
      gold: Math.round((2500 + count * 1200) * scale),
      crystals: Math.round((200 + count * 100) * scale),
      count,
    }
  }

  reforgeSlotAspect(slotKey) {
    soundEngine.unlock()
    const item = this.equipment[slotKey]
    if (!item) return false
    if (!['epic', 'legendary', 'mythic'].includes(item.rarity)) {
      this._notify('僅史詩以上裝備可重鑄傳奇威能詞綴', '#ff7a95')
      return false
    }
    const cost = this.getReforgeCost(slotKey)
    if (this.gold < cost.gold) {
      this._notify(`星幣不足（需要 ${cost.gold}）`, '#ff7a95')
      return false
    }
    if (this.crystals < cost.crystals) {
      this._notify(`星晶不足（需要 ${cost.crystals}）`, '#ff7a95')
      return false
    }

    this.gold -= cost.gold
    this.crystals -= cost.crystals
    item.aspect = rollRandomAspect(item.aspect)
    item.reforgeCount = (item.reforgeCount || 0) + 1
    const asp = ITEM_ASPECTS[item.aspect]
    soundEngine.playForge(true)
    this._notify(`${item.name} 威能重鑄為【${asp.icon} ${asp.name}】！`, asp.color)
    this._saveState()
    return true
  }

  // ==================== MERCHANT SHOP ====================

  buyShopItem(shopItemId) {
    soundEngine.unlock()
    const itemDef = SHOP_ITEMS.find((i) => i.id === shopItemId)
    if (!itemDef) return false

    if (itemDef.maxPurchases) {
      const bought = this.shopPurchases[itemDef.id] || 0
      if (bought >= itemDef.maxPurchases) {
        this._notify(`${itemDef.name} 已達購買上限`, '#c4bddb')
        return false
      }
    }

    if (itemDef.kind === 'elixir' && this.activeElixirs.includes(itemDef.id)) {
      this._notify(`已準備【${itemDef.name}】，下一場戰鬥將自動生效`, '#ffd670')
      return false
    }

    if (itemDef.kind === 'box' && this.inventory.length >= this.maxInventory) {
      this._notify('背包已滿，請先清理背包後再開啟裝備箱', '#ff7a95')
      return false
    }

    const needGold = itemDef.cost?.gold || 0
    const needCrystals = itemDef.cost?.crystals || 0
    const needCores = itemDef.cost?.cores || 0
    if (this.gold < needGold) {
      this._notify(`星幣不足（需要 ${needGold}）`, '#ff7a95')
      return false
    }
    if (this.crystals < needCrystals) {
      this._notify(`星晶不足（需要 ${needCrystals}）`, '#ff7a95')
      return false
    }
    if (this.cores < needCores) {
      this._notify(`星淵核心不足（需要 ${needCores}）`, '#ff7a95')
      return false
    }

    this.gold -= needGold
    this.crystals -= needCrystals
    this.cores -= needCores

    if (itemDef.kind === 'elixir') {
      this.activeElixirs.push(itemDef.id)
      soundEngine.playCoin()
      this._notify(`已購入【${itemDef.name}】，出擊時自動啟動！`, itemDef.color)
      this._saveState()
      return true
    }

    if (itemDef.kind === 'box') {
      const tier = Math.max(1, Math.floor(this.highestTowerFloor / 2) + 1)
      const roll = Math.random()
      const rarity = roll < 0.1 ? 'mythic' : roll < 0.48 ? 'legendary' : 'epic'
      const gear = generateItem(tier, rarity, null, 0.15, null)
      if (!gear.setId && !gear.aspect) {
        gear.aspect = rollRandomAspect()
      }
      this.inventory.unshift(gear)
      soundEngine.playChest()
      soundEngine.playLoot(gear.rarity)
      const rInfo = RARITIES[gear.rarity]
      this._notify(`🎁 開出 [${rInfo.label}] ${gear.name}！`, rInfo.color)
      this._saveState()
      return gear
    }

    if (itemDef.id === 'bag_expand') {
      this.shopPurchases.bag_expand = (this.shopPurchases.bag_expand || 0) + 1
      this.maxInventory = BASE_MAX_INVENTORY + this.shopPurchases.bag_expand * 40
      soundEngine.playLevelUp()
      this._notify(`🎒 空間折疊完成！背包上限擴充至 ${this.maxInventory} 格！`, '#71e0a0')
      this._saveState()
      return true
    }

    if (itemDef.id === 'core_bundle') {
      this.cores += 1
      soundEngine.playBlessing()
      this._notify('❖ 凝聚成功！獲得【星淵核心 ×1】', '#ff5e95')
      this._saveState()
      return true
    }

    this._saveState()
    return true
  }

  // ==================== INVENTORY, LOCKING, SELL / SALVAGE & BULK DISPOSE ====================

  equipItem(itemId) {
    soundEngine.unlock()
    const idx = this.inventory.findIndex((it) => it.id === itemId)
    if (idx < 0) return false
    const item = this.inventory[idx]
    const prev = this.equipment[item.slot] || null
    this.equipment[item.slot] = item
    this.inventory.splice(idx, 1)
    if (prev) {
      this.inventory.splice(idx, 0, prev)
    }
    this._recomputeMaxHp(false)
    soundEngine.playEquip()
    this._notify(`已裝備：${item.name}`, (RARITIES[item.rarity] || RARITIES.rare).color)
    this._saveState()
    return true
  }

  toggleLockItem(itemId) {
    soundEngine.unlock()
    let target = this.inventory.find((it) => it.id === itemId)
    if (!target) {
      target = Object.values(this.equipment).find((it) => it && it.id === itemId)
    }
    if (!target) return false
    target.locked = !target.locked
    soundEngine.playUiClick()
    this._notify(`${target.name} ${target.locked ? '🔒 已鎖定' : '🔓 已解鎖'}`, target.locked ? '#ffd670' : '#c4bddb')
    this._saveState()
    return target.locked
  }

  sellItem(itemId) {
    soundEngine.unlock()
    const idx = this.inventory.findIndex((it) => it.id === itemId)
    if (idx < 0) return false
    const item = this.inventory[idx]
    if (item.locked) {
      this._notify('該裝備已鎖定，請先解鎖再販售', '#ff7a95')
      return false
    }
    this.inventory.splice(idx, 1)
    const gain = this._getItemSellGold(item)
    this.gold += gain
    soundEngine.playCoin()
    this._notify(`販售 ${item.name} 獲得 +${gain} 星幣`, '#ffd670')
    this._saveState()
    return true
  }

  salvageItem(itemId) {
    soundEngine.unlock()
    const idx = this.inventory.findIndex((it) => it.id === itemId)
    if (idx < 0) return false
    const item = this.inventory[idx]
    if (item.locked) {
      this._notify('該裝備已鎖定，請先解鎖再分解', '#ff7a95')
      return false
    }
    this.inventory.splice(idx, 1)
    const gain = this._getItemSalvageCrystals(item)
    this.crystals += gain
    soundEngine.playUiClick()
    this._notify(`分解 ${item.name} 獲得 +${gain} 星晶`, '#72ebff')
    this._saveState()
    return true
  }

  _matchBulkDispose(item, { maxRarity = 'rare', obsoleteOnly = false } = {}) {
    if (!item || item.locked) return false
    const itemRank = RARITIES[item.rarity]?.rank || 1
    const withinRarity =
      maxRarity === 'all' || !maxRarity
        ? true
        : itemRank <= (RARITIES[maxRarity]?.rank || 2)

    if (obsoleteOnly) {
      const equipped = this.equipment[item.slot]
      const isObsolete = getItemPower(item) < getItemPower(equipped)
      return isObsolete && withinRarity
    }
    return withinRarity
  }

  previewBulkDispose({ mode = 'sell', maxRarity = 'rare', obsoleteOnly = false } = {}) {
    let count = 0
    let gold = 0
    let crystals = 0
    for (const item of this.inventory) {
      if (this._matchBulkDispose(item, { maxRarity, obsoleteOnly })) {
        count += 1
        gold += this._getItemSellGold(item)
        crystals += this._getItemSalvageCrystals(item)
      }
    }
    return {
      mode,
      maxRarity,
      obsoleteOnly,
      count,
      gold: mode === 'sell' ? gold : 0,
      crystals: mode === 'salvage' ? crystals : 0,
    }
  }

  bulkDisposeItems({ mode = 'sell', maxRarity = 'rare', obsoleteOnly = false } = {}) {
    soundEngine.unlock()
    let count = 0
    let gold = 0
    let crystals = 0

    this.inventory = this.inventory.filter((item) => {
      if (this._matchBulkDispose(item, { maxRarity, obsoleteOnly })) {
        count += 1
        if (mode === 'sell') {
          gold += this._getItemSellGold(item)
        } else {
          crystals += this._getItemSalvageCrystals(item)
        }
        return false
      }
      return true
    })

    if (count > 0) {
      if (mode === 'sell') {
        this.gold += gold
        soundEngine.playCoin()
        this._notify(`批量販售 ${count} 件裝備，獲得 +${gold} 星幣`, '#ffd670')
      } else {
        this.crystals += crystals
        soundEngine.playUiClick()
        this._notify(`批量分解 ${count} 件裝備，獲得 +${crystals} 星晶`, '#72ebff')
      }
      this._saveState()
    } else {
      this._notify('沒有符合條件的未鎖定裝備', '#c4bddb')
    }

    return { count, gold, crystals }
  }

  salvageLowRarity() {
    return this.bulkDisposeItems({ mode: 'salvage', maxRarity: 'rare', obsoleteOnly: false }).count
  }

  // ==================== BLESSINGS, GUILD & BOUNTY QUESTS ====================

  pickBlessing(blessingId) {
    soundEngine.unlock()
    const def =
      this.pendingBlessings.find((b) => b.id === blessingId) ||
      BLESSINGS.find((b) => b.id === blessingId)
    if (!def) return false

    const prevMaxHp = this.hero.maxHp
    this.blessings[def.id] = (this.blessings[def.id] || 0) + 1
    this.pendingBlessings = []
    this._recomputeMaxHp(false)
    if (def.id === 'vital_aegis' && this.hero.maxHp > prevMaxHp) {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + (this.hero.maxHp - prevMaxHp))
    }

    soundEngine.playBlessing()
    this._spawnParticles(this.hero.x, this.hero.y, 20, def.color, 'diamond', 22)
    this._spawnFloatingText(`✦ 賜福：${def.name} ✦`, this.hero.x, this.hero.y - 6, def.color, 17, true, true)
    this._notify(`獲得本趟爬塔祝福：【${def.name}】 (×${this.blessings[def.id]})`, def.color)
    this._saveState()
    return true
  }

  upgradeGuildBuff(buffId) {
    soundEngine.unlock()
    const def = GUILD_BUFFS.find((b) => b.id === buffId)
    if (!def) return false
    const lvl = this.guildBuffLevels[buffId] || 0
    if (lvl >= def.maxLevel) return false
    const costGold = def.baseGold * (lvl + 1)
    const costCrystals = def.baseCrystals * (lvl + 1)
    if (this.gold < costGold) {
      this._notify(`星幣不足（需要 ${costGold}）`, '#ff7a95')
      return false
    }
    if (this.crystals < costCrystals) {
      this._notify(`星晶不足（需要 ${costCrystals}）`, '#ff7a95')
      return false
    }
    this.gold -= costGold
    this.crystals -= costCrystals
    this.guildBuffLevels[buffId] = lvl + 1
    this._recomputeMaxHp(false)
    soundEngine.playLevelUp()
    this._notify(`${def.name} 升至 Lv.${lvl + 1}`, '#d395ff')
    this._saveState()
    return true
  }

  claimQuest(questId) {
    soundEngine.unlock()
    const q = this.quests.find((item) => item.id === questId)
    if (!q || q.claimed || q.progress < q.goal) return false
    const rGold = q.rewardGold || 0
    const rCrystals = q.rewardCrystals || 0
    const rCores = q.rewardCores || 0
    const rExp = q.rewardExp || 0

    this.gold += rGold
    this.crystals += rCrystals
    this.cores += rCores
    this._grantExp(rExp)
    soundEngine.playCoin()
    soundEngine.playLoot('epic')

    const coreTxt = rCores > 0 ? ` / +${rCores} 核心` : ''
    this._notify(`領取懸賞「${q.title}」：+${rGold}G / +${rCrystals} 星晶${coreTxt}`, '#71e0a0')

    q.tier = (q.tier || 1) + 1
    q.progress = 0
    q.claimed = false
    q.goal = Math.max(1, Math.round(q.goal * 1.45))
    q.rewardGold = Math.round(rGold * 1.35)
    q.rewardCrystals = Math.round(rCrystals * 1.35)
    q.rewardExp = Math.round(rExp * 1.3)
    if (rCores > 0 && q.tier % 2 === 1) {
      q.rewardCores = rCores + 1
    }
    this._saveState()
    return true
  }

  // ==================== HERO COMBAT SKILLS, DASH & ULTIMATE ====================

  _getDesiredDirection() {
    let dx = (this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)
    let dy = (this.keys.s || this.keys.arrowdown ? 1 : 0) - (this.keys.w || this.keys.arrowup ? 1 : 0)
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy)
      return { dx: dx / len, dy: dy / len, active: true }
    }
    if (this.moveMarker) {
      const mx = this.moveMarker.x - this.hero.x
      const my = this.moveMarker.y - this.hero.y
      const d = Math.hypot(mx, my)
      if (d > 1.2) {
        return { dx: mx / d, dy: my / d, active: true }
      }
    }
    return { dx: Math.cos(this.hero.aimAngle), dy: Math.sin(this.hero.aimAngle), active: false }
  }

  _isHeroInsideTelegraph() {
    const hx = this.hero.x
    const hy = this.hero.y
    for (const t of this.telegraphs) {
      if (t.shape === 'safezone') continue
      if (t.shape === 'circle') {
        if (dist(hx, hy, t.x, t.y) <= t.radius + 1.2) return true
      } else if (t.shape === 'line') {
        const halfW = (t.width || 6) * 0.5
        if (pointToSegmentDist(hx, hy, t.x, t.y, t.x2 ?? t.x, t.y2 ?? t.y) <= halfW + 1.2) {
          return true
        }
      } else if (t.shape === 'ring') {
        const d = dist(hx, hy, t.x, t.y)
        const inner = t.innerRadius ?? t.radius * 0.52
        if (d >= inner - 1.2 && d <= t.radius + 1.2) return true
      }
    }
    return false
  }

  dash() {
    soundEngine.unlock()
    if (this.hero.isDead || this.cooldowns.dash > 0) return false

    const isCombat = this.scene === 'combat'
    const isPerfect = isCombat && this._isHeroInsideTelegraph()

    const dir = this._getDesiredDirection()
    const dashDist = isPerfect ? 16.5 : 14.0
    const startX = this.hero.x
    const startY = this.hero.y
    const targetX = clamp(startX + dir.dx * dashDist, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
    const targetY = clamp(startY + dir.dy * dashDist, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)

    for (let i = 0; i < 4; i++) {
      const t = i / 4
      this.afterimages.push({
        x: startX + (targetX - startX) * t,
        y: startY + (targetY - startY) * t,
        facing: this.hero.facing,
        alpha: 0.72 - i * 0.12,
        life: 0.28,
        maxLife: 0.28,
        color: isPerfect ? '#70f5ff' : '#9c86ff',
      })
    }

    this.hero.x = targetX
    this.hero.y = targetY
    this.hero.facing = dir.dx >= 0 ? 'right' : 'left'
    this.hero.aimAngle = Math.atan2(dir.dy, dir.dx)
    this.hero.dashTimer = 0.22
    this.hero.iFrames = isPerfect ? 0.45 : 0.28
    this.hero.action = 'move'
    this.hero.actionTimer = 0.2
    this.hero.actionDuration = 0.2
    this.moveMarker = null

    const dashMasterStacks = this._getBlessingStacks('dash_master')
    const dashCd = Math.max(0.75, Number((EXTRA_SKILLS.dash.cd * Math.pow(0.75, dashMasterStacks)).toFixed(2)))
    this.cooldowns.dash = dashCd
    if (isCombat && dashMasterStacks > 0) {
      this._dashCritTimer = 2.0
    }

    if (isCombat && this._hasAspect('dash_bomb')) {
      this.zones.push({
        id: nextId('zone'),
        kind: 'dash_bomb',
        x: startX,
        y: startY,
        radius: 11,
        life: 0.9,
        maxLife: 0.9,
        color: '#72ebff',
      })
    }

    if (isPerfect) {
      this.timeScale = 0.22
      this._gainResonance(26)
      this._critBuffTimer = 4.0
      for (const s of SKILLS) {
        this.cooldowns[s.key] = Math.max(0, (this.cooldowns[s.key] || 0) - 1.4)
      }
      this.statsTotals.perfectDodges += 1
      this._incrementQuest('perfect_dodge', 1)

      soundEngine.playPerfectDodge()
      this._flashScreen('#70f0ff', 0.42)
      this._addShake(0.45)
      this._spawnVfx({
        type: 'perfect',
        x: startX,
        y: startY,
        radius: 16,
        color: '#72ebff',
        duration: 0.55,
      })
      this._spawnVfx({
        type: 'slash',
        x: this.hero.x,
        y: this.hero.y,
        angle: this.hero.aimAngle,
        radius: 18,
        color: '#88f5ff',
        duration: 0.32,
      })
      this._spawnParticles(startX, startY, 22, '#72ebff', 'diamond', 24)
      this._spawnFloatingText('✦ 完美閃避 ✦', this.hero.x, this.hero.y - 6, '#72ebff', 18, true, true)
      this._notify('觸發完美閃避！+26 共鳴・+35% 暴擊 (4s)・全技能 -1.4s CD', '#72ebff')

      for (const mob of this.mobs) {
        if (mob.alive && dist(startX, startY, mob.x, mob.y) <= 20 + mob.radius) {
          this._damageMob(mob, 1.75, {
            isSkill: true,
            staggerDmg: 22,
            color: '#72ebff',
            applyMark: true,
            isCounter: true,
          })
        }
      }
    } else {
      soundEngine.playDash()
      this._spawnParticles(startX, startY, 8, '#72ebff', 'spark', 14)
    }

    return true
  }

  castSkill(key) {
    soundEngine.unlock()
    if (this.scene !== 'combat') {
      this._notify('據點為安全區，請前往星界傳送門出擊！', '#72ebff')
      return false
    }
    const k = String(key)
    const skill = SKILLS.find((s) => s.key === k)
    if (!skill || this.hero.isDead) return false
    if ((this.cooldowns[k] || 0) > 0) return false

    const lvl = this.skillLevels[k] || 1
    const levelMult = 1 + (lvl - 1) * 0.14
    const rune = this._getSkillRune(k)
    const stats = this._computeStats()

    // Apply exact Rune CD trade-offs!
    let baseCd = skill.cd
    if (k === '1' && rune === 'tri_wave') baseCd += 0.8
    if (k === '1' && rune === 'shadow_pierce') baseCd += 1.4
    if (k === '2' && rune === 'black_hole') baseCd += 2.2
    if (k === '3' && rune === 'flame_thorns') baseCd += 1.5
    if (k === '5' && rune === 'railgun') baseCd += 2.5

    const cdFactor = 1 / (1 + stats.haste / 120)
    this.cooldowns[k] = Number((baseCd * cdFactor).toFixed(2))
    this._gainResonance(skill.resonance)

    const target = this._ensureValidTarget()
    if (target) {
      this.hero.aimAngle = Math.atan2(target.y - this.hero.y, target.x - this.hero.x)
      this.hero.facing = target.x >= this.hero.x ? 'right' : 'left'
    }

    if (k === '1') {
      this.hero.action = 'slash'
      this.hero.actionTimer = 0.42
      this.hero.actionDuration = 0.42
      this.hero.comboStep = (this.hero.comboStep + 1) % 3
      soundEngine.playSlash(this.hero.comboStep)

      if (rune === 'tri_wave') {
        // Trade-off: 0.72x per wave, NO Eclipse Mark, +0.8s CD
        this._addShake(0.24)
        this._spawnVfx({
          type: 'slash',
          x: this.hero.x,
          y: this.hero.y,
          angle: this.hero.aimAngle,
          radius: 14,
          color: '#6ceeff',
          duration: 0.28,
        })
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
            color: '#6ceeff',
            size: 3.4,
            friendly: true,
            piercing: true,
            kind: 'crescent',
            trail: [],
            _hitIds: [],
            _mult: 0.72 * levelMult,
            _stagger: 10,
            _applyMark: false, // Con: no Eclipse Mark
            _isSkill1: true,
            _life: 1.15,
          })
        }
      } else if (rune === 'shadow_pierce') {
        // Trade-off: guaranteed crit 2.55x single-target + stagger, +1.4s CD, 2s +15% dmg taken!
        const startX = this.hero.x
        const startY = this.hero.y
        const ang = target ? Math.atan2(target.y - startY, target.x - startX) : this.hero.aimAngle
        const destX = target
          ? clamp(target.x + Math.cos(ang) * 3.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
          : clamp(startX + Math.cos(ang) * 11, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
        const destY = target
          ? clamp(target.y + Math.sin(ang) * 3.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
          : clamp(startY + Math.sin(ang) * 11, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)

        for (let i = 0; i < 4; i++) {
          const t = i / 4
          this.afterimages.push({
            x: startX + (destX - startX) * t,
            y: startY + (destY - startY) * t,
            facing: this.hero.facing,
            alpha: 0.78 - i * 0.14,
            life: 0.34,
            maxLife: 0.34,
            color: '#ff79b0',
          })
        }

        this.hero.x = destX
        this.hero.y = destY
        this.hero.iFrames = Math.max(this.hero.iFrames, 0.22)
        this._shadowVulnTimer = 2.0 // Con: +15% dmg taken for 2s
        if (target) {
          this.hero.aimAngle = Math.atan2(target.y - destY, target.x - destX)
          this.hero.facing = target.x >= destX ? 'right' : 'left'
        }
        this._addShake(0.42)
        this._spawnVfx({
          type: 'slash',
          x: destX,
          y: destY,
          angle: this.hero.aimAngle,
          radius: 14,
          color: '#ff79b0',
          duration: 0.34,
        })
        this._spawnParticles(destX, destY, 16, '#ff79b0', 'spark', 22)

        if (target && target.alive) {
          this._spawnFloatingText('✦ 幻影背刺！', target.x, target.y - target.radius - 4, '#ff79b0', 15, true, false)
          this._damageMob(target, 2.55 * levelMult, {
            isSkill: true,
            isSkill1: true,
            staggerDmg: 32,
            color: '#ff79b0',
            applyMark: true,
            guaranteedCrit: true,
          })
        }
      } else {
        // Default: frontal cleave 1.85x + Eclipse Mark (+18% dmg taken)
        this._addShake(0.28)
        this._spawnVfx({
          type: 'slash',
          x: this.hero.x,
          y: this.hero.y,
          angle: this.hero.aimAngle,
          radius: skill.range,
          color: skill.color,
          duration: 0.36,
        })

        for (const mob of this.mobs) {
          if (!mob.alive) continue
          const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
          if (d > skill.range + mob.radius) continue
          const angToMob = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
          const diff = Math.abs(Math.atan2(Math.sin(angToMob - this.hero.aimAngle), Math.cos(angToMob - this.hero.aimAngle)))
          if (d <= 8 || diff <= 1.25) {
            this._damageMob(mob, skill.mult * levelMult, {
              isSkill: true,
              isSkill1: true,
              staggerDmg: 16,
              color: skill.color,
              applyMark: true,
            })
          }
        }
      }
    } else if (k === '2') {
      this.hero.action = 'nova'
      this.hero.actionTimer = 0.48
      this.hero.actionDuration = 0.48
      const castX = this.hero.x
      const castY = this.hero.y

      if (rune === 'black_hole') {
        // Trade-off: +2.2s CD, no Eclipse Mark detonation, steady vortex DoT
        const zx = target
          ? target.x
          : clamp(this.hero.x + Math.cos(this.hero.aimAngle) * 12, WORLD_BOUNDS.minX + 6, WORLD_BOUNDS.maxX - 6)
        const zy = target
          ? target.y
          : clamp(this.hero.y + Math.sin(this.hero.aimAngle) * 10, WORLD_BOUNDS.minY + 6, WORLD_BOUNDS.maxY - 6)
        soundEngine.playNova()
        this._addShake(0.34)
        this.zones.push({
          id: nextId('zone'),
          kind: 'black_hole',
          x: zx,
          y: zy,
          radius: 18,
          life: 3.6,
          maxLife: 3.6,
          color: '#9d66ff',
          _tickTimer: 0.12,
          _dmgMult: skill.mult * 0.38 * levelMult,
        })
        this._spawnFloatingText('◈ 黑洞奇點展開！', zx, zy - 5, '#b88aff', 15, true, false)
      } else if (rune === 'thunder_field') {
        // Trade-off: 0 stagger burst, enemies leaving field take no hits
        const zx = target
          ? target.x
          : clamp(this.hero.x + Math.cos(this.hero.aimAngle) * 10, WORLD_BOUNDS.minX + 6, WORLD_BOUNDS.maxX - 6)
        const zy = target
          ? target.y
          : clamp(this.hero.y + Math.sin(this.hero.aimAngle) * 8, WORLD_BOUNDS.minY + 6, WORLD_BOUNDS.maxY - 6)
        soundEngine.playLightning()
        this._addShake(0.3)
        this.zones.push({
          id: nextId('zone'),
          kind: 'thunder_field',
          x: zx,
          y: zy,
          radius: 21,
          life: 4.0,
          maxLife: 4.0,
          color: '#66e4ff',
          _tickTimer: 0.12,
          _dmgMult: skill.mult * 0.56 * levelMult,
        })
        this._spawnFloatingText('⚡ 星淵雷暴場！', zx, zy - 5, '#66e4ff', 15, true, false)
      } else {
        // Default: AoE nova 1.65x + Eclipse Mark detonation (+1.15x)
        soundEngine.playNova()
        this._addShake(0.45)
        this._flashScreen('#b17bff', 0.16)
        this._spawnVfx({
          type: 'nova',
          x: castX,
          y: castY,
          radius: skill.range,
          color: skill.color,
          duration: 0.5,
        })
        this._spawnParticles(castX, castY, 20, skill.color, 'diamond', 24)

        for (const mob of this.mobs) {
          if (!mob.alive) continue
          if (dist(castX, castY, mob.x, mob.y) <= skill.range + mob.radius) {
            const marked = mob.markTimer > 0
            const totalMult = (skill.mult + (marked ? 1.15 : 0)) * levelMult
            if (marked) {
              mob.markTimer = 0
              this._spawnFloatingText('◈ 星蝕碎裂！', mob.x, mob.y - mob.radius - 4, '#e0a8ff', 14, true, false)
            }
            this._damageMob(mob, totalMult, {
              isSkill: true,
              staggerDmg: 30,
              color: skill.color,
            })
          }
        }
      }

      if (this._hasAspect('nova_echo')) {
        const echoX = rune === 'default' ? castX : target ? target.x : castX
        const echoY = rune === 'default' ? castY : target ? target.y : castY
        this._delayedEvents.push({
          delay: 0.55,
          fn: () => {
            if (this.scene !== 'combat') return
            soundEngine.playNova()
            this._addShake(0.3)
            this._spawnVfx({
              type: 'nova',
              x: echoX,
              y: echoY,
              radius: skill.range * 0.9,
              color: '#d49cff',
              duration: 0.45,
            })
            this._spawnParticles(echoX, echoY, 16, '#d49cff', 'diamond', 20)
            this._spawnFloatingText('◈ 裂界迴響！', echoX, echoY - 5, '#d49cff', 14, true, false)
            for (const mob of this.mobs) {
              if (mob.alive && dist(echoX, echoY, mob.x, mob.y) <= skill.range * 0.9 + mob.radius) {
                this._damageMob(mob, skill.mult * 0.65 * levelMult, {
                  isSkill: true,
                  isProc: true,
                  staggerDmg: 18,
                  color: '#d49cff',
                })
              }
            }
          },
        })
      }
    } else if (k === '3') {
      this.hero.action = 'shield'
      this.hero.actionTimer = 0.35
      this.hero.actionDuration = 0.35

      // Trade-offs: chrono_haste gets thin 16% shield; flame_thorns gets -12% speed while shielded
      const shieldPct = rune === 'chrono_haste' ? 0.16 : skill.mult
      const shieldAmt = Math.round(this.hero.maxHp * shieldPct * levelMult * stats.shieldMult)
      this.hero.shield = shieldAmt
      this.hero.maxShield = Math.max(shieldAmt, this.hero.maxShield)
      this.hero.shieldTimer = rune === 'chrono_haste' ? 6.0 : 6.5
      if (rune === 'default') {
        this.hero.speedBoostTimer = 3.5
      }
      soundEngine.playShield()

      const vfxColor = rune === 'flame_thorns' ? '#ff8a5c' : rune === 'chrono_haste' ? '#88f7ff' : skill.color
      this._spawnVfx({
        type: 'shield',
        x: this.hero.x,
        y: this.hero.y,
        radius: skill.range,
        color: vfxColor,
        duration: 0.5,
      })

      if (rune === 'flame_thorns') {
        this._flameThornsTimer = 6.5
        this._flameThornsTick = 0.35
        this._spawnFloatingText(`星炎荊棘盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, '#ff8a5c', 14, true, false)
      } else if (rune === 'chrono_haste') {
        this._chronoTimer = 6.0
        this._spawnFloatingText(`時空加速盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, '#88f7ff', 14, true, false)
      } else {
        this._spawnFloatingText(`虛空護盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, '#5ed8e8', 14, false, false)
      }

      for (const mob of this.mobs) {
        if (!mob.alive) continue
        const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
        if (d <= skill.range + mob.radius) {
          const pushAng = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
          mob.x = clamp(mob.x + Math.cos(pushAng) * 4.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
          mob.y = clamp(mob.y + Math.sin(pushAng) * 4.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
          this._damageMob(mob, 0.7 * levelMult, { isSkill: true, staggerDmg: 14, color: vfxColor })
        }
      }
    } else if (k === '4') {
      this.hero.action = 'heal'
      this.hero.actionTimer = 0.38
      this.hero.actionDuration = 0.38
      soundEngine.playHeal()

      if (rune === 'sanctuary') {
        // Trade-off: NO instant heal! Stand inside 5s sanctuary for 6% HP/s & +26% ATK
        this.zones.push({
          id: nextId('zone'),
          kind: 'sanctuary',
          x: this.hero.x,
          y: this.hero.y,
          radius: 15,
          life: 5.0,
          maxLife: 5.0,
          color: '#71e0a0',
          _tickTimer: 0.5,
        })
        this._spawnVfx({ type: 'heal', x: this.hero.x, y: this.hero.y, radius: 15, color: '#8cf5c8', duration: 0.55 })
        this._spawnParticles(this.hero.x, this.hero.y, 16, '#8cf5c8', 'cross', 16)
        this._spawnFloatingText('✚ 星靈聖域展開 (+26% 攻擊)', this.hero.x, this.hero.y - 5, '#8cf5c8', 15, true, false)
      } else if (rune === 'blood_fury') {
        // Trade-off: sacrifices 18% current HP & -25% DEF for 6s!
        const hpCost = Math.floor(this.hero.hp * 0.18)
        this.hero.hp = Math.max(1, this.hero.hp - hpCost)
        this._bloodFuryTimer = 6.0
        this._spawnVfx({ type: 'nova', x: this.hero.x, y: this.hero.y, radius: 14, color: '#ff5d85', duration: 0.45 })
        this._spawnParticles(this.hero.x, this.hero.y, 18, '#ff5d85', 'spark', 20)
        this._spawnFloatingText(`🩸 血怒超載 (-${hpCost} HP / DEF -25%)`, this.hero.x, this.hero.y - 5, '#ff5d85', 14, true, false)
      } else {
        const healAmt = Math.round(this.hero.maxHp * skill.mult * levelMult)
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
        this._spawnVfx({
          type: 'heal',
          x: this.hero.x,
          y: this.hero.y,
          radius: skill.range,
          color: skill.color,
          duration: 0.55,
        })
        this._spawnParticles(this.hero.x, this.hero.y, 16, '#71e0a0', 'cross', 16)
        this._spawnFloatingText(`+${healAmt} HP`, this.hero.x, this.hero.y - 5, '#71e0a0', 15, true, false)
      }

      const waveColor = rune === 'blood_fury' ? '#ff5d85' : skill.color
      for (const mob of this.mobs) {
        if (!mob.alive) continue
        const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
        if (d <= skill.range + mob.radius) {
          const pushAng = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
          mob.x = clamp(mob.x + Math.cos(pushAng) * 5.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
          mob.y = clamp(mob.y + Math.sin(pushAng) * 5.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
          this._damageMob(mob, 0.95 * levelMult, { isSkill: true, staggerDmg: 16, color: waveColor })
        }
      }
    } else if (k === '5') {
      this.hero.action = 'summon'
      this.hero.actionTimer = 0.44
      this.hero.actionDuration = 0.44
      soundEngine.playSummon()

      const summonDmgMult = stats.summonDmgMult
      const capBonus = stats.summonCapBonus
      const durMult = stats.summonDurMult

      if (rune === 'blade_orbit') {
        // Melee range orbiting blades
        const bladeCount = 3 + (lvl >= 4 ? 1 : 0) + capBonus
        const bladeLife = Number((10.5 * durMult).toFixed(1))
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
            color: '#7bf0ff',
            _dmgMult: skill.mult * 1.15 * levelMult * summonDmgMult,
            _hitCooldowns: {},
          })
        }
        this._spawnVfx({ type: 'summon', x: this.hero.x, y: this.hero.y, radius: 12, color: '#7bf0ff', duration: 0.5 })
        this._spawnFloatingText(`星刃護衛陣 ×${bladeCount}`, this.hero.x, this.hero.y - 5.5, '#7bf0ff', 14, true, false)
      } else {
        const count = (lvl >= 4 ? 2 : 1) + capBonus
        const mode = rune === 'railgun' ? 'railgun' : 'default'
        const sentLife = Number((12.0 * durMult).toFixed(1))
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
            _fireTimer: 0.3 + i * 0.25,
            _dmgMult: skill.mult * levelMult * summonDmgMult,
          })
        }
        const vfxCol = mode === 'railgun' ? '#ffd26b' : skill.color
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
    }

    // Meteor Proc Aspect: 35% chance on skill cast -> 1.3x AoE
    if (this._hasAspect('meteor_proc') && Math.random() < 0.35) {
      const mTarget = target && target.alive ? target : this._findNearestMob(this.hero.x, this.hero.y, 45)
      if (mTarget) {
        this._dropMeteorAt(mTarget.x, mTarget.y, 1.3, '#ff945e', 12)
      }
    }

    return true
  }

  castUltimate() {
    soundEngine.unlock()
    if (this.scene !== 'combat') {
      this._notify('據點為安全區，請先出擊戰鬥！', '#ffd670')
      return false
    }
    if (this.hero.isDead || this.resonance < 100 || this.cooldowns.ult > 0) return false

    this.resonance = 0
    this.cooldowns.ult = EXTRA_SKILLS.ult.cd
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
      })
    }

    return true
  }

  toggleAuto() {
    soundEngine.unlock()
    if (this.stageModeId !== 'explore') {
      this._notify('自動戰鬥僅限探索區掛機；討伐戰、高塔與試煉需親手挑戰！', '#ff9d5c')
      return false
    }
    this.auto = !this.auto
    soundEngine.playUiClick()
    this._notify(
      this.auto ? '自動掛機：開啟（離線與背景分頁也會累積收益）' : '自動掛機：關閉',
      this.auto ? '#71e0a0' : '#c4bddb'
    )
    this._saveState()
    return this.auto
  }

  updateSetting(key, value) {
    soundEngine.unlock()
    if (!(key in this.settings)) return
    if (key === 'autoSellRarity') {
      const valid = ['off', 'common', 'rare']
      this.settings.autoSellRarity = valid.includes(value) ? value : 'off'
    } else {
      this.settings[key] = Boolean(value)
      if (key === 'sfx') soundEngine.setSfxEnabled(this.settings.sfx)
      if (key === 'bgm') soundEngine.setBgmEnabled(this.settings.bgm)
    }
    soundEngine.playUiClick()
    this._saveState()
  }

  sendChat(text, channel = 'system') {
    soundEngine.unlock()
    const msg = String(text || '').trim()
    if (!msg) return

    if (msg.startsWith('/')) {
      const cmd = msg.toLowerCase().split(/\s+/)[0]
      if (cmd === '/help') {
        this._pushChat(
          '系統',
          '可用指令：/help (指令說明)、/hub (返回據點)、/heal (恢復生命)、/chest (戰鬥中召喚秘寶箱)、/gift (補給禮包)、/mats (測試：補充素材)、/clear (清除紀錄)',
          'system'
        )
      } else if (cmd === '/hub') {
        this.returnToHub()
      } else if (cmd === '/chest') {
        if (this.scene !== 'combat') {
          this._pushChat('系統', '請先進入探索區、高塔或試煉戰鬥後再召喚秘寶箱！', 'system')
        } else {
          this._spawnChest(this.hero.x + 8, this.hero.y, 'legendary')
          this._pushChat('系統', '已在英雄身旁召喚一座黃金秘寶箱！', 'system')
        }
      } else if (cmd === '/heal') {
        this.hero.isDead = false
        this.hero.hp = this.hero.maxHp
        this._gainResonance(25)
        soundEngine.playHeal()
        this._spawnFloatingText('系統完全恢復！', this.hero.x, this.hero.y - 5, '#71e0a0', 15, true, false)
        this._pushChat('系統', '英雄生命值已完全恢復，共鳴 +25。', 'system')
      } else if (cmd === '/clear') {
        this.chat = []
        this._pushChat('系統', '已清除戰鬥紀錄。', 'system')
      } else if (cmd === '/mats') {
        const zone = this._getZone(this.activeZoneId) || EXPLORE_ZONES.find((z) => this._isZoneUnlocked(z.id) && !this.zoneProgress[z.id]?.cleared) || EXPLORE_ZONES[0]
        this._addMaterials({ [zone.commonMaterial]: 200, [zone.rareMaterial]: 20 })
        this._pushChat('系統', `測試補給：${MATERIALS[zone.commonMaterial].name} +200、${MATERIALS[zone.rareMaterial].name} +20。`, 'system')
        this._saveState()
      } else if (cmd === '/gift') {
        this.gold += 300
        this.crystals += 60
        this.cores += 1
        const tier = Math.max(1, Math.floor(this.highestTowerFloor / 2) + 1)
        const bonusItem = generateItem(tier, Math.random() < 0.35 ? 'legendary' : 'epic', null, 0.1)
        if (this.inventory.length < this.maxInventory) {
          this.inventory.unshift(bonusItem)
          soundEngine.playLoot(bonusItem.rarity)
          this._notify(`補給禮包：+300G、+60 星晶、+1 核心與 [${bonusItem.name}]！`, '#ffd870')
          this._pushChat('系統', `已發放據點補給：+300 星幣、+60 星晶、+1 星淵核心與 ${bonusItem.name}！`, 'system')
        } else {
          this.gold += this._getItemSellGold(bonusItem)
          soundEngine.playCoin()
          this._notify('背包已滿！補給裝備已自動轉化為星幣', '#ffd870')
        }
        this._saveState()
      } else {
        this._pushChat('系統', `未知指令：${cmd}，輸入 /help 查看說明。`, 'system')
      }
      return
    }

    void channel
    this._pushChat('系統', `戰鬥紀錄僅接受指令（例如 /help）。`, 'system')
  }

  revive() {
    soundEngine.unlock()
    if (!this.hero.isDead) return
    if (this.stageModeId === 'zone_boss') {
      this._notify('討伐戰無法復活，請撤回據點整備後再次挑戰', '#ff7a95')
      return
    }
    this.hero.isDead = false
    this.hero.hp = this.hero.maxHp
    this.hero.shield = Math.round(this.hero.maxHp * 0.25)
    this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
    this.hero.shieldTimer = 4.0
    this.hero.iFrames = 1.6
    this.hero.action = 'idle'
    this._reviveTimer = 0
    soundEngine.playHeal()
    this._spawnVfx({ type: 'heal', x: this.hero.x, y: this.hero.y, radius: 14, color: '#71e0a0', duration: 0.45 })
    this._spawnFloatingText('星穹重塑完成！', this.hero.x, this.hero.y - 5, '#71e0a0', 16, true, true)
  }

  // ==================== UPDATE LOOP ====================

  update(rawDt) {
    const dtReal = clamp(rawDt || 0, 0, 0.08)
    if (dtReal <= 0) return

    if (this.timeScale < 1.0) {
      this.timeScale = Math.min(1.0, this.timeScale + dtReal * 1.75)
    }

    const dt = dtReal * this.timeScale
    this.time += dt

    this.screenShake = Math.max(0, this.screenShake - dtReal * 2.8)
    if (this.screenFlash.alpha > 0) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - dtReal * 1.5)
    }
    if (this._bannerTimer > 0) {
      this._bannerTimer -= dtReal
      if (this._bannerTimer <= 0) {
        this.bannerText = ''
        this.bannerSub = ''
      }
    }

    for (let i = this.notifications.length - 1; i >= 0; i--) {
      this.notifications[i]._ttl -= dtReal
      if (this.notifications[i]._ttl <= 0) {
        this.notifications.splice(i, 1)
      }
    }

    // Periodic autosave
    this._saveTimer += dtReal
    if (this._saveTimer >= 8) {
      this._saveTimer = 0
      this._saveState()
    }

    // While the tab is hidden during AFK farming, time is paid out by setPageHidden(false)
    if (this._pageHidden && this._hiddenAt) return

    if (this.scene === 'hub') {
      // Peaceful Hub update: zero mobs, zero telegraphs, zero combat timers!
      if (this.cooldowns.dash > 0) this.cooldowns.dash = Math.max(0, this.cooldowns.dash - dt)
      if (this.hero.dashTimer > 0) this.hero.dashTimer = Math.max(0, this.hero.dashTimer - dt)
      if (this.hero.actionTimer > 0) {
        this.hero.actionTimer = Math.max(0, this.hero.actionTimer - dt)
        if (this.hero.actionTimer <= 0) this.hero.action = 'idle'
      }
      this._updateHeroHub(dt)
      this._updateVisuals(dt, dtReal)
      this._updateCamera(dtReal)
      return
    }

    // Combat Scene Update
    if (this.farmSession && this.stageModeId === 'explore') {
      this.farmSession.seconds += dtReal
    }
    if (this.combo > 0) {
      this._comboTimer -= dt
      if (this._comboTimer <= 0) {
        this.combo = 0
      }
    }

    // Chrono Haste ticks skill CDs at 1.75x!
    const cdTickRate = this._chronoTimer > 0 ? 1.75 : 1.0
    for (const key of Object.keys(this.cooldowns)) {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt * cdTickRate)
      }
    }

    if (this._critBuffTimer > 0) this._critBuffTimer = Math.max(0, this._critBuffTimer - dt)
    if (this._dashCritTimer > 0) this._dashCritTimer = Math.max(0, this._dashCritTimer - dt)
    if (this._chronoTimer > 0) this._chronoTimer = Math.max(0, this._chronoTimer - dt)
    if (this._bloodFuryTimer > 0) this._bloodFuryTimer = Math.max(0, this._bloodFuryTimer - dt)
    if (this._furyShrineTimer > 0) this._furyShrineTimer = Math.max(0, this._furyShrineTimer - dt)
    if (this._shadowVulnTimer > 0) this._shadowVulnTimer = Math.max(0, this._shadowVulnTimer - dt)

    if (this._flameThornsTimer > 0) {
      this._flameThornsTimer = Math.max(0, this._flameThornsTimer - dt)
      if (this.hero.shield <= 0) {
        this._flameThornsTimer = 0
      } else {
        this._flameThornsTick -= dt
        if (this._flameThornsTick <= 0 && !this.hero.isDead) {
          this._flameThornsTick = 0.7
          const lvl = this.skillLevels['3'] || 1
          const levelMult = 1 + (lvl - 1) * 0.14
          const stats = this._computeStats()
          const bastionBoost = stats.bastionThornsActive ? 1.5 : 1.0
          this._spawnVfx({ type: 'ring', x: this.hero.x, y: this.hero.y, radius: 13.5, color: '#ff8a5c', duration: 0.34 })
          for (const mob of this.mobs) {
            if (mob.alive && dist(this.hero.x, this.hero.y, mob.x, mob.y) <= 13.5 + mob.radius) {
              this._damageMob(mob, 0.58 * levelMult * bastionBoost, {
                isSkill: true,
                isProc: true,
                staggerDmg: 6,
                color: '#ff8a5c',
              })
            }
          }
        }
      }
    }

    if (this.hero.iFrames > 0) this.hero.iFrames = Math.max(0, this.hero.iFrames - dt)
    if (this.hero.dashTimer > 0) this.hero.dashTimer = Math.max(0, this.hero.dashTimer - dt)
    if (this.hero.hitFlash > 0) this.hero.hitFlash = Math.max(0, this.hero.hitFlash - dtReal)
    if (this.hero.speedBoostTimer > 0) this.hero.speedBoostTimer = Math.max(0, this.hero.speedBoostTimer - dt)
    if (this.hero.shieldTimer > 0) {
      this.hero.shieldTimer -= dt
      if (this.hero.shieldTimer <= 0) {
        this.hero.shield = 0
        this.hero.shieldTimer = 0
        this._flameThornsTimer = 0
      }
    }
    if (this.hero.actionTimer > 0) {
      this.hero.actionTimer = Math.max(0, this.hero.actionTimer - dt)
      if (this.hero.actionTimer <= 0) {
        this.hero.action = 'idle'
      }
    }

    this._updateDelayedEvents(dt)
    this._updateMeteorRain(dt)
    this._updateUltStrikes(dt)
    this._updateHeroCombat(dt)
    this._updateZones(dt)
    this._updateSentinels(dt)
    this._updateOrbitBlades(dt)
    this._updateMobs(dt)
    this._updateTelegraphs(dt)
    this._updateProjectiles(dt)
    this._updateChestsAndShrines(dt)
    this._updateLoot(dt)
    this._updateVisuals(dt, dtReal)
    this._updateWaveFlow(dt)
    this._updateCamera(dtReal)
  }

  _updateCamera(dtReal) {
    const targetCamX = clamp(this.hero.x, 42, 58)
    const targetCamY = clamp(this.hero.y, 42, 58)
    const lerpAmt = 1 - Math.exp(-7.5 * dtReal)
    this.camera.x = clamp(this.camera.x + (targetCamX - this.camera.x) * lerpAmt, 42, 58)
    this.camera.y = clamp(this.camera.y + (targetCamY - this.camera.y) * lerpAmt, 42, 58)
  }

  _updateHeroHub(dt) {
    const baseSpeed = 24
    let vx = 0
    let vy = 0
    const kx = (this.keys.d || this.keys.arrowright ? 1 : 0) - (this.keys.a || this.keys.arrowleft ? 1 : 0)
    const ky = (this.keys.s || this.keys.arrowdown ? 1 : 0) - (this.keys.w || this.keys.arrowup ? 1 : 0)

    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky)
      vx = (kx / len) * baseSpeed
      vy = (ky / len) * baseSpeed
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

  _updateDelayedEvents(dt) {
    for (let i = this._delayedEvents.length - 1; i >= 0; i--) {
      const ev = this._delayedEvents[i]
      ev.delay -= dt
      if (ev.delay <= 0) {
        this._delayedEvents.splice(i, 1)
        if (typeof ev.fn === 'function') ev.fn()
      }
    }
  }

  _updateMeteorRain(dt) {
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

  _updateUltStrikes(dt) {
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
            this._damageMob(mob, 0.72 * ultBonus, { isSkill: true, staggerDmg: 18, color: '#ffd670' })
          }
        }
      }
    }
  }

  _updateZones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]
      z.life -= dt

      if (z.kind === 'black_hole') {
        for (const mob of this.mobs) {
          if (!mob.alive) continue
          const d = dist(z.x, z.y, mob.x, mob.y)
          if (d <= z.radius + mob.radius && d > 1.8) {
            const pullStrength = mob.kind === 'boss' ? 4.5 : 13.5
            const ang = Math.atan2(z.y - mob.y, z.x - mob.x)
            mob.x = clamp(mob.x + Math.cos(ang) * pullStrength * dt, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
            mob.y = clamp(mob.y + Math.sin(ang) * pullStrength * dt, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
          }
        }
        z._tickTimer -= dt
        if (z._tickTimer <= 0) {
          z._tickTimer = 0.5
          this._spawnVfx({ type: 'ring', x: z.x, y: z.y, radius: z.radius * 0.7, color: '#9d66ff', duration: 0.3 })
          for (const mob of this.mobs) {
            if (mob.alive && dist(z.x, z.y, mob.x, mob.y) <= z.radius + mob.radius) {
              this._damageMob(mob, z._dmgMult || 0.62, { isSkill: true, isProc: true, staggerDmg: 8, color: '#9d66ff' })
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
              })
            }
          }
        }
      } else if (z.kind === 'sanctuary') {
        z._tickTimer -= dt
        if (z._tickTimer <= 0 && !this.hero.isDead) {
          z._tickTimer = 0.5
          if (dist(this.hero.x, this.hero.y, z.x, z.y) <= z.radius) {
            const healAmt = Math.max(1, Math.round(this.hero.maxHp * 0.03)) // 6% maxHp/sec
            if (this.hero.hp < this.hero.maxHp) {
              this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
              this._spawnFloatingText(`+${healAmt}`, this.hero.x, this.hero.y - 4.5, '#71e0a0', 12, false, false)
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
              this._damageMob(mob, 1.45, { isSkill: true, isProc: true, staggerDmg: 28, color: '#72ebff' })
            }
          }
        }
      }
    }
  }

  _updateHeroCombat(dt) {
    if (this.hero.isDead) {
      if (this.stageModeId === 'zone_boss') return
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

    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky)
      vx = (kx / len) * baseSpeed
      vy = (ky / len) * baseSpeed
      manualMove = true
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
    if (!manualMove && this._autoActive() && this.waveState === 'combat') {
      const safeZoneTel = this.telegraphs.find((t) => t.shape === 'safezone')
      if (safeZoneTel && dist(this.hero.x, this.hero.y, safeZoneTel.x, safeZoneTel.y) > safeZoneTel.radius - 1.5) {
        const ang = Math.atan2(safeZoneTel.y - this.hero.y, safeZoneTel.x - this.hero.x)
        vx = Math.cos(ang) * baseSpeed
        vy = Math.sin(ang) * baseSpeed
      } else if (this._isHeroInsideTelegraph() && this.cooldowns.dash <= 0) {
        this.dash()
      } else if (this.chests.length > 0 && (!target || this.stageModeId === 'treasure')) {
        const ch = this.chests[0]
        const ang = Math.atan2(ch.y - this.hero.y, ch.x - this.hero.x)
        vx = Math.cos(ang) * baseSpeed * 0.96
        vy = Math.sin(ang) * baseSpeed * 0.96
      } else if (target) {
        const d = dist(this.hero.x, this.hero.y, target.x, target.y)
        if (d > 10.5) {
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
    if (target && !manualMove && this.waveState === 'combat') {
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
        this._gainResonance(5)
        this._damageMob(target, 0.95 + this.hero.comboStep * 0.12, {
          isBasic: true,
          staggerDmg: 8,
          color: slashColors[this.hero.comboStep] || '#f7d58b',
        })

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
    }

    // Assisted Auto-Skills inside combat (when toggled on)
    if (this._autoActive() && target && this.waveState === 'combat') {
      this._autoSkillTimer -= dt
      if (this._autoSkillTimer <= 0) {
        this._autoSkillTimer = 0.38
        const d = dist(this.hero.x, this.hero.y, target.x, target.y)
        const s1Range = this._getSkillRune('1') === 'tri_wave' ? 34 : 19
        const s2Range = this._getSkillRune('2') === 'default' ? 22 : 30
        if (this.resonance >= 100 && this.cooldowns.ult <= 0) {
          this.castUltimate()
        } else if (
          this.cooldowns['4'] <= 0 &&
          ((this._getSkillRune('4') === 'default' && this.hero.hp < this.hero.maxHp * 0.58) ||
            (this._getSkillRune('4') === 'sanctuary' && d <= 20) ||
            (this._getSkillRune('4') === 'blood_fury' && this.hero.hp > this.hero.maxHp * 0.45 && d <= 20))
        ) {
          this.castSkill('4')
        } else if (this.hero.shield <= 0 && this.cooldowns['3'] <= 0 && d <= 22) {
          this.castSkill('3')
        } else if (this.cooldowns['5'] <= 0 && this.sentinels.length === 0 && this.orbitBlades.length === 0) {
          this.castSkill('5')
        } else if (d <= s1Range && this.cooldowns['1'] <= 0) {
          this.castSkill('1')
        } else if (d <= s2Range && this.cooldowns['2'] <= 0) {
          this.castSkill('2')
        }
      }
    }
  }

  _updateSentinels(dt) {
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
              _life: 1.5,
            })
          }
        } else {
          s._fireTimer = 0.25
        }
      }
    }
  }

  _updateOrbitBlades(dt) {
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
            color: '#7bf0ff',
          })
        }
      }
    }
  }

  _findNearestMob(x, y, maxRange = Infinity) {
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

  _updateMobs(dt) {
    const anomalySpeed = this.anomalyId === 'hyper_gravity' ? 1.2 : 1.0

    for (const mob of this.mobs) {
      if (!mob.alive) continue
      if (mob.hitFlash > 0) mob.hitFlash = Math.max(0, mob.hitFlash - dt)
      if (mob.markTimer > 0) mob.markTimer = Math.max(0, mob.markTimer - dt)
      if (mob.frostTimer > 0) mob.frostTimer = Math.max(0, mob.frostTimer - dt)
      if (mob.attackAnim > 0) mob.attackAnim = Math.max(0, mob.attackAnim - dt)
      if (mob.windupTimer > 0) mob.windupTimer = Math.max(0, mob.windupTimer - dt)

      if (mob.stunTimer > 0) {
        mob.stunTimer = Math.max(0, mob.stunTimer - dt)
        if (mob.stunTimer <= 0) mob.stagger = mob.maxStagger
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

      const frostMult = mob.frostTimer > 0 ? 0.6 : 1.0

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

      const dx = this.hero.x - mob.x
      const dy = this.hero.y - mob.y
      const d = Math.max(0.01, Math.hypot(dx, dy))
      const nx = dx / d
      const ny = dy / d
      mob.facing = dx >= 0 ? 'right' : 'left'
      mob.lungeAngle = Math.atan2(dy, dx)

      const speedMult = (mob.kind === 'boss' && mob.phase === 2 ? 1.25 : 1.0) * frostMult * anomalySpeed
      if (d > mob._preferredDist && mob.windupTimer <= 0) {
        mob.vx = nx * mob._speed * speedMult
        mob.vy = ny * mob._speed * speedMult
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

      if (mob.affix === 'vortex' || mob.affix === 'storm') {
        mob._affixTimer -= dt
        if (mob._affixTimer <= 0) {
          if (mob.affix === 'vortex' && d <= 26) {
            mob._affixTimer = 4.8
            this._vortexPull = { x: mob.x, y: mob.y, timer: 0.65, strength: 10 }
            this._spawnVfx({ type: 'ring', x: mob.x, y: mob.y, radius: 14, color: '#c07dff', duration: 0.45 })
          } else if (mob.affix === 'storm' && d <= 30) {
            mob._affixTimer = 3.9
            soundEngine.playTelegraph()
            this.telegraphs.push({
              id: nextId('tel'),
              shape: 'circle',
              x: this.hero.x,
              y: this.hero.y,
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
      if (mob.kind === 'boss') {
        mob._patternCd -= dt
        if (mob._patternCd <= 0) {
          this._triggerBossPattern(mob)
          mob._patternCd = mob.phase === 2 ? 2.7 : 3.6
        } else if (d <= 15 && mob._atkCd <= 0) {
          mob._atkCd = 1.8
          mob.attackAnim = 0.42
          mob.attackDuration = 0.42
          this._spawnVfx({
            type: 'claw',
            x: this.hero.x,
            y: this.hero.y,
            angle: mob.lungeAngle,
            radius: 10,
            color: mob.color,
            duration: 0.32,
          })
          this._damageHero(mob._baseAtk)
        }
      } else if (mob.kind === 'guardian') {
        if (d <= 18 && mob._atkCd <= 0) {
          mob._atkCd = mob.affix === 'swift' ? 2.1 : 2.6
          mob.windupTimer = 1.15
          mob.windupDuration = 1.15
          soundEngine.playTelegraph()
          this.telegraphs.push({
            id: nextId('tel'),
            shape: 'circle',
            x: this.hero.x,
            y: this.hero.y,
            radius: 6.8,
            elapsed: 0,
            duration: 1.15,
            color: '#ff607c',
            ownerId: mob.id,
            _dmg: mob._baseAtk * 1.35,
            _kind: 'slam',
          })
        }
      } else {
        if (d <= mob.radius + 5.5 && mob._atkCd <= 0) {
          mob._atkCd = (mob.kind === 'hound' ? 1.5 : 1.9) * (mob.affix === 'swift' ? 0.78 : 1.0)
          mob.attackAnim = 0.38
          mob.attackDuration = 0.38
          this._spawnVfx({
            type: 'claw',
            x: this.hero.x,
            y: this.hero.y,
            angle: mob.lungeAngle,
            radius: mob.kind === 'hound' ? 7.5 : 6.2,
            color: mob.color,
            duration: 0.28,
          })
          this._damageHero(mob._baseAtk)
        }
      }

      if (mob.attackAnim > 0) mob.animState = 'attack'
      else if (mob.windupTimer > 0) mob.animState = 'windup'
      else if (Math.hypot(mob.vx, mob.vy) > 0.5) mob.animState = 'move'
      else mob.animState = 'idle'
    }
  }

  _triggerBossPattern(boss) {
    const patterns = boss._patterns || ['meteors', 'beam', 'ringNova']
    const patternName = patterns[boss._patternIdx % patterns.length]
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
    } else if (patternName === 'homingOrbs') {
      boss.windupTimer = 0.5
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
      boss.windupTimer = 0.5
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
    }
  }

  _updateTelegraphs(dt) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i]
      t.elapsed += dt
      if (t.elapsed < t.duration) continue

      this.telegraphs.splice(i, 1)

      const owner = this.mobs.find((m) => m.id === t.ownerId && m.alive)
      if (owner) {
        owner.windupTimer = 0
        owner.attackAnim = owner.kind === 'boss' ? 0.52 : 0.42
        owner.attackDuration = owner.attackAnim
        owner.animState = 'attack'
      }

      let hitHero = false
      if (t.shape === 'safezone') {
        const inside = dist(this.hero.x, this.hero.y, t.x, t.y) <= t.radius
        this._spawnVfx({ type: 'nova', x: t.x, y: t.y, radius: t.radius, color: '#52f0ff', duration: 0.5 })
        this._flashScreen('#4fc3ff', 0.34)
        if (inside) {
          this._gainResonance(12)
          this._spawnFloatingText('✦ 安全區庇護！+12 共鳴', this.hero.x, this.hero.y - 5, '#52f0ff', 15, true, false)
        } else {
          hitHero = true
        }
      } else if (t.shape === 'circle') {
        hitHero = dist(this.hero.x, this.hero.y, t.x, t.y) <= t.radius
        this._spawnVfx({ type: 'nova', x: t.x, y: t.y, radius: t.radius, color: t.color, duration: 0.42 })
        this._spawnParticles(t.x, t.y, 14, t.color, 'spark', 20)
      } else if (t.shape === 'line') {
        hitHero = pointToSegmentDist(this.hero.x, this.hero.y, t.x, t.y, t.x2, t.y2) <= (t.width || 7) * 0.5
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
      } else if (t.shape === 'ring') {
        const d = dist(this.hero.x, this.hero.y, t.x, t.y)
        hitHero = d >= (t.innerRadius ?? t.radius * 0.5) && d <= t.radius
        this._spawnVfx({ type: 'ring', x: t.x, y: t.y, radius: t.radius, color: t.color, duration: 0.45 })
      }

      this._addShake(0.32)
      if (hitHero) {
        this._damageHero(t._dmg || 35)
      }
    }
  }

  _updateProjectiles(dt) {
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
            })
            this.projectiles.splice(i, 1)
          }
        }
      } else if (!this.hero.isDead && dist(p.x, p.y, this.hero.x, this.hero.y) <= 3.2) {
        this._damageHero(p._dmg || 20)
        this.projectiles.splice(i, 1)
      }
    }
  }

  _updateChestsAndShrines(dt) {
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const ch = this.chests[i]
      ch.age += dt
      if (!this.hero.isDead && dist(this.hero.x, this.hero.y, ch.x, ch.y) <= 5.0) {
        this._openChest(ch)
      }
    }
    for (let i = this.shrines.length - 1; i >= 0; i--) {
      const sh = this.shrines[i]
      sh.age += dt
      if (!this.hero.isDead && dist(this.hero.x, this.hero.y, sh.x, sh.y) <= 5.0) {
        this._activateShrine(sh)
      }
    }
  }

  _updateLoot(dt) {
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const l = this.lootDrops[i]
      l.age += dt
      const d = dist(this.hero.x, this.hero.y, l.x, l.y)
      if (this.settings.pickup && l.age > 0.55 && d < 28) {
        l.magnet = true
      }
      if (l.magnet) {
        const ang = Math.atan2(this.hero.y - l.y, this.hero.x - l.x)
        l.x += Math.cos(ang) * 36 * dt
        l.y += Math.sin(ang) * 36 * dt
      }
      if (d <= 3.8) {
        this.lootDrops.splice(i, 1)
        this._collectLoot(l)
      }
    }
  }

  _updateVisuals(dt, dtReal) {
    for (let i = this.vfx.length - 1; i >= 0; i--) {
      const v = this.vfx[i]
      v.elapsed += dt
      if (v.elapsed >= v.duration) this.vfx.splice(i, 1)
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dtReal
      if (p.life <= 0) {
        this.particles.splice(i, 1)
        continue
      }
      p.x += p.vx * dtReal
      p.y += p.vy * dtReal
      p.vx *= 0.94
      p.vy *= 0.94
      p.alpha = clamp(p.life / p.maxLife, 0, 1)
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i]
      a.life -= dtReal
      if (a.life <= 0) {
        this.afterimages.splice(i, 1)
        continue
      }
      a.alpha = (a.life / a.maxLife) * 0.65
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i]
      ft.life -= dtReal
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1)
        continue
      }
      ft.y += ft.vy * dtReal
      ft.vy *= 0.95
    }
  }

  _triggerTowerFloorCleared() {
    this.waveState = 'cleared'
    this.telegraphs = []
    this._vortexPull = null
    soundEngine.setBossIntensity(false)

    this._incrementQuest('clear_tower', 1)

    const isBossFloor = this.towerFloor % 5 === 0
    const isFirstClear = this.towerFloor > this.highestTowerFloor
    this.highestTowerFloor = Math.max(this.highestTowerFloor, this.towerFloor)

    const goldReward = Math.round(
      (800 + this.towerFloor * 300) * (isBossFloor ? 1.8 : 1.0) * (isFirstClear ? 1.35 : 1.0)
    )
    const crystalReward = Math.round((150 + this.towerFloor * 50) * (isBossFloor ? 1.7 : 1.0))
    const coreReward =
      (isBossFloor ? 1 : 0) +
      (isFirstClear && isBossFloor ? 1 : isFirstClear && this.towerFloor % 3 === 0 ? 1 : 0)

    this.gold += goldReward
    this.crystals += crystalReward
    this.cores += coreReward

    this.pendingBlessings = shuffleCopy(BLESSINGS)
      .slice(0, 3)
      .map((b) => ({ ...b }))

    this.lastClearSummary = {
      mode: 'tower',
      floor: this.towerFloor,
      isBossFloor,
      isFirstClear,
      failed: false,
      gold: goldReward,
      crystals: crystalReward,
      cores: coreReward,
      kills: this.stageKills,
    }

    soundEngine.playLevelUp()
    if (coreReward > 0) soundEngine.playBlessing()
    const coreText = coreReward > 0 ? ` · ❖ 核心 +${coreReward}` : ''
    this._setBanner(
      `深淵高塔 第 ${this.towerFloor} 層突破！`,
      `+${goldReward}G · +${crystalReward} 星晶${coreText}・挑選祝福後繼續攀升或撤回據點`,
      4.5
    )
    this._notify(`高塔第 ${this.towerFloor} 層通關！+${goldReward}G、+${crystalReward} 星晶${coreText}`, '#ffd870')
    this._saveState()
  }

  _updateWaveFlow(dt) {
    if (this.scene !== 'combat') return
    const aliveMobs = this.mobs.filter((m) => m.alive)
    const aliveCount = aliveMobs.length

    if (this.waveState === 'combat') {
      if (this.stageModeId === 'explore') {
        if (aliveCount === 0) {
          this.waveState = 'transition'
          this._waveTimer = 1.8
          const nextW = this.wave + 1
          this._setBanner(
            `第 ${this.wave} 波肅清！`,
            nextW % 3 === 0 ? '⚠ 下一波將出現區域菁英頭目！' : '新一波邊境異獸逼近中...',
            1.8
          )
        }
      } else if (this.stageModeId === 'zone_boss') {
        if (this._zoneBossFailPending || this.hero.isDead) {
          this._zoneBossFailPending = false
          this._failZoneBoss()
        } else if (aliveCount === 0) {
          this._triggerZoneBossCleared()
        }
      } else if (this.stageModeId === 'tower') {
        if (aliveCount === 0) {
          if (this.wave < 2) {
            this.waveState = 'transition'
            this._waveTimer = 1.6
            this._setBanner(`WAVE 1/2 肅清！`, `深淵高塔第 ${this.towerFloor} 層最終波次即將展開...`, 1.6)
          } else {
            this._triggerTowerFloorCleared()
          }
        }
      } else if (this.stageModeId === 'survival') {
        this.stageTimer = Math.max(0, this.stageTimer - dt)
        this._survivalSpawnTimer -= dt
        const trialTier = Math.max(1, this.highestTowerFloor + 1)
        if (this.stageTimer > 0 && aliveCount < 7 && this._survivalSpawnTimer <= 0) {
          this._survivalSpawnTimer = 0.85
          const pool = ['crawler', 'crawler', 'hound', 'hound', 'guardian']
          const need = Math.min(3, 7 - aliveCount)
          for (let i = 0; i < need; i++) {
            const k = pool[Math.floor(Math.random() * pool.length)]
            const rollAffix = k === 'guardian' || Math.random() < 0.3
            this.mobs.push(this._spawnEdgeMob(k, i, need, { rollAffix, scaleMode: 'tower', floor: trialTier }))
          }
        }
        if (this.stageTimer <= 0) {
          for (const m of this.mobs) {
            if (m.alive) {
              m.alive = false
              this._spawnParticles(m.x, m.y, 10, '#6ceeff', 'spark', 18)
            }
          }
          const bonusGold = Math.max(1500, Math.round(this.stageKills * (70 + trialTier * 16)))
          const bonusCrystals = Math.max(200, Math.round(this.stageKills * (12 + trialTier * 2.4)))
          this.gold += bonusGold
          this.crystals += bonusCrystals
          this._spawnChest(this.hero.x + 8, this.hero.y, 'legendary')
          this.waveState = 'cleared'
          this.telegraphs = []
          this.lastClearSummary = {
            mode: 'survival',
            failed: false,
            gold: bonusGold,
            crystals: bonusCrystals,
            cores: 0,
            kills: this.stageKills,
          }
          soundEngine.playLevelUp()
          this._setBanner('⏱ 30秒狂潮試煉通關！', `擊殺 ${this.stageKills} 敵・獲得 +${bonusGold}G / +${bonusCrystals} 星晶`, 4.0)
          this._notify(`狂潮試煉勝利！獲得 +${bonusGold}G、+${bonusCrystals} 星晶！`, '#6ceeff')
          this._saveState()
        }
      } else if (this.stageModeId === 'treasure') {
        this.stageTimer = Math.max(0, this.stageTimer - dt)
        const aliveImps = aliveMobs.filter((m) => m.kind === 'treasure_imp').length
        const unopenedChests = this.chests.length
        if (this.stageTimer <= 0 || (aliveImps === 0 && unopenedChests === 0)) {
          for (const m of this.mobs) {
            if (m.alive) {
              m.alive = false
              this._spawnParticles(m.x, m.y, 10, '#ffd670', 'diamond', 16)
            }
          }
          const bonusGold = 1500 + this.stageKills * 110
          const bonusCrystals = 200 + this.stageKills * 20
          this.gold += bonusGold
          this.crystals += bonusCrystals
          this.waveState = 'cleared'
          this.telegraphs = []
          this.lastClearSummary = {
            mode: 'treasure',
            failed: false,
            gold: bonusGold,
            crystals: bonusCrystals,
            cores: 0,
            kills: this.stageKills,
          }
          soundEngine.playChest()
          this._setBanner('💎 星穹財寶秘境探索完成！', `額外結算 +${bonusGold}G / +${bonusCrystals} 星晶`, 4.0)
          this._saveState()
        }
      } else if (this.stageModeId === 'boss_rush') {
        this.stageTimer = Math.max(0, this.stageTimer - dt)
        const bossAlive = aliveMobs.some((m) => m.kind === 'boss')
        if (!bossAlive && aliveCount === 0) {
          const trialTier = Math.max(1, this.highestTowerFloor + 1)
          const bonusGold = 4000 + trialTier * 500
          const bonusCrystals = 500 + trialTier * 100
          const coreReward = 2
          this.gold += bonusGold
          this.crystals += bonusCrystals
          this.cores += coreReward

          // Guaranteed Legendary/Mythic drop directly on victory
          const dropTier = Math.max(1, Math.floor(trialTier / 2) + 1)
          const rarity = Math.random() < 0.35 ? 'mythic' : 'legendary'
          const trophyItem = generateItem(dropTier, rarity, null, 0.2, null)
          if (this.inventory.length < this.maxInventory) {
            this.inventory.unshift(trophyItem)
          } else {
            this.gold += this._getItemSellGold(trophyItem)
          }

          this.waveState = 'cleared'
          this.telegraphs = []
          this._vortexPull = null
          soundEngine.setBossIntensity(false)
          soundEngine.playLevelUp()
          soundEngine.playBlessing()
          this.lastClearSummary = {
            mode: 'boss_rush',
            failed: false,
            gold: bonusGold,
            crystals: bonusCrystals,
            cores: coreReward,
            kills: this.stageKills,
            trophyItem,
          }
          this._setBanner(
            '☠ 首領限時強襲制霸！',
            `獲得 ❖ 星淵核心 ×2 · +${bonusGold}G · [${RARITIES[trophyItem.rarity].label}] ${trophyItem.name}`,
            4.5
          )
          this._notify(`首領強襲勝利！獲得 ❖ 星淵核心 ×2 與 ${trophyItem.name}！`, '#ffd870')
          this._saveState()
        } else if (this.stageTimer <= 0) {
          // Failed to defeat boss before 0s!
          for (const m of this.mobs) m.alive = false
          this.telegraphs = []
          this.projectiles = []
          this._vortexPull = null
          this.waveState = 'failed'
          soundEngine.setBossIntensity(false)
          this.lastClearSummary = {
            mode: 'boss_rush',
            failed: true,
            gold: 0,
            crystals: 0,
            cores: 0,
            kills: this.stageKills,
          }
          this._setBanner('試煉超時失敗｜深淵頭目已遁逃', '請撤回據點強化裝備與流派後再次挑戰！', 4.5)
          this._notify('首領限時強襲超時失敗，請撤回據點重整戰力！', '#ff5f7a')
          this._saveState()
        }
      }
    } else if (this.waveState === 'transition') {
      this._waveTimer -= dt
      if (this._waveTimer <= 0) {
        if (this.stageModeId === 'explore') {
          this._spawnExploreWave(this.wave + 1)
        } else if (this.stageModeId === 'tower') {
          this._spawnTowerWave(this.wave + 1)
        }
      }
    }
  }

  // ==================== HUD SNAPSHOT (3.0 SHARED INTERFACE CONTRACT) ====================

  getHudSnapshot() {
    const stats = this._computeStats()
    const target = this.scene === 'combat' ? this.mobs.find((m) => m.id === this.targetId && m.alive) || null : null
    const boss = this.scene === 'combat' ? this.mobs.find((m) => m.kind === 'boss' && m.alive) || null : null

    const activeBuffs = []
    if (this.hero.shield > 0 && this.hero.shieldTimer > 0) {
      activeBuffs.push({ id: 'shield', label: '虛空護盾', timer: Number(this.hero.shieldTimer.toFixed(1)), color: '#5ed8e8' })
    }
    if (this._critBuffTimer > 0) {
      activeBuffs.push({ id: 'crit', label: '極限暴擊 +35%', timer: Number(this._critBuffTimer.toFixed(1)), color: '#72ebff' })
    }
    if (this._dashCritTimer > 0) {
      activeBuffs.push({ id: 'dash_crit', label: '幻步暴擊 +25%', timer: Number(this._dashCritTimer.toFixed(1)), color: '#84f3ff' })
    }
    if (this.hero.speedBoostTimer > 0) {
      activeBuffs.push({ id: 'speed', label: '星馳加速', timer: Number(this.hero.speedBoostTimer.toFixed(1)), color: '#71e0a0' })
    }
    if (this._flameThornsTimer > 0) {
      activeBuffs.push({ id: 'flame_thorns', label: '星炎荊棘 (-12%速)', timer: Number(this._flameThornsTimer.toFixed(1)), color: '#ff8a5c' })
    }
    if (this._chronoTimer > 0) {
      activeBuffs.push({ id: 'chrono_haste', label: '時空超頻 1.75x', timer: Number(this._chronoTimer.toFixed(1)), color: '#88f7ff' })
    }
    if (this._bloodFuryTimer > 0) {
      activeBuffs.push({ id: 'blood_fury', label: '血怒超載 (-25%防)', timer: Number(this._bloodFuryTimer.toFixed(1)), color: '#ff5d85' })
    }
    if (this._shadowVulnTimer > 0) {
      activeBuffs.push({ id: 'shadow_vuln', label: '破綻 (+15%承傷)', timer: Number(this._shadowVulnTimer.toFixed(1)), color: '#ff79b0' })
    }
    if (this._furyShrineTimer > 0) {
      activeBuffs.push({ id: 'fury_shrine', label: '狂暴星柱', timer: Number(this._furyShrineTimer.toFixed(1)), color: '#ff945e' })
    }
    if (this._isHeroInSanctuary()) {
      activeBuffs.push({ id: 'sanctuary', label: '星靈聖域 +26%攻', timer: 1.0, color: '#8cf5c8' })
    }
    for (const elId of this.combatElixirs) {
      const def = SHOP_ITEMS.find((s) => s.id === elId)
      if (def) {
        activeBuffs.push({ id: def.id, label: def.name, timer: null, color: def.color })
      }
    }

    const blessingsList = BLESSINGS.filter((b) => (this.blessings[b.id] || 0) > 0).map((b) => ({
      ...b,
      stacks: this.blessings[b.id],
      count: this.blessings[b.id],
    }))

    const enhanceInfo = {}
    const reforgeCosts = {}
    for (const s of EQUIP_SLOTS) {
      enhanceInfo[s.key] = this.getEnhanceInfo(s.key)
      reforgeCosts[s.key] = this.getReforgeCost(s.key)
    }

    const unlockedRunesCopy = {}
    for (const k of Object.keys(this.unlockedRunes)) {
      unlockedRunesCopy[k] = [...this.unlockedRunes[k]]
    }

    return {
      scene: this.scene,
      stageModeId: this.stageModeId,
      stageMode: STAGE_MODES[this.stageModeId] || STAGE_MODES.hub,
      activeZoneId: this.activeZoneId,
      activeZone: EXPLORE_ZONES.find((z) => z.id === this.activeZoneId) || null,
      activeTrialId: this.activeTrialId,
      activeTrial: TRIAL_MODES.find((t) => t.id === this.activeTrialId) || null,
      towerFloor: this.towerFloor,
      highestTowerFloor: this.highestTowerFloor,
      riftDepth: this.riftDepth,
      zoneThemeIndex: this.zoneThemeIndex,
      zoneTheme: getZoneTheme(this.zoneThemeIndex),
      stageTimer: Number(Math.max(0, this.stageTimer).toFixed(1)),
      stageKills: this.stageKills,
      anomaly: RIFT_ANOMALIES.find((a) => a.id === this.anomalyId) || RIFT_ANOMALIES[0],
      wave: this.wave,
      maxWave: this.maxWave,
      waveState: this.waveState,
      lastClearSummary: this.lastClearSummary ? { ...this.lastClearSummary } : null,
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      level: this.level,
      exp: this.exp,
      expMax: this.expMax,
      auto: this._autoActive(),
      autoPreference: this.auto,
      autoAllowed: this.stageModeId === 'explore',
      gold: this.gold,
      crystals: this.crystals,
      cores: this.cores,
      skillPoints: this.skillPoints,
      maxInventory: this.maxInventory,
      inventoryCount: this.inventory.length,
      activeElixirs: [...this.activeElixirs],
      combatElixirs: [...this.combatElixirs],
      shopPurchases: { ...this.shopPurchases },
      enhancePity: { ...this.enhancePity },
      enhanceInfo,
      reforgeCosts,
      craftCosts: {
        standard: this.getCraftCost(false),
        mythic: this.getCraftCost(true),
        sets: Object.fromEntries(
          GEAR_SET_LIST.map((g) => [g.id, { standard: this.getCraftCost(false, g.id), mythic: this.getCraftCost(true, g.id) }])
        ),
      },
      bossRosterCount: BOSS_ROSTER.length,
      hero: {
        hp: this.hero.hp,
        maxHp: this.hero.maxHp,
        shield: this.hero.shield,
        maxShield: this.hero.maxShield,
        resonance: Math.round(this.resonance),
        isDead: this.hero.isDead,
        x: this.hero.x,
        y: this.hero.y,
      },
      stats,
      activeSets: this.getActiveSets(),
      activeAspects: this.getActiveAspects(),
      combo: this.combo,
      comboRank: getComboRank(this.combo),
      cooldowns: { ...this.cooldowns },
      skillLevels: { ...this.skillLevels },
      skillRunes: { ...this.skillRunes },
      unlockedRunes: unlockedRunesCopy,
      blessings: blessingsList,
      pendingBlessings: this.pendingBlessings.map((b) => ({ ...b })),
      routeChoices: this.routeChoices.map((r) => ({ ...r })),
      hubStations: HUB_STATIONS,
      chestsCount: this.chests.length,
      shrinesCount: this.shrines.length,
      orbitBladesCount: this.orbitBlades.length,
      sentinelsCount: this.sentinels.length,
      targetMob: target
        ? {
            id: target.id,
            name: target.name,
            kind: target.kind,
            level: target.level,
            hp: target.hp,
            maxHp: target.maxHp,
            stagger: target.stagger,
            maxStagger: target.maxStagger,
            stunTimer: Number(target.stunTimer.toFixed(1)),
            markTimer: Number(target.markTimer.toFixed(1)),
            frostTimer: Number((target.frostTimer || 0).toFixed(1)),
            affix: target.affix,
            affixLabel: target.affixLabel,
            affixColor: target.affixColor,
            color: target.color,
          }
        : null,
      bossMob: boss
        ? {
            id: boss.id,
            bossId: boss.bossId,
            bossTitle: boss.bossTitle,
            name: boss.name,
            kind: boss.kind,
            level: boss.level,
            hp: boss.hp,
            maxHp: boss.maxHp,
            stagger: boss.stagger,
            maxStagger: boss.maxStagger,
            stunTimer: Number(boss.stunTimer.toFixed(1)),
            phase: boss.phase,
            markTimer: Number(boss.markTimer.toFixed(1)),
            color: boss.color,
          }
        : null,
      mobsMini: this.mobs
        .filter((m) => m.alive)
        .map((m) => ({ id: m.id, kind: m.kind, x: m.x, y: m.y, color: m.color, affix: m.affix })),
      alliesMini: this.allies.map((a) => ({ id: a.id, name: a.name, x: a.x, y: a.y, color: a.color })),
      lootMini: this.lootDrops.map((l) => ({
        id: l.id,
        x: l.x,
        y: l.y,
        rarity: l.rarity,
        isGold: Boolean(l.isGold),
        isCrystal: Boolean(l.isCrystal),
      })),
      chestsMini: this.chests.map((c) => ({ id: c.id, x: c.x, y: c.y, rarity: c.rarity })),
      shrinesMini: this.shrines.map((s) => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, color: s.color })),
      activeBuffs,
      equipment: { ...this.equipment },
      inventory: [...this.inventory],
      guildBuffLevels: { ...this.guildBuffLevels },
      quests: this.quests.map((q) => ({ ...q })),
      chat: [...this.chat],
      settings: { ...this.settings },
      notifications: this.notifications.map(({ id, text, color, time }) => ({ id, text, color, time })),
      // v4
      materials: { ...this.materials },
      zoneProgress: Object.fromEntries(
        EXPLORE_ZONES.map((z) => {
          const p = this.zoneProgress[z.id] || {}
          return [z.id, { unlocked: this._isZoneUnlocked(z.id), cleared: Boolean(p.cleared), clears: p.clears || 0 }]
        })
      ),
      zoneBossInfo: Object.fromEntries(EXPLORE_ZONES.map((z) => [z.id, this.getZoneBossInfo(z.id)])),
      farmSession: this._getFarmSessionSnapshot(),
      pendingOfflineReward: this.pendingOfflineReward
        ? {
            source: this.pendingOfflineReward.source,
            seconds: this.pendingOfflineReward.seconds,
            effectiveSeconds: this.pendingOfflineReward.effectiveSeconds,
            kills: this.pendingOfflineReward.kills,
            exp: this.pendingOfflineReward.exp,
            gold: this.pendingOfflineReward.gold,
            crystals: this.pendingOfflineReward.crystals,
            materials: { ...(this.pendingOfflineReward.materials || {}) },
            items: (this.pendingOfflineReward.items || []).map(itemSummary),
            itemsFound: this.pendingOfflineReward.itemsFound || 0,
            soldCount: this.pendingOfflineReward.soldCount || 0,
            soldGold: this.pendingOfflineReward.soldGold || 0,
            salvagedCount: this.pendingOfflineReward.salvagedCount || 0,
            salvagedCrystals: this.pendingOfflineReward.salvagedCrystals || 0,
            zoneId: this.pendingOfflineReward.zoneId,
            efficiency: this.pendingOfflineReward.efficiency,
          }
        : null,
      canResumeAfk: this.scene === 'hub' && Boolean(this.afkZoneId) && this._isZoneUnlocked(this.afkZoneId),
      afkZoneId: this.afkZoneId,
    }
  }
}
