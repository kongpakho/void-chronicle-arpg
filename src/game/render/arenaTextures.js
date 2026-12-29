// Textured 4-zone arena floor layer (ambientCG CC0 seamless materials)
// and pooled additive particle sprite layer (Kenney Particle Pack CC0).
import { Container, Graphics, Sprite, TilingSprite, Texture, Rectangle } from 'pixi.js'
import { WORLD_BOUNDS, clamp, worldToScreen } from '../constants.js'
import { parseColor } from './draw.js'

const BASE_URL = import.meta.env.BASE_URL || '/'

export const ZONE_FLOOR_IDS = ['obsidian-rift', 'azure-fault', 'crimson-abyss', 'emerald-ruins']
export const PARTICLE_KEYS = ['flare', 'star', 'spark', 'smoke', 'ring', 'magic', 'twirl', 'scorch', 'flame', 'trace']

// Per-zone seamless floor styling: adds rich tactile stone/tile/lava/starship plating
// while keeping the central combat plateau dark & readable for telegraphs.
const FLOOR_STYLE = {
  'obsidian-rift': { tileScale: 0.42, alpha: 0.44, tint: 0xb998ff },
  'azure-fault': { tileScale: 0.48, alpha: 0.23, tint: 0x569de0 },
  'crimson-abyss': { tileScale: 0.46, alpha: 0.36, tint: 0xe66a88 },
  'emerald-ruins': { tileScale: 0.44, alpha: 0.38, tint: 0x62d9b2 },
}

// Deterministic ambient particle seeds per biome
const AMBIENT_SEEDS = Array.from({ length: 22 }, (_, i) => ({
  u: ((i * 41 + 13) % 97) / 97,
  v: ((i * 67 + 29) % 89) / 89,
  speed: 0.035 + (i % 6) * 0.011,
  drift: ((i % 7) - 3) * 0.008,
  phase: i * 1.43,
  size: 0.55 + (i % 5) * 0.22,
  spin: (i % 2 === 0 ? 1 : -1) * (0.25 + (i % 4) * 0.16),
}))

function assetUrl(rel) {
  return `${BASE_URL}textures/${rel}`
}

/**
 * Loads the 4 zone seamless floor textures + 10 Kenney particle PNGs into `store`.
 * Safe to call concurrently with sprite loading; missing files degrade gracefully.
 */
export async function loadArenaTextures(store, Assets, isDisposed) {
  const jobs = ['sanctuary', 'stations', 'frontiers'].map(key => ({ key, url: assetUrl(key + '.webp') }))
  for (const id of ZONE_FLOOR_IDS) {
    jobs.push({ key: `floor_${id}`, url: assetUrl(`floor_${id}.webp`), repeat: true })
  }
  for (const key of PARTICLE_KEYS) {
    jobs.push({ key: `pt_${key}`, url: assetUrl(`particles/${key}.png`), repeat: false })
  }
  await Promise.allSettled(
    jobs.map(async ({ key, url, repeat }) => {
      const tex = await Assets.load(url)
      if (isDisposed() || !tex) return
      if (repeat && tex.source?.style) {
        tex.source.style.addressMode = 'repeat'
      }
      store[key] = tex
      const slice = (x, y, width, height) => new Texture({ source: tex.source, frame: new Rectangle(x, y, width, height) })
      if (key === 'stations') {
        // Each building occupies a slightly different width in the painted atlas.
        const edges = [12, 470, 887, 1300, 1723, 2172]
        ;['portal', 'blacksmith', 'trainer', 'merchant', 'bounty'].forEach((id, i) => {
          store[id] = slice(edges[i], 0, edges[i + 1] - edges[i], 640)
        })
      }
      if (key === 'frontiers') {
        ;['obsidian-rift', 'azure-fault', 'emerald-ruins', 'crimson-abyss'].forEach((id, i) => {
          store[id] = slice((i % 2) * 768 + 2, Math.floor(i / 2) * 512 + 2, 764, 508)
        })
      }
    })
  )
}

