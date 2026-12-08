// Per-zone scenery (layer 1, background) and zone field hazards (layer 2, under the actors).
// Scenery is keyed by ZONE_THEMES[].id so the tower / trials that reuse a theme get the same look.
// Hazards read engine.hazards (bog / vent / pod) — see ZONE_HAZARDS in constants.js.
import { WORLD_BOUNDS, clamp, worldToScreen } from '../constants'
import { drawAdditiveGlow, drawEllipseOutline, drawFourPointStar, drawPolygon, drawPolyline, drawSegmentedArc, parseColor } from './draw'

// World-space props around the edges (the middle stays clear for combat readability).
const SCENERY_SEEDS = [
  { wx: 9, wy: 28, s: 1.0 },
  { wx: 23, wy: 9, s: 0.8 },
  { wx: 63, wy: 8, s: 0.9 },
  { wx: 91, wy: 34, s: 1.1 },
  { wx: 93, wy: 82, s: 0.85 },
  { wx: 70, wy: 92, s: 1.0 },
  { wx: 30, wy: 93, s: 0.9 },
  { wx: 7, wy: 61, s: 0.8 },
]

// Props read as background, but must be big enough to tell the zones apart at a glance.
const SCENERY_SCALE = 1.35

function rx(r, w) {
  return (r / 100) * w
}
function ry(r, h) {
  return (r / 100) * h * 0.68
}

// ---- 紫曜裂谷: glowing fungus stalks with spore caps ----
function drawFungus(g, p, k, time, i) {
  const stalkH = 34 * k
  const sway = Math.sin(time * 1.1 + i) * 3 * k
  g.ellipse(p.x, p.y + 2, 14 * k, 4.5 * k).fill({ color: 0x05040f, alpha: 0.55 })
  drawPolygon(
    g,
    [
      [p.x - 3 * k, p.y],
      [p.x + 3 * k, p.y],
      [p.x + 2 * k + sway, p.y - stalkH],
      [p.x - 2 * k + sway, p.y - stalkH],
    ],
    '#2a1848',
    0.95,
    '#9f75ff',
    1,
    0.6
  )
  const cx = p.x + sway
  const cy = p.y - stalkH
  g.ellipse(cx, cy, 15 * k, 7 * k).fill({ color: parseColor('#5b2f9a'), alpha: 0.95 })
  g.ellipse(cx, cy - 2 * k, 12 * k, 4.5 * k).fill({ color: parseColor('#8a4fe0'), alpha: 0.9 })
  for (let d = 0; d < 4; d++) {
    const a = d * 1.6 + i
    const pulse = 0.5 + Math.sin(time * 2.4 + d + i) * 0.35
    g.circle(cx + Math.cos(a) * 8 * k, cy - 2 * k + Math.sin(a) * 2.5 * k, 1.6 * k).fill({ color: 0xf08dff, alpha: pulse })
  }
  drawAdditiveGlow(g, cx, cy, 22 * k, '#c27cff', 0.08)
}

// ---- 蒼穹斷層: broken columns with a floating rune ring ----
function drawBrokenPillar(g, p, k, time, i) {
  const ph = 42 * k
  const pw = 11 * k
  g.ellipse(p.x, p.y + 2, 16 * k, 5 * k).fill({ color: 0x040912, alpha: 0.6 })
  drawPolygon(
    g,
    [
      [p.x - pw, p.y],
      [p.x + pw, p.y],
      [p.x + pw * 0.9, p.y - ph * 0.82],
      [p.x + pw * 0.2, p.y - ph],
      [p.x - pw * 0.5, p.y - ph * 0.74],
      [p.x - pw * 0.95, p.y - ph * 0.86],
    ],
    '#1a2f4d',
    0.95,
    '#64a9ec',
    1.2,
    0.7
  )
  for (let b = 0; b < 3; b++) {
    const yy = p.y - ph * (0.2 + b * 0.22)
    drawPolyline(g, [[p.x - pw * 0.85, yy], [p.x + pw * 0.85, yy - 1]], '#5bc7ff', 1, 0.35)
  }
  // floating chunk + rune ring
  const floatY = Math.sin(time * 1.3 + i) * 4 * k
  const fx = p.x + 4 * k
  const fy = p.y - ph - 16 * k + floatY
  drawPolygon(g, [[fx - 6 * k, fy], [fx + 5 * k, fy - 2 * k], [fx + 7 * k, fy + 5 * k], [fx - 4 * k, fy + 6 * k]], '#243e63', 0.95, '#f2c86b', 1, 0.6)
  drawSegmentedArc(g, fx, fy + 2 * k, 13 * k, 5 * k, time * 0.8 + i, Math.PI * 2 + time * 0.8 + i, '#ffcf76', 1.2, 0.55, 10)
}

