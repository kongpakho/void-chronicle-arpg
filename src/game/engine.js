// ============================================================================
// v5 COMBAT DATA CONTRACT (renderer / UI read these; engine owns them)
//
// Telegraphs (this.telegraphs[]): every enemy attack winds up behind one.
//   common: { id, shape, x, y, elapsed, duration, color, ownerId, _dmg, _kind, noDamage? }
//     progress = elapsed / duration; damage lands when elapsed >= duration.
//     noDamage: true = an aim/charge marker (archer aim line, boss volley charge); the
//     projectiles it fires do the damage.
//   shape 'circle'  : { x, y, radius }
//   shape 'line'    : { x, y, x2, y2, width, angle, length }   (x,y = start; angle in radians)
//   shape 'cone'    : { x, y, angle, radius, arc }             (arc = full opening angle, radians)
//   shape 'ring'    : { x, y, innerRadius, radius }            (safe inside innerRadius)
//   shape 'safezone': { x, y, radius }                         (everything OUTSIDE is hit)
//   _kind: 'bite' | 'houndDash' | 'slam' | 'archerAim' | 'wardenOrb' | 'deathBurst' |
//          'bossMelee' | 'meteor' | 'beam' | 'ringNova' | 'safezone' | 'volley' |
//          'vortexBurst' | 'phaseShock' | 'storm'
//
// Mobs: animState 'idle' | 'move' | 'windup' | 'attack' | 'hurt' | 'stunned'
//   ('stunned' covers stagger-break stun and the hound's miss stagger)
//   hurtTimer (s); staggered (bool) + staggeredTimer (s): hound miss stagger, takes +30% dmg;
//   guardActive (bool, guardian; false while stunned), guardAngle (rad, guarded facing),
//   guardArc (rad, full guarded arc); wardShield / wardShieldMax (hp), wardShieldTimer (s),
//   wardShieldSourceId (warden id); brokenTimer / brokenDuration (s, boss stagger break);
//   invulnTimer (s, boss phase shift); enraged (bool, zone boss after
//   MOB_ATTACKS.boss.enrageAt seconds).
// Hero: animState 'idle' | 'move' | 'attack' | 'hurt', hurtTimer (s).
// Floating texts: cat 'dmg' | 'crit' | 'heal' | 'status'  (loot never floats; see lootFeed)
//   status texts merge: count (n) and baseText.
// lootFeed: [{ id, text, color, rarity, kind, time, ttl }] newest first, max 8, ttl 6 s.
//
// v6 phase A: statuses and reactions (constants.js STATUS_DEFS / REACTION_DEFS / BOSS_AFFINITIES)
//   mob.markTimer (印記, s); mob.statuses = { burn?, shock?, chill?: { stacks, timer } } (a key is
//   deleted when it expires); mob.frozenTimer (>0 = 冰封, s); mob.meltTimer (融解 +15% dmg taken, s);
//   mob.affinityId (boss affinity key or null). Reactions push a vfx
//   { type: 'reaction', reaction: 'shatter'|'detonate'|'overload'|'melt', x, y, radius, color, duration }
//   and a status floating text. Shock discharges reuse the 'lightning' vfx type.
// ============================================================================
import {
  AI_ACTION_MAP,
  AI_CONDITION_MAP,
  AI_STRATEGY_MAX_RULES,
  AI_STRATEGY_PRESET_MAP,
  BLESSINGS,
  BOSS_AFFINITIES,
  BOSS_ROSTER,
  CORE_SLOT_RULE,
  CORE_TALENTS,
  CORE_TALENT_MAP,
  CORE_TUNING,
  DEFAULT_AI_STRATEGY,
  DEFAULT_KEYBINDS,
  ECONOMY,
  EXPLORE_DROPS,
  EXPLORE_WAVE_EVENTS,
  EXPLORE_WAVE_MILESTONES,
  WAVE_EVENT_TUNING,
  ZONE_HAZARDS,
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
  LOADOUT_TEXT,
  MANUAL_TECH_TUNING,
  MATERIALS,
  MATERIAL_EXCHANGE,
  MAX_PRESETS,
  MOB_ATTACKS,
  MOB_TEMPLATES,
  OFFLINE_REWARD_RULES,
  PASSIVE_LIBRARY,
  PASSIVE_MAP,
  PASSIVE_SLOT_COUNT,
  PASSIVE_TUNING,
  PRESET_NAME_MAX,
  RARITIES,
  REACTION_DEFS,
  RIFT_ANOMALIES,
  SET_CRAFT_MATERIAL,
  SET_RESONANCE_TIERS,
  SHOP_ITEMS,
  DEFAULT_LOADOUT,
  DUAL_RUNE_LIST,
  DUAL_RUNE_MAP,
  DUAL_RUNE_TUNING,
  EFFECT_RUNES,
  FORM_RUNES,
  LEGACY_SKILL_KEYS,
  RUNE_LEGACY_MAP,
  RUNE_MAX_RANK,
  RUNE_OVERFLOW_CRYSTALS,
  RUNE_RANK_MULT,
  SKILL_LIBRARY,
  SKILL_MAP,
  SKILL_RUNES,
  ACHIEVEMENTS,
  SKILL_TUNING,
  STAGE_MODES,
  STATUS_DEFS,
  STATUS_RULES,
  ECLIPSE_TRIAL,
  TRIAL_MODES,
  WORLD_BOUNDS,
  ZONE_BOSS_CONFIG,
  ZONE_RUNE_POOLS,
  clamp,
  createStarterEquipment,
  econScale,
  expForLevel,
  generateItem,
  getBossConfig,
  getComboRank,
  getItemPower,
  getSetResonanceTier,
  getSetCpBonus,
  SET_CP_NEEDS,
  SET_CP_VALUE,
  getZoneTheme,
  normalizeKeybindKey,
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
  afkPassiveEffects,
  effectiveOfflineSeconds,
  estimateFarmRate,
  mergeRewardBundles,
  rollKillMaterials,
  simulateIdle,
} from './idle.js'
import {
  applySaveData,
  buildDefaultPresets,
  buildSavePayload,
  clearSave,
  cloneAiStrategy,
  cloneDualRunes,
  defaultZoneProgress,
  emptyDualRunes,
  emptySlotEnhance,
  hasSummonSkill,
  makePreset,
  normalizeAiRule,
  normalizeAiStrategy,
  normalizeSkillDualRunes,
  readSave,
  writeSave,
  AUTO_BACKUP_INTERVAL_S,
  BACKUP_REASON_LABELS,
  decodeSaveText,
  encodeSaveCode,
  encodeSaveFile,
  getSaveSummary,
  listBackups,
  readBackup,
  readSaveMeta,
  writeBackup,
  writeSaveMeta,
} from './save.js'
import { HAZARD_ATTACKS, buildDeathRecap } from './systems/deathRecap.js'
import { evaluateAchievements } from './systems/achievements.js'
import { buildCpReport, buildSetLoadouts } from './systems/cpReport.js'

const NO_MODS = Object.freeze({})
const REACTION_ORDER = ['shatter', 'detonate', 'overload', 'melt']
const MAX_PARTICLES = 300
const MAX_FLOATING_TEXTS = 44
const MAX_LOOT_FEED = 8
// Level design: deaths on the same explore wave before the run is pulled back, and by how much
const EXPLORE_PULLBACK = { deaths: 2, waves: 2 }
const LOOT_FEED_TTL = 6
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

function angleDiff(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b))
}