function beveledArenaFlatPoly(w, h, camera, sf) {
  const padX = 1.4
  const padY = 1.7
  const tl = worldToScreen(WORLD_BOUNDS.minX - padX, WORLD_BOUNDS.minY - padY, w, h, camera)
  const tr = worldToScreen(WORLD_BOUNDS.maxX + padX, WORLD_BOUNDS.minY - padY, w, h, camera)
  const br = worldToScreen(WORLD_BOUNDS.maxX + padX, WORLD_BOUNDS.maxY + padY, w, h, camera)
  const bl = worldToScreen(WORLD_BOUNDS.minX - padX, WORLD_BOUNDS.maxY + padY, w, h, camera)
  const c = 22 * sf
  return [
    tl.x + c, tl.y,
    tr.x - c, tr.y,
    tr.x, tr.y + c,
    br.x, br.y - c,
    br.x - c, br.y,
    bl.x + c, bl.y,
    bl.x, bl.y - c,
    tl.x, tl.y + c,
  ]
}

/**
 * Renders the world-locked seamless CC0 ground texture clipped to the beveled combat plateau.
 */
export class ZoneFloorLayer {
  constructor() {
    this.container = new Container()
    this.maskG = new Graphics()
    this.landscape = new Sprite()
    this.container.addChild(this.landscape)
    this.tiling = null
    this.container.addChild(this.maskG)
    this.container.visible = false
  }

  paint(texture, w, h, camera, hub = false) {
    const art = this.landscape
    art.visible = Boolean(texture)
    if (!texture) {
      this.container.visible = false
      return false
    }
    this.container.visible = true
    if (this.tiling) this.tiling.visible = false
    art.texture = texture
    // Extend to cover the camera's full travel while keeping the floor locked to world coordinates.
    const pad = hub ? 0 : 8
    const origin = worldToScreen(-pad, -pad, w, h, camera)
    art.position.set(origin.x, origin.y)
    art.width = w * (1 + pad / 50)
    art.height = h * (1 + pad / 50)
    art.tint = hub ? 0xffffff : 0xcccce0
    return true
  }

  update(store, theme, w, h, camera, sf) {
    const tex = theme ? store[`floor_${theme.id}`] : null
    if (!tex || !w || !h) {
      this.container.visible = false
      return
    }
    if (!this.tiling) {
      this.tiling = new TilingSprite({ texture: tex, width: w, height: h })
      this.tiling.mask = this.maskG
      this.container.addChildAt(this.tiling, 0)
    } else if (this.tiling.texture !== tex) {
      this.tiling.texture = tex
    }

    this.tiling.visible = true
    const style = FLOOR_STYLE[theme.id] || FLOOR_STYLE['obsidian-rift']
    this.tiling.width = w
    this.tiling.height = h
    this.tiling.alpha = style.alpha
    this.tiling.tint = style.tint
    const ts = style.tileScale * clamp(sf, 0.72, 1.35)
    this.tiling.tileScale.set(ts, ts)

    // World-lock tiling offset to camera so the floor pans cleanly with movement
    const origin = worldToScreen(0, 0, w, h, camera)
    this.tiling.tilePosition.set(origin.x, origin.y)

    this.maskG.clear()
    this.maskG.poly(beveledArenaFlatPoly(w, h, camera, sf)).fill({ color: 0xffffff, alpha: 1 })
    this.container.visible = true
  }
}

function fxProgress(fx) {
  if (typeof fx.life === 'number' && typeof fx.maxLife === 'number' && fx.maxLife > 0) {
    return clamp(1 - fx.life / fx.maxLife, 0, 1)
  }
  if (typeof fx.t === 'number' && typeof fx.duration === 'number' && fx.duration > 0) {
    return clamp(fx.t / fx.duration, 0, 1)
  }
  if (typeof fx.age === 'number' && typeof fx.duration === 'number' && fx.duration > 0) {
    return clamp(fx.age / fx.duration, 0, 1)
  }
  return 0.5
}

