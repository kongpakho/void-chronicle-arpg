// Real-time 60fps EffekseerForWebGL (MIT) overlay playing 100% CC0 official effects
// matched 1-to-1 to every skill and elemental reaction description in Void Chronicle.
import { clamp, worldToScreen } from '../constants.js'
import { followHeroAnchor, isNum, meteorPhase } from './skillFx.js'

const BASE_URL = import.meta.env.BASE_URL || '/'

let runtimePromise = null

function loadEffekseerRuntime() {
  if (runtimePromise) return runtimePromise
  runtimePromise = new Promise((resolve, reject) => {
    const initWasm = () => {
      const efk = window.effekseer
      if (!efk) {
        reject(new Error('window.effekseer missing after script load'))
        return
      }
      efk.initRuntime(
        `${BASE_URL}effekseer/effekseer.wasm`,
        () => resolve(efk),
        (err) => reject(err || new Error('effekseer.wasm init failed'))
      )
    }

    if (window.effekseer) {
      initWasm()
      return
    }
    const script = document.createElement('script')
    script.src = `${BASE_URL}effekseer/effekseer.min.js`
    script.async = true
    script.onload = initWasm
    script.onerror = () => reject(new Error('Failed to load effekseer.min.js'))
    document.head.appendChild(script)
  })
  return runtimePromise
}

// Per-skill 3D orientation, scale, speed & camera-tilt calibration.
// `scale` is in px per Effekseer unit (multiplied by `sf`); `rx` tilts 3D ground rings/pillars
// toward our 2.5D top-down isometric view (~0.48..0.62 rad = 28°..36°).
const EFFECT_PRESETS = {
  // Active Skills (16)
  slash:            { scale: 12, rx: 0.42, speed: 1.6,  offsetY: -16, alignAngle: true, followHero: true },
  nova:             { scale: 14, rx: 0.52, speed: 1.4,  offsetY: -8 },
  shield:           { scale: 13, rx: 0.42, speed: 1.25, offsetY: -18, followHero: true },
  heal:             { scale: 11, rx: 0.5,  speed: 1.4,  offsetY: -8,  followHero: true },
  summon:           { scale: 10, rx: 0.55, speed: 1.45, offsetY: 0 },
  rift_pierce:      { scale: 13, rx: 0.35, speed: 1.6,  offsetY: -14, alignAngle: true },
  whirl:            { scale: 12, rx: 0.55, speed: 1.4,  offsetY: -12, followHero: true },
  meteor:           { scale: 16, rx: 0.48, speed: 1.35, offsetY: -6 },
  arc_chain:        { scale: 11, rx: 0.42, speed: 1.65, offsetY: -12 },
  thunder_field:    { scale: 12, rx: 0.48, speed: 1.4,  offsetY: 0 },
  parry_success:    { scale: 13, rx: 0.45, speed: 1.5,  offsetY: -16, followHero: true },
  decoy:            { scale: 12, rx: 0.5,  speed: 1.35, offsetY: -6 },
  blade_orbit:      { scale: 10, rx: 0.58, speed: 1.4,  offsetY: -14, followHero: true },
  gravity_well:     { scale: 13, rx: 0.58, speed: 1.15, offsetY: 0 },
  sanctuary:        { scale: 14, rx: 0.62, speed: 1.0,  offsetY: 2 },
  blood_fury:       { scale: 12, rx: 0.45, speed: 1.35, offsetY: -14, followHero: true },

  // Extra Skills (2) + Combat Attacks
  dash:             { scale: 10, rx: 0.38, speed: 1.8,  offsetY: -14 },
  ult:              { scale: 15, rx: 0.45, speed: 1.4,  offsetY: 0 },
  claw:             { scale: 10, rx: 0.35, speed: 1.65, offsetY: -18, alignAngle: true },
  impact:           { scale: 8,  rx: 0.25, speed: 1.65, offsetY: -14 },
  beam:             { scale: 12, rx: 0.25, speed: 1.55, offsetY: -14, alignAngle: true },

  // Elemental Reactions (4)
  reaction_shatter:  { scale: 13, rx: 0.48, speed: 1.5,  offsetY: -10 },
  reaction_detonate: { scale: 14, rx: 0.46, speed: 1.45, offsetY: -10 },
  reaction_overload: { scale: 13, rx: 0.48, speed: 1.5,  offsetY: -10 },
  reaction_melt:     { scale: 13, rx: 0.48, speed: 1.45, offsetY: -10 },
}

const VIEW_MATRIX = new Float32Array([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, -500, 1,
])

