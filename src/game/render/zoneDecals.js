// Ground decorations for the open middle of the combat arena (drawn under telegraphs, hazards
// and actors). Each zone theme has its own set: obsidian crystal veins, azure flagstones and
// rubble, crimson lava-crust cracks and basalt, emerald hull plating and cables.
//
// Built once per (theme, zone, wave, size) into a Container laid out for camera (50, 50);
// every frame only shifts the container with the camera (worldToScreen is linear) and pulses
// the additive glow child, so the cost is independent of decal count.
//
// Decals stay dim and neutral on purpose: bright saturated shapes on the ground read as
// attack warnings or field hazards.

import { Container, Graphics } from 'pixi.js'
import { WORLD_BOUNDS, worldToScreen } from '../constants.js'

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashStr(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const CAM0 = { x: 50, y: 50 }

// Spread `n` points over the arena floor, keeping `minDist` (world units) apart and out of the
// very centre ring where the spawn dais and hub glow sit.
function scatter(rand, n, minDist, taken) {
  const out = []
  const x0 = WORLD_BOUNDS.minX + 5
  const x1 = WORLD_BOUNDS.maxX - 5
  const y0 = WORLD_BOUNDS.minY + 5
  const y1 = WORLD_BOUNDS.maxY - 5
  for (let tries = 0; out.length < n && tries < n * 40; tries += 1) {
    const x = x0 + rand() * (x1 - x0)
    const y = y0 + rand() * (y1 - y0)
    if (Math.hypot(x - 50, y - 50) < 7) continue
    if (taken.some((p) => Math.hypot(p.x - x, p.y - y) < minDist)) continue
    const p = { x, y }
    taken.push(p)
    out.push(p)
  }
  return out
}

// ---------------------------------------------------------------- shape helpers
function jaggedPoly(rand, cx, cy, rx, ry, points = 7, jitter = 0.32) {
  const pts = []
  const rot = rand() * Math.PI * 2
  for (let i = 0; i < points; i += 1) {
    const a = rot + (i / points) * Math.PI * 2
    const r = 1 - jitter / 2 + rand() * jitter
    pts.push(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r)
  }
  return pts
}

function rock(g, rand, x, y, r, base, light) {
  g.ellipse(x + r * 0.15, y + r * 0.45, r * 1.1, r * 0.5).fill({ color: 0x000000, alpha: 0.32 })
  const body = jaggedPoly(rand, x, y, r, r * 0.78, 6 + Math.floor(rand() * 3), 0.38)
  g.poly(body).fill({ color: base, alpha: 0.95 })
  const top = jaggedPoly(rand, x - r * 0.18, y - r * 0.22, r * 0.55, r * 0.38, 5, 0.3)
  g.poly(top).fill({ color: light, alpha: 0.55 })
  g.poly(body).stroke({ width: 1, color: 0x000000, alpha: 0.45 })
}

// Branching crack: returns the polyline points so glow can trace the same path.
function crackPath(rand, x, y, len, angle, segs = 6) {
  const pts = [[x, y]]
  let cx = x
  let cy = y
  let a = angle
  for (let i = 0; i < segs; i += 1) {
    a += (rand() - 0.5) * 0.9
    const step = (len / segs) * (0.7 + rand() * 0.6)
    cx += Math.cos(a) * step
    cy += Math.sin(a) * step * 0.62
    pts.push([cx, cy])
  }
  return pts
}

function strokePath(g, pts, width, color, alpha) {
  g.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1])
  g.stroke({ width, color, alpha, cap: 'round', join: 'round' })
}

function crackNetwork(g, glow, rand, x, y, len, sf, dark, glowColor, glowWidth) {
  const main = crackPath(rand, x, y, len, rand() * Math.PI * 2, 7)
  const branches = [main]
  for (let b = 0; b < 3; b += 1) {
    const from = main[1 + Math.floor(rand() * (main.length - 2))]
    branches.push(crackPath(rand, from[0], from[1], len * (0.3 + rand() * 0.3), rand() * Math.PI * 2, 4))
  }
  for (const p of branches) strokePath(g, p, 3.2 * sf, dark, 0.8)
  if (glow && glowColor != null) {
    for (const p of branches) strokePath(glow, p, glowWidth * sf, glowColor, 0.55)
  }
  for (const p of branches) strokePath(g, p, 1.1 * sf, 0x000000, 0.7)
}

