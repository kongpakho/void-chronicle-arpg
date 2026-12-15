import { BLESSINGS, GUILD_BUFFS } from '../../constants.js'
import { soundEngine } from '../../audio.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== BLESSINGS, GUILD & BOUNTY QUESTS ====================

/** @this {GameEngine} */
export function pickBlessing(blessingId) {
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

/** @this {GameEngine} */
export function upgradeGuildBuff(buffId) {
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

/** @this {GameEngine} */
export function claimQuest(questId) {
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
