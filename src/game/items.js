// Pure item helpers shared by the engine, save loader and idle simulation.
import { GEAR_SETS, ITEM_ASPECTS, RARITIES } from './constants.js'

export const MAX_ENHANCE = 15

export function normalizeItem(item) {
  if (!item || typeof item !== 'object') return item
  if (!RARITIES[item.rarity]) item.rarity = 'common'
  if (typeof item.tier !== 'number' || item.tier < 1) item.tier = 1
  if (typeof item.enhance !== 'number' || item.enhance < 0) item.enhance = 0
  item.enhance = Math.min(MAX_ENHANCE, Math.floor(item.enhance))
  if (item.aspect && !ITEM_ASPECTS[item.aspect]) item.aspect = null
  if (item.aspect === undefined) item.aspect = null
  if (item.setId && !GEAR_SETS[item.setId]) item.setId = null
  if (item.setId === undefined) item.setId = null
  item.locked = Boolean(item.locked)
  item.reforgeCount = Math.max(0, Math.floor(item.reforgeCount || 0))
  return item
}

export function getItemSellGold(item) {
  if (!item) return 0
  const r = RARITIES[item.rarity] || RARITIES.common
  return Math.round(r.sellGold * (1 + ((item.tier || 1) - 1) * 0.16) + (item.enhance || 0) * 35)
}

export function getItemSalvageCrystals(item) {
  if (!item) return 0
  const r = RARITIES[item.rarity] || RARITIES.common
  return Math.round(r.salvageCrystals * (1 + ((item.tier || 1) - 1) * 0.12) + (item.enhance || 0) * 10)
}

export function itemSummary(item) {
  if (!item) return null
  return {
    id: item.id,
    name: item.name,
    rarity: item.rarity,
    slot: item.slot,
    tier: item.tier,
    setId: item.setId || null,
    aspect: item.aspect || null,
  }
}

export function rarityRank(rarity) {
  return (RARITIES[rarity] || RARITIES.common).rank
}

export function isAutoSold(item, autoSellRarity) {
  if (!item || !autoSellRarity || autoSellRarity === 'off' || !RARITIES[autoSellRarity]) return false
  return rarityRank(item.rarity) <= RARITIES[autoSellRarity].rank
}