function blotch(g, rand, x, y, rx, ry, color, alpha) {
  for (let i = 0; i < 4; i += 1) {
    g.ellipse(x + (rand() - 0.5) * rx * 0.6, y + (rand() - 0.5) * ry * 0.6, rx * (0.55 + rand() * 0.5), ry * (0.55 + rand() * 0.5)).fill({
      color,
      alpha: alpha * (0.5 + rand() * 0.5),
    })
  }
}

// ---------------------------------------------------------------- zone sets
function obsidianDecals(g, glow, rand, at, sf, taken) {
  for (const p of scatter(rand, 3, 14, taken)) {
    const s = at(p)
    blotch(g, rand, s.x, s.y, 46 * sf, 22 * sf, 0x05040d, 0.45)
  }
  for (const p of scatter(rand, 4, 12, taken)) {
    const s = at(p)
    crackNetwork(g, glow, rand, s.x, s.y, 90 * sf, sf, 0x0a0716, rand() < 0.5 ? 0xa86bff : 0x57dbf0, 2.2)
  }
  for (const p of scatter(rand, 8, 7, taken)) {
    const s = at(p)
    // embedded crystal shards
    const n = 2 + Math.floor(rand() * 3)
    g.ellipse(s.x, s.y + 3 * sf, 13 * sf, 5 * sf).fill({ color: 0x000000, alpha: 0.35 })
    for (let k = 0; k < n; k += 1) {
      const ox = (k - n / 2) * 6 * sf + rand() * 3 * sf
      const hgt = (9 + rand() * 12) * sf
      const wid = (3 + rand() * 2.5) * sf
      const lean = (rand() - 0.5) * 6 * sf
      const tip = [s.x + ox + lean, s.y - hgt]
      g.poly([s.x + ox - wid, s.y, tip[0], tip[1], s.x + ox + wid, s.y]).fill({ color: 0x5a36a8, alpha: 0.95 })
      g.poly([s.x + ox, s.y, tip[0], tip[1], s.x + ox + wid, s.y]).fill({ color: 0xa88cff, alpha: 0.6 })
      glow.circle(tip[0], tip[1] + 2 * sf, 4 * sf).fill({ color: k % 2 ? 0x57dbf0 : 0xb47cff, alpha: 0.45 })
    }
  }
  for (const p of scatter(rand, 14, 4, taken)) {
    const s = at(p)
    rock(g, rand, s.x, s.y, (3 + rand() * 5) * sf, 0x241c42, 0x5a4a94)
  }
}

function azureDecals(g, glow, rand, at, sf, taken) {
  for (const p of scatter(rand, 2, 18, taken)) {
    const s = at(p)
    blotch(g, rand, s.x, s.y, 60 * sf, 24 * sf, 0xbfd3e6, 0.05)
  }
  for (const p of scatter(rand, 5, 13, taken)) {
    const s = at(p)
    // broken flagstone patch with an engraved rune circle on the biggest slab
    const cols = 3
    const rows = 2
    const tw = 26 * sf
    const th = 15 * sf
    const ox = s.x - (cols * tw) / 2
    const oy = s.y - (rows * th) / 2
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (rand() < 0.22) continue
        const x = ox + c * tw + (r % 2) * tw * 0.5 + (rand() - 0.5) * 2 * sf
        const y = oy + r * th + (rand() - 0.5) * 2 * sf
        const sk = (rand() - 0.5) * 3 * sf
        const quad = [x + 1.5 * sf, y + 1.5 * sf, x + tw - 1.5 * sf + sk, y + 1.5 * sf, x + tw - 1.5 * sf, y + th - 1.5 * sf, x + 1.5 * sf - sk, y + th - 1.5 * sf]
        g.poly(quad).fill({ color: 0x1c2a40, alpha: 0.88 })
        g.poly(quad).stroke({ width: 1.2 * sf, color: 0x070b14, alpha: 0.9 })
        g.moveTo(quad[0], quad[1]).lineTo(quad[2], quad[3]).stroke({ width: 1 * sf, color: 0x6d8fb8, alpha: 0.35 })
      }
    }
    glow.ellipse(s.x, s.y, 15 * sf, 8 * sf).stroke({ width: 1.3 * sf, color: 0xf2c86b, alpha: 0.5 })
    glow.ellipse(s.x, s.y, 9 * sf, 4.8 * sf).stroke({ width: 1 * sf, color: 0x5bc7ff, alpha: 0.45 })
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2
      glow.circle(s.x + Math.cos(a) * 15 * sf, s.y + Math.sin(a) * 8 * sf, 1.4 * sf).fill({ color: 0xffe2a0, alpha: 0.6 })
    }
  }
  for (const p of scatter(rand, 2, 16, taken)) {
    const s = at(p)
    crackNetwork(g, glow, rand, s.x, s.y, 110 * sf, sf, 0x0a1220, 0xf2c86b, 1.6)
  }
  for (const p of scatter(rand, 9, 5, taken)) {
    const s = at(p)
    // pillar rubble: squared chunks
    const r = (4 + rand() * 5) * sf
    g.ellipse(s.x + r * 0.2, s.y + r * 0.5, r * 1.2, r * 0.45).fill({ color: 0x000000, alpha: 0.3 })
    const w2 = r * (0.9 + rand() * 0.4)
    const h2 = r * 0.7
    g.poly([s.x - w2, s.y, s.x + w2, s.y - r * 0.2, s.x + w2 * 0.9, s.y + h2 * 0.6, s.x - w2 * 0.9, s.y + h2 * 0.7]).fill({ color: 0x25344d, alpha: 0.95 })
    g.poly([s.x - w2, s.y, s.x + w2, s.y - r * 0.2, s.x + w2 * 0.8, s.y - h2, s.x - w2 * 0.85, s.y - h2 * 0.8]).fill({ color: 0x4a6385, alpha: 0.9 })
  }
}