// ---- 緋紅星淵: lava fissures in the ground + basalt rocks ----
function drawLavaFissure(g, p, k, time, i) {
  const len = 46 * k
  const a = 0.4 + i * 0.9
  const dx = Math.cos(a) * len * 0.5
  const dy = Math.sin(a) * len * 0.22
  const glow = 0.55 + Math.sin(time * 2 + i) * 0.25
  const pts = [
    [p.x - dx, p.y - dy],
    [p.x - dx * 0.35, p.y - dy * 0.2 + 3 * k],
    [p.x + dx * 0.15, p.y + dy * 0.2 - 2 * k],
    [p.x + dx * 0.6, p.y + dy * 0.5 + 2 * k],
    [p.x + dx, p.y + dy],
  ]
  drawPolyline(g, pts, '#ff5d2e', 6 * k, 0.28 * glow)
  drawPolyline(g, pts, '#ffb36b', 2.2 * k, 0.75 * glow)
  drawAdditiveGlow(g, p.x, p.y, 26 * k, '#ff6a3d', 0.07 * glow)
  // basalt rock beside it
  const bx = p.x + dx * 0.9 + 8 * k
  const by = p.y - 6 * k
  drawPolygon(g, [[bx - 9 * k, by + 6 * k], [bx - 6 * k, by - 9 * k], [bx + 4 * k, by - 12 * k], [bx + 10 * k, by + 6 * k]], '#2a0f19', 0.95, '#ff5d8e', 1, 0.45)
}

// ---- 翡翠星遺: hull plates with blinking lights ----
function drawHullWreck(g, p, k, time, i) {
  g.ellipse(p.x, p.y + 3, 20 * k, 5 * k).fill({ color: 0x03100c, alpha: 0.6 })
  const tilt = (i % 2 ? 1 : -1) * 6 * k
  drawPolygon(
    g,
    [
      [p.x - 18 * k, p.y],
      [p.x - 14 * k + tilt, p.y - 24 * k],
      [p.x + 12 * k + tilt, p.y - 30 * k],
      [p.x + 19 * k, p.y - 4 * k],
    ],
    '#16322b',
    0.95,
    '#57d4a5',
    1.2,
    0.65
  )
  drawPolyline(g, [[p.x - 12 * k + tilt * 0.5, p.y - 12 * k], [p.x + 12 * k + tilt * 0.5, p.y - 16 * k]], '#8af7ff', 1, 0.35)
  const blink = Math.sin(time * 3.2 + i * 2.1) > 0.55 ? 0.95 : 0.18
  g.circle(p.x + 9 * k + tilt, p.y - 22 * k, 2.2 * k).fill({ color: 0xf0ce73, alpha: blink })
  drawAdditiveGlow(g, p.x + 9 * k + tilt, p.y - 22 * k, 10 * k, '#f0ce73', 0.12 * blink)
}

const SCENERY_DRAWERS = {
  'obsidian-rift': drawFungus,
  'azure-fault': drawBrokenPillar,
  'crimson-abyss': drawLavaFissure,
  'emerald-ruins': drawHullWreck,
}

