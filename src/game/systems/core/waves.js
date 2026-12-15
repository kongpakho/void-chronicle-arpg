import { BLESSINGS, PASSIVE_TUNING, RARITIES, generateItem } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { shuffleCopy } from '../../rng.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

/** @this {GameEngine} */
export function _triggerTowerFloorCleared() {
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

/** @this {GameEngine} */
export function _updateWaveFlow(dt) {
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
    } else if (this.stageModeId === 'expedition') {
      this._updateExpedition(dt, aliveCount)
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
