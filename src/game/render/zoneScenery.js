// Per-zone combat arena architecture (layer 1), ambient atmosphere, field hazards (layer 2),
// and true additive scenery/hazard blooms (layer 3).
// Keyed by ZONE_THEMES[].id so explore, zone_boss, tower, and trial stages all inherit a rich,
// distinct biome look while keeping the center arena dark and high-contrast for combat readability.
import { WORLD_BOUNDS, ZONE_HAZARDS, clamp, worldToScreen } from '../constants.js'
import {
  drawAdditiveGlow,
  drawEllipseOutline,
  drawFourPointStar,
  drawPolygon,
  drawPolyline,
  drawSegmentedArc,
  hashNoise,
  parseColor,
} from './draw.js'

// World-space edge scenery layout (keeps the central combat space uncluttered).
// `v` picks visual variant per biome (0 = primary landmark, 1 = secondary cluster, 2 = low accent).
const SCENERY_SEEDS = [
  { wx: 8.5, wy: 24, s: 1.08, v: 0 },
  { wx: 22, wy: 11.5, s: 0.88, v: 1 },
  { wx: 44, wy: 10.5, s: 0.78, v: 2 },
  { wx: 68, wy: 11, s: 0.94, v: 0 },
  { wx: 91.5, wy: 26, s: 1.12, v: 0 },
  { wx: 93, wy: 56, s: 0.96, v: 1 },
  { wx: 92.5, wy: 74, s: 1.02, v: 0 },
  { wx: 69, wy: 90, s: 0.92, v: 1 },
  { wx: 32, wy: 90.5, s: 0.9, v: 2 },
  { wx: 8, wy: 74, s: 1.0, v: 1 },
  { wx: 7.5, wy: 49, s: 0.86, v: 2 },
]

// Four arena corner anchor points (just outside playable bounds) for biome landmarks
const CORNER_SEEDS = [
  { wx: WORLD_BOUNDS.minX - 0.5, wy: WORLD_BOUNDS.minY - 0.5, flip: 1 },
  { wx: WORLD_BOUNDS.maxX + 0.5, wy: WORLD_BOUNDS.minY - 0.5, flip: -1 },
  { wx: WORLD_BOUNDS.maxX + 0.5, wy: WORLD_BOUNDS.maxY + 0.5, flip: -1 },
  { wx: WORLD_BOUNDS.minX - 0.5, wy: WORLD_BOUNDS.maxY + 0.5, flip: 1 },
]

const SCENERY_SCALE = 1.25

function rxWorld(r, w) {
  return (r / 100) * w
}
function ryWorld(r, h) {
  return (r / 100) * h
}

function arenaCorners(w, h, camera, padX = 0, padY = 0) {
  const tl = worldToScreen(WORLD_BOUNDS.minX - padX, WORLD_BOUNDS.minY - padY, w, h, camera)
  const tr = worldToScreen(WORLD_BOUNDS.maxX + padX, WORLD_BOUNDS.minY - padY, w, h, camera)
  const br = worldToScreen(WORLD_BOUNDS.maxX + padX, WORLD_BOUNDS.maxY + padY, w, h, camera)
  const bl = worldToScreen(WORLD_BOUNDS.minX - padX, WORLD_BOUNDS.maxY + padY, w, h, camera)
  return { tl, tr, br, bl }
}

function drawBeveledRectPoly(tl, tr, br, bl, cut) {
  const c = cut
  return [
    [tl.x + c, tl.y],
    [tr.x - c, tr.y],
    [tr.x, tr.y + c],
    [br.x, br.y - c],
    [br.x - c, br.y],
    [bl.x + c, bl.y],
    [bl.x, bl.y - c],
    [tl.x, tl.y + c],
  ]
}

// ============================================================================
// PER-ZONE ARENA FLOORS, CLIFF DEPTH, PERIMETERS & CENTRAL FOCAL DAIS
// ============================================================================

// ---- 1. 紫曜裂谷 (obsidian-rift): Fractured obsidian plateau + mycelium veins + rift eye ----
function drawObsidianFloor(g, theme, w, h, camera, time, sf) {
  const { tl, tr, br, bl } = arenaCorners(w, h, camera, 1.5, 1.8)
  const cut = 22 * sf
  const cliffH = 18 * sf

  // Distant void-mist ribbons beyond the plateau
  for (let m = 0; m < 3; m++) {
    const mx = w * (0.2 + m * 0.3) + Math.sin(time * 0.18 + m * 2.1) * 32 * sf
    const my = h * (0.16 + (m % 2) * 0.68)
    g.ellipse(mx, my, w * 0.28, h * 0.09).fill({ color: 0x3b1f63, alpha: 0.14 })
  }

  // Deep abyss drop shadow under the plateau
  const shadowPoly = drawBeveledRectPoly(
    { x: tl.x, y: tl.y + cliffH + 10 * sf },
    { x: tr.x, y: tr.y + cliffH + 10 * sf },
    { x: br.x, y: br.y + cliffH + 10 * sf },
    { x: bl.x, y: bl.y + cliffH + 10 * sf },
    cut
  )
  drawPolygon(g, shadowPoly, '#03030a', 0.72)

  // 3D southern obsidian cliff face
  drawPolygon(
    g,
    [
      [bl.x, bl.y - cut],
      [bl.x + cut, bl.y],
      [br.x - cut, br.y],
      [br.x, br.y - cut],
      [br.x, br.y - cut + cliffH],
      [br.x - cut, br.y + cliffH],
      [bl.x + cut, bl.y + cliffH],
      [bl.x, bl.y - cut + cliffH],
    ],
    '#140e29',
    0.96,
    '#5e3fa8',
    1.1 * sf,
    0.45
  )
  // Glowing violet cliff strata veins
  for (let i = 0; i < 6; i++) {
    const u = (i + 0.5) / 6
    const vx = bl.x + cut + (br.x - bl.x - cut * 2) * u
    const pulse = 0.28 + Math.sin(time * 1.6 + i * 1.4) * 0.14
    drawPolyline(
      g,
      [
        [vx - 8 * sf, br.y + 3 * sf],
        [vx + 2 * sf, br.y + cliffH * 0.55],
        [vx - 4 * sf, br.y + cliffH - 2 * sf],
      ],
      i % 2 ? '#c27cff' : '#57dbf0',
      1.2 * sf,
      pulse
    )
  }

  // Main obsidian plateau floor
  const floorPoly = drawBeveledRectPoly(tl, tr, br, bl, cut)
  drawPolygon(g, floorPoly, '#0b0c1e', 0.9, '#7a5cc7', 1.8 * sf, 0.55)

  // Inner recessed dark stone apron
  const inner = arenaCorners(w, h, camera, -2.5, -2.5)
  drawPolygon(g, drawBeveledRectPoly(inner.tl, inner.tr, inner.br, inner.bl, cut * 0.7), '#0e1026', 0.65, '#4b3b80', 1 * sf, 0.32)

  // Subtle organic void-crystal floor grid (kept low-contrast in center)
  const step = 14
  for (let row = 0; row <= 8; row++) {
    for (let col = 0; col <= 8; col++) {
      const wx = 10 + col * step + (row % 2) * (step * 0.5)
      const wy = 14 + row * (step * 0.68)
      if (wx < WORLD_BOUNDS.minX + 2 || wx > WORLD_BOUNDS.maxX - 2 || wy < WORLD_BOUNDS.minY + 2 || wy > WORLD_BOUNDS.maxY - 2) continue
      const pTop = worldToScreen(wx, wy - step * 0.34, w, h, camera)
      const pRight = worldToScreen(wx + step * 0.5, wy, w, h, camera)
      const pBot = worldToScreen(wx, wy + step * 0.34, w, h, camera)
      const pLeft = worldToScreen(wx - step * 0.5, wy, w, h, camera)
      const distC = Math.hypot(wx - 50, wy - 50)
      const fade = clamp(1 - distC / 58)
      const a = 0.045 + fade * 0.065
      drawPolyline(g, [[pTop.x, pTop.y], [pRight.x, pRight.y], [pBot.x, pBot.y], [pLeft.x, pLeft.y], [pTop.x, pTop.y]], (row + col) % 2 ? theme.gridA : theme.gridB, 1, a)
    }
  }

  // Glowing mycelium / void-fissure veins creeping from outer edges toward center
  const VEINS = [
    [[11, 22], [20, 29], [28, 33], [36, 41]],
    [[89, 24], [79, 31], [72, 36], [64, 42]],
    [[12, 79], [22, 71], [31, 66], [39, 59]],
    [[88, 78], [78, 70], [70, 64], [62, 58]],
    [[50, 14], [48, 23], [51, 31]],
    [[50, 86], [52, 77], [49, 69]],
  ]
  for (let v = 0; v < VEINS.length; v++) {
    const pts = VEINS[v].map(([x, y]) => {
      const sp = worldToScreen(x, y, w, h, camera)
      return [sp.x, sp.y]
    })
    const glow = 0.22 + Math.sin(time * 1.8 + v * 1.3) * 0.09
    drawPolyline(g, pts, v % 2 ? '#b874ff' : '#57dbf0', 3.4 * sf, glow * 0.45)
    drawPolyline(g, pts, '#e4b8ff', 1.1 * sf, glow)
  }

  // Central Obsidian Rift Eye Dais at (50, 50)
  const dais = worldToScreen(50, 50, w, h, camera)
  const dRx = rxWorld(18.5, w)
  const dRy = ryWorld(18.5, h) * 0.72
  g.ellipse(dais.x, dais.y, dRx, dRy).fill({ color: 0x070614, alpha: 0.68 })
  g.ellipse(dais.x, dais.y, dRx * 0.74, dRy * 0.74).fill({ color: 0x150c2b, alpha: 0.52 })
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.96, dRy * 0.96, time * 0.14, Math.PI * 2 + time * 0.14, '#9d74f5', 2 * sf, 0.52, 28)
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.72, dRy * 0.72, -time * 0.24, Math.PI * 2 - time * 0.24, '#57dbf0', 1.4 * sf, 0.5, 22)
  drawEllipseOutline(g, dais.x, dais.y, dRx * 0.42, dRy * 0.42, '#d88cff', 1.1 * sf, 0.35)
  // 6 inlaid obsidian crystal chevron teeth pointing inward
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + time * 0.06
    const ox = dais.x + Math.cos(a) * dRx * 0.92
    const oy = dais.y + Math.sin(a) * dRy * 0.92
    const ix = dais.x + Math.cos(a) * dRx * 0.56
    const iy = dais.y + Math.sin(a) * dRy * 0.56
    const lx = dais.x + Math.cos(a - 0.12) * dRx * 0.82
    const ly = dais.y + Math.sin(a - 0.12) * dRy * 0.82
    const rx2 = dais.x + Math.cos(a + 0.12) * dRx * 0.82
    const ry2 = dais.y + Math.sin(a + 0.12) * dRy * 0.82
    drawPolygon(g, [[ox, oy], [lx, ly], [ix, iy], [rx2, ry2]], '#7448c9', 0.28, '#c69bff', 0.9, 0.4)
  }

  // Corner amethyst crystal spires anchoring the arena bounds
  for (let i = 0; i < CORNER_SEEDS.length; i++) {
    const c = CORNER_SEEDS[i]
    const p = worldToScreen(c.wx, c.wy, w, h, camera)
    drawCrystalCluster(g, p, 1.05 * sf, time, i, theme.crystalPalette)
  }
}