/**
 * Pooled additive sprite particle layer powered by Kenney Particle Pack (CC0).
 */
export class ParticleFxLayer {
  constructor(capacity = 180) {
    this.container = new Container()
    this.pool = []
    this.used = 0
    for (let i = 0; i < capacity; i += 1) {
      const sp = new Sprite()
      sp.anchor.set(0.5)
      sp.blendMode = 'add'
      sp.visible = false
      this.container.addChild(sp)
      this.pool.push(sp)
    }
  }

  hideAll() {
    for (let i = 0; i < this.pool.length; i += 1) {
      this.pool[i].visible = false
    }
    this.used = 0
  }

  _stamp(store, key, x, y, sizePx, color, alpha, rotation = 0, scaleYRatio = 1) {
    if (this.used >= this.pool.length || alpha <= 0.01) return
    const tex = store[`pt_${key}`]
    if (!tex) return
    const sp = this.pool[this.used]
    this.used += 1
    sp.texture = tex
    sp.position.set(x, y)
    const s = sizePx / 128
    sp.scale.set(s, s * scaleYRatio)
    sp.rotation = rotation
    sp.tint = typeof color === 'number' ? color : parseColor(color)
    sp.alpha = clamp(alpha, 0, 1)
    sp.visible = true
  }

  render(store, engine, theme, w, h, camera, time, sf) {
    this.used = 0
    if (!store.pt_flare) {
      this.hideAll()
      return
    }

    const themeId = theme?.id || 'obsidian-rift'
    const cA = theme?.riftA || '#aa6bff'
    const cB = theme?.riftB || '#f08dff'
    const cC = theme?.riftC || '#57dbf0'

    // 1. Subtle central focal dais rune seal (world center 50, 50)
    const center = worldToScreen(50, 50, w, h, camera)
    const daisPulse = 0.11 + Math.sin(time * 1.4) * 0.035
    this._stamp(store, 'magic', center.x, center.y, 185 * sf, cA, daisPulse, time * 0.14, 0.52)
    this._stamp(store, 'flare', center.x, center.y, 120 * sf, cC, daisPulse * 0.65, 0, 0.56)

    // 2. Per-zone atmospheric Kenney particles
    for (let i = 0; i < AMBIENT_SEEDS.length; i += 1) {
      const s = AMBIENT_SEEDS[i]
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.9 + s.phase)
      const px = ((s.u + time * s.drift + Math.sin(time * 0.7 + s.phase) * 0.018 + 10) % 1) * w
      const py = ((s.v - time * s.speed + 10) % 1) * h

      if (themeId === 'obsidian-rift') {
        if (i % 5 === 0) {
          this._stamp(store, 'smoke', px, py, 68 * s.size * sf, cA, 0.07 + pulse * 0.05, time * s.spin)
        } else if (i % 3 === 0) {
          this._stamp(store, 'star', px, py, 16 * s.size * sf, cC, 0.16 + pulse * 0.22, time * s.spin)
        } else {
          this._stamp(store, 'flare', px, py, 22 * s.size * sf, cB, 0.11 + pulse * 0.14)
        }
      } else if (themeId === 'azure-fault') {
        if (i % 4 === 0) {
          this._stamp(store, 'spark', px, py, 20 * s.size * sf, cB, 0.15 + pulse * 0.2, time * s.spin)
        } else if (i % 3 === 0) {
          this._stamp(store, 'star', px, py, 18 * s.size * sf, cA, 0.16 + pulse * 0.22, time * s.spin)
        } else {
          this._stamp(store, 'flare', px, py, 20 * s.size * sf, cC, 0.1 + pulse * 0.13)
        }
      } else if (themeId === 'crimson-abyss') {
        if (i % 4 === 0) {
          this._stamp(store, 'flame', px, py, 26 * s.size * sf, cB, 0.16 + pulse * 0.18, s.drift * 12)
        } else if (i % 5 === 0) {
          this._stamp(store, 'smoke', px, py, 64 * s.size * sf, cA, 0.08 + pulse * 0.05, time * s.spin * 0.6)
        } else {
          this._stamp(store, 'spark', px, py, 18 * s.size * sf, '#ffd27a', 0.15 + pulse * 0.2, time * s.spin)
        }
      } else {
        // emerald-ruins
        if (i % 3 === 0) {
          this._stamp(store, 'star', px, py, 17 * s.size * sf, cA, 0.16 + pulse * 0.22, time * s.spin)
        } else if (i % 5 === 0) {
          this._stamp(store, 'ring', px, py, 22 * s.size * sf, cB, 0.09 + pulse * 0.09, time * s.spin)
        } else {
          this._stamp(store, 'flare', px, py, 22 * s.size * sf, cC, 0.11 + pulse * 0.14)
        }
      }
    }

