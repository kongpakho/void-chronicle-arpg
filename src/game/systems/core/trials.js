import { BLESSINGS, ECLIPSE_TRIAL, TRIAL_MODES, getBossConfig, getZoneTheme } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { shuffleCopy } from '../../rng.js'
import { nextId } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function enterTrial(trialId) {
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
  if (!['eclipse','expedition'].includes(trial.id)) {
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

  // Free challenges never spend prepared elixirs.
  if (['eclipse','expedition'].includes(trial.id)) this.combatElixirs = []
  else this._consumeActiveElixirsForCombat(false)
  this._clearCombatEntities()
  this._clearTempCombatTimers()
  this._resetHeroForScene(true)
  if (!['eclipse','expedition'].includes(trial.id)) this._spawnStageShrines()

  if (trial.id === 'expedition') {
    this.maxWave = 4
    this.peril = 0
    this._startChamber(1 + Math.floor(Math.random() * 4))
  } else if (trial.id === 'eclipse') {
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

/** @this {GameEngine} */
export function _trialPaused() {
  return ['eclipse','expedition'].includes(this.stageModeId) && this.waveState !== 'combat'
}

/** @this {GameEngine} */
export function _spawnEclipseWave() {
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

/** @this {GameEngine} */
export function _updateEclipse(dt, aliveCount) {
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

/** @this {GameEngine} */
export function chooseEclipseSeal(id) {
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