// ---- 2. 蒼穹斷層 (azure-fault): Floating sky-temple marble platform + kintsugi faults + astrolabe ----
function drawAzureFloor(g, theme, w, h, camera, time, sf) {
  const { tl, tr, br, bl } = arenaCorners(w, h, camera, 1.6, 1.8)
  const cut = 28 * sf
  const cliffH = 22 * sf

  // Soft drifting high-altitude sky clouds in the deep chasm
  for (let c = 0; c < 4; c++) {
    const cx = ((w * (0.15 + c * 0.28) + time * (7 + c * 2.5)) % (w + 220 * sf)) - 110 * sf
    const cy = h * (c % 2 === 0 ? 0.11 + c * 0.04 : 0.86 - c * 0.03)
    g.ellipse(cx, cy, 110 * sf, 20 * sf).fill({ color: 0x2c6096, alpha: 0.13 })
    g.ellipse(cx + 28 * sf, cy - 5 * sf, 68 * sf, 13 * sf).fill({ color: 0x6ec3ff, alpha: 0.08 })
  }

  // Floating temple drop shadow + multi-stepped marble underside cliff
  drawPolygon(
    g,
    drawBeveledRectPoly(
      { x: tl.x, y: tl.y + cliffH + 14 * sf },
      { x: tr.x, y: tr.y + cliffH + 14 * sf },
      { x: br.x, y: br.y + cliffH + 14 * sf },
      { x: bl.x, y: bl.y + cliffH + 14 * sf },
      cut
    ),
    '#02060f',
    0.68
  )
  // Upper marble ledge bevel
  drawPolygon(
    g,
    [
      [bl.x, bl.y - cut],
      [bl.x + cut, bl.y],
      [br.x - cut, br.y],
      [br.x, br.y - cut],
      [br.x, br.y - cut + cliffH * 0.48],
      [br.x - cut, br.y + cliffH * 0.48],
      [bl.x + cut, bl.y + cliffH * 0.48],
      [bl.x, bl.y - cut + cliffH * 0.48],
    ],
    '#1b3354',
    0.96,
    '#8ecbff',
    1.1 * sf,
    0.45
  )
  // Lower tapered stone underside
  drawPolygon(
    g,
    [
      [bl.x + cut, bl.y + cliffH * 0.48],
      [br.x - cut, br.y + cliffH * 0.48],
      [br.x - cut * 1.45, br.y + cliffH],
      [bl.x + cut * 1.45, bl.y + cliffH],
    ],
    '#0e1c33',
    0.96,
    '#e2be6d',
    1 * sf,
    0.38
  )

  // Main sky-temple stone deck
  drawPolygon(g, drawBeveledRectPoly(tl, tr, br, bl, cut), '#0a162b', 0.92, '#73b7f2', 2 * sf, 0.62)
  // Golden inlaid border trim
  const trim = arenaCorners(w, h, camera, 0.2, 0.3)
  drawPolygon(g, drawBeveledRectPoly(trim.tl, trim.tr, trim.br, trim.bl, cut * 0.88), null, 0, '#e8c46e', 1.1 * sf, 0.36)

  // Monumental celestial flagstones (clean rectilinear temple blocks)
  const cols = 8
  const rows = 6
  const x0 = WORLD_BOUNDS.minX + 1
  const x1 = WORLD_BOUNDS.maxX - 1
  const y0 = WORLD_BOUNDS.minY + 1
  const y1 = WORLD_BOUNDS.maxY - 1
  for (let c = 1; c < cols; c++) {
    const wx = x0 + ((x1 - x0) * c) / cols
    const a = worldToScreen(wx, y0, w, h, camera)
    const b = worldToScreen(wx, y1, w, h, camera)
    drawPolyline(g, [[a.x, a.y], [b.x, b.y]], c === cols / 2 ? '#e8c46e' : '#5897d6', 1, c === cols / 2 ? 0.14 : 0.085)
  }
  for (let r = 1; r < rows; r++) {
    const wy = y0 + ((y1 - y0) * r) / rows
    const a = worldToScreen(x0, wy, w, h, camera)
    const b = worldToScreen(x1, wy, w, h, camera)
    drawPolyline(g, [[a.x, a.y], [b.x, b.y]], r === rows / 2 ? '#e8c46e' : '#5897d6', 1, r === rows / 2 ? 0.14 : 0.085)
  }

  // Golden kintsugi tectonic fault fractures across the temple floor
  const FAULTS = [
    [[14, 18], [24, 28], [29, 40], [36, 44]],
    [[86, 20], [74, 30], [70, 39], [63, 44]],
    [[18, 82], [29, 73], [35, 65]],
    [[84, 80], [72, 70], [66, 61]],
  ]
  for (let f = 0; f < FAULTS.length; f++) {
    const pts = FAULTS[f].map(([x, y]) => {
      const sp = worldToScreen(x, y, w, h, camera)
      return [sp.x, sp.y]
    })
    const pulse = 0.26 + Math.sin(time * 2.1 + f * 1.7) * 0.1
    drawPolyline(g, pts, '#5bc7ff', 3.4 * sf, pulse * 0.45)
    drawPolyline(g, pts, '#ffda82', 1.2 * sf, pulse)
  }

  // Central Celestial Astrolabe Compass at (50, 50)
  const dais = worldToScreen(50, 50, w, h, camera)
  const dRx = rxWorld(19.5, w)
  const dRy = ryWorld(19.5, h) * 0.72
  g.ellipse(dais.x, dais.y, dRx, dRy).fill({ color: 0x071022, alpha: 0.72 })
  g.ellipse(dais.x, dais.y, dRx * 0.78, dRy * 0.78).fill({ color: 0x0d1f3d, alpha: 0.5 })
  drawEllipseOutline(g, dais.x, dais.y, dRx, dRy, '#64a9ec', 1.8 * sf, 0.55)
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.9, dRy * 0.9, time * 0.12, Math.PI * 2 + time * 0.12, '#f2c86b', 2 * sf, 0.62, 32)
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.64, dRy * 0.64, -time * 0.22, Math.PI * 2 - time * 0.22, '#73d4ff', 1.5 * sf, 0.58, 24)
  // 8-point compass rose inlay
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const major = i % 2 === 0
    const len = major ? 0.86 : 0.58
    const side = major ? 0.1 : 0.065
    const tx = dais.x + Math.cos(a) * dRx * len
    const ty = dais.y + Math.sin(a) * dRy * len
    const lx = dais.x + Math.cos(a - Math.PI * 0.5) * dRx * side
    const ly = dais.y + Math.sin(a - Math.PI * 0.5) * dRy * side
    const rx2 = dais.x + Math.cos(a + Math.PI * 0.5) * dRx * side
    const ry2 = dais.y + Math.sin(a + Math.PI * 0.5) * dRy * side
    drawPolygon(g, [[dais.x, dais.y], [lx, ly], [tx, ty]], major ? '#f2c86b' : '#64c8ff', major ? 0.28 : 0.2)
    drawPolygon(g, [[dais.x, dais.y], [rx2, ry2], [tx, ty]], major ? '#9e7c36' : '#2d6896', major ? 0.22 : 0.16)
  }
  g.ellipse(dais.x, dais.y, dRx * 0.18, dRy * 0.18).fill({ color: 0x0a172e, alpha: 0.92 })
  drawEllipseOutline(g, dais.x, dais.y, dRx * 0.18, dRy * 0.18, '#f5d27a', 1.4 * sf, 0.65)

  // Corner celestial obelisk braziers
  for (let i = 0; i < CORNER_SEEDS.length; i++) {
    const c = CORNER_SEEDS[i]
    const p = worldToScreen(c.wx, c.wy, w, h, camera)
    drawCelestialBrazier(g, p, 1.0 * sf, time, i)
  }
}

