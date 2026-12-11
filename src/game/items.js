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

// What the hero's gear "looks like": the set with the most pieces (2+) tints the aura,
// otherwise the best equipped rarity does. Shared with the arena (hero aura).
export function getGearLook(equipment = {}) {
  const counts = {}
  let bestRank = 0
  let bestRarity = null
  for (const item of Object.values(equipment || {})) {
    if (!item) continue
    if (item.setId && GEAR_SETS[item.setId]) counts[item.setId] = (counts[item.setId] || 0) + 1
    const r = RARITIES[item.rarity]
    if (r && r.rank > bestRank) {
      bestRank = r.rank
      bestRarity = item.rarity
    }
  }
  let setId = null
  let setCount = 0
  for (const [id, c] of Object.entries(counts)) {
    if (c > setCount) {
      setId = id
      setCount = c
    }
  }
  const set = setCount >= 2 ? GEAR_SETS[setId] : null
  return {
    setId: set ? setId : null,
    setCount: set ? setCount : 0,
    color: set?.color || (bestRarity ? RARITIES[bestRarity].color : '#8f6cff'),
    rarity: bestRarity,
    rank: bestRank,
  }
}

// Hero appearance from gear (overlay layers built by scripts/make_mob_art.py, HERO_LOOKS):
// blade colour from the weapon's rarity, cape / plume / tabard from the set with the most
// pieces (2+), armour glow lines from the better of helm and armour rarity. null = original art.
const HERO_BLADE_LOOKS = { common: 'common', rare: 'rare', epic: 'epic', mythic: 'mythic' }
const HERO_GLOW_LOOKS = { common: 'common', epic: 'epic', legendary: 'legendary', mythic: 'mythic' }
const HERO_CLOTH_LOOKS = new Set(['storm', 'blood', 'bastion', 'fleet', 'frost', 'eclipse', 'titan', 'chrono'])

export function getHeroLook(equipment = {}) {
  const eq = equipment || {}
  const blade = eq.weapon ? HERO_BLADE_LOOKS[eq.weapon.rarity] || null : null
  const set = getGearLook(eq).setId
  const cloth = set && HERO_CLOTH_LOOKS.has(set) ? set : null
  const rank = (it) => (it && RARITIES[it.rarity] ? RARITIES[it.rarity].rank : 0)
  const best = rank(eq.armor) >= rank(eq.helm) ? eq.armor : eq.helm
  const glow = best ? HERO_GLOW_LOOKS[best.rarity] || null : null
  return { blade, cloth, glow }
}

// File names (without extension) of the overlay layers for a look and pose ('' | 'windup' | 'attack').
export function heroLookLayers(look, pose = '') {
  const prefix = `hero${pose ? `_${pose}` : ''}__`
  const out = []
  for (const region of ['cloth', 'glow', 'blade']) {
    if (look?.[region]) out.push(`${prefix}${region}_${look[region]}`)
  }
  return out
}