function crimsonDecals(g, glow, rand, at, sf, taken) {
  for (const p of scatter(rand, 4, 12, taken)) {
    const s = at(p)
    // scorch / ash patch
    blotch(g, rand, s.x, s.y, 40 * sf, 18 * sf, 0x080204, 0.55)
    blotch(g, rand, s.x, s.y, 26 * sf, 11 * sf, 0x3a2a2a, 0.12)
  }
  for (const p of scatter(rand, 4, 13, taken)) {
    const s = at(p)
    crackNetwork(g, glow, rand, s.x, s.y, 100 * sf, sf, 0x1a0505, 0xff7a3a, 3.2)
  }
  for (const p of scatter(rand, 8, 6, taken)) {
    const s = at(p)
    // basalt column tops: hexagons
    const n = 1 + Math.floor(rand() * 3)
    for (let k = 0; k < n; k += 1) {
      const r = (5 + rand() * 4) * sf
      const cx = s.x + (k - n / 2) * r * 1.6
      const cy = s.y + (rand() - 0.5) * r
      g.ellipse(cx + r * 0.1, cy + r * 0.55, r * 1.1, r * 0.4).fill({ color: 0x000000, alpha: 0.3 })
      const hex = []
      for (let i = 0; i < 6; i += 1) {
        const a = Math.PI / 6 + (i / 6) * Math.PI * 2
        hex.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.62)
      }
      g.poly(hex).fill({ color: 0x241417, alpha: 0.95 })
      g.poly(hex).stroke({ width: 1 * sf, color: 0x5c3534, alpha: 0.8 })
    }
  }
  for (const p of scatter(rand, 14, 3, taken)) {
    const s = at(p)
    glow.circle(s.x, s.y, (0.9 + rand() * 1.4) * sf).fill({ color: rand() < 0.5 ? 0xff9c6e : 0xff5d4a, alpha: 0.7 })
  }
}