export function drawZoneScenery(g, theme, w, h, camera, time, scaleFactor) {
  const draw = SCENERY_DRAWERS[theme?.id]
  if (!draw) return
  for (let i = 0; i < SCENERY_SEEDS.length; i++) {
    const s = SCENERY_SEEDS[i]
    const p = worldToScreen(s.wx, s.wy, w, h, camera)
    if (p.x < -80 || p.x > w + 80 || p.y < -80 || p.y > h + 80) continue
    draw(g, p, s.s * scaleFactor * SCENERY_SCALE, time, i)
  }
}

// Theme-flavoured ambient particles (screen space): spores rise, dust drifts, embers rise fast, sparks blink.
const AMBIENT_SEEDS = Array.from({ length: 34 }, (_, i) => ({
  x: ((i * 61 + 13) % 103) / 103,
  y: ((i * 37 + 41) % 97) / 97,
  speed: 0.5 + (i % 5) * 0.18,
  phase: i * 1.91,
  size: 1 + (i % 3) * 0.7,
}))

export function drawZoneAmbient(g, theme, w, h, time) {
  const id = theme?.id
  if (!SCENERY_DRAWERS[id]) return
  for (let i = 0; i < AMBIENT_SEEDS.length; i++) {
    const a = AMBIENT_SEEDS[i]
    if (id === 'obsidian-rift') {
      const x = (a.x * w + Math.sin(time * 0.7 + a.phase) * 22 + w) % w
      const y = (a.y * h - time * a.speed * 14 + h * 4) % h
      g.circle(x, y, a.size * 1.2).fill({ color: 0xd59bff, alpha: 0.16 + Math.sin(time + a.phase) * 0.08 })
    } else if (id === 'azure-fault') {
      const x = (a.x * w + time * a.speed * 10 + w * 4) % w
      const y = (a.y * h + Math.sin(time * 0.9 + a.phase) * 10 + h) % h
      g.circle(x, y, a.size * 0.8).fill({ color: 0xffd98a, alpha: 0.18 + Math.sin(time * 1.4 + a.phase) * 0.1 })
    } else if (id === 'crimson-abyss') {
      const x = (a.x * w + Math.sin(time * 2 + a.phase) * 8 + w) % w
      const y = (a.y * h - time * a.speed * 34 + h * 6) % h
      g.circle(x, y, a.size).fill({ color: i % 3 ? 0xff8a4a : 0xffd36b, alpha: 0.32 })
    } else if (id === 'emerald-ruins') {
      const x = (a.x * w + Math.sin(time * 0.4 + a.phase) * 6 + w) % w
      const y = (a.y * h + Math.cos(time * 0.5 + a.phase) * 6 + h) % h
      const on = Math.sin(time * 4 + a.phase * 3) > 0.7
      if (on) drawFourPointStar(g, x, y, a.size * 2.6, a.size * 0.6, time + i, '#8af7ff', 0.5)
    }
  }
}

// ---------------------------------------------------------------------------
// Field hazards
// ---------------------------------------------------------------------------
function drawBog(g, hz, w, h, camera, time, scaleFactor, i) {
  const p = worldToScreen(hz.x, hz.y, w, h, camera)
  const rX = rx(hz.radius, w)
  const rY = ry(hz.radius, h)
  g.ellipse(p.x, p.y, rX, rY).fill({ color: 0x2b1640, alpha: 0.55 })
  g.ellipse(p.x + rX * 0.1, p.y - rY * 0.05, rX * 0.72, rY * 0.68).fill({ color: 0x4a2470, alpha: 0.35 })
  drawSegmentedArc(g, p.x, p.y, rX, rY, time * 0.3 + i, Math.PI * 2 + time * 0.3 + i, '#b45cff', 1.4 * scaleFactor, 0.45, 22)
  for (let b = 0; b < 6; b++) {
    const t = (time * 0.8 + b * 0.37 + i) % 1
    const a = b * 1.13 + i
    const bx = p.x + Math.cos(a) * rX * 0.55
    const by = p.y + Math.sin(a) * rY * 0.55
    g.circle(bx, by - t * 6 * scaleFactor, (1.2 + t * 2.4) * scaleFactor).fill({ color: 0xd59bff, alpha: 0.5 * (1 - t) })
  }
}

