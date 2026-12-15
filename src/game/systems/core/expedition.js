import { BLESSINGS, EXPLORE_ZONES, getZoneTheme } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { shuffleCopy } from '../../rng.js'
import { dist } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

const packs = [
  ['crawler','hound','bomber','spore_nest','hound'],
  ['sniper','charger','hound','archer','guardian'],
  ['bomber','turret','charger','crawler','guardian'],
  ['warden','guardian','hound','sniper','crawler'],
]
const seals = ['shatter_breaker','crit_storm','vampiric_nova','meteor_rain','ult_overcharge','cd_accel','dash_master','sword_aura']

/** @this {GameEngine} */
export function _startChamber(theme, risk = false) {
  this.zoneThemeIndex = theme
  this._tickStatsCache = null
  this.waveState = 'combat'
  this.routeChoices = []
  this._clearCombatEntities()
  this._clearTempCombatTimers()
  this._resetHeroForScene(this.wave === 1)
  this.hero.y = 67
  this.hero.aimAngle = -Math.PI / 2
  this.hero.iFrames = .85
  const boss = this.wave === this.maxWave
  soundEngine.setTheme(getZoneTheme(theme).id)
  soundEngine.setBossIntensity(boss)
  const zone = EXPLORE_ZONES[theme-1]
  if (this.wave > 1) this._setupHazards(zone)
  const opts = {
    scaleMode:'tower', floor:this.riftDepth,
    hpMult:boss ? (risk ? 9.5 : 8) : 2.1 + this.wave * .84,
    atkMult:risk ? 1.25 : 1,
  }
  if (boss) {
    const mob = this._spawnMob('boss',50,36,{...opts, forcedBossId:zone.bossId})
    this.mobs.push(mob)
    this.targetId = mob.id
    if (risk) {
      for (const x of [28,72]) this.mobs.push(this._spawnMob('hound',x,44,{...opts,hpMult:2.4}))
    }
    soundEngine.playBossRoar()
  } else {
    const pack = shuffleCopy(packs[theme-1])
    if (risk) pack.push('charger')
    pack.forEach((kind,i) => {
      this.mobs.push(this._spawnMob(kind, 20 + (i % 3) * 30 + Math.random()*6 - 3,
        24 + Math.floor(i / 3) * 20 + Math.random()*5, {...opts, rollAffix:risk && i===0}))
    })
    this._spawnStageShrines()
  }
  this._ensureValidTarget()
  this._setBanner(`深境 ${this.wave} / ${this.maxWave} · ${getZoneTheme(theme).name}`,
    boss ? `擊敗 ${this.mobs[0].name} 與援軍` : '清除敵群，選擇下一道裂隙', 2, true)
}

/** @this {GameEngine} */
export function choosePassage(side) {
  if (this.stageModeId !== 'expedition' || this.waveState !== 'passage') return false
  const gate = this.routeChoices.find(r => r.id === side)
  if (!gate) return false
  if (gate.risk) this.peril++
  this.blessings[gate.seal.id] = 1
  this.wave++
  this._startChamber(gate.theme,gate.risk)
  if (!gate.risk) this.hero.hp = Math.min(this.hero.maxHp,this.hero.hp + Math.round(this.hero.maxHp * .45))
  soundEngine.playBlessing()
  this._notify(`星印 · ${gate.seal.name}`, gate.seal.color)
  return true
}

/** @this {GameEngine} */
export function _updateExpedition(dt, alive) {
  this.stageTimer = Math.max(0, this.stageTimer - dt)
  if (this.hero.isDead || this._trialFailPending || this.stageTimer <= 0) return this._failTrial('expedition')
  if (alive) return
  for (const chest of [...this.chests]) this._openChest(chest)
  for (const drop of this.lootDrops.splice(0)) this._collectLoot(drop)
  this.cancelSkillCharge()
  this._clearCombatEntities()
  this._clearTempCombatTimers()
  this.hero.action = 'idle'
  this.hero.actionTimer = this.hero.dashTimer = this.hero.vx = this.hero.vy = 0
  this.hero.aimAngle = -Math.PI / 2
  if (this.wave < this.maxWave) {
    this.waveState = 'passage'
    const themes = shuffleCopy([1,2,3,4].filter(i=>i!==this.zoneThemeIndex))
    const available = shuffleCopy(BLESSINGS.filter(b=>seals.includes(b.id) && !this.blessings[b.id]))
    this.hero.x = 50
    this.hero.y = 63
    this.routeChoices = ['rest','peril'].map((id,i) => ({
      id, x: i ? 68 : 32, y: 38, seal:available[i], theme:themes[i], name:getZoneTheme(themes[i]).name, risk:!!i,
    }))
    soundEngine.playBlessing()
    return
  }
  this.waveState = 'cleared'
  const gold = 1000 + 500 * this.peril
  const crystals = 150 + 75 * this.peril
  const cores = this.peril >= 2 ? 1 : 0
  this.gold += gold
  this.crystals += crystals
  this.cores += cores
  this.lastClearSummary = {mode:'expedition', failed:false, gold, crystals, cores, kills:this.stageKills, peril:this.peril}
  this.statsTotals.expeditions = (this.statsTotals.expeditions || 0) + 1
  soundEngine.setBossIntensity(false)
  soundEngine.playLevelUp()
  this._saveState()
}

/** @this {GameEngine} */
export function _walkPassage(dt) {
  this._updateHeroHub(dt)
  this._updateHeroAnimState()
  this._updateCamera(dt)
  for (const gate of this.routeChoices) {
    if (dist(gate.x,gate.y,this.hero.x,this.hero.y)<5) {
      this.choosePassage(gate.id)
      break
    }
  }
}