// ---- 3. 緋紅星淵 (crimson-abyss): Volcanic basalt caldera over churning magma sea ----
function drawCrimsonFloor(g, theme, w, h, camera, time, sf) {
  const { tl, tr, br, bl } = arenaCorners(w, h, camera, 1.5, 1.8)
  const cut = 26 * sf
  const cliffH = 20 * sf

  // Glowing molten magma sea bands outside the caldera rim
  const magmaPulse = 0.78 + Math.sin(time * 1.4) * 0.22
  g.ellipse(w * 0.5, h * 0.52, w * 0.55, h * 0.49).fill({ color: 0x6e141b, alpha: 0.28 * magmaPulse })
  for (let r = 0; r < 4; r++) {
    const rx = w * (0.12 + r * 0.26)
    const ry = h * (r % 2 === 0 ? 0.08 : 0.93)
    const shift = Math.sin(time * 0.9 + r * 1.8) * 18 * sf
    g.ellipse(rx + shift, ry, 95 * sf, 18 * sf).fill({ color: 0xd9381e, alpha: 0.22 * magmaPulse })
    g.ellipse(rx + shift * 0.7, ry, 52 * sf, 8 * sf).fill({ color: 0xff8c42, alpha: 0.2 * magmaPulse })
  }

  // Hot orange under-glow rim around the basalt caldera island
  const rimGlow = drawBeveledRectPoly(
    { x: tl.x - 5 * sf, y: tl.y - 4 * sf },
    { x: tr.x + 5 * sf, y: tr.y - 4 * sf },
    { x: br.x + 5 * sf, y: br.y + cliffH + 6 * sf },
    { x: bl.x - 5 * sf, y: bl.y + cliffH + 6 * sf },
    cut + 4 * sf
  )
  drawPolygon(g, rimGlow, '#ff5324', 0.2 * magmaPulse)

  // 3D volcanic basalt cliff drop-off
  drawPolygon(
    g,
    [
      [bl.x, bl.y - cut],
      [bl.x + cut, bl.y],
      [br.x - cut, br.y],
      [br.x, br.y - cut],
      [br.x, br.y - cut + cliffH],
      [br.x - cut, br.y + cliffH],
      [bl.x + cut, bl.y + cliffH],
      [bl.x, bl.y - cut + cliffH],
    ],
    '#240b12',
    0.98,
    '#c94734',
    1.2 * sf,
    0.52
  )
  // Glowing molten magma drips down the southern basalt cliff
  for (let i = 0; i < 7; i++) {
    const u = (i + 0.4) / 7
    const lx = bl.x + cut + (br.x - bl.x - cut * 2) * u
    const glow = 0.35 + Math.sin(time * 2.2 + i * 1.9) * 0.2
    drawPolyline(
      g,
      [
        [lx, br.y + 1 * sf],
        [lx + (i % 2 ? 3 : -3) * sf, br.y + cliffH * 0.5],
        [lx, br.y + cliffH - 1 * sf],
      ],
      '#ff7b3b',
      2.2 * sf,
      glow
    )
  }

  // Main charred basalt caldera surface (kept dark & cool-charcoal in center so red telegraphs pop!)
  drawPolygon(g, drawBeveledRectPoly(tl, tr, br, bl, cut), '#120912', 0.94, '#b8425c', 2 * sf, 0.55)

  // Dark basalt cracked plate tessellation (muted warm-slate lines, never competing with red telegraphs)
  const step = 15
  for (let row = 0; row <= 7; row++) {
    for (let col = 0; col <= 7; col++) {
      const wx = 11 + col * step + (row % 2) * (step * 0.5)
      const wy = 16 + row * (step * 0.7)
      if (wx < WORLD_BOUNDS.minX + 3 || wx > WORLD_BOUNDS.maxX - 3 || wy < WORLD_BOUNDS.minY + 3 || wy > WORLD_BOUNDS.maxY - 3) continue
      const p = worldToScreen(wx, wy, w, h, camera)
      const hx = rxWorld(step * 0.57, w)
      const hy = ryWorld(step * 0.465, h)
      const pts = []
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6
        pts.push([p.x + Math.cos(a) * hx, p.y + Math.sin(a) * hy])
      }
      pts.push(pts[0])
      const distC = Math.hypot(wx - 50, wy - 50)
      // Brighter ember seams near outer edge, darker in center combat zone
      const edgeHeat = clamp((distC - 16) / 36)
      const colHex = edgeHeat > 0.45 ? '#a84438' : '#5e334a'
      drawPolyline(g, pts, colHex, 1, 0.09 + edgeHeat * 0.11)
    }
  }

  // Outer-edge magma spill veins creeping slightly onto the caldera rim
  const CRACKS = [
    [[9, 34], [16, 37], [22, 35]],
    [[91, 38], [83, 41], [77, 44]],
    [[16, 85], [22, 79], [28, 77]],
    [[84, 84], [77, 78], [72, 75]],
    [[36, 13], [40, 19], [44, 21]],
    [[64, 13], [60, 19], [56, 22]],
  ]
  for (let c = 0; c < CRACKS.length; c++) {
    const pts = CRACKS[c].map(([x, y]) => {
      const sp = worldToScreen(x, y, w, h, camera)
      return [sp.x, sp.y]
    })
    const pulse = 0.42 + Math.sin(time * 2.4 + c * 1.5) * 0.2
    drawPolyline(g, pts, '#ff5926', 4.5 * sf, pulse * 0.45)
    drawPolyline(g, pts, '#ffc16e', 1.4 * sf, pulse)
  }

  // Central Forged Molten Crucible Ring at (50, 50)
  const dais = worldToScreen(50, 50, w, h, camera)
  const dRx = rxWorld(18.5, w)
  const dRy = ryWorld(18.5, h) * 0.72
  g.ellipse(dais.x, dais.y, dRx, dRy).fill({ color: 0x0b050b, alpha: 0.72 })
  g.ellipse(dais.x, dais.y, dRx * 0.75, dRy * 0.75).fill({ color: 0x1b0b14, alpha: 0.52 })
  drawEllipseOutline(g, dais.x, dais.y, dRx, dRy, '#a64558', 2 * sf, 0.52)
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.9, dRy * 0.9, time * 0.15, Math.PI * 2 + time * 0.15, '#ff8e52', 2 * sf, 0.48, 24)
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.62, dRy * 0.62, -time * 0.22, Math.PI * 2 - time * 0.22, '#b774ff', 1.4 * sf, 0.44, 18)
  // 8 radial slag channels
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    drawPolyline(
      g,
      [
        [dais.x + Math.cos(a) * dRx * 0.34, dais.y + Math.sin(a) * dRy * 0.34],
        [dais.x + Math.cos(a) * dRx * 0.88, dais.y + Math.sin(a) * dRy * 0.88],
      ],
      i % 2 ? '#ff7d47' : '#8f4a6b',
      1.2 * sf,
      0.26
    )
  }

  // Corner hexagonal basalt pillar formations
  for (let i = 0; i < CORNER_SEEDS.length; i++) {
    const c = CORNER_SEEDS[i]
    const p = worldToScreen(c.wx, c.wy, w, h, camera)
    drawBasaltColumns(g, p, 1.12 * sf, time, i)
  }
}

