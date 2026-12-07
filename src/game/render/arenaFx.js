// Arena-level juice that is independent of individual sprite drawing:
// ground shadows, spawn portals, death dissolve bursts, vignette / zone-boss arena dressing.

import { clamp, getZoneTheme, worldToScreen } from '../constants'
import { isMobRenderable, spawnProgress } from './actorAnim'
import { drawAdditiveGlow, drawEllipseOutline, drawFourPointStar, drawPolyline, drawSegmentedArc, hashNoise, parseColor } from './draw'

const SHADOW_RADIUS = {
  boss: 50,
  guardian: 28,
  hound: 21,
  crawler: 19,
  treasure_imp: 19,
  hero: 22,
}

const DEATH_SIZE = {
  boss: 2.4,
  guardian: 1.35,
  hound: 1,
  crawler: 0.95,
  treasure_imp: 1,
  hero: 1.1,
}

function getScaleFactor(w, h) {
  return clamp(Math.min(w, h) / 760, 0.72, 1.35)
}

function depthScaleOf(sy, h, scaleFactor) {
  return (0.86 + clamp(sy / h) * 0.24) * scaleFactor
}

export function findLiveBoss(engine) {
  const mobs = engine.mobs || []
  for (let i = 0; i < mobs.length; i += 1) {
    const m = mobs[i]
    if (m && m.kind === 'boss' && isMobRenderable(m)) return m
  }
  return null
}

// --------------------------------------------------------------------------
// Ground shadows (normal blend layer under glows and sprites)
// --------------------------------------------------------------------------
export function renderShadows(g, w, h, engine, anim) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = getScaleFactor(w, h)

  const mobs = engine.mobs || []
  for (let i = 0; i < mobs.length; i += 1) {
    const mob = mobs[i]
    if (!isMobRenderable(mob)) continue
    const st = anim.getMob(mob.id)
    const p = worldToScreen(mob.x, mob.y, w, h, camera)
    const s = depthScaleOf(p.y, h, scaleFactor)
    const lift = st ? st.lift : 0
    const grow = st ? Math.min(1, spawnProgress(st.age) * 1.4) : 1
    const shrink = 1 - clamp(lift / (70 * s)) * 0.45
    const rx = (SHADOW_RADIUS[mob.kind] || 20) * s * shrink * grow
    if (rx <= 0.5) continue
    g.ellipse(p.x, p.y + 2 * s, rx, rx * 0.34).fill({ color: 0x02030a, alpha: 0.44 * shrink * grow })
    g.ellipse(p.x, p.y + 2 * s, rx * 0.6, rx * 0.2).fill({ color: 0x000000, alpha: 0.28 * shrink * grow })
  }

  const hero = engine.hero
  if (hero && !hero.isDead) {
    const p = worldToScreen(hero.x, hero.y, w, h, camera)
    const s = depthScaleOf(p.y, h, scaleFactor)
    const hs = anim.hero
    const shrink = 1 - clamp(hs.lift / (70 * s)) * 0.45
    const grow = Math.min(1, spawnProgress(hs.age) * 1.4)
    const rx = SHADOW_RADIUS.hero * s * shrink * grow
    if (rx > 0.5) {
      g.ellipse(p.x, p.y + 2 * s, rx, rx * 0.34).fill({ color: 0x02030a, alpha: 0.46 * shrink * grow })
      g.ellipse(p.x, p.y + 2 * s, rx * 0.58, rx * 0.2).fill({ color: 0x000000, alpha: 0.3 * shrink * grow })
    }
  }

  const sentinels = engine.sentinels || []
  for (let i = 0; i < sentinels.length; i += 1) {
    const sen = sentinels[i]
    const p = worldToScreen(sen.x, sen.y, w, h, camera)
    const s = depthScaleOf(p.y, h, scaleFactor)
    g.ellipse(p.x, p.y + 4 * s, 11 * s, 3.6 * s).fill({ color: 0x02030a, alpha: 0.26 })
  }

  // Fading shadows of dissolving actors
  for (let i = 0; i < anim.deaths.length; i += 1) {
    const d = anim.deaths[i]
    if (!d.active) continue
    const t = clamp(d.t / d.dur)
    const p = worldToScreen(d.x, d.y, w, h, camera)
    const s = depthScaleOf(p.y, h, scaleFactor)
    const rx = (SHADOW_RADIUS[d.kind] || 20) * s * (1 - t * 0.5)
    g.ellipse(p.x, p.y + 2 * s, rx, rx * 0.34).fill({ color: 0x02030a, alpha: 0.4 * (1 - t) })
  }
}

