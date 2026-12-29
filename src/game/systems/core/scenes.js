import { EXPLORE_ZONES, RIFT_ANOMALIES, SHOP_ITEMS, clamp, getZoneTheme } from '../../constants.js'
import { soundEngine } from '../../audio.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== HUB & COMBAT SCENE TRANSITIONS ====================

/** @this {GameEngine} */
export function _clearCombatEntities() {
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
  this.timeScale = 1
  this.screenShake = 0
  this._autoTelegraphTime = 0
  this._bossFightTime = 0
}

/** @this {GameEngine} */
export function _clearTempCombatTimers() {
  this.duel = { step:0, window:0, delay:0, guard:0, guardCd:0, riposte:0, held:false, padHeld:false }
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

/** @this {GameEngine} */
export function _resetHeroForScene(fullHeal = true) {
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

/** @this {GameEngine} */
export function _consumeActiveElixirsForCombat(preserveExisting = false) {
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

/** @this {GameEngine} */
export function _enterHubState(showBanner = true) {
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

/** @this {GameEngine} */
export function returnToHub() {
  soundEngine.unlock()
  this._enterHubState(true)
  soundEngine.playUiClick()
  this._notify('已撤回星墜觀測據點，狀態已完全恢復', '#ffd670')
  this._saveState()
  return true
}

/** @this {GameEngine} */
export function enterExplore(zoneId = 'frontier_obsidian') {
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

/** @this {GameEngine} */
export function enterTower(floor = null, keepRunProgress = false) {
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

/** @this {GameEngine} */
export function climbNextTowerFloor() {
  soundEngine.unlock()
  if (this.pendingBlessings.length > 0) {
    const pick = this.pendingBlessings[Math.floor(Math.random() * this.pendingBlessings.length)]
    this.pickBlessing(pick.id)
  }
  const nextFloor = Math.min(this.towerFloor + 1, this.highestTowerFloor + 1)
  return this.enterTower(nextFloor, true)
}