// ---- 4. 翡翠星遺 (emerald-ruins): Sunken ancient starship deck + conduits + reactor iris ----
function drawEmeraldFloor(g, theme, w, h, camera, time, sf) {
  const { tl, tr, br, bl } = arenaCorners(w, h, camera, 1.8, 1.8)
  const cut = 32 * sf
  const hullH = 19 * sf

  // Deep derelict starship superstructure girders in the abyss behind the deck
  for (let b = 0; b < 3; b++) {
    const yOff = h * (0.14 + b * 0.36)
    drawPolyline(g, [[0, yOff - 24 * sf], [w, yOff + 24 * sf]], '#123633', 14 * sf, 0.35)
    drawPolyline(g, [[0, yOff - 24 * sf], [w, yOff + 24 * sf]], '#2e7d6c', 1.2 * sf, 0.18)
  }

  // Drop shadow & heavy armored metallic hull underside
  drawPolygon(
    g,
    drawBeveledRectPoly(
      { x: tl.x, y: tl.y + hullH + 10 * sf },
      { x: tr.x, y: tr.y + hullH + 10 * sf },
      { x: br.x, y: br.y + hullH + 10 * sf },
      { x: bl.x, y: bl.y + hullH + 10 * sf },
      cut
    ),
    '#02090a',
    0.76
  )
  drawPolygon(
    g,
    [
      [bl.x, bl.y - cut],
      [bl.x + cut, bl.y],
      [br.x - cut, br.y],
      [br.x, br.y - cut],
      [br.x, br.y - cut + hullH],
      [br.x - cut, br.y + hullH],
      [bl.x + cut, bl.y + hullH],
      [bl.x, bl.y - cut + hullH],
    ],
    '#0e2625',
    0.98,
    '#49b58e',
    1.2 * sf,
    0.5
  )
  // Glowing emerald thruster / exhaust vents recessed along the hull underside
  for (let v = 0; v < 5; v++) {
    const u = (v + 0.5) / 5
    const vx = bl.x + cut + (br.x - bl.x - cut * 2) * u
    const pulse = 0.45 + Math.sin(time * 2.5 + v * 1.1) * 0.25
    g.rect(vx - 14 * sf, br.y + hullH * 0.34, 28 * sf, 4.5 * sf).fill({ color: 0x56e8a6, alpha: pulse * 0.55 })
  }

  // Main starship alloy deck platform
  drawPolygon(g, drawBeveledRectPoly(tl, tr, br, bl, cut), '#081617', 0.94, '#57d4a5', 2 * sf, 0.6)
  // Inner recessed bulkhead plating boundary
  const inner = arenaCorners(w, h, camera, -2, -2)
  drawPolygon(g, drawBeveledRectPoly(inner.tl, inner.tr, inner.br, inner.bl, cut * 0.72), '#0b1d1e', 0.6, '#3c8f78', 1.1 * sf, 0.36)

  // Riveted metallic deck panels (clean rectilinear bulkhead seams)
  const cols = 8
  const rows = 6
  const x0 = WORLD_BOUNDS.minX + 1
  const x1 = WORLD_BOUNDS.maxX - 1
  const y0 = WORLD_BOUNDS.minY + 1
  const y1 = WORLD_BOUNDS.maxY - 1
  for (let c = 1; c < cols; c++) {
    const wx = x0 + ((x1 - x0) * c) / cols
    const a = worldToScreen(wx, y0, w, h, camera)
    const b = worldToScreen(wx, y1, w, h, camera)
    drawPolyline(g, [[a.x, a.y], [b.x, b.y]], '#42a384', 1, 0.1)
  }
  for (let r = 1; r < rows; r++) {
    const wy = y0 + ((y1 - y0) * r) / rows
    const a = worldToScreen(x0, wy, w, h, camera)
    const b = worldToScreen(x1, wy, w, h, camera)
    drawPolyline(g, [[a.x, a.y], [b.x, b.y]], '#42a384', 1, 0.1)
  }
  // Subtle deck panel corner rivets + faded warning chevron gates on left/right mid-edges
  for (let r = 1; r < rows; r += 2) {
    for (let c = 1; c < cols; c += 2) {
      const wx = x0 + ((x1 - x0) * c) / cols
      const wy = y0 + ((y1 - y0) * r) / rows
      const sp = worldToScreen(wx, wy, w, h, camera)
      g.circle(sp.x, sp.y, 1.5 * sf).fill({ color: 0x62eba8, alpha: 0.22 })
    }
  }
  // Gold-amber docking chevron stripes at top & bottom center airlocks
  for (let side = 0; side < 2; side++) {
    const wy = side === 0 ? WORLD_BOUNDS.minY + 0.6 : WORLD_BOUNDS.maxY - 0.6
    for (let k = -3; k <= 3; k++) {
      const a = worldToScreen(50 + k * 2.2 - 0.6, wy - 0.6, w, h, camera)
      const b = worldToScreen(50 + k * 2.2 + 0.6, wy + 0.6, w, h, camera)
      drawPolyline(g, [[a.x, a.y], [b.x, b.y]], '#e8d074', 2.4 * sf, 0.34)
    }
  }

  // Recessed emerald power conduits carrying travelling data pulses toward the central reactor
  const CONDUITS = [
    [[WORLD_BOUNDS.minX + 1, 50], [33, 50]],
    [[WORLD_BOUNDS.maxX - 1, 50], [67, 50]],
    [[50, WORLD_BOUNDS.minY + 1], [50, 35]],
    [[50, WORLD_BOUNDS.maxY - 1], [50, 65]],
  ]
  for (let i = 0; i < CONDUITS.length; i++) {
    const [p1, p2] = CONDUITS[i]
    const s1 = worldToScreen(p1[0], p1[1], w, h, camera)
    const s2 = worldToScreen(p2[0], p2[1], w, h, camera)
    drawPolyline(g, [[s1.x, s1.y], [s2.x, s2.y]], '#266b5c', 4 * sf, 0.45)
    drawPolyline(g, [[s1.x, s1.y], [s2.x, s2.y]], '#57e8ad', 1.2 * sf, 0.42)
    // Travelling light packet
    const u = (time * 0.55 + i * 0.25) % 1
    const px = s1.x + (s2.x - s1.x) * u
    const py = s1.y + (s2.y - s1.y) * u
    g.circle(px, py, 2.6 * sf).fill({ color: 0xb8fff0, alpha: 0.75 * Math.sin(u * Math.PI) })
  }

  // Central Starship Reactor Iris Core at (50, 50)
  const dais = worldToScreen(50, 50, w, h, camera)
  const dRx = rxWorld(18.5, w)
  const dRy = ryWorld(18.5, h) * 0.72
  // Octagonal armored reactor housing
  const octPts = []
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8
    octPts.push([dais.x + Math.cos(a) * dRx * 1.03, dais.y + Math.sin(a) * dRy * 1.03])
  }
  drawPolygon(g, octPts, '#0a1c1d', 0.8, '#57d4a5', 1.8 * sf, 0.55)
  g.ellipse(dais.x, dais.y, dRx * 0.76, dRy * 0.76).fill({ color: 0x061214, alpha: 0.85 })
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.84, dRy * 0.84, time * 0.16, Math.PI * 2 + time * 0.16, '#e8d074', 1.8 * sf, 0.52, 24)
  drawSegmentedArc(g, dais.x, dais.y, dRx * 0.56, dRy * 0.56, -time * 0.26, Math.PI * 2 - time * 0.26, '#8af7ff', 1.5 * sf, 0.56, 18)
  // 6 armored iris shutter seams
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + time * 0.05
    const a2 = a + 0.45
    drawPolyline(
      g,
      [
        [dais.x + Math.cos(a) * dRx * 0.28, dais.y + Math.sin(a) * dRy * 0.28],
        [dais.x + Math.cos(a2) * dRx * 0.74, dais.y + Math.sin(a2) * dRy * 0.74],
      ],
      '#57d4a5',
      1.3 * sf,
      0.34
    )
  }
  const corePulse = 0.5 + Math.sin(time * 2.6) * 0.2
  g.ellipse(dais.x, dais.y, dRx * 0.24, dRy * 0.24).fill({ color: 0x3ad99c, alpha: 0.22 * corePulse })
  drawEllipseOutline(g, dais.x, dais.y, dRx * 0.24, dRy * 0.24, '#8af7ff', 1.3 * sf, 0.55)

  // Corner docking pylons with blinking nav beacons
  for (let i = 0; i < CORNER_SEEDS.length; i++) {
    const c = CORNER_SEEDS[i]
    const p = worldToScreen(c.wx, c.wy, w, h, camera)
    drawDockingPylon(g, p, 1.0 * sf, time, i)
  }
}

const FLOOR_DRAWERS = {
  'obsidian-rift': drawObsidianFloor,
  'azure-fault': drawAzureFloor,
  'crimson-abyss': drawCrimsonFloor,
  'emerald-ruins': drawEmeraldFloor,
}

export function drawZoneArenaFloor(g, theme, w, h, camera, time, scaleFactor) {
  const draw = FLOOR_DRAWERS[theme?.id]
  if (draw) {
    draw(g, theme, w, h, camera, time, scaleFactor)
    return true
  }
  return false
}

// ============================================================================
// CORNER LANDMARKS & EDGE SCENERY PROPS (RICH MULTI-PART SILHOUETTES)
// ============================================================================

function drawCrystalCluster(g, p, k, time, i, palette = ['#9f75ff', '#74e1ff', '#c27cff', '#5ae0ed']) {
  const pulse = 0.72 + Math.sin(time * 1.9 + i * 1.4) * 0.18
  g.ellipse(p.x, p.y + 3 * k, 18 * k, 6 * k).fill({ color: 0x04030c, alpha: 0.6 })
  const shards = [
    { ox: -9, oy: 0, w: 6, h: 20, lean: -0.22, ci: (i + 1) % palette.length },
    { ox: 9, oy: 1, w: 6, h: 18, lean: 0.24, ci: (i + 2) % palette.length },
    { ox: 0, oy: 2, w: 8.5, h: 32, lean: (i % 2 ? 0.08 : -0.08), ci: i % palette.length },
  ]
  for (let s = 0; s < shards.length; s++) {
    const sh = shards[s]
    const bx = p.x + sh.ox * k
    const by = p.y + sh.oy * k
    const tx = bx + sh.lean * sh.h * k
    const ty = by - sh.h * k
    const hw = sh.w * k
    const col = palette[sh.ci]
    drawPolygon(
      g,
      [
        [tx, ty],
        [bx + hw * 0.95, by - sh.h * 0.45 * k],
        [bx + hw * 0.55, by],
        [bx - hw * 0.55, by],
        [bx - hw * 0.95, by - sh.h * 0.48 * k],
      ],
      col,
      pulse * (s === 2 ? 0.92 : 0.78),
      '#eaf9ff',
      0.9,
      0.55
    )
    // Specular facet highlight
    drawPolygon(
      g,
      [
        [tx, ty + 2 * k],
        [bx + hw * 0.28, by - sh.h * 0.48 * k],
        [bx, by - sh.h * 0.14 * k],
        [bx - hw * 0.22, by - sh.h * 0.5 * k],
      ],
      '#f4feff',
      pulse * 0.45
    )
  }
}

