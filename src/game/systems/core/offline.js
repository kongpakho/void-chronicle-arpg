import { EXPLORE_ZONES, OFFLINE_REWARD_RULES } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { normalizeItem } from '../../items.js'
import { afkPassiveEffects, effectiveOfflineSeconds, estimateFarmRate, mergeRewardBundles, simulateIdle } from '../../idle.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ---------- Offline & background rewards ----------

/** @this {GameEngine} */
export function _computeIdleReward(zoneId, seconds, source, applyReduction) {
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

/** @this {GameEngine} */
export function _queueIdleReward(bundle) {
  if (!bundle) return
  this.pendingOfflineReward = mergeRewardBundles(this.pendingOfflineReward, bundle)
}

/** @this {GameEngine} */
export function _applyLoadedSaveMeta() {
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

/** @this {GameEngine} */
export function claimOfflineReward() {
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

/** @this {GameEngine} */
export function dismissOfflineReward() {
  // Rewards are never lost: dismissing claims them.
  return this.claimOfflineReward()
}

/** @this {GameEngine} */
export function resumeAfk() {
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

/** @this {GameEngine} */
export function setPageHidden(hidden) {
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

/** @this {GameEngine} */
export function markUnload() {
  this._saveState()
}