// --------------------------------------------------------------------------
// Spawn-in portals (additive vfx layer)
// --------------------------------------------------------------------------
export function renderSpawnPortals(g, w, h, engine, anim, time) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = getScaleFactor(w, h)
  const mobs = engine.mobs || []
  for (let i = 0; i < mobs.length; i += 1) {
    const mob = mobs[i]
    if (!isMobRenderable(mob)) continue
    const st = anim.getMob(mob.id)
    if (!st || st.age > 0.6) continue
    const t = clamp(st.age / 0.6)
    const fade = 1 - t
    const p = worldToScreen(mob.x, mob.y, w, h, camera)
    const s = depthScaleOf(p.y, h, scaleFactor)
    const size = mob.kind === 'boss' ? 2.2 : mob.kind === 'guardian' ? 1.3 : 1
    const r = (18 + t * 26) * s * size
    const color = mob.color || '#aa6bff'
    drawEllipseOutline(g, p.x, p.y + 2 * s, r, r * 0.36, color, 2.4 * s, fade * 0.9)
    drawSegmentedArc(g, p.x, p.y + 2 * s, r * 0.72, r * 0.26, time * 6, time * 6 + Math.PI * 2, '#ffffff', 1.4 * s, fade * 0.7, 12)
    // Vertical summoning beam
    const beamH = (70 + 40 * size) * s
    const bw = 9 * s * size * fade
    if (bw > 0.3) {
      g.rect(p.x - bw, p.y - beamH, bw * 2, beamH).fill({ color: parseColor(color), alpha: 0.22 * fade })
      g.rect(p.x - bw * 0.35, p.y - beamH, bw * 0.7, beamH).fill({ color: 0xffffff, alpha: 0.28 * fade })
    }
  }

  const hs = anim.hero
  const hero = engine.hero
  if (hero && !hero.isDead && hs.age < 0.7) {
    const t = clamp(hs.age / 0.7)
    const fade = 1 - t
    const p = worldToScreen(hero.x, hero.y, w, h, camera)
    const s = depthScaleOf(p.y, h, scaleFactor)
    const r = (20 + t * 40) * s
    drawEllipseOutline(g, p.x, p.y + 2 * s, r, r * 0.36, '#72ebff', 2.6 * s, fade)
    drawAdditiveGlow(g, p.x, p.y - 30 * s, 60 * s * (0.6 + t), '#72ebff', 0.4 * fade)
  }
}

// --------------------------------------------------------------------------
// Death dissolve bursts (additive vfx layer). Sprite dissolve is in renderSprites.
// --------------------------------------------------------------------------
export function renderDeathFx(g, w, h, engine, anim) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = getScaleFactor(w, h)
  for (let i = 0; i < anim.deaths.length; i += 1) {
    const d = anim.deaths[i]
    if (!d.active) continue
    const t = clamp(d.t / d.dur)
    const fade = 1 - t
    const ease = 1 - (1 - t) * (1 - t)
    const p = worldToScreen(d.x, d.y, w, h, camera)
    const s = depthScaleOf(p.y, h, scaleFactor)
    const size = DEATH_SIZE[d.kind] || 1
    const cy = p.y - 24 * s * size

    // Expanding shock ring at the feet
    const ringR = (14 + ease * 46) * s * size
    drawEllipseOutline(g, p.x, p.y + 2 * s, ringR, ringR * 0.36, d.color, 2.6 * s * fade + 0.4, fade * 0.85)
    if (t < 0.35) drawAdditiveGlow(g, p.x, cy, 44 * s * size * (1 + t), d.color, 0.5 * (1 - t / 0.35))

    // Rising dissolve shards
    const n = d.isBoss ? 22 : 12
    for (let k = 0; k < n; k += 1) {
      const nA = hashNoise(d.seed + k * 1.7)
      const nB = hashNoise(d.seed + k * 3.1)
      const a = (k / n) * Math.PI * 2 + nA * 0.6
      const dist = (10 + 28 * Math.abs(nB)) * ease * s * size
      const rise = t * t * (26 + 30 * Math.abs(nA)) * s * size
      const px = p.x + Math.cos(a) * dist
      const py = cy + Math.sin(a) * dist * 0.55 - rise
      const r = (2.8 * fade + 0.5) * s * (d.isBoss ? 1.5 : 1)
      g.circle(px, py, r).fill({ color: parseColor(k % 3 === 0 ? '#ffffff' : d.color), alpha: fade * 0.95 })
    }

    if (d.isBoss) {
      // Ascending light column for boss defeat
      const colH = 260 * s
      const bw = 26 * s * fade
      g.rect(p.x - bw, cy - colH, bw * 2, colH + 24 * s).fill({ color: parseColor(d.color), alpha: 0.22 * fade })
      g.rect(p.x - bw * 0.3, cy - colH, bw * 0.6, colH + 24 * s).fill({ color: 0xffffff, alpha: 0.35 * fade })
      for (let k = 0; k < 4; k += 1) {
        drawFourPointStar(g, p.x + hashNoise(d.seed + k * 9) * 60 * s, cy - (k * 40 + t * 80) * s, 9 * s * fade, 2.4 * s * fade, t * 6 + k, '#fff4c8', fade)
      }
    }
  }
}