function drawCelestialBrazier(g, p, k, time, i) {
  const pulse = 0.75 + Math.sin(time * 3.1 + i * 1.5) * 0.22
  g.ellipse(p.x, p.y + 3 * k, 16 * k, 5.5 * k).fill({ color: 0x040812, alpha: 0.65 })
  // Stepped marble plinth
  drawPolygon(
    g,
    [
      [p.x - 12 * k, p.y + 2 * k],
      [p.x + 12 * k, p.y + 2 * k],
      [p.x + 9 * k, p.y - 8 * k],
      [p.x - 9 * k, p.y - 8 * k],
    ],
    '#1b3354',
    0.96,
    '#79bdf5',
    1.1,
    0.65
  )
  // Obelisk pedestal + golden basin
  drawPolygon(
    g,
    [
      [p.x - 7 * k, p.y - 8 * k],
      [p.x + 7 * k, p.y - 8 * k],
      [p.x + 10 * k, p.y - 24 * k],
      [p.x - 10 * k, p.y - 24 * k],
    ],
    '#142847',
    0.96,
    '#f2c86b',
    1.1,
    0.65
  )
  // Blue-gold starlight flame
  const sway = Math.sin(time * 4.5 + i * 2) * 2 * k
  drawPolygon(
    g,
    [
      [p.x - 6 * k, p.y - 24 * k],
      [p.x + sway, p.y - (39 + pulse * 4) * k],
      [p.x + 6 * k, p.y - 24 * k],
    ],
    '#6be0ff',
    0.85 * pulse
  )
  drawPolygon(
    g,
    [
      [p.x - 3 * k, p.y - 25 * k],
      [p.x + sway * 0.6, p.y - (34 + pulse * 3) * k],
      [p.x + 3 * k, p.y - 25 * k],
    ],
    '#fff2b8',
    0.92 * pulse
  )
}

function drawBasaltColumns(g, p, k, time, i) {
  const glow = 0.55 + Math.sin(time * 2.2 + i * 1.7) * 0.25
  g.ellipse(p.x, p.y + 4 * k, 22 * k, 7 * k).fill({ color: 0x1a0608, alpha: 0.72 })
  // Glowing lava pool seeping at the column base
  g.ellipse(p.x, p.y + 2 * k, 16 * k, 5 * k).fill({ color: 0xff5926, alpha: 0.25 * glow })
  const cols = [
    { ox: -10, oy: 1, w: 6.5, h: 24 },
    { ox: 10, oy: 2, w: 6.5, h: 20 },
    { ox: 0, oy: 3, w: 8, h: 36 },
  ]
  for (let c = 0; c < cols.length; c++) {
    const col = cols[c]
    const cx = p.x + col.ox * k
    const cy = p.y + col.oy * k
    const cw = col.w * k
    const ch = col.h * k
    // Left dark facet
    drawPolygon(
      g,
      [
        [cx - cw, cy],
        [cx - cw, cy - ch],
        [cx, cy - ch + 3 * k],
        [cx, cy + 2 * k],
      ],
      '#240f17',
      0.98,
      '#7a2f43',
      1,
      0.55
    )
    // Right lit facet
    drawPolygon(
      g,
      [
        [cx, cy + 2 * k],
        [cx, cy - ch + 3 * k],
        [cx + cw, cy - ch],
        [cx + cw, cy],
      ],
      '#341621',
      0.98,
      '#d95d4c',
      1,
      0.5
    )
    // Hexagonal top cap
    drawPolygon(
      g,
      [
        [cx, cy - ch - 3 * k],
        [cx + cw, cy - ch],
        [cx, cy - ch + 3 * k],
        [cx - cw, cy - ch],
      ],
      '#421c29',
      0.98,
      '#ff8d5c',
      1,
      0.48
    )
  }
}

function drawDockingPylon(g, p, k, time, i) {
  const blink = Math.sin(time * 3.0 + i * 1.9) > 0.35 ? 1 : 0.22
  g.ellipse(p.x, p.y + 3 * k, 16 * k, 5.5 * k).fill({ color: 0x030c0c, alpha: 0.68 })
  // Armored pylon body
  drawPolygon(
    g,
    [
      [p.x - 11 * k, p.y + 2 * k],
      [p.x - 8 * k, p.y - 30 * k],
      [p.x + 8 * k, p.y - 30 * k],
      [p.x + 11 * k, p.y + 2 * k],
    ],
    '#142e2b',
    0.96,
    '#57d4a5',
    1.2,
    0.68
  )
  // Metallic stripe + hazard notch
  drawPolyline(g, [[p.x - 7 * k, p.y - 14 * k], [p.x + 7 * k, p.y - 14 * k]], '#e8d074', 2 * k, 0.55)
  drawPolyline(g, [[p.x - 6 * k, p.y - 22 * k], [p.x + 6 * k, p.y - 22 * k]], '#8af7ff', 1.2 * k, 0.45)
  // Antenna mast + blinking nav beacon
  drawPolyline(g, [[p.x, p.y - 30 * k], [p.x, p.y - 40 * k]], '#72cfa9', 1.4 * k, 0.75)
  g.circle(p.x, p.y - 41 * k, 2.8 * k).fill({ color: 0xf5d46e, alpha: blink })
}

// ---- Biome Edge Scenery Drawers (with 3 visual variants each!) ----

// 1. 紫曜裂谷: Multi-stalk bioluminescent mushroom grove / crystal outcrop / spore cluster
function drawFungus(g, p, k, time, i, v) {
  if (v === 2) {
    drawCrystalCluster(g, p, k * 0.82, time, i)
    return
  }
  const sway = Math.sin(time * 1.15 + i * 1.3) * 3.2 * k
  g.ellipse(p.x, p.y + 3 * k, 20 * k, 6 * k).fill({ color: 0x050410, alpha: 0.6 })

  const drawOneCap = (ox, oy, sh, capW, capH, sw, tintA, tintB) => {
    const bx = p.x + ox * k
    const by = p.y + oy * k
    const cx = bx + sw
    const cy = by - sh * k
    // Curved glowing stalk
    drawPolygon(
      g,
      [
        [bx - 3.6 * k, by],
        [bx + 3.6 * k, by],
        [cx + 2.2 * k, cy + 2 * k],
        [cx - 2.2 * k, cy + 2 * k],
      ],
      '#281548',
      0.96,
      '#9f75ff',
      1,
      0.55
    )
    // Luminous gill underside
    g.ellipse(cx, cy + 2.5 * k, capW * 0.88 * k, capH * 0.45 * k).fill({ color: 0xc28cff, alpha: 0.42 })
    // Main mushroom dome cap
    g.ellipse(cx, cy, capW * k, capH * k).fill({ color: parseColor(tintA), alpha: 0.96 })
    g.ellipse(cx, cy - capH * 0.28 * k, capW * 0.78 * k, capH * 0.62 * k).fill({ color: parseColor(tintB), alpha: 0.9 })
    // Glowing bioluminescent spots
    for (let d = 0; d < 4; d++) {
      const a = d * 1.55 + i
      const pulse = 0.5 + Math.sin(time * 2.4 + d + i) * 0.35
      g.circle(cx + Math.cos(a) * capW * 0.52 * k, cy - capH * 0.2 * k + Math.sin(a) * capH * 0.3 * k, 1.7 * k).fill({
        color: d % 2 ? 0xf59aff : 0x7df0ff,
        alpha: pulse,
      })
    }
  }

  // Secondary baby mushrooms beside the main stalk
  drawOneCap(-11, 2, 18, 9.5, 4.8, sway * 0.6, '#482480', '#7946cc')
  if (v === 0) {
    drawOneCap(12, 3, 14, 8, 4, sway * 0.45, '#3b2478', '#5ecbe8')
  }
  // Tall hero mushroom
  drawOneCap(0, 0, v === 0 ? 36 : 29, v === 0 ? 16.5 : 14, v === 0 ? 7.8 : 6.8, sway, '#5b2f9a', '#9658f0')
}

