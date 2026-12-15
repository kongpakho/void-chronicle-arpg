import { BOSS_AFFINITIES, EXPLORE_ZONES, MATERIALS, MATERIAL_EXCHANGE, RARITIES, TRIAL_MODES, ZONE_BOSS_CONFIG, generateItem, getBossConfig, getItemPower, getZoneTheme } from '../../constants.js'
import { soundEngine } from '../../audio.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== v4: ZONES, MATERIALS, ZONE BOSS & AFK FARMING ====================

/** @this {GameEngine} */
export function _getZone(zoneId) {
  if (!zoneId) return null
  return EXPLORE_ZONES.find((z) => z.id === zoneId) || null
}

/** @this {GameEngine} */
export function _isZoneScaledMode() {
  return this.stageModeId === 'explore' || this.stageModeId === 'zone_boss'
}

// Auto-battle only drives the hero inside explore zones.
/** @this {GameEngine} */
export function _autoActive() {
  return this.auto && this.stageModeId === 'explore'
}

/** @this {GameEngine} */
export function _isAfkFarming() {
  return this.scene === 'combat' && this.stageModeId === 'explore' && this.auto && Boolean(this.activeZoneId)
}

/** @this {GameEngine} */
export function _isZoneUnlocked(zoneId) {
  const zone = this._getZone(zoneId)
  if (!zone) return false
  const prog = this.zoneProgress[zone.id]
  if (prog && prog.unlocked) return true
  if (!zone.unlockAfter) return true
  return Boolean(this.zoneProgress[zone.unlockAfter]?.cleared)
}

/** @this {GameEngine} */
export function _highestClearedZone() {
  let best = null
  for (const z of EXPLORE_ZONES) {
    if (this.zoneProgress[z.id]?.cleared) best = z
  }
  return best
}

/** @this {GameEngine} */
export function _hasMaterials(cost) {
  if (!cost) return true
  for (const [id, qty] of Object.entries(cost)) {
    if ((this.materials[id] || 0) < qty) return false
  }
  return true
}

/** @this {GameEngine} */
export function _spendMaterials(cost) {
  if (!this._hasMaterials(cost)) return false
  for (const [id, qty] of Object.entries(cost || {})) {
    this.materials[id] = (this.materials[id] || 0) - qty
    if (this.materials[id] <= 0) delete this.materials[id]
  }
  return true
}

/** @this {GameEngine} */
export function _describeMissingMaterials(cost) {
  const parts = []
  for (const [id, qty] of Object.entries(cost || {})) {
    const have = this.materials[id] || 0
    if (have < qty) parts.push(`${MATERIALS[id]?.name || id} ${have}/${qty}`)
  }
  return parts.join('、')
}

/** @this {GameEngine} */
export function _addMaterials(map, { track = false, x = null, y = null } = {}) {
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

/** @this {GameEngine} */
export function _trackFarm(field, amount) {
  if (!this.farmSession || this.stageModeId !== 'explore' || !(amount > 0)) return
  this.farmSession[field] = (this.farmSession[field] || 0) + amount
}

/** @this {GameEngine} */
export function _startFarmSession(zoneId) {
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

/** @this {GameEngine} */
export function _getFarmSessionSnapshot() {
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

/** @this {GameEngine} */
export function _getProgressDropTier() {
  const towerTier = Math.max(1, Math.floor(this.highestTowerFloor / 2) + 1)
  const cleared = this._highestClearedZone()
  return Math.max(towerTier, cleared ? cleared.dropTier : 1)
}

/** @this {GameEngine} */
export function _getTrialTier() {
  const cleared = this._highestClearedZone()
  const zoneEquiv = cleared ? Math.max(1, cleared.dropTier * 2 - 1) : 1
  return Math.max(1, this.highestTowerFloor + 1, zoneEquiv)
}

/** @this {GameEngine} */
export function _isDevCommandsAllowed() {
  if (typeof window === 'undefined') return true
  try {
    return Boolean(import.meta.env?.DEV)
  } catch {
    return false
  }
}

// Never salvages locked items, mythic/protected rewards, or something that upgrades CP / slot power.
/** @this {GameEngine} */
export function _storeItemOrSalvage(item, { protectRare = false } = {}) {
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

/** @this {GameEngine} */
export function _evalEquipmentDelta(item) {
  if (!item || !item.slot) return 0
  const curCp = this._computeStats().cp
  const prev = this.equipment[item.slot]
  this.equipment[item.slot] = item
  const nextCp = this._computeStats().cp
  this.equipment[item.slot] = prev
  return nextCp - curCp
}

// { resist: [{status,label,desc}], weak: [{status,label,desc}] } for a boss affinity id (or empty lists)
/** @this {GameEngine} */
export function getBossAffinity(affinityId) {
  const a = BOSS_AFFINITIES[affinityId]
  if (!a) return { resist: [], weak: [] }
  return { resist: a.resist.map((r) => ({ ...r })), weak: a.weak.map((w) => ({ ...w })) }
}

/** @this {GameEngine} */
export function getZoneBossInfo(zoneId) {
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

/** @this {GameEngine} */
export function enterZoneBoss(zoneId) {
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

/** @this {GameEngine} */
export function _triggerZoneBossCleared() {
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

/** @this {GameEngine} */
export function _failZoneBoss() {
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

/** @this {GameEngine} */
export function _failTrial(modeId) {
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

/** @this {GameEngine} */
export function exchangeMaterial(fromId) {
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