    // 3. Shrines glowing halos
    const shrines = engine.shrines || []
    for (let i = 0; i < shrines.length; i += 1) {
      const sh = shrines[i]
      if (!sh || sh.used) continue
      const sp = worldToScreen(sh.x, sh.y, w, h, camera)
      const col = sh.color || (sh.kind === 'heal' ? '#64f2aa' : sh.kind === 'bomb' ? '#c878ff' : '#ff7056')
      const p = 0.78 + Math.sin(time * 3.1 + i) * 0.22
      this._stamp(store, 'magic', sp.x, sp.y + 4 * sf, 68 * sf, col, 0.24 * p, time * 0.7, 0.56)
      this._stamp(store, 'flare', sp.x, sp.y - 10 * sf, 52 * sf * p, col, 0.28 * p)
    }

    // 4. Zone hazards atmospheric accents
    const hazards = engine.hazards || []
    for (let i = 0; i < hazards.length; i += 1) {
      const hz = hazards[i]
      if (!hz) continue
      const hp = worldToScreen(hz.x ?? 50, hz.y ?? 50, w, h, camera)
      if (hz.kind === 'spore_pool') {
        const rx = ((hz.radius || 10) / 100) * w * 2.1
        this._stamp(store, 'smoke', hp.x, hp.y, rx, '#c27cff', 0.14 + Math.sin(time * 2 + i) * 0.04, time * 0.25 + i, 0.55)
      } else if (hz.kind === 'lava_vent' && (hz.state === 'warn' || hz.state === 'active' || hz.state === 'erupt')) {
        const hot = hz.state === 'warn' ? 0.28 : 0.58
        this._stamp(store, 'flame', hp.x, hp.y - 6 * sf, 66 * sf, '#ff8e52', hot, Math.sin(time * 8 + i) * 0.18)
        this._stamp(store, 'scorch', hp.x, hp.y, 76 * sf, '#ff4d6d', hot * 0.75, time * 1.4, 0.58)
      } else if (hz.kind === 'wreck_pod' && hz.state === 'armed') {
        const blink = 0.5 + 0.5 * Math.sin(time * 14)
        this._stamp(store, 'spark', hp.x, hp.y - 6 * sf, 48 * sf, '#ffd670', 0.35 + blink * 0.35, time * 3)
      }
    }

    // 5. Projectiles flare cores
    const projectiles = engine.projectiles || []
    for (let i = 0; i < projectiles.length && i < 28; i += 1) {
      const pr = projectiles[i]
      if (!pr) continue
      const pp = worldToScreen(pr.x, pr.y, w, h, camera)
      const col = pr.color || '#7deeff'
      const sz = (pr.radius || 6) * 4.2 * sf
      this._stamp(store, 'flare', pp.x, pp.y, sz, col, 0.42)
      if (typeof pr.vx === 'number' && typeof pr.vy === 'number' && (pr.vx !== 0 || pr.vy !== 0)) {
        const ang = Math.atan2(pr.vy, pr.vx)
        this._stamp(store, 'trace', pp.x - Math.cos(ang) * sz * 0.22, pp.y - Math.sin(ang) * sz * 0.22, sz * 1.1, col, 0.32, ang + Math.PI * 0.5)
      }
    }

