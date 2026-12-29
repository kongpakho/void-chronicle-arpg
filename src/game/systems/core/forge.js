import { EQUIP_SLOTS, EXPLORE_ZONES, GEAR_SETS, ITEM_ASPECTS, RARITIES, SET_CRAFT_MATERIAL, SET_RESONANCE_TIERS, SHOP_ITEMS, clamp, econScale, generateItem, getItemPower, getSetResonanceTier, rollRandomAspect } from '../../constants.js'
import { soundEngine } from '../../audio.js'
import { MAX_ENHANCE } from '../../items.js'
import { BASE_MAX_INVENTORY, ENHANCE_TROPHY_FROM } from './shared.js'

/** @typedef {import('../../engine.js').GameEngine} GameEngine Each exported function becomes a GameEngine method. */

// ==================== BLACKSMITH (UNIFIED SLOT ENHANCE + PITY, CRAFT, REFORGE) ====================

/** @this {GameEngine} */
export function getEnhanceInfo(slotKey) {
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
/** @this {GameEngine} */
export function _pickTrophyForEnhance() {
  for (const z of EXPLORE_ZONES) {
    if ((this.materials[z.trophyMaterial] || 0) > 0) return z.trophyMaterial
  }
  return EXPLORE_ZONES[0].trophyMaterial
}

// Any zone's rare material that can afford targeted set crafting (prefers first affordable, else most-owned, else zone 1).
/** @this {GameEngine} */
export function _pickRareMaterialForCraft(qty = 20) {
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

/** @this {GameEngine} */
export function enhanceSlot(slotKey) {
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

/** @this {GameEngine} */
export function getCraftCost(guaranteedMythic = false, setId = null) {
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

/** @this {GameEngine} */
export function craftEquipment(slotKey, setId = null, guaranteedMythic = false) {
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

/** @this {GameEngine} */
export function getReforgeCost(slotKey) {
  const item = this.equipment[slotKey]
  const count = item ? item.reforgeCount || 0 : 0
  const scale = econScale(item ? item.tier || 1 : 1)
  return {
    gold: Math.round((2500 + count * 1200) * scale),
    crystals: Math.round((200 + count * 100) * scale),
    count,
  }
}

/** @this {GameEngine} */
export function reforgeSlotAspect(slotKey) {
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

/** @this {GameEngine} */
export function buyShopItem(shopItemId) {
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

/** @this {GameEngine} */
export function equipItem(itemId) {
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

/** @this {GameEngine} */
export function toggleLockItem(itemId) {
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

/** @this {GameEngine} */
export function sellItem(itemId) {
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

/** @this {GameEngine} */
export function salvageItem(itemId) {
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
/** @this {GameEngine} */
export function _isGearUpgrade(item) {
  if (!item?.slot) return false
  return getItemPower(item) > getItemPower(this.equipment[item.slot])
}

/** @this {GameEngine} */
export function _matchBulkDispose(item, { maxRarity = 'rare', obsoleteOnly = false } = {}) {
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

/** @this {GameEngine} */
export function _countProtectedUpgrades(maxRarity) {
  let n = 0
  for (const item of this.inventory) {
    if (!item || item.locked || !this._isGearUpgrade(item)) continue
    const rank = RARITIES[item.rarity]?.rank || 1
    if (maxRarity === 'all' || !maxRarity || rank <= (RARITIES[maxRarity]?.rank || 2)) n += 1
  }
  return n
}

/** @this {GameEngine} */
export function previewBulkDispose({ mode = 'sell', maxRarity = 'rare', obsoleteOnly = false } = {}) {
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

/** @this {GameEngine} */
export function bulkDisposeItems({ mode = 'sell', maxRarity = 'rare', obsoleteOnly = false } = {}) {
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

/** @this {GameEngine} */
export function salvageLowRarity() {
  return this.bulkDisposeItems({ mode: 'salvage', maxRarity: 'rare', obsoleteOnly: false }).count
}
