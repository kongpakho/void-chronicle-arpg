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
import { CORE_SLOT_RULE, DEFAULT_AI_STRATEGY, DEFAULT_KEYBINDS, INITIAL_QUESTS, MOB_ATTACKS, PASSIVE_SLOT_COUNT, PASSIVE_TUNING, DEFAULT_LOADOUT, DUAL_RUNE_TUNING, SKILL_LIBRARY, clamp, createStarterEquipment, expForLevel } from './constants.js'
import { createRng } from './rng.js'
import { buildDefaultPresets, buildSavePayload, cloneAiStrategy, defaultZoneProgress, emptyDualRunes, emptySlotEnhance, AUTO_BACKUP_INTERVAL_S, writeBackup } from './save.js'
import { BASE_MAX_INVENTORY, dist, deepClone } from './systems/core/shared.js'
import * as duel from './systems/core/duel.js'
import * as expedition from './systems/core/expedition.js'
import * as persistence from './systems/core/persistence.js'
import * as runes from './systems/core/runes.js'
import * as equipment from './systems/core/equipment.js'
import * as statistics from './systems/core/statistics.js'
import * as scenes from './systems/core/scenes.js'
import * as trials from './systems/core/trials.js'
import * as zones from './systems/core/zones.js'
import * as offline from './systems/core/offline.js'
import * as encounters from './systems/core/encounters.js'
import * as hazards from './systems/core/hazards.js'
import * as feedback from './systems/core/feedback.js'
import * as loot from './systems/core/loot.js'
import * as damage from './systems/core/damage.js'
import * as reactions from './systems/core/reactions.js'
import * as controls from './systems/core/controls.js'
import * as loadouts from './systems/core/loadouts.js'
import * as strategy from './systems/core/strategy.js'
import * as forge from './systems/core/forge.js'
import * as rewards from './systems/core/rewards.js'
import * as casting from './systems/core/casting.js'
import * as skills from './systems/core/skills.js'
import * as profile from './systems/core/profile.js'
import * as movement from './systems/core/movement.js'
import * as zonesFx from './systems/core/zonesFx.js'
import * as summons from './systems/core/summons.js'
import * as enemies from './systems/core/enemies.js'
import * as bosses from './systems/core/bosses.js'
import * as projectiles from './systems/core/projectiles.js'
import * as waves from './systems/core/waves.js'
import * as hud from './systems/core/hud.js'

export class GameEngine {
  get coreSlotOpen() {
    return this.level >= CORE_SLOT_RULE.level || Boolean(this.zoneProgress[CORE_SLOT_RULE.zoneId] && this.zoneProgress[CORE_SLOT_RULE.zoneId].cleared)
  }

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
    if (this.waveState === 'passage') {
      this._walkPassage(dt)
      this._updateVisuals(dt, dtReal)
      return
    }
    if (this._trialPaused()) {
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
    this._updateDuel(dt)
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
}

// Systems share one simulation state. Preserve the public class API and reject accidental overrides.
for (const system of [
  duel,
  expedition,
  persistence,
  runes,
  equipment,
  statistics,
  scenes,
  trials,
  zones,
  offline,
  encounters,
  hazards,
  feedback,
  loot,
  damage,
  reactions,
  controls,
  loadouts,
  strategy,
  forge,
  rewards,
  casting,
  skills,
  profile,
  movement,
  zonesFx,
  summons,
  enemies,
  bosses,
  projectiles,
  waves,
  hud,
]) {
  for (const [name, method] of Object.entries(system)) {
    if (name in GameEngine.prototype) throw new Error('Duplicate engine method: ' + name)
    Object.defineProperty(GameEngine.prototype, name, { value: method, configurable: true, writable: true })
  }
}