// 2. 蒼穹斷層: Fluted broken temple column + levitating rune cap / toppled column drums / sky-arch shard
function drawBrokenPillar(g, p, k, time, i, v) {
  g.ellipse(p.x, p.y + 3 * k, 18 * k, 6 * k).fill({ color: 0x040914, alpha: 0.64 })

  if (v === 2) {
    // Toppled fluted column drum resting on the edge
    const tilt = i % 2 ? 1 : -1
    drawPolygon(
      g,
      [
        [p.x - 16 * k, p.y - 3 * k],
        [p.x + 12 * k, p.y - 9 * k * tilt],
        [p.x + 15 * k, p.y + 3 * k],
        [p.x - 13 * k, p.y + 6 * k],
      ],
      '#1a304f',
      0.96,
      '#73b7f2',
      1.1,
      0.65
    )
    drawPolyline(g, [[p.x - 11 * k, p.y], [p.x + 10 * k, p.y - 2 * k * tilt]], '#f2c86b', 1.1, 0.42)
    return
  }

  const ph = (v === 0 ? 44 : 33) * k
  const pw = (v === 0 ? 12 : 10) * k
  // Stepped stone base plinth
  drawPolygon(
    g,
    [
      [p.x - pw * 1.25, p.y + 2 * k],
      [p.x + pw * 1.25, p.y + 2 * k],
      [p.x + pw * 1.05, p.y - 5 * k],
      [p.x - pw * 1.05, p.y - 5 * k],
    ],
    '#20395c',
    0.96,
    '#8ac6fa',
    1.1,
    0.6
  )
  // Broken fluted shaft
  drawPolygon(
    g,
    [
      [p.x - pw, p.y - 5 * k],
      [p.x + pw, p.y - 5 * k],
      [p.x + pw * 0.92, p.y - ph * 0.82],
      [p.x + pw * 0.25, p.y - ph],
      [p.x - pw * 0.45, p.y - ph * 0.74],
      [p.x - pw * 0.95, p.y - ph * 0.88],
    ],
    '#182d4a',
    0.96,
    '#6eb3f0',
    1.2,
    0.72
  )
  // Vertical column flutes
  for (let f = -1; f <= 1; f++) {
    drawPolyline(
      g,
      [
        [p.x + f * pw * 0.44, p.y - 6 * k],
        [p.x + f * pw * 0.42, p.y - ph * 0.72],
      ],
      '#8cd0ff',
      1,
      0.24
    )
  }
  // Inlaid golden rune band
  drawPolyline(g, [[p.x - pw * 0.9, p.y - ph * 0.36], [p.x + pw * 0.9, p.y - ph * 0.36]], '#f2c86b', 1.4, 0.55)

  // Floating fractured stone capital + orbiting golden rune ring
  const floatY = Math.sin(time * 1.35 + i) * 4.5 * k
  const fx = p.x + 2 * k
  const fy = p.y - ph - 16 * k + floatY
  drawPolygon(
    g,
    [
      [fx - 7 * k, fy],
      [fx + 6 * k, fy - 2 * k],
      [fx + 8 * k, fy + 6 * k],
      [fx - 5 * k, fy + 7 * k],
    ],
    '#243f66',
    0.96,
    '#f2c86b',
    1.1,
    0.65
  )
  drawSegmentedArc(g, fx, fy + 3 * k, 14 * k, 5.2 * k, time * 0.85 + i, Math.PI * 2 + time * 0.85 + i, '#ffd378', 1.4, 0.65, 10)
}

// 3. 緋紅星淵: Basalt column clusters / glowing volcanic lava fissures / smoldering crags
function drawLavaFissure(g, p, k, time, i, v) {
  if (v === 0) {
    drawBasaltColumns(g, p, k * 0.95, time, i)
    return
  }
  const len = (v === 1 ? 48 : 36) * k
  const a = 0.35 + i * 0.88
  const dx = Math.cos(a) * len * 0.5
  const dy = Math.sin(a) * len * 0.24
  const glow = 0.58 + Math.sin(time * 2.2 + i) * 0.26
  const pts = [
    [p.x - dx, p.y - dy],
    [p.x - dx * 0.38, p.y - dy * 0.22 + 3.5 * k],
    [p.x + dx * 0.14, p.y + dy * 0.18 - 2.5 * k],
    [p.x + dx * 0.58, p.y + dy * 0.48 + 2.5 * k],
    [p.x + dx, p.y + dy],
  ]
  // Dark scorched fissure trench
  drawPolyline(g, pts, '#160508', 10 * k, 0.78)
  // Glowing molten magma fill
  drawPolyline(g, pts, '#ff511f', 5.8 * k, 0.45 * glow)
  drawPolyline(g, pts, '#ffc66e', 2 * k, 0.85 * glow)
  // Jagged obsidian crags flanking the fissure
  const bx = p.x + dx * 0.82 + 6 * k
  const by = p.y - 5 * k
  drawPolygon(
    g,
    [
      [bx - 10 * k, by + 6 * k],
      [bx - 7 * k, by - 11 * k],
      [bx + 3 * k, by - 15 * k],
      [bx + 11 * k, by + 6 * k],
    ],
    '#2a1019',
    0.96,
    '#d95368',
    1.1,
    0.5
  )
}

// 4. 翡翠星遺: Starship hull wrecks with reactor vents, rivets, holo-glyphs & emerald vines
function drawHullWreck(g, p, k, time, i, v) {
  g.ellipse(p.x, p.y + 4 * k, 22 * k, 6 * k).fill({ color: 0x03100d, alpha: 0.65 })
  const tilt = (i % 2 ? 1 : -1) * 5.5 * k

  if (v === 2) {
    // Broken starship energy conduit & emerald vine cluster
    drawPolygon(
      g,
      [
        [p.x - 14 * k, p.y + 2 * k],
        [p.x - 10 * k, p.y - 14 * k],
        [p.x + 12 * k, p.y - 10 * k],
        [p.x + 14 * k, p.y + 2 * k],
      ],
      '#132d29',
      0.96,
      '#57d4a5',
      1.1,
      0.65
    )
    const arcOn = Math.sin(time * 5 + i * 3) > 0.3
    drawPolyline(g, [[p.x - 8 * k, p.y - 6 * k], [p.x, p.y - 11 * k], [p.x + 8 * k, p.y - 4 * k]], '#8af7ff', 1.3, arcOn ? 0.7 : 0.2)
    return
  }

  // Main angled armored hull plate
  drawPolygon(
    g,
    [
      [p.x - 20 * k, p.y + 1 * k],
      [p.x - 15 * k + tilt, p.y - 26 * k],
      [p.x + 13 * k + tilt, p.y - 33 * k],
      [p.x + 21 * k, p.y - 3 * k],
    ],
    '#15302a',
    0.96,
    '#57d4a5',
    1.3,
    0.72
  )
  // Secondary overlapped armor rib
  drawPolygon(
    g,
    [
      [p.x - 14 * k, p.y - 2 * k],
      [p.x - 11 * k + tilt * 0.6, p.y - 16 * k],
      [p.x + 6 * k + tilt * 0.6, p.y - 19 * k],
      [p.x + 10 * k, p.y - 5 * k],
    ],
    '#1e423a',
    0.9,
    '#8af7ff',
    0.9,
    0.35
  )
  // Glowing fractured reactor grille slits
  for (let s = 0; s < 3; s++) {
    const sy = p.y - (8 + s * 4.5) * k
    drawPolyline(
      g,
      [
        [p.x - 9 * k + tilt * 0.4, sy],
        [p.x + 3 * k + tilt * 0.4, sy - 1.5 * k],
      ],
      '#62eba8',
      1.4 * k,
      0.45 + Math.sin(time * 2.4 + s + i) * 0.2
    )
  }
  // Creeping emerald-jade energy moss/vine along the lower corner
  drawPolyline(
    g,
    [
      [p.x - 18 * k, p.y],
      [p.x - 13 * k, p.y - 8 * k],
      [p.x - 15 * k + tilt * 0.4, p.y - 17 * k],
    ],
    '#4de09d',
    1.8 * k,
    0.62
  )
  // Blinking amber nav beacon on upper hull corner
  const blink = Math.sin(time * 3.2 + i * 2.1) > 0.45 ? 0.95 : 0.18
  g.circle(p.x + 10 * k + tilt, p.y - 24 * k, 2.6 * k).fill({ color: 0xf5d46e, alpha: blink })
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
    if (p.x < -90 || p.x > w + 90 || p.y < -90 || p.y > h + 90) continue
    draw(g, p, s.s * scaleFactor * SCENERY_SCALE, time, i, s.v)
  }
}

// ============================================================================
// PER-ZONE AMBIENT ATMOSPHERE PARTICLES
// ============================================================================
const AMBIENT_SEEDS = Array.from({ length: 42 }, (_, i) => ({
  x: ((i * 61 + 13) % 103) / 103,
  y: ((i * 37 + 41) % 97) / 97,
  speed: 0.5 + (i % 5) * 0.2,
  phase: i * 1.91,
  size: 1 + (i % 3) * 0.72,
}))