function makeOrthoMatrix(w, h) {
  const near = 1
  const far = 1000
  return new Float32Array([
    2 / Math.max(1, w), 0, 0, 0,
    0, 2 / Math.max(1, h), 0, 0,
    0, 0, -2 / (far - near), 0,
    0, 0, -(far + near) / (far - near), 1,
  ])
}

function getFxProgress(fx) {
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
 * Transparent WebGL canvas overlay running EffekseerForWebGL 1.70e at 60fps
 * directly above PixiArena without interfering with Pixi's WebGL state.
 */
export class EffekseerOverlay {
  constructor(hostEl) {
    this.hostEl = hostEl
    this.disposed = false
    this.ready = false
    this.context = null
    this.gl = null
    this.effects = {}
    this.seenVfx = new WeakSet()
    this.meteorImpacted = new WeakSet()
    this.seenZones = new WeakSet()
    this.seenDecoys = new WeakSet()
    this.activeHandles = []
    this._prevBloodFury = 0
    this._prevOrbitCount = 0
    this._prevDashTimer = 0
    this._lastWidth = 0
    this._lastHeight = 0

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'arena-effekseer-canvas'
    this.canvas.style.position = 'absolute'
    this.canvas.style.inset = '0'
    this.canvas.style.width = '100%'
    this.canvas.style.height = '100%'
    this.canvas.style.pointerEvents = 'none'
    this.canvas.style.display = 'block'
    // Composite against an opaque black WebGL buffer with CSS `screen` blend so
    // black-background Effekseer emitters (e.g. Dark2, Fire7) never show dark bounding boxes.
    this.canvas.style.mixBlendMode = 'screen'
    this.canvas.style.opacity = '0.92'
    this.canvas.setAttribute('aria-hidden', 'true')
    this._enabled = true
    this._onContextLost = (e) => {
      e.preventDefault()
      this.ready = false
    }
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false)
    hostEl.appendChild(this.canvas)

    this._init().catch((err) => {
      console.warn('[EffekseerOverlay] disabled (fallback to Pixi VFX):', err)
    })
  }

  async _init() {
    const efk = await loadEffekseerRuntime()
    if (this.disposed) return

    const gl =
      this.canvas.getContext('webgl2', { alpha: false, antialias: true }) ||
      this.canvas.getContext('webgl', { alpha: false, antialias: true })
    if (!gl) return
    this.gl = gl

    const ctx = efk.createContext()
    ctx.init(gl)
    this.context = ctx
    this.ready = true

    // Load manifest & register all 25 CC0 effects
    const res = await fetch(`${BASE_URL}vfx/manifest.json`, { cache: 'no-cache' })
    if (!res.ok || this.disposed) return
    const manifest = await res.json()
    if (!manifest || typeof manifest !== 'object' || this.disposed) return

    for (const [key, entry] of Object.entries(manifest)) {
      if (!entry?.path) continue
      const url = `${BASE_URL}vfx/${entry.path}`
      const effect = ctx.loadEffect(
        url,
        1.0,
        () => {},
        (msg, u) => {
          console.warn(`[EffekseerOverlay] failed to load ${key} (${u}):`, msg)
        }
      )
      this.effects[key] = effect
    }
  }

  setEnabled(enabled) {
    const next = Boolean(enabled)
    if (this._enabled === next) return
    this._enabled = next
    this.canvas.style.display = next ? 'block' : 'none'
    if (!next && this.activeHandles.length > 0) {
      this.clearAll()
    }
  }

  clearAll() {
    if (this.context) {
      this.context.stopAll()
    }
    this.activeHandles.length = 0
    if (this.gl) {
      this.gl.clearColor(0, 0, 0, 1)
      this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT)
    }
  }

  _spawn(key, wx, wy, w, h, camera, sf, opts = {}) {
    if (!this.ready || !this.context) return null
    const effect = this.effects[key]
    if (!effect || !effect.isLoaded) return null
    if (this.activeHandles.length >= 44) return null

    const preset = EFFECT_PRESETS[key] || { scale: 15, rx: 0.45, speed: 1.35, offsetY: -10 }
    const p = worldToScreen(wx, wy, w, h, camera)
    const sx = p.x - w * 0.5
    const sy = h * 0.5 - (p.y + (preset.offsetY || 0) * sf)

    const handle = this.context.play(effect, sx, sy, 0)
    if (!handle) return null

    const scaleMult = opts.scaleMult ?? 1
    const sc = preset.scale * sf * scaleMult
    handle.setScale(sc, sc, sc)
    handle.setSpeed(opts.speed ?? preset.speed ?? 1.3)

    const rx = opts.rx ?? preset.rx ?? 0.45
    const ry = opts.ry ?? 0
    const rz = preset.alignAngle && isNum(opts.angle) ? -opts.angle : (opts.rz ?? 0)
    handle.setRotation(rx, ry, rz)

    this.activeHandles.push({
      handle,
      wx,
      wy,
      offsetY: preset.offsetY || 0,
      followHero: Boolean(opts.followHero ?? preset.followHero),
    })
    return handle
  }

  _mapVfxKind(fx) {
    const kind = fx.type || fx.kind || ''
    if (kind === 'reaction') return `reaction_${fx.reaction || 'detonate'}`
    if (kind === 'slash' || kind === 'crescent') return 'slash'
    if (kind === 'whirlwind_slash') return 'whirl'
    if (kind === 'nova' || kind === 'shockwave' || kind === 'ring') return 'nova'
    if (kind === 'burst' || kind === 'aftershock' || kind === 'guard_burst') return 'reaction_detonate'
    if (kind === 'shield') return 'shield'
    if (kind === 'heal' || kind === 'support_share') return 'heal'
    if (kind === 'summon') return 'summon'
    if (kind === 'pierce') return 'rift_pierce'
    if (kind === 'whirl') return 'whirl'
    if (kind === 'lightning') return 'arc_chain'
    if (kind === 'parry_success' || kind === 'charge_release') return 'parry_success'
    if (kind === 'dash_cancel') return 'dash'
    if (kind === 'pillar' || kind === 'skybeam' || kind === 'starfall' || kind === 'ultPillar') return 'ult'
    if (kind === 'claw') return 'claw'
    if (kind === 'impact' || kind === 'hit') return 'impact'
    if (kind === 'beam' || kind === 'laser' || kind === 'bolt') return 'beam'
    return null
  }

  render(engine, width, height, dt) {
    if (!this.ready || !this.context || !this.gl || !width || !height) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const pw = Math.max(1, Math.round(width * dpr))
    const ph = Math.max(1, Math.round(height * dpr))
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw
      this.canvas.height = ph
    }

    const gl = this.gl
    gl.viewport(0, 0, pw, ph)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    if (engine.scene === 'hub') {
      if (this.activeHandles.length > 0) this.clearAll()
      return
    }

    const camera = engine.camera || { x: 50, y: 50 }
    const sf = clamp(Math.min(width, height) / 760, 0.65, 1.3)
    const hero = engine.hero

    // 1. Trigger Effekseer effects for new engine.vfx entries
    const vfxList = engine.vfx || []
    for (let i = 0; i < vfxList.length; i += 1) {
      const fx = vfxList[i]
      if (!fx) continue
      const kind = fx.type || fx.kind || ''

      // Meteor fires when landing impact starts
      if (kind === 'meteor') {
        if (!this.meteorImpacted.has(fx)) {
          const phs = meteorPhase(fx, getFxProgress(fx))
          if (phs.impact > 0 && isNum(fx.x) && isNum(fx.y)) {
            this.meteorImpacted.add(fx)
            this._spawn('meteor', fx.x, fx.y, width, height, camera, sf, {
              scaleMult: clamp((fx.radius || 14) / 14, 0.85, 1.5),
            })
          }
        }
        continue
      }

      if (this.seenVfx.has(fx)) continue
      this.seenVfx.add(fx)

      const key = this._mapVfxKind(fx)
      if (!key) continue

      // Lightning / beam / pierce coordinate resolution
      if (kind === 'lightning') {
        if (Array.isArray(fx.points) && fx.points.length >= 2) {
          const last = fx.points[fx.points.length - 1]
          this._spawn('arc_chain', last.x, last.y, width, height, camera, sf, { scaleMult: 0.9 })
        } else {
          const tx = fx.to?.x ?? fx.x2 ?? fx.x
          const ty = fx.to?.y ?? fx.y2 ?? fx.y
          if (isNum(tx) && isNum(ty)) {
            this._spawn('arc_chain', tx, ty, width, height, camera, sf, { scaleMult: 0.95 })
          }
        }
        continue
      }

      if (kind === 'pierce' || kind === 'beam' || kind === 'laser' || kind === 'bolt') {
        const x1 = fx.from?.x ?? fx.x1 ?? fx.fromX ?? fx.x
        const y1 = fx.from?.y ?? fx.y1 ?? fx.fromY ?? fx.y
        const x2 = fx.to?.x ?? fx.x2 ?? fx.x
        const y2 = fx.to?.y ?? fx.y2 ?? fx.y
        if (isNum(x1) && isNum(y1) && isNum(x2) && isNum(y2)) {
          const mx = (x1 + x2) * 0.5
          const my = (y1 + y2) * 0.5
          const ang = Math.atan2(y2 - y1, x2 - x1)
          this._spawn(key, mx, my, width, height, camera, sf, { angle: ang })
        }
        continue
      }

      if (kind === 'whirl') {
        const an = followHeroAnchor(fx, hero, 'whirlTimer')
        if (an.active) {
          this._spawn('whirl', an.x, an.y, width, height, camera, sf, {
            scaleMult: clamp((fx.radius || 10) / 10, 0.85, 1.4),
            followHero: true,
          })
        }
        continue
      }

      const wx = isNum(fx.x) ? fx.x : fx.x1
      const wy = isNum(fx.y) ? fx.y : fx.y1
      if (!isNum(wx) || !isNum(wy)) continue

      const scaleMult = isNum(fx.radius) && fx.radius > 0 ? clamp(fx.radius / 14, 0.78, 1.45) : 1
      this._spawn(key, wx, wy, width, height, camera, sf, {
        scaleMult,
        angle: fx.angle,
      })
    }

    // 2. Trigger Effekseer effects for persistent zones (gravity_well / thunder_field / sanctuary)
    const zones = engine.zones || []
    for (let i = 0; i < zones.length; i += 1) {
      const z = zones[i]
      if (!z || this.seenZones.has(z) || !isNum(z.x) || !isNum(z.y)) continue
      this.seenZones.add(z)
      if (z.kind === 'black_hole') {
        this._spawn('gravity_well', z.x, z.y, width, height, camera, sf, { scaleMult: clamp((z.radius || 14) / 13, 0.85, 1.4) })
      } else if (z.kind === 'thunder_field') {
        this._spawn('thunder_field', z.x, z.y, width, height, camera, sf, { scaleMult: clamp((z.radius || 14) / 13, 0.85, 1.4) })
      } else if (z.kind === 'sanctuary') {
        this._spawn('sanctuary', z.x, z.y, width, height, camera, sf, { scaleMult: clamp((z.radius || 14) / 13, 0.85, 1.4) })
      }
    }

    // 3. Trigger decoy frost burst when a new decoy appears
    const decoys = engine.decoys || []
    for (let i = 0; i < decoys.length; i += 1) {
      const d = decoys[i]
      if (!d || this.seenDecoys.has(d) || !isNum(d.x) || !isNum(d.y)) continue
      this.seenDecoys.add(d)
      this._spawn('decoy', d.x, d.y, width, height, camera, sf)
    }

    // 4. Trigger hero-state skills (blood_fury, blade_orbit, dash)
    if (hero && isNum(hero.x) && isNum(hero.y)) {
      const bf = engine._bloodFuryTimer || 0
      if (bf > this._prevBloodFury + 0.5) {
        this._spawn('blood_fury', hero.x, hero.y, width, height, camera, sf, { followHero: true })
      }
      this._prevBloodFury = bf

      const obCount = (engine.orbitBlades || []).length
      if (obCount > 0 && this._prevOrbitCount === 0) {
        this._spawn('blade_orbit', hero.x, hero.y, width, height, camera, sf, { followHero: true })
      }
      this._prevOrbitCount = obCount

      const dtDash = hero.dashTimer || 0
      if (dtDash > this._prevDashTimer + 0.05) {
        this._spawn('dash', hero.x, hero.y, width, height, camera, sf)
      }
      this._prevDashTimer = dtDash
    }

    // 5. Keep active Effekseer handles world/hero-locked as camera pans
    for (let i = this.activeHandles.length - 1; i >= 0; i -= 1) {
      const item = this.activeHandles[i]
      if (!item.handle || !item.handle.exists) {
        this.activeHandles.splice(i, 1)
        continue
      }
      const wx = item.followHero && hero && isNum(hero.x) ? hero.x : item.wx
      const wy = item.followHero && hero && isNum(hero.y) ? hero.y : item.wy
      const p = worldToScreen(wx, wy, width, height, camera)
      item.handle.setLocation(p.x - width * 0.5, height * 0.5 - (p.y + item.offsetY * sf), 0)
    }

    // 6. Advance Effekseer simulation and draw at 60fps
    this.context.setProjectionMatrix(makeOrthoMatrix(width, height))
    this.context.setCameraMatrix(VIEW_MATRIX)
    this.context.update(clamp(dt, 0.001, 0.05) * 60)
    this.context.draw()
  }

  destroy() {
    this.disposed = true
    this.ready = false
    if (this._onContextLost && this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this._onContextLost, false)
    }
    if (this.context) {
      try {
        this.context.stopAll()
        if (window.effekseer?.releaseContext) {
          window.effekseer.releaseContext(this.context)
        }
      } catch {}
      this.context = null
    }
    this.activeHandles.length = 0
    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas)
    }
  }
}