    // 6. Combat VFX particle amplification (explosions, novas, slashes, meteors, pillars, heals)
    const vfxList = engine.vfx || []
    for (let i = 0; i < vfxList.length && i < 36; i += 1) {
      const fx = vfxList[i]
      if (!fx) continue
      const kind = fx.type || fx.kind || ''
      const prog = fxProgress(fx)
      const fade = Math.sin(prog * Math.PI)
      if (fade <= 0.02) continue
      const col = fx.color || '#b88aff'
      const x = typeof fx.x === 'number' ? fx.x : fx.x1
      const y = typeof fx.y === 'number' ? fx.y : fx.y1
      if (typeof x !== 'number' || typeof y !== 'number') continue
      const p = worldToScreen(x, y, w, h, camera)

      if (kind === 'shockwave' || kind === 'ring' || kind === 'nova' || kind === 'burst' || kind === 'guard_burst' || kind === 'aftershock') {
        const rPx = ((fx.radius || 16) / 100) * w * (0.55 + prog * 1.35)
        this._stamp(store, 'ring', p.x, p.y, rPx, col, fade * 0.48, prog * 1.8, 0.58)
        this._stamp(store, 'scorch', p.x, p.y, rPx * 0.65, col, fade * 0.36, -prog * 2.2, 0.62)
      } else if (kind === 'meteor' || kind === 'pillar' || kind === 'skybeam' || kind === 'starfall' || kind === 'ultPillar') {
        const rPx = 110 * sf * (0.65 + prog * 0.7)
        this._stamp(store, 'flare', p.x, p.y, rPx * 1.15, col, fade * 0.55)
        this._stamp(store, 'spark', p.x, p.y - 12 * sf, rPx * 0.9, '#fff2c2', fade * 0.5, prog * 3.5)
        this._stamp(store, 'ring', p.x, p.y, rPx * 1.1, col, fade * 0.42, prog * 2, 0.54)
      } else if (kind === 'slash' || kind === 'crescent' || kind === 'whirl' || kind === 'whirlwind_slash') {
        const rPx = ((fx.radius || 13) / 100) * w * 1.45
        this._stamp(store, 'twirl', p.x, p.y - 10 * sf, rPx, col, fade * 0.44, (fx.angle ?? 0) + prog * 2.4, 0.72)
      } else if (kind === 'heal' || kind === 'sanctuary' || kind === 'support_share') {
        this._stamp(store, 'star', p.x, p.y - (10 + prog * 28) * sf, 44 * sf, '#8cf5c8', fade * 0.55, prog * 2)
        this._stamp(store, 'magic', p.x, p.y, 92 * sf, '#71e0a0', fade * 0.32, prog * 1.6, 0.55)
      } else if (kind === 'shield' || kind === 'parry_success' || kind === 'charge_release' || kind === 'dash_cancel') {
        this._stamp(store, 'spark', p.x, p.y - 12 * sf, 76 * sf * (0.7 + prog * 0.5), col, fade * 0.52, prog * 2.6)
        this._stamp(store, 'ring', p.x, p.y - 8 * sf, 84 * sf * (0.6 + prog * 0.65), col, fade * 0.38, -prog * 1.5)
      } else if (kind === 'summon') {
        this._stamp(store, 'magic', p.x, p.y, 95 * sf, col, fade * 0.45, prog * 2.4, 0.56)
      }
    }

    // Hide unused pooled sprites
    for (let i = this.used; i < this.pool.length; i += 1) {
      this.pool[i].visible = false
    }
  }
}