export function drawZoneAmbient(g, theme, w, h, time) {
  const id = theme?.id
  if (!SCENERY_DRAWERS[id]) return
  for (let i = 0; i < AMBIENT_SEEDS.length; i++) {
    const a = AMBIENT_SEEDS[i]
    if (id === 'obsidian-rift') {
      const x = (a.x * w + Math.sin(time * 0.65 + a.phase) * 26 + w) % w
      const y = (a.y * h - time * a.speed * 15 + h * 4) % h
      const alpha = 0.16 + Math.sin(time * 1.4 + a.phase) * 0.09
      const col = i % 3 === 0 ? 0x7beeff : 0xd99eff
      g.circle(x, y, a.size * 2.2).fill({ color: col, alpha: alpha * 0.28 })
      g.circle(x, y, a.size * 1.1).fill({ color: col, alpha })
    } else if (id === 'azure-fault') {
      const x = (a.x * w + time * a.speed * 13 + w * 4) % w
      const y = (a.y * h + Math.sin(time * 0.85 + a.phase) * 12 + h) % h
      const alpha = 0.18 + Math.sin(time * 1.6 + a.phase) * 0.11
      if (i % 6 === 0) {
        drawFourPointStar(g, x, y, a.size * 2.5, a.size * 0.55, time * 0.7 + i, '#ffe399', alpha * 1.15)
      } else {
        g.circle(x, y, a.size * 0.9).fill({ color: i % 2 ? 0xffdd8e : 0x8ad8ff, alpha })
      }
    } else if (id === 'crimson-abyss') {
      const x = (a.x * w + Math.sin(time * 2.1 + a.phase) * 10 + w) % w
      const y = (a.y * h - time * a.speed * 38 + h * 6) % h
      const col = i % 3 === 0 ? '#ffd873' : '#ff7b3b'
      // Rising ember with subtle velocity streak
      drawPolyline(g, [[x, y], [x - Math.cos(time * 2 + a.phase) * 2, y + 6 + a.size * 2.2]], col, a.size * 0.9, 0.26)
      g.circle(x, y, a.size * 1.05).fill({ color: parseColor(col), alpha: 0.42 })
    } else if (id === 'emerald-ruins') {
      const x = (a.x * w + Math.sin(time * 0.45 + a.phase) * 8 + w) % w
      const y = (a.y * h + Math.cos(time * 0.5 + a.phase) * 8 + h) % h
      const wave = Math.sin(time * 3.8 + a.phase * 2.4)
      if (wave > 0.62) {
        drawFourPointStar(g, x, y, a.size * 2.8, a.size * 0.6, time + i, '#8af7ff', 0.55)
      } else if (i % 4 === 0) {
        g.rect(x - a.size * 1.8, y, a.size * 3.6, 1.2).fill({ color: 0x57e8ad, alpha: 0.16 + Math.max(0, wave) * 0.16 })
      }
    }
  }
}

// ============================================================================
// LAYER 2: UPGRADED FIELD HAZARDS (ACCURATE HITBOX GEOMETRY & HIGH READABILITY)
// ============================================================================

function drawBog(g, hz, w, h, camera, time, sf, i) {
  const p = worldToScreen(hz.x, hz.y, w, h, camera)
  // Match engine._inBog world-space circular hitbox accurately!
  const rX = rxWorld(hz.radius, w)
  const rY = ryWorld(hz.radius, h)

  // Organic undulating outer mire contour
  const segs = 28
  const outerPts = []
  const innerPts = []
  for (let s = 0; s < segs; s++) {
    const a = (s / segs) * Math.PI * 2
    const wobble = 1 + Math.sin(a * 4 + i * 1.7 + time * 0.8) * 0.045 + Math.cos(a * 3 - time * 0.5 + i) * 0.03
    outerPts.push([p.x + Math.cos(a) * rX * wobble, p.y + Math.sin(a) * rY * wobble])
    innerPts.push([p.x + Math.cos(a) * rX * 0.68 * wobble, p.y + Math.sin(a) * rY * 0.68 * wobble])
  }
  drawPolygon(g, outerPts, '#221036', 0.62, '#9e52e8', 1.4 * sf, 0.55)
  drawPolygon(g, innerPts, '#4c2078', 0.44)

  // Swirling inner spore current + exact boundary indicator arc
  drawSegmentedArc(g, p.x, p.y, rX * 0.98, rY * 0.98, time * 0.32 + i, Math.PI * 2 + time * 0.32 + i, '#c475ff', 1.6 * sf, 0.55, 24)
  drawSegmentedArc(g, p.x, p.y, rX * 0.54, rY * 0.54, -time * 0.55 + i, Math.PI * 2 - time * 0.55 + i, '#6ee8ff', 1.2 * sf, 0.34, 14)

  // Tiny submerged spore-caps along rim + popping toxic bubbles
  for (let b = 0; b < 7; b++) {
    const t = (time * 0.72 + b * 0.29 + i * 0.41) % 1
    const a = b * 0.92 + i * 1.3
    const distR = 0.28 + (b % 3) * 0.22
    const bx = p.x + Math.cos(a) * rX * distR
    const by = p.y + Math.sin(a) * rY * distR
    const br = (1.6 + t * 3.4) * sf
    const alpha = Math.sin(t * Math.PI) * 0.65
    g.circle(bx, by - t * 8 * sf, br).fill({ color: b % 2 ? 0xe09eff : 0x7cf0ff, alpha: alpha * 0.55 })
    g.circle(bx, by - t * 8 * sf, br).stroke({ color: 0xf5d4ff, width: 1, alpha })
  }
}

function drawVent(g, hz, w, h, camera, time, sf, i) {
  const p = worldToScreen(hz.x, hz.y, w, h, camera)
  const charge = clamp(hz.charge || 0, 0, 1)
  const mouthRx = rxWorld(hz.radius * 0.42, w)
  const mouthRy = ryWorld(hz.radius * 0.42, h)

  // Subtle scorch ring hinting blast footprint
  drawEllipseOutline(g, p.x, p.y, rxWorld(hz.radius, w) * 0.95, ryWorld(hz.radius, h) * 0.95, '#ff6d3b', 1 * sf, 0.1 + charge * 0.16)

  // Dark volcanic crater mound
  g.ellipse(p.x, p.y + 2 * sf, mouthRx * 1.48, mouthRy * 1.48).fill({ color: 0x170609, alpha: 0.82 })
  g.ellipse(p.x, p.y, mouthRx * 1.15, mouthRy * 1.15).fill({ color: 0x2c0e14, alpha: 0.88 })

  // Jagged rim boulders around the vent mouth
  for (let b = 0; b < 6; b++) {
    const a = (b * Math.PI) / 3 + i * 0.5
    const rx2 = p.x + Math.cos(a) * mouthRx * 1.1
    const ry2 = p.y + Math.sin(a) * mouthRy * 1.1
    drawPolygon(
      g,
      [
        [rx2 - 4 * sf, ry2 + 2 * sf],
        [rx2 - 2 * sf, ry2 - 4 * sf],
        [rx2 + 4 * sf, ry2 - 3 * sf],
        [rx2 + 5 * sf, ry2 + 3 * sf],
      ],
      '#240b12',
      0.95,
      charge > 0.5 ? '#ff9352' : '#7a2f40',
      0.9,
      0.6
    )
  }

  // Radiating magma fracture cracks intensifying with charge
  for (let c = 0; c < 6; c++) {
    const a = c * 1.05 + i
    drawPolyline(
      g,
      [
        [p.x, p.y],
        [p.x + Math.cos(a) * mouthRx * 0.72, p.y + Math.sin(a) * mouthRy * 0.72 + 2 * sf],
        [p.x + Math.cos(a + 0.22) * mouthRx * 1.38, p.y + Math.sin(a + 0.22) * mouthRy * 1.38],
      ],
      charge > 0.72 ? '#ffe082' : '#ff622e',
      (1.6 + charge * 2.2) * sf,
      0.38 + charge * 0.6
    )
  }

  // Swelling molten core throat
  const coreScale = 0.52 + charge * 0.32 + Math.sin(time * (4 + charge * 10) + i) * 0.05
  g.ellipse(p.x, p.y, mouthRx * coreScale, mouthRy * coreScale).fill({ color: 0xff6d2e, alpha: 0.55 + charge * 0.4 })
  g.ellipse(p.x, p.y, mouthRx * coreScale * 0.58, mouthRy * coreScale * 0.58).fill({
    color: charge > 0.65 ? 0xfff0b0 : 0xffbe63,
    alpha: 0.45 + charge * 0.55,
  })

  // Rising spark jets as vent charges up
  if (charge > 0.15) {
    const sparkN = 4
    for (let s = 0; s < sparkN; s++) {
      const u = (time * (1.2 + charge * 1.5) + s * 0.25 + i) % 1
      const sx = p.x + Math.sin(s * 2.4 + time * 4) * mouthRx * 0.45
      const sy = p.y - u * (24 + charge * 28) * sf
      g.circle(sx, sy, (1.4 + charge * 1.4) * sf * (1 - u * 0.5)).fill({ color: 0xffe48f, alpha: (1 - u) * charge })
    }
  }
}