// Is (px, py) inside telegraph t (pad widens the hit area)?
function pointInTelegraph(t, px, py, pad = 0) {
  if (!t) return false
  if (t.shape === 'circle') return dist(px, py, t.x, t.y) <= t.radius + pad
  if (t.shape === 'line') {
    return pointToSegmentDist(px, py, t.x, t.y, t.x2 ?? t.x, t.y2 ?? t.y) <= (t.width || 6) * 0.5 + pad
  }
  if (t.shape === 'cone') {
    const d = dist(px, py, t.x, t.y)
    if (d > t.radius + pad) return false
    if (d <= 1.5 + pad) return true
    return Math.abs(angleDiff(Math.atan2(py - t.y, px - t.x), t.angle)) <= t.arc / 2 + (pad > 0 ? 0.12 : 0)
  }
  if (t.shape === 'ring') {
    const d = dist(px, py, t.x, t.y)
    const inner = t.innerRadius ?? t.radius * 0.5
    return d >= inner - pad && d <= t.radius + pad
  }
  if (t.shape === 'safezone') return dist(px, py, t.x, t.y) > t.radius - pad
  return false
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
    this._pushChat('系統', '歡迎來到 VOID CHRONICLE // 遺跡戰線。探索區可開啟自動戰鬥掛機刷素材；討伐戰與高塔需親手挑戰。', 'system')
    this._applyLoadedSaveMeta()
    if (this._pendingVeteranNotice) {
      this._pendingVeteranNotice = false
      const msg = '🎉 偵測到 2.0 遺跡戰線老兵紀錄！已發放【老兵轉生禮包】：+800 星幣、+120 星晶、+2 星淵核心、+3 技能點！'
      this._notify(msg, '#ffd670')
      this._pushChat('系統', msg, 'system')
      this._saveState()
    }
    if (this._pendingSaveNotice) {
      const msg = this._pendingSaveNotice
      this._pendingSaveNotice = null
      this._notify(msg, '#ffb36b')
      this._pushChat('系統', msg, 'system')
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
    this.waveEvent = null
    this.maxWave = 0
    this._waveTimer = 0
    this.stageTimer = 0
    this.stageKills = 0
    this.anomalyId = 'none'
    this.lastClearSummary = null

    this.bannerText = ''
    this.bannerSub = ''
    this._bannerTimer = 0
    this._bannerQueue = []
    this.lootFeed = []
    this.hazards = []
    this._hazardDef = null
    this._hazardTimer = 0
    this._heroInBog = false
    this._hitStopTimer = 0
    this._autoTelegraphTime = 0
    this._autoDashRolled = null
    // 'afk' = the AFK auto-battle (reacts late, never perfect-dodges on purpose).
    // 'expert' is only used by headless tests as a stand-in for good manual play.
    this._autoPlayStyle = 'afk'
    this._expertSkill = 0.8 // expert stand-in: chance to handle each telegraph correctly
    this._expertRolls = {}
    this._bossFightTime = 0
    this._lastStatusId = null // last status the hero applied (Fleet 4pc summons copy it)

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
    this.slotEnhance = emptySlotEnhance()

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

    this.heroName = '星界行者'
    this.onboarding = {
      introSeen: false,
      enteredExplore: false,
      equippedOrSpent: false,
      dismissed: false,
      done: false,
    }
    this.bestiary = {}
    this.claimedAchievements = {}
    this.victorySeen = false
    this._trialFailPending = false
    this._bagRev = 0
    this._gearRev = 0
    this._inTick = false
    this._tickStatsCache = null
    this._tickStatsKey = ''
    this._cameraZoomPulse = 0
    this.mythicCraftPity = 0
    this._analogMove = { x: 0, y: 0 }

    this.settings = {
      effects: true,
      numbers: true,
      pickup: true,
      sfx: true,
      bgm: false,
      shake: true,
      cinematic: true, // renderer: bloom, colour grade, fog, hero light (off for slow machines)
      autoSellRarity: 'off', // 'off' | 'common' | 'rare'
      autoDisposeMode: 'sell', // 'sell' (gold) | 'salvage' (crystals)
      masterVolume: 0.85,
      sfxVolume: 0.8,
      bgmVolume: 0.45,
      showAllSystems: false,
      keybinds: { ...DEFAULT_KEYBINDS },
    }

    this.equipment = createStarterEquipment()
    this.inventory = []
    // v6 phase B: loadout of 5 skill ids (slot index 0-4 <-> keys '1'-'5'); everything skill-related is id-keyed
    this.loadout = [...DEFAULT_LOADOUT]
    this.unlockedSkills = Object.fromEntries(SKILL_LIBRARY.filter((s) => s.unlock.kind === 'start').map((s) => [s.id, true]))
    this.skillLevels = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, 1]))
    this.skillRunes = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, 'default']))
    this.unlockedRunes = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, ['default']]))
    // v6 phase C: dual rune slots (global unlock rank 1..3 + per-skill { form, effect })
    this.unlockedDualRunes = {}
    this.skillDualRunes = emptyDualRunes()
    // v6 phase B wave 2: passives (3 slots), one core talent, loadout presets (max 3)
    this.unlockedPassives = {}
    this.passives = Array(PASSIVE_SLOT_COUNT).fill(null)
    this.unlockedCoreTalents = {}
    this.coreTalent = null
    // v6 phase D: AFK AI strategy (synced with active preset)
    this.aiStrategy = cloneAiStrategy(DEFAULT_AI_STRATEGY)
    this.presets = buildDefaultPresets({
      loadout: this.loadout,
      skillRunes: this.skillRunes,
      skillDualRunes: this.skillDualRunes,
      passives: this.passives,
      coreTalent: null,
      aiStrategy: this.aiStrategy,
    })
    this.activePresetId = this.presets[0].id
    this.guildBuffLevels = { atkAura: 0, critArray: 0, lootMatrix: 0 }
    this.quests = deepClone(INITIAL_QUESTS)

    // Slot cooldowns ('1'..'5' = loadout slots) plus dash / ult. The cooldown follows the skill:
    // skillCooldowns[id] mirrors the slot value for equipped skills and is kept for swapped-out ones.
    this.cooldowns = {
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0,
      '5': 0,
      dash: 0,
      ult: 0,
    }
    this.skillCooldowns = Object.fromEntries(SKILL_LIBRARY.map((s) => [s.id, 0]))
    this.decoys = []
    this._cooldownMax = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 }

    this.statsTotals = {
      totalKills: 0,
      bossesSlain: 0,
      maxCombo: 0,
      perfectDodges: 0,
      dashCancels: 0,
    }

    this._dpsSamples = []
    this._critBuffTimer = 0
    this._dashCritTimer = 0
    this._flameThornsTimer = 0
    this._flameThornsTick = 0
    this._thornsLegacy = false
    this._thornsRadius = DUAL_RUNE_TUNING.thornsRadius
    this._thornsMult = DUAL_RUNE_TUNING.thornsTickMult
    this._swiftGuardTimer = 0
    this._swiftGuardBonus = 0
    this._burstGuardPending = null
    this._shareSummonTimer = 0
    this._shareSummonBonus = 0
    this._bloodFuryPowerMult = 1
    this._healHotTimer = 0
    this._healHotTick = 0
    this._healHotAmt = 0
    this._castResonancePending = null
    this._chronoTimer = 0
    this._bloodFuryTimer = 0
    this._furyShrineTimer = 0
    this._shadowVulnTimer = 0
    this._decoyHasteTimer = 0
    this._perfectTimer = 0 // 完美主義: all cooldowns tick faster while > 0
    this._undyingCd = 0 // 不屈 cooldown (s)
    this._whirlVfx = null
    this._parryVfx = null
    this._parryState = null
    this._whirlTick = 0
    this._autoParryRolls = {}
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
    // v6 phase D: manual tech states (chain, charge, dash-cancel)
    this._chainStacks = 0
    this._chainTimer = 0
    this._chainWindow = 0
    this._chainLastType = null
    this._chargeState = null
    this._skillRecoveryTimer = 0
    this._cancelableSkillId = null
    this._cancelFlashTimer = 0
    this._whirlFirstTickStagger = 0
    this._chronoUltBuffTimer = 0
    this._eclipseMarkCd = 0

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
      hurtTimer: 0,
      animState: 'idle',
      cloakTrail: [],
      isDead: false,
      whirlTimer: 0, // 旋刃風暴: > 0 while spinning
      parryTimer: 0, // 反擊架式: > 0 during the 0.6 s stance
      chargeRatio: 0, // v6 phase D: 0..1 while charging a chargeable skill
      chargeFull: false,
      chargeColor: null,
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
    const { data, migratedFrom, legacyV1, corrupt, restoredFrom } = readSave()
    if (corrupt) {
      this._pendingSaveNotice = restoredFrom
        ? `⚠ 主存檔損毀，已從 ${new Date(restoredFrom.savedAt).toLocaleString()} 的備份還原（損毀的資料已另外保存）。`
        : '⚠ 主存檔損毀且沒有可用的備份，已從新進度開始（損毀的資料已另外保存）。'
    }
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
    soundEngine.setMasterVolume?.(this.settings.masterVolume)
    soundEngine.setSfxVolume?.(this.settings.sfxVolume)
    soundEngine.setBgmVolume?.(this.settings.bgmVolume)
  }

  _saveState() {
    if (this._saveBlocked) return false
    if (this._saveGuard && !this._saveGuard()) {
      // another tab took over: stop writing so this (now stale) tab never overwrites its progress
      this._saveBlocked = true
      return false
    }
    const ok = writeSave(buildSavePayload(this))
    this._saveWriteFailed = !ok
    if (!ok && !this._saveFailNotified) {
      this._saveFailNotified = true
      const msg = '⚠ 存檔寫入失敗（瀏覽器儲存空間不足或被停用）。請到 ⚙ 設定 →「存檔管理」匯出存檔備份。'
      this._notify(msg, '#ff7a95')
      this._pushChat('系統', msg, 'system')
    }
    return ok
  }

  // ---------- save safety: export / import / backups / tab lock ----------

  /** UI hook: returns false once another tab owns the game (saves stop for good in this tab). */
  setSaveGuard(fn) {
    this._saveGuard = typeof fn === 'function' ? fn : null
  }

  /** Stops all saving in this tab (another tab owns the game). */
  blockSaves() {
    this._saveBlocked = true
  }

  isSaveBlocked() {
    return Boolean(this._saveBlocked)
  }

  /** Current progress as a save code + .json file text; records the export time. */
  exportSave(now = Date.now()) {
    const payload = buildSavePayload(this)
    const stamp = new Date(now)
    const pad = (n) => String(n).padStart(2, '0')
    const fileName = `void-chronicle-Lv${this.level}-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.json`
    writeSaveMeta({ lastExportAt: now })
    return { code: encodeSaveCode(payload), fileText: encodeSaveFile(payload, now), fileName, summary: getSaveSummary(payload) }
  }

  /** Validates pasted / uploaded text without touching the current save. */
  previewImportSave(text) {
    const res = decodeSaveText(text)
    if (!res.ok) return { ok: false, error: res.error, message: res.message }
    return { ok: true, summary: getSaveSummary(res.data), migratedFrom: res.migratedFrom, source: res.source, current: getSaveSummary(buildSavePayload(this)) }
  }

  // Writes `data` as the main save after backing up the current progress, then freezes saving so the
  // page can reload into it (the reload runs the normal load path, migrations included).
  _replaceSaveWith(data, backupReason) {
    if (this._saveBlocked) return { ok: false, message: '這個分頁已停止存檔（遊戲在其他分頁開啟中），無法匯入或還原。' }
    writeBackup(buildSavePayload(this), backupReason)
    // No offline payout for the time the imported save spent outside this browser
    const next = { ...data, lastSeen: Date.now(), afkState: null }
    if (!writeSave(next)) return { ok: false, message: '寫入失敗：瀏覽器儲存空間不足或被停用。' }
    this._saveBlocked = true
    this._reloadPending = true
    return { ok: true }
  }

  importSave(text) {
    const res = decodeSaveText(text)
    if (!res.ok) return { ok: false, error: res.error, message: res.message }
    return this._replaceSaveWith(res.data, 'pre-import')
  }

  /** Backups newest first, without the save data itself. */
  getSaveBackups() {
    return listBackups().map((b) => ({
      key: b.key,
      savedAt: b.savedAt,
      reason: b.reason,
      reasonLabel: BACKUP_REASON_LABELS[b.reason] || b.reason,
      summary: b.summary,
    }))
  }

  restoreSaveBackup(key) {
    const entry = readBackup(key)
    if (!entry) return { ok: false, message: '找不到這份備份。' }
    const res = decodeSaveText(JSON.stringify(entry.data))
    if (!res.ok) return { ok: false, message: res.message }
    return this._replaceSaveWith(res.data, 'pre-restore')
  }

  getSaveSafetyInfo() {
    const meta = readSaveMeta()
    return {
      lastExportAt: Number.isFinite(meta.lastExportAt) ? meta.lastExportAt : null,
      writeFailed: Boolean(this._saveWriteFailed),
      blocked: Boolean(this._saveBlocked),
      reloadPending: Boolean(this._reloadPending),
    }
  }

  resetSave() {
    if (!this._saveBlocked) writeBackup(buildSavePayload(this), 'pre-reset')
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

  // Accepts a skill id or a legacy key ('1'..'5' = the 5 original skills, not loadout slots).
  _skillId(idOrKey) {
    const k = String(idOrKey)
    return LEGACY_SKILL_KEYS[k] || k
  }

  _getSkillRune(idOrKey) {
    return this.skillRunes[this._skillId(idOrKey)] || 'default'
  }

  // ---- v6 phase C: dual rune slots (15 form + 9 effect, global unlock rank 1..3) ----
  getDualRuneRank(runeId) {
    return this.unlockedDualRunes[runeId] || 0
  }

  getSkillDualRunes(idOrKey) {
    const k = this._skillId(idOrKey)
    return this.skillDualRunes[k] || { form: null, effect: null }
  }

  getEffectiveSkillMods(idOrKey, opts = {}) {
    const k = this._skillId(idOrKey)
    const def = SKILL_MAP[k]
    const pair = this.getSkillDualRunes(k)
    const T = DUAL_RUNE_TUNING
    const form = pair.form && DUAL_RUNE_MAP[pair.form]?.skillType === def?.type && this.getDualRuneRank(pair.form) >= 1 ? pair.form : null
    const effect = pair.effect && DUAL_RUNE_MAP[pair.effect]?.slot === 'effect' && this.getDualRuneRank(pair.effect) >= 1 ? pair.effect : null
    const formRank = form ? this.getDualRuneRank(form) : 0
    const effectRank = effect ? this.getDualRuneRank(effect) : 0
    const formScale = formRank > 0 ? RUNE_RANK_MULT[formRank - 1] : 1
    const effectScale = effectRank > 0 ? RUNE_RANK_MULT[effectRank - 1] : 1
    const chargeRatio = clamp(Number(opts.chargeRatio) || 0, 0, 1)

    let dmgMult = 1
    let cdMult = 1
    let rangeMult = 1
    let staggerMult = 1
    let durMult = 1
    let powerMult = 1
    let isFullCircle = false
    let triWaveMult = 0
    let aftershockMult = 0
    let burstGuardScale = 0
    let hasThorns = false
    let thornsScale = 1
    let swiftGuardBonus = 0
    let hasRailgun = false
    let railgunScale = 1
    let swarmExtra = 0
    let hasGuardianTaunt = false
    let tauntRadius = 0
    let shareSummonBonus = 0

    // Form rune modifiers
    if (form === 'tri_wave') {
      triWaveMult = T.triWaveMult * formScale
    } else if (form === 'heavy_strike') {
      // phase D: uncharged tap deals heavyStrikeMult (1.45x); full 1 s charge scales up to heavyStrikeFullMult (1.8x)
      const rawHeavy = T.heavyStrikeMult + (T.heavyStrikeFullMult - T.heavyStrikeMult) * chargeRatio
      dmgMult *= 1 + (rawHeavy - 1) * formScale
      cdMult *= T.heavyStrikeCdMult
    } else if (form === 'whirlwind') {
      isFullCircle = true
      rangeMult *= 1 + T.whirlwindRadiusBonus * formScale
      dmgMult *= T.whirlwindDmgMult
    } else if (form === 'spread') {
      rangeMult *= 1 + T.spreadRadiusBonus * formScale
      dmgMult *= T.spreadDmgMult
    } else if (form === 'focus_cast') {
      rangeMult *= T.focusRadiusMult
      dmgMult *= 1 + T.focusDmgBonus * formScale
      staggerMult *= 1 + T.focusStaggerBonus * formScale
    } else if (form === 'aftershock') {
      aftershockMult = T.aftershockMult * formScale
    } else if (form === 'burst_guard') {
      burstGuardScale = formScale
    } else if (form === 'thorns') {
      hasThorns = true
      thornsScale = formScale
    } else if (form === 'swift_guard') {
      swiftGuardBonus = T.swiftGuardMoveBonus * formScale
    } else if (form === 'railgun') {
      hasRailgun = true
      railgunScale = formScale
    } else if (form === 'swarm') {
      swarmExtra = T.swarmExtraCount
      dmgMult *= T.swarmDmgMult
      durMult *= 1 + (formRank - 1) * T.swarmDurBonusPerRank
    } else if (form === 'guardian_summon') {
      hasGuardianTaunt = true
      tauntRadius = T.guardianTauntRadius * formScale
    } else if (form === 'endure') {
      durMult *= 1 + T.endureDurBonus * formScale
      powerMult *= T.endurePowerMult
    } else if (form === 'surge') {
      durMult *= T.surgeDurMult
      powerMult *= 1 + T.surgePowerBonus * formScale
    } else if (form === 'share') {
      shareSummonBonus = T.shareSummonBonus * formScale
    }

    // Effect rune modifiers
    let extraStatuses = null
    let extraMark = false
    let markDurationBonus = 0
    let leechPct = 0
    let feedbackRefund = 0
    let resonanceMult = 1
    let effectStatusId = null

    if (effect === 'burn') {
      extraStatuses = { burn: effectRank >= 3 ? 2 : 1 }
      effectStatusId = 'burn'
      dmgMult *= T.statusDmgPenalty
    } else if (effect === 'shock') {
      extraStatuses = { shock: effectRank >= 3 ? 2 : 1 }
      effectStatusId = 'shock'
      dmgMult *= T.statusDmgPenalty
    } else if (effect === 'chill') {
      extraStatuses = { chill: effectRank >= 3 ? 3 : 2 }
      effectStatusId = 'chill'
      dmgMult *= T.statusDmgPenalty
    } else if (effect === 'mark') {
      extraMark = true
      effectStatusId = 'mark'
      markDurationBonus = (effectRank - 1) * 1.5
      cdMult *= T.markCdPenalty
    } else if (effect === 'leech') {
      leechPct = T.leechPct * effectScale
    } else if (effect === 'feedback') {
      feedbackRefund = T.feedbackCdRefund * effectScale
    } else if (effect === 'resonance') {
      resonanceMult = 1 + T.resonanceBonus * effectScale
    } else if (effect === 'breaker') {
      staggerMult *= 1 + T.breakerStaggerBonus * effectScale
    } else if (effect === 'haste') {
      cdMult *= Math.max(0.5, 1 - T.hasteCdReduction * effectScale)
      dmgMult *= T.hasteDmgPenalty
    }

    return {
      form,
      formRank,
      formScale,
      effect,
      effectRank,
      effectScale,
      dmgMult,
      cdMult,
      rangeMult,
      staggerMult,
      durMult,
      powerMult,
      isFullCircle,
      triWaveMult,
      aftershockMult,
      burstGuardScale,
      hasThorns,
      thornsScale,
      swiftGuardBonus,
      hasRailgun,
      railgunScale,
      swarmExtra,
      hasGuardianTaunt,
      tauntRadius,
      shareSummonBonus,
      extraStatuses,
      extraMark,
      markDurationBonus,
      leechPct,
      feedbackRefund,
      resonanceMult,
      effectStatusId,
    }
  }

  equipSkillRune(skillId, slot, runeId) {
    soundEngine.unlock()
    const k = this._skillId(skillId)
    const sk = SKILL_MAP[k]
    if (!sk) return false
    if (slot !== 'form' && slot !== 'effect') return false
    if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)

    const cur = this.skillDualRunes[k] || { form: null, effect: null }
    if (!runeId) {
      cur[slot] = null
      this.skillDualRunes[k] = cur
      if (slot === 'form' && this.skillRunes[k] !== 'default') this.skillRunes[k] = 'default'
      this._syncActivePreset()
      soundEngine.playEquip()
      this._notify(`已卸下 ${sk.name} 的${slot === 'form' ? '形態' : '效果'}符文`, '#c4bddb')
      this._saveState()
      return true
    }

    const rDef = DUAL_RUNE_MAP[runeId]
    if (!rDef || rDef.slot !== slot) return false
    if (slot === 'form' && rDef.skillType !== sk.type) {
      this._notify(`形態符文【${rDef.name}】僅適用於${rDef.skillType}類技能`, '#ff7a95')
      return false
    }
    const rank = this.getDualRuneRank(runeId)
    if (rank < 1) {
      this._notify(`符文【${rDef.name}】尚未解鎖（${rDef.sourceLabel}）`, '#ff7a95')
      return false
    }

    cur[slot] = runeId
    this.skillDualRunes[k] = cur
    this._syncActivePreset()
    soundEngine.playEquip()
    this._notify(`${sk.name} 裝備${slot === 'form' ? '形態' : '效果'}符文：【${rDef.name} ${rank}階】`, rDef.color)
    this._saveState()
    return true
  }

  grantRuneDrop(runeId) {
    const rDef = DUAL_RUNE_MAP[runeId]
    if (!rDef) return null
    const prevRank = this.getDualRuneRank(runeId)
    if (prevRank >= RUNE_MAX_RANK) {
      this.crystals += RUNE_OVERFLOW_CRYSTALS
      const out = {
        runeId,
        name: rDef.name,
        icon: rDef.icon,
        color: rDef.color,
        slot: rDef.slot,
        prevRank,
        newRank: prevRank,
        isNew: false,
        overflowCrystals: RUNE_OVERFLOW_CRYSTALS,
      }
      this._pushLootFeed(`💠 ${rDef.name} 已滿階 → +${RUNE_OVERFLOW_CRYSTALS} 星晶`, rDef.color)
      this._notify(`符文【${rDef.name}】已達 3 階，轉化為 +${RUNE_OVERFLOW_CRYSTALS} 星晶`, rDef.color)
      return out
    }
    const newRank = prevRank + 1
    this.unlockedDualRunes[runeId] = newRank
    const isNew = prevRank === 0
    const out = {
      runeId,
      name: rDef.name,
      icon: rDef.icon,
      color: rDef.color,
      slot: rDef.slot,
      prevRank,
      newRank,
      isNew,
      overflowCrystals: 0,
    }
    const slotLabel = rDef.slot === 'form' ? '形態符文' : '效果符文'
    const tag = isNew ? `獲得新${slotLabel}` : `${slotLabel}升階`
    this._pushLootFeed(`${rDef.icon} ${tag}：${rDef.name}（${newRank}階）`, rDef.color)
    this._notify(`${tag}：【${rDef.name}】${isNew ? '1 階' : `${prevRank} → ${newRank} 階`}！`, rDef.color)
    this._pushChat('戰利', `${tag}：【${rDef.name}】${newRank} 階！`, 'loot')
    return out
  }

  _rollEffectRune(zoneId) {
    const weights = ZONE_RUNE_POOLS[zoneId] || ZONE_RUNE_POOLS.frontier_obsidian
    const candidates = EFFECT_RUNES.filter((r) => this.getDualRuneRank(r.id) < RUNE_MAX_RANK)
    const pool = candidates.length > 0 ? candidates : EFFECT_RUNES
    const total = pool.reduce((sum, r) => sum + (weights[r.id] || 1), 0)
    let pick = Math.random() * total
    for (const r of pool) {
      pick -= weights[r.id] || 1
      if (pick <= 0) return this.grantRuneDrop(r.id)
    }
    return this.grantRuneDrop(pool[0].id)
  }

  _rollFormRune() {
    const candidates = FORM_RUNES.filter((r) => this.getDualRuneRank(r.id) < RUNE_MAX_RANK)
    const pool = candidates.length > 0 ? candidates : FORM_RUNES
    const chosen = pool[Math.floor(Math.random() * pool.length)]
    return this.grantRuneDrop(chosen.id)
  }

  // Skill id equipped in slot key '1'..'5' (or null)
  _slotSkillId(key) {
    const i = Number(key) - 1
    return Number.isInteger(i) && i >= 0 && i < 5 ? this.loadout[i] || null : null
  }

  _slotKeyOf(skillId) {
    const i = this.loadout.indexOf(skillId)
    return i >= 0 ? String(i + 1) : null
  }

  // ---- passives / core talents (v6 phase B wave 2) ----

  // Core talent slot: Lv.10 or the zone 2 boss cleared, whichever comes first.
  get coreSlotOpen() {
    return this.level >= CORE_SLOT_RULE.level || Boolean(this.zoneProgress[CORE_SLOT_RULE.zoneId] && this.zoneProgress[CORE_SLOT_RULE.zoneId].cleared)
  }

  // Equipped, ignoring afkOnly
  _hasPassive(id) {
    return this.passives.includes(id)
  }

  // Equipped and in effect right now (afkOnly passives need the auto-battle to be running)
  _passiveOn(id) {
    return this.passives.includes(id) && (!PASSIVE_MAP[id].afkOnly || this._autoActive())
  }

  _ultCost() {
    return this.coreTalent === 'resonance_core' ? CORE_TUNING.resonanceCoreCost : 100
  }

  // +8% per level
  _skillLevelMult(skillId) {
    return 1 + ((this.skillLevels[skillId] || 1) - 1) * 0.08
  }

  // Lv.5 cuts cooldowns by 10%
  _skillBaseCd(skillId) {
    const def = SKILL_MAP[skillId]
    const lvl = this.skillLevels[skillId] || 1
    return def.cd * (lvl >= 5 ? 0.9 : 1)
  }

  // Subtract seconds from every skill cooldown (refunds): slot values and swapped-out skills.
  _reduceSkillCooldowns(seconds) {
    for (const k of ['1', '2', '3', '4', '5']) {
      this.cooldowns[k] = Math.max(0, (this.cooldowns[k] || 0) - seconds)
    }
    for (const id of Object.keys(this.skillCooldowns)) {
      this.skillCooldowns[id] = Math.max(0, (this.skillCooldowns[id] || 0) - seconds)
    }
    this._syncSkillCooldowns()
  }

  // Keep skillCooldowns[id] equal to the live slot cooldown of equipped skills.
  _syncSkillCooldowns() {
    for (let i = 0; i < 5; i++) {
      const id = this.loadout[i]
      if (id) this.skillCooldowns[id] = this.cooldowns[String(i + 1)] || 0
    }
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

  // ---- gear v7: unified slot enhancement & set resonance tiers ----

  getSlotEnhance(slotKey) {
    const slotLvl = Math.floor(Number(this.slotEnhance?.[slotKey]) || 0)
    const itemLvl = Math.floor(Number(this.equipment?.[slotKey]?.enhance) || 0)
    return clamp(Math.max(slotLvl, itemLvl), 0, MAX_ENHANCE)
  }

  getTotalSlotEnhance() {
    let sum = 0
    for (const s of EQUIP_SLOTS) sum += this.getSlotEnhance(s.key)
    return sum
  }

  getSetResonanceTier() {
    return getSetResonanceTier(this.getTotalSlotEnhance())
  }

  getActiveSets() {
    const counts = this._getGearSetCounts()
    const totalSlotEnhance = this.getTotalSlotEnhance()
    const resonanceTier = getSetResonanceTier(totalSlotEnhance)
    return GEAR_SET_LIST.map((def) => {
      const count = counts[def.id] || 0
      const has2 = count >= 2
      const has4 = count >= 4
      return {
        ...def,
        count,
        has2,
        has4,
        resonanceTier,
        totalSlotEnhance,
        res1Active: has2 && resonanceTier >= 1,
        res2Active: has4 && resonanceTier >= 2,
        res3Active: has4 && resonanceTier >= 3,
      }
    }).filter((s) => s.count > 0)
  }

  // gear v7.1: whether the current loadout can trigger a set requirement (SET_CP_VALUE.needs)
  _loadoutCanTrigger(needs, { bastion4 = false } = {}) {
    if (!needs) return true
    const ids = (this.loadout || []).filter(Boolean)
    switch (needs) {
      case 'shock':
      case 'burn':
      case 'mark':
        return ids.some((id) => SKILL_MAP[id]?.statuses?.includes(needs))
      case 'chill':
        // 聖域 4 件: defensive skills also apply 凍結
        return ids.some((id) => SKILL_MAP[id]?.statuses?.includes('chill') || (bastion4 && SKILL_MAP[id]?.type === 'guard'))
      case 'sentinel':
        return ids.includes('summon') || ids.includes('blade_orbit')
      case 'charge':
        return ids.some((id) => this.isSkillChargeable(id))
      default:
        return true
    }
  }

  /** { needs, needsLabel, fit } — whether the current loadout can trigger this set's value (SET_CP_VALUE). */
  getSetLoadoutFit(setId) {
    const def = SET_CP_VALUE[setId]
    if (!def) return null
    const bastion4 = (this._getGearSetCounts().bastion || 0) >= 4
    return {
      needs: def.needs,
      needsLabel: def.needs ? SET_CP_NEEDS[def.needs] : null,
      fit: this._loadoutCanTrigger(def.needs, { bastion4 }),
    }
  }

  // Set count changes when `item` replaces whatever is in its slot; thresholds crossed are 2 / 4 pieces.
  _diffSetCounts(before, after) {
    const changes = []
    for (const def of GEAR_SET_LIST) {
      const from = before[def.id] || 0
      const to = after[def.id] || 0
      if (from === to) continue
      const lost = from >= 4 && to < 4 ? 4 : from >= 2 && to < 2 ? 2 : 0
      const gained = to >= 4 && from < 4 ? 4 : to >= 2 && from < 2 ? 2 : 0
      changes.push({ setId: def.id, name: def.name, short: def.short, icon: def.icon, color: def.color, from, to, lost, gained })
    }
    return changes
  }

  _previewEquipWith(item, baseStats, baseCounts) {
    const slot = item.slot
    const prev = this.equipment[slot] || null
    let after
    let afterCounts
    this.equipment[slot] = item
    try {
      after = this._computeStats()
      afterCounts = this._getGearSetCounts()
    } finally {
      this.equipment[slot] = prev
    }
    return {
      itemId: item.id,
      slot,
      cpBefore: baseStats.cp,
      cpAfter: after.cp,
      delta: after.cp - baseStats.cp,
      statDelta: after.statCp - baseStats.statCp,
      setBonusBefore: baseStats.setCpBonus,
      setBonusAfter: after.setCpBonus,
      setChanges: this._diffSetCounts(baseCounts, afterCounts),
    }
  }

  /** Whole-build CP if this bag item were equipped (set pieces gained / lost included). */
  previewEquipCp(itemId) {
    const item = this.inventory.find((it) => it && it.id === itemId)
    if (!item || !item.slot || !EQUIP_SLOTS.some((s) => s.key === item.slot)) return null
    return this._previewEquipWith(item, this._computeStats(), this._getGearSetCounts())
  }

  /** previewEquipCp for every bag item: { [itemId]: preview } (one base stat pass). */
  getEquipCpPreviews() {
    const base = this._computeStats()
    const counts = this._getGearSetCounts()
    const out = {}
    for (const item of this.inventory) {
      if (!item || !item.slot || !EQUIP_SLOTS.some((s) => s.key === item.slot)) continue
      out[item.id] = this._previewEquipWith(item, base, counts)
    }
    return out
  }

  /**
   * CP system v2: where the CP comes from and the best next steps to raise it.
   */
  getCpReport() {
    return buildCpReport(this)
  }

  // ---- set loadouts: one-click "wear this set" builds -------------------------------------

  _loadoutCandidates() {
    const bySlot = {}
    for (const slotDef of EQUIP_SLOTS) {
      const list = []
      if (this.equipment[slotDef.key]) list.push(this.equipment[slotDef.key])
      for (const it of this.inventory) if (it && it.slot === slotDef.key) list.push(it)
      bySlot[slotDef.key] = list
    }
    return bySlot
  }

  _evalLoadoutCp(map) {
    const saved = this.equipment
    this.equipment = { ...saved, ...map }
    try {
      return this._computeStats().cp
    } finally {
      this.equipment = saved
    }
  }

  getSetLoadouts() {
    return buildSetLoadouts(this)
  }

  /** Wear a loadout from getSetLoadouts(): { slot: itemId }. Returns { swaps, gain }. */
  equipLoadout(items, label = '') {
    soundEngine.unlock()
    const before = this._computeStats().cp
    let swaps = 0
    this._quietEquip = true
    try {
      for (const [slot, id] of Object.entries(items || {})) {
        if (!id || this.equipment[slot]?.id === id) continue
        const it = this.inventory.find((x) => x && x.id === id && x.slot === slot)
        if (it && this.equipItem(id)) swaps += 1
      }
    } finally {
      this._quietEquip = false
    }
    const gain = this._computeStats().cp - before
    if (swaps > 0) {
      soundEngine.playEquip()
      this._notify(`已換上${label ? `「${label}」` : ''}搭配（${swaps} 件），戰力 ${gain >= 0 ? '+' : ''}${gain.toLocaleString()}`, gain >= 0 ? '#6df2b0' : '#ffb36b')
      this._saveState()
    } else {
      this._notify('身上已經是這套搭配', '#9ad7ff')
    }
    return { swaps, gain }
  }

  /** Equip the best bag item for every slot (greedy on whole-build CP). Returns { swaps, gain }. */
  autoEquipBest() {
    soundEngine.unlock()
    const before = this._computeStats().cp
    let swaps = 0
    this._quietEquip = true
    try {
      for (let guard = 0; guard < EQUIP_SLOTS.length * 2; guard += 1) {
        const best = Object.values(this.getEquipCpPreviews()).reduce((a, pv) => (pv.delta > (a?.delta || 0) ? pv : a), null)
        if (!best) break
        if (!this.equipItem(best.itemId)) break
        swaps += 1
      }
    } finally {
      this._quietEquip = false
    }
    const gain = this._computeStats().cp - before
    if (swaps > 0) {
      soundEngine.playEquip()
      this._notify(`已換上 ${swaps} 件更好的裝備，戰力 +${gain.toLocaleString()}`, '#6df2b0')
      this._saveState()
    } else {
      this._notify('目前身上已是最佳搭配', '#9ad7ff')
    }
    return { swaps, gain }
  }

  _getActiveAspectIdSet() {
    const set = new Set()
    for (const item of Object.values(this.equipment)) {
      if (item && item.aspect && ITEM_ASPECTS[item.aspect]) {
        set.add(item.aspect)
      }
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
    const setCounts = this._getGearSetCounts()
    let mult = 1 + ultStacks * 0.35
    if ((setCounts.chrono || 0) >= 2) mult *= 1.2 // 時潮 2件: 共鳴獲取 +20%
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

  _computeStatsTickKey() {
    const h = this.hero
    const lowHp = h.maxHp > 0 ? (h.hp < h.maxHp * 0.55 ? 2 : h.hp < h.maxHp * 0.7 ? 1 : 0) : 0
    const inSanc = this._isHeroInSanctuary()
    let sancMult = 0
    if (inSanc) {
      const sz = this.zones.find((z) => z.kind === 'sanctuary' && dist(h.x, h.y, z.x, z.y) <= z.radius)
      sancMult = sz?._powerMult || 1
    }
    const bits =
      (lowHp & 3) |
      ((h.shield > 0 ? 1 : 0) << 2) |
      ((inSanc ? 1 : 0) << 3) |
      ((this._bloodFuryTimer > 0 ? 1 : 0) << 4) |
      ((this._furyShrineTimer > 0 ? 1 : 0) << 5) |
      ((this._chronoUltBuffTimer > 0 ? 1 : 0) << 6) |
      ((this._critBuffTimer > 0 ? 1 : 0) << 7) |
      ((this._dashCritTimer > 0 ? 1 : 0) << 8) |
      ((this._flameThornsTimer > 0 && this._thornsLegacy ? 1 : 0) << 9) |
      ((this._swiftGuardTimer > 0 ? 1 : 0) << 10) |
      ((h.speedBoostTimer > 0 ? 1 : 0) << 11) |
      ((h.whirlTimer > 0 ? 1 : 0) << 12) |
      ((this._chargeState ? 1 : 0) << 13) |
      ((this._decoyHasteTimer > 0 ? 1 : 0) << 14) |
      ((this._heroInBog ? 1 : 0) << 15) |
      ((this._shadowVulnTimer > 0 ? 1 : 0) << 16) |
      ((this._shareSummonTimer > 0 ? 1 : 0) << 17)
    return `${this.level}|${this._gearRev}|${bits}|${sancMult}|${this._bloodFuryPowerMult || 1}|${this._swiftGuardBonus || 0}|${this._shareSummonBonus || 0}`
  }

  _computeStats() {
    if (this._inTick && !this._rawCpOnly) {
      const key = this._computeStatsTickKey()
      if (this._tickStatsCache && this._tickStatsKey === key) return this._tickStatsCache
      const res = this._computeStatsUncached()
      this._tickStatsCache = res
      this._tickStatsKey = key
      return res
    }
    return this._computeStatsUncached()
  }

  _computeStatsUncached() {
    let eqAtk = 0
    let eqHp = 0
    let eqDef = 0
    let eqCrit = 0
    let eqHaste = 0
    let setBonusCount = 0

    for (const slotDef of EQUIP_SLOTS) {
      const item = this.equipment[slotDef.key]
      if (!item) continue
      const enhMult = 1 + this.getSlotEnhance(slotDef.key) * 0.11
      eqAtk += (item.atk || 0) * enhMult
      eqHp += (item.hp || 0) * enhMult
      eqDef += (item.def || 0) * enhMult
      eqCrit += item.crit || 0
      eqHaste += item.haste || 0
      if (item.setId) setBonusCount += 1
    }

    const setCounts = this._getGearSetCounts()
    const totalSlotEnhance = this.getTotalSlotEnhance()
    const resTier = getSetResonanceTier(totalSlotEnhance)
    const r1 = resTier >= 1
    const r2 = resTier >= 2
    const r3 = resTier >= 3

    const storm2 = (setCounts.storm || 0) >= 2
    const storm4 = (setCounts.storm || 0) >= 4
    const blood2 = (setCounts.blood || 0) >= 2
    const blood4 = (setCounts.blood || 0) >= 4
    const bastion2 = (setCounts.bastion || 0) >= 2
    const bastion4 = (setCounts.bastion || 0) >= 4
    const fleet2 = (setCounts.fleet || 0) >= 2
    const fleet4 = (setCounts.fleet || 0) >= 4
    const frost2 = (setCounts.frost || 0) >= 2
    const frost4 = (setCounts.frost || 0) >= 4
    const eclipse2 = (setCounts.eclipse || 0) >= 2
    const eclipse4 = (setCounts.eclipse || 0) >= 4
    const titan2 = (setCounts.titan || 0) >= 2
    const titan4 = (setCounts.titan || 0) >= 4
    const chrono2 = (setCounts.chrono || 0) >= 2
    const chrono4 = (setCounts.chrono || 0) >= 4

    const lowHpThreshold = blood4 && r2 ? 0.7 : 0.55
    const isLowHp = this.hero.maxHp > 0 && this.hero.hp < this.hero.maxHp * lowHpThreshold
    const isShielded = this.hero.shield > 0

    // Base Lv.1 Hero stats (grounded progression)
    const baseHp = 340 + (this.level - 1) * 26
    const baseAtk = 26 + (this.level - 1) * 4.5
    const baseDef = 10 + (this.level - 1) * 2

    // Multipliers & Trade-off Cons
    const core = this.coreTalent
    const P = (id) => this._passiveOn(id)
    let atkMult = 1 + (this.guildBuffLevels.atkAura || 0) * 0.04
    if (core === 'glass_cannon') atkMult *= CORE_TUNING.glassCannonDmg // 玻璃大砲: +35% damage ...
    if (core === 'lone_wolf') atkMult *= CORE_TUNING.loneWolfDmg // 孤狼: +25% damage (no summon skills)
    atkMult *= 1 + this._getBlessingStacks('atk_surge') * 0.14
    if (this._hasCombatElixir('elixir_fury')) atkMult *= 1.22

    let combatAtkBonus = 1.0
    if (this._isHeroInSanctuary()) {
      const sz = this.zones.find((z) => z.kind === 'sanctuary' && dist(this.hero.x, this.hero.y, z.x, z.y) <= z.radius)
      combatAtkBonus += SKILL_TUNING.sanctuaryAtk * (sz?._powerMult || 1)
    }
    if (this._bloodFuryTimer > 0) combatAtkBonus += SKILL_TUNING.bloodFuryAtk * (this._bloodFuryPowerMult || 1)
    if (this._furyShrineTimer > 0) combatAtkBonus += 0.4
    if (this._chronoUltBuffTimer > 0) combatAtkBonus += 0.2 // 時潮覺醒 III: 終極技後 4s +20% 全傷害
    const atk = Math.max(1, Math.round((baseAtk + eqAtk) * atkMult * combatAtkBonus))

    let hpMult = 1 + this._getBlessingStacks('vital_aegis') * 0.18
    if (core === 'glass_cannon') hpMult *= CORE_TUNING.glassCannonHp // ... -30% max HP
    if (storm2) hpMult *= r1 ? 0.96 : 0.92 // Storm 2pc Con: -8% maxHp (halved at Resonance I)
    if (eclipse2) hpMult *= r1 ? 0.96 : 0.92 // Eclipse 2pc Con: -8% maxHp (halved at Resonance I)
    if (bastion2) hpMult *= 1.22 // Bastion 2pc Pro: +22% maxHp
    if (this._hasCombatElixir('elixir_bastion')) hpMult *= 1.25
    const maxHp = Math.max(100, Math.round((baseHp + eqHp) * hpMult))

    let defMult = 1.0
    if (storm4 && !r3) defMult *= 0.85 // Storm 4pc Con: -15% DEF (removed at Awakening III)
    if (frost4 && !r3) defMult *= 0.9 // Frost 4pc Con: -10% DEF (removed at Awakening III)
    if (titan2 && r1) defMult *= 1.15 // Titan Resonance I: +15% DEF
    if (this._bloodFuryTimer > 0) defMult *= 0.75 // Blood Fury Con: -25% DEF
    if (this._hasCombatElixir('elixir_bastion')) defMult *= 1.25
    const def = Math.max(0, Math.round((baseDef + eqDef) * defMult))

    // Crit Chance: capped at 75% unless temporary Perfect Dodge / Dash Master buff pushes higher!
    const critArrayLvl = this.guildBuffLevels.critArray || 0
    const critStormStacks = this._getBlessingStacks('crit_storm')
    const anomalyCrit = this.anomalyId === 'crit_festival' ? 12 : 0
    const staticCrit = clamp(
      8 + eqCrit + critArrayLvl * 1.5 + critStormStacks * 6 + anomalyCrit,
      5,
      75
    )
    const tempCrit = (this._critBuffTimer > 0 ? 35 : 0) + (this._dashCritTimer > 0 ? 25 : 0)
    const noCrit = core === 'night_watch' // 守夜人: cannot crit
    const naturalCrit = clamp(staticCrit + tempCrit, 5, 100)
    const critChance = noCrit ? 0 : naturalCrit

    const anomalyCritMult = this.anomalyId === 'crit_festival' ? 0.25 : 0
    const rawCritMult =
      1.55 +
      critArrayLvl * 0.05 +
      critStormStacks * 0.18 +
      anomalyCritMult +
      (this._hasCombatElixir('elixir_fury') ? 0.25 : 0) +
      (this._bloodFuryTimer > 0 ? SKILL_TUNING.bloodFuryCritDmg * (this._bloodFuryPowerMult || 1) : 0) -
      (bastion4 && !r3 ? 0.18 : 0) // Bastion 4pc Con: -18% critMult (removed at Awakening III)
    const critMult = Number(Math.max(1.2, rawCritMult).toFixed(2))

    const cdAccelStacks = this._getBlessingStacks('cd_accel')
    const shrineHaste = this._furyShrineTimer > 0 ? 40 : 0
    const setHaste =
      (fleet2 ? 12 : 0) +
      (fleet4 && r2 ? 6 : 0) +
      (chrono2 ? 18 + (r1 ? 10 : 0) : 0)
    const haste = Math.min(120, Math.round(eqHaste + setHaste + cdAccelStacks * 18 + shrineHaste))

    // Secondary Build Modifiers
    let shieldMult = 1 + this._getBlessingStacks('vital_aegis') * 0.28
    if (blood2) shieldMult *= r1 ? 0.875 : 0.75 // Blood 2pc Con: -25% shieldMult (halved at Resonance I)
    if (chrono4 && !r3) shieldMult *= 0.85 // Chrono 4pc Con: -15% shieldMult (removed at Awakening III)
    if (bastion2) shieldMult *= r1 ? 1.45 : 1.3 // Bastion 2pc Pro: +30% (+45% at Resonance I)
    if (this._hasCombatElixir('elixir_bastion')) shieldMult *= 1.3

    let moveSpeedMult = 1.0
    if (storm4) moveSpeedMult *= 1.15 // Storm 4pc Pro: +15% speed
    if (bastion2) moveSpeedMult *= r1 ? 0.96 : 0.92 // Bastion 2pc Con: -8% speed (halved at Resonance I)
    if (titan2) moveSpeedMult *= r1 ? 0.97 : 0.94 // Titan 2pc Con: -6% speed (halved at Resonance I)
    if (this._flameThornsTimer > 0 && this._thornsLegacy && isShielded) moveSpeedMult *= 0.88 // Legacy Flame Thorns Con
    if (this._swiftGuardTimer > 0) moveSpeedMult *= 1 + (this._swiftGuardBonus || DUAL_RUNE_TUNING.swiftGuardMoveBonus)
    if (this.hero.speedBoostTimer > 0) moveSpeedMult *= 1.16
    if (this.hero.whirlTimer > 0) moveSpeedMult *= 0.8 // 旋刃風暴: -20% move speed while spinning
    if (this._chargeState) moveSpeedMult *= MANUAL_TECH_TUNING.chargeMoveSpeedMult // v6 phase D: slower while charging
    if (this._decoyHasteTimer > 0) moveSpeedMult *= 1.3 // 相位分身: +30% for 1.5 s
    if (this.anomalyId === 'hyper_gravity') moveSpeedMult *= 1.2
    if (this._heroInBog && this._hazardDef?.kind === 'bog') moveSpeedMult *= this._hazardDef.slow // 孢子沼澤

    let dmgTakenMult = 1.0
    if (blood4 && !r3) dmgTakenMult *= 1.12 // Blood 4pc Con: +12% dmg taken (removed at Awakening III)
    if (eclipse4 && !r3) dmgTakenMult *= 1.1 // Eclipse 4pc Con: +10% dmg taken (removed at Awakening III)
    if (bastion4 && r2 && isShielded) dmgTakenMult *= 0.9 // Bastion Resonance II: -10% dmg taken while shielded
    if (this._shadowVulnTimer > 0) dmgTakenMult *= 1.15 // Shadow Pierce Con: +15% dmg taken for 2s

    let lifestealPct = 0
    if (blood2) lifestealPct += 0.05 + (blood4 && r2 ? 0.03 : 0)
    if (this._hasAspect('lifesteal')) lifestealPct += 0.05
    if (this._bloodFuryTimer > 0) lifestealPct += SKILL_TUNING.bloodFuryLifesteal * (this._bloodFuryPowerMult || 1)

    const skillDmgMult =
      (1 + (storm2 ? 0.1 : 0) + (storm4 && r3 ? 0.12 : 0)) *
      (chrono2 ? (r1 ? 0.97 : 0.94) : 1) *
      (P('commander') ? PASSIVE_TUNING.commanderSkillDmg : 1)
    const basicDmgMult = (fleet2 ? (r1 ? 0.925 : 0.85) : 1.0) * (frost2 ? (r1 ? 0.95 : 0.9) : 1.0)
    const skill1DmgMult = fleet4 && !r3 ? 0.85 : 1.0 // Fleet 4pc Con: -15% skill 1 dmg (removed at Awakening III)
    const shareMult = this._shareSummonTimer > 0 ? 1 + (this._shareSummonBonus || DUAL_RUNE_TUNING.shareSummonBonus) : 1.0
    const summonDmgMult = (fleet2 ? 1.32 + (fleet4 && r2 ? 0.22 : 0) : 1.0) * (1 + this._getBlessingStacks('sentinel_fleet') * 0.22) * shareMult
    const summonCapBonus = (fleet4 ? 1 + (r3 ? 1 : 0) : 0) + this._getBlessingStacks('sentinel_fleet') + (P('commander') ? PASSIVE_TUNING.commanderSummonBonus : 0)
    const summonDurMult = fleet2 && r1 ? 1.2 : 1.0
    const lowHpDmgMult = 1.0
    const staggerMult =
      (1 +
        this._getBlessingStacks('shatter_breaker') * 0.35 +
        (bastion4 ? 0.45 + (r3 ? 0.3 : 0) : 0) +
        (titan2 ? 0.3 : 0)) *
      (core === 'night_watch' ? CORE_TUNING.nightWatchStagger : 1)
    const bastionThornsActive = false // v6: Bastion 4pc no longer has a thorns pulse
    // v6/v7 status & reaction modifiers
    const burnCapBonus = (blood2 ? 2 : 0) + this._getBlessingStacks('ember_core') * 2 + (P('ember') ? PASSIVE_TUNING.emberBurnCap : 0)
    const affinityStatusMult = core === 'elemental_affinity' ? CORE_TUNING.affinityStatusDmgMult : 1
    const burnDmgMult = affinityStatusMult * (blood2 && r1 ? 1.25 : 1.0)
    const dischargeDmgMult = (storm2 ? 1.4 + (r1 ? 0.25 : 0) : 1.0) * affinityStatusMult
    const dischargeCrit = this._getBlessingStacks('storm_conduit') > 0
    const chillStackBonus = this._getBlessingStacks('deep_freeze') + (frost2 ? 1 : 0)
    const reactionDmgMult = (1 + this._getBlessingStacks('chain_catalyst') * 0.25) * affinityStatusMult
    const bloodReactionMult = blood4 && isLowHp ? (r3 ? 1.9 : 1.6) : 1.0
    const stormOverloadOnCrit = storm4
    const stormOverloadResBonus = storm4 && r2 ? 6 : 0
    const stormExtraTargets = storm4 && r2 ? 1 : 0
    const stormShockedCritBonus = storm4 && r3 ? 12 : 0
    const bloodCritHealPct = blood4 && r3 ? 0.02 : 0
    const bastionChillOnDefense = bastion4
    const bastionChillStacks = bastion4 && r2 ? 3 : 2
    const bastionBreakShieldPct = bastion4 && r3 ? 0.12 : 0
    const fleetStatusShare = fleet4
    const fleetSummonCritBonus = fleet4 && r3 ? 15 : 0
    const frostShatterMult = frost2 ? 1.35 + (r1 ? 0.2 : 0) : 1.0
    const frostVsChilledDmgMult = frost4 ? 1.22 : 1.0
    const frostShatterStaggerBonus = frost4 && r2 ? 18 : 0
    const frostFrozenCritMultBonus = frost4 && r2 ? 0.25 : 0
    const eclipseMarkCritBonus = eclipse2 ? 12 : 0
    const eclipseMarkCritMultBonus = eclipse2 ? 0.22 : 0
    const eclipseExecuteDmgMult = eclipse4 ? 1.25 : 1.0
    const eclipseCritAppliesMark = eclipse4 && r2
    const eclipseFullChainCritMultBonus = eclipse4 && r3 ? 0.3 : 0
    const chainDmgPerStackBonus = eclipse4 ? 0.04 : 0
    const titanFullChargeDmgMult = titan4 ? 1.28 : 1.0
    const titanCdPenaltyMult = titan4 && !r3 ? 1.08 : 1.0
    const titanFullChargeStaggerBonus = titan4 && r2 ? 20 : 0
    const titanParryDmgMult = titan4 && r2 ? 1.35 : 1.0
    const titanFullChargeAwaken = titan4 && r3
    const chronoCancelCdRefund = chrono4 ? 0.8 : 0
    const chronoSpellSupportCdMult = chrono4 ? 0.88 : 1.0
    const chronoCastRefundChance = chrono4 && r2 ? 0.25 : 0
    const chronoUltCdMult = chrono4 && r3 ? 0.8 : 1.0
    const chronoUltBuffOnCast = chrono4 && r3
    // v6 wave 2 passives / core talents (CP deliberately ignores the AFK-only damage bonus: idle.js models it)
    const markDuration = (P('brand') ? PASSIVE_TUNING.brandMarkDuration : STATUS_DEFS.mark.duration) + (eclipse2 && r1 ? 3 : 0)
    const chillFreezeAt = Math.min(
      P('permafrost') ? PASSIVE_TUNING.permafrostFreezeAt : STATUS_DEFS.chill.maxStacks,
      frost4 && r3 ? 4 : STATUS_DEFS.chill.maxStacks
    )
    const chillFreezeMult = (P('permafrost') ? PASSIVE_TUNING.permafrostFreezeMult : 1) * (frost4 ? 1.35 : 1)
    const conductorExtra = P('conductor') ? PASSIVE_TUNING.conductorExtraTargets : 0
    const afkDmgMult = P('automation') ? PASSIVE_TUNING.automationDmg : 1
    const plainDmgMult = core === 'elemental_affinity' ? CORE_TUNING.affinityPlainDmg : 1
    const extraStatusStacks = core === 'elemental_affinity' ? CORE_TUNING.affinityExtraStacks : 0
    const statusedTargetDmgMult = core === 'elemental_affinity' ? CORE_TUNING.affinityStatusedTargetDmg : 1
    const downTimeMult = core === 'night_watch' ? CORE_TUNING.nightWatchDownTime : 1
    const downedDmgMult = (core === 'night_watch' ? CORE_TUNING.nightWatchDownedDmg : 1) * (titan4 ? 1.25 : 1)
    // phase D + gear v7: chain cap & charge time multiplier
    const chainMaxStacks =
      MANUAL_TECH_TUNING.chainBaseCap +
      (P('chain_master') ? PASSIVE_TUNING.chainMasterCap - MANUAL_TECH_TUNING.chainBaseCap : 0) +
      (eclipse4 && r2 ? 1 : 0)
    const chargeTimeMult = (P('focus') ? PASSIVE_TUNING.focusChargeTime : 1) * (titan2 ? 0.8 : 1)

    const statCp = Math.round(atk * 3.4 + maxHp * 0.42 + def * 3.0 + (noCrit ? naturalCrit : critChance) * 14 + haste * 10 + (critMult - 1) * 120)
    // gear v7.1: active sets add their calibrated value on top of stat CP (see SET_CP_VALUE)
    const setCp = this._rawCpOnly
      ? { total: 0, parts: [] }
      : getSetCpBonus(setCounts, resTier, (needs) => this._loadoutCanTrigger(needs, { bastion4 }))
    const cp = Math.round(statCp * (1 + setCp.total))

    const cutoff = this.time - 5.0
    this._dpsSamples = this._dpsSamples.filter((s) => s.t >= cutoff)
    const dmgSum = this._dpsSamples.reduce((acc, s) => acc + s.dmg, 0)
    const dps = Math.round(dmgSum / 5)

    return {
      cp,
      statCp,
      setCpBonus: Number(setCp.total.toFixed(3)),
      setCpParts: setCp.parts.map((p) => ({ ...p, value: Number(p.value.toFixed(3)) })),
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
      burnCapBonus,
      burnDmgMult,
      dischargeDmgMult,
      dischargeCrit,
      chillStackBonus,
      reactionDmgMult,
      bloodReactionMult,
      stormOverloadOnCrit,
      stormOverloadResBonus,
      stormExtraTargets,
      stormShockedCritBonus,
      bloodCritHealPct,
      bastionChillOnDefense,
      bastionChillStacks,
      bastionBreakShieldPct,
      fleetStatusShare,
      fleetSummonCritBonus,
      frostShatterMult,
      frostVsChilledDmgMult,
      frostShatterStaggerBonus,
      frostFrozenCritMultBonus,
      eclipseMarkCritBonus,
      eclipseMarkCritMultBonus,
      eclipseExecuteDmgMult,
      eclipseCritAppliesMark,
      eclipseFullChainCritMultBonus,
      chainDmgPerStackBonus,
      titanFullChargeDmgMult,
      titanCdPenaltyMult,
      titanFullChargeStaggerBonus,
      titanParryDmgMult,
      titanFullChargeAwaken,
      chronoCancelCdRefund,
      chronoSpellSupportCdMult,
      chronoCastRefundChance,
      chronoUltCdMult,
      chronoUltBuffOnCast,
      totalSlotEnhance,
      setResonanceTier: resTier,
      markDuration,
      chillFreezeAt,
      chillFreezeMult,
      conductorExtra,
      afkDmgMult,
      plainDmgMult,
      extraStatusStacks,
      statusedTargetDmgMult,
      downTimeMult,
      downedDmgMult,
      noCrit,
      chainMaxStacks,
      chargeTimeMult,
      executioner: P('executioner'),
      ember: P('ember'),
      brand: P('brand'),
      rejuvenate: P('rejuvenate'),
      shieldConvert: P('shield_convert'),
      undying: P('undying'),
      perfectionist: P('perfectionist'),
      conductor: P('conductor'),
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
    this.decoys = []
    this.vfx = []
    this.particles = []
    this.afterimages = []
    this._ultStrikes = []
    this._delayedEvents = []
    this._vortexPull = null
    this.targetId = null
    this.moveMarker = null
    this.lootFeed = []
    this.hazards = []
    this._hazardDef = null
    this._heroInBog = false
    this._hazardAnnouncedZone = null
    this._bannerQueue = []
    this._hitStopTimer = 0
    this._autoTelegraphTime = 0
    this._bossFightTime = 0
  }

  _clearTempCombatTimers() {
    this._critBuffTimer = 0
    this._dashCritTimer = 0
    this._flameThornsTimer = 0
    this._flameThornsTick = 0
    this._thornsLegacy = false
    this._swiftGuardTimer = 0
    this._swiftGuardBonus = 0
    this._burstGuardPending = null
    this._shareSummonTimer = 0
    this._shareSummonBonus = 0
    this._bloodFuryPowerMult = 1
    this._healHotTimer = 0
    this._healHotTick = 0
    this._healHotAmt = 0
    this._castResonancePending = null
    this._chronoTimer = 0
    this._bloodFuryTimer = 0
    this._furyShrineTimer = 0
    this._shadowVulnTimer = 0
    this._decoyHasteTimer = 0
    this._perfectTimer = 0
    this._undyingCd = 0
    this.hero.whirlTimer = 0
    this.hero.parryTimer = 0
    this._whirlVfx = null
    this._parryVfx = null
    this._parryState = null
    this._basicAtkTimer = 0
    this._basicAtkCount = 0
    this._meteorRainTimer = 4.0
    this._autoSkillTimer = 0.35
    this._survivalSpawnTimer = 0
    this._reviveTimer = 0
    this.combo = 0
    this._comboTimer = 0
    // v6 phase D: reset manual tech timers
    this._chainStacks = 0
    this._chainTimer = 0
    this._chainWindow = 0
    this._chainLastType = null
    this._chargeState = null
    this._skillRecoveryTimer = 0
    this._cancelableSkillId = null
    this._cancelFlashTimer = 0
    this._whirlFirstTickStagger = 0
    this._chronoUltBuffTimer = 0
    this._eclipseMarkCd = 0
    this.hero.chargeRatio = 0
    this.hero.chargeFull = false
    this.hero.chargeColor = null
  }

  _resetHeroForScene(fullHeal = true) {
    this.hero.x = 50
    this.hero.y = 56
    this.camera.x = this.camera.y = 50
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
    for (const id of Object.keys(this.skillCooldowns)) this.skillCooldowns[id] = 0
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


    soundEngine.setTheme?.('hub')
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
    this._autoApplyPreset('explore') // the preset marked 探索區自動套用
    if (this.onboarding && !this.onboarding.enteredExplore) {
      this.onboarding.enteredExplore = true
    }
    this.scene = 'combat'
    this.stageModeId = 'explore'
    this.activeZoneId = zone.id
    this.activeTrialId = null
    this.zoneThemeIndex = zone.themeIndex
    soundEngine.setTheme?.(getZoneTheme(this.zoneThemeIndex).id)
    this.riftDepth = zone.dropTier
    this.anomalyId = 'none'
    const prog = this.zoneProgress[zone.id] || { unlocked: true, cleared: false, clears: 0, wave: 1 }
    const resumeWave = Math.max(1, Math.floor(Number(prog.wave) || 1))
    this.zoneProgress[zone.id] = { ...prog, unlocked: true, wave: resumeWave }
    this.wave = resumeWave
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
    this._spawnExploreWave(resumeWave)
    this._startFarmSession(zone.id)
    this.afkZoneId = zone.id

    soundEngine.playLevelUp()
    this._saveState()
    return true
  }

  enterTower(floor = null, keepRunProgress = false) {
    soundEngine.unlock()
    const maxAllowed = this.highestTowerFloor + 1
    const requested = floor == null ? maxAllowed : Math.floor(Number(floor) || maxAllowed)
    const targetFloor = clamp(requested, 1, maxAllowed)

    if (!keepRunProgress) this._autoApplyPreset('combat') // climbing within a run keeps the loadout
    this.scene = 'combat'
    this.stageModeId = 'tower'
    this.farmSession = null
    this.towerFloor = targetFloor
    this.activeZoneId = null
    this.activeTrialId = null
    this.riftDepth = targetFloor
    this.zoneThemeIndex = (Math.floor((targetFloor - 1) / 3) % 4) + 1
    soundEngine.setTheme?.(getZoneTheme(this.zoneThemeIndex).id)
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
    if (trial.entryGold) soundEngine.playCoin()
    this._autoApplyPreset('combat')

    const trialTier = this._getTrialTier()
    this._trialFailPending = false
    this.scene = 'combat'
    this.stageModeId = trial.id
    this.farmSession = null
    this.activeTrialId = trial.id
    this.activeZoneId = null
    this.riftDepth = trialTier
    if (trial.id !== 'eclipse') {
      this.zoneThemeIndex = trial.id === 'survival' ? 2 : trial.id === 'treasure' ? 4 : 3
      soundEngine.setTheme?.(getZoneTheme(this.zoneThemeIndex).id)
    }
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

    // The free practice challenge never spends a prepared elixir.
    if (trial.id === 'eclipse') this.combatElixirs = []
    else this._consumeActiveElixirsForCombat(false)
    this._clearCombatEntities()
    this._clearTempCombatTimers()
    this._resetHeroForScene(true)
    if (trial.id !== 'eclipse') this._spawnStageShrines()

    if (trial.id === 'eclipse') {
      this.maxWave = 3
      this.eclipseDodges = 0
      this._spawnEclipseWave()
    } else if (trial.id === 'survival') {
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

  _eclipsePaused() {
    return this.stageModeId === 'eclipse' && this.waveState !== 'combat'
  }

  _spawnEclipseWave() {
    const final = this.wave === this.maxWave
    this.eclipseRain = 2.4
    this.zoneThemeIndex = this.wave
    soundEngine.setTheme?.(getZoneTheme(this.zoneThemeIndex).id)
    soundEngine.setBossIntensity(final)
    this.waveState = 'combat'
    const opts = { scaleMode: 'tower', floor: this.riftDepth, atkMult: 1.05, hpMult: [2.6, 3.3, 4.4][this.wave - 1] }
    if (final) {
      const boss = this._spawnMob('boss', 68, 42, { ...opts, forcedBossId: 'devourer' })
      this.mobs.push(boss)
      this.targetId = boss.id
      soundEngine.playBossRoar()
    } else {
      const pack = this.wave === 1
        ? ['hound', 'crawler', 'hound', 'crawler']
        : ['charger', 'hound', 'archer', 'bomber', 'guardian']
      pack.forEach((kind, i) => this.mobs.push(this._spawnEdgeMob(kind, i, pack.length, opts)))
    }
    this._ensureValidTarget()
    const title = ['紫曜荒野', '蒼藍斷層', '緋紅噬星者'][this.wave - 1]
    this._setBanner(`星蝕突圍  ·  ${this.wave} / 3  ·  ${title}`, final ? '擊敗頭目與所有援軍' : '在攻擊預警內閃現，召喚星隕反擊', 2, true)
  }

  _updateEclipse(dt, aliveCount) {
    this.stageTimer = Math.max(0, this.stageTimer - dt)
    if (this._trialFailPending || this.hero.isDead || this.stageTimer <= 0) {
      this._failTrial('eclipse')
      return
    }
    if (aliveCount) {
      // The warning locks onto the current position. Move clear or dash through it.
      this.eclipseRain -= dt
      if (this.eclipseRain <= 0) {
        this.eclipseRain = 5 - this.wave * .5
        this.telegraphs.push({
          id: nextId('tel'), shape: 'circle', x: this.hero.x, y: this.hero.y,
          radius: 9 + this.wave, duration: 1.15, elapsed: 0, color: '#ff4974',
          _kind: 'meteor', _dmg: Math.round(this.hero.maxHp * .22), eclipse: true,
        })
      }
      return
    }

    // Settle the last hit and boss chest before clearing the arena or opening the draft.
    for (const chest of [...this.chests]) this._openChest(chest)
    for (const drop of this.lootDrops.splice(0)) this._collectLoot(drop)
    this.cancelSkillCharge()
    this.telegraphs = []
    this.projectiles = []
    this._vortexPull = null
    if (this.wave < this.maxWave) {
      this.waveState = 'draft'
      const pool = ['meteor_rain', 'dash_master', 'crit_storm', 'sword_aura', 'ult_overcharge',
        'shatter_breaker', 'vital_aegis', 'cd_accel']
      this.pendingBlessings = shuffleCopy(BLESSINGS.filter(b => pool.includes(b.id) && !this.blessings[b.id])).slice(0, 3)
      soundEngine.playBlessing()
      return
    }

    this.waveState = 'cleared'
    const elapsed = Number((ECLIPSE_TRIAL.duration - this.stageTimer).toFixed(1))
    const score = 1000 + Math.round(this.stageTimer * 20) + Math.min(5, this.eclipseDodges) * 100
    const record = score > (this.statsTotals.eclipseBest || 0)
    if (record) this.statsTotals.eclipseBest = score
    const gold = 500 + this.riftDepth * 100
    const crystals = 60 + this.riftDepth * 10
    this.gold += gold
    this.crystals += crystals
    this.lastClearSummary = { mode: 'eclipse', kills: this.stageKills, gold, crystals,
      failed: false, elapsed, score, record, dodges: this.eclipseDodges }
    soundEngine.setBossIntensity(false)
    soundEngine.playLevelUp()
    this._saveState()
  }

  chooseEclipseSeal(id) {
    if (this.stageModeId !== 'eclipse' || this.waveState !== 'draft') return false
    const seal = this.pendingBlessings.find(b => b.id === id)
    if (!seal) return false
    this.blessings[id] = 1
    this.pendingBlessings = []
    this.wave++
    this._clearCombatEntities()
    this._clearTempCombatTimers()
    this._resetHeroForScene(false)
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + Math.round(this.hero.maxHp * .25))
    this.hero.iFrames = .8
    this._spawnEclipseWave()
    soundEngine.playBlessing()
    this._notify(`星印生效 · ${seal.name}`, seal.color)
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
      if (x !== null && this.scene === 'combat') {
        if (def.kind === 'common') {
          this._pushLootFeed('', def.color, null, { kind: `mat:${id}`, amount: qty, unit: `${def.icon} ${def.name} +` })
        } else {
          this._pushLootFeed(`${def.icon} ${def.name} +${qty}`, def.color, def.kind === 'trophy' ? 'legendary' : 'epic')
        }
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

  _getProgressDropTier() {
    const towerTier = Math.max(1, Math.floor(this.highestTowerFloor / 2) + 1)
    const cleared = this._highestClearedZone()
    return Math.max(towerTier, cleared ? cleared.dropTier : 1)
  }

  _getTrialTier() {
    const cleared = this._highestClearedZone()
    const zoneEquiv = cleared ? Math.max(1, cleared.dropTier * 2 - 1) : 1
    return Math.max(1, this.highestTowerFloor + 1, zoneEquiv)
  }

  _isDevCommandsAllowed() {
    if (typeof window === 'undefined') return true
    try {
      return Boolean(import.meta.env?.DEV)
    } catch {
      return false
    }
  }

  // Never salvages locked items, mythic/protected rewards, or something that upgrades CP / slot power.
  _storeItemOrSalvage(item, { protectRare = false } = {}) {
    if (!item) return { stored: false, salvaged: false, crystals: 0 }
    if (this.inventory.length < this.maxInventory) {
      this.inventory.unshift(item)
      this._bagRev += 1
      return { stored: true, salvaged: false, crystals: 0 }
    }
    const isUpgrade = (it) => {
      const eq = this.equipment[it.slot]
      if (!eq || getItemPower(it) > getItemPower(eq)) return true
      // Also check full set-aware CP gain if the item carries a set
      if (it.setId && typeof this._evalEquipmentDelta === 'function') {
        try {
          if (this._evalEquipmentDelta(it) > 0) return true
        } catch {}
      }
      return false
    }
    const isProtected = Boolean(protectRare) || item.rarity === 'mythic'
    if (!isProtected && !isUpgrade(item)) {
      const c = this._getItemSalvageCrystals(item)
      this.crystals += c
      return { stored: false, salvaged: true, crystals: c }
    }
    let worstIdx = -1
    let worstScore = Infinity
    this.inventory.forEach((it, idx) => {
      if (!it || it.locked || it.rarity === 'mythic' || isUpgrade(it)) return
      const score = (RARITIES[it.rarity]?.rank || 1) * 100000 + getItemPower(it)
      if (score < worstScore) {
        worstScore = score
        worstIdx = idx
      }
    })
    if (worstIdx < 0) {
      // Protected / Mythic rewards temporarily overflow bag rather than silently vanishing!
      if (isProtected) {
        this.inventory.unshift(item)
        this._bagRev += 1
        this._notify(`⚠ 背包已滿，已暫時保留高價值戰利品【${item.name}】，請儘快清理背包`, '#ffd670')
        return { stored: true, salvaged: false, crystals: 0, overflowed: true }
      }
      // Bag is full of locked items / upgrades: keep the bag as is.
      const c = this._getItemSalvageCrystals(item)
      this.crystals += c
      return { stored: false, salvaged: true, crystals: c }
    }
    const [removed] = this.inventory.splice(worstIdx, 1)
    const c = this._getItemSalvageCrystals(removed)
    this.crystals += c
    this.inventory.unshift(item)
    this._bagRev += 1
    return { stored: true, salvaged: true, crystals: c, removed }
  }

  _evalEquipmentDelta(item) {
    if (!item || !item.slot) return 0
    const curCp = this._computeStats().cp
    const prev = this.equipment[item.slot]
    this.equipment[item.slot] = item
    const nextCp = this._computeStats().cp
    this.equipment[item.slot] = prev
    return nextCp - curCp
  }

  // { resist: [{status,label,desc}], weak: [{status,label,desc}] } for a boss affinity id (or empty lists)
  getBossAffinity(affinityId) {
    const a = BOSS_AFFINITIES[affinityId]
    if (!a) return { resist: [], weak: [] }
    return { resist: a.resist.map((r) => ({ ...r })), weak: a.weak.map((w) => ({ ...w })) }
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
      affinity: this.getBossAffinity(cfg.affinityId || zone.bossId),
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

    this._autoApplyPreset('combat') // the preset marked 討伐戰 / 高塔自動套用
    this.scene = 'combat'
    this.stageModeId = 'zone_boss'
    this.activeZoneId = zone.id
    this.activeTrialId = null
    this.zoneThemeIndex = zone.themeIndex
    soundEngine.setTheme?.(getZoneTheme(this.zoneThemeIndex).id)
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
      affinityId: cfg.affinityId || zone.bossId,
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
      3.4,
      true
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

    // v7: zone boss trophy drops uniformly across all 8 sets at zone.dropTier + 1 legendary quality
    const trophyItem = generateItem(zone.dropTier + 1, 'legendary', null, 0.1, null)
    this._storeItemOrSalvage(trophyItem, { protectRare: true })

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

    const campaignCleared = firstClear && zone.id === 'frontier_emerald'
    const runeDrop = this._rollEffectRune(zone.id)

    this.lastClearSummary = {
      mode: 'zone_boss',
      zoneId: zone.id,
      firstClear,
      campaignCleared,
      failed: false,
      gold,
      crystals,
      cores: 0,
      kills: this.stageKills,
      materials: mats,
      trophyItem,
      unlockedZoneId,
      runeDrop,
    }

    soundEngine.playLevelUp()
    soundEngine.playBlessing()
    const trophyDef = MATERIALS[zone.trophyMaterial]
    this._setBanner(
      `⚔ 區域討伐成功！`,
      `${trophyDef.icon} ${trophyDef.name} ×${mats[zone.trophyMaterial]} · +${gold}G · [傳說] ${trophyItem.name}`,
      4.6,
      true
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
    this._setBanner('討伐失敗｜英雄倒下', '討伐印記已消耗・撤回據點強化後再次挑戰', 4.5, true)
    this._notify('區域討伐失敗，請撤回據點強化裝備後再挑戰！', '#ff5f7a')
    this._saveState()
  }

  _failTrial(modeId) {
    this._trialFailPending = false
    for (const m of this.mobs) m.alive = false
    this.telegraphs = []
    this.projectiles = []
    this._vortexPull = null
    this.waveState = 'failed'
    soundEngine.setBossIntensity(false)
    const trialDef = TRIAL_MODES.find((t) => t.id === modeId)
    this.lastClearSummary = {
      mode: modeId,
      failed: true,
      gold: 0,
      crystals: 0,
      cores: 0,
      kills: this.stageKills,
    }
    const label = trialDef ? trialDef.name : '限時試煉'
    const reason = this.hero.isDead ? '星穹核心受損' : '時間耗盡'
    this._setBanner(`${label}失敗｜${reason}`, (this.hero.isDead && this.lastDeath?.tip) || '請撤回據點強化裝備與流派後再次挑戰！', 4.5, true)
    this._notify(`${label}挑戰失敗！`, '#ff5f7a')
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
    // AFK passives (自動化協議 / 拾荒者 / 節能模式) count toward offline and background income
    const afk = afkPassiveEffects(this.passives, this.coreTalent)
    const rate = estimateFarmRate({ cp: stats.cp, level: this.level, zone, lootMult: 1, lootLevel, killMult: afk.killMult, matMult: afk.matMult })
    const capped = Math.min(seconds, afk.capSeconds)
    const effective = effectiveOfflineSeconds(capped, { applyReduction, capSeconds: afk.capSeconds })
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

  // ---------- zone field mechanics (ZONE_HAZARDS, explore only) ----------

  // Lays out this wave's hazards for the zone (bogs / vents / pods move each wave; the fault is a timer).
  _setupHazards(zone) {
    this.hazards = []
    this._heroInBog = false
    const H = zone ? ZONE_HAZARDS[zone.id] : null
    this._hazardDef = H || null
    if (!H) return
    // hero damage scales like the zone's mobs at this wave (hound reference attack)
    this._hazardAtk = this._spawnMob('hound', 50, 50, { scaleMode: 'explore' })._baseAtk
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

  _inBog(x, y) {
    for (const hz of this.hazards) if (hz.kind === 'bog' && dist(x, y, hz.x, hz.y) <= hz.radius) return true
    return false
  }

  _updateHazards(dt) {
    const H = this._hazardDef
    if (!H || this.scene !== 'combat' || this.stageModeId !== 'explore') {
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
  _spawnFaultLine(H, dmg) {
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
  _hazardHitMobs(t) {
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
  _rollWaveEvent(zone, waveNum = this.wave) {
    const list = Array.isArray(zone?.waveEvents) ? zone.waveEvents : []
    if (this._forceWaveEvent === false || list.length === 0) return null
    if (typeof this._forceWaveEvent === 'string') return EXPLORE_WAVE_EVENTS[this._forceWaveEvent] || null
    if (waveNum < WAVE_EVENT_TUNING.minWave || Math.random() >= WAVE_EVENT_TUNING.chance) return null
    return EXPLORE_WAVE_EVENTS[list[Math.floor(Math.random() * list.length)]] || null
  }

  // Level design: the wave-clear banner previews the next wave (event rolled now and kept for
  // the spawn, elite wave, next unclaimed milestone) so the player can prepare.
  _waveClearPreview() {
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
  _checkWaveMilestones() {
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

  _updateSporeNest(mob, dt) {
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
  _resolveBomberBlast(t, owner) {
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

  // One banner at a time. Urgent banners (death, boss intro, phase shift, results) replace the
  // current one; others wait in a short queue (stale entries are dropped).
  _setBanner(title, sub = '', duration = 2.4, urgent = false) {
    if (this._bannerTimer > 0 && this.bannerText === title) {
      this.bannerSub = sub
      this._bannerTimer = Math.max(this._bannerTimer, duration)
      return
    }
    if (urgent || this._bannerTimer <= 0 || !this.bannerText) {
      this.bannerText = title
      this.bannerSub = sub
      this._bannerTimer = duration
      if (urgent) this._bannerQueue = []
      return
    }
    this._bannerQueue = this._bannerQueue.filter((b) => b.title !== title)
    this._bannerQueue.push({ title, sub, duration, queuedAt: this.time })
    if (this._bannerQueue.length > 2) this._bannerQueue.shift()
  }

  _advanceBannerQueue() {
    while (this._bannerQueue.length > 0) {
      const next = this._bannerQueue.shift()
      if (this.time - next.queuedAt > 4) continue
      this.bannerText = next.title
      this.bannerSub = next.sub
      this._bannerTimer = next.duration
      return
    }
    this.bannerText = ''
    this.bannerSub = ''
  }

  _hitStop(seconds = MOB_ATTACKS.hitStop) {
    this._hitStopTimer = Math.max(this._hitStopTimer, seconds)
  }

  // Loot pickups go to a side feed instead of floating text. Repeated gold / crystal /
  // common-material pickups within 1.5 s merge into one line.
  _pushLootFeed(text, color = '#ffd670', rarity = null, { kind = 'item', amount = 0, unit = '' } = {}) {
    // merge with any recent line of the same currency (not just the top one), so alternating
    // gold / crystal pickups don't flood the feed; the merged line moves back to the top
    if (kind !== 'item') {
      const idx = this.lootFeed.findIndex((e, i) => i < 4 && e.kind === kind && e.unit === unit && this.time - e.time < 3)
      if (idx >= 0) {
        const e = this.lootFeed[idx]
        e.amount += amount
        e.text = `${unit}${e.amount}`
        e.time = this.time
        e.ttl = LOOT_FEED_TTL
        e.bump = (e.bump || 0) + 1
        if (idx > 0) {
          this.lootFeed.splice(idx, 1)
          this.lootFeed.unshift(e)
        }
        return
      }
    }
    this.lootFeed.unshift({
      id: nextId('feed'),
      text: kind === 'item' ? text : `${unit}${amount}`,
      color,
      rarity,
      kind,
      amount,
      unit,
      time: this.time,
      ttl: LOOT_FEED_TTL,
    })
    if (this.lootFeed.length > MAX_LOOT_FEED) this.lootFeed.length = MAX_LOOT_FEED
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

    // v6 phase D: AFK AI focus_target rule override (no-op when balanced / no matching rule)
    if (this._autoActive() && this._autoPlayStyle !== 'expert' && this.aiStrategy?.rules?.length > 0) {
      const focusPref = this._getAiFocusPreference(existing || alive[0], alive)
      if (focusPref) {
        if (focusPref === 'nearest') {
          let best = alive[0]
          let bestD = dist(this.hero.x, this.hero.y, best.x, best.y)
          for (let i = 1; i < alive.length; i++) {
            const d = dist(this.hero.x, this.hero.y, alive[i].x, alive[i].y)
            if (d < bestD) {
              best = alive[i]
              bestD = d
            }
          }
          this.targetId = best.id
          return best
        }
        const matched = alive.filter((m) => this._mobMatchesTargetType(m, focusPref))
        if (matched.length > 0) {
          if (existing && this._mobMatchesTargetType(existing, focusPref)) return existing
          let best = matched[0]
          let bestD = dist(this.hero.x, this.hero.y, best.x, best.y)
          for (let i = 1; i < matched.length; i++) {
            const d = dist(this.hero.x, this.hero.y, matched[i].x, matched[i].y)
            if (d < bestD) {
              best = matched[i]
              bestD = d
            }
          }
          this.targetId = best.id
          return best
        }
      }
    }

    // Priority targets: wardens shield everything, spore nests keep hatching
    const warden = alive.find((m) => m.kind === 'warden') || alive.find((m) => m.kind === 'spore_nest')
    if (existing) {
      // Auto-battle switches to a priority target; manual keeps its target
      if (warden && existing.kind !== warden.kind && this._autoActive()) {
        this.targetId = warden.id
        return warden
      }
      return existing
    }
    if (warden) {
      this.targetId = warden.id
      return warden
    }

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

  // cat: 'dmg' | 'crit' | 'heal' | 'status' (loot goes to _pushLootFeed, never here)
  _spawnFloatingText(text, x, y, color = '#ffffff', size = 14, isCrit = false, isBanner = false, cat = null) {
    if (!this.settings.numbers && !isBanner) return
    // Default category: numbers are damage (crit if flagged); any other text is a status callout
    const category = cat || (isBanner || !/^[✦+\-]?\s?\d/.test(String(text)) ? 'status' : isCrit ? 'crit' : 'dmg')
    if (category === 'status') {
      const dup = this.floatingTexts.find(
        (ft) => ft.cat === 'status' && ft.baseText === text && ft.maxLife - ft.life < 0.6 && dist(ft.x, ft.y, x, y) < 9
      )
      if (dup) {
        dup.count = (dup.count || 1) + 1
        dup.text = `${text} ×${dup.count}`
        dup.life = dup.maxLife
        return
      }
    }
    // Damage numbers fan out instead of stacking: each fresh number near the same spot takes the
    // next slot of a small arc (alternating sides, stepping up), so bursts stay readable.
    let fx = x + (Math.random() - 0.5) * 2.2
    let fy = y
    if (category === 'dmg' || category === 'crit') {
      let crowd = 0
      for (const ft of this.floatingTexts) {
        if ((ft.cat === 'dmg' || ft.cat === 'crit') && ft.maxLife - ft.life < 0.35 && Math.abs(ft.x - x) < 2.5 && Math.abs(ft.y - y) < 4) crowd++
      }
      if (crowd > 0) {
        const side = crowd % 2 ? 1 : -1
        const step = Math.ceil(crowd / 2)
        fx = x + side * Math.min(6, 1.8 * step) + (Math.random() - 0.5) * 0.8
        fy = y - Math.min(5, 1.2 * step)
      }
    }
    this.floatingTexts.push({
      id: nextId('ft'),
      text,
      baseText: text,
      count: 1,
      cat: category,
      x: fx,
      y: fy,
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
    // v7: all explore zones drop all 8 gear sets evenly; higher zones drop higher Tier & rarity quality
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

  _dropMeteorAt(x, y, mult = 1.3, color = '#ff945e', radius = 12, burnStacks = 0) {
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
        this._damageMob(mob, mult, {
          isSkill: true,
          isProc: true,
          staggerDmg: 16,
          color,
          statuses: burnStacks > 0 ? { burn: burnStacks } : null,
        })
      }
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
      isUlt = false,
      srcX = null,
      srcY = null,
      statuses: applyStatuses = null, // { burn: 1, shock: 1, chill: 2, mark: 1 } applied after the hit
      isReaction = false, // reaction explosion: never discharges / applies statuses / chains
      isDischarge = false, // shock discharge: never discharges / applies statuses / chains
      sourceSkillId = null, // v6 phase C: owning skill id for effect runes (breaker / status / leech / feedback)
    } = {}
  ) {
    if (!mob || !mob.alive || this.scene !== 'combat') return 0
    if (mob.invulnTimer > 0) {
      this._spawnFloatingText('無敵', mob.x, mob.y - mob.radius - 2, '#c4bddb', 12, false, false, 'status')
      return 0
    }
    // 破綻反擊: the first hit on a dazed charger counts once per daze
    if (mob.kind === 'charger' && mob.staggeredTimer > 0 && !mob._punishCounted) {
      mob._punishCounted = true
      this._incrementQuest('punish_charger', 1)
      this._spawnFloatingText('破綻反擊！', mob.x, mob.y - mob.radius - 4, '#ffd36b', 14, true, false, 'status')
    }
    const stats = this._computeStats()
    const rankInfo = getComboRank(this.combo)
    const comboMult = 1 + rankInfo.bonusPct / 100
    const mods = this._getAffinityMods(mob)
    const markMult = mob.markTimer > 0 ? 1 + (mods.markDmgTaken ?? STATUS_RULES.markDmgTaken) : 1.0
    const meltMult = mob.meltTimer > 0 ? 1 + STATUS_RULES.melt.dmgTaken : 1.0
    const downed = this._isDowned(mob) // 處刑: broken / stunned / frozen targets always crit
    const hadShock = Boolean(mob.statuses && mob.statuses.shock)
    const shatterStacks = this._getBlessingStacks('shatter_breaker')
    const BA = MOB_ATTACKS.boss
    const stunMult = mob.brokenTimer > 0
      ? BA.brokenDmgTaken + shatterStacks * 0.25
      : mob.stunTimer > 0 ? 1.45 + shatterStacks * 0.25 : 1.0
    const executeMult = this._hasAspect('execute') && downed ? 1.38 : 1.0
    const staggeredMult = mob.staggeredTimer > 0 ? mob._staggerDmgMult || MOB_ATTACKS.hound.staggerDmgTaken : 1.0
    const ultBrokenMult = isUlt && mob.brokenTimer > 0 ? BA.brokenUltBonus : 1.0
    // Guardian frontal guard (dropped while stunned): hits from the guarded side are reduced
    let guardMult = 1.0
    let guarded = false
    if (mob.guardActive) {
      const sx = srcX ?? this.hero.x
      const sy = srcY ?? this.hero.y
      const ang = Math.atan2(sy - mob.y, sx - mob.x)
      if (Math.abs(angleDiff(ang, mob.guardAngle)) <= (mob.guardArc || MOB_ATTACKS.guardian.frontArc) / 2) {
        guardMult = MOB_ATTACKS.guardian.frontDmg
        guarded = true
      }
    }

    // Gear set damage specialization & trade-offs
    let sourceMult = stats.lowHpDmgMult
    if (isSkill && !isSummon) sourceMult *= stats.skillDmgMult
    if (isBasic) sourceMult *= stats.basicDmgMult
    if (isSkill1) sourceMult *= stats.skill1DmgMult
    if (stats.afkDmgMult !== 1) sourceMult *= stats.afkDmgMult // 自動化協議 (auto-battle only)
    if (downed && stats.downedDmgMult !== 1) sourceMult *= stats.downedDmgMult // 守夜人 / 星鑄 4件
    if (stats.frostVsChilledDmgMult !== 1 && (mob.frozenTimer > 0 || (mob.statuses && mob.statuses.chill))) {
      sourceMult *= stats.frostVsChilledDmgMult // 永霜 4件: 對凍結/冰封目標 +22%
    }
    if (stats.eclipseExecuteDmgMult !== 1 && mob.maxHp > 0 && mob.hp < mob.maxHp * 0.35) {
      sourceMult *= stats.eclipseExecuteDmgMult // 影蝕 4件: 對低於 35% 生命目標 +25%
    }
    // 元素親和: hits that carry no status are weaker (reaction / discharge blasts and the ultimate are exempt);
    // hits against enemies already afflicted by burn / shock / chill deal bonus elemental damage.
    const runeCarriesStatus = Boolean(sourceSkillId && this.getEffectiveSkillMods(sourceSkillId).effectStatusId)
    if (stats.plainDmgMult !== 1 && !applyMark && !applyStatuses && !runeCarriesStatus && !isReaction && !isDischarge && !isUlt) sourceMult *= stats.plainDmgMult
    if (stats.statusedTargetDmgMult !== 1 && !isReaction && !isDischarge && mob.statuses && (mob.statuses.burn || mob.statuses.shock || mob.statuses.chill)) {
      sourceMult *= stats.statusedTargetDmgMult
    }

    const setCritBonus =
      (hadShock ? stats.stormShockedCritBonus || 0 : 0) +
      (mob.markTimer > 0 ? stats.eclipseMarkCritBonus || 0 : 0) +
      (isSummon ? stats.fleetSummonCritBonus || 0 : 0)
    const effectiveCritChance = clamp(stats.critChance + bonusCritChance + setCritBonus, 0, 100)
    // 處刑者: execute rule also covers targets under 20% HP. 守夜人 loses every other crit source (only 處刑 still crits).
    const lowHpExecute = stats.executioner && mob.maxHp > 0 && mob.hp < mob.maxHp * PASSIVE_TUNING.executionerHpPct
    const isCrit = downed || lowHpExecute || (!stats.noCrit && (guaranteedCrit || isCounter || Math.random() * 100 < effectiveCritChance))
    const setCritMultBonus =
      (mob.markTimer > 0 ? stats.eclipseMarkCritMultBonus || 0 : 0) +
      (mob.frozenTimer > 0 ? stats.frostFrozenCritMultBonus || 0 : 0) +
      (isSkill && this._chainStacks >= stats.chainMaxStacks ? stats.eclipseFullChainCritMultBonus || 0 : 0)
    const critFactor = isCrit ? stats.critMult + setCritMultBonus : 1.0
    const variance = 0.94 + Math.random() * 0.12

    const dmg = Math.max(
      1,
      Math.round(
        stats.atk * mult * sourceMult * comboMult * markMult * meltMult * stunMult * executeMult * critFactor * variance *
          staggeredMult * ultBrokenMult * guardMult
      )
    )
    // Warden shields soak damage first
    let hpDmg = dmg
    if (mob.wardShield > 0) {
      const soak = Math.min(mob.wardShield, hpDmg)
      mob.wardShield -= soak
      hpDmg -= soak
      if (mob.wardShield <= 0) {
        mob.wardShield = 0
        mob.wardShieldTimer = 0
        this._spawnParticles(mob.x, mob.y, 8, '#8f7bff', 'diamond', 16)
      }
    }
    mob.hp = Math.max(0, mob.hp - hpDmg)
    mob.hitFlash = 0.16
    mob.hurtTimer = 0.18
    if (isCrit && mob.kind === 'boss' && !isProc) this._hitStop()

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

    // Stagger mechanic (boosted by Shatter Breaker blessing, Bastion 4pc, and phase C breaker/focus runes)
    const runeStaggerMult = sourceSkillId && !isReaction && !isDischarge ? this.getEffectiveSkillMods(sourceSkillId).staggerMult : 1
    this._applyStaggerDamage(mob, staggerDmg * stats.staggerMult * runeStaggerMult)

    // Boss Phase 2 transition at <= 50% HP
    if (mob.kind === 'boss' && mob.phase === 1 && mob.hp > 0 && mob.hp <= mob.maxHp * 0.5) {
      mob.phase = 2
      mob.color = mob._phase2Color || '#ff3864'
      soundEngine.playBossRoar()
      this._flashScreen(mob.color, 0.34)
      this._addShake(0.8)
      this._cameraZoomPulse = Math.max(this._cameraZoomPulse || 0, 0.65)
      // Phase shift: brief invulnerability, a telegraphed shockwave, then the new phase
      mob.invulnTimer = BA.phaseShiftInvuln
      mob.stunTimer = 0
      mob.brokenTimer = 0
      mob.windupTimer = BA.phaseShiftInvuln
      mob.windupDuration = BA.phaseShiftInvuln
      mob._patternCd = BA.phaseShiftInvuln + 1.2
      this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)
      this.telegraphs.push({
        id: nextId('tel'),
        shape: 'circle',
        x: mob.x,
        y: mob.y,
        radius: BA.phaseShockRadius,
        elapsed: 0,
        duration: BA.phaseShiftInvuln,
        color: mob.color,
        ownerId: mob.id,
        _dmg: mob._baseAtk * BA.phaseShockDmg,
        _kind: 'phaseShock',
      })
      this._setBanner(`⚠ ${mob.name}｜狂暴二階段！`, '震波即將爆發・頭目攻勢強化並召喚裂隙援軍！', 2.8, true)
      this._spawnFloatingText('狂暴二階段覺醒！', mob.x, mob.y - mob.radius - 5, mob.color, 18, true, true, 'status')
      const scaleOpts = this._isZoneScaledMode()
        ? { scaleMode: this.stageModeId }
        : { scaleMode: 'tower', floor: this.towerFloor || this.riftDepth }
      const phaseAdds =
        mob.bossId === 'flagship'
          ? ['sniper', 'archer']
          : mob.bossId === 'devourer'
            ? ['bomber', 'crawler']
            : mob.bossId === 'arbiter'
              ? ['archer', 'hound']
              : ['bomber', 'crawler']
      this.mobs.push(this._spawnMob(phaseAdds[0], mob.x - 10, mob.y + 8, scaleOpts))
      this.mobs.push(this._spawnMob(phaseAdds[1], mob.x + 10, mob.y - 8, scaleOpts))
    }

    this.combo += 1
    this._comboTimer = 4.2
    if (this.combo > this.statsTotals.maxCombo) {
      this.statsTotals.maxCombo = this.combo
    }
    this._dpsSamples.push({ t: this.time, dmg })

    const textColor = guarded ? '#9aa3c4' : isCrit ? '#ffd666' : isSkill ? color : '#ffffff'
    const textLabel = isCrit ? `✦ ${dmg}` : guarded ? `🛡${dmg}` : `${dmg}`
    this._spawnFloatingText(textLabel, mob.x, mob.y - mob.radius - 1, textColor, isCrit ? 16 : 13, isCrit, false, isCrit ? 'crit' : 'dmg')
    this._spawnParticles(mob.x, mob.y, isCrit ? 8 : 4, textColor, isCrit ? 'spark' : 'dot', isCrit ? 19 : 13)
    soundEngine.playHit(isCrit)

    if (mob.hp > 0 && !isReaction && !isDischarge) {
      // 1) 感電 discharge: a skill hit on a target that was shocked before the hit
      if (isSkill && hadShock) this._dischargeShock(mob)
      // 2) statuses applied by this hit (can trigger reactions)
      if (applyMark) this._applyStatus(mob, 'mark', 1, { record: !isSummon })
      if (applyStatuses) {
        for (const sid of Object.keys(applyStatuses)) {
          if (mob.alive) this._applyStatus(mob, sid, applyStatuses[sid], { record: !isSummon })
        }
      }
      // 2b) v6 phase C: effect rune statuses (burn / shock / chill / mark)
      if (sourceSkillId && mob.alive) {
        const sMods = this.getEffectiveSkillMods(sourceSkillId)
        if (sMods.extraMark && mob.alive) {
          this._applyStatus(mob, 'mark', 1, { record: !isSummon })
          if (sMods.markDurationBonus > 0 && mob.markTimer > 0) mob.markTimer += sMods.markDurationBonus
        }
        if (sMods.extraStatuses && mob.alive) {
          for (const sid of Object.keys(sMods.extraStatuses)) {
            if (mob.alive) this._applyStatus(mob, sid, sMods.extraStatuses[sid], { record: !isSummon })
          }
        }
      }
      if (isCrit && !isProc && mob.alive && this._getBlessingStacks('crit_storm') > 0) {
        this._applyStatus(mob, 'shock', 1, { record: !isSummon })
      }
      // Fleet 4pc: summon attacks carry the last status the hero applied
      if (isSummon && mob.alive && stats.fleetStatusShare && this._lastStatusId) {
        this._applyStatus(mob, this._lastStatusId, 1, { record: false })
      }
      // Storm 4pc: crit on a shocked target triggers Overload even without burn
      if (isCrit && mob.alive && stats.stormOverloadOnCrit && mob.statuses.shock) {
        this._triggerReaction(mob, 'overload', { forced: true })
      }
      // Blood 4pc Awakening III: crit heals 2% max HP
      if (isCrit && stats.bloodCritHealPct > 0 && !this.hero.isDead) {
        const bHeal = Math.max(1, Math.round(this.hero.maxHp * stats.bloodCritHealPct))
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + bHeal)
      }
      // Eclipse 4pc Resonance II: skill crit applies mark (3 s CD)
      if (isCrit && isSkill && mob.alive && stats.eclipseCritAppliesMark && (this._eclipseMarkCd || 0) <= 0) {
        this._eclipseMarkCd = 3.0
        this._applyStatus(mob, 'mark', 1, { record: !isSummon })
      }
    }

    // v6 phase C: effect rune on-hit leech / resonance / kill-refund cooldown
    if (sourceSkillId && !isReaction && !isDischarge) {
      const sMods = this.getEffectiveSkillMods(sourceSkillId)
      if (sMods.leechPct > 0 && !this.hero.isDead && dmg > 0) {
        const leechHeal = Math.max(1, Math.round(dmg * sMods.leechPct))
        this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + leechHeal)
      }
      if (this._castResonancePending && this._castResonancePending.skillId === sourceSkillId && this._castResonancePending.bonus > 0) {
        this._gainResonance(this._castResonancePending.bonus)
        this._castResonancePending = null
      }
      if (mob.hp <= 0 && sMods.feedbackRefund > 0) {
        const slotKey = this._slotKeyOf(sourceSkillId)
        if (slotKey && this.cooldowns[slotKey] > 0) {
          this.cooldowns[slotKey] = Math.max(0, Number((this.cooldowns[slotKey] - sMods.feedbackRefund).toFixed(2)))
          this.skillCooldowns[sourceSkillId] = this.cooldowns[slotKey]
        } else if (this.skillCooldowns[sourceSkillId] > 0) {
          this.skillCooldowns[sourceSkillId] = Math.max(0, Number((this.skillCooldowns[sourceSkillId] - sMods.feedbackRefund).toFixed(2)))
        }
      }
    }

    if (mob.hp <= 0) {
      this._handleMobDeath(mob)
    }
    return dmg
  }

  // ==================== v6 STATUSES, REACTIONS ====================

  // HUD copy of a mob's statuses: { burn?: { stacks, timer }, shock?, chill? } (timer in seconds, 1 decimal)
  _statusSnapshot(mob) {
    const out = {}
    for (const id of Object.keys(mob.statuses || {})) {
      const st = mob.statuses[id]
      if (st) out[id] = { stacks: st.stacks, timer: Number(st.timer.toFixed(1)) }
    }
    return out
  }

  _getAffinityMods(mob) {
    return (mob && mob.affinityId && BOSS_AFFINITIES[mob.affinityId]?.mods) || NO_MODS
  }

  // 倒地 / 冰封: stagger-break stun, boss broken window, hound miss stagger, frozen
  _isDowned(mob) {
    return mob.stunTimer > 0 || mob.brokenTimer > 0 || mob.frozenTimer > 0 || mob.staggeredTimer > 0
  }

  // Shared stagger-bar damage (damage hits, reactions, boss freeze). amount is already scaled.
  _applyStaggerDamage(mob, finalStagger) {
    const BA = MOB_ATTACKS.boss
    if (mob.stunTimer <= 0 && mob.maxStagger > 0 && finalStagger > 0) {
      mob.stagger = Math.max(0, mob.stagger - finalStagger)
      if (mob.stagger <= 0) {
        if (mob.kind === 'boss') {
          // Boss break window: stunned, takes extra damage; an ultimate now hits even harder
          const downMult = this._computeStats().downTimeMult // 守夜人: +50% down time
          mob.stunTimer = BA.brokenDuration * downMult
          mob.brokenTimer = BA.brokenDuration * downMult
          mob.brokenDuration = BA.brokenDuration * downMult
          mob.windupTimer = 0
          this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)
          this._spawnFloatingText('⚡ 破韌！頭目倒地', mob.x, mob.y - mob.radius - 3.5, '#72ebff', 18, true, true, 'status')
          this._notify('頭目破韌！4 秒內承受傷害 +50%，此時施放終極技威力 +50%！', '#72ebff')
          this._flashScreen('#72ebff', 0.28)
          this._cameraZoomPulse = Math.max(this._cameraZoomPulse || 0, 1.0)
          soundEngine.playBreak?.(true)
        } else {
          mob.stunTimer = 2.1 * this._computeStats().downTimeMult
          this._spawnFloatingText('⚡ 護韌擊破！', mob.x, mob.y - mob.radius - 3.5, '#72ebff', 17, true, true, 'status')
          this._cameraZoomPulse = Math.max(this._cameraZoomPulse || 0, 0.42)
          soundEngine.playBreak?.(false)
        }
        this._spawnParticles(mob.x, mob.y, 18, '#72ebff', 'diamond', 24)
        this._addShake(0.45)
        this._hitStop(MOB_ATTACKS.hitStop * 1.2)
        // Bastion Awakening III: breaking an enemy restores 12% max HP as shield
        const bStats = this._computeStats()
        if (bStats.bastionBreakShieldPct > 0 && !this.hero.isDead) {
          const shGain = Math.round(this.hero.maxHp * bStats.bastionBreakShieldPct * bStats.shieldMult)
          this.hero.shield = Math.min(Math.round(this.hero.maxHp * 0.65 * bStats.shieldMult), this.hero.shield + shGain)
          this.hero.maxShield = Math.max(this.hero.maxShield, this.hero.shield)
          this.hero.shieldTimer = Math.max(this.hero.shieldTimer, 5.0)
        }
      }
    }
  }

  // Applies a status (mark | burn | shock | chill) and resolves any reaction it completes.
  // opts.noReact: skip reactions (burn spread); opts.record: remember it as "last status applied".
  _applyStatus(mob, id, stacks = 1, { noReact = false, record = true } = {}) {
    if (!mob || !mob.alive || !(stacks > 0) || mob.invulnTimer > 0) return false
    if (!mob.statuses) mob.statuses = {}
    const stats = this._computeStats()
    const mods = this._getAffinityMods(mob)
    const SR = STATUS_RULES
    if (id !== 'mark') stacks += stats.extraStatusStacks // 元素親和: +1 stack per application
    if (id === 'mark') {
      mob.markTimer = Math.max(mob.markTimer, stats.markDuration)
    } else if (id === 'burn') {
      const cap = STATUS_DEFS.burn.maxStacks + stats.burnCapBonus
      const cur = mob.statuses.burn
      mob.statuses.burn = { stacks: Math.min(cap, (cur ? cur.stacks : 0) + stacks), timer: STATUS_DEFS.burn.duration }
      if (!cur) mob._burnTick = SR.burn.tick
    } else if (id === 'shock') {
      const cur = mob.statuses.shock
      mob.statuses.shock = {
        stacks: Math.min(STATUS_DEFS.shock.maxStacks, (cur ? cur.stacks : 0) + stacks),
        timer: STATUS_DEFS.shock.duration,
      }
    } else if (id === 'chill') {
      if (mob.frozenTimer > 0) return false // already frozen: no further chill
      const add = Math.round((stacks + stats.chillStackBonus) * (mods.chillStacks || 1))
      const cur = mob.statuses.chill
      mob.statuses.chill = {
        stacks: Math.min(STATUS_DEFS.chill.maxStacks, (cur ? cur.stacks : 0) + add),
        timer: STATUS_DEFS.chill.duration,
      }
    } else {
      return false
    }
    if (record) this._lastStatusId = id
    if (!noReact) this._checkReactions(mob, id)
    if (id === 'chill' && mob.alive && mob.statuses.chill && mob.statuses.chill.stacks >= stats.chillFreezeAt) {
      this._applyFreeze(mob)
    }
    return true
  }

  // Reaction priority when one application completes several: shatter > detonate > overload > melt
  _checkReactions(mob, appliedId) {
    const st = mob.statuses
    const has = { mark: mob.markTimer > 0, burn: Boolean(st.burn), shock: Boolean(st.shock), chill: Boolean(st.chill) }
    for (const rid of REACTION_ORDER) {
      const req = REACTION_DEFS[rid].requires
      if (!req.includes(appliedId)) continue
      if (!req.every((k) => has[k])) continue
      if (rid === 'shatter' && st.chill.stacks < STATUS_RULES.shatter.minChill) continue
      if ((mob._reactCd[rid] || 0) > 0) continue
      this._triggerReaction(mob, rid)
      return true
    }
    return false
  }

  // forced: Storm 4pc overload (needs only 感電). Consumes both statuses and starts the 1 s cooldown.
  _triggerReaction(mob, rid, { forced = false } = {}) {
    if (!mob.alive || (mob._reactCd[rid] || 0) > 0) return false
    const R = STATUS_RULES
    const def = REACTION_DEFS[rid]
    const stats = this._computeStats()
    const st = mob.statuses
    mob._reactCd[rid] = R.reactionCooldown
    let rMult = stats.reactionDmgMult
    if (rid === 'detonate' || rid === 'melt') rMult *= stats.bloodReactionMult
    const x = mob.x
    const y = mob.y
    const common = { isSkill: true, isProc: true, isReaction: true, color: def.color }
    soundEngine.playReaction?.(rid)
    let radius = 8

    if (rid === 'shatter') {
      const aspect = this._hasAspect('frost_shatter')
      radius = R.shatter.radius * (aspect ? 1.3 : 1)
      delete st.chill
      delete st.shock
      const mult = R.shatter.mult * (aspect ? 1.5 : 1) * (stats.frostShatterMult || 1) * rMult
      const shatterStagger = R.shatter.stagger + (stats.frostShatterStaggerBonus || 0)
      for (const other of this.mobs.slice()) {
        if (other.alive && dist(x, y, other.x, other.y) <= radius + other.radius) {
          this._damageMob(other, mult, { ...common, staggerDmg: shatterStagger })
        }
      }
    } else if (rid === 'detonate') {
      radius = R.detonate.radius
      const burn = st.burn
      const remaining = burn ? R.burn.dpsPct * burn.stacks * burn.timer : 0
      const burnMod = this._getAffinityMods(mob).burnDmg ?? 1
      mob.markTimer = 0
      delete st.burn
      this._damageMob(mob, Math.max(0.2, remaining * R.detonate.burnMult * burnMod) * rMult, { ...common, staggerDmg: 6 })
      for (const other of this.mobs) {
        if (other.alive && other.id !== mob.id && dist(x, y, other.x, other.y) <= R.detonate.spreadRadius + other.radius) {
          this._applyStatus(other, 'burn', R.detonate.spreadStacks, { noReact: true, record: false })
        }
      }
      radius = R.detonate.spreadRadius
    } else if (rid === 'overload') {
      radius = R.overload.radius
      delete st.shock
      if (!forced || st.burn) delete st.burn
      this._gainResonance(R.overload.resonance + (stats.stormOverloadResBonus || 0))
      for (const other of this.mobs.slice()) {
        if (other.alive && dist(x, y, other.x, other.y) <= radius + other.radius) {
          this._damageMob(other, R.overload.mult * rMult, { ...common, staggerDmg: 8 })
          if (other.alive && other.kind !== 'boss') {
            const ang = Math.atan2(other.y - y, other.x - x)
            other.x = clamp(other.x + Math.cos(ang) * R.overload.knockback, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
            other.y = clamp(other.y + Math.sin(ang) * R.overload.knockback, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
          }
        }
      }
    } else if (rid === 'melt') {
      radius = R.melt.radius
      delete st.chill
      delete st.burn
      this._damageMob(mob, R.melt.mult * rMult, { ...common, staggerDmg: 8 })
      if (mob.alive) mob.meltTimer = R.melt.duration
    }

    if (stats.rejuvenate && !this.hero.isDead) {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + Math.round(this.hero.maxHp * PASSIVE_TUNING.rejuvenateHealPct))
    }
    soundEngine.playNova()
    this._addShake(0.3)
    this._spawnVfx({ type: 'reaction', reaction: rid, x, y, radius, color: def.color, duration: 0.55 })
    this._spawnParticles(x, y, 14, def.color, 'diamond', 22)
    this._spawnFloatingText(`${def.name}！`, x, y - mob.radius - 4, def.color, 16, true, false, 'status')
    return true
  }

  _applyFreeze(mob) {
    const mods = this._getAffinityMods(mob)
    delete mob.statuses.chill
    if (mob.kind === 'boss') {
      // Bosses never freeze: the cold shock breaks their poise instead
      const stats = this._computeStats()
      this._applyStaggerDamage(mob, STATUS_RULES.chill.bossStagger * (mods.chillSlow ?? 1) * stats.staggerMult)
      this._spawnFloatingText('❄ 寒潮衝擊！', mob.x, mob.y - mob.radius - 4, '#88f0ff', 15, true, false, 'status')
    } else {
      mob.frozenTimer = (mob.affix ? STATUS_RULES.chill.freezeElite : STATUS_RULES.chill.freezeNormal) * this._computeStats().chillFreezeMult
      mob.windupTimer = 0
      this.telegraphs = this.telegraphs.filter((t) => t.ownerId !== mob.id)
      mob.vx = 0
      mob.vy = 0
      this._spawnFloatingText('❄ 冰封！', mob.x, mob.y - mob.radius - 4, '#88f0ff', 15, true, false, 'status')
    }
    this._spawnParticles(mob.x, mob.y, 12, '#88f0ff', 'diamond', 18)
  }

  // 感電: a skill hit on a shocked target discharges to nearby enemies (1 per stack).
  _dischargeShock(source) {
    const sh = source.statuses && source.statuses.shock
    if (!sh || source._shockCd > 0) return
    const R = STATUS_RULES
    const mods = this._getAffinityMods(source)
    const stats = this._computeStats()
    const extra =
      (this._hasAspect('chain_lightning') ? 2 : 0) +
      (mods.shockExtraTargets || 0) +
      (stats.stormExtraTargets || 0)
    const targets = this.mobs
      .filter((m) => m.alive && m.id !== source.id && dist(source.x, source.y, m.x, m.y) <= R.shock.range)
      .sort((a, b) => dist(source.x, source.y, a.x, a.y) - dist(source.x, source.y, b.x, b.y))
      .slice(0, sh.stacks + extra + stats.conductorExtra)
    if (targets.length === 0) return
    source._shockCd = R.shock.interval
    soundEngine.playLightning()
    const mult = R.shock.dischargeMult * stats.dischargeDmgMult * (mods.shockDmg ?? 1)
    for (const t of targets) {
      this._spawnVfx({
        type: 'lightning',
        x: source.x,
        y: source.y,
        x2: t.x,
        y2: t.y,
        points: this._buildLightningPoints(source.x, source.y, t.x, t.y, 6, 2.0),
        color: '#6ceeff',
        duration: 0.28,
      })
      this._damageMob(t, mult, {
        isSkill: true,
        isProc: true,
        isDischarge: true,
        staggerDmg: 3,
        color: '#6ceeff',
        guaranteedCrit: stats.dischargeCrit,
      })
      // 導體: a discharge that lands on a burning / deeply chilled enemy completes the reaction
      if (stats.conductor && t.alive && t.statuses && (t.statuses.burn || (t.statuses.chill && t.statuses.chill.stacks >= STATUS_RULES.shatter.minChill))) {
        this._applyStatus(t, 'shock', 1, { record: false })
      }
    }
  }

  // Damage over time (burn): no crit, no combo, no hit flash. Returns the damage dealt.
  _dealDot(mob, mult, color = '#ff8a5c') {
    if (!mob.alive || this.scene !== 'combat' || mob.invulnTimer > 0) return 0
    const stats = this._computeStats()
    const BA = MOB_ATTACKS.boss
    const mods = this._getAffinityMods(mob)
    const markMult = mob.markTimer > 0 ? 1 + (mods.markDmgTaken ?? STATUS_RULES.markDmgTaken) : 1.0
    const meltMult = mob.meltTimer > 0 ? 1 + STATUS_RULES.melt.dmgTaken : 1.0
    const shatterStacks = this._getBlessingStacks('shatter_breaker')
    const stunMult = mob.brokenTimer > 0
      ? BA.brokenDmgTaken + shatterStacks * 0.25
      : mob.stunTimer > 0 ? 1.45 + shatterStacks * 0.25 : 1.0
    const staggeredMult = mob.staggeredTimer > 0 ? mob._staggerDmgMult || MOB_ATTACKS.hound.staggerDmgTaken : 1.0
    let dmg = Math.max(1, Math.round(stats.atk * mult * stats.afkDmgMult * markMult * meltMult * stunMult * staggeredMult))
    if (mob.wardShield > 0) {
      const soak = Math.min(mob.wardShield, dmg)
      mob.wardShield -= soak
      dmg -= soak
      if (mob.wardShield <= 0) {
        mob.wardShield = 0
        mob.wardShieldTimer = 0
      }
    }
    mob.hp = Math.max(0, mob.hp - dmg)
    this._dpsSamples.push({ t: this.time, dmg })
    mob._dotText += dmg
    if (mob.hp <= 0) {
      this._handleMobDeath(mob)
    }
    return dmg
  }

  // Per-frame status upkeep for a living mob: timers, burn DoT, cooldowns.
  _tickMobStatuses(mob, dt) {
    const st = mob.statuses
    if (mob._shockCd > 0) mob._shockCd = Math.max(0, mob._shockCd - dt)
    if (mob.meltTimer > 0) mob.meltTimer = Math.max(0, mob.meltTimer - dt)
    if (mob.frozenTimer > 0) mob.frozenTimer = Math.max(0, mob.frozenTimer - dt)
    for (const rid of REACTION_ORDER) {
      if (mob._reactCd[rid] > 0) mob._reactCd[rid] = Math.max(0, mob._reactCd[rid] - dt)
    }
    if (st.shock) {
      st.shock.timer -= dt
      if (st.shock.timer <= 0) delete st.shock
    }
    if (st.chill) {
      st.chill.timer -= dt
      if (st.chill.timer <= 0) delete st.chill
    }
    mob.frostTimer = st.chill ? st.chill.timer : 0
    if (st.burn) {
      const tick = STATUS_RULES.burn.tick
      mob._burnTick -= dt
      while (mob._burnTick <= 0 && mob.alive && st.burn) {
        mob._burnTick += tick
        const burnMod = (this._getAffinityMods(mob).burnDmg ?? 1) * this._computeStats().burnDmgMult
        this._dealDot(mob, STATUS_RULES.burn.dpsPct * st.burn.stacks * tick * burnMod)
      }
      if (mob.alive && st.burn) {
        st.burn.timer -= dt
        if (st.burn.timer <= 0) delete st.burn
      }
    }
    if (!mob.alive) return
    if (mob._dotText > 0) {
      mob._dotTextTimer -= dt
      if (mob._dotTextTimer <= 0) {
        mob._dotTextTimer = 1.0
        this._spawnFloatingText(String(Math.round(mob._dotText)), mob.x, mob.y - mob.radius - 1, '#ff8a5c', 11, false, false, 'dmg')
        mob._dotText = 0
      }
    }
  }

  _handleMobDeath(mob) {
    if (!mob.alive) return
    mob.alive = false
    this.statsTotals.totalKills += 1
    this.stageKills += 1
    if (this.bestiary) {
      const bKey = mob.kind === 'boss' && !mob._isZoneElite && mob.bossId ? `boss_${mob.bossId}` : mob.kind
      this.bestiary[bKey] = (this.bestiary[bKey] || 0) + 1
    }
    this._incrementQuest('slay_mobs', 1)
    this._onDeathPassives(mob)
    if (mob.kind === 'spore_nest') {
      this._incrementQuest('break_nest', 1)
      this._spawnFloatingText('孢囊巢擊破！', mob.x, mob.y - mob.radius - 3, '#d59bff', 15, true, false, 'status')
    }
    if (mob._isZoneElite && this._flawlessEliteId === mob.id) {
      if (!this._flawlessEliteHit) {
        this._incrementQuest('flawless_elite', 1)
        this._spawnFloatingText('✦ 無傷擊破菁英！', mob.x, mob.y - mob.radius - 6, '#ffe27a', 17, true, true, 'status')
      }
      this._flawlessEliteId = null
    }

    // Execute Aspect: refund 0.9s off all skill CDs
    if (this._hasAspect('execute')) this._reduceSkillCooldowns(0.9)

    // Vampiric Nova Blessing: +5% HP & +3 resonance per stack
    const vampStacks = this._getBlessingStacks('vampiric_nova')
    if (vampStacks > 0 && !this.hero.isDead) {
      const healAmt = Math.round(this.hero.maxHp * 0.05 * vampStacks)
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
      this._gainResonance(3 * vampStacks)
    }

    // Crawler death burst: a small telegraphed blast where it died (punishes standing in the pile)
    if (mob.kind === 'crawler' && !this.hero.isDead) {
      const DB = MOB_ATTACKS.crawler.deathBurst
      this.telegraphs.push({
        id: nextId('tel'),
        shape: 'circle',
        x: mob.x,
        y: mob.y,
        radius: DB.radius * (mob._isMini ? 0.75 : 1),
        elapsed: 0,
        duration: DB.windup,
        color: '#c06bff',
        ownerId: null,
        _dmg: mob._baseAtk * DB.dmg,
        _kind: 'deathBurst',
      })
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
    this._gainResonance(mob.kind === 'boss' ? SKILL_TUNING.killResonanceBoss : SKILL_TUNING.killResonanceMob)

    // v4: zone materials go straight into the stash (explore only)
    if (this.stageModeId === 'explore') {
      const zone = this._getZone(this.activeZoneId)
      let mats = rollKillMaterials(zone, mob.kind, Boolean(mob.affix), Math.random)
      if (this._passiveOn('scavenger')) mats = this._scaleMaterials(mats, PASSIVE_TUNING.scavengerMats)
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

  // 餘燼 (burn spreads on death) and 烙印 (mark jumps to the nearest enemy). Statuses are still on the corpse.
  _onDeathPassives(mob) {
    if (!mob.statuses || this.passives.every((p) => !p)) return
    const stats = this._computeStats()
    const burn = mob.statuses.burn
    if (stats.ember && burn) {
      for (const o of this.mobs) {
        if (o.alive && o.id !== mob.id && dist(mob.x, mob.y, o.x, o.y) <= PASSIVE_TUNING.emberSpreadRadius + o.radius) {
          this._applyStatus(o, 'burn', burn.stacks, { noReact: true, record: false })
        }
      }
    }
    if (stats.brand && mob.markTimer > 0) {
      const next = this._findNearestMob(mob.x, mob.y, 60)
      if (next && next.id !== mob.id) this._applyStatus(next, 'mark', 1, { record: false })
    }
  }

  // Scales material counts by a multiplier with stochastic rounding (expected value = qty * mult).
  _scaleMaterials(mats, mult) {
    const out = {}
    for (const [id, qty] of Object.entries(mats || {})) {
      const v = qty * mult
      const n = Math.floor(v) + (Math.random() < v - Math.floor(v) ? 1 : 0)
      if (n > 0) out[id] = n
    }
    return out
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

  // Who / what hit the hero, for the death recap ({ name, kind, attack, elite }).
  _damageSource(owner, attackKind) {
    const hazard = HAZARD_ATTACKS[attackKind]
    if (hazard) return { name: hazard, kind: 'hazard', attack: attackKind, elite: false }
    return {
      name: owner?.name || null,
      kind: owner?.kind || null,
      attack: attackKind || null,
      elite: Boolean(owner?.affix || owner?.elite),
    }
  }

  _damageHero(rawDmg, source = null) {
    if (this.scene !== 'combat' || this.hero.isDead || this.hero.iFrames > 0) return
    if (this._flawlessEliteId) this._flawlessEliteHit = true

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

    // Flame Thorns Rune counter-bolts whenever hit!
    if (this._flameThornsTimer > 0 && wasShielded) {
      const levelMult = this._skillLevelMult('shield')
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
          _mult: 0.72 * levelMult,
          _stagger: 9,
          _life: 1.5,
        })
      }
    }

    // 護盾轉化: absorbed damage becomes resonance (0.5 per 1% of max HP)
    if (absorbed > 0 && stats.shieldConvert && this.hero.maxHp > 0) {
      this._gainResonance((absorbed / this.hero.maxHp) * 100 * PASSIVE_TUNING.shieldConvertPerMaxHpPct)
    }
    // 不屈: a lethal hit leaves 1 HP and 1 s of invulnerability (60 s cooldown)
    if (hpDmg > 0 && stats.undying && this._undyingCd <= 0 && this.hero.hp - hpDmg <= 0) {
      hpDmg = Math.max(0, this.hero.hp - 1)
      this._undyingCd = PASSIVE_TUNING.undyingCd
      this.hero.iFrames = Math.max(this.hero.iFrames, PASSIVE_TUNING.undyingInvuln)
      this._flashScreen('#ffd670', 0.3)
      this._spawnFloatingText('♥ 不屈！', this.hero.x, this.hero.y - 6, '#ffd670', 17, true, true, 'status')
    }

    soundEngine.playPlayerHit(hpDmg === 0)

    if (absorbed > 0 && hpDmg === 0) {
      this._spawnFloatingText(`護盾吸收 ${absorbed}`, this.hero.x, this.hero.y - 4.5, '#5ed8e8', 13, false, false)
      this._spawnParticles(this.hero.x, this.hero.y, 8, '#5ed8e8', 'spark', 15)
    } else if (hpDmg > 0) {
      this.hero.hp = Math.max(0, this.hero.hp - hpDmg)
      this.hero.hitFlash = 0.25
      this.hero.hurtTimer = 0.18
      this.hero.action = 'hit'
      this.hero.actionTimer = 0.2
      this.hero.actionDuration = 0.2
      this._addShake(0.32)
      this._flashScreen('#ff3858', 0.22)
      const label = absorbed > 0 ? `-${hpDmg} (盾-${absorbed})` : `-${hpDmg}`
      this._spawnFloatingText(label, this.hero.x, this.hero.y - 4.5, '#ff5f7a', 14, false, false)
    }
    if (hpDmg > 0) {
      // recent hits (last 5 s) for the death recap
      this._recentHits = (this._recentHits || []).filter((h) => this.time - h.time < 5)
      this._recentHits.push({ ...(source || {}), dmg: hpDmg, time: this.time })
      if (this._recentHits.length > 8) this._recentHits.shift()
    }

    if (this.hero.hp <= 0) {
      this.hero.isDead = true
      this.hero.action = 'hit'
      this.combo = 0
      this.lastDeath = this._buildDeathRecap(source, hpDmg)
      if (this.stageModeId === 'zone_boss') {
        // Resolved in _updateWaveFlow: never clear entity arrays from inside their update loops
        this._zoneBossFailPending = true
        return
      }
      if (this.activeTrialId) {
        this._trialFailPending = true
        this._reviveTimer = 0
        return
      }
      if (this.stageModeId === 'tower') {
        // Tower forbids free auto-revive corpse-running; player retries the floor or returns to hub
        this._reviveTimer = 0
        const rec = this.lastDeath
        this._setBanner(`高塔落敗｜${rec.byText}`, rec.tip, 4.5, true)
        this._pushChat('系統', `於深淵高塔第 ${this.towerFloor} 層落敗：${rec.byText}`, 'combat')
        return
      }
      if (this.farmSession && this.stageModeId === 'explore') this.farmSession.deaths += 1
      this._reviveTimer = 4.5
      const rec = this.lastDeath
      const pullback = this.stageModeId === 'explore' ? this._noteExploreDeath() : null
      if (pullback) rec.pullbackText = pullback
      this._setBanner(
        `意識中斷｜${rec.byText}`,
        `${rec.tip}${pullback ? `　·　${pullback}` : ''}　·　4.5 秒後重塑`,
        4.5,
        true
      )
      this._pushChat('系統', '英雄戰敗，正在啟動緊急星穹重塑...', 'combat')
    }
  }

  _buildDeathRecap(source, lethalDmg) {
    return buildDeathRecap(this, source, lethalDmg)
  }

  // Level design: an explore wave the hero keeps dying on is a wall, not a challenge.
  // Two deaths on the same wave pull the run back 2 waves (never below wave 1, never past
  // already-earned milestones), so AFK farming settles at a wave the build can hold.
  _noteExploreDeath() {
    const wave = this.wave || 1
    if (this._deathWave === wave) this._deathsOnWave = (this._deathsOnWave || 0) + 1
    else {
      this._deathWave = wave
      this._deathsOnWave = 1
    }
    if (this._deathsOnWave < EXPLORE_PULLBACK.deaths || wave <= 1) return null
    const target = Math.max(1, wave - EXPLORE_PULLBACK.waves)
    this._pendingPullback = target
    this._deathWave = null
    this._deathsOnWave = 0
    return `連續在第 ${wave} 波倒下，重塑後退回第 ${target} 波`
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
      this._pushLootFeed('', '#ffd670', null, { kind: 'gold', amount: loot.gold, unit: '星幣 +' })
      soundEngine.playCoin()
      return
    }
    if (loot.isCrystal) {
      this.crystals += loot.crystals
      this._trackFarm('crystals', loot.crystals)
      this._pushLootFeed('', '#72ebff', null, { kind: 'crystal', amount: loot.crystals, unit: '星晶 +' })
      soundEngine.playLoot('rare')
      return
    }
    if (loot.item) {
      const item = loot.item
      const rarityInfo = RARITIES[item.rarity] || RARITIES.common
      this._trackFarm('items', 1)

      // Auto-Sell / Auto-Salvage Filter
      if (isAutoSold(item, this.settings.autoSellRarity)) {
        if (this.settings.autoDisposeMode === 'salvage') {
          const gain = this._getItemSalvageCrystals(item)
          this.crystals += gain
          this._trackFarm('crystals', gain)
          soundEngine.playLoot('rare')
          this._pushLootFeed(`自動分解 ${item.name} +${gain} 星晶`, '#72ebff', item.rarity)
        } else {
          const gain = this._getItemSellGold(item)
          this.gold += gain
          this._trackFarm('gold', gain)
          soundEngine.playCoin()
          this._pushLootFeed(`自動出售 ${item.name} +${gain}G`, '#ffd670', item.rarity)
        }
        return
      }

      soundEngine.playLoot(item.rarity)
      const stored = this._storeItemOrSalvage(item)
      if (!stored.stored) {
        this._trackFarm('crystals', stored.crystals)
        this._pushLootFeed(`背包已滿・自動分解 ${item.name} +${stored.crystals} 星晶`, '#72ebff', item.rarity)
      } else {
        if (stored.salvaged) {
          this._trackFarm('crystals', stored.crystals)
          this._pushLootFeed(`背包已滿・分解舊裝 +${stored.crystals} 星晶`, '#72ebff', null)
        }
        this._pushLootFeed(`[${rarityInfo.label}] ${item.name}`, rarityInfo.color, item.rarity)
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

  hubStationAt(x, y) {
    // Include the facade above the plinth and the nameplate below it.
    return HUB_STATIONS.find(st => Math.abs(x - st.x) <= st.radius + 2 &&
      y >= st.y - (st.id === 'portal' ? 15 : 12) && y <= st.y + 10)
  }

  hitTestArena(wx, wy) {
    if (this.scene === 'hub') return this.hubStationAt(wx, wy) ? 'station' : null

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
    if (this._eclipsePaused()) return false
    soundEngine.unlock()
    const cx = clamp(wx, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX)
    const cy = clamp(wy, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY)
    this.setPointerWorld(cx, cy)

    if (this.scene === 'hub') {
      const clickedStation = this.hubStationAt(cx, cy)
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

  // ==================== SKILLS, RUNES & TRAINER (v6 phase B) ====================

  // Loadout edits are refused while a combat wave is running (hub and cleared / transition are fine).
  _canEditLoadout() {
    return this.scene === 'hub' || this.waveState !== 'combat'
  }

  _skillUnlockMet(def) {
    const u = def.unlock
    if (!u || u.kind === 'start') return true
    if (u.kind === 'level') return this.level >= u.value
    if (u.kind === 'boss') return Boolean(this.zoneProgress[u.value] && this.zoneProgress[u.value].cleared)
    if (u.kind === 'tower') return this.highestTowerFloor >= u.value
    if (u.kind === 'slot') return this.coreSlotOpen
    return false
  }

  // { unlocked, level, equippedSlot (0..4 or -1), canUnlock, lockReason (string or null), rune }
  getSkillState(id) {
    const def = SKILL_MAP[id]
    if (!def) return null
    const unlocked = Boolean(this.unlockedSkills[id])
    const cost = def.unlockCost || { sp: 0, gold: 0 }
    const met = this._skillUnlockMet(def)
    const affordable = this.skillPoints >= (cost.sp || 0) && this.gold >= (cost.gold || 0)
    let lockReason = null
    if (!unlocked) {
      if (!met) lockReason = `解鎖條件：${def.unlock.label}`
      else if (!affordable) lockReason = `需要 ${cost.sp} 技能點與 ${cost.gold} 星幣`
    }
    return {
      unlocked,
      level: this.skillLevels[id] || 1,
      equippedSlot: this.loadout.indexOf(id),
      canUnlock: !unlocked && met && affordable,
      lockReason,
      rune: this.skillRunes[id] || 'default',
      chargeable: this.isSkillChargeable(id),
    }
  }

  // Unlocks a skill: condition (level / zone boss first clear / tower floor) + 1 SP + gold.
  // Returns false when already unlocked, the condition is unmet or it cannot be afforded.
  unlockSkill(id) {
    soundEngine.unlock()
    const def = SKILL_MAP[this._skillId(id)]
    if (!def || this.unlockedSkills[def.id]) return false
    if (!this._skillUnlockMet(def)) {
      this._notify(`尚未達成解鎖條件：${def.unlock.label}`, '#ff7a95')
      return false
    }
    const cost = def.unlockCost || { sp: 0, gold: 0 }
    if (this.skillPoints < (cost.sp || 0)) {
      this._notify(`技能點數不足（需要 ${cost.sp} 點）`, '#ff7a95')
      return false
    }
    if (this.gold < (cost.gold || 0)) {
      this._notify(`星幣不足（需要 ${cost.gold} 星幣）`, '#ff7a95')
      return false
    }
    this.skillPoints -= cost.sp || 0
    this.gold -= cost.gold || 0
    this.unlockedSkills[def.id] = true
    soundEngine.playBlessing()
    this._notify(`已解鎖技能【${def.name}】！`, def.color)
    this._saveState()
    return true
  }

  // Puts an unlocked skill into loadout slot 0..4 (= key '1'..'5'). If the skill is already in another
  // slot the two slots swap. Cooldowns follow the skill. Refused during combat waves.
  equipSkill(slotIndex, id) {
    soundEngine.unlock()
    const slot = Number(slotIndex)
    const skillId = this._skillId(id)
    if (!Number.isInteger(slot) || slot < 0 || slot > 4 || !SKILL_MAP[skillId]) return false
    if (!this.unlockedSkills[skillId]) {
      this._notify('技能尚未解鎖', '#ff7a95')
      return false
    }
    if (!this._canEditLoadout()) {
      this._notify('戰鬥中無法更換技能，請在據點或戰鬥間隔調整', '#ff7a95')
      return false
    }
    if (this.coreTalent === 'lone_wolf' && SKILL_MAP[skillId].type === 'summon') {
      this._notify(LOADOUT_TEXT.loneWolfBlocksSummon, '#ff7a95')
      return false
    }
    if (this.loadout[slot] === skillId) return true
    this._syncSkillCooldowns()
    const from = this.loadout.indexOf(skillId)
    if (from >= 0) {
      const a = String(slot + 1)
      const b = String(from + 1)
      ;[this.loadout[slot], this.loadout[from]] = [this.loadout[from], this.loadout[slot]]
      ;[this.cooldowns[a], this.cooldowns[b]] = [this.cooldowns[b], this.cooldowns[a]]
    } else {
      this.loadout[slot] = skillId
      this.cooldowns[String(slot + 1)] = this.skillCooldowns[skillId] || 0
    }
    this._syncSkillCooldowns()
    this._syncActivePreset()
    soundEngine.playEquip()
    this._notify(`${SKILL_MAP[skillId].name} 已裝備到技能 ${slot + 1}`, SKILL_MAP[skillId].color)
    this._saveState()
    return true
  }

  unlockSkillRune(skillKey, runeId) {
    soundEngine.unlock()
    const k = this._skillId(skillKey)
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
    const mapped = RUNE_LEGACY_MAP[runeId]
    if (mapped && DUAL_RUNE_MAP[mapped.id]) {
      if (!this.unlockedDualRunes[mapped.id]) this.unlockedDualRunes[mapped.id] = 1
      const pair = this.skillDualRunes[k] || { form: null, effect: null }
      pair[mapped.slot] = mapped.id
      this.skillDualRunes[k] = pair
    }
    this._syncActivePreset()

    const sk = SKILL_MAP[k]
    soundEngine.playBlessing()
    this._notify(`已解鎖並裝備 ${sk ? sk.name : '技能'} 符文：【${runeDef.name}】！`, runeDef.color)
    this._saveState()
    return true
  }

  setSkillRune(skillKey, runeId) {
    soundEngine.unlock()
    const k = this._skillId(skillKey)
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
    if (runeId === 'default') {
      const pair = this.skillDualRunes[k]
      if (pair) {
        if (pair.form === 'tri_wave' || pair.form === 'thorns' || pair.form === 'railgun') pair.form = null
        if (pair.effect === 'haste') pair.effect = null
      }
    } else {
      const mapped = RUNE_LEGACY_MAP[runeId]
      if (mapped && DUAL_RUNE_MAP[mapped.id]) {
        if (!this.unlockedDualRunes[mapped.id]) this.unlockedDualRunes[mapped.id] = 1
        const pair = this.skillDualRunes[k] || { form: null, effect: null }
        pair[mapped.slot] = mapped.id
        this.skillDualRunes[k] = pair
      }
    }
    this._syncActivePreset()
    const sk = SKILL_MAP[k]
    soundEngine.playEquip()
    this._notify(`${sk ? sk.name : '技能'}符文切換：【${runeDef.name}】`, runeDef.color)
    this._saveState()
    return true
  }

  upgradeSkill(skillKey) {
    soundEngine.unlock()
    const k = this._skillId(skillKey)
    if (!SKILL_MAP[k] || !this.unlockedSkills[k]) return false
    if (this.skillPoints <= 0) {
      this._notify('技能點數不足', '#ff7a95')
      return false
    }
    if ((this.skillLevels[k] || 1) >= 10) return false
    this.skillPoints -= 1
    this.skillLevels[k] = (this.skillLevels[k] || 1) + 1
    soundEngine.playLevelUp()
    this._notify(`${SKILL_MAP[k].name} 提升至 Lv.${this.skillLevels[k]}`, '#ffd870')
    this._saveState()
    return true
  }

  // Skill points: which equipped skill to raise next. Below Lv.5 the lowest level goes first (Lv.5
  // also cuts the cooldown 10%), then the lowest level overall; ties keep the loadout order.
  _nextSkillToUpgrade() {
    const ids = this.loadout.filter((id) => id && SKILL_MAP[id] && this.unlockedSkills[id] && (this.skillLevels[id] || 1) < 10)
    if (ids.length === 0) return null
    const lv = (id) => this.skillLevels[id] || 1
    const below5 = ids.filter((id) => lv(id) < 5)
    const pool = below5.length ? below5 : ids
    return pool.reduce((best, id) => (lv(id) < lv(best) ? id : best), pool[0])
  }

  /** Spends every skill point on the equipped skills (see _nextSkillToUpgrade). Returns { spent, levels }. */
  autoSpendSkillPoints() {
    soundEngine.unlock()
    let spent = 0
    const levels = {}
    while (this.skillPoints > 0) {
      const id = this._nextSkillToUpgrade()
      if (!id) break
      this.skillPoints -= 1
      this.skillLevels[id] = (this.skillLevels[id] || 1) + 1
      levels[id] = this.skillLevels[id]
      spent += 1
    }
    if (spent > 0) {
      soundEngine.playLevelUp()
      const parts = Object.entries(levels).map(([id, l]) => `${SKILL_MAP[id].name} Lv.${l}`)
      this._notify(`已分配 ${spent} 技能點：${parts.join('、')}`, '#ffd870')
      this._saveState()
    } else {
      this._notify(this.skillPoints > 0 ? '已裝備的技能都已滿級' : '沒有可分配的技能點', '#c4bddb')
    }
    return { spent, levels }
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

  // ==================== PASSIVES, CORE TALENTS & PRESETS (v6 phase B wave 2) ====================

  _refuse(text) {
    this._notify(text, '#ff7a95')
    return false
  }

  // { unlocked, canUnlock, lockReason (string or null), equippedSlot (0..2 or -1) }
  getPassiveState(id) {
    const def = PASSIVE_MAP[id]
    if (!def) return null
    const unlocked = Boolean(this.unlockedPassives[id])
    const met = this._skillUnlockMet(def)
    const cost = def.unlockCost
    const affordable = this.skillPoints >= cost.sp && this.gold >= cost.gold
    let lockReason = null
    if (!unlocked) {
      if (!met) lockReason = `解鎖條件：${def.unlock.label}`
      else if (!affordable) lockReason = `需要 ${cost.sp} 技能點與 ${cost.gold} 星幣`
    }
    return { unlocked, canUnlock: !unlocked && met && affordable, lockReason, equippedSlot: this.passives.indexOf(id) }
  }

  // { unlocked, canUnlock, lockReason, equipped }
  getCoreState(id) {
    const def = CORE_TALENT_MAP[id]
    if (!def) return null
    const unlocked = Boolean(this.unlockedCoreTalents[id])
    const met = this._skillUnlockMet(def)
    const cost = def.unlockCost
    const affordable = this.skillPoints >= cost.sp && this.gold >= cost.gold
    let lockReason = null
    if (!unlocked) {
      if (!met) lockReason = `解鎖條件：${def.unlock.label}`
      else if (!affordable) lockReason = `需要 ${cost.sp} 技能點與 ${cost.gold} 星幣`
    }
    return { unlocked, canUnlock: !unlocked && met && affordable, lockReason, equipped: this.coreTalent === id }
  }

  _unlockWithCost(def, label, onDone) {
    if (!this._skillUnlockMet(def)) return this._refuse(`尚未達成解鎖條件：${def.unlock.label}`)
    const cost = def.unlockCost
    if (this.skillPoints < cost.sp) return this._refuse(`技能點數不足（需要 ${cost.sp} 點）`)
    if (this.gold < cost.gold) return this._refuse(`星幣不足（需要 ${cost.gold} 星幣）`)
    this.skillPoints -= cost.sp
    this.gold -= cost.gold
    onDone()
    soundEngine.playBlessing()
    this._notify(`已解鎖${label}【${def.name}】！`, '#ffd870')
    this._saveState()
    return true
  }

  // 2 SP + gold once the condition (level / zone boss first clear / tower floor) is met. False when refused.
  unlockPassive(id) {
    soundEngine.unlock()
    const def = PASSIVE_MAP[id]
    if (!def || this.unlockedPassives[id]) return false
    return this._unlockWithCost(def, '被動', () => {
      this.unlockedPassives[id] = true
    })
  }

  unlockCoreTalent(id) {
    soundEngine.unlock()
    const def = CORE_TALENT_MAP[id]
    if (!def || this.unlockedCoreTalents[id]) return false
    return this._unlockWithCost(def, '核心天賦', () => {
      this.unlockedCoreTalents[id] = true
    })
  }

  // Common tail of every loadout edit: mirror into the active preset, refresh max HP (core talents), save.
  _afterLoadoutEdit() {
    this._syncActivePreset()
    this._recomputeMaxHp(false)
    this._saveState()
  }

  // Puts a passive into slot 0..2, or empties the slot with id = null. A passive already in another slot
  // swaps places. Refused during combat waves. Returns false (with a notification) on refusal.
  equipPassive(slotIndex, id) {
    soundEngine.unlock()
    const slot = Number(slotIndex)
    if (!Number.isInteger(slot) || slot < 0 || slot >= PASSIVE_SLOT_COUNT) return false
    const clearing = id === null || id === undefined || id === ''
    if (!clearing) {
      if (!PASSIVE_MAP[id]) return false
      if (!this.unlockedPassives[id]) return this._refuse(LOADOUT_TEXT.passiveLocked)
    }
    if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
    if (clearing) {
      if (!this.passives[slot]) return true
      this.passives[slot] = null
    } else {
      if (this.passives[slot] === id) return true
      const from = this.passives.indexOf(id)
      if (from >= 0) [this.passives[slot], this.passives[from]] = [this.passives[from], this.passives[slot]]
      else this.passives[slot] = id
      this._notify(`${PASSIVE_MAP[id].name} 已裝備到被動 ${slot + 1}`, '#8cf5c8')
    }
    soundEngine.playEquip()
    this._afterLoadoutEdit()
    return true
  }

  // Equips the core talent (null = unequip). Needs the slot to be open; 孤狼 refuses while a summon-type
  // skill is in the loadout.
  equipCoreTalent(id) {
    soundEngine.unlock()
    const clearing = id === null || id === undefined || id === ''
    if (!clearing) {
      if (!CORE_TALENT_MAP[id]) return false
      if (!this.unlockedCoreTalents[id]) return this._refuse(LOADOUT_TEXT.coreLocked)
      if (!this.coreSlotOpen) return this._refuse(LOADOUT_TEXT.coreSlotClosed)
    }
    if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
    if (clearing) {
      if (!this.coreTalent) return true
      this.coreTalent = null
    } else {
      if (this.coreTalent === id) return true
      if (id === 'lone_wolf' && hasSummonSkill(this.loadout)) return this._refuse(LOADOUT_TEXT.loneWolfNeedsNoSummon)
      this.coreTalent = id
      this._notify(`核心天賦：【${CORE_TALENT_MAP[id].name}】`, '#ffd870')
    }
    soundEngine.playEquip()
    this._afterLoadoutEdit()
    return true
  }

  // ---- presets: up to 3 full configurations (loadout, runes, passives, core talent) ----

  // The live config is the source of truth; the active preset just mirrors it.
  _syncActivePreset() {
    const p = this.presets.find((x) => x.id === this.activePresetId)
    if (!p) return
    p.loadout = [...this.loadout]
    p.skillRunes = { ...this.skillRunes }
    p.skillDualRunes = cloneDualRunes(this.skillDualRunes)
    p.passives = [...this.passives]
    p.coreTalent = this.coreTalent
    p.aiStrategy = cloneAiStrategy(this.aiStrategy)
  }

  // Loads a preset into the live config (ignores the combat rule: callers check it). Anything no longer
  // valid (locked, duplicate, lone_wolf + summon) falls back instead of corrupting the loadout.
  _applyPresetConfig(preset) {
    this._syncSkillCooldowns()
    const ids = Array.isArray(preset.loadout) ? preset.loadout.slice(0, 5) : []
    const ok = ids.length === 5 && new Set(ids).size === 5 && ids.every((id) => SKILL_MAP[id] && this.unlockedSkills[id])
    if (ok) {
      this.loadout = [...ids]
      for (let i = 0; i < 5; i++) this.cooldowns[String(i + 1)] = this.skillCooldowns[this.loadout[i]] || 0
      this._syncSkillCooldowns()
    }
    for (const def of SKILL_LIBRARY) {
      const r = preset.skillRunes && preset.skillRunes[def.id]
      this.skillRunes[def.id] = (this.unlockedRunes[def.id] || ['default']).includes(r) ? r : 'default'
    }
    this.skillDualRunes = normalizeSkillDualRunes(preset.skillDualRunes, this.skillRunes, this.unlockedDualRunes)
    const seen = new Set()
    this.passives = Array.from({ length: PASSIVE_SLOT_COUNT }, (_, i) => {
      const pid = Array.isArray(preset.passives) ? preset.passives[i] : null
      if (!PASSIVE_MAP[pid] || !this.unlockedPassives[pid] || seen.has(pid)) return null
      seen.add(pid)
      return pid
    })
    let core = CORE_TALENT_MAP[preset.coreTalent] && this.unlockedCoreTalents[preset.coreTalent] ? preset.coreTalent : null
    if (core === 'lone_wolf' && hasSummonSkill(this.loadout)) core = null
    this.coreTalent = core
    this.aiStrategy = normalizeAiStrategy(preset.aiStrategy)
    this._recomputeMaxHp(false)
    this._syncActivePreset()
  }

  // Entering an explore zone ('explore') or a zone boss / tower / trial ('combat') switches to the preset
  // carrying that mark. Silent no-op when none does or it is already active.
  _autoApplyPreset(mode) {
    const p = this.presets.find((x) => x.autoApply === mode)
    if (!p || p.id === this.activePresetId) return false
    this._syncActivePreset()
    this.activePresetId = p.id
    this._applyPresetConfig(p)
    this._notify(`已自動套用配置「${p.name}」`, '#8cf5c8')
    return true
  }

  selectPreset(id) {
    soundEngine.unlock()
    const p = this.presets.find((x) => x.id === id)
    if (!p) return this._refuse(LOADOUT_TEXT.presetMissing)
    if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
    if (id === this.activePresetId) return true
    this._syncActivePreset()
    this.activePresetId = id
    this._applyPresetConfig(p)
    soundEngine.playEquip()
    this._notify(`已切換配置：${p.name}`, '#8cf5c8')
    this._saveState()
    return true
  }

  // Allowed during combat (does not touch the live config). Names are trimmed to PRESET_NAME_MAX characters.
  renamePreset(id, name) {
    const p = this.presets.find((x) => x.id === id)
    if (!p) return this._refuse(LOADOUT_TEXT.presetMissing)
    const clean = Array.from(String(name ?? '').trim()).slice(0, PRESET_NAME_MAX).join('')
    if (!clean) return this._refuse(LOADOUT_TEXT.presetBadName)
    p.name = clean
    this._saveState()
    return true
  }

  // mode: 'explore' | 'combat' | null. A mode lives on one preset only: setting it clears it elsewhere.
  // Allowed during combat.
  setPresetAutoApply(id, mode) {
    const p = this.presets.find((x) => x.id === id)
    if (!p) return this._refuse(LOADOUT_TEXT.presetMissing)
    const m = mode === 'explore' || mode === 'combat' ? mode : null
    if (m) for (const other of this.presets) if (other.autoApply === m) other.autoApply = null
    p.autoApply = m
    this._saveState()
    return true
  }

  // New preset = copy of the active one (no auto-apply mark); it becomes the active preset.
  createPreset(name) {
    soundEngine.unlock()
    if (this.presets.length >= MAX_PRESETS) return this._refuse(LOADOUT_TEXT.presetMax)
    if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
    this._syncActivePreset()
    let n = 1
    while (this.presets.some((x) => x.id === `p${n}`)) n += 1
    const clean = Array.from(String(name ?? '').trim()).slice(0, PRESET_NAME_MAX).join('') || `配置 ${this.presets.length + 1}`
    const preset = makePreset(`p${n}`, clean, null, {
      loadout: this.loadout,
      skillRunes: this.skillRunes,
      skillDualRunes: this.skillDualRunes,
      passives: this.passives,
      coreTalent: this.coreTalent,
      aiStrategy: this.aiStrategy,
    })
    this.presets.push(preset)
    this.activePresetId = preset.id
    soundEngine.playEquip()
    this._notify(`已建立配置「${clean}」`, '#8cf5c8')
    this._saveState()
    return true
  }

  // Never the last one. Deleting the active preset switches to the first remaining one.
  deletePreset(id) {
    soundEngine.unlock()
    const idx = this.presets.findIndex((x) => x.id === id)
    if (idx < 0) return this._refuse(LOADOUT_TEXT.presetMissing)
    if (this.presets.length <= 1) return this._refuse(LOADOUT_TEXT.presetLast)
    if (!this._canEditLoadout()) return this._refuse(LOADOUT_TEXT.inCombat)
    this._syncActivePreset()
    const [removed] = this.presets.splice(idx, 1)
    if (removed.id === this.activePresetId) {
      this.activePresetId = this.presets[0].id
      this._applyPresetConfig(this.presets[0])
    }
    this._notify(`已刪除配置「${removed.name}」`, '#c4bddb')
    this._saveState()
    return true
  }

  // ---- v6 phase D: AFK AI strategy editor (presets + up to 6 priority rules) ----

  setAiStrategyPreset(presetId) {
    const def = AI_STRATEGY_PRESET_MAP[presetId]
    if (!def) return false
    this.aiStrategy = cloneAiStrategy({ preset: def.id, rules: def.rules })
    this._syncActivePreset()
    this._notify(`已套用掛機策略：${def.name}`, '#72ebff')
    this._saveState()
    return true
  }

  setAiStrategyRules(rules) {
    if (!Array.isArray(rules)) return false
    this.aiStrategy = normalizeAiStrategy({ preset: 'custom', rules })
    this._syncActivePreset()
    this._saveState()
    return true
  }

  addAiRule(rule = null) {
    const cur = this.aiStrategy?.rules || []
    if (cur.length >= AI_STRATEGY_MAX_RULES) return false
    const fallback = {
      id: nextId('airule'),
      enabled: true,
      condition: { type: 'hp_below', value: 55 },
      action: { type: 'cast_slot', value: '4' },
    }
    const norm = normalizeAiRule(rule ? { id: nextId('airule'), ...rule } : fallback, cur.length)
    if (!norm) return false
    this.aiStrategy = {
      preset: 'custom',
      rules: [...cur.map((r) => ({ ...r, condition: { ...r.condition }, action: { ...r.action } })), norm],
    }
    this._syncActivePreset()
    this._saveState()
    return true
  }

  updateAiRule(index, patch) {
    const cur = this.aiStrategy?.rules || []
    if (!Number.isInteger(index) || index < 0 || index >= cur.length || !patch || typeof patch !== 'object') return false
    const existing = cur[index]
    const nextCond = patch.condition
      ? {
          type: patch.condition.type ?? existing.condition.type,
          value:
            patch.condition.type && patch.condition.type !== existing.condition.type && patch.condition.value === undefined
              ? AI_CONDITION_MAP[patch.condition.type]?.defaultValue ?? null
              : patch.condition.value !== undefined
                ? patch.condition.value
                : existing.condition.value,
        }
      : { ...existing.condition }
    const nextAct = patch.action
      ? {
          type: patch.action.type ?? existing.action.type,
          value:
            patch.action.type && patch.action.type !== existing.action.type && patch.action.value === undefined
              ? AI_ACTION_MAP[patch.action.type]?.defaultValue ?? null
              : patch.action.value !== undefined
                ? patch.action.value
                : existing.action.value,
        }
      : { ...existing.action }
    const merged = normalizeAiRule(
      {
        id: existing.id,
        enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : existing.enabled,
        condition: nextCond,
        action: nextAct,
      },
      index
    )
    if (!merged) return false
    const nextRules = cur.map((r, i) => (i === index ? merged : { ...r, condition: { ...r.condition }, action: { ...r.action } }))
    this.aiStrategy = { preset: 'custom', rules: nextRules }
    this._syncActivePreset()
    this._saveState()
    return true
  }

  removeAiRule(index) {
    const cur = this.aiStrategy?.rules || []
    if (!Number.isInteger(index) || index < 0 || index >= cur.length) return false
    const nextRules = cur
      .filter((_, i) => i !== index)
      .map((r) => ({ ...r, condition: { ...r.condition }, action: { ...r.action } }))
    this.aiStrategy = { preset: 'custom', rules: nextRules }
    this._syncActivePreset()
    this._saveState()
    return true
  }

  moveAiRule(index, dir) {
    const cur = this.aiStrategy?.rules || []
    const step = dir < 0 ? -1 : dir > 0 ? 1 : 0
    const targetIdx = index + step
    if (!step || !Number.isInteger(index) || index < 0 || index >= cur.length || targetIdx < 0 || targetIdx >= cur.length) {
      return false
    }
    const nextRules = cur.map((r) => ({ ...r, condition: { ...r.condition }, action: { ...r.action } }))
    const tmp = nextRules[index]
    nextRules[index] = nextRules[targetIdx]
    nextRules[targetIdx] = tmp
    this.aiStrategy = { preset: 'custom', rules: nextRules }
    this._syncActivePreset()
    this._saveState()
    return true
  }

  _mobMatchesTargetType(mob, targetType) {
    if (!mob || !mob.alive) return false
    if (targetType === 'boss') return mob.kind === 'boss'
    if (targetType === 'priest') return mob.kind === 'warden'
    if (targetType === 'elite_plus') return mob.kind === 'boss' || mob.kind === 'warden' || Boolean(mob.affix) || mob.kind === 'guardian'
    return true
  }

  _mobHasStatus(mob, statusId) {
    if (!mob || !mob.alive) return false
    if (statusId === 'mark') return (mob.markTimer || 0) > 0
    if (statusId === 'frozen') return (mob.frozenTimer || 0) > 0
    return Boolean(mob.statuses && mob.statuses[statusId] && mob.statuses[statusId].stacks > 0)
  }

  _evalAiCondition(cond, ctx) {
    if (!cond) return false
    switch (cond.type) {
      case 'hp_below':
        return ctx.hpPct * 100 < (cond.value ?? 55)
      case 'has_shield':
        return ctx.hasShield
      case 'no_shield':
        return !ctx.hasShield
      case 'nearby_gte':
        return ctx.nearbyCount >= (cond.value ?? 3)
      case 'target_is':
        return Boolean(ctx.target && this._mobMatchesTargetType(ctx.target, cond.value))
      case 'target_has_status':
        return Boolean(ctx.target && this._mobHasStatus(ctx.target, cond.value))
      case 'resonance_full':
        return ctx.resonanceFull
      default:
        return false
    }
  }

  _getAiFocusPreference(target, alive) {
    const rules = this.aiStrategy?.rules || []
    if (rules.length === 0) return null
    const hero = this.hero
    const hpPct = hero.maxHp > 0 ? hero.hp / hero.maxHp : 1
    const nearbyCount = alive.filter((m) => dist(hero.x, hero.y, m.x, m.y) <= 16 + m.radius).length
    const ctx = {
      hpPct,
      hasShield: hero.shield > 0,
      nearbyCount,
      target,
      resonanceFull: this.resonance >= this._ultCost() && this.cooldowns.ult <= 0,
    }
    for (const r of rules) {
      if (!r || !r.enabled || r.action?.type !== 'focus_target') continue
      if (this._evalAiCondition(r.condition, ctx)) return r.action.value || 'elite_plus'
    }
    return null
  }

  // ==================== BLACKSMITH (UNIFIED SLOT ENHANCE + PITY, CRAFT, REFORGE) ====================

  getEnhanceInfo(slotKey) {
    const slotDef = EQUIP_SLOTS.find((s) => s.key === slotKey)
    if (!slotDef) return null
    const item = this.equipment[slotKey] || null
    const enh = this.getSlotEnhance(slotKey)
    const isMax = enh >= MAX_ENHANCE
    // Unified slot enhancement cost: depends only on slot level (fair across all gear tiers)
    const costGold = isMax ? 0 : Math.round(600 * (enh + 1))
    const costCrystals = isMax ? 0 : Math.round(60 + enh * 50)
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
      slotLabel: slotDef.label,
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

  // Any zone's rare material that can afford targeted set crafting (prefers first affordable, else most-owned, else zone 1).
  _pickRareMaterialForCraft(qty = 20) {
    for (const z of EXPLORE_ZONES) {
      if ((this.materials[z.rareMaterial] || 0) >= qty) return z.rareMaterial
    }
    let bestId = EXPLORE_ZONES[0].rareMaterial
    let bestQty = this.materials[bestId] || 0
    for (const z of EXPLORE_ZONES) {
      const q = this.materials[z.rareMaterial] || 0
      if (q > bestQty) {
        bestQty = q
        bestId = z.rareMaterial
      }
    }
    return bestId
  }

  enhanceSlot(slotKey) {
    soundEngine.unlock()
    const info = this.getEnhanceInfo(slotKey)
    if (!info) return { ok: false, success: false }
    const label = `${info.slotLabel}槽位`
    if (info.isMax) {
      this._notify(`${label}已達最高強化 +${MAX_ENHANCE}`, '#ffd670')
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

    const prevResTier = this.getSetResonanceTier()
    const succeeded = Math.random() * 100 < info.successRate
    if (succeeded) {
      const nextEnh = info.enhance + 1
      this.slotEnhance[slotKey] = nextEnh
      if (this.equipment[slotKey]) this.equipment[slotKey].enhance = 0
      this.enhancePity[slotKey] = 0
      this._recomputeMaxHp(false)
      soundEngine.playForge(true)
      const nextResTier = this.getSetResonanceTier()
      const totalEnh = this.getTotalSlotEnhance()
      if (nextResTier > prevResTier) {
        const tierDef = SET_RESONANCE_TIERS.find((t) => t.tier === nextResTier)
        this._notify(
          `✦ 總部位強化達 +${totalEnh}！解鎖【套裝${tierDef?.name || '共鳴'}】效果！`,
          tierDef?.color || '#ffd870'
        )
      } else {
        this._notify(`⚒ 部位強化成功！${label} 強化至 +${nextEnh}（換裝永久繼承）！`, '#ffd870')
      }
      this._saveState()
      return { ok: true, success: true, enhance: nextEnh, totalSlotEnhance: totalEnh, setResonanceTier: nextResTier }
    }

    // Non-destructive failure + +12% pity bonus
    this.enhancePity[slotKey] = (this.enhancePity[slotKey] || 0) + 1
    const nextRate = Math.min(100, info.baseRate + this.enhancePity[slotKey] * 12)
    soundEngine.playForge(false)
    this._notify(`⚒ 部位強化未突破（等級未受損），保底成功率提升至 ${nextRate}%！`, '#ff9d5c')
    this._saveState()
    return { ok: true, success: false, enhance: info.enhance }
  }

  getCraftCost(guaranteedMythic = false, setId = null) {
    const towerTier = Math.max(1, Math.floor(this.highestTowerFloor / 2) + 1)
    const cleared = this._highestClearedZone()
    const tier = Math.max(towerTier, cleared ? cleared.dropTier : 1)
    const cost = guaranteedMythic
      ? { tier, gold: Math.round(25000 * econScale(tier)), crystals: Math.round(1500 * econScale(tier)), cores: 3 }
      : { tier, gold: Math.round(4000 * econScale(tier)), crystals: Math.round(300 * econScale(tier)), cores: 0 }
    const materials = {}
    const validSet = setId && GEAR_SETS[setId] ? setId : null
    if (validSet) {
      const baseQty = SET_CRAFT_MATERIAL[validSet]?.qty || 20
      const qty = guaranteedMythic ? baseQty * 2 : baseQty
      const matId = this._pickRareMaterialForCraft(qty)
      materials[matId] = qty
    }
    let requiresBossClear = false
    if (guaranteedMythic) {
      if (cleared) {
        materials[cleared.trophyMaterial] = (materials[cleared.trophyMaterial] || 0) + 1
      } else {
        requiresBossClear = true
      }
    }
    cost.setId = validSet
    cost.materials = materials
    cost.requiresBossClear = requiresBossClear
    if (guaranteedMythic) {
      const pity = clamp(Math.floor(this.mythicCraftPity || 0), 0, 3)
      cost.mythicPity = pity
      cost.mythicRate = Math.min(100, 40 + pity * 20)
    }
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

    let rarity
    let pityNote = ''
    if (guaranteedMythic) {
      const rate = (cost.mythicRate ?? 40) / 100
      if (Math.random() < rate) {
        rarity = 'mythic'
        this.mythicCraftPity = 0
      } else {
        rarity = 'legendary'
        this.mythicCraftPity = Math.min(3, (this.mythicCraftPity || 0) + 1)
        const nextRate = Math.min(100, 40 + this.mythicCraftPity * 20)
        pityNote = `（神話保底累進 → 下次 ${nextRate}%）`
      }
    } else {
      rarity = Math.random() < 0.25 ? 'legendary' : 'epic'
    }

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
    this._bagRev = (this._bagRev || 0) + 1
    soundEngine.playForge(true)
    soundEngine.playLoot(item.rarity)
    const rInfo = RARITIES[item.rarity]
    this._notify(`⚒ 打造成功！獲得 [${rInfo.label}] ${item.name}${pityNote}`, rInfo.color)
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
      const tier = this._getProgressDropTier()
      const roll = Math.random()
      const rarity = roll < 0.1 ? 'mythic' : roll < 0.48 ? 'legendary' : 'epic'
      const gear = generateItem(tier, rarity, null, 0.15, null)
      if (!gear.setId && !gear.aspect) {
        gear.aspect = rollRandomAspect()
      }
      this._storeItemOrSalvage(gear, { protectRare: true })
      soundEngine.playChest()
      soundEngine.playLoot(gear.rarity)
      const rInfo = RARITIES[gear.rarity]
      this._notify(`🎁 開出 T${tier} [${rInfo.label}] ${gear.name}！`, rInfo.color)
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
    // Preserve any legacy item enhancement into the unified slot level (never lose progress)
    const carryEnh = Math.max(this.slotEnhance[item.slot] || 0, prev?.enhance || 0, item.enhance || 0)
    if (carryEnh > (this.slotEnhance[item.slot] || 0)) this.slotEnhance[item.slot] = clamp(carryEnh, 0, MAX_ENHANCE)
    item.enhance = 0
    if (prev) prev.enhance = 0
    this.equipment[item.slot] = item
    this.inventory.splice(idx, 1)
    if (prev) {
      this.inventory.splice(idx, 0, prev)
    }
    this._bagRev += 1
    this._gearRev += 1
    if (this.onboarding) this.onboarding.equippedOrSpent = true
    this._recomputeMaxHp(false)
    if (this._quietEquip) return true
    soundEngine.playEquip()
    const slotEnh = this.getSlotEnhance(item.slot)
    this._notify(
      slotEnh > 0 ? `已裝備：${item.name}（自動繼承部位 +${slotEnh}）` : `已裝備：${item.name}`,
      (RARITIES[item.rarity] || RARITIES.rare).color
    )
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
    this._bagRev += 1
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
    this._bagRev += 1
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
    this._bagRev += 1
    const gain = this._getItemSalvageCrystals(item)
    this.crystals += gain
    soundEngine.playUiClick()
    this._notify(`分解 ${item.name} 獲得 +${gain} 星晶`, '#72ebff')
    this._saveState()
    return true
  }

  // An unlocked bag item that would raise the item power of its slot over what is worn now.
  _isGearUpgrade(item) {
    if (!item?.slot) return false
    return getItemPower(item) > getItemPower(this.equipment[item.slot])
  }

  _matchBulkDispose(item, { maxRarity = 'rare', obsoleteOnly = false } = {}) {
    if (!item || item.locked) return false
    // One-click clean-up never throws away an upgrade over the worn piece (v7.4).
    if (this._isGearUpgrade(item)) return false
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

  _countProtectedUpgrades(maxRarity) {
    let n = 0
    for (const item of this.inventory) {
      if (!item || item.locked || !this._isGearUpgrade(item)) continue
      const rank = RARITIES[item.rarity]?.rank || 1
      if (maxRarity === 'all' || !maxRarity || rank <= (RARITIES[maxRarity]?.rank || 2)) n += 1
    }
    return n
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
      protectedUpgrades: obsoleteOnly ? 0 : this._countProtectedUpgrades(maxRarity),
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

    const kept = obsoleteOnly ? 0 : this._countProtectedUpgrades(maxRarity)
    const keptTxt = kept > 0 ? `（保留 ${kept} 件可提升戰力的裝備）` : ''
    if (count > 0) {
      this._bagRev += 1
      if (mode === 'sell') {
        this.gold += gold
        soundEngine.playCoin()
        this._notify(`批量販售 ${count} 件裝備，獲得 +${gold} 星幣${keptTxt}`, '#ffd670')
      } else {
        this.crystals += crystals
        soundEngine.playUiClick()
        this._notify(`批量分解 ${count} 件裝備，獲得 +${crystals} 星晶${keptTxt}`, '#72ebff')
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

  // Unit direction that leaves telegraph t fastest (sidestep for lines / cones).
  _escapeDirection(t) {
    const hx = this.hero.x
    const hy = this.hero.y
    let dx = hx - t.x
    let dy = hy - t.y
    if (t.shape === 'line' || t.shape === 'cone') {
      const ang = t.angle ?? Math.atan2((t.y2 ?? t.y) - t.y, (t.x2 ?? t.x) - t.x)
      const px = -Math.sin(ang)
      const py = Math.cos(ang)
      const side = (hx - t.x) * px + (hy - t.y) * py >= 0 ? 1 : -1
      dx = px * side
      dy = py * side
    } else if (t.shape === 'ring') {
      const d = Math.hypot(dx, dy)
      const inner = t.innerRadius ?? t.radius * 0.5
      if (d < (inner + t.radius) / 2) {
        dx = -dx
        dy = -dy
      }
    }
    // keep away from walls: if the escape points out of bounds, flip it
    const nx = hx + dx * 6
    const ny = hy + dy * 6
    if (nx < WORLD_BOUNDS.minX + 2 || nx > WORLD_BOUNDS.maxX - 2) dx = -dx
    if (ny < WORLD_BOUNDS.minY + 2 || ny > WORLD_BOUNDS.maxY - 2) dy = -dy
    const len = Math.hypot(dx, dy)
    if (len < 1e-3) return { dx: 1, dy: 0 }
    return { dx: dx / len, dy: dy / len }
  }

  _isHeroInsideTelegraph() {
    return Boolean(this._telegraphThreateningHero())
  }

  // The soonest-resolving telegraph the hero stands in (safe zones excluded), or null.
  _telegraphThreateningHero(pad = 1.2) {
    let best = null
    for (const t of this.telegraphs) {
      if (t.shape === 'safezone') continue
      if (!pointInTelegraph(t, this.hero.x, this.hero.y, pad)) continue
      if (!best || t.duration - t.elapsed < best.duration - best.elapsed) best = t
    }
    return best
  }

  // opts.noPerfect: the AFK auto-battle dash never counts as a perfect dodge.
  // opts.noCancel: AFK auto-battle never triggers manual dash-cancel bonus.
  // opts.dir: { dx, dy } dash direction override.
  dash(opts = {}) {
    if (this._eclipsePaused()) return false
    soundEngine.unlock()
    if (this.hero.isDead || this.cooldowns.dash > 0) return false

    if (this._chargeState) this.cancelSkillCharge()

    const isCombat = this.scene === 'combat'
    const isPerfect = isCombat && !opts.noPerfect && this._isHeroInsideTelegraph()
    const isCancel = isCombat && !opts.noCancel && !opts.auto && this._skillRecoveryTimer > 0

    const dir = opts.dir || this._getDesiredDirection()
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

    if (isCancel) {
      this._skillRecoveryTimer = 0
      this._cancelableSkillId = null
      this._cancelFlashTimer = 0.45
      this._basicAtkTimer = Math.min(this._basicAtkTimer, 0.08)
      this._gainResonance(MANUAL_TECH_TUNING.cancelResonance)
      const cancelStats = this._computeStats()
      if (cancelStats.chronoCancelCdRefund > 0) {
        this._reduceSkillCooldowns(cancelStats.chronoCancelCdRefund) // 時潮 4件: 取消返還全技能 0.8s CD
      }
      this.statsTotals.dashCancels = (this.statsTotals.dashCancels || 0) + 1
      this._spawnVfx({
        type: 'dash_cancel',
        x: startX,
        y: startY,
        x2: targetX,
        y2: targetY,
        radius: 12,
        color: '#8cf5ff',
        duration: 0.36,
      })
      this._spawnParticles(startX, startY, 12, '#8cf5ff', 'spark', 18)
      this._spawnFloatingText(
        `⚡ 取消 +${MANUAL_TECH_TUNING.cancelResonance} 共鳴`,
        this.hero.x,
        this.hero.y - (isPerfect ? 9.5 : 5.5),
        '#8cf5ff',
        14,
        true,
        false,
        'status'
      )
    }

    if (isPerfect) {
      this._hitStop(0.08)
      this.timeScale = 0.22
      this._gainResonance(26)
      this._critBuffTimer = 4.0
      this._reduceSkillCooldowns(1.4)
      this.statsTotals.perfectDodges += 1
      if (this.stageModeId === 'eclipse') {
        this.eclipseDodges++
        const target = this.mobs.find(m => m.alive && m.id === this.targetId) || this.mobs.find(m => m.alive)
        if (target) this._dropMeteorAt(target.x, target.y, 2.4, '#ffc568', 13, 2)
      }
      if (this._hasPassive('perfectionist')) this._perfectTimer = PASSIVE_TUNING.perfectionistDuration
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

  // ---- helpers shared by the skill casts ----

  // Densest enemy cluster within `radius`: { x, y, count } (centroid of the members), or null.
  _densestClusterPoint(radius = 13) {
    const alive = this.mobs.filter((m) => m.alive && m.kind !== 'treasure_imp')
    const pool = alive.length > 0 ? alive : this.mobs.filter((m) => m.alive)
    let best = null
    for (const m of pool) {
      let count = 0
      let n = 0
      let sx = 0
      let sy = 0
      for (const o of pool) {
        if (dist(m.x, m.y, o.x, o.y) <= radius) {
          count += o.kind === 'boss' ? 3 : 1
          n += 1
          sx += o.x
          sy += o.y
        }
      }
      const dh = dist(this.hero.x, this.hero.y, m.x, m.y)
      if (!best || count > best.count || (count === best.count && dh < best.dh)) {
        best = { x: sx / n, y: sy / n, count, dh }
      }
    }
    return best ? { x: best.x, y: best.y, count: best.count } : null
  }

  // Where a mouse-targeted skill lands: explicit aim > auto cluster > pointer position.
  _resolveSkillAim(opts, radius, fallbackTarget) {
    if (opts.aim) return { x: opts.aim.x, y: opts.aim.y }
    if (opts.auto) {
      const c = this._densestClusterPoint(radius)
      if (c) return { x: c.x, y: c.y }
      if (fallbackTarget) return { x: fallbackTarget.x, y: fallbackTarget.y }
    }
    return {
      x: clamp(this.pointerWorld.x, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3),
      y: clamp(this.pointerWorld.y, WORLD_BOUNDS.minY + 3, WORLD_BOUNDS.maxY - 3),
    }
  }

  // ---- v6 phase D: manual techniques (chain, charge, dash-cancel) ----

  isSkillChargeable(keyOrSkillId) {
    const id = SKILL_MAP[keyOrSkillId] ? keyOrSkillId : this._slotSkillId(keyOrSkillId)
    if (!id) return false
    if (id === 'rift_pierce' || id === 'meteor') return true
    const def = SKILL_MAP[id]
    if (def && def.type === 'slash') {
      const pair = this.getSkillDualRunes(id)
      if (pair.form === 'heavy_strike' && this.getDualRuneRank('heavy_strike') >= 1) return true
    }
    return false
  }

  getSkillChargeMaxTime() {
    const mult = this._computeStats().chargeTimeMult || 1
    return Number((MANUAL_TECH_TUNING.chargeMaxTime * mult).toFixed(2))
  }

  beginSkillInput(key) {
    if (this._eclipsePaused()) return false
    soundEngine.unlock()
    if (this.scene !== 'combat') return this.castSkill(key)
    const k = String(key)
    const skillId = this._slotSkillId(k)
    const skill = skillId ? SKILL_MAP[skillId] : null
    if (!skill || this.hero.isDead) return false
    if ((this.cooldowns[k] || 0) > 0) return false
    if (!this.isSkillChargeable(skillId)) return this.castSkill(k)
    if (this._chargeState && this._chargeState.key === k) return true
    const maxTime = this.getSkillChargeMaxTime()
    this._chargeState = {
      key: k,
      skillId,
      elapsed: 0,
      maxTime,
      holdAfterFull: 0,
      ratio: 0,
      full: false,
      color: skill.color || '#ffd870',
    }
    this.hero.chargeRatio = 0
    this.hero.chargeFull = false
    this.hero.chargeColor = this._chargeState.color
    return true
  }

  releaseSkillInput(key = null, opts = {}) {
    if (!this._chargeState) return false
    if (key != null && String(key) !== this._chargeState.key) return false
    const st = this._chargeState
    this._chargeState = null
    this.hero.chargeRatio = 0
    this.hero.chargeFull = false
    this.hero.chargeColor = null
    const ratio = st.elapsed < MANUAL_TECH_TUNING.chargeTapThreshold ? 0 : st.ratio
    return this.castSkill(st.key, { ...opts, chargeRatio: ratio })
  }

  cancelSkillCharge() {
    if (!this._chargeState) return false
    this._chargeState = null
    this.hero.chargeRatio = 0
    this.hero.chargeFull = false
    this.hero.chargeColor = null
    return true
  }

  _updateManualTech(dt) {
    if (this._chainWindow > 0) this._chainWindow = Math.max(0, this._chainWindow - dt)
    if (this._chainTimer > 0) {
      this._chainTimer = Math.max(0, this._chainTimer - dt)
      if (this._chainTimer <= 0) {
        this._chainStacks = 0
        this._chainLastType = null
        this._chainWindow = 0
      }
    }
    if (this._skillRecoveryTimer > 0) {
      this._skillRecoveryTimer = Math.max(0, this._skillRecoveryTimer - dt)
      if (this._skillRecoveryTimer <= 0) this._cancelableSkillId = null
    }
    if (this._cancelFlashTimer > 0) this._cancelFlashTimer = Math.max(0, this._cancelFlashTimer - dt)

    if (this._chargeState) {
      const st = this._chargeState
      if (this.hero.isDead || this.scene !== 'combat') {
        this.cancelSkillCharge()
        return
      }
      st.elapsed += dt
      st.ratio = clamp(st.elapsed / Math.max(0.1, st.maxTime), 0, 1)
      const wasFull = st.full
      st.full = st.ratio >= 0.999
      this.hero.chargeRatio = st.ratio
      this.hero.chargeFull = st.full
      this.hero.chargeColor = st.color
      if (st.full && !wasFull) {
        soundEngine.playEquip()
        this._spawnParticles(this.hero.x, this.hero.y, 10, '#ffd870', 'diamond', 14)
      }
      if (st.full) {
        st.holdAfterFull += dt
        if (st.holdAfterFull >= MANUAL_TECH_TUNING.chargeHoldAutoRelease) {
          this.releaseSkillInput(st.key)
        }
      }
    } else if (this.hero.chargeRatio > 0 || this.hero.chargeFull) {
      this.hero.chargeRatio = 0
      this.hero.chargeFull = false
      this.hero.chargeColor = null
    }
  }

  // key: loadout slot '1'..'5'. opts: { auto: true } (auto-battle: clustered aim, 0.3 s late),
  // { aim: { x, y } } overrides the mouse position for mouse-targeted skills,
  // { chargeRatio: 0..1 } applies charge scaling for chargeable skills.
  castSkill(key, opts = {}) {
    if (this._eclipsePaused()) return false
    soundEngine.unlock()
    if (this.scene !== 'combat') {
      this._notify('據點為安全區，請前往星界傳送門出擊！', '#72ebff')
      return false
    }
    const k = String(key)
    const skillId = this._slotSkillId(k)
    const skill = skillId ? SKILL_MAP[skillId] : null
    if (!skill || this.hero.isDead) return false
    if ((this.cooldowns[k] || 0) > 0) return false

    if (this._chargeState) this.cancelSkillCharge()

    const levelMult = this._skillLevelMult(skillId)
    const lvl = this.skillLevels[skillId] || 1
    const rune = this._getSkillRune(skillId)
    const chargeRatio = this.isSkillChargeable(skillId) ? clamp(Number(opts.chargeRatio) || 0, 0, 1) : 0
    const fullCharge = chargeRatio >= 0.99
    const mods = this.getEffectiveSkillMods(skillId, { chargeRatio })
    const stats = this._computeStats()
    const target = this._ensureValidTarget()

    // Chain lightning needs something to jump to: refuse without spending the cooldown
    if (skillId === 'arc_chain' && !this._findNearestMob(this.hero.x, this.hero.y, skill.range * mods.rangeMult + 6)) return false

    // v6 phase D + v7 sets: Chain combo — chaining a different skill type within 0.8 s increments stacks
    const chainMax = stats.chainMaxStacks
    if (this._chainTimer > 0 && this._chainWindow > 0 && this._chainLastType && this._chainLastType !== skill.type) {
      this._chainStacks = Math.min(chainMax, this._chainStacks + 1)
    }
    const perStack = MANUAL_TECH_TUNING.chainDmgPerStack + (stats.chainDmgPerStackBonus || 0)
    const chainMult = 1 + this._chainStacks * perStack
    mods.dmgMult *= chainMult
    this._chainLastType = skill.type
    this._chainWindow = MANUAL_TECH_TUNING.chainWindow
    this._chainTimer = MANUAL_TECH_TUNING.chainDecay

    // v6 phase D + v7 Titan set: Charge scaling for 斷空突刺 / 星隕術 & 蓄能 / 星鑄
    if (skillId === 'rift_pierce' && chargeRatio > 0) {
      mods.dmgMult *= 1 + (MANUAL_TECH_TUNING.riftPierceChargeDmgMult - 1) * chargeRatio
    }
    if (skillId === 'meteor' && chargeRatio > 0) {
      mods.rangeMult *= 1 + MANUAL_TECH_TUNING.meteorChargeRadiusBonus * chargeRatio
    }
    if (fullCharge && stats.titanFullChargeDmgMult > 1) {
      mods.dmgMult *= stats.titanFullChargeDmgMult
    }
    const chargeStaggerBonus =
      (fullCharge && this._hasPassive('focus') ? PASSIVE_TUNING.focusStagger : 0) +
      (fullCharge ? stats.titanFullChargeStaggerBonus || 0 : 0)
    const chargeGuaranteedCrit = Boolean(fullCharge && stats.titanFullChargeAwaken)
    if (fullCharge && stats.titanFullChargeAwaken) {
      this._gainResonance(10) // 星鑄覺醒 III: 滿蓄力回復 10 共鳴並必暴
    }
    if (fullCharge) {
      this._spawnVfx({
        type: 'charge_release',
        x: this.hero.x,
        y: this.hero.y,
        radius: 14,
        color: skill.color || '#ffd870',
        duration: 0.42,
      })
      this._spawnParticles(this.hero.x, this.hero.y, 16, '#ffd870', 'diamond', 20)
      this._spawnFloatingText(
        chargeStaggerBonus > 0 ? `◎ 滿蓄力！破韌 +${chargeStaggerBonus}` : '◎ 滿蓄力！',
        this.hero.x,
        this.hero.y - 6.5,
        '#ffd870',
        15,
        true,
        false,
        'status'
      )
    }

    // Apply exact Rune & Set CD trade-offs (legacy + phase C dual runes + v7 Titan/Chrono sets)
    let baseCd = this._skillBaseCd(skillId)
    if (skillId === 'slash' && rune === 'tri_wave' && !mods.form) baseCd += 0.8
    if (skillId === 'shield' && rune === 'flame_thorns' && !mods.form) baseCd += 1.5
    if (skillId === 'summon' && rune === 'railgun' && !mods.form) baseCd += 2.5
    baseCd *= mods.cdMult * (stats.titanCdPenaltyMult || 1)
    if ((skill.type === 'spell' || skill.type === 'support') && stats.chronoSpellSupportCdMult < 1) {
      baseCd *= stats.chronoSpellSupportCdMult
    }

    const cdFactor = 1 / (1 + stats.haste / 120)
    let finalCd = Number((baseCd * cdFactor).toFixed(2))
    if (stats.chronoCastRefundChance > 0 && Math.random() < stats.chronoCastRefundChance) {
      finalCd = Number((finalCd * 0.85).toFixed(2)) // 時潮共鳴 II: 25% 機率立即返還 15% 冷卻
    }
    this.cooldowns[k] = finalCd
    this._cooldownMax[k] = finalCd
    this.skillCooldowns[skillId] = finalCd
    this._gainResonance(skill.resonance)
    this._castResonancePending =
      mods.resonanceMult > 1 ? { skillId, bonus: skill.resonance * (mods.resonanceMult - 1) } : null

    if (target) {
      this.hero.aimAngle = Math.atan2(target.y - this.hero.y, target.x - this.hero.x)
      this.hero.facing = target.x >= this.hero.x ? 'right' : 'left'
    }

    const ctx = {
      k,
      skillId,
      skill,
      lvl,
      levelMult,
      rune,
      mods,
      stats,
      target,
      opts,
      cdFactor,
      chargeRatio,
      fullCharge,
      chargeStaggerBonus,
      chargeGuaranteedCrit,
      echo: null,
    }
    switch (skillId) {
      case 'slash':
        this._castSlash(ctx)
        break
      case 'nova':
        this._castNova(ctx)
        break
      case 'shield':
        this._castShield(ctx)
        break
      case 'heal':
        this._castHeal(ctx)
        break
      case 'summon':
        this._castSummon(ctx)
        break
      case 'rift_pierce':
        this._castRiftPierce(ctx)
        break
      case 'whirl':
        this._castWhirl(ctx)
        break
      case 'meteor':
        this._castMeteor(ctx)
        break
      case 'arc_chain':
        this._castArcChain(ctx)
        break
      case 'thunder_field':
        this._castThunderField(ctx)
        break
      case 'parry':
        this._castParry(ctx)
        break
      case 'decoy':
        this._castDecoy(ctx)
        break
      case 'blade_orbit':
        this._castBladeOrbit(ctx)
        break
      case 'gravity_well':
        this._castGravityWell(ctx)
        break
      case 'sanctuary':
        this._castSanctuary(ctx)
        break
      case 'blood_fury':
        this._castBloodFury(ctx)
        break
      default:
        break
    }

    // 裂界迴響 aspect: every spell-type skill leaves a 65% aftershock 0.55 s later
    if (ctx.echo && skill.type === 'spell' && this._hasAspect('nova_echo')) this._queueSpellEcho(ctx)
    // v6 phase C: 迴響 form rune adds a 0.55 s aftershock (scales with rune rank)
    if (ctx.echo && skill.type === 'spell' && mods.aftershockMult > 0) {
      this._queueSpellEcho(ctx, { mult: mods.aftershockMult, isRuneAftershock: true })
    }
    // v6 phase C: guard form runes (荊棘 / 疾行 / 爆裂) apply across all guard skills
    if (skill.type === 'guard') {
      const guardDur = skillId === 'shield' ? 6.5 : skillId === 'decoy' ? 4.0 : 2.5
      if (mods.hasThorns) {
        this._flameThornsTimer = Math.max(this._flameThornsTimer, guardDur)
        this._flameThornsTick = Math.min(this._flameThornsTick || 0.35, 0.35)
        this._flameThornsBurn = Math.min(this._flameThornsBurn || 0.5, 0.5)
        this._thornsLegacy = false
        this._thornsRadius = DUAL_RUNE_TUNING.thornsRadius * mods.thornsScale
        this._thornsMult = DUAL_RUNE_TUNING.thornsTickMult * mods.thornsScale
      }
      if (mods.swiftGuardBonus > 0) {
        this._swiftGuardTimer = Math.max(this._swiftGuardTimer, guardDur)
        this._swiftGuardBonus = mods.swiftGuardBonus
      }
      if (mods.burstGuardScale > 0 && skillId === 'shield') {
        this._burstGuardPending = { skillId, scale: mods.burstGuardScale, levelMult, dmgMult: mods.dmgMult }
      }
    }
    // v6 phase C: support 共享 form rune empowers active summons and draws link VFX
    if (skill.type === 'support' && mods.shareSummonBonus > 0) {
      this._triggerSupportShare(mods.shareSummonBonus, 6.0 * mods.durMult, skill.color)
    }

    // Meteor Proc Aspect: 35% chance on skill cast -> 1.3x AoE
    if (this._hasAspect('meteor_proc') && Math.random() < 0.35) {
      const mTarget = target && target.alive ? target : this._findNearestMob(this.hero.x, this.hero.y, 45)
      if (mTarget) {
        this._dropMeteorAt(mTarget.x, mTarget.y, 1.3, '#ff945e', 12, 2)
      }
    }

    // v6 phase D: open dash-cancel recovery window
    this._skillRecoveryTimer = Math.max(MANUAL_TECH_TUNING.cancelMinRecovery, this.hero.actionTimer || 0)
    this._cancelableSkillId = skillId

    return true
  }

  _triggerGuardBurst(skillId, shieldLeft, scale = 1, levelMult = 1, dmgMult = 1) {
    if (this.scene !== 'combat') return
    const stats = this._computeStats()
    const radius = DUAL_RUNE_TUNING.burstGuardRadius * (1 + (scale - 1) * 0.4)
    const rawFromShield = shieldLeft > 0 ? shieldLeft * DUAL_RUNE_TUNING.burstGuardShieldMult * scale : 0
    const mult =
      rawFromShield > 0
        ? Math.max(0.5, (rawFromShield / Math.max(1, stats.atk)) * dmgMult)
        : DUAL_RUNE_TUNING.burstGuardFallbackMult * scale * levelMult * dmgMult
    soundEngine.playNova()
    this._addShake(0.38)
    this._spawnVfx({ type: 'guard_burst', x: this.hero.x, y: this.hero.y, radius, color: '#ffd166', duration: 0.48 })
    this._spawnParticles(this.hero.x, this.hero.y, 18, '#ffd166', 'spark', 22)
    this._spawnFloatingText('✹ 護盾爆裂！', this.hero.x, this.hero.y - 5, '#ffd166', 15, true, false)
    for (const mob of this.mobs.slice()) {
      if (mob.alive && dist(this.hero.x, this.hero.y, mob.x, mob.y) <= radius + mob.radius) {
        this._damageMob(mob, mult, {
          isSkill: true,
          isProc: true,
          staggerDmg: 16,
          color: '#ffd166',
          sourceSkillId: skillId,
        })
      }
    }
  }

  _triggerSupportShare(bonus, dur, color = '#a8f0ff') {
    this._shareSummonTimer = Math.max(this._shareSummonTimer, dur)
    this._shareSummonBonus = Math.max(this._shareSummonBonus, bonus)
    const links = [
      ...this.sentinels.map((s) => ({ x: s.x, y: s.y })),
      ...this.orbitBlades.slice(0, 3).map((b) => ({ x: b.x, y: b.y })),
      ...this.zones.filter((z) => z.kind === 'black_hole').map((z) => ({ x: z.x, y: z.y })),
    ]
    for (const t of links) {
      this._spawnVfx({
        type: 'support_share',
        x1: this.hero.x,
        y1: this.hero.y,
        x2: t.x,
        y2: t.y,
        color,
        duration: 0.65,
      })
    }
  }

  _fireTriWave(skillId, levelMult, mods, baseMult, color = '#6ceeff', extraStagger = 0) {
    this._addShake(0.24)
    this._spawnVfx({
      type: 'slash',
      x: this.hero.x,
      y: this.hero.y,
      angle: this.hero.aimAngle,
      radius: 14,
      color,
      duration: 0.28,
    })
    const waveMult = (baseMult || DUAL_RUNE_TUNING.triWaveMult) * levelMult * mods.dmgMult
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
        color,
        size: 3.4,
        friendly: true,
        piercing: true,
        kind: 'crescent',
        trail: [],
        _hitIds: [],
        _mult: waveMult,
        _stagger: 10 + (extraStagger || 0),
        _applyMark: false,
        _isSkill1: true,
        _sourceSkillId: skillId,
        _life: 1.15,
      })
    }
  }

  _queueSpellEcho(ctx, { mult = 0.65, isRuneAftershock = false } = {}) {
    const { skillId, levelMult, mods, echo } = ctx
    const delay = (isRuneAftershock ? DUAL_RUNE_TUNING.aftershockDelay : 0.55) + (echo.delay || 0)
    const r = echo.radius * 0.9
    if (isRuneAftershock) {
      this._spawnVfx({ type: 'aftershock', x: echo.x, y: echo.y, radius: r, color: '#d49cff', duration: delay + 0.45, delay })
    }
    this._delayedEvents.push({
      delay,
      fn: () => {
        if (this.scene !== 'combat') return
        soundEngine.playNova()
        this._addShake(0.3)
        this._spawnVfx({
          type: isRuneAftershock ? 'aftershock' : 'nova',
          x: echo.x,
          y: echo.y,
          radius: r,
          color: '#d49cff',
          duration: 0.45,
          delay: 0,
        })
        this._spawnParticles(echo.x, echo.y, 16, '#d49cff', 'diamond', 20)
        this._spawnFloatingText(isRuneAftershock ? '◈ 餘震！' : '◈ 裂界迴響！', echo.x, echo.y - 5, '#d49cff', 14, true, false)
        for (const mob of this.mobs.slice()) {
          if (mob.alive && dist(echo.x, echo.y, mob.x, mob.y) <= r + mob.radius) {
            this._damageMob(mob, echo.mult * mult * levelMult * (mods ? mods.dmgMult : 1), {
              isSkill: true,
              isProc: true,
              staggerDmg: 16,
              color: '#d49cff',
              sourceSkillId: isRuneAftershock ? skillId : null,
            })
          }
        }
      },
    })
  }

  _castSlash({ skillId, skill, levelMult, rune, mods, chargeStaggerBonus, chargeGuaranteedCrit }) {
    this.hero.action = 'slash'
    this.hero.actionTimer = 0.42
    this.hero.actionDuration = 0.42
    this.hero.comboStep = (this.hero.comboStep + 1) % 3
    soundEngine.playSlash(this.hero.comboStep)

    if (mods.triWaveMult > 0 || (rune === 'tri_wave' && !mods.form)) {
      this._fireTriWave(skillId, levelMult, mods, mods.triWaveMult || 0.72, '#6ceeff', chargeStaggerBonus || 0)
    } else {
      const range = skill.range * mods.rangeMult
      this._addShake(0.28)
      this._spawnVfx({
        type: mods.isFullCircle ? 'whirlwind_slash' : 'slash',
        x: this.hero.x,
        y: this.hero.y,
        angle: this.hero.aimAngle,
        radius: range,
        color: skill.color,
        duration: 0.36,
      })

      for (const mob of this.mobs.slice()) {
        if (!mob.alive) continue
        const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
        if (d > range + mob.radius) continue
        const angToMob = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
        const diff = Math.abs(Math.atan2(Math.sin(angToMob - this.hero.aimAngle), Math.cos(angToMob - this.hero.aimAngle)))
        if (mods.isFullCircle || d <= 8 || diff <= 1.25) {
          this._damageMob(mob, skill.mult * levelMult * mods.dmgMult, {
            isSkill: true,
            isSkill1: true,
            staggerDmg: 16 + (chargeStaggerBonus || 0),
            color: skill.color,
            applyMark: true,
            guaranteedCrit: Boolean(chargeGuaranteedCrit),
            sourceSkillId: skillId,
          })
        }
      }
    }
  }

  _castNova(ctx) {
    const { skillId, skill, levelMult, mods } = ctx
    this.hero.action = 'nova'
    this.hero.actionTimer = 0.48
    this.hero.actionDuration = 0.48
    const castX = this.hero.x
    const castY = this.hero.y
    const radius = skill.range * mods.rangeMult
    soundEngine.playNova()
    this._addShake(0.45)
    this._flashScreen('#b17bff', 0.16)
    this._spawnVfx({
      type: 'nova',
      x: castX,
      y: castY,
      radius,
      color: skill.color,
      duration: 0.5,
    })
    this._spawnParticles(castX, castY, 20, skill.color, 'diamond', 24)

    for (const mob of this.mobs.slice()) {
      if (!mob.alive) continue
      if (dist(castX, castY, mob.x, mob.y) <= radius + mob.radius) {
        const marked = mob.markTimer > 0
        const totalMult = (skill.mult + (marked ? 1.15 : 0)) * levelMult * mods.dmgMult
        if (marked) {
          mob.markTimer = 0
          this._spawnFloatingText('◈ 星蝕碎裂！', mob.x, mob.y - mob.radius - 4, '#e0a8ff', 14, true, false)
        }
        this._damageMob(mob, totalMult, {
          isSkill: true,
          staggerDmg: 30,
          color: skill.color,
          sourceSkillId: skillId,
        })
      }
    }
    ctx.echo = { x: castX, y: castY, radius, mult: skill.mult }
  }

  _castShield({ skillId, skill, levelMult, rune, mods, stats }) {
    this.hero.action = 'shield'
    this.hero.actionTimer = 0.35
    this.hero.actionDuration = 0.35

    const legacyChrono = rune === 'chrono_haste' && !mods.effect
    const legacyThorns = rune === 'flame_thorns' && !mods.form
    const shieldPct = legacyChrono ? 0.16 : skill.mult
    const shieldAmt = Math.round(this.hero.maxHp * shieldPct * levelMult * stats.shieldMult)
    this.hero.shield = shieldAmt
    this.hero.maxShield = Math.max(shieldAmt, this.hero.maxShield)
    this.hero.shieldTimer = legacyChrono ? 6.0 : 6.5
    if (rune === 'default' && !mods.form) {
      this.hero.speedBoostTimer = 3.5
    }
    soundEngine.playShield()

    const vfxColor = legacyThorns || mods.hasThorns ? '#ff8a5c' : legacyChrono ? '#88f7ff' : skill.color
    this._spawnVfx({
      type: 'shield',
      x: this.hero.x,
      y: this.hero.y,
      radius: skill.range,
      color: vfxColor,
      duration: 0.5,
    })

    if (legacyThorns) {
      this._flameThornsTimer = 6.5
      this._flameThornsTick = 0.35
      this._flameThornsBurn = 0.5
      this._thornsLegacy = true
      this._thornsRadius = 13.5
      this._thornsMult = 0.58 * levelMult
      this._spawnFloatingText(`星炎荊棘盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, '#ff8a5c', 14, true, false)
    } else if (legacyChrono) {
      this._chronoTimer = 6.0
      this._spawnFloatingText(`時空加速盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, '#88f7ff', 14, true, false)
    } else {
      this._spawnFloatingText(`虛空護盾 +${shieldAmt}`, this.hero.x, this.hero.y - 5, vfxColor, 14, false, false)
    }

    for (const mob of this.mobs.slice()) {
      if (!mob.alive) continue
      const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
      if (d <= skill.range + mob.radius) {
        const pushAng = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
        mob.x = clamp(mob.x + Math.cos(pushAng) * 4.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
        mob.y = clamp(mob.y + Math.sin(pushAng) * 4.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
        this._damageMob(mob, 0.7 * levelMult * mods.dmgMult, {
          isSkill: true,
          staggerDmg: 14,
          color: vfxColor,
          statuses: stats.bastionChillOnDefense ? { chill: stats.bastionChillStacks || 2 } : null, // Bastion 4pc (+1 at Res II)
          sourceSkillId: skillId,
        })
      }
    }
  }

  _castHeal({ skillId, skill, levelMult, mods }) {
    this.hero.action = 'heal'
    this.hero.actionTimer = 0.38
    this.hero.actionDuration = 0.38
    soundEngine.playHeal()

    const healAmt = Math.round(this.hero.maxHp * skill.mult * levelMult * mods.powerMult)
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + healAmt)
    if (mods.durMult > 1) {
      const hotDur = Number((4.0 * mods.durMult).toFixed(2))
      this._healHotTimer = hotDur
      this._healHotTick = 0.5
      this._healHotAmt = Math.max(1, Math.round(this.hero.maxHp * 0.025 * levelMult))
    }
    this._spawnVfx({
      type: 'heal',
      x: this.hero.x,
      y: this.hero.y,
      radius: skill.range,
      color: skill.color,
      duration: 0.55,
    })
    this._spawnParticles(this.hero.x, this.hero.y, 16, '#71e0a0', 'cross', 16)
    this._spawnFloatingText(`+${healAmt} HP`, this.hero.x, this.hero.y - 5, '#71e0a0', 15, true, false, 'heal')

    for (const mob of this.mobs.slice()) {
      if (!mob.alive) continue
      const d = dist(this.hero.x, this.hero.y, mob.x, mob.y)
      if (d <= skill.range + mob.radius) {
        const pushAng = Math.atan2(mob.y - this.hero.y, mob.x - this.hero.x)
        mob.x = clamp(mob.x + Math.cos(pushAng) * 5.5, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
        mob.y = clamp(mob.y + Math.sin(pushAng) * 5.5, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
        this._damageMob(mob, 0.95 * levelMult * mods.dmgMult, {
          isSkill: true,
          staggerDmg: 16,
          color: skill.color,
          sourceSkillId: skillId,
        })
      }
    }
  }

  _castSummon({ skillId, skill, lvl, levelMult, rune, mods, stats }) {
    this.hero.action = 'summon'
    this.hero.actionTimer = 0.44
    this.hero.actionDuration = 0.44
    soundEngine.playSummon()

    const count = (lvl >= 4 ? 2 : 1) + stats.summonCapBonus + mods.swarmExtra
    const isRail = mods.hasRailgun || (rune === 'railgun' && !mods.form)
    const mode = isRail ? 'railgun' : 'default'
    const sentLife = Number((12.0 * stats.summonDurMult * mods.durMult).toFixed(1))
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
        taunt: mods.hasGuardianTaunt,
        tauntRadius: mods.tauntRadius,
        _fireTimer: 0.3 + i * 0.25,
        _dmgMult: skill.mult * levelMult * stats.summonDmgMult * mods.dmgMult * (isRail ? mods.railgunScale : 1),
        _sourceSkillId: skillId,
      })
    }
    const vfxCol = mode === 'railgun' ? '#ffd26b' : mods.hasGuardianTaunt ? '#88d8ff' : skill.color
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

  _castBladeOrbit({ skillId, skill, lvl, levelMult, mods, stats }) {
    this.hero.action = 'summon'
    this.hero.actionTimer = 0.44
    this.hero.actionDuration = 0.44
    soundEngine.playSummon()
    const bladeCount = 3 + (lvl >= 4 ? 1 : 0) + stats.summonCapBonus + mods.swarmExtra
    const bladeLife = Number((10.5 * stats.summonDurMult * mods.durMult).toFixed(1))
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
        color: mods.hasRailgun ? '#ffd26b' : skill.color,
        taunt: mods.hasGuardianTaunt,
        tauntRadius: mods.tauntRadius,
        _railgun: mods.hasRailgun,
        _railTimer: 0.5 + i * 0.4,
        _dmgMult: skill.mult * levelMult * stats.summonDmgMult * mods.dmgMult * (mods.hasRailgun ? mods.railgunScale : 1),
        _hitCooldowns: {},
        _sourceSkillId: skillId,
      })
    }
    this._spawnVfx({ type: 'summon', x: this.hero.x, y: this.hero.y, radius: 12, color: skill.color, duration: 0.5 })
    this._spawnFloatingText(`星刃陣 ×${bladeCount}`, this.hero.x, this.hero.y - 5.5, skill.color, 14, true, false)
  }

  // 斷空突刺: straight dash of 16 units (up to 24 when full-charged), pierces everything on the line, 1 shock each.
  _castRiftPierce({ skillId, skill, levelMult, mods, target, chargeRatio, chargeStaggerBonus, chargeGuaranteedCrit }) {
    if (mods.triWaveMult > 0) {
      this.hero.action = 'slash'
      this.hero.actionTimer = 0.36
      this.hero.actionDuration = 0.36
      soundEngine.playSlash(2)
      this._fireTriWave(skillId, levelMult, mods, mods.triWaveMult, skill.color, chargeStaggerBonus || 0)
      return
    }
    const startX = this.hero.x
    const startY = this.hero.y
    const ang = target ? Math.atan2(target.y - startY, target.x - startX) : this.hero.aimAngle
    const len = 16 * (1 + MANUAL_TECH_TUNING.riftPierceChargeRangeBonus * (chargeRatio || 0))
    const destX = clamp(startX + Math.cos(ang) * len, WORLD_BOUNDS.minX + 2, WORLD_BOUNDS.maxX - 2)
    const destY = clamp(startY + Math.sin(ang) * len, WORLD_BOUNDS.minY + 2, WORLD_BOUNDS.maxY - 2)
    const width = 8 * mods.rangeMult

    this.hero.action = 'slash'
    this.hero.actionTimer = 0.34
    this.hero.actionDuration = 0.34
    soundEngine.playDash()
    this._addShake(0.38)
    for (let i = 0; i < 4; i++) {
      const t = i / 4
      this.afterimages.push({
        x: startX + (destX - startX) * t,
        y: startY + (destY - startY) * t,
        facing: this.hero.facing,
        alpha: 0.78 - i * 0.14,
        life: 0.34,
        maxLife: 0.34,
        color: skill.color,
      })
    }
    this._spawnVfx({
      type: mods.isFullCircle ? 'whirlwind_slash' : 'pierce',
      x: destX,
      y: destY,
      radius: 13 * mods.rangeMult,
      x1: startX,
      y1: startY,
      x2: destX,
      y2: destY,
      width,
      color: skill.color,
      duration: 0.4,
    })
    for (const mob of this.mobs.slice()) {
      if (!mob.alive) continue
      const inLine = pointToSegmentDist(mob.x, mob.y, startX, startY, destX, destY) <= width / 2 + mob.radius
      const inRing = mods.isFullCircle && dist(destX, destY, mob.x, mob.y) <= 13 * mods.rangeMult + mob.radius
      if (inLine || inRing) {
        this._damageMob(mob, skill.mult * levelMult * mods.dmgMult, {
          isSkill: true,
          isSkill1: true,
          staggerDmg: 14 + (chargeStaggerBonus || 0),
          color: skill.color,
          statuses: { shock: 1 },
          guaranteedCrit: Boolean(chargeGuaranteedCrit),
          srcX: startX,
          srcY: startY,
          sourceSkillId: skillId,
        })
      }
    }
    this.hero.x = destX
    this.hero.y = destY
    this.hero.iFrames = Math.max(this.hero.iFrames, 0.22)
    this.hero.dashTimer = Math.max(this.hero.dashTimer, 0.18)
    this.hero.aimAngle = ang
    this.moveMarker = null
    this._spawnParticles(destX, destY, 14, skill.color, 'spark', 22)
  }

  // 旋刃風暴: 2.5 s spin (hero.whirlTimer), ticks every 0.25 s from _updateWhirl.
  _castWhirl({ skillId, skill, lvl, levelMult, mods, chargeStaggerBonus }) {
    if (mods.triWaveMult > 0) {
      this.hero.action = 'slash'
      this.hero.actionTimer = 0.38
      this.hero.actionDuration = 0.38
      soundEngine.playSlash(1)
      this._fireTriWave(skillId, levelMult, mods, mods.triWaveMult * 1.4, skill.color, chargeStaggerBonus || 0)
      return
    }
    const dur = 2.5 + (lvl >= 10 ? 0.5 : 0)
    const radius = skill.range * mods.rangeMult
    this.hero.whirlTimer = dur
    this._whirlTick = 0.1
    this._whirlMult = skill.mult * levelMult * mods.dmgMult
    this._whirlRadius = radius
    this._whirlColor = skill.color
    this._whirlSkillId = skillId
    this._whirlFirstTickStagger = chargeStaggerBonus || 0
    this.hero.action = 'slash'
    this.hero.actionTimer = 0.3
    this.hero.actionDuration = 0.3
    soundEngine.playSlash(1)
    this._addShake(0.3)
    this._spawnVfx({ type: 'whirl', x: this.hero.x, y: this.hero.y, radius, color: skill.color, duration: dur })
    const v = this.vfx[this.vfx.length - 1]
    this._whirlVfx = v && v.type === 'whirl' ? v : null
    this._spawnFloatingText('❂ 旋刃風暴！', this.hero.x, this.hero.y - 5, skill.color, 15, true, false)
  }

  _updateWhirl(dt) {
    const h = this.hero
    if (!(h.whirlTimer > 0)) return
    if (h.isDead) {
      h.whirlTimer = 0
      this._whirlVfx = null
      return
    }
    h.whirlTimer = Math.max(0, h.whirlTimer - dt)
    if (this._whirlVfx) {
      this._whirlVfx.x = h.x
      this._whirlVfx.y = h.y
    }
    this._whirlTick -= dt
    while (this._whirlTick <= 0) {
      this._whirlTick += 0.25
      h.action = 'slash'
      h.actionTimer = 0.3
      h.actionDuration = 0.3
      h.comboStep = (h.comboStep + 1) % 3
      const bonusStagger = this._whirlFirstTickStagger || 0
      this._whirlFirstTickStagger = 0
      for (const mob of this.mobs.slice()) {
        if (mob.alive && dist(h.x, h.y, mob.x, mob.y) <= this._whirlRadius + mob.radius) {
          this._damageMob(mob, this._whirlMult, {
            isSkill: true,
            isSkill1: true,
            staggerDmg: SKILL_TUNING.whirlStagger + bonusStagger,
            color: this._whirlColor,
            srcX: h.x,
            srcY: h.y,
            sourceSkillId: this._whirlSkillId || 'whirl',
          })
        }
      }
    }
    if (h.whirlTimer <= 0) this._whirlVfx = null
  }

  // 星隕術: mouse-targeted, lands after 1 s (auto-battle aims 0.3 s late), 2 burn.
  _castMeteor(ctx) {
    const { skillId, skill, levelMult, mods, target, opts, chargeStaggerBonus, chargeGuaranteedCrit } = ctx
    const radius = skill.range * mods.rangeMult
    const p = this._resolveSkillAim(opts, radius, target)
    const delay = 1.0 + (opts.auto && !opts.exact ? 0.3 : 0)
    const x = clamp(p.x, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3)
    const y = clamp(p.y, WORLD_BOUNDS.minY + 3, WORLD_BOUNDS.maxY - 3)
    this.hero.action = 'nova'
    this.hero.actionTimer = 0.4
    this.hero.actionDuration = 0.4
    soundEngine.playNova()
    this.hero.aimAngle = Math.atan2(y - this.hero.y, x - this.hero.x)
    this._spawnVfx({ type: 'meteor', x, y, radius, color: skill.color, duration: delay + 0.55, delay })
    this._spawnFloatingText('☄ 星隕術！', x, y - 6, skill.color, 15, true, false)
    this._delayedEvents.push({
      delay,
      fn: () => {
        if (this.scene !== 'combat') return
        this._spawnParticles(x, y, 24, skill.color, 'spark', 26)
        this._addShake(0.55)
        soundEngine.playNova()
        for (const mob of this.mobs.slice()) {
          if (mob.alive && dist(x, y, mob.x, mob.y) <= radius + mob.radius) {
            this._damageMob(mob, skill.mult * levelMult * mods.dmgMult, {
              isSkill: true,
              staggerDmg: 22 + (chargeStaggerBonus || 0),
              color: skill.color,
              statuses: { burn: 2 },
              guaranteedCrit: Boolean(chargeGuaranteedCrit),
              srcX: x,
              srcY: y,
              sourceSkillId: skillId,
            })
          }
        }
      },
    })
    ctx.echo = { x, y, radius, mult: skill.mult, delay }
  }

  // 雷鏈: up to 5 targets (7 at Lv.10), per hop, 1 shock per hop.
  _castArcChain(ctx) {
    const { skillId, skill, lvl, levelMult, mods, target } = ctx
    const jumps = 5 + (lvl >= 10 ? 2 : 0)
    const maxFirst = skill.range * mods.rangeMult + 6
    const hopRange = 22 * mods.rangeMult
    this.hero.action = 'nova'
    this.hero.actionTimer = 0.36
    this.hero.actionDuration = 0.36
    soundEngine.playLightning()
    let first = target && target.alive && dist(this.hero.x, this.hero.y, target.x, target.y) <= maxFirst + target.radius ? target : null
    if (!first) first = this._findNearestMob(this.hero.x, this.hero.y, maxFirst)
    if (!first) return
    const hitCount = new Map()
    let curX = this.hero.x
    let curY = this.hero.y
    let last = null
    let cur = first
    for (let i = 0; i < jumps && cur; i++) {
      const fromX = curX
      const fromY = curY
      const repeat = hitCount.get(cur.id) || 0
      this._spawnVfx({
        type: 'lightning',
        chain: true,
        hop: i,
        fromX,
        fromY,
        x: cur.x,
        y: cur.y,
        x2: cur.x,
        y2: cur.y,
        from: { x: fromX, y: fromY },
        to: { x: cur.x, y: cur.y },
        points: this._buildLightningPoints(fromX, fromY, cur.x, cur.y, 6, 2.0),
        color: skill.color,
        duration: 0.34,
      })
      hitCount.set(cur.id, repeat + 1)
      curX = cur.x
      curY = cur.y
      last = cur
      this._damageMob(cur, skill.mult * levelMult * mods.dmgMult * (repeat > 0 ? 0.5 : 1), {
        isSkill: true,
        staggerDmg: 8,
        color: skill.color,
        statuses: { shock: 1 },
        srcX: fromX,
        srcY: fromY,
        sourceSkillId: skillId,
      })
      const pool = this.mobs.filter((m) => m.alive && m.id !== last.id && dist(curX, curY, m.x, m.y) <= hopRange + m.radius)
      const fresh = pool.filter((m) => !hitCount.has(m.id))
      const choices = fresh.length > 0 ? fresh : pool
      choices.sort((a, b) => dist(curX, curY, a.x, a.y) - dist(curX, curY, b.x, b.y))
      cur = choices[0] || (last.alive && this.mobs.filter((m) => m.alive).length === 1 ? last : null)
    }
    ctx.echo = { x: first.x, y: first.y, radius: 12 * mods.rangeMult, mult: skill.mult }
  }

  _castThunderField(ctx) {
    const { skillId, skill, lvl, levelMult, mods } = ctx
    this.hero.action = 'nova'
    this.hero.actionTimer = 0.4
    this.hero.actionDuration = 0.4
    const life = 4.0 + (lvl >= 10 ? 1 : 0)
    const radius = skill.range * mods.rangeMult
    soundEngine.playLightning()
    this._addShake(0.3)
    this.zones.push({
      id: nextId('zone'),
      kind: 'thunder_field',
      x: this.hero.x,
      y: this.hero.y,
      radius,
      life,
      maxLife: life,
      color: skill.color,
      _tickTimer: 0.12,
      _dmgMult: skill.mult * levelMult * mods.dmgMult,
      _sourceSkillId: skillId,
    })
    this._spawnFloatingText('⚡ 雷暴場！', this.hero.x, this.hero.y - 5, skill.color, 15, true, false)
    ctx.echo = { x: this.hero.x, y: this.hero.y, radius: radius * 0.6, mult: skill.mult }
  }

  _castGravityWell(ctx) {
    const { skillId, skill, levelMult, mods, target, opts } = ctx
    const p = this._resolveSkillAim(opts, skill.range, target)
    const spawn = () => {
      if (this.scene !== 'combat') return
      const count = 1 + mods.swarmExtra
      const life = Number((3.6 * mods.durMult).toFixed(2))
      soundEngine.playNova()
      this._addShake(0.34)
      for (let i = 0; i < count; i++) {
        const ox = i === 0 ? 0 : (i % 2 === 1 ? 10 : -10)
        const oy = i === 0 ? 0 : 6
        const zx = clamp(p.x + ox, WORLD_BOUNDS.minX + 6, WORLD_BOUNDS.maxX - 6)
        const zy = clamp(p.y + oy, WORLD_BOUNDS.minY + 6, WORLD_BOUNDS.maxY - 6)
        this.zones.push({
          id: nextId('zone'),
          kind: 'black_hole',
          x: zx,
          y: zy,
          radius: skill.range,
          life,
          maxLife: life,
          color: mods.hasRailgun ? '#ffd26b' : skill.color,
          taunt: mods.hasGuardianTaunt,
          tauntRadius: mods.tauntRadius,
          _railgun: mods.hasRailgun,
          _railTimer: 0.6,
          _tickTimer: 0.12,
          _dmgMult: skill.mult * levelMult * mods.dmgMult * (mods.hasRailgun ? mods.railgunScale : 1),
          _sourceSkillId: skillId,
        })
      }
      this._spawnFloatingText(count > 1 ? `◉ 雙重重力井！` : '◉ 重力井展開！', p.x, p.y - 5, '#b88aff', 15, true, false)
    }
    this.hero.action = 'summon'
    this.hero.actionTimer = 0.4
    this.hero.actionDuration = 0.4
    if (opts.auto && !opts.exact) this._delayedEvents.push({ delay: 0.3, fn: spawn })
    else spawn()
  }

  _castSanctuary({ skill, levelMult, mods }) {
    this.hero.action = 'heal'
    this.hero.actionTimer = 0.38
    this.hero.actionDuration = 0.38
    soundEngine.playHeal()
    const life = Number((5.0 * mods.durMult).toFixed(2))
    this.zones.push({
      id: nextId('zone'),
      kind: 'sanctuary',
      x: this.hero.x,
      y: this.hero.y,
      radius: skill.range,
      life,
      maxLife: life,
      color: '#71e0a0',
      _tickTimer: 0.5,
      _healMult: levelMult * mods.powerMult,
      _powerMult: mods.powerMult,
    })
    this._spawnVfx({ type: 'heal', x: this.hero.x, y: this.hero.y, radius: skill.range, color: skill.color, duration: 0.55 })
    this._spawnParticles(this.hero.x, this.hero.y, 16, skill.color, 'cross', 16)
    this._spawnFloatingText(
      `✚ 星靈聖域展開 (+${Math.round(SKILL_TUNING.sanctuaryAtk * mods.powerMult * 100)}% 攻擊)`,
      this.hero.x,
      this.hero.y - 5,
      skill.color,
      15,
      true,
      false
    )
  }

  _castBloodFury({ skill, mods }) {
    this.hero.action = 'heal'
    this.hero.actionTimer = 0.38
    this.hero.actionDuration = 0.38
    soundEngine.playHeal()
    const hpCost = Math.floor(this.hero.hp * 0.18)
    this.hero.hp = Math.max(1, this.hero.hp - hpCost)
    this._bloodFuryTimer = Number((6.0 * mods.durMult).toFixed(2))
    this._bloodFuryPowerMult = mods.powerMult
    this._spawnVfx({ type: 'nova', x: this.hero.x, y: this.hero.y, radius: 14, color: skill.color, duration: 0.45 })
    this._spawnParticles(this.hero.x, this.hero.y, 18, skill.color, 'spark', 20)
    this._spawnFloatingText(`🩸 血怒超載 (-${hpCost} HP / DEF -25%)`, this.hero.x, this.hero.y - 5, skill.color, 14, true, false)
  }

  // 反擊架式: 0.6 s stance. Cooldown drops to 3 s total if nothing was parried (see _updateParry).
  _castParry({ k, skillId, skill, lvl, levelMult, mods, cdFactor }) {
    const dur = 0.6 + (lvl >= 10 ? 0.15 : 0)
    this.hero.parryTimer = dur
    this._parryState = {
      slotKey: k,
      skillId,
      success: false,
      mult: skill.mult * levelMult * mods.dmgMult,
      cdFactor,
      dur,
      color: skill.color,
      burstScale: mods.burstGuardScale,
      levelMult,
      dmgMult: mods.dmgMult,
    }
    this.hero.action = 'shield'
    this.hero.actionTimer = dur
    this.hero.actionDuration = dur
    soundEngine.playShield()
    this._spawnVfx({ type: 'parry_stance', x: this.hero.x, y: this.hero.y, color: skill.color, duration: dur })
    const v = this.vfx[this.vfx.length - 1]
    this._parryVfx = v && v.type === 'parry_stance' ? v : null
  }

  _updateParry(dt) {
    const h = this.hero
    if (!(h.parryTimer > 0)) return
    h.parryTimer = Math.max(0, h.parryTimer - dt)
    if (this._parryVfx) {
      this._parryVfx.x = h.x
      this._parryVfx.y = h.y
    }
    if (h.isDead) h.parryTimer = 0
    if (h.parryTimer <= 0) {
      const st = this._parryState
      if (st && !st.success) {
        const left = Math.max(0, 3 * st.cdFactor - st.dur)
        if (this.cooldowns[st.slotKey] > left) this.cooldowns[st.slotKey] = left
        const id = this._slotSkillId(st.slotKey)
        if (id) this.skillCooldowns[id] = this.cooldowns[st.slotKey]
      }
      if (st && st.burstScale > 0 && !h.isDead) {
        this._triggerGuardBurst(st.skillId || 'parry', h.shield, st.burstScale, st.levelMult || 1, st.dmgMult || 1)
      }
      this._parryState = null
      this._parryVfx = null
    }
  }

  _tryParry(attackerId = null) {
    if (!(this.hero.parryTimer > 0) || this.hero.isDead) return false
    const st = this._parryState
    if (st && !st.success) {
      st.success = true
      if (this._hasPassive('perfectionist')) this._perfectTimer = PASSIVE_TUNING.perfectionistDuration
      let victim = attackerId ? this.mobs.find((m) => m.id === attackerId && m.alive) : null
      if (!victim) victim = this._findNearestMob(this.hero.x, this.hero.y, 60)
      this._gainResonance(15)
      this.hero.iFrames = Math.max(this.hero.iFrames, 0.35)
      this._hitStop(0.07)
      this._flashScreen('#ffe08a', 0.3)
      this._addShake(0.4)
      soundEngine.playPerfectDodge()
      this._spawnVfx({ type: 'parry_success', x: this.hero.x, y: this.hero.y, color: st.color, duration: 0.45 })
      this._spawnParticles(this.hero.x, this.hero.y, 16, st.color, 'spark', 24)
      this._spawnFloatingText('⛨ 格擋成功！', this.hero.x, this.hero.y - 6, st.color, 17, true, false, 'status')
      if (victim) {
        const pStats = this._computeStats()
        this._damageMob(victim, st.mult * (pStats.titanParryDmgMult || 1), {
          isSkill: true,
          staggerDmg: 40,
          color: st.color,
          applyMark: true,
          sourceSkillId: st.skillId || 'parry',
        })
      }
    }
    return true
  }

  // 相位分身: leaves a decoy for 4 s; mobs chase it. Explodes + 2 chill when it expires.
  _castDecoy({ skillId, skill, lvl, levelMult, mods }) {
    const life = 4 + (lvl >= 10 ? 1 : 0)
    this.hero.action = 'shield'
    this.hero.actionTimer = 0.3
    this.hero.actionDuration = 0.3
    this._decoyHasteTimer = 1.5
    soundEngine.playDash()
    this.decoys = [
      {
        id: nextId('decoy'),
        x: this.hero.x,
        y: this.hero.y,
        life,
        maxLife: life,
        facing: this.hero.facing,
        color: skill.color,
        radius: skill.range,
        _mult: skill.mult * levelMult * mods.dmgMult,
        _sourceSkillId: skillId,
        _burstScale: mods.burstGuardScale,
        _levelMult: levelMult,
        _dmgMult: mods.dmgMult,
      },
    ]
    this._spawnVfx({ type: 'ring', x: this.hero.x, y: this.hero.y, radius: 10, color: skill.color, duration: 0.4 })
    this._spawnParticles(this.hero.x, this.hero.y, 14, skill.color, 'diamond', 20)
    for (let i = 0; i < 3; i++) {
      this.afterimages.push({
        x: this.hero.x,
        y: this.hero.y,
        facing: this.hero.facing,
        alpha: 0.6,
        life: 0.3,
        maxLife: 0.3,
        color: skill.color,
      })
    }
    this._spawnFloatingText('❖ 相位分身', this.hero.x, this.hero.y - 5, skill.color, 14, true, false)
  }

  _updateDecoys(dt) {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i]
      d.life -= dt
      if (d.life > 0) continue
      this.decoys.splice(i, 1)
      soundEngine.playNova()
      this._addShake(0.3)
      this._spawnVfx({ type: 'nova', x: d.x, y: d.y, radius: d.radius, color: d.color, duration: 0.45 })
      this._spawnParticles(d.x, d.y, 16, d.color, 'diamond', 22)
      for (const mob of this.mobs.slice()) {
        if (mob.alive && dist(d.x, d.y, mob.x, mob.y) <= d.radius + mob.radius) {
          this._damageMob(mob, d._mult, {
            isSkill: true,
            staggerDmg: 14,
            color: d.color,
            statuses: { chill: 2 },
            srcX: d.x,
            srcY: d.y,
            sourceSkillId: d._sourceSkillId || 'decoy',
          })
        }
      }
      if (d._burstScale > 0 && !this.hero.isDead) {
        this._triggerGuardBurst(d._sourceSkillId || 'decoy', this.hero.shield, d._burstScale, d._levelMult || 1, d._dmgMult || 1)
      }
    }
  }

  castUltimate() {
    if (this._eclipsePaused()) return false
    soundEngine.unlock()
    if (this.scene !== 'combat') {
      this._notify('據點為安全區，請先出擊戰鬥！', '#ffd670')
      return false
    }
    const ultCost = this._ultCost()
    const coreUlt = this.coreTalent === 'resonance_core' // 共鳴核心: 60% power for every 50 resonance
    if (this.hero.isDead || this.resonance < ultCost || this.cooldowns.ult > 0) return false

    const ultStats = this._computeStats()
    this.resonance = coreUlt ? Math.max(0, this.resonance - ultCost) : 0
    const baseUltCd = coreUlt ? EXTRA_SKILLS.ult.cd * 0.5 : EXTRA_SKILLS.ult.cd
    this.cooldowns.ult = Number((baseUltCd * (ultStats.chronoUltCdMult || 1)).toFixed(2))
    if (ultStats.chronoUltBuffOnCast) this._chronoUltBuffTimer = 4.0 // 時潮覺醒 III: 終極技後 4s +20% 全傷害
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
        power: coreUlt ? CORE_TUNING.resonanceCorePower : 1,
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
    } else if (key === 'autoDisposeMode') {
      const valid = ['sell', 'salvage']
      this.settings.autoDisposeMode = valid.includes(value) ? value : 'sell'
    } else if (key === 'masterVolume' || key === 'sfxVolume' || key === 'bgmVolume') {
      const v = clamp(Number(value), 0, 1)
      this.settings[key] = Number.isFinite(v) ? Number(v.toFixed(2)) : 0.8
      if (key === 'masterVolume') soundEngine.setMasterVolume?.(this.settings.masterVolume)
      if (key === 'sfxVolume') soundEngine.setSfxVolume?.(this.settings.sfxVolume)
      if (key === 'bgmVolume') soundEngine.setBgmVolume?.(this.settings.bgmVolume)
      this._saveState()
      return
    } else {
      this.settings[key] = Boolean(value)
      if (key === 'sfx') soundEngine.setSfxEnabled(this.settings.sfx)
      if (key === 'bgm') soundEngine.setBgmEnabled(this.settings.bgm)
    }
    soundEngine.playUiClick()
    this._saveState()
  }

  updateKeybind(action, rawKey) {
    if (!(action in DEFAULT_KEYBINDS)) return false
    const nk = normalizeKeybindKey(rawKey)
    if (!nk) return false
    const kb = { ...DEFAULT_KEYBINDS, ...(this.settings.keybinds || {}) }
    const prevKey = kb[action]
    if (prevKey === nk) return true
    for (const [other, val] of Object.entries(kb)) {
      if (other !== action && val === nk) {
        kb[other] = prevKey
      }
    }
    kb[action] = nk
    this.settings.keybinds = kb
    soundEngine.playUiClick()
    this._saveState()
    return true
  }

  resetKeybinds() {
    this.settings.keybinds = { ...DEFAULT_KEYBINDS }
    soundEngine.playUiClick()
    this._notify('按鍵綁定已還原為預設值', '#72ebff')
    this._saveState()
    return true
  }

  setMoveVector(dx, dy) {
    const x = Number.isFinite(dx) ? clamp(dx, -1, 1) : 0
    const y = Number.isFinite(dy) ? clamp(dy, -1, 1) : 0
    const mag = Math.hypot(x, y)
    if (mag > 1) {
      this._analogMove = { x: x / mag, y: y / mag }
    } else if (mag < 0.08) {
      this._analogMove = { x: 0, y: 0 }
    } else {
      this._analogMove = { x, y }
    }
  }

  setHeroName(rawName) {
    const cleaned = String(rawName || '').trim().slice(0, 16)
    if (!cleaned) return false
    this.heroName = cleaned
    soundEngine.playUiClick()
    this._notify(`角色名稱已更新為「${cleaned}」`, '#72ebff')
    this._saveState()
    return true
  }

  completeIntro(heroName = null) {
    soundEngine.unlock()
    if (heroName && String(heroName).trim()) {
      this.heroName = String(heroName).trim().slice(0, 16)
    }
    this.onboarding.introSeen = true
    this._saveState()
    return true
  }

  dismissOnboarding() {
    this.onboarding.introSeen = true
    this.onboarding.dismissed = true
    this.onboarding.done = true
    this._saveState()
    return true
  }

  markVictorySeen() {
    this.victorySeen = true
    this._saveState()
  }

  getAchievementList() {
    return evaluateAchievements(this)
  }

  claimAchievement(id) {
    soundEngine.unlock()
    const item = this.getAchievementList().find((a) => a.id === id)
    if (!item || !item.claimable) return false
    this.claimedAchievements[id] = true
    const r = item.reward || {}
    if (r.gold) this.gold += r.gold
    if (r.crystals) this.crystals += r.crystals
    if (r.cores) this.cores += r.cores
    soundEngine.playBlessing()
    const parts = []
    if (r.gold) parts.push(`+${r.gold.toLocaleString()} 星幣`)
    if (r.crystals) parts.push(`+${r.crystals.toLocaleString()} 星晶`)
    if (r.cores) parts.push(`+${r.cores} 星淵核心`)
    this._notify(`🏆 達成成就【${item.name}】：${parts.join('、')}`, item.color || '#ffd670')
    this._pushChat('系統', `已領取成就【${item.name}】獎勵（${parts.join('、')}）。`, 'system')
    this._saveState()
    return true
  }

  sendChat(text, channel = 'system') {
    soundEngine.unlock()
    const msg = String(text || '').trim()
    if (!msg) return

    if (msg.startsWith('/')) {
      const cmd = msg.toLowerCase().split(/\s+/)[0]
      const devAllowed = this._isDevCommandsAllowed()
      if (cmd === '/help') {
        this._pushChat(
          '系統',
          devAllowed
            ? '可用指令：/help (指令說明)、/hub (返回據點)、/clear (清除紀錄)；開發指令：/heal、/chest、/gift、/mats、/runes'
            : '可用指令：/help (指令說明)、/hub (返回據點)、/clear (清除紀錄)',
          'system'
        )
      } else if (cmd === '/hub') {
        this.returnToHub()
      } else if (cmd === '/clear') {
        this.chat = []
        this._pushChat('系統', '已清除戰鬥紀錄。', 'system')
      } else if (cmd === '/chest' || cmd === '/heal' || cmd === '/mats' || cmd === '/runes' || cmd === '/gift') {
        if (!devAllowed) {
          this._pushChat('系統', `指令 ${cmd} 為開發測試專用，正式版已停用。`, 'system')
          return
        }
        if (cmd === '/chest') {
          if (this.scene !== 'combat') {
            this._pushChat('系統', '請先進入探索區、高塔或試煉戰鬥後再召喚秘寶箱！', 'system')
          } else {
            this._spawnChest(this.hero.x + 8, this.hero.y, 'legendary')
            this._pushChat('系統', '已在英雄身旁召喚一座黃金秘寶箱！', 'system')
          }
        } else if (cmd === '/heal') {
          if (this.hero.isDead && this.stageModeId === 'zone_boss') {
            this._pushChat('系統', '區域討伐戰陣亡後無法以指令復活。', 'system')
            return
          }
          this.hero.isDead = false
          this.hero.hp = this.hero.maxHp
          this._gainResonance(25)
          soundEngine.playHeal()
          this._spawnFloatingText('系統完全恢復！', this.hero.x, this.hero.y - 5, '#71e0a0', 15, true, false)
          this._pushChat('系統', '英雄生命值已完全恢復，共鳴 +25。', 'system')
        } else if (cmd === '/mats') {
          const zone = this._getZone(this.activeZoneId) || EXPLORE_ZONES.find((z) => this._isZoneUnlocked(z.id) && !this.zoneProgress[z.id]?.cleared) || EXPLORE_ZONES[0]
          this._addMaterials({ [zone.commonMaterial]: 200, [zone.rareMaterial]: 20 })
          this._pushChat('系統', `測試補給：${MATERIALS[zone.commonMaterial].name} +200、${MATERIALS[zone.rareMaterial].name} +20。`, 'system')
          this._saveState()
        } else if (cmd === '/runes') {
          const allUnlocked = DUAL_RUNE_LIST.every((r) => this.getDualRuneRank(r.id) >= 1)
          for (const r of DUAL_RUNE_LIST) {
            const cur = this.getDualRuneRank(r.id)
            this.unlockedDualRunes[r.id] = allUnlocked ? Math.min(RUNE_MAX_RANK, cur + 1) : Math.max(1, cur)
          }
          this._notify(allUnlocked ? '測試補給：全部 24 顆符文階級 +1！' : '測試補給：已解鎖全部 24 顆雙槽符文（1 階）！', '#d49cff')
          this._pushChat('系統', allUnlocked ? '測試補給：全部 24 顆雙槽符文已升階（上限 3 階）。' : '測試補給：已解鎖全部 24 顆雙槽符文（1 階）。', 'system')
          this._saveState()
        } else if (cmd === '/gift') {
          this.gold += 300
          this.crystals += 60
          this.cores += 1
          const tier = this._getProgressDropTier()
          const bonusItem = generateItem(tier, Math.random() < 0.35 ? 'legendary' : 'epic', null, 0.1)
          this._storeItemOrSalvage(bonusItem, { protectRare: true })
          soundEngine.playLoot(bonusItem.rarity)
          this._notify(`補給禮包：+300G、+60 星晶、+1 核心與 [${bonusItem.name}]！`, '#ffd870')
          this._pushChat('系統', `已發放據點補給：+300 星幣、+60 星晶、+1 星淵核心與 ${bonusItem.name}！`, 'system')
          this._saveState()
        }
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
    if (this.stageModeId !== 'explore') {
      this._notify('手動挑戰模式無法原地復活，請重新挑戰或返回據點整備', '#ff7a95')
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
    // Level design: repeated deaths on one explore wave pull the run back (see _noteExploreDeath)
    const target = this._pendingPullback
    this._pendingPullback = null
    if (target && this.stageModeId === 'explore' && target < (this.wave || 1)) {
      const zoneId = this.activeZoneId
      this.mobs = []
      this.telegraphs = []
      this.projectiles = []
      this._spawnExploreWave(target)
      // resume point follows the pullback; best wave and milestones are kept separately
      if (zoneId && this.zoneProgress[zoneId]) this.zoneProgress[zoneId].wave = target
      this._setBanner(`退回第 ${target} 波`, '先在這裡穩定刷素材、強化裝備，再往前推進', 2.8, false)
      this._pushChat('系統', `連續陣亡，探索進度退回第 ${target} 波（里程碑獎勵不受影響）。`, 'system')
    }
  }

  // ==================== UPDATE LOOP ====================

  update(rawDt) {
    const dtReal = clamp(rawDt || 0, 0, 0.08)
    if (dtReal <= 0) return

    this._inTick = true
    this._tickStatsCache = null
    try {
      this._updateTick(dtReal)
    } finally {
      this._inTick = false
      this._tickStatsCache = null
    }
  }

  _updateTick(dtReal) {
    if (this._cameraZoomPulse > 0) {
      this._cameraZoomPulse = Math.max(0, this._cameraZoomPulse - dtReal * 2.4)
    }

    if (this.timeScale < 1.0) {
      this.timeScale = Math.min(1.0, this.timeScale + dtReal * 1.75)
    }

    // Hit-stop: heavy hits freeze the sim for a few frames (real time)
    const inHitStop = this._hitStopTimer > 0
    if (inHitStop) this._hitStopTimer = Math.max(0, this._hitStopTimer - dtReal)
    const dt = dtReal * this.timeScale * (inHitStop ? MOB_ATTACKS.hitStopScale : 1)
    this.time += dt

    this.screenShake = Math.max(0, this.screenShake - dtReal * 2.8)
    if (this.screenFlash.alpha > 0) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - dtReal * 1.5)
    }
    if (this._bannerTimer > 0) {
      this._bannerTimer -= dtReal
      if (this._bannerTimer <= 0) this._advanceBannerQueue()
    }
    for (let i = this.lootFeed.length - 1; i >= 0; i--) {
      this.lootFeed[i].ttl -= dtReal
      if (this.lootFeed[i].ttl <= 0) this.lootFeed.splice(i, 1)
    }
    if (this.hero.hurtTimer > 0) this.hero.hurtTimer = Math.max(0, this.hero.hurtTimer - dtReal)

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
    // Rolling local backup (3 slots) every 10 minutes of play
    this._backupTimer = (this._backupTimer || 0) + dtReal
    if (this._backupTimer >= AUTO_BACKUP_INTERVAL_S) {
      this._backupTimer = 0
      if (!this._saveBlocked && (!this._saveGuard || this._saveGuard())) writeBackup(buildSavePayload(this), 'auto')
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
      this._updateHeroAnimState()
      return
    }
    if (this._eclipsePaused()) {
      this._updateVisuals(dt, dtReal)
      return
    }
    if (this.stageModeId === 'zone_boss' && this.waveState === 'combat') this._bossFightTime += dt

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
    let cdTickRate = this._chronoTimer > 0 ? 1.75 : 1.0
    if (this._perfectTimer > 0) {
      cdTickRate += PASSIVE_TUNING.perfectionistCdRate - 1 // 完美主義: cooldowns run at 2x (stacks additively with chrono haste)
      this._perfectTimer = Math.max(0, this._perfectTimer - dt)
    }
    if (this._undyingCd > 0) this._undyingCd = Math.max(0, this._undyingCd - dt)
    for (const key of Object.keys(this.cooldowns)) {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt * cdTickRate)
      }
    }
    for (const id of Object.keys(this.skillCooldowns)) {
      if (this.skillCooldowns[id] > 0) this.skillCooldowns[id] = Math.max(0, this.skillCooldowns[id] - dt * cdTickRate)
    }
    this._syncSkillCooldowns()

    if (this._critBuffTimer > 0) this._critBuffTimer = Math.max(0, this._critBuffTimer - dt)
    if (this._dashCritTimer > 0) this._dashCritTimer = Math.max(0, this._dashCritTimer - dt)
    if (this._chronoUltBuffTimer > 0) this._chronoUltBuffTimer = Math.max(0, this._chronoUltBuffTimer - dt)
    if (this._eclipseMarkCd > 0) this._eclipseMarkCd = Math.max(0, this._eclipseMarkCd - dt)
    if (this._chronoTimer > 0) this._chronoTimer = Math.max(0, this._chronoTimer - dt)
    if (this._bloodFuryTimer > 0) this._bloodFuryTimer = Math.max(0, this._bloodFuryTimer - dt)
    if (this._furyShrineTimer > 0) this._furyShrineTimer = Math.max(0, this._furyShrineTimer - dt)
    if (this._shadowVulnTimer > 0) this._shadowVulnTimer = Math.max(0, this._shadowVulnTimer - dt)
    if (this._decoyHasteTimer > 0) this._decoyHasteTimer = Math.max(0, this._decoyHasteTimer - dt)
    if (this._swiftGuardTimer > 0) this._swiftGuardTimer = Math.max(0, this._swiftGuardTimer - dt)
    if (this._shareSummonTimer > 0) this._shareSummonTimer = Math.max(0, this._shareSummonTimer - dt)
    if (this._healHotTimer > 0 && !this.hero.isDead) {
      this._healHotTimer = Math.max(0, this._healHotTimer - dt)
      this._healHotTick -= dt
      while (this._healHotTick <= 0) {
        this._healHotTick += 0.5
        if (this.hero.hp < this.hero.maxHp) {
          this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + (this._healHotAmt || 1))
        }
      }
    }

    if (this._flameThornsTimer > 0) {
      this._flameThornsTimer = Math.max(0, this._flameThornsTimer - dt)
      if (this._thornsLegacy && this.hero.shield <= 0) {
        this._flameThornsTimer = 0
      } else {
        this._flameThornsTick -= dt
        this._flameThornsBurn = (this._flameThornsBurn ?? 1.0) - dt
        const burnNow = this._flameThornsBurn <= 0
        if (burnNow) this._flameThornsBurn += 1.0
        const thornsR = this._thornsRadius || 13.5
        if (this._flameThornsTick <= 0 && !this.hero.isDead) {
          this._flameThornsTick = 0.7
          this._spawnVfx({ type: 'ring', x: this.hero.x, y: this.hero.y, radius: thornsR, color: '#ff8a5c', duration: 0.34 })
          for (const mob of this.mobs.slice()) {
            if (mob.alive && dist(this.hero.x, this.hero.y, mob.x, mob.y) <= thornsR + mob.radius) {
              this._damageMob(mob, this._thornsMult || 0.4, {
                isSkill: true,
                isProc: true,
                staggerDmg: 6,
                color: '#ff8a5c',
              })
            }
          }
        }
        if (burnNow && !this.hero.isDead) {
          for (const mob of this.mobs.slice()) {
            if (mob.alive && dist(this.hero.x, this.hero.y, mob.x, mob.y) <= thornsR + mob.radius) {
              this._applyStatus(mob, 'burn', 1)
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
        const remainingShield = this.hero.shield
        this.hero.shield = 0
        this.hero.shieldTimer = 0
        if (this._thornsLegacy) this._flameThornsTimer = 0
        if (this._burstGuardPending && !this.hero.isDead) {
          const bp = this._burstGuardPending
          this._burstGuardPending = null
          this._triggerGuardBurst(bp.skillId, remainingShield, bp.scale, bp.levelMult, bp.dmgMult)
        }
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
    this._updateWhirl(dt)
    this._updateParry(dt)
    this._updateDecoys(dt)
    this._updateZones(dt)
    this._updateSentinels(dt)
    this._updateOrbitBlades(dt)
    this._updateHazards(dt)
    this._updateMobs(dt)
    this._updateTelegraphs(dt)
    this._updateProjectiles(dt)
    this._updateChestsAndShrines(dt)
    this._updateLoot(dt)
    this._updateVisuals(dt, dtReal)
    this._updateWaveFlow(dt)
    this._updateCamera(dtReal)
    this._updateHeroAnimState()
  }

  _updateHeroAnimState() {
    const h = this.hero
    const busy = h.actionTimer > 0 && ['attack', 'slash', 'nova', 'ult', 'summon', 'heal', 'shield'].includes(h.action)
    if (h.isDead) h.animState = 'hurt'
    else if (busy) h.animState = 'attack'
    else if (h.hurtTimer > 0) h.animState = 'hurt'
    else if (Math.hypot(h.vx || 0, h.vy || 0) > 0.5 || h.dashTimer > 0) h.animState = 'move'
    else h.animState = 'idle'
  }

  _updateCamera(dtReal) {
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

  _updateHeroHub(dt) {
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
            this._damageMob(mob, SKILL_TUNING.ultStrikeMult * ultBonus * (s.power ?? 1), { isSkill: true, staggerDmg: SKILL_TUNING.ultStrikeStagger, color: '#ffd670', isUlt: true, srcX: s.x, srcY: s.y })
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

  _updateHeroCombat(dt) {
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
        this._gainResonance(SKILL_TUNING.basicResonance)
        this._damageMob(target, SKILL_TUNING.basicMultBase + this.hero.comboStep * SKILL_TUNING.basicMultStep, {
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
    if (autoOn && this.hero.parryTimer <= 0) this._autoParry()
    if (this._autoActive() && target && this.waveState === 'combat') {
      this._autoSkillTimer -= dt
      if (this._autoSkillTimer <= 0) {
        this._autoSkillTimer = 0.38
        this._autoCastSkills(target, expert)
      }
    }
  }

  // Auto-battle skill AI (v6 phase B + phase D custom strategy rules):
  // Evaluates user-defined strategy rules top-down first (when not in expert test mode),
  // then falls back to each skill's default rule from SKILLS_V6 §2. One cast per call (every 0.38 s).
  _autoCastSkills(target, expert) {
    const hero = this.hero
    const slotOf = (id) => this._slotKeyOf(id)
    const d = dist(hero.x, hero.y, target.x, target.y)
    const hpPct = hero.maxHp > 0 ? hero.hp / hero.maxHp : 1
    const alive = this.mobs.filter((m) => m.alive)
    const countWithin = (r) => alive.filter((m) => dist(hero.x, hero.y, m.x, m.y) <= r + m.radius).length
    const strong = target.kind === 'boss' || Boolean(target.affix) || target.kind === 'guardian' || target.kind === 'warden'

    const skippedSlots = new Set()
    let holdUltForElite = false
    const rules = !expert && Array.isArray(this.aiStrategy?.rules) ? this.aiStrategy.rules : []
    const aiCtx =
      rules.length > 0
        ? {
            hpPct,
            hasShield: hero.shield > 0,
            nearbyCount: countWithin(16),
            target,
            resonanceFull: this.resonance >= this._ultCost() && this.cooldowns.ult <= 0,
          }
        : null

    if (aiCtx) {
      for (const r of rules) {
        if (!r || !r.enabled) continue
        if (!this._evalAiCondition(r.condition, aiCtx)) continue
        if (r.action?.type === 'skip_slot' && r.action.value) skippedSlots.add(String(r.action.value))
        else if (r.action?.type === 'hold_ult_elite') holdUltForElite = true
      }
    }

    const ready = (id) => {
      const k = slotOf(id)
      return k !== null && !skippedSlots.has(k) && (this.cooldowns[k] || 0) <= 0
    }
    const cast = (id) => this.castSkill(slotOf(id), { auto: true, exact: expert })

    if (this.resonance >= this._ultCost() && this.cooldowns.ult <= 0 && (!holdUltForElite || strong)) {
      this.castUltimate()
      return
    }

    // Priority custom cast_slot rules (top to bottom)
    if (aiCtx) {
      for (const r of rules) {
        if (!r || !r.enabled || r.action?.type !== 'cast_slot') continue
        if (!this._evalAiCondition(r.condition, aiCtx)) continue
        const slotKey = String(r.action.value || '')
        if (!slotKey || skippedSlots.has(slotKey) || (this.cooldowns[slotKey] || 0) > 0) continue
        if (this.castSkill(slotKey, { auto: true, exact: expert })) return
      }
    }
    if (ready('heal') && hpPct < 0.55) return void cast('heal')
    if (ready('sanctuary') && d <= 20) return void cast('sanctuary')
    if (ready('blood_fury') && hpPct > 0.6 && strong && d <= 20) return void cast('blood_fury')
    if (ready('shield') && hero.shield <= 0 && d <= 22) return void cast('shield')
    if (ready('decoy') && countWithin(14) >= 4) return void cast('decoy')
    if (ready('summon') && this.sentinels.length === 0) return void cast('summon')
    if (ready('blade_orbit') && this.orbitBlades.length === 0 && d <= 22) return void cast('blade_orbit')
    if (ready('gravity_well') || ready('meteor')) {
      const cl = this._densestClusterPoint(13)
      if (cl && dist(hero.x, hero.y, cl.x, cl.y) <= 48) {
        if (ready('gravity_well') && cl.count >= 3) return void cast('gravity_well')
        if (ready('meteor') && (cl.count >= 2 || strong)) return void cast('meteor')
      }
    }
    if (ready('thunder_field') && d <= 18) return void cast('thunder_field')
    if (ready('whirl') && countWithin(13) >= 3) return void cast('whirl')
    if (ready('arc_chain') && (countWithin(34) >= 2 || target.kind === 'boss')) return void cast('arc_chain')
    if (ready('rift_pierce')) {
      // gap closer: only when the target is not already in melee range, or when a line of enemies is worth piercing
      const ang = Math.atan2(target.y - hero.y, target.x - hero.x)
      const ex = hero.x + Math.cos(ang) * 16
      const ey = hero.y + Math.sin(ang) * 16
      const line = alive.filter((m) => pointToSegmentDist(m.x, m.y, hero.x, hero.y, ex, ey) <= 4 + m.radius).length
      if ((d >= 8 && d <= 30) || line >= 2) return void cast('rift_pierce')
    }
    // 裂界爆 goes first against a marked target (it detonates the mark), otherwise 星蝕斬 leads
    if (ready('nova') && d <= 22 && target.markTimer > 0) return void cast('nova')
    if (ready('slash') && d <= (this._getSkillRune('slash') === 'tri_wave' ? 34 : 19)) return void cast('slash')
    if (ready('nova') && d <= 22) return void cast('nova')
  }

  // True when auto-battle decided (30% roll, once per telegraph) to stand and parry this telegraph
  // instead of walking out of it.
  _autoParryPlanned(t) {
    const slot = this._slotKeyOf('parry')
    if (slot === null) return false
    if (this.hero.parryTimer > 0 && this._autoParryRolls[t.id]) return true // mid-stance: keep standing
    if ((this.cooldowns[slot] || 0) > 0 || this.hero.parryTimer > 0) return false
    if (!(t.id in this._autoParryRolls)) {
      const chance = this._autoPlayStyle === 'expert' ? this._expertSkill : 0.3
      this._autoParryRolls[t.id] = Math.random() < chance
      const keys = Object.keys(this._autoParryRolls)
      if (keys.length > 60) delete this._autoParryRolls[keys[0]]
    }
    return this._autoParryRolls[t.id]
  }

  // 反擊架式 for auto-battle: rolls once per incoming telegraph and only then casts at the right moment
  // (30% for the AFK AI; the 'expert' test stand-in uses its read skill).
  _autoParry() {
    const slot = this._slotKeyOf('parry')
    if (slot === null || (this.cooldowns[slot] || 0) > 0 || this.hero.parryTimer > 0) return
    for (const t of this.telegraphs) {
      if (t.noDamage || t.shape === 'safezone') continue
      const remaining = t.duration - t.elapsed
      if (remaining > 0.4 || remaining < 0.06) continue
      if (!pointInTelegraph(t, this.hero.x, this.hero.y, 0.5)) continue
      if (this._autoParryPlanned(t)) {
        this.castSkill(slot, { auto: true, exact: true })
        return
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
  _pushMobTelegraph(mob, windup, tel) {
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

  _updateMobAttack(mob, d) {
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

  // Weighted by distance / HP instead of a fixed rotation, so the player has to read the boss.
  _pickBossPattern(boss) {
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
  _fireBossVolley(boss, patternName) {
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

  _triggerBossPattern(boss) {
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

  _updateTelegraphs(dt) {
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

    const runeDrop = isBossFloor ? this._rollFormRune() : null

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
      runeDrop,
    }

    soundEngine.playLevelUp()
    if (coreReward > 0) soundEngine.playBlessing()
    const coreText = coreReward > 0 ? ` · ❖ 核心 +${coreReward}` : ''
    this._setBanner(
      `深淵高塔 第 ${this.towerFloor} 層突破！`,
      `+${goldReward}G · +${crystalReward} 星晶${coreText}・挑選祝福後繼續攀升或撤回據點`,
      4.5,
      true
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
          this._waveTimer = 1.8 * (this._passiveOn('automation') ? PASSIVE_TUNING.automationWaveDelay : 1)
          if (this.wave >= 10) this._incrementQuest('wave_push', 1)
          this._checkWaveMilestones()
          this._setBanner(`第 ${this.wave} 波肅清！`, this._waveClearPreview(), 1.8)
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
      } else if (this.stageModeId === 'eclipse') {
        this._updateEclipse(dt, aliveCount)
      } else if (this.stageModeId === 'survival') {
        if (this._trialFailPending || this.hero.isDead) {
          this._failTrial('survival')
          return
        }
        this.stageTimer = Math.max(0, this.stageTimer - dt)
        this._survivalSpawnTimer -= dt
        const trialTier = this._getTrialTier()
        if (this.stageTimer > 0 && aliveCount < 7 && this._survivalSpawnTimer <= 0) {
          this._survivalSpawnTimer = 0.85
          const pool =
            trialTier >= 10
              ? ['hound', 'guardian', 'archer', 'warden', 'bomber', 'sniper', 'charger']
              : trialTier >= 5
                ? ['crawler', 'hound', 'guardian', 'archer', 'bomber', 'charger']
                : ['crawler', 'crawler', 'hound', 'archer', 'guardian']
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
          const runeDrop = this._rollFormRune()
          this.lastClearSummary = {
            mode: 'survival',
            failed: false,
            gold: bonusGold,
            crystals: bonusCrystals,
            cores: 0,
            kills: this.stageKills,
            runeDrop,
          }
          soundEngine.playLevelUp()
          this._setBanner('⏱ 30秒狂潮試煉通關！', `擊殺 ${this.stageKills} 敵・獲得 +${bonusGold}G / +${bonusCrystals} 星晶`, 4.0, true)
          this._notify(`狂潮試煉勝利！獲得 +${bonusGold}G、+${bonusCrystals} 星晶！`, '#6ceeff')
          this._saveState()
        }
      } else if (this.stageModeId === 'treasure') {
        if (this._trialFailPending || this.hero.isDead) {
          this._failTrial('treasure')
          return
        }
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
          const runeDrop = this._rollFormRune()
          this.lastClearSummary = {
            mode: 'treasure',
            failed: false,
            gold: bonusGold,
            crystals: bonusCrystals,
            cores: 0,
            kills: this.stageKills,
            runeDrop,
          }
          soundEngine.playChest()
          this._setBanner('💎 星穹財寶秘境探索完成！', `額外結算 +${bonusGold}G / +${bonusCrystals} 星晶`, 4.0, true)
          this._saveState()
        }
      } else if (this.stageModeId === 'boss_rush') {
        if (this._trialFailPending || this.hero.isDead) {
          this._failTrial('boss_rush')
          return
        }
        this.stageTimer = Math.max(0, this.stageTimer - dt)
        const bossAlive = aliveMobs.some((m) => m.kind === 'boss')
        if (!bossAlive && aliveCount === 0) {
          const trialTier = this._getTrialTier()
          const bonusGold = 4000 + trialTier * 500
          const bonusCrystals = 500 + trialTier * 100
          const coreReward = 2
          this.gold += bonusGold
          this.crystals += bonusCrystals
          this.cores += coreReward

          // Guaranteed Legendary/Mythic drop directly on victory (protected from silent salvage/sell)
          const dropTier = this._getProgressDropTier()
          const rarity = Math.random() < 0.35 ? 'mythic' : 'legendary'
          const trophyItem = generateItem(dropTier, rarity, null, 0.2, null)
          this._storeItemOrSalvage(trophyItem, { protectRare: true })

          this.waveState = 'cleared'
          this.telegraphs = []
          this._vortexPull = null
          soundEngine.setBossIntensity(false)
          soundEngine.playLevelUp()
          soundEngine.playBlessing()
          const runeDrop = this._rollFormRune()
          this.lastClearSummary = {
            mode: 'boss_rush',
            failed: false,
            gold: bonusGold,
            crystals: bonusCrystals,
            cores: coreReward,
            kills: this.stageKills,
            trophyItem,
            runeDrop,
          }
          this._setBanner(
            '☠ 首領限時強襲制霸！',
            `獲得 ❖ 星淵核心 ×2 · +${bonusGold}G · [${RARITIES[trophyItem.rarity].label}] ${trophyItem.name}`,
            4.5,
            true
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
          this._setBanner('試煉超時失敗｜深淵頭目已遁逃', '請撤回據點強化裝備與流派後再次挑戰！', 4.5, true)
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

  // What the player should work toward next (UI progress bar). items[].id are material ids.
  _getNextGoal(cp) {
    const target = EXPLORE_ZONES.find((z) => this._isZoneUnlocked(z.id) && !this.zoneProgress[z.id]?.cleared)
    if (target) {
      const cost = target.bossSigilCost || {}
      const items = Object.entries(cost).map(([id, need]) => ({ id, have: this.materials[id] || 0, need }))
      const pct = items.length
        ? items.reduce((sum, it) => sum + Math.min(1, it.have / Math.max(1, it.need)), 0) / items.length
        : 1
      const bossName = getBossConfig(target.tier, target.bossId)?.name || '區域頭目'
      if (pct >= 1) {
        return {
          kind: 'boss',
          zoneId: target.id,
          label: `討伐戰已就緒：${target.name}・${bossName}`,
          items,
          pct: 1,
          cp,
          recCp: Math.round(target.recCp * 1.3),
        }
      }
      return {
        kind: 'sigil',
        zoneId: target.id,
        label: `鍛造討伐印記：${target.name}`,
        items,
        pct: Number(pct.toFixed(3)),
        cp,
        recCp: Math.round(target.recCp * 1.3),
      }
    }
    const last = EXPLORE_ZONES[EXPLORE_ZONES.length - 1]
    const need = Math.round(last.recCp * 1.3)
    return {
      kind: 'zone',
      zoneId: last.id,
      label: '全區域已討伐・提升戰力挑戰更高的深淵高塔',
      items: [],
      pct: Number(Math.min(1, cp / Math.max(1, need)).toFixed(3)),
      cp,
      recCp: need,
    }
  }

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
    if (this._chronoUltBuffTimer > 0) {
      activeBuffs.push({ id: 'chrono_ult', label: '時潮覺醒 +20% 傷害', timer: Number(this._chronoUltBuffTimer.toFixed(1)), color: '#7ef2c8' })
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
    if (this._perfectTimer > 0) {
      activeBuffs.push({ id: 'perfectionist', label: '完美主義 (冷卻 2x)', timer: Number(this._perfectTimer.toFixed(1)), color: '#ffe08a' })
    }
    if (this._isHeroInSanctuary()) {
      activeBuffs.push({ id: 'sanctuary', label: `星靈聖域 +${Math.round(SKILL_TUNING.sanctuaryAtk * 100)}%攻`, timer: 1.0, color: '#8cf5c8' })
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
    const skillsState = {}
    for (const def of SKILL_LIBRARY) skillsState[def.id] = this.getSkillState(def.id)

    return {
      scene: this.scene,
      stageModeId: this.stageModeId,
      stageMode: STAGE_MODES[this.stageModeId] || STAGE_MODES.hub,
      activeZoneId: this.activeZoneId,
      activeZone: EXPLORE_ZONES.find((z) => z.id === this.activeZoneId) || null,
      activeTrialId: this.activeTrialId,
      eclipseBest: this.statsTotals.eclipseBest || 0,
      eclipseDodges: this.stageModeId === 'eclipse' ? this.eclipseDodges : 0,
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
      waveEvent: this.waveEvent || null,
      hazard: this._hazardDef ? { kind: this._hazardDef.kind, name: this._hazardDef.name, icon: this._hazardDef.icon, desc: this._hazardDef.desc } : null,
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
      mythicCraftPity: this.mythicCraftPity || 0,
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
        ultCost: this._ultCost(),
        undyingCd: Number((this._undyingCd || 0).toFixed(1)),
        whirlTimer: Number((this.hero.whirlTimer || 0).toFixed(2)),
        parryTimer: Number((this.hero.parryTimer || 0).toFixed(2)),
        isDead: this.hero.isDead,
        x: this.hero.x,
        y: this.hero.y,
      },
      stats,
      activeSets: this.getActiveSets(),
      lastDeath: this.lastDeath || null,
      activeAspects: this.getActiveAspects(),
      combo: this.combo,
      comboRank: getComboRank(this.combo),
      cooldowns: { ...this.cooldowns },
      cooldownMax: { ...this._cooldownMax }, // last full cooldown of each slot (haste / Lv.5 included)
      loadout: [...this.loadout],
      skills: skillsState,
      canEditLoadout: this._canEditLoadout(),
      // v6 phase B wave 2
      passives: [...this.passives],
      coreTalent: this.coreTalent,
      coreSlotOpen: this.coreSlotOpen,
      coreSlotRule: CORE_SLOT_RULE.label,
      passiveState: Object.fromEntries(PASSIVE_LIBRARY.map((d) => [d.id, this.getPassiveState(d.id)])),
      coreState: Object.fromEntries(CORE_TALENTS.map((d) => [d.id, this.getCoreState(d.id)])),
      presets: this.presets.map((pr) => ({
        ...pr,
        loadout: [...pr.loadout],
        skillRunes: { ...pr.skillRunes },
        skillDualRunes: cloneDualRunes(pr.skillDualRunes),
        passives: [...pr.passives],
        aiStrategy: cloneAiStrategy(pr.aiStrategy),
      })),
      activePresetId: this.activePresetId,
      maxPresets: MAX_PRESETS,
      // v6 phase D: manual tech & AFK AI strategy
      chain: {
        stacks: this._chainStacks,
        maxStacks: stats.chainMaxStacks,
        timer: Number((this._chainTimer || 0).toFixed(2)),
        maxTimer: MANUAL_TECH_TUNING.chainDecay,
        windowTimer: Number((this._chainWindow || 0).toFixed(2)),
        lastType: this._chainLastType,
        dmgBonusPct: Math.round(
          this._chainStacks * (MANUAL_TECH_TUNING.chainDmgPerStack + (stats.chainDmgPerStackBonus || 0)) * 100
        ),
      },
      charge: this._chargeState
        ? {
            key: this._chargeState.key,
            skillId: this._chargeState.skillId,
            ratio: Number(this._chargeState.ratio.toFixed(3)),
            full: Boolean(this._chargeState.full),
            maxTime: this._chargeState.maxTime,
            color: this._chargeState.color,
          }
        : null,
      canCancel: this._skillRecoveryTimer > 0 && this.cooldowns.dash <= 0,
      aiStrategy: cloneAiStrategy(this.aiStrategy),
      ultCost: this._ultCost(),
      skillLevels: { ...this.skillLevels },
      skillRunes: { ...this.skillRunes },
      unlockedRunes: unlockedRunesCopy,
      unlockedDualRunes: { ...this.unlockedDualRunes },
      skillDualRunes: cloneDualRunes(this.skillDualRunes),
      blessings: blessingsList,
      pendingBlessings: this.pendingBlessings.map((b) => ({ ...b })),
      routeChoices: this.routeChoices.map((r) => ({ ...r })),
      hubStations: HUB_STATIONS,
      chestsCount: this.chests.length,
      shrinesCount: this.shrines.length,
      orbitBladesCount: this.orbitBlades.length,
      decoysCount: this.decoys.length,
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
            statuses: this._statusSnapshot(target),
            frozenTimer: Number((target.frozenTimer || 0).toFixed(1)),
            meltTimer: Number((target.meltTimer || 0).toFixed(1)),
            affinity: target.affinityId ? this.getBossAffinity(target.affinityId) : null,
            affix: target.affix,
            affixLabel: target.affixLabel,
            affixColor: target.affixColor,
            color: target.color,
            staggered: Boolean(target.staggered),
            guardActive: Boolean(target.guardActive),
            wardShield: Math.round(target.wardShield || 0),
            wardShieldMax: Math.round(target.wardShieldMax || 0),
            brokenTimer: Number((target.brokenTimer || 0).toFixed(1)),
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
            statuses: this._statusSnapshot(boss),
            frozenTimer: Number((boss.frozenTimer || 0).toFixed(1)),
            meltTimer: Number((boss.meltTimer || 0).toFixed(1)),
            affinity: boss.affinityId ? this.getBossAffinity(boss.affinityId) : null,
            color: boss.color,
            brokenTimer: Number((boss.brokenTimer || 0).toFixed(1)),
            brokenDuration: boss.brokenDuration || MOB_ATTACKS.boss.brokenDuration,
            invulnTimer: Number((boss.invulnTimer || 0).toFixed(1)),
            enraged: Boolean(boss.enraged),
            enrageIn:
              boss._isZoneBoss && !boss.enraged
                ? Number(Math.max(0, MOB_ATTACKS.boss.enrageAt - this._bossFightTime).toFixed(0))
                : null,
            wardShield: Math.round(boss.wardShield || 0),
          }
        : null,
      mobsMini: this.mobs
        .filter((m) => m.alive)
        .map((m) => ({
          id: m.id,
          kind: m.kind,
          x: m.x,
          y: m.y,
          color: m.color,
          affix: m.affix,
          wardShield: Math.round(m.wardShield || 0),
        })),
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
      slotEnhance: Object.fromEntries(EQUIP_SLOTS.map((s) => [s.key, this.getSlotEnhance(s.key)])),
      totalSlotEnhance: this.getTotalSlotEnhance(),
      setResonanceTier: this.getSetResonanceTier(),
      inventory: [...this.inventory],
      guildBuffLevels: { ...this.guildBuffLevels },
      quests: this.quests.map((q) => ({ ...q })),
      chat: [...this.chat],
      settings: { ...this.settings, keybinds: { ...DEFAULT_KEYBINDS, ...(this.settings.keybinds || {}) } },
      notifications: this.notifications.map(({ id, text, color, time }) => ({ id, text, color, time })),
      // v4
      materials: { ...this.materials },
      zoneProgress: Object.fromEntries(
        EXPLORE_ZONES.map((z) => {
          const p = this.zoneProgress[z.id] || {}
          return [
            z.id,
            {
              unlocked: this._isZoneUnlocked(z.id),
              cleared: Boolean(p.cleared),
              clears: p.clears || 0,
              wave: Math.max(1, Math.floor(Number(p.wave) || 1)),
              milestones: Array.isArray(p.milestones) ? [...p.milestones] : [],
            },
          ]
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
      // v5
      lootFeed: this.lootFeed.map(({ id, text, color, rarity, kind, ttl }) => ({ id, text, color, rarity, kind, ttl: Number(ttl.toFixed(1)) })),
      nextGoal: this._getNextGoal(stats.cp),
      // v7.2 polish: custom name, cache revisions, onboarding, achievements & bestiary
      heroName: this.heroName || '星界行者',
      bagRev: this._bagRev || 0,
      gearRev: this._gearRev || 0,
      onboarding: {
        ...this.onboarding,
        kills: this.statsTotals?.totalKills || 0,
        allCleared: EXPLORE_ZONES.every((z) => this.zoneProgress[z.id]?.cleared),
      },
      achievementsClaimable: this.getAchievementList().filter((a) => a.claimable).length,
      victorySeen: Boolean(this.victorySeen),
      bestiary: { ...(this.bestiary || {}) },
    }
  }
}