function emeraldDecals(g, glow, rand, at, sf, taken) {
  for (const p of scatter(rand, 3, 14, taken)) {
    const s = at(p)
    blotch(g, rand, s.x, s.y, 34 * sf, 15 * sf, 0x020605, 0.55)
  }
  for (const p of scatter(rand, 6, 10, taken)) {
    const s = at(p)
    // loose hull plate with rivets and a bent corner
    const w2 = (18 + rand() * 12) * sf
    const h2 = (10 + rand() * 6) * sf
    const sk = (rand() - 0.5) * 8 * sf
    const quad = [s.x - w2, s.y - h2 + sk * 0.3, s.x + w2, s.y - h2, s.x + w2 + sk, s.y + h2, s.x - w2 + 3 * sf, s.y + h2 + sk * 0.2]
    g.poly(quad.map((v, i) => v + (i % 2 ? 3 * sf : 2 * sf))).fill({ color: 0x000000, alpha: 0.35 })
    g.poly(quad).fill({ color: 0x1b2b2b, alpha: 0.95 })
    g.poly(quad).stroke({ width: 1.2 * sf, color: 0x4f7a72, alpha: 0.6 })
    g.moveTo(quad[0], quad[1] + 3 * sf).lineTo(quad[2], quad[3] + 3 * sf).stroke({ width: 1 * sf, color: 0x0a1212, alpha: 0.8 })
    for (const [rx, ry] of [[-0.8, -0.65], [0.8, -0.7], [0.8, 0.7], [-0.75, 0.7]]) {
      g.circle(s.x + rx * w2, s.y + ry * h2, 1.3 * sf).fill({ color: 0x89b3a8, alpha: 0.8 })
    }
    if (rand() < 0.5) {
      // hazard stripes along one edge
      for (let k = 0; k < 5; k += 1) {
        const x = s.x - w2 * 0.8 + k * w2 * 0.32
        g.poly([x, s.y + h2 * 0.55, x + w2 * 0.14, s.y + h2 * 0.55, x + w2 * 0.06, s.y + h2 * 0.9, x - w2 * 0.08, s.y + h2 * 0.9]).fill({ color: 0xe8d074, alpha: 0.5 })
      }
    }
    glow.circle(s.x + w2 * 0.55, s.y - h2 * 0.2, 1.8 * sf).fill({ color: rand() < 0.5 ? 0x56e8a6 : 0xf0ce73, alpha: 0.8 })
  }
  for (const p of scatter(rand, 4, 13, taken)) {
    const s = at(p)
    // cable run: thick dark curve with a thin emissive core
    const a = rand() * Math.PI * 2
    const len = (60 + rand() * 50) * sf
    const ex = s.x + Math.cos(a) * len
    const ey = s.y + Math.sin(a) * len * 0.6
    const mx = (s.x + ex) / 2 + (rand() - 0.5) * 40 * sf
    const my = (s.y + ey) / 2 + (rand() - 0.5) * 24 * sf
    g.moveTo(s.x, s.y + 2 * sf).quadraticCurveTo(mx, my + 2 * sf, ex, ey + 2 * sf).stroke({ width: 5 * sf, color: 0x000000, alpha: 0.35 })
    g.moveTo(s.x, s.y).quadraticCurveTo(mx, my, ex, ey).stroke({ width: 4 * sf, color: 0x22302e, alpha: 0.95 })
    glow.moveTo(s.x, s.y).quadraticCurveTo(mx, my, ex, ey).stroke({ width: 1.2 * sf, color: 0x56e8a6, alpha: 0.6 })
  }
  for (const p of scatter(rand, 10, 4, taken)) {
    const s = at(p)
    // bolts and small debris
    const r = (2 + rand() * 3) * sf
    g.poly(jaggedPoly(rand, s.x, s.y, r * 1.4, r, 5, 0.5)).fill({ color: 0x2c3b39, alpha: 0.9 })
  }
}

const DECAL_SETS = {
  'obsidian-rift': obsidianDecals,
  'azure-fault': azureDecals,
  'crimson-abyss': crimsonDecals,
  'emerald-ruins': emeraldDecals,
}

export class ZoneDecalLayer {
  constructor() {
    this.container = new Container()
    this.base = new Graphics()
    this.glow = new Graphics()
    this.glow.blendMode = 'add'
    this.container.addChild(this.base, this.glow)
    this.container.visible = false
    this.key = ''
    this.builtAt = 0
  }

  hide() {
    this.container.visible = false
  }

  // Rebuild when the layout key changes; otherwise only follow the camera.
  update(engine, theme, w, h, sf, time) {
    const draw = theme && DECAL_SETS[theme.id]
    if (!draw || !w || !h || engine.scene !== 'combat') {
      this.container.visible = false
      return
    }
    // New layout each wave (hazards are re-laid each wave too); tower floors and trials use their id
    const section = engine.stageModeId === 'explore' ? `w${engine.wave || 1}` : `${engine.stageModeId}:${engine.towerFloor || ''}`
    const key = `${theme.id}|${engine.activeZoneId || ''}|${section}|${Math.round(w)}x${Math.round(h)}`
    if (key !== this.key) {
      this.key = key
      this.builtAt = time
      this.base.clear()
      this.glow.clear()
      const rand = mulberry32(hashStr(key.split('|').slice(0, 3).join('|')))
      const at = (p) => worldToScreen(p.x, p.y, w, h, CAM0)
      // decal sizes are tuned for a 760 px arena; never let them shrink below readable size
      draw(this.base, this.glow, rand, at, Math.max(0.9, sf * 1.4), [])
    }
    if (time < this.builtAt) this.builtAt = time // engine clock restarted (new scene)
    const cam = engine.camera || CAM0
    this.container.position.set(((50 - cam.x) / 100) * w, ((50 - cam.y) / 100) * h)
    const fadeIn = Math.min(1, Math.max(0, (time - this.builtAt) / 0.8))
    this.container.alpha = fadeIn
    this.glow.alpha = 0.7 + Math.sin(time * 1.7) * 0.3
    this.container.visible = true
  }
}