function drawPod(g, hz, w, h, camera, time, sf, i) {
  const p = worldToScreen(hz.x, hz.y, w, h, camera)
  const k = sf * 1.08

  // Subtle proximity trigger sensor ring when unarmed so players immediately know how close to step
  if (!hz.armed) {
    const trigDist = ZONE_HAZARDS.frontier_emerald?.triggerDist || 6
    const tRx = rxWorld(trigDist, w)
    const tRy = ryWorld(trigDist, h)
    const pulse = 0.16 + Math.sin(time * 2.6 + i) * 0.07
    drawSegmentedArc(g, p.x, p.y, tRx, tRy, time * 0.5 + i, Math.PI * 2 + time * 0.5 + i, '#62eba8', 1.2 * sf, pulse, 18)
  }

  // Drop shadow & armored pod base ring
  g.ellipse(p.x, p.y + 3 * k, 18 * k, 6 * k).fill({ color: 0x03100c, alpha: 0.68 })
  drawEllipseOutline(g, p.x, p.y + 1 * k, 19 * k, 6.8 * k, hz.armed ? '#ff9d42' : '#57d4a5', 1.3 * k, hz.armed ? 0.85 : 0.48)

  // Octagonal armored fuel/ordnance pod chassis
  const rimCol = hz.armed ? '#ffd36b' : '#57d4a5'
  drawPolygon(
    g,
    [
      [p.x - 12 * k, p.y],
      [p.x - 14 * k, p.y - 14 * k],
      [p.x - 8 * k, p.y - 26 * k],
      [p.x + 8 * k, p.y - 26 * k],
      [p.x + 14 * k, p.y - 14 * k],
      [p.x + 12 * k, p.y],
    ],
    hz.armed ? '#362118' : '#16332c',
    0.96,
    rimCol,
    1.5 * k,
    0.9
  )
  // Metallic armor ribs & hazard band
  drawPolyline(g, [[p.x - 12 * k, p.y - 7 * k], [p.x + 12 * k, p.y - 7 * k]], '#e8d074', 2 * k, 0.58)
  drawPolyline(g, [[p.x - 10 * k, p.y - 21 * k], [p.x + 10 * k, p.y - 21 * k]], rimCol, 1.2 * k, 0.65)

  // Glowing unstable core window
  const blinkRate = hz.armed ? 16 : 2.6
  const on = Math.sin(time * blinkRate + i) > 0
  const lightColor = hz.armed ? '#ff5938' : '#7ef5c4'
  g.circle(p.x, p.y - 14 * k, 4.4 * k).fill({ color: 0x071514, alpha: 0.9 })
  g.circle(p.x, p.y - 14 * k, 3.2 * k).fill({ color: parseColor(lightColor), alpha: on ? 1 : 0.35 })

  // Venting plasma sparks when armed
  if (hz.armed) {
    for (let s = 0; s < 3; s++) {
      const u = (time * 2.8 + s * 0.33 + i) % 1
      const ang = -Math.PI * 0.5 + (s - 1) * 0.7
      const sx = p.x + Math.cos(ang) * (6 + u * 16) * k
      const sy = p.y - 24 * k + Math.sin(ang) * u * 16 * k
      g.circle(sx, sy, 2 * k * (1 - u * 0.5)).fill({ color: 0xffe48f, alpha: 1 - u })
    }
  }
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

// ============================================================================
// LAYER 3: TRUE ADDITIVE BLOOMS FOR SCENERY LANDMARKS & ACTIVE HAZARDS
// ============================================================================
export function drawZoneSceneryGlows(glowG, theme, engine, w, h, camera, time, sf) {
  const id = theme?.id
  if (!id) return

  // 1. Corner landmark blooms
  for (let i = 0; i < CORNER_SEEDS.length; i++) {
    const c = CORNER_SEEDS[i]
    const p = worldToScreen(c.wx, c.wy, w, h, camera)
    if (p.x < -80 || p.x > w + 80 || p.y < -80 || p.y > h + 80) continue
    const pulse = 0.78 + Math.sin(time * 2.2 + i * 1.6) * 0.22
    if (id === 'obsidian-rift') {
      drawAdditiveGlow(glowG, p.x, p.y - 16 * sf, 38 * sf, i % 2 ? '#c27cff' : '#57dbf0', 0.16 * pulse)
    } else if (id === 'azure-fault') {
      drawAdditiveGlow(glowG, p.x, p.y - 30 * sf, 36 * sf, '#7ae0ff', 0.18 * pulse)
      drawAdditiveGlow(glowG, p.x, p.y - 30 * sf, 18 * sf, '#ffe08a', 0.16 * pulse)
    } else if (id === 'crimson-abyss') {
      drawAdditiveGlow(glowG, p.x, p.y, 44 * sf, '#ff5e2b', 0.18 * pulse)
    } else if (id === 'emerald-ruins') {
      const blink = Math.sin(time * 3.0 + i * 1.9) > 0.35 ? 1 : 0.2
      drawAdditiveGlow(glowG, p.x, p.y - 41 * sf, 22 * sf, '#f5d46e', 0.22 * blink)
      drawAdditiveGlow(glowG, p.x, p.y - 12 * sf, 30 * sf, '#57e8ad', 0.1)
    }
  }

  // 2. Edge scenery accent blooms
  for (let i = 0; i < SCENERY_SEEDS.length; i++) {
    const s = SCENERY_SEEDS[i]
    const p = worldToScreen(s.wx, s.wy, w, h, camera)
    if (p.x < -80 || p.x > w + 80 || p.y < -80 || p.y > h + 80) continue
    const k = s.s * sf * SCENERY_SCALE
    if (id === 'obsidian-rift') {
      const pulse = 0.72 + Math.sin(time * 2 + i) * 0.25
      drawAdditiveGlow(glowG, p.x, p.y - 30 * k, 28 * k, s.v === 2 ? '#74e1ff' : '#c27cff', 0.12 * pulse)
    } else if (id === 'azure-fault' && s.v !== 2) {
      const floatY = Math.sin(time * 1.35 + i) * 4.5 * k
      drawAdditiveGlow(glowG, p.x + 2 * k, p.y - (s.v === 0 ? 58 : 47) * k + floatY, 22 * k, '#ffd87a', 0.14)
    } else if (id === 'crimson-abyss') {
      const glow = 0.65 + Math.sin(time * 2.2 + i) * 0.28
      drawAdditiveGlow(glowG, p.x, p.y, 32 * k, '#ff622e', 0.13 * glow)
    } else if (id === 'emerald-ruins' && s.v !== 2) {
      const tilt = (i % 2 ? 1 : -1) * 5.5 * k
      const blink = Math.sin(time * 3.2 + i * 2.1) > 0.45 ? 1 : 0.18
      drawAdditiveGlow(glowG, p.x + 10 * k + tilt, p.y - 24 * k, 16 * k, '#f5d46e', 0.2 * blink)
    }
  }

  // 3. Active field hazard additive blooms
  const list = engine?.hazards
  if (Array.isArray(list) && list.length > 0) {
    for (let i = 0; i < list.length; i++) {
      const hz = list[i]
      if (!hz || !Number.isFinite(hz.x) || !Number.isFinite(hz.y)) continue
      const p = worldToScreen(hz.x, hz.y, w, h, camera)
      if (hz.kind === 'bog') {
        drawAdditiveGlow(glowG, p.x, p.y, rxWorld(hz.radius * 0.85, w), '#a855f7', 0.09)
      } else if (hz.kind === 'vent') {
        const charge = clamp(hz.charge || 0, 0, 1)
        drawAdditiveGlow(glowG, p.x, p.y, (22 + charge * 42) * sf, charge > 0.65 ? '#ffae42' : '#ff5926', 0.16 + charge * 0.32)
      } else if (hz.kind === 'pod') {
        const blinkRate = hz.armed ? 16 : 2.6
        const on = Math.sin(time * blinkRate + i) > 0
        drawAdditiveGlow(
          glowG,
          p.x,
          p.y - 15 * sf,
          (hz.armed ? 36 : 18) * sf,
          hz.armed ? '#ff6a3d' : '#62eba8',
          hz.armed ? (on ? 0.38 : 0.14) : 0.14
        )
      }
    }
  }

  // 4. Zone 2 fault eruption telegraph additive fissure bloom
  const tels = engine?.telegraphs
  if (Array.isArray(tels) && tels.length > 0) {
    for (let i = 0; i < tels.length; i++) {
      const t = tels[i]
      if (t?._kind !== 'faultEruption') continue
      const endWx = t.x2 ?? t.x + Math.cos(t.angle || 0) * (t.length || 34)
      const endWy = t.y2 ?? t.y + Math.sin(t.angle || 0) * (t.length || 34)
      const prog = t.duration ? clamp((t.elapsed || 0) / t.duration) : 0.5
      for (let s = 1; s <= 3; s++) {
        const u = s / 4
        const sp = worldToScreen(t.x + (endWx - t.x) * u, t.y + (endWy - t.y) * u, w, h, camera)
        drawAdditiveGlow(glowG, sp.x, sp.y, (28 + prog * 22) * sf, '#ffd45c', 0.14 + prog * 0.18)
      }
    }
  }
}

// ============================================================================
// TELEGRAPH ACCENT OVERLAY FOR ZONE 2 FAULT ERUPTION LINE
// ============================================================================
export function drawFaultTelegraphAccent(g, t, w, h, camera, progress, time, sf) {
  const len = t.length || 34
  const angle = typeof t.angle === 'number'
    ? t.angle
    : Math.atan2((t.y2 ?? t.y) - t.y, (t.x2 ?? t.x + len) - t.x)
  const endWx = t.x2 ?? t.x + Math.cos(angle) * len
  const endWy = t.y2 ?? t.y + Math.sin(angle) * len
  const nx = -Math.sin(angle)
  const ny = Math.cos(angle)
  const segs = 12
  const pts = []
  for (let s = 0; s <= segs; s++) {
    const u = s / segs
    const jitter = s === 0 || s === segs ? 0 : hashNoise(s * 13.7 + Math.floor(time * 12) * 0.37) * 1.45 * (0.4 + progress * 0.8)
    const wx = t.x + (endWx - t.x) * u + nx * jitter
    const wy = t.y + (endWy - t.y) * u + ny * jitter
    const sp = worldToScreen(wx, wy, w, h, camera)
    pts.push([sp.x, sp.y])
  }
  // Jagged tectonic lightning-fissure spine running down the fault line
  drawPolyline(g, pts, '#5bc7ff', (3.5 + progress * 2.5) * sf, 0.35 + progress * 0.4)
  drawPolyline(g, pts, '#ffe28a', (1.4 + progress * 1.2) * sf, 0.65 + progress * 0.35)
}