// --------------------------------------------------------------------------
// Zone boss arena floor sigil (background layer, after the normal background)
// --------------------------------------------------------------------------
export function renderZoneBossFloor(g, w, h, engine, time) {
  const camera = engine.camera || { x: 50, y: 50 }
  const theme = getZoneTheme(engine.zoneThemeIndex || 1)
  const boss = findLiveBoss(engine)
  const phase2 = Boolean(boss && (boss.phase || 1) >= 2)
  const color = (boss && boss.color) || theme.riftA
  const accent = phase2 ? '#ffffff' : theme.riftB

  // Darken the whole arena
  g.rect(0, 0, w, h).fill({ color: 0x000000, alpha: 0.34 })

  const c = worldToScreen(50, 50, w, h, camera)
  const edge = worldToScreen(86, 50, w, h, camera)
  const rx = Math.max(40, edge.x - c.x)
  const ry = rx * 0.52
  const spin = time * (phase2 ? 0.55 : 0.22)

  g.ellipse(c.x, c.y, rx * 1.05, ry * 1.05).fill({ color: parseColor(color), alpha: phase2 ? 0.1 : 0.07 })
  g.ellipse(c.x, c.y, rx * 0.55, ry * 0.55).fill({ color: 0x000000, alpha: 0.18 })
  drawEllipseOutline(g, c.x, c.y, rx, ry, color, 2.2, 0.55)
  drawSegmentedArc(g, c.x, c.y, rx * 0.93, ry * 0.93, spin, spin + Math.PI * 2, accent, 1.4, 0.4, 36)
  drawSegmentedArc(g, c.x, c.y, rx * 0.66, ry * 0.66, -spin * 1.6, -spin * 1.6 + Math.PI * 2, color, 1.8, 0.45, 24)
  drawEllipseOutline(g, c.x, c.y, rx * 0.36, ry * 0.36, color, 1.4, 0.4)

  // Spokes + rune stars around the ring
  for (let k = 0; k < 12; k += 1) {
    const a = spin + (k * Math.PI * 2) / 12
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    drawPolyline(g, [[c.x + ca * rx * 0.36, c.y + sa * ry * 0.36], [c.x + ca * rx * 0.66, c.y + sa * ry * 0.66]], color, 1, 0.22)
    drawFourPointStar(g, c.x + ca * rx * 0.8, c.y + sa * ry * 0.8, 6, 1.8, a, accent, 0.55 + Math.sin(time * 3 + k) * 0.2)
  }
}

// --------------------------------------------------------------------------
// Screen overlay: vignette, zone-boss rim, hero hurt flash (normal blend, above vfx)
// --------------------------------------------------------------------------
function drawVignette(g, w, h, color, strength) {
  const bands = 10
  const band = Math.max(6, Math.min(w, h) * 0.034)
  const hex = parseColor(color)
  for (let k = 0; k < bands; k += 1) {
    const inset = k * band + band / 2
    if (inset * 2 >= Math.min(w, h)) break
    const f = 1 - k / bands
    const a = strength * f * f
    if (a <= 0.004) continue
    g.rect(inset, inset, w - inset * 2, h - inset * 2).stroke({ width: band, color: hex, alpha: a })
  }
}

export function renderArenaOverlay(g, w, h, engine, time, anim) {
  const isZoneBoss = engine.stageModeId === 'zone_boss'
  if (isZoneBoss) {
    const theme = getZoneTheme(engine.zoneThemeIndex || 1)
    const boss = findLiveBoss(engine)
    const phase2 = Boolean(boss && (boss.phase || 1) >= 2)
    const rimColor = (boss && boss.color) || theme.riftA
    drawVignette(g, w, h, '#000000', 0.42)
    const pulse = 0.5 + Math.sin(time * (phase2 ? 5.5 : 2.4)) * 0.5
    drawVignette(g, w, h, rimColor, (phase2 ? 0.16 : 0.09) + pulse * (phase2 ? 0.12 : 0.05))
    g.rect(1.5, 1.5, w - 3, h - 3).stroke({ width: 3, color: parseColor(rimColor), alpha: 0.35 + pulse * 0.35 })
  } else {
    drawVignette(g, w, h, '#000000', 0.18)
  }

  const hurt = anim.hero.hit
  if (hurt > 0.02) {
    drawVignette(g, w, h, '#ff2e55', 0.22 * hurt)
  }
}