function drawVent(g, hz, w, h, camera, time, scaleFactor, i) {
  const p = worldToScreen(hz.x, hz.y, w, h, camera)
  const charge = clamp(hz.charge || 0, 0, 1)
  const rX = rx(hz.radius * 0.45, w)
  const rY = ry(hz.radius * 0.45, h)
  g.ellipse(p.x, p.y, rX * 1.3, rY * 1.3).fill({ color: 0x1a0808, alpha: 0.7 })
  for (let c = 0; c < 5; c++) {
    const a = c * 1.25 + i
    drawPolyline(
      g,
      [
        [p.x, p.y],
        [p.x + Math.cos(a) * rX * 0.7, p.y + Math.sin(a) * rY * 0.7 + 2],
        [p.x + Math.cos(a + 0.25) * rX * 1.25, p.y + Math.sin(a + 0.25) * rY * 1.25],
      ],
      '#ff6a3d',
      (1.6 + charge * 2) * scaleFactor,
      0.35 + charge * 0.6
    )
  }
  g.ellipse(p.x, p.y, rX * 0.5, rY * 0.5).fill({ color: 0xffb36b, alpha: 0.35 + charge * 0.6 })
  drawAdditiveGlow(g, p.x, p.y, (14 + charge * 26) * scaleFactor, '#ff6a3d', 0.1 + charge * 0.25)
}

function drawPod(g, hz, w, h, camera, time, scaleFactor, i) {
  const p = worldToScreen(hz.x, hz.y, w, h, camera)
  const k = scaleFactor
  g.ellipse(p.x, p.y + 3 * k, 16 * k, 5 * k).fill({ color: 0x03100c, alpha: 0.6 })
  drawPolygon(
    g,
    [
      [p.x - 11 * k, p.y],
      [p.x - 12 * k, p.y - 16 * k],
      [p.x - 6 * k, p.y - 24 * k],
      [p.x + 6 * k, p.y - 24 * k],
      [p.x + 12 * k, p.y - 16 * k],
      [p.x + 11 * k, p.y],
    ],
    '#1d3a2f',
    0.95,
    hz.armed ? '#ffd36b' : '#57d4a5',
    1.4,
    0.85
  )
  const blinkRate = hz.armed ? 14 : 2.4
  const on = Math.sin(time * blinkRate + i) > 0
  const lightColor = hz.armed ? '#ff6a3d' : '#f0ce73'
  g.circle(p.x, p.y - 15 * k, 3.4 * k).fill({ color: parseColor(lightColor), alpha: on ? 1 : 0.25 })
  drawAdditiveGlow(g, p.x, p.y - 15 * k, (hz.armed ? 22 : 12) * k, lightColor, on ? 0.3 : 0.06)
  drawEllipseOutline(g, p.x, p.y, 18 * k, 6 * k, hz.armed ? '#ffd36b' : '#57d4a5', 1, 0.4)
}

const HAZARD_DRAWERS = { bog: drawBog, vent: drawVent, pod: drawPod }

export function drawHazards(g, engine, w, h, camera, time, scaleFactor) {
  const list = engine?.hazards
  if (!Array.isArray(list) || list.length === 0) return
  for (let i = 0; i < list.length; i++) {
    const hz = list[i]
    const draw = HAZARD_DRAWERS[hz?.kind]
    if (!draw || !Number.isFinite(hz.x) || !Number.isFinite(hz.y)) continue
    if (hz.x < WORLD_BOUNDS.minX - 10 || hz.x > WORLD_BOUNDS.maxX + 10) continue
    draw(g, hz, w, h, camera, time, scaleFactor, i)
  }
}
