import { ECONOMY, EXPLORE_ZONES, clamp } from '../../constants.js'

export const NO_MODS = Object.freeze({})
export const REACTION_ORDER = ['shatter', 'detonate', 'overload', 'melt']
export const MAX_PARTICLES = 300
export const MAX_FLOATING_TEXTS = 44
export const MAX_LOOT_FEED = 8
// Level design: deaths on the same explore wave before the run is pulled back, and by how much
export const EXPLORE_PULLBACK = { deaths: 2, waves: 2 }
export const LOOT_FEED_TTL = 6
export const BASE_MAX_INVENTORY = 120
export const MAX_CHAT = 60
export const ENHANCE_TROPHY_FROM = 10 // levels +11..+15 also cost one boss trophy
export const ZONE_ORDER = EXPLORE_ZONES.map((z) => z.id)
export const ZONE_ATK_EXPONENT = 1.0 // mob damage vs zone recommended CP
export const RESPEC_GOLD_COST = ECONOMY.respecGold

let uidCounter = 1
export function nextId(prefix = 'id') {
  uidCounter += 1
  return `${prefix}-${uidCounter}`
}

export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1)
}

export function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq <= 1e-6) return dist(px, py, x1, y1)
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1)
  return dist(px, py, x1 + t * dx, y1 + t * dy)
}

export function angleDiff(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b))
}

// Is (px, py) inside telegraph t (pad widens the hit area)?
export function pointInTelegraph(t, px, py, pad = 0) {
  if (!t) return false
  if (t.shape === 'circle') return dist(px, py, t.x, t.y) <= t.radius + pad
  if (t.shape === 'line') {
    return pointToSegmentDist(px, py, t.x, t.y, t.x2 ?? t.x, t.y2 ?? t.y) <= (t.width || 6) * 0.5 + pad
  }
  if (t.shape === 'cone') {
    const d = dist(px, py, t.x, t.y)
    if (d > t.radius + pad) return false
    if (d <= 1.5 + pad) return true
    return Math.abs(angleDiff(Math.atan2(py - t.y, px - t.x), t.angle)) <= t.arc / 2 + (pad > 0 ? 0.12 : 0)
  }
  if (t.shape === 'ring') {
    const d = dist(px, py, t.x, t.y)
    const inner = t.innerRadius ?? t.radius * 0.5
    return d >= inner - pad && d <= t.radius + pad
  }
  if (t.shape === 'safezone') return dist(px, py, t.x, t.y) > t.radius - pad
  return false
}

export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj))
}

export const SHRINE_DEFS = {
  fury: { kind: 'fury', name: '狂暴星柱', icon: '🔥', color: '#ff835c' },
  heal: { kind: 'heal', name: '治癒星泉', icon: '✚', color: '#71e0a0' },
  bomb: { kind: 'bomb', name: '裂隙爆晶', icon: '💥', color: '#72ebff' },
}
