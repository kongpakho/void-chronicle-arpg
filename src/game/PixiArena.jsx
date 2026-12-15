import React, { useEffect, useRef } from 'react'
import { Application, Assets, BlurFilter, ColorMatrixFilter, Container, Graphics, Sprite, Text } from 'pixi.js'
import { HUB_STATIONS, WORLD_BOUNDS, clamp, getZoneTheme, RARITIES, screenToWorld, worldToScreen } from './constants'
import {
  drawFaultTelegraphAccent,
  drawHazards,
  drawZoneAmbient,
  drawZoneArenaFloor,
  drawZoneScenery,
  drawZoneSceneryGlows,
} from './render/zoneScenery'
import { ActorAnimator, easeOutBack, isMobRenderable, spawnProgress } from './render/actorAnim'
import {
  drawAdditiveGlow,
  drawCrescentArc,
  drawEllipseOutline,
  drawFourPointStar,
  drawPolygon,
  drawPolyline,
  drawSegmentedArc,
  hashNoise,
  parseColor,
} from './render/draw'
import { renderArenaOverlay, renderDeathFx, renderShadows, renderSpawnPortals, renderZoneBossFloor } from './render/arenaFx'
import { ParticleFxLayer, ZoneFloorLayer, loadArenaTextures } from './render/arenaTextures'
import { EffekseerOverlay } from './render/effekseerOverlay'
import { ZoneDecalLayer } from './render/zoneDecals'
import { AtmosphereLayer } from './render/atmosphere'
import { getGearLook, getHeroLook, heroLookLayers } from './items.js'
import { gamepadBridge } from './gamepad.js'
import {
  ensureDerived,
  ensureZoneVariants,
  getHeroPose,
  getMobPose,
  loadDerivedTextures,
  loadSpriteTextures,
  resolveKindTexture,
  selectPoseTexture,
} from './render/poses'
import {
  mixTint,
  mobBrokenProgress,
  mobGuardAngle,
  mobGuardArc,
  mobIsBroken,
  mobIsEnraged,
  mobIsStaggered,
  mobShieldAmount,
  mobShieldSourceId,
} from './render/mobState'
import { drawReactionFx, drawStatusPips, readMobStatus, renderMobStatusFx, statusSpriteTint } from './render/statusFx'
import {
  chainEnvelope,
  drawAftershock,
  drawAftershockGlow,
  drawChainNode,
  drawChargeRelease,
  drawChargeReleaseGlow,
  drawDashCancel,
  drawDashCancelGlow,
  drawDecoyGlow,
  drawDecoyGround,
  drawGuardBurst,
  drawGuardBurstGlow,
  drawGuardianAura,
  drawHeroCharge,
  drawHeroChargeGlow,
  drawMeteorFx,
  drawMeteorGlow,
  drawParryStance,
  drawParryStanceGlow,
  drawParrySuccess,
  drawParrySuccessGlow,
  drawPierce,
  drawPierceGlow,
  drawSupportShare,
  drawSupportShareGlow,
  drawWhirl,
  drawWhirlGlow,
  drawWhirlwindSlash,
  drawWhirlwindSlashGlow,
  edgeFade,
  followHeroAnchor,
  isNum,
  strokeLine,
} from './render/skillFx'

const SPRITE_CONFIG = {
  hero: { size: 106, anchorX: 0.5, anchorY: 0.85 },
  crawler: { size: 78, anchorX: 0.5, anchorY: 0.84 },
  hound: { size: 84, anchorX: 0.5, anchorY: 0.84 },
  guardian: { size: 108, anchorX: 0.5, anchorY: 0.74 },
  boss: { size: 170, anchorX: 0.5, anchorY: 0.86 },
  sentinel: { size: 58, anchorX: 0.5, anchorY: 0.5 },
  treasure_imp: { size: 76, anchorX: 0.5, anchorY: 0.84 },
  archer: { size: 80, anchorX: 0.5, anchorY: 0.84 },
  warden: { size: 96, anchorX: 0.5, anchorY: 0.78 },
  turret: { size: 70, anchorX: 0.5, anchorY: 0.6 },
  spore_nest: { size: 82, anchorX: 0.5, anchorY: 0.8 },
  bomber: { size: 74, anchorX: 0.5, anchorY: 0.84 },
  sniper: { size: 82, anchorX: 0.5, anchorY: 0.84 },
  charger: { size: 92, anchorX: 0.5, anchorY: 0.84 },
}

const SHRINE_DEFAULTS = {
  fury: { label: '⚡ 狂暴星柱', color: '#ff7056' },
  heal: { label: '✚ 治癒星泉', color: '#64f2aa' },
  bomb: { label: '💥 裂隙爆晶', color: '#c878ff' },
}

const FONT_FAMILY = '"Noto Sans TC", "Inter", system-ui, sans-serif'

const STAR_SEEDS = Array.from({ length: 84 }, (_, i) => ({
  x: ((i * 37 + 11) % 997) / 997,
  y: ((i * 73 + 29) % 991) / 991,
  size: 0.7 + (i % 4) * 0.45,
  speed: 1.1 + (i % 6) * 0.45,
  sparkle: i % 11 === 0,
}))

const MOTE_SEEDS = Array.from({ length: 56 }, (_, i) => ({
  x: ((i * 53 + 7) % 101) / 100,
  y: ((i * 79 + 19) % 101) / 100,
  size: 0.8 + (i % 3) * 0.65,
  speed: 0.14 + (i % 7) * 0.032,
  phase: i * 1.37,
}))

const MONOLITH_WORLD_SEEDS = [
  { wx: 9, wy: 24, h: 86, w: 24, lean: -0.1 },
  { wx: 26, wy: 12, h: 68, w: 20, lean: 0.08 },
  { wx: 73, wy: 14, h: 78, w: 22, lean: -0.07 },
  { wx: 92, wy: 34, h: 96, w: 27, lean: 0.1 },
  { wx: 8, wy: 72, h: 74, w: 21, lean: 0.11 },
  { wx: 90, wy: 80, h: 82, w: 24, lean: -0.09 },
]

const CRYSTAL_WORLD_SEEDS = [
  { wx: 12, wy: 19, size: 28, ci: 0 },
  { wx: 18, wy: 36, size: 22, ci: 1 },
  { wx: 84, wy: 20, size: 36, ci: 2 },
  { wx: 89, wy: 68, size: 29, ci: 3 },
  { wx: 14, wy: 84, size: 25, ci: 0 },
  { wx: 79, wy: 50, size: 26, ci: 2 },
  { wx: 36, wy: 14, size: 20, ci: 1 },
  { wx: 47, wy: 86, size: 23, ci: 3 },
  { wx: 65, wy: 13, size: 19, ci: 1 },
]

const RIFT_WORLD_SEEDS = [
  { wx: 34, wy: 45, len: 36, angle: 0.36, kind: 'A' },
  { wx: 73, wy: 27, len: 22, angle: -0.44, kind: 'B' },
  { wx: 27, wy: 78, len: 24, angle: -0.16, kind: 'C' },
]

const HUB_PILLAR_SEEDS = [
  { wx: 34, wy: 24, h: 66, accent: '#72ebff' },
  { wx: 66, wy: 24, h: 66, accent: '#72ebff' },
  { wx: 13, wy: 35, h: 62, accent: '#ffd670' },
  { wx: 87, wy: 35, h: 62, accent: '#ffd670' },
  { wx: 13, wy: 62, h: 60, accent: '#ffd670' },
  { wx: 87, wy: 62, h: 60, accent: '#ffd670' },
  { wx: 38, wy: 84, h: 56, accent: '#ffcf76' },
  { wx: 62, wy: 84, h: 56, accent: '#ffcf76' },
]

class TextPool {
  constructor(parent, capacity, defaultStyle) {
    this.items = Array.from({ length: capacity }, () => {
      const label = new Text({
        text: '',
        style: {
          fontFamily: FONT_FAMILY,
          fontSize: 13,
          fontWeight: '700',
          fill: '#ffffff',
          stroke: { color: '#070913', width: 3 },
          align: 'center',
          ...defaultStyle,
        },
      })
      label.anchor.set(0.5, 0.5)
      label.visible = false
      parent.addChild(label)
      return {
        node: label,
        lastText: '',
        lastFill: defaultStyle?.fill || '#ffffff',
        lastSize: defaultStyle?.fontSize || 13,
      }
    })
    this.cursor = 0
  }

  beginFrame() {
    this.cursor = 0
  }

  acquire(text, x, y, { fill = '#ffffff', fontSize = 13, alpha = 1, scale = 1, anchorY = 0.5 } = {}) {
    if (this.cursor >= this.items.length || !text) return null
    const entry = this.items[this.cursor]
    this.cursor += 1
    const { node } = entry
    if (entry.lastText !== text) {
      node.text = text
      entry.lastText = text
    }
    if (entry.lastFill !== fill) {
      node.style.fill = fill
      entry.lastFill = fill
    }
    if (entry.lastSize !== fontSize) {
      node.style.fontSize = fontSize
      entry.lastSize = fontSize
    }
    node.anchor.set(0.5, anchorY)
    node.position.set(x, y)
    node.scale.set(scale)
    node.alpha = clamp(alpha, 0, 1)
    node.visible = true
    return node
  }

  endFrame() {
    for (let i = this.cursor; i < this.items.length; i += 1) {
      if (this.items[i].node.visible) {
        this.items[i].node.visible = false
      }
    }
  }
}

class SpritePool {
  constructor(parent, capacity = 56) {
    this.parent = parent
    this.items = Array.from({ length: capacity }, () => {
      const sp = new Sprite()
      sp.visible = false
      parent.addChild(sp)
      return sp
    })
    this.used = 0
  }

  beginFrame() {
    for (let i = 0; i < this.used; i += 1) {
      this.items[i].visible = false
    }
    this.used = 0
  }

  acquire(texture, x, y, scaleX, scaleY, anchorX, anchorY, zIndex, { tint = 0xffffff, alpha = 1, rotation = 0, skewX = 0, skewY = 0, blendMode = 'normal' } = {}) {
    if (!texture || this.used >= this.items.length) return null
    const sp = this.items[this.used]
    this.used += 1
    sp.texture = texture
    sp.position.set(x, y)
    sp.scale.set(scaleX, scaleY)
    sp.anchor.set(anchorX, anchorY)
    sp.zIndex = zIndex
    sp.tint = tint
    sp.alpha = alpha
    sp.rotation = rotation
    sp.skew.set(skewX, skewY)
    sp.blendMode = blendMode
    sp.visible = true
    return sp
  }
}

function getBossArchetype(mob) {
  if (!mob) return 'forgelord'
  if (mob.bossId) return mob.bossId
  if (mob.archetype) return mob.archetype
  const name = mob.name || ''
  if (name.includes('審判')) return 'arbiter'
  if (name.includes('噬星')) return 'devourer'
  return 'forgelord'
}

function drawLightningSegment(g, x1, y1, x2, y2, color, width, alpha, seed, segments = 6, jitterAmt = 14) {
  if (alpha <= 0.01) return
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.max(1, Math.hypot(dx, dy))
  const nx = -dy / len
  const ny = dx / len
  const pts = [[x1, y1]]
  for (let s = 1; s < segments; s += 1) {
    const t = s / segments
    const env = Math.sin(t * Math.PI)
    const offset = hashNoise(seed + s * 17.3) * jitterAmt * env
    pts.push([x1 + dx * t + nx * offset, y1 + dy * t + ny * offset])
  }
  pts.push([x2, y2])
  drawPolyline(g, pts, color, width * 2.4, alpha * 0.36)
  drawPolyline(g, pts, color, width, alpha * 0.92)
  drawPolyline(g, pts, '#ffffff', Math.max(1, width * 0.42), alpha)
}

// Gear appearance on the hero: recoloured overlay layers (blade / cape / armour glow, see
// items.getHeroLook) drawn over the hero sprite with the same transform. Layers that have not
// loaded yet are simply skipped, so the original art shows until they arrive.
function drawHeroLookLayers(spritePool, textures, engine, pose, x, y, sx, sy, cfg, z, opts) {
  const look = getHeroLook(engine.equipment)
  const names = heroLookLayers(look, pose)
  for (let i = 0; i < names.length; i += 1) {
    const tex = textures[`d:${names[i]}`]
    if (!tex) continue
    const k = (textures.hero?.width || 512) / Math.max(1, tex.width || 512)
    spritePool.acquire(tex, x, y, sx * k, sy * k, cfg.anchorX, cfg.anchorY, z + 0.0001 * (i + 1), opts)
  }
  // mythic blade: a pulsing additive copy of the blade layer
  if (look.blade === 'mythic') {
    const tex = textures[`d:${names[names.length - 1]}`]
    if (tex) {
      const k = (textures.hero?.width || 512) / Math.max(1, tex.width || 512)
      const pulse = 0.35 + Math.sin((engine.time || 0) * 5.2) * 0.2
      spritePool.acquire(tex, x, y, sx * k, sy * k, cfg.anchorX, cfg.anchorY, z + 0.0009, {
        ...opts,
        tint: 0xffffff,
        alpha: (opts.alpha ?? 1) * pulse,
        blendMode: 'add',
      })
    }
  }
}

function heroPoseOf(textures, tex) {
  if (tex && tex === textures.hero_windup) return 'windup'
  if (tex && tex === textures.hero_attack) return 'attack'
  return ''
}

// Phase-2 glow colours for bosses drawn with their zone recolour (scripts/make_mob_art.py BOSS_HUES).
const BOSS_ZONE_GLOW = {
  2: ['#4fc3ff', '#ffd870'],
  3: ['#b45cff', '#ff6ea8'],
  4: ['#3dffa8', '#c9ffe6'],
}

// Stable -1..1 noise from a mob id (string or number).
function idNoise(id) {
  const str = String(id ?? '')
  let h = 0
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) | 0
  return hashNoise(Math.abs(h) % 9973)
}

// Zone palette index (1..4) used to pick monster recolours; matches the arena theme.
function mobZoneIndex(engine) {
  const idx = engine.zoneThemeIndex || engine.riftDepth || 1
  return ((Math.max(1, idx) - 1) % 4) + 1
}

function getFacingSign(entity) {
  if (!entity) return 1
  if (entity.facing === 'left' || entity.facing === -1) return -1
  if (entity.facing === 'right' || entity.facing === 1) return 1
  if (typeof entity.aimAngle === 'number') {
    return Math.cos(entity.aimAngle) < 0 ? -1 : 1
  }
  return 1
}

function getActionProgress(entity) {
  if (!entity || !entity.actionDuration || entity.actionDuration <= 0) return 0
  return clamp(1 - (entity.actionTimer || 0) / entity.actionDuration)
}

function getProgressFromTimed(obj) {
  if (!obj) return 0
  if (typeof obj.progress === 'number') return clamp(obj.progress)
  if (typeof obj.elapsed === 'number' && obj.duration) return clamp(obj.elapsed / obj.duration)
  if (typeof obj.age === 'number' && obj.duration) return clamp(obj.age / obj.duration)
  if (typeof obj.timer === 'number' && (obj.duration || obj.maxTimer)) {
    return clamp(1 - obj.timer / (obj.duration || obj.maxTimer))
  }
  if (typeof obj.life === 'number' && obj.maxLife) {
    return clamp(1 - obj.life / obj.maxLife)
  }
  return 0.5
}

// ============================================================================
// LAYER 1: BACKGROUND
// ============================================================================
function renderBackground(g, w, h, engine, time, sceneryG = g) {
  const camera = engine.camera || { x: 50, y: 50 }
  const theme = getZoneTheme(engine.zoneThemeIndex || engine.riftDepth || 1)
  const pxShift = (50 - camera.x) * (w / 100) * 0.2
  const pyShift = (50 - camera.y) * (h / 100) * 0.2

  // Deep void sky + layered nebula clouds
  g.rect(0, 0, w, h).fill({ color: parseColor(theme.bg), alpha: 1 })
  const maxDim = Math.max(w, h)
  g.ellipse(w * 0.48 + pxShift * 0.6, h * 0.44 + pyShift * 0.6, maxDim * 0.56, maxDim * 0.4)
    .fill({ color: parseColor(theme.nebulaA), alpha: 0.32 })
  g.ellipse(w * 0.56 - pxShift * 0.4, h * 0.55 + pyShift * 0.5, maxDim * 0.36, maxDim * 0.28)
    .fill({ color: parseColor(theme.nebulaB), alpha: 0.26 })
  g.ellipse(w * 0.24 + pxShift * 0.3, h * 0.24 + pyShift * 0.3, maxDim * 0.24, maxDim * 0.18)
    .fill({ color: parseColor(theme.riftC), alpha: 0.08 })

  // Twinkling starfield
  for (let i = 0; i < STAR_SEEDS.length; i += 1) {
    const s = STAR_SEEDS[i]
    const sx = (s.x * w + pxShift * 0.35 + w) % w
    const sy = (s.y * h + pyShift * 0.35 + h) % h
    const twinkle = 0.22 + (Math.sin(time * s.speed + i) + 1) * 0.32
    const c = i % 4 === 0 ? theme.riftC : i % 3 === 0 ? theme.riftB : '#dce6ff'
    if (s.sparkle) {
      drawFourPointStar(g, sx, sy, s.size * 3.1, s.size * 0.75, time * 0.4 + i, c, twinkle)
    } else {
      g.circle(sx, sy, s.size).fill({ color: parseColor(c), alpha: twinkle })
    }
  }

  const scaleFactor = clamp(Math.min(w, h) / 760, 0.65, 1.3)
  const hasZoneFloor = engine.scene === 'combat' && drawZoneArenaFloor(g, theme, w, h, camera, time, scaleFactor)

  if (!hasZoneFloor) {
    // Legacy fallback: world-space isometric glowing rune diamond floor grid
    const step = 12
    for (let row = -2; row <= 12; row += 1) {
      for (let col = -2; col <= 12; col += 1) {
        const wx = col * step + (row % 2) * (step * 0.5) - 10
        const wy = row * (step * 0.72) - 5
        const pTop = worldToScreen(wx, wy - step * 0.36, w, h, camera)
        const pRight = worldToScreen(wx + step * 0.5, wy, w, h, camera)
        const pBot = worldToScreen(wx, wy + step * 0.36, w, h, camera)
        const pLeft = worldToScreen(wx - step * 0.5, wy, w, h, camera)
        if (pRight.x < -40 || pLeft.x > w + 40 || pBot.y < -40 || pTop.y > h + 40) continue
        const isEven = (row + col) % 2 === 0
        const distCenter = Math.hypot(wx - 50, wy - 50)
        const pulse = clamp(1 - distCenter / 75) * (0.09 + Math.sin(time * 1.1 + row * 0.6 + col * 0.4) * 0.04)
        drawPolyline(
          g,
          [[pTop.x, pTop.y], [pRight.x, pRight.y], [pBot.x, pBot.y], [pLeft.x, pLeft.y], [pTop.x, pTop.y]],
          isEven ? theme.gridA : theme.gridB,
          1,
          0.09 + pulse
        )
        if (isEven && distCenter < 42) {
          g.circle(pTop.x, pTop.y, 1.8).fill({ color: parseColor(theme.gridB), alpha: 0.25 + pulse })
        }
      }
    }

    // Playable arena boundary perimeter
    const bTL = worldToScreen(WORLD_BOUNDS.minX, WORLD_BOUNDS.minY, w, h, camera)
    const bTR = worldToScreen(WORLD_BOUNDS.maxX, WORLD_BOUNDS.minY, w, h, camera)
    const bBR = worldToScreen(WORLD_BOUNDS.maxX, WORLD_BOUNDS.maxY, w, h, camera)
    const bBL = worldToScreen(WORLD_BOUNDS.minX, WORLD_BOUNDS.maxY, w, h, camera)
    drawPolyline(
      g,
      [[bTL.x, bTL.y], [bTR.x, bTR.y], [bBR.x, bBR.y], [bBL.x, bBL.y], [bTL.x, bTL.y]],
      theme.gridA,
      1.5,
      0.26
    )

    // Central rotating multi-ring Astral Dais at world (50, 50)
    const dais = worldToScreen(50, 50, w, h, camera)
    const daisRx = (19 / 100) * w
    const daisRy = (19 / 100) * h * 0.68
    g.ellipse(dais.x, dais.y, daisRx, daisRy).fill({ color: 0x090d22, alpha: 0.56 })
    drawSegmentedArc(g, dais.x, dais.y, daisRx * 0.94, daisRy * 0.94, time * 0.14, Math.PI * 2 + time * 0.14, theme.gridA, 2.2, 0.55, 32)
    drawSegmentedArc(g, dais.x, dais.y, daisRx * 0.72, daisRy * 0.72, -time * 0.28, Math.PI * 2 - time * 0.28, theme.gridB, 1.5, 0.68, 24)
    drawEllipseOutline(g, dais.x, dais.y, daisRx * 0.45, daisRy * 0.45, theme.riftA, 1, 0.35)
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4 + time * 0.1
      drawPolyline(
        g,
        [
          [dais.x + Math.cos(a) * daisRx * 0.24, dais.y + Math.sin(a) * daisRy * 0.24],
          [dais.x + Math.cos(a) * daisRx * 0.88, dais.y + Math.sin(a) * daisRy * 0.88],
        ],
        theme.gridA,
        1.1,
        0.32
      )
    }

    // Crackling energy rifts
    for (let i = 0; i < RIFT_WORLD_SEEDS.length; i += 1) {
      const r = RIFT_WORLD_SEEDS[i]
      const p = worldToScreen(r.wx, r.wy, w, h, camera)
      const color = r.kind === 'A' ? theme.riftA : r.kind === 'B' ? theme.riftB : theme.riftC
      const screenLen = (r.len / 100) * Math.min(w, h)
      const dx = Math.cos(r.angle) * screenLen * 0.5
      const dy = Math.sin(r.angle) * screenLen * 0.5
      const jag = Math.sin(time * 4.5 + i * 2.1) * 6
      const pts = [
        [p.x - dx, p.y - dy],
        [p.x - dx * 0.4, p.y - dy * 0.4 - jag],
        [p.x + dx * 0.1, p.y + dy * 0.1 + jag * 0.85],
        [p.x + dx * 0.55, p.y + dy * 0.55 - jag * 0.5],
        [p.x + dx, p.y + dy],
      ]
      drawPolyline(g, pts, color, 4.5, 0.22)
      drawPolyline(g, pts, '#f2fbff', 1.2, 0.65)
    }

    // Floating rune monoliths
    for (let i = 0; i < MONOLITH_WORLD_SEEDS.length; i += 1) {
      const m = MONOLITH_WORLD_SEEDS[i]
      const p = worldToScreen(m.wx, m.wy, w, h, camera)
      const floatY = Math.sin(time * 1.4 + i * 1.7) * 4.5 * scaleFactor
      const mw = m.w * scaleFactor
      const mh = m.h * scaleFactor
      const color = i % 2 === 0 ? theme.gridA : theme.gridB
      const pulse = 0.45 + Math.sin(time * 2.0 + i) * 0.18
      g.ellipse(p.x, p.y + 4, mw * 0.85, mw * 0.26).fill({ color: 0x050714, alpha: 0.6 })
      const skew = (lx, ly) => [p.x + lx + ly * m.lean, p.y + ly + floatY]
      drawPolygon(
        g,
        [skew(-mw * 0.52, 0), skew(-mw * 0.36, -mh), skew(mw * 0.28, -mh - 6), skew(mw * 0.52, 0)],
        '#101730',
        0.92,
        color,
        1.3
      )
      drawPolygon(
        g,
        [skew(-mw * 0.22, -mh * 0.9), skew(mw * 0.08, -mh * 0.93), skew(mw * 0.25, -mh * 0.08), skew(-mw * 0.08, -mh * 0.12)],
        color,
        0.16
      )
      for (let band = 0; band < 3; band += 1) {
        const yy = -mh * (0.24 + band * 0.21)
        drawPolyline(g, [skew(-mw * 0.22, yy), skew(mw * 0.22, yy - 3)], color, 1.3, pulse)
      }
      const cap = skew(0, -mh - 12 * scaleFactor)
      drawFourPointStar(g, cap[0], cap[1], 4 + pulse * 2.5, 1.5, time * 0.7 + i, '#e4fbff', 0.5 + pulse * 0.4)
    }

    // Multi-faceted glowing crystals with specular highlights
    const palette = theme.crystalPalette || ['#9f75ff', '#74e1ff']
    for (let i = 0; i < CRYSTAL_WORLD_SEEDS.length; i += 1) {
      const c = CRYSTAL_WORLD_SEEDS[i]
      const p = worldToScreen(c.wx, c.wy, w, h, camera)
      const color = palette[c.ci % palette.length]
      const ch = c.size * scaleFactor
      const pulse = 0.7 + Math.sin(time * 1.8 + i * 1.3) * 0.18
      g.ellipse(p.x, p.y + 2, ch * 0.34, ch * 0.12).fill({ color: 0x050816, alpha: 0.55 })
      drawPolygon(
        g,
        [
          [p.x, p.y - ch],
          [p.x + ch * 0.34, p.y - ch * 0.56],
          [p.x + ch * 0.2, p.y],
          [p.x - ch * 0.18, p.y],
          [p.x - ch * 0.36, p.y - ch * 0.58],
        ],
        color,
        pulse,
        '#e9fbff',
        0.9,
        0.55
      )
      drawPolygon(
        g,
        [
          [p.x, p.y - ch + 3],
          [p.x + ch * 0.12, p.y - ch * 0.54],
          [p.x, p.y - ch * 0.18],
          [p.x - ch * 0.09, p.y - ch * 0.55],
        ],
        '#f2fdff',
        pulse * 0.52
      )
    }

    // Ambient drifting motes (fallback when per-zone ambient is inactive)
    for (let i = 0; i < MOTE_SEEDS.length; i += 1) {
      const m = MOTE_SEEDS[i]
      const mx = (m.x * w + Math.sin(time * m.speed + m.phase) * 16 + w) % w
      const my = (m.y * h - time * m.speed * 18 + h * 3) % h
      const alpha = 0.08 + (Math.sin(time * 1.8 + m.phase) + 1) * 0.11
      const c = i % 3 === 0 ? theme.riftC : theme.riftB
      g.circle(mx, my, m.size).fill({ color: parseColor(c), alpha })
    }
  }

  // Per-zone scenery props & bespoke ambient atmosphere (combat only)
  if (engine.scene === 'combat') {
    drawZoneScenery(sceneryG, theme, w, h, camera, time, scaleFactor)
    drawZoneAmbient(sceneryG, theme, w, h, time)
  }
}

// ============================================================================
// LAYER 2: TELEGRAPHS, ZONES BASE, SHRINE RINGS, WAYPOINTS & TARGET LOCK
// ============================================================================
// Ground marks for combat-v5 mob mechanics: guardian frontal guard arc and
// warden → shielded-ally links (drawn under the sprites).
function renderMobGroundMarks(g, w, h, engine, time, camera, scaleFactor) {
  const mobs = engine.mobs || []
  if (!mobs.length) return
  for (let i = 0; i < mobs.length; i += 1) {
    const m = mobs[i]
    if (!isMobRenderable(m)) continue
    const guardA = mobGuardAngle(m)
    if (guardA != null) {
      const arc = mobGuardArc(m)
      const p = worldToScreen(m.x, m.y, w, h, camera)
      const rx = 34 * scaleFactor
      const ry = 15 * scaleFactor
      // Screen-space angle (world y is squashed into the ground ellipse)
      const sa = Math.atan2(Math.sin(guardA) * ry, Math.cos(guardA) * rx)
      drawSegmentedArc(g, p.x, p.y + 2 * scaleFactor, rx, ry, sa - arc / 2, sa + arc / 2, '#ffd27a', 4 * scaleFactor, 0.85, 6)
      drawSegmentedArc(g, p.x, p.y + 2 * scaleFactor, rx * 1.12, ry * 1.12, sa - arc / 2, sa + arc / 2, '#fff3cf', 1.6 * scaleFactor, 0.55, 6)
    }
  }
  // Warden links
  for (let i = 0; i < mobs.length; i += 1) {
    const m = mobs[i]
    if (!isMobRenderable(m) || m.kind === 'warden' || mobShieldAmount(m) <= 0) continue
    const srcId = mobShieldSourceId(m)
    let src = null
    for (let j = 0; j < mobs.length; j += 1) {
      const c = mobs[j]
      if (c.kind !== 'warden' || !isMobRenderable(c)) continue
      if (srcId != null ? c.id === srcId : Math.hypot(c.x - m.x, c.y - m.y) <= 20) {
        src = c
        break
      }
    }
    if (!src) continue
    const a = worldToScreen(src.x, src.y, w, h, camera)
    const b = worldToScreen(m.x, m.y, w, h, camera)
    const flow = (time * 1.6 + i * 0.37) % 1
    drawPolyline(g, [[a.x, a.y - 30 * scaleFactor], [b.x, b.y - 20 * scaleFactor]], '#c48bff', 2 * scaleFactor, 0.45)
    const fx = a.x + (b.x - a.x) * flow
    const fy = a.y - 30 * scaleFactor + (b.y - a.y + 10 * scaleFactor) * flow
    g.circle(fx, fy, 3 * scaleFactor).fill({ color: 0xf0dcff, alpha: 0.9 })
  }
}

// Cone telegraph: { x, y, angle, radius, arc } in world units; arc is the full opening angle.
// The fill sweeps outward from the apex as the windup progresses.
function drawConeTelegraph(g, t, w, h, camera, progress, color, accent, imminent) {
  const r = t.radius || t.range || 12
  const arc = t.arc ?? (typeof t.halfArc === 'number' ? t.halfArc * 2 : typeof t.spread === 'number' ? t.spread : Math.PI / 2)
  const angle = typeof t.angle === 'number' ? t.angle : 0
  const a0 = angle - arc / 2
  const segs = Math.max(6, Math.ceil(arc / 0.16))
  const apex = worldToScreen(t.x, t.y, w, h, camera)
  const sector = (radius) => {
    const pts = [[apex.x, apex.y]]
    for (let k = 0; k <= segs; k += 1) {
      const a = a0 + (arc * k) / segs
      const sp = worldToScreen(t.x + Math.cos(a) * radius, t.y + Math.sin(a) * radius, w, h, camera)
      pts.push([sp.x, sp.y])
    }
    return pts
  }
  const outer = sector(r)
  drawPolygon(g, outer, color, 0.12)
  if (progress > 0.02) drawPolygon(g, sector(r * progress), color, 0.2 + progress * 0.14)
  const edgeCol = imminent > 0.5 ? '#ffffff' : color
  drawPolyline(g, [outer[0], outer[1]], edgeCol, 2 + imminent, 0.85)
  drawPolyline(g, [outer[0], outer[outer.length - 1]], edgeCol, 2 + imminent, 0.85)
  drawPolyline(g, outer.slice(1), accent || edgeCol, accent ? 2 : 2 + imminent, accent ? 0.75 : 0.85)
  // Sweep line marking the current fill front
  const front = sector(r * Math.max(0.05, progress)).slice(1)
  drawPolyline(g, front, '#ffd6df', 1.4, 0.4 + progress * 0.5)
  if (imminent > 0) drawPolygon(g, outer, '#ffffff', imminent * 0.12)
}

function renderTelegraphs(g, w, h, engine, time) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = clamp(Math.min(w, h) / 760, 0.72, 1.35)
  const highContrast = engine.settings?.highContrast

  // Ground-layer Zones (Black Hole dark core, Thunder Field base, Sanctuary circle, Dash Bomb countdown)
  const zones = engine.zones || []
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i]
    if ((z.life ?? 1) <= 0) continue
    const p = worldToScreen(z.x, z.y, w, h, camera)
    const rWorld = z.radius || 12
    const rx = (rWorld / 100) * w
    const ry = (rWorld / 100) * h
    const lifeRatio = z.maxLife ? clamp((z.life || 0) / z.maxLife) : 1
    const fade = clamp(Math.min(1, lifeRatio * 4.5), 0.12, 1)

    if (z.kind === 'black_hole') {
      // Deep obsidian gravity well + pitch-dark singularity core
      g.ellipse(p.x, p.y, rx, ry).fill({ color: 0x0b041c, alpha: 0.34 * fade })
      g.ellipse(p.x, p.y, rx * 0.62, ry * 0.62).fill({ color: 0x070214, alpha: 0.56 * fade })
      g.ellipse(p.x, p.y, rx * 0.34, ry * 0.34).fill({ color: 0x03010a, alpha: 0.94 * fade })
      drawEllipseOutline(g, p.x, p.y, rx * 0.34, ry * 0.34, z.color || '#9d66ff', 2.2 * scaleFactor, 0.88 * fade)
      if (z.taunt === true) {
        drawGuardianAura(g, p, rx * 1.08, ry * 1.08, scaleFactor, time, fade)
      }
    } else if (z.kind === 'thunder_field') {
      g.ellipse(p.x, p.y, rx, ry).fill({ color: 0x102846, alpha: 0.22 * fade })
      drawEllipseOutline(g, p.x, p.y, rx, ry, z.color || '#66e4ff', 1.6 * scaleFactor, 0.5 * fade)
    } else if (z.kind === 'sanctuary') {
      g.ellipse(p.x, p.y, rx, ry).fill({ color: 0x1c7858, alpha: 0.18 * fade })
      g.ellipse(p.x, p.y, rx * 0.68, ry * 0.68).fill({ color: 0xffe07d, alpha: 0.08 * fade })
      drawEllipseOutline(g, p.x, p.y, rx, ry, '#68f5b8', 2 * scaleFactor, 0.68 * fade)
    } else if (z.kind === 'dash_bomb') {
      const prog = clamp(1 - lifeRatio)
      const flashFreq = 9 + prog * 28
      const flash = 0.5 + Math.sin(time * flashFreq) * 0.5
      const col = prog > 0.72 && flash > 0.55 ? '#fff2b0' : (z.color || '#72ebff')
      g.ellipse(p.x, p.y, rx, ry).fill({ color: parseColor(col), alpha: 0.1 + prog * 0.14 })
      drawSegmentedArc(g, p.x, p.y, rx, ry, time * 2.2, Math.PI * 2 + time * 2.2, col, 1.8 * scaleFactor, 0.75, 20)
      // Shrinking countdown ring toward center
      const rem = Math.max(0.06, 1 - prog)
      drawEllipseOutline(g, p.x, p.y, rx * rem, ry * rem, prog > 0.7 ? '#ffffff' : '#9cf4ff', (2.0 + prog * 1.4) * scaleFactor, 0.72 + flash * 0.28)
    }
  }

  // Taunting Sentinels ground shield aura
  const sentinels = engine.sentinels || []
  for (let i = 0; i < sentinels.length; i += 1) {
    const s = sentinels[i]
    if (!s || s.taunt !== true || !isNum(s.x) || !isNum(s.y)) continue
    const sp = worldToScreen(s.x, s.y, w, h, camera)
    sp.y += 4 * scaleFactor
    const rBase = isNum(s.tauntRadius) && s.tauntRadius > 0
      ? clamp((s.tauntRadius / 100) * w * 0.28, 34 * scaleFactor, 72 * scaleFactor)
      : 42 * scaleFactor
    const lifeFade = s.maxLife ? clamp((s.life || 0) / s.maxLife * 4.5, 0.15, 1) : 1
    drawGuardianAura(g, sp, rBase, rBase * 0.44, scaleFactor, time, lifeFade)
  }

  // Active Shrines rotating ground rune rings
  const shrines = engine.shrines || []
  for (let i = 0; i < shrines.length; i += 1) {
    const sh = shrines[i]
    if (!sh || sh.active === false) continue
    const def = SHRINE_DEFAULTS[sh.kind] || SHRINE_DEFAULTS.fury
    const col = sh.color || def.color
    const sp = worldToScreen(sh.x, sh.y, w, h, camera)
    const rWorld = Math.max(5.2, sh.radius || 6.5)
    const rx = Math.max(28 * scaleFactor, (rWorld / 100) * w)
    const ry = Math.max(15 * scaleFactor, (rWorld / 100) * h * 0.68)
    g.ellipse(sp.x, sp.y, rx, ry).fill({ color: parseColor(col), alpha: 0.11 })
    drawSegmentedArc(g, sp.x, sp.y, rx, ry, time * 1.2 + i, Math.PI * 2 + time * 1.2 + i, col, 2 * scaleFactor, 0.8, 20)
    drawSegmentedArc(g, sp.x, sp.y, rx * 0.68, ry * 0.68, -time * 1.8 - i, Math.PI * 2 - time * 1.8 - i, '#ffffff', 1.3 * scaleFactor, 0.52, 14)
  }

  // Zone field hazards (bogs / vents / pods) sit under telegraphs and actors
  drawHazards(g, engine, w, h, camera, time, scaleFactor)
  renderMobGroundMarks(g, w, h, engine, time, camera, scaleFactor)

  const telegraphs = engine.telegraphs || []
  for (let i = 0; i < telegraphs.length; i += 1) {
    const t = telegraphs[i]
    const shape = t.shape || t.type || 'circle'
    const progress = getProgressFromTimed(t)
    // Enemy damage always reads as the red family; the source's own color survives as a thin accent rim.
    const isFriendly = t.friendly === true || t.ally === true
    const accent = t.color || null
    const color = isFriendly ? (t.color || '#5ee0ff') : highContrast ? '#ff3050' : '#ff4d6d'
    const hexColor = parseColor(color)
    const imminent = progress > 0.82 ? (progress - 0.82) / 0.18 : 0
    const p = worldToScreen(t.x, t.y, w, h, camera)

    if (shape === 'safezone') {
      const r = t.radius || 14
      const rx = (r / 100) * w
      const ry = (r / 100) * h
      const safeCol = '#4ff5d0'
      const dangerAlpha = 0.11 + progress * 0.15

      // Dramatic subtle crimson danger tint outside the Safe Zone (convex radial quads -> clean hole inside!)
      const outerR = Math.hypot(w, h) * 1.1
      const segs = 32
      for (let s = 0; s < segs; s += 1) {
        const a0 = (s / segs) * Math.PI * 2
        const a1 = ((s + 1) / segs) * Math.PI * 2
        const ix0 = p.x + Math.cos(a0) * rx
        const iy0 = p.y + Math.sin(a0) * ry
        const ix1 = p.x + Math.cos(a1) * rx
        const iy1 = p.y + Math.sin(a1) * ry
        const ox0 = p.x + Math.cos(a0) * outerR
        const oy0 = p.y + Math.sin(a0) * outerR
        const ox1 = p.x + Math.cos(a1) * outerR
        const oy1 = p.y + Math.sin(a1) * outerR
        g.poly([ix0, iy0, ox0, oy0, ox1, oy1, ix1, iy1]).fill({ color: 0xff1c44, alpha: dangerAlpha })
      }
      // Subtle crimson danger pulse frame around screen edges
      g.rect(4, 4, Math.max(1, w - 8), Math.max(1, h - 8)).stroke({
        color: 0xff3058,
        width: (3.5 + progress * 3) * scaleFactor,
        alpha: 0.4 + Math.sin(time * 10) * 0.2 + progress * 0.25,
      })

      // SUPER CLEAR glowing emerald-cyan Safe Zone interior & rings
      const safePulse = 0.85 + Math.sin(time * 7) * 0.15
      g.ellipse(p.x, p.y, rx, ry).fill({ color: 0x4ff5d0, alpha: 0.16 * safePulse })
      g.ellipse(p.x, p.y, rx * 0.72, ry * 0.72).fill({ color: 0xbaffef, alpha: 0.08 * safePulse })
      // Progress countdown ring inside safe zone
      const remR = Math.max(0.08, 1 - progress)
      drawEllipseOutline(g, p.x, p.y, rx * remR, ry * remR, '#d2fff5', 2 * scaleFactor, 0.72)
      // Crisp glowing safe perimeter
      drawEllipseOutline(g, p.x, p.y, rx, ry, safeCol, 3.4 * scaleFactor, 0.96)
      drawSegmentedArc(g, p.x, p.y, rx * 1.04, ry * 1.04, time * 1.5, Math.PI * 2 + time * 1.5, '#c2fff2', 2.2 * scaleFactor, 0.9, 28)

      // 6 pulsing inward arrows guiding player INSIDE the safe zone
      const arrowCycle = (time * 2.1) % 1
      for (let k = 0; k < 6; k += 1) {
        const a = (k * Math.PI) / 3 + time * 0.35
        const distMul = 1.38 - arrowCycle * 0.3
        const tipMul = distMul - 0.14
        const cosA = Math.cos(a)
        const sinA = Math.sin(a)
        const perpX = -sinA
        const perpY = cosA
        const tipX = p.x + cosA * rx * tipMul
        const tipY = p.y + sinA * ry * tipMul
        const baseX = p.x + cosA * rx * distMul
        const baseY = p.y + sinA * ry * distMul
        const wing = 8.5 * scaleFactor
        const aAlpha = Math.sin(arrowCycle * Math.PI) * 0.95
        drawPolyline(
          g,
          [[baseX + perpX * wing, baseY + perpY * wing], [tipX, tipY], [baseX - perpX * wing, baseY - perpY * wing]],
          safeCol,
          3.2 * scaleFactor,
          aAlpha
        )
        drawPolyline(
          g,
          [[baseX + perpX * wing * 0.7, baseY + perpY * wing * 0.7], [tipX, tipY], [baseX - perpX * wing * 0.7, baseY - perpY * wing * 0.7]],
          '#ffffff',
          1.4 * scaleFactor,
          aAlpha
        )
      }
    } else if (shape === 'circle') {
      const r = t.radius || 10
      const rx = (r / 100) * w
      const ry = (r / 100) * h
      g.ellipse(p.x, p.y, rx, ry).fill({ color: hexColor, alpha: 0.11 })
      g.ellipse(p.x, p.y, rx * progress, ry * progress).fill({ color: hexColor, alpha: 0.22 + progress * 0.12 })
      drawEllipseOutline(g, p.x, p.y, rx * progress, ry * progress, '#ffd2dc', 1.4, 0.5 + progress * 0.4)
      drawSegmentedArc(g, p.x, p.y, rx, ry, time * 0.6, Math.PI * 2 + time * 0.6, color, 2.2, 0.85, 28)
      if (accent && !isFriendly) drawEllipseOutline(g, p.x, p.y, rx * 1.04, ry * 1.04, accent, 1.2, 0.55)
      if (imminent > 0) drawEllipseOutline(g, p.x, p.y, rx, ry, '#ffffff', 2.4, imminent * 0.9)
    } else if (shape === 'cone') {
      drawConeTelegraph(g, t, w, h, camera, progress, color, accent && !isFriendly ? accent : null, imminent)
    } else if (shape === 'ring') {
      const rOut = t.radius || 18
      const rIn = t.innerRadius ?? rOut * 0.46
      const rxOut = (rOut / 100) * w
      const ryOut = (rOut / 100) * h
      const rxIn = (rIn / 100) * w
      const ryIn = (rIn / 100) * h
      // Annular danger band
      const segs = 32
      const bandPts = []
      for (let s = 0; s <= segs; s += 1) {
        const a = (s / segs) * Math.PI * 2
        bandPts.push([p.x + Math.cos(a) * rxOut, p.y + Math.sin(a) * ryOut])
      }
      for (let s = segs; s >= 0; s -= 1) {
        const a = (s / segs) * Math.PI * 2
        bandPts.push([p.x + Math.cos(a) * rxIn, p.y + Math.sin(a) * ryIn])
      }
      drawPolygon(g, bandPts, color, 0.15)
      const curRx = rxIn + (rxOut - rxIn) * progress
      const curRy = ryIn + (ryOut - ryIn) * progress
      drawEllipseOutline(g, p.x, p.y, curRx, curRy, '#ffd6de', 2.2, 0.72 + progress * 0.25)
      drawSegmentedArc(g, p.x, p.y, rxOut, ryOut, time * 0.5, Math.PI * 2 + time * 0.5, color, 2, 0.85, 32)
      drawSegmentedArc(g, p.x, p.y, rxIn, ryIn, -time * 0.5, Math.PI * 2 - time * 0.5, color, 1.8, 0.75, 22)
    } else if (shape === 'line') {
      const len = t.length || 34
      const angle = typeof t.angle === 'number'
        ? t.angle
        : Math.atan2((t.y2 ?? t.y) - t.y, (t.x2 ?? t.x + len) - t.x)
      const endWx = t.x2 ?? t.x + Math.cos(angle) * len
      const endWy = t.y2 ?? t.y + Math.sin(angle) * len
      const halfW = (t.width || 6) * 0.5
      const nx = -Math.sin(angle) * halfW
      const ny = Math.cos(angle) * halfW

      const c1 = worldToScreen(t.x + nx, t.y + ny, w, h, camera)
      const c2 = worldToScreen(endWx + nx, endWy + ny, w, h, camera)
      const c3 = worldToScreen(endWx - nx, endWy - ny, w, h, camera)
      const c4 = worldToScreen(t.x - nx, t.y - ny, w, h, camera)
      drawPolygon(g, [[c1.x, c1.y], [c2.x, c2.y], [c3.x, c3.y], [c4.x, c4.y]], color, 0.14)

      // Charge fill progressing along beam corridor
      const curEndWx = t.x + (endWx - t.x) * progress
      const curEndWy = t.y + (endWy - t.y) * progress
      const f2 = worldToScreen(curEndWx + nx, curEndWy + ny, w, h, camera)
      const f3 = worldToScreen(curEndWx - nx, curEndWy - ny, w, h, camera)
      drawPolygon(g, [[c1.x, c1.y], [f2.x, f2.y], [f3.x, f3.y], [c4.x, c4.y]], color, 0.24)

      // Side rails (white-hot just before the hit lands)
      const railCol = imminent > 0.5 ? '#ffffff' : color
      drawPolyline(g, [[c1.x, c1.y], [c2.x, c2.y]], railCol, 2 + imminent * 1.2, 0.85)
      drawPolyline(g, [[c4.x, c4.y], [c3.x, c3.y]], railCol, 2 + imminent * 1.2, 0.85)
      if (accent && !isFriendly) drawPolyline(g, [[c2.x, c2.y], [c3.x, c3.y]], accent, 2, 0.7)

      // Directional chevrons
      const chevCount = 4
      const scroll = (time * 1.8) % 1
      for (let k = 0; k < chevCount; k += 1) {
        const u = ((k + scroll) / chevCount)
        const mx = t.x + (endWx - t.x) * u
        const my = t.y + (endWy - t.y) * u
        const backX = mx - Math.cos(angle) * 2.2
        const backY = my - Math.sin(angle) * 2.2
        const tip = worldToScreen(mx, my, w, h, camera)
        const left = worldToScreen(backX + nx * 0.65, backY + ny * 0.65, w, h, camera)
        const right = worldToScreen(backX - nx * 0.65, backY - ny * 0.65, w, h, camera)
        drawPolyline(g, [[left.x, left.y], [tip.x, tip.y], [right.x, right.y]], '#ffd6df', 1.6, 0.68)
      }
      if (t._kind === 'faultEruption') {
        drawFaultTelegraphAccent(g, t, w, h, camera, progress, time, scaleFactor)
      }
    }
  }

  // Player click-move waypoint pulse
  if (engine.moveMarker) {
    const m = engine.moveMarker
    const mp = worldToScreen(m.x, m.y, w, h, camera)
    const fade = typeof m.life === 'number'
      ? clamp(m.life / 1.4)
      : typeof m.timer === 'number' && (m.maxTimer || m.duration)
        ? clamp(m.timer / (m.maxTimer || m.duration))
        : 0.85
    const pulse = 1 + Math.sin(time * 8) * 0.14
    const rx = 18 * pulse
    const ry = 9 * pulse
    drawSegmentedArc(g, mp.x, mp.y, rx, ry, time * 2, Math.PI * 2 + time * 2, '#78ecff', 1.8, fade * 0.85, 16)
    drawEllipseOutline(g, mp.x, mp.y, rx * 0.52, ry * 0.52, '#d8fbff', 1.2, fade * 0.7)
    const d = 6 * pulse
    drawPolygon(
      g,
      [[mp.x, mp.y - d], [mp.x + d, mp.y], [mp.x, mp.y + d], [mp.x - d, mp.y]],
      '#84f2ff',
      fade * 0.45,
      '#e4ffff',
      1,
      fade * 0.9
    )
  }

  // Rotating gold target-lock brackets around engine.targetId
  if (engine.targetId != null && engine.mobs) {
    const target = engine.mobs.find((m) => m.id === engine.targetId && isMobRenderable(m))
    if (target) {
      const tp = worldToScreen(target.x, target.y, w, h, camera)
      const scaleFactor = clamp(Math.min(w, h) / 760, 0.72, 1.35)
      const r = (target.kind === 'boss' ? 68 : target.kind === 'guardian' ? 44 : 36) * scaleFactor
      drawSegmentedArc(g, tp.x, tp.y + r * 0.12, r * 0.88, r * 0.42, -time * 1.1, Math.PI * 2 - time * 1.1, '#f4c976', 1.6, 0.8, 20)
      const b = r * 0.74
      const arm = r * 0.22
      const corners = [
        [-b, -b * 0.65, 1, 1],
        [b, -b * 0.65, -1, 1],
        [-b, b * 0.65, 1, -1],
        [b, b * 0.65, -1, -1],
      ]
      for (let i = 0; i < corners.length; i += 1) {
        const [ox, oy, sx, sy] = corners[i]
        const cx = tp.x + ox
        const cy = tp.y + oy
        drawPolyline(
          g,
          [[cx + sx * arm, cy], [cx, cy], [cx, cy + sy * arm]],
          '#ffd87e',
          2,
          0.92
        )
      }
    }
  }
}

// ============================================================================
// LAYER 3: ADDITIVE GLOWS, LOOT PILLARS & BOSS PHASE-2 AURA
// ============================================================================
function renderGlows(g, w, h, engine, time) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = clamp(Math.min(w, h) / 760, 0.72, 1.35)
  const theme = getZoneTheme(engine.zoneThemeIndex || engine.riftDepth || 1)

  // Central dais soft ambient bloom + per-zone scenery/hazard additive glows
  const dais = worldToScreen(50, 50, w, h, camera)
  drawAdditiveGlow(g, dais.x, dais.y, 90 * scaleFactor, theme.gridB, 0.12)
  if (engine.scene === 'combat') {
    drawZoneSceneryGlows(g, theme, engine, w, h, camera, time, scaleFactor)
  }

  // Safe Zone emerald-cyan additive edge glow
  const telegraphs = engine.telegraphs || []
  for (let i = 0; i < telegraphs.length; i += 1) {
    const t = telegraphs[i]
    if ((t.shape || t.type) === 'safezone') {
      const tp = worldToScreen(t.x, t.y, w, h, camera)
      const rx = ((t.radius || 14) / 100) * w
      drawAdditiveGlow(g, tp.x, tp.y, rx * 1.15, '#4ff5d0', 0.22)
    }
  }

  // Zones additive blooms
  const zones = engine.zones || []
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i]
    if ((z.life ?? 1) <= 0) continue
    const zp = worldToScreen(z.x, z.y, w, h, camera)
    const lifeRatio = z.maxLife ? clamp((z.life || 0) / z.maxLife) : 1
    const fade = clamp(Math.min(1, lifeRatio * 4.5), 0.15, 1)
    const rPx = ((z.radius || 12) / 100) * Math.min(w, h)
    if (z.kind === 'black_hole') {
      drawAdditiveGlow(g, zp.x, zp.y, rPx * 1.1, z.color || '#9d66ff', 0.22 * fade)
      if (z.taunt === true) {
        drawAdditiveGlow(g, zp.x, zp.y, rPx * 0.85, '#5ce1ff', 0.14 * fade)
      }
    } else if (z.kind === 'thunder_field') {
      drawAdditiveGlow(g, zp.x, zp.y, rPx * 1.15, z.color || '#66e4ff', 0.24 * fade)
    } else if (z.kind === 'sanctuary') {
      drawAdditiveGlow(g, zp.x, zp.y, rPx * 1.15, '#68f5b8', 0.22 * fade)
      drawAdditiveGlow(g, zp.x, zp.y, rPx * 0.55, '#ffd870', 0.18 * fade)
    } else if (z.kind === 'dash_bomb') {
      const prog = clamp(1 - lifeRatio)
      const pulse = 0.65 + Math.sin(time * (10 + prog * 26)) * 0.35
      drawAdditiveGlow(g, zp.x, zp.y, (34 + prog * 24) * scaleFactor, '#72ebff', (0.28 + prog * 0.24) * pulse)
    }
  }

  // Active Shrines additive light halos
  const shrines = engine.shrines || []
  for (let i = 0; i < shrines.length; i += 1) {
    const sh = shrines[i]
    if (!sh || sh.active === false) continue
    const def = SHRINE_DEFAULTS[sh.kind] || SHRINE_DEFAULTS.fury
    const col = sh.color || def.color
    const sp = worldToScreen(sh.x, sh.y, w, h, camera)
    const pulse = 0.82 + Math.sin(time * 4.2 + i * 1.7) * 0.18
    drawAdditiveGlow(g, sp.x, sp.y - 26 * scaleFactor, 54 * scaleFactor * pulse, col, 0.32)
    drawPolygon(
      g,
      [
        [sp.x - 14 * scaleFactor, sp.y],
        [sp.x - 3 * scaleFactor, sp.y - 108 * scaleFactor],
        [sp.x + 3 * scaleFactor, sp.y - 108 * scaleFactor],
        [sp.x + 14 * scaleFactor, sp.y],
      ],
      col,
      0.16 * pulse
    )
  }

  // Unopened Treasure Chests shimmering vertical light pillars
  const chests = engine.chests || []
  for (let i = 0; i < chests.length; i += 1) {
    const ch = chests[i]
    if (!ch || ch.opened) continue
    const cp = worldToScreen(ch.x, ch.y, w, h, camera)
    const isMythic = ch.rarity === 'mythic'
    const isLeg = ch.rarity === 'legendary'
    const col = isMythic ? '#ff5e95' : isLeg ? '#ffd266' : '#c87eff'
    const accent = isMythic ? '#ffd66b' : '#fff0b2'
    const shimmer = 0.8 + Math.sin(time * 5 + i * 2.3) * 0.2
    const pillarH = (isMythic ? 175 : isLeg ? 148 : 120) * scaleFactor
    const baseW = (isMythic ? 22 : isLeg ? 18 : 15) * scaleFactor

    drawAdditiveGlow(g, cp.x, cp.y - 12 * scaleFactor, 56 * scaleFactor * shimmer, accent, 0.34)
    g.ellipse(cp.x, cp.y + 2 * scaleFactor, baseW * 1.8, baseW * 0.7).fill({ color: parseColor(col), alpha: 0.26 * shimmer })
    drawPolygon(
      g,
      [
        [cp.x - baseW, cp.y],
        [cp.x - baseW * 0.2, cp.y - pillarH],
        [cp.x + baseW * 0.2, cp.y - pillarH],
        [cp.x + baseW, cp.y],
      ],
      col,
      0.24 * shimmer
    )
    drawPolygon(
      g,
      [
        [cp.x - baseW * 0.45, cp.y],
        [cp.x - 2, cp.y - pillarH * 0.92],
        [cp.x + 2, cp.y - pillarH * 0.92],
        [cp.x + baseW * 0.45, cp.y],
      ],
      accent,
      0.38 * shimmer
    )
    // Rising gold sparkles
    for (let k = 0; k < 4; k += 1) {
      const u = (time * 0.8 + i * 0.3 + k * 0.25) % 1
      const sx = cp.x + Math.sin(time * 3.5 + k * 2.2) * baseW * 0.85
      const sy = cp.y - 8 * scaleFactor - u * pillarH * 0.78
      const r = (3.4 + (1 - u) * 2) * scaleFactor
      drawPolygon(g, [[sx, sy - r], [sx + r * 0.7, sy], [sx, sy + r], [sx - r * 0.7, sy]], accent, Math.sin(u * Math.PI) * 0.85)
    }
  }

  // Orbit Blades energy halos
  const orbitBlades = engine.orbitBlades || []
  for (let i = 0; i < orbitBlades.length; i += 1) {
    const b = orbitBlades[i]
    const bp = worldToScreen(b.x, b.y, w, h, camera)
    drawAdditiveGlow(g, bp.x, bp.y - 12 * scaleFactor, 26 * scaleFactor, b.color || '#7bf0ff', 0.28)
  }

  // Hero aura & shadow
  const hero = engine.hero
  if (hero && !hero.isDead) {
    const hp = worldToScreen(hero.x, hero.y, w, h, camera)
    drawAdditiveGlow(g, hp.x, hp.y - 6 * scaleFactor, 46 * scaleFactor, hero.shield > 0 ? '#5ed8e8' : '#65dfff', 0.24)
    if (hero.dashTimer > 0) {
      drawAdditiveGlow(g, hp.x, hp.y, 64 * scaleFactor, '#8bf3ff', 0.32)
    }
    const chargeRatio = hero.chargeRatio || 0
    if (chargeRatio > 0.02) {
      drawHeroChargeGlow(g, hp, scaleFactor, chargeRatio, Boolean(hero.chargeFull), hero.chargeColor, time)
    }
  }

  // Sentinels glow
  const sentinels = engine.sentinels || []
  for (let i = 0; i < sentinels.length; i += 1) {
    const s = sentinels[i]
    const sp = worldToScreen(s.x, s.y, w, h, camera)
    const flash = (s.fireFlash || s.muzzleFlash || 0) > 0
    drawAdditiveGlow(g, sp.x, sp.y - 18 * scaleFactor, (flash ? 34 : 22) * scaleFactor, s.color || '#ff7a95', flash ? 0.34 : 0.18)
    if (s.taunt === true) {
      drawAdditiveGlow(g, sp.x, sp.y - 8 * scaleFactor, 30 * scaleFactor, '#5ce1ff', 0.16)
    }
  }

  // Mobs, Treasure Imp golden aura, Elite Affix glow & Boss storm aura
  const mobs = engine.mobs || []
  for (let i = 0; i < mobs.length; i += 1) {
    const m = mobs[i]
    if (!isMobRenderable(m)) continue
    const mp = worldToScreen(m.x, m.y, w, h, camera)
    const isBoss = m.kind === 'boss'
    const isImp = m.kind === 'treasure_imp'
    const isTargeted = engine.targetId === m.id
    const baseR = (isBoss ? 86 : m.kind === 'guardian' ? 42 : isImp ? 46 : 32) * scaleFactor
    const glowColor = isImp ? '#ffd866' : (m.color || '#aa6bff')
    drawAdditiveGlow(g, mp.x, mp.y - 4 * scaleFactor, baseR, glowColor, isImp ? 0.36 : isTargeted ? 0.34 : 0.18)

    if (isImp) {
      const shimmer = 0.85 + Math.sin(time * 9 + i) * 0.15
      drawSegmentedArc(g, mp.x, mp.y + 4 * scaleFactor, 32 * scaleFactor * shimmer, 14 * scaleFactor * shimmer, time * 3.4, Math.PI * 2 + time * 3.4, '#ffe27a', 2.2 * scaleFactor, 0.82, 16)
      drawEllipseOutline(g, mp.x, mp.y + 4 * scaleFactor, 22 * scaleFactor, 9 * scaleFactor, '#fff6cc', 1.3 * scaleFactor, 0.65)
    }

    if (m.affix?.color) {
      drawAdditiveGlow(g, mp.x, mp.y + 4 * scaleFactor, 34 * scaleFactor, m.affix.color, 0.22)
      drawEllipseOutline(g, mp.x, mp.y + 6 * scaleFactor, 28 * scaleFactor, 12 * scaleFactor, m.affix.color, 1.8 * scaleFactor, 0.55)
    }

    if (isBoss && (m.phase >= 2 || (m.maxHp > 0 && m.hp / m.maxHp <= 0.5))) {
      const bossId = getBossArchetype(m)
      const pulse = 0.85 + Math.sin(time * 6) * 0.15
      // zone-recoloured bosses (zones 2-4) glow in their zone colours; zone 1 keeps the archetype colours
      const zp = BOSS_ZONE_GLOW[mobZoneIndex(engine)]
      const p2Main = zp ? zp[0] : bossId === 'arbiter' ? '#4fc3ff' : bossId === 'devourer' ? '#d94cff' : '#ff2e63'
      const p2Accent = zp ? zp[1] : bossId === 'arbiter' ? '#ffd870' : bossId === 'devourer' ? '#ff6ea8' : '#ff98b5'
      drawAdditiveGlow(g, mp.x, mp.y, 118 * scaleFactor * pulse, p2Main, 0.28)
      drawSegmentedArc(g, mp.x, mp.y + 12 * scaleFactor, 84 * scaleFactor * pulse, 34 * scaleFactor * pulse, time * 2.1, Math.PI * 2 + time * 2.1, p2Main, 2.6, 0.55, 22)
      drawSegmentedArc(g, mp.x, mp.y + 12 * scaleFactor, 62 * scaleFactor, 25 * scaleFactor, -time * 2.8, Math.PI * 2 - time * 2.8, p2Accent, 1.8, 0.48, 16)
    }
  }

  // Vertical tapered Loot Rarity Light Pillars (with spectacular Mythic crimson-gold pillar + rising sparkles!)
  const drops = engine.lootDrops || []
  for (let i = 0; i < drops.length; i += 1) {
    const drop = drops[i]
    const rarity = drop.rarity || drop.item?.rarity || 'common'
    const isMythic = rarity === 'mythic'
    const isCommon = rarity === 'common'
    const rarityColor = RARITIES[rarity]?.color || RARITIES.common.color
    const hexColor = parseColor(rarityColor)
    const dp = worldToScreen(drop.x, drop.y, w, h, camera)
    const pillarH = (isMythic ? 204 : rarity === 'legendary' ? 148 : rarity === 'epic' ? 112 : rarity === 'rare' ? 84 : 50) * scaleFactor
    const baseW = (isMythic ? 22 : rarity === 'legendary' ? 16 : rarity === 'epic' ? 12 : rarity === 'rare' ? 9 : 6.5) * scaleFactor
    const shimmer = 0.78 + Math.sin(time * 4.5 + i * 1.9) * 0.22
    const beamAlphaMul = isCommon ? 0.62 : 1

    if (isMythic) {
      // Mythic dual-color crimson-gold spectacle
      drawAdditiveGlow(g, dp.x, dp.y - 10 * scaleFactor, 68 * scaleFactor * shimmer, '#ff4d8c', 0.34)
      drawAdditiveGlow(g, dp.x, dp.y - 10 * scaleFactor, 40 * scaleFactor * shimmer, '#ffd666', 0.32)
      g.ellipse(dp.x, dp.y, baseW * 2.2, baseW * 0.85).fill({ color: 0xff4588, alpha: 0.32 * shimmer })
      g.ellipse(dp.x, dp.y, baseW * 1.4, baseW * 0.54).fill({ color: 0xffd666, alpha: 0.38 * shimmer })
      g.ellipse(dp.x, dp.y, baseW * 0.75, baseW * 0.3).fill({ color: 0xffffff, alpha: 0.48 * shimmer })
      drawSegmentedArc(g, dp.x, dp.y, baseW * 1.75, baseW * 0.72, time * 2.4 + i, Math.PI * 2 + time * 2.4 + i, '#ffd666', 2 * scaleFactor, 0.82 * shimmer, 18)

      // Outer crimson-rose tapered light beam
      drawPolygon(
        g,
        [
          [dp.x - baseW * 1.15, dp.y],
          [dp.x - baseW * 0.24, dp.y - pillarH],
          [dp.x + baseW * 0.24, dp.y - pillarH],
          [dp.x + baseW * 1.15, dp.y],
        ],
        '#ff4d8e',
        0.28 * shimmer
      )
      // Mid radiant gold tapered beam
      drawPolygon(
        g,
        [
          [dp.x - baseW * 0.72, dp.y],
          [dp.x - baseW * 0.12, dp.y - pillarH * 0.96],
          [dp.x + baseW * 0.12, dp.y - pillarH * 0.96],
          [dp.x + baseW * 0.72, dp.y],
        ],
        '#ffd666',
        0.34 * shimmer
      )
      // Blinding white-gold inner core
      drawPolygon(
        g,
        [
          [dp.x - baseW * 0.3, dp.y],
          [dp.x - 1.5, dp.y - pillarH * 0.92],
          [dp.x + 1.5, dp.y - pillarH * 0.92],
          [dp.x + baseW * 0.3, dp.y],
        ],
        '#fff9e6',
        0.48 * shimmer
      )
      // Rising diamond sparkles along the Mythic pillar
      for (let k = 0; k < 6; k += 1) {
        const u = (time * 0.85 + i * 0.41 + k * 0.167) % 1
        const sx = dp.x + Math.sin(time * 4.2 + k * 1.9 + i) * baseW * (0.95 - u * 0.45)
        const sy = dp.y - 6 * scaleFactor - u * pillarH * 0.85
        const dr = (4.2 + (1 - u) * 2.2) * scaleFactor
        const sAlpha = Math.sin(u * Math.PI) * 0.92
        const sCol = k % 2 === 0 ? '#ffd86b' : '#ff6ea8'
        drawPolygon(g, [[sx, sy - dr * 1.35], [sx + dr * 0.8, sy], [sx, sy + dr * 1.35], [sx - dr * 0.8, sy]], sCol, sAlpha)
        g.circle(sx, sy, dr * 0.34).fill({ color: 0xffffff, alpha: sAlpha })
      }
    } else {
      // Ground flare
      g.ellipse(dp.x, dp.y, baseW * 1.9, baseW * 0.72).fill({ color: hexColor, alpha: 0.28 * shimmer * beamAlphaMul })
      g.ellipse(dp.x, dp.y, baseW * 0.9, baseW * 0.34).fill({ color: 0xffffff, alpha: 0.35 * shimmer * beamAlphaMul })

      // Outer tapered light beam
      drawPolygon(
        g,
        [
          [dp.x - baseW, dp.y],
          [dp.x - baseW * 0.14, dp.y - pillarH],
          [dp.x + baseW * 0.14, dp.y - pillarH],
          [dp.x + baseW, dp.y],
        ],
        rarityColor,
        0.22 * shimmer * beamAlphaMul
      )
      // Inner bright core beam
      drawPolygon(
        g,
        [
          [dp.x - baseW * 0.38, dp.y],
          [dp.x - 1, dp.y - pillarH * 0.92],
          [dp.x + 1, dp.y - pillarH * 0.92],
          [dp.x + baseW * 0.38, dp.y],
        ],
        '#ffffff',
        0.34 * shimmer * beamAlphaMul
      )
    }
  }

  // Projectile halos
  const projectiles = engine.projectiles || []
  for (let i = 0; i < projectiles.length; i += 1) {
    const proj = projectiles[i]
    const pp = worldToScreen(proj.x, proj.y, w, h, camera)
    const pr = proj.radius || (proj.size ? proj.size * 3.6 : 8)
    drawAdditiveGlow(g, pp.x, pp.y, pr * 2.2 * scaleFactor, proj.color || '#7deeff', 0.28)
  }

  // Ultimate sky-beam, meteor & lightning glow blooms
  const vfxList = engine.vfx || []
  for (let i = 0; i < vfxList.length; i += 1) {
    const fx = vfxList[i]
    const kind = fx.type || fx.kind
    if (kind === 'pillar' || kind === 'skybeam' || kind === 'starfall' || kind === 'ultPillar') {
      const fp = worldToScreen(fx.x, fx.y, w, h, camera)
      const prog = getProgressFromTimed(fx)
      const fade = Math.sin(clamp(prog) * Math.PI)
      drawAdditiveGlow(g, fp.x, fp.y, 70 * scaleFactor, fx.color || '#ffd670', 0.42 * fade)
    } else if (kind === 'meteor') {
      const fp = worldToScreen(fx.x, fx.y, w, h, camera)
      drawMeteorGlow(g, fx, fp, scaleFactor, getProgressFromTimed(fx))
    } else if (kind === 'whirl') {
      const an = followHeroAnchor(fx, engine.hero, 'whirlTimer')
      if (an.active) {
        const wp = worldToScreen(an.x, an.y, w, h, camera)
        drawWhirlGlow(g, wp, ((fx.radius || 10) / 100) * w, scaleFactor, fx.color || '#ffb36b', edgeFade(getProgressFromTimed(fx), 10, 6))
      }
    } else if (kind === 'pierce') {
      if (isNum(fx.x1) && isNum(fx.x2)) {
        const a = worldToScreen(fx.x1, fx.y1, w, h, camera)
        const b = worldToScreen(fx.x2, fx.y2, w, h, camera)
        drawPierceGlow(g, a.x, a.y, b.x, b.y, scaleFactor, getProgressFromTimed(fx), fx.color || '#7deeff')
      }
    } else if (kind === 'parry_stance') {
      const an = followHeroAnchor(fx, engine.hero, 'parryTimer')
      if (an.active) {
        const sp = worldToScreen(an.x, an.y, w, h, camera)
        drawParryStanceGlow(g, sp, scaleFactor, fx.color || '#ffe9a0', edgeFade(getProgressFromTimed(fx), 12, 8))
      }
    } else if (kind === 'parry_success') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const sp = worldToScreen(fx.x, fx.y, w, h, camera)
        drawParrySuccessGlow(g, sp, scaleFactor, getProgressFromTimed(fx), fx.color || '#ffe9a0')
      }
    } else if (kind === 'whirlwind_slash') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const fp = worldToScreen(fx.x, fx.y, w, h, camera)
        drawWhirlwindSlashGlow(g, fp, ((fx.radius || 12) / 100) * w, scaleFactor, getProgressFromTimed(fx), fx.color)
      }
    } else if (kind === 'aftershock') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const fp = worldToScreen(fx.x, fx.y, w, h, camera)
        drawAftershockGlow(g, fx, fp, scaleFactor, getProgressFromTimed(fx))
      }
    } else if (kind === 'guard_burst') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const fp = worldToScreen(fx.x, fx.y, w, h, camera)
        drawGuardBurstGlow(g, fp, ((fx.radius || 16) / 100) * w, scaleFactor, getProgressFromTimed(fx), fx.color)
      }
    } else if (kind === 'support_share') {
      if (isNum(fx.x1) && isNum(fx.y1) && isNum(fx.x2) && isNum(fx.y2)) {
        const a = worldToScreen(fx.x1, fx.y1, w, h, camera)
        const b = worldToScreen(fx.x2, fx.y2, w, h, camera)
        drawSupportShareGlow(g, a.x, a.y, b.x, b.y, scaleFactor, getProgressFromTimed(fx), fx.color)
      }
    } else if (kind === 'dash_cancel') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const p1 = worldToScreen(fx.x, fx.y, w, h, camera)
        const p2 = worldToScreen(isNum(fx.x2) ? fx.x2 : fx.x, isNum(fx.y2) ? fx.y2 : fx.y, w, h, camera)
        drawDashCancelGlow(g, fx, p1, p2, scaleFactor, getProgressFromTimed(fx))
      }
    } else if (kind === 'charge_release') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const fp = worldToScreen(fx.x, fx.y, w, h, camera)
        const rWorld = isNum(fx.radius) && fx.radius > 0 ? fx.radius : 14
        drawChargeReleaseGlow(g, fx, fp, (rWorld / 100) * w, scaleFactor, getProgressFromTimed(fx))
      }
    } else if (kind === 'lightning') {
      const prog = getProgressFromTimed(fx)
      const fade = Math.sin(clamp(prog) * Math.PI)
      const targetPt = Array.isArray(fx.points) && fx.points.length > 0
        ? fx.points[fx.points.length - 1]
        : fx.to || (fx.x2 != null ? { x: fx.x2, y: fx.y2 } : fx)
      if (targetPt && targetPt.x != null) {
        const tp = worldToScreen(targetPt.x, targetPt.y, w, h, camera)
        drawAdditiveGlow(g, tp.x, tp.y, 44 * scaleFactor, fx.color || '#6ceeff', 0.36 * fade)
      }
    }
  }

  // Phase-decoy ground ring + soft glow (the translucent sprite itself is drawn in renderSprites)
  const decoys = engine.decoys || []
  for (let i = 0; i < decoys.length; i += 1) {
    const d = decoys[i]
    if (!d || !isNum(d.x) || !isNum(d.y) || !(d.life > 0)) continue
    const dp = worldToScreen(d.x, d.y, w, h, camera)
    const ds = (0.86 + clamp(dp.y / h) * 0.24) * scaleFactor
    const maxLife = d.maxLife > 0 ? d.maxLife : Math.max(d.life, 0.01)
    drawDecoyGround(g, dp, ds, clamp(d.life / maxLife), d.life, time, i)
    drawDecoyGlow(g, dp, ds, d.life)
  }
}

// ============================================================================
// LAYER 4: Y-SORTED 2.5D ACTORS
// ============================================================================
function drawLootCrystal(g, drop, sx, sy, scale, time) {
  const rarity = drop.rarity || drop.item?.rarity || 'common'
  const isMythic = rarity === 'mythic'
  const color = RARITIES[rarity]?.color || RARITIES.common.color
  const bob = Math.sin(time * 3.8 + (drop.x || 0)) * 4.5 * scale
  const spin = Math.cos(time * 2.6 + (drop.y || 0))
  const wHalf = (5.5 + Math.abs(spin) * 4.5) * scale * (isMythic ? 1.25 : 1)
  const hHalf = (isMythic ? 16.5 : 13) * scale
  const cy = sy - 14 * scale + bob

  g.ellipse(sx, sy, (isMythic ? 13 : 10) * scale, (isMythic ? 5 : 4) * scale).fill({ color: 0x040612, alpha: 0.55 })
  if (isMythic) {
    drawFourPointStar(g, sx, cy, 20 * scale, 5.5 * scale, time * 1.8, '#ffd666', 0.85)
    drawSegmentedArc(g, sx, cy, 16 * scale, 16 * scale, -time * 2.4, Math.PI * 2 - time * 2.4, '#ff6ea8', 1.6 * scale, 0.8, 12)
  }
  drawPolygon(
    g,
    [[sx, cy - hHalf], [sx + wHalf, cy], [sx, cy + hHalf], [sx - wHalf, cy]],
    color,
    0.96,
    isMythic ? '#ffe680' : '#ffffff',
    isMythic ? 1.6 : 1.1,
    0.9
  )
  // Specular facet
  drawPolygon(
    g,
    [[sx, cy - hHalf * 0.78], [sx + wHalf * 0.48, cy - hHalf * 0.05], [sx, cy + hHalf * 0.1], [sx - wHalf * 0.2, cy - hHalf * 0.1]],
    isMythic ? '#fff4b8' : '#ffffff',
    isMythic ? 0.65 : 0.45
  )
}

function drawShrine(g, sh, sx, sy, scale, time) {
  const def = SHRINE_DEFAULTS[sh.kind] || SHRINE_DEFAULTS.fury
  const col = sh.color || def.color
  const S = scale * 1.05
  const bob = Math.sin(time * 3.2 + (sh.x || 0)) * 3.8 * S

  // Ground shadow + hexagonal rune pedestal
  g.ellipse(sx, sy + 5 * S, 20 * S, 7.5 * S).fill({ color: 0x040714, alpha: 0.65 })
  drawPolygon(
    g,
    [
      [sx - 16 * S, sy + 2 * S],
      [sx - 12 * S, sy - 7 * S],
      [sx + 12 * S, sy - 7 * S],
      [sx + 16 * S, sy + 2 * S],
      [sx + 8 * S, sy + 7 * S],
      [sx - 8 * S, sy + 7 * S],
    ],
    '#141a38',
    0.96,
    col,
    1.5 * S,
    0.88
  )
  // Pedestal top glow rim
  drawEllipseOutline(g, sx, sy - 6 * S, 11 * S, 4 * S, '#ffffff', 1.2 * S, 0.58)

  // Floating glowing obelisk crystal
  const cy = sy - 30 * S + bob
  drawPolygon(
    g,
    [
      [sx, cy - 26 * S],
      [sx + 11 * S, cy - 6 * S],
      [sx + 8 * S, cy + 16 * S],
      [sx, cy + 21 * S],
      [sx - 8 * S, cy + 16 * S],
      [sx - 11 * S, cy - 6 * S],
    ],
    '#1a1d3e',
    0.95,
    col,
    2 * S,
    0.96
  )
  // Bright translucent energy crystal core
  drawPolygon(
    g,
    [
      [sx, cy - 22 * S],
      [sx + 7 * S, cy - 4 * S],
      [sx, cy + 15 * S],
      [sx - 7 * S, cy - 4 * S],
    ],
    col,
    0.85,
    '#ffffff',
    1 * S,
    0.8
  )
  drawPolygon(
    g,
    [
      [sx, cy - 17 * S],
      [sx + 3.2 * S, cy - 4 * S],
      [sx, cy + 8 * S],
      [sx - 3.2 * S, cy - 4 * S],
    ],
    '#ffffff',
    0.72
  )

  // Kind-specific floating crest emblem
  if (sh.kind === 'heal') {
    const crossY = cy - 4 * S
    drawPolyline(g, [[sx - 6 * S, crossY], [sx + 6 * S, crossY]], '#eafff5', 3 * S, 0.95)
    drawPolyline(g, [[sx, crossY - 6 * S], [sx, crossY + 6 * S]], '#eafff5', 3 * S, 0.95)
  } else if (sh.kind === 'bomb') {
    drawSegmentedArc(g, sx, cy - 2 * S, 18 * S, 10 * S, time * 3.8, Math.PI * 2 + time * 3.8, '#ffe082', 1.8 * S, 0.9, 10)
    drawFourPointStar(g, sx, cy - 28 * S, 8 * S, 2.5 * S, time * 2.5, '#ffe89a', 0.95)
  } else {
    // Fury twin lightning prongs + radiant crest
    drawFourPointStar(g, sx, cy - 28 * S, 9 * S, 3 * S, -time * 2.8, '#fff2b0', 0.95)
    drawPolyline(g, [[sx - 13 * S, cy - 14 * S], [sx - 18 * S, cy - 24 * S]], col, 2 * S, 0.9)
    drawPolyline(g, [[sx + 13 * S, cy - 14 * S], [sx + 18 * S, cy - 24 * S]], col, 2 * S, 0.9)
  }
}

function drawTreasureChest(g, chest, sx, sy, scale, time) {
  const S = scale * 1.05
  const isMythic = chest.rarity === 'mythic'
  const isLeg = chest.rarity === 'legendary'
  const accent = isMythic ? '#ff5e95' : isLeg ? '#ffd670' : '#c87eff'
  const trim = isMythic ? '#ffe078' : '#ffd870'
  const bounce = Math.abs(Math.sin(time * 3.4 + (chest.x || 0))) * 2.5 * S
  const oy = sy - bounce

  // Ground shadow + golden rune ring
  g.ellipse(sx, sy + 6 * S, 24 * S, 8.5 * S).fill({ color: 0x040714, alpha: 0.65 })
  drawSegmentedArc(g, sx, sy + 5 * S, 27 * S, 10.5 * S, time * 1.6, Math.PI * 2 + time * 1.6, trim, 1.5 * S, 0.72, 16)

  // Lower armored sci-fi chest base
  drawPolygon(
    g,
    [
      [sx - 19 * S, oy - 6 * S],
      [sx + 19 * S, oy - 6 * S],
      [sx + 17 * S, oy + 9 * S],
      [sx - 17 * S, oy + 9 * S],
    ],
    '#1b1736',
    0.98,
    trim,
    2 * S,
    0.95
  )

  // Glowing radiant lid seam (treasure light leaking out!)
  const glowPulse = 0.75 + Math.sin(time * 7.5 + (chest.y || 0)) * 0.25
  drawPolygon(
    g,
    [
      [sx - 19 * S, oy - 6 * S],
      [sx + 19 * S, oy - 6 * S],
      [sx + 20 * S, oy - 11 * S],
      [sx - 20 * S, oy - 11 * S],
    ],
    accent,
    0.85 * glowPulse
  )
  drawPolyline(g, [[sx - 18 * S, oy - 8.5 * S], [sx + 18 * S, oy - 8.5 * S]], '#fffdf0', 2.4 * S, 0.96 * glowPulse)

  // Ornate bevelled sci-fi chest lid
  drawPolygon(
    g,
    [
      [sx - 20 * S, oy - 11 * S],
      [sx - 15 * S, oy - 22 * S],
      [sx + 15 * S, oy - 22 * S],
      [sx + 20 * S, oy - 11 * S],
    ],
    '#2a2252',
    0.98,
    trim,
    2 * S,
    0.96
  )
  // Golden vertical ornamental straps
  drawPolyline(g, [[sx - 11 * S, oy - 21 * S], [sx - 12 * S, oy + 8 * S]], trim, 2.2 * S, 0.9)
  drawPolyline(g, [[sx + 11 * S, oy - 21 * S], [sx + 12 * S, oy + 8 * S]], trim, 2.2 * S, 0.9)
  // Top ridge highlight
  drawPolyline(g, [[sx - 13 * S, oy - 20 * S], [sx + 13 * S, oy - 20 * S]], '#fff7d4', 1.4 * S, 0.82)

  // Pulsing star emblem clasp on front
  const starR = (7.2 + Math.sin(time * 6) * 1.4) * S
  drawFourPointStar(g, sx, oy - 4 * S, starR, starR * 0.34, time * 0.8, '#fff7cc', 0.98)
  g.circle(sx, oy - 4 * S, 3 * S).fill({ color: parseColor(accent), alpha: 0.95 })
}

function getOrbitBladeHeading(blade, hero) {
  if (hero && typeof blade.angle === 'number') {
    const radial = Math.atan2(blade.y - hero.y, blade.x - hero.x)
    const diff = Math.abs(Math.atan2(Math.sin(blade.angle - radial), Math.cos(blade.angle - radial)))
    // If blade.angle tracks orbital angle around hero, orient blade tangentially
    if (diff < 0.75) return blade.angle + Math.PI * 0.5
  }
  return typeof blade.angle === 'number' ? blade.angle : 0
}

function drawOrbitBlade(g, blade, hero, sx, sy, scale, time) {
  const S = scale * 1.05
  const cy = sy - 14 * S
  const col = blade.color || '#7bf0ff'
  const heading = getOrbitBladeHeading(blade, hero)
  const cosA = Math.cos(heading)
  const sinA = Math.sin(heading)
  const px = -sinA
  const py = cosA
  const pt = (fwd, side) => [sx + cosA * fwd * S + px * side * S, cy + sinA * fwd * S + py * side * S]

  // Crisp glowing astral sword polygon
  drawPolygon(
    g,
    [pt(24, 0), pt(12, 4.6), pt(-8, 3.6), pt(-12, 0), pt(-8, -3.6), pt(12, -4.6)],
    col,
    0.94,
    '#ffffff',
    1.2 * S,
    0.92
  )
  // Bright white inner ridge
  drawPolygon(
    g,
    [pt(20, 0), pt(8, 1.8), pt(-8, 1.2), pt(-8, -1.2), pt(8, -1.8)],
    '#ffffff',
    0.95
  )
  // Golden crossguard & diamond hilt
  drawPolyline(g, [pt(-8, -8.5), pt(-8, 8.5)], '#ffd870', 2.8 * S, 0.96)
  drawPolyline(g, [pt(-9, 0), pt(-17, 0)], '#ffe699', 2.2 * S, 0.92)
  const tip = pt(23, 0)
  drawFourPointStar(g, tip[0], tip[1], 5.5 * S, 1.8 * S, time * 5, '#ffffff', 0.9)
}

function drawSentinel(g, s, sx, sy, scale, time) {
  const hover = Math.sin(time * 4.4 + (s.x || 0)) * 4 * scale
  const cy = sy - 20 * scale + hover
  const color = s.color || '#ff7a95'
  const flash = s.fireFlash || s.muzzleFlash || 0

  g.ellipse(sx, sy + 8 * scale, 13 * scale, 4.5 * scale).fill({ color: 0x050814, alpha: 0.48 })

  // Dual counter-rotating halo rings
  drawSegmentedArc(g, sx, cy, 18 * scale, 18 * scale, time * 2.4, Math.PI * 2 + time * 2.4, color, 1.6 * scale, 0.85, 12)
  drawSegmentedArc(g, sx, cy, 12.5 * scale, 12.5 * scale, -time * 3.2, Math.PI * 2 - time * 3.2, '#ffd67a', 1.3 * scale, 0.8, 10)

  // Geometric starlight drone chassis
  drawPolygon(
    g,
    [[sx, cy - 11 * scale], [sx + 8 * scale, cy], [sx, cy + 11 * scale], [sx - 8 * scale, cy]],
    '#241d46',
    0.96,
    color,
    1.4
  )
  drawFourPointStar(g, sx, cy, 5.5 * scale, 2 * scale, time * 1.5, '#fff4fa', 0.95)

  // Side floating energy fins
  drawPolygon(g, [[sx - 12 * scale, cy - 4 * scale], [sx - 18 * scale, cy], [sx - 12 * scale, cy + 4 * scale]], color, 0.78)
  drawPolygon(g, [[sx + 12 * scale, cy - 4 * scale], [sx + 18 * scale, cy], [sx + 12 * scale, cy + 4 * scale]], color, 0.78)

  if (flash > 0) {
    const aim = typeof s.aimAngle === 'number' ? s.aimAngle : 0
    const mx = sx + Math.cos(aim) * 16 * scale
    const my = cy + Math.sin(aim) * 16 * scale
    drawFourPointStar(g, mx, my, 12 * scale * clamp(flash * 3, 0.4, 1.2), 3 * scale, aim, '#fff9d8', 0.95)
  }
}

function drawMob(g, mob, sx, sy, scale, time) {
  const isBoss = mob.kind === 'boss'
  const isHit = (mob.hitFlash || 0) > 0
  const hitStrength = clamp((mob.hitFlash || 0) * 4)
  const bob = Math.sin(time * (isBoss ? 2.2 : 3.6) + (mob.x || 0)) * (isBoss ? 2.4 : 1.6) * scale
  const jitterX = isHit ? Math.sin(time * 82) * 3.5 * hitStrength * scale : 0
  const flip = getFacingSign(mob)
  const S = scale * (isBoss ? 1.44 : mob.kind === 'guardian' ? 1.12 : 0.94)
  const ox = sx + jitterX
  const oy = sy + bob
  const P = (lx, ly) => [ox + lx * S * flip, oy + ly * S]

  g.ellipse(ox, sy + (isBoss ? 26 : 16) * S, (isBoss ? 44 : 23) * S, (isBoss ? 14 : 8) * S).fill({ color: 0x050712, alpha: 0.6 })

  if (mob.kind === 'crawler') {
    // Animated skittering legs
    for (let leg = -1; leg <= 1; leg += 1) {
      const stride = Math.sin(time * 12 + leg * 1.9 + (mob.x || 0)) * 5
      drawPolyline(g, [P(-18 + leg * 9, 4), P(-26 + leg * 11, 16 + stride)], '#b67aff', 2.4 * S, 0.92)
      drawPolyline(g, [P(18 - leg * 9, 4), P(26 - leg * 11, 16 - stride)], '#b67aff', 2.4 * S, 0.92)
    }
    // Armored carapace
    drawPolygon(
      g,
      [P(-30, 5), P(-22, -13), P(-7, -21), P(7, -21), P(22, -13), P(30, 5), P(17, 14), P(0, 10), P(-17, 14)],
      isHit ? '#ffffff' : '#2b1448',
      0.98,
      '#ba7dff',
      1.8
    )
    // Snapping mandibles
    const snap = Math.abs(Math.sin(time * 5 + (mob.y || 0))) * 4
    drawPolyline(g, [P(-9, 10), P(-14 + snap, 21)], '#e9c8ff', 2.6 * S, 0.95)
    drawPolyline(g, [P(9, 10), P(14 - snap, 21)], '#e9c8ff', 2.6 * S, 0.95)
    // Eye cluster
    g.circle(...P(-6, -4), 2.8 * S).fill({ color: 0xf7edff, alpha: 0.95 })
    g.circle(...P(6, -4), 2.8 * S).fill({ color: 0xf7edff, alpha: 0.95 })
    g.circle(...P(0, -8), 2.2 * S).fill({ color: 0x99f2ff, alpha: 0.9 })
  } else if (mob.kind === 'hound') {
    // Sleek predatory body
    drawPolygon(
      g,
      [P(-29, 10), P(-22, -8), P(-7, -15), P(10, -13), P(28, 1), P(16, 15), P(-6, 16)],
      isHit ? '#ffffff' : '#123e59',
      0.98,
      '#6feaff',
      1.8
    )
    // Crystalline dorsal spines
    drawPolygon(g, [P(-20, -8), P(-24, -27), P(-9, -14)], '#55cbe0', 0.95, '#d4ffff', 0.9)
    drawPolygon(g, [P(-7, -13), P(-6, -30), P(4, -14)], '#76e8ff', 0.95, '#ffffff', 0.8)
    drawPolygon(g, [P(13, -10), P(24, -24), P(25, -2)], '#55cbe0', 0.95, '#d4ffff', 0.9)
    // Glowing eye slit & fangs
    drawPolyline(g, [P(5, -4), P(20, 0)], '#efffff', 3.4 * S, 0.98)
    drawPolyline(g, [P(-28, 9), P(-37, 2)], '#66e7ff', 2 * S, 0.7)
  } else if (mob.kind === 'guardian') {
    // Rotating gold shield ring
    drawSegmentedArc(g, ox, oy, 37 * S, 24 * S, time * 1.4, Math.PI * 2 + time * 1.4, '#ffc670', 2.5 * S, 0.88, 18)
    // Hexagonal heavy armor body
    drawPolygon(
      g,
      [P(0, -32), P(22, -18), P(28, 6), P(16, 26), P(0, 33), P(-16, 26), P(-28, 6), P(-22, -18)],
      isHit ? '#ffffff' : '#783f52',
      0.98,
      '#ffc97e',
      2
    )
    drawPolygon(g, [P(0, -21), P(14, -10), P(14, 10), P(0, 20), P(-14, 10), P(-14, -10)], '#331b2b', 0.88, '#ffd999', 1)
    // Glowing core cross
    drawPolyline(g, [P(0, -12), P(0, 12)], '#fff2b2', 5.5 * S, 0.95)
    drawPolyline(g, [P(-12, -2), P(12, -2)], '#fff2b2', 5.5 * S, 0.95)
  } else if (mob.kind === 'treasure_imp') {
    // Shimmering golden Void Treasure Imp fallback
    const shimmer = 1 + Math.sin(time * 16) * 0.08
    drawSegmentedArc(g, ox, oy + 4 * S, 24 * S * shimmer, 11 * S * shimmer, time * 4, Math.PI * 2 + time * 4, '#ffe27a', 2 * S, 0.9, 14)
    drawPolygon(
      g,
      [P(-18, 8), P(-15, -10), P(0, -18), P(15, -10), P(18, 8), P(8, 14), P(-8, 14)],
      isHit ? '#ffffff' : '#d89b28',
      0.98,
      '#fff2a8',
      2
    )
    // Treasure sack on back
    g.circle(...P(-12, -2), 10 * S).fill({ color: 0xffd25c, alpha: 0.95 })
    g.circle(...P(5, -5), 2.8 * S).fill({ color: 0xffffff, alpha: 0.98 })
    g.circle(...P(11, -3), 2.4 * S).fill({ color: 0xfff3a0, alpha: 0.95 })
  } else {
    // BOSS: 深淵鑄王 / 蒼穹審判者 / 緋紅噬星者
    const isPhase2 = mob.phase >= 2 || (mob.maxHp > 0 && mob.hp / mob.maxHp <= 0.5)
    const rimColor = isPhase2 ? '#ff648e' : '#ff9cbd'

    // Outer floating forge-rings
    drawSegmentedArc(g, ox, oy + 4 * S, 58 * S, 36 * S, time * 0.9, Math.PI * 2 + time * 0.9, rimColor, 2.5 * S, 0.85, 24)
    drawSegmentedArc(g, ox, oy - 6 * S, 48 * S, 28 * S, -time * 1.3, Math.PI * 2 - time * 1.3, '#ffd27a', 1.8 * S, 0.72, 18)

    // Twin curved abyssal horns
    drawPolygon(g, [P(-20, -34), P(-38, -64), P(-26, -42), P(-10, -39)], '#4c1630', 0.98, rimColor, 1.5)
    drawPolygon(g, [P(20, -34), P(38, -64), P(26, -42), P(10, -39)], '#4c1630', 0.98, rimColor, 1.5)

    // Main armored titan hull
    drawPolygon(
      g,
      [P(0, -48), P(26, -34), P(44, -6), P(37, 25), P(15, 42), P(0, 49), P(-15, 42), P(-37, 25), P(-44, -6), P(-26, -34)],
      isHit ? '#ffffff' : '#85284f',
      0.98,
      rimColor,
      2.2
    )
    drawPolygon(
      g,
      [P(0, -34), P(20, -20), P(26, 6), P(12, 27), P(-12, 27), P(-26, 6), P(-20, -20)],
      isHit ? '#ffeef4' : '#3a1126',
      0.92,
      '#ffb8d2',
      1.1
    )

    // Pulsing molten furnace core
    const coreR = (11 + Math.sin(time * 6.5) * 2.4) * S
    g.circle(ox, oy - 3 * S, coreR * 1.35).fill({ color: isPhase2 ? 0xff4070 : 0xff80a8, alpha: 0.45 })
    g.circle(ox, oy - 3 * S, coreR).fill({ color: 0xfff5d6, alpha: 0.98 })

    // Orbiting obsidian/crimson shards
    for (let k = 0; k < 4; k += 1) {
      const a = time * (isPhase2 ? 2.5 : 1.6) + (k * Math.PI) / 2
      const sx2 = ox + Math.cos(a) * 52 * S
      const sy2 = oy + Math.sin(a) * 24 * S - 6 * S
      drawPolygon(
        g,
        [[sx2, sy2 - 8 * S], [sx2 + 5 * S, sy2], [sx2, sy2 + 8 * S], [sx2 - 5 * S, sy2]],
        isPhase2 ? '#ff3a6b' : '#b85eff',
        0.95,
        '#ffe8f2',
        1
      )
    }

    // Phase-2 Crimson Crown
    if (isPhase2) {
      const crownY = -58 - Math.sin(time * 4) * 3
      drawPolygon(
        g,
        [
          P(-22, crownY + 10),
          P(-26, crownY - 6),
          P(-12, crownY + 2),
          P(0, crownY - 14),
          P(12, crownY + 2),
          P(26, crownY - 6),
          P(22, crownY + 10),
        ],
        '#ff3565',
        0.92,
        '#ffd6e3',
        1.4
      )
    }
  }

  // Casting ring
  if (mob.action === 'cast') {
    const phase = getActionProgress(mob)
    const castPulse = Math.sin(phase * Math.PI)
    drawSegmentedArc(g, ox, oy + 10 * S, (isBoss ? 64 : 35) * S, (isBoss ? 22 : 12) * S, time * 2, Math.PI * 2 + time * 2, '#ffd6e6', 2 * S, 0.5 + castPulse * 0.45, 18)
  }

  // Stun stars above head when stunned
  if ((mob.stunTimer || 0) > 0) {
    const headY = oy - (isBoss ? 64 : 36) * S
    for (let s = 0; s < 3; s += 1) {
      const a = time * 4.8 + (s * Math.PI * 2) / 3
      const stx = ox + Math.cos(a) * (isBoss ? 24 : 16) * S
      const sty = headY + Math.sin(a) * 6 * S
      drawFourPointStar(g, stx, sty, 5.5 * S, 2 * S, time * 3 + s, '#ffe16b', 0.96)
    }
  }
}

function drawCloakRibbon(g, trailPts, sx, sy, flip, scale, alpha = 0.94, tint = '#272c68', rim = '#8f6cff') {
  if (!trailPts || trailPts.length < 2) return false
  const leftEdge = []
  const rightEdge = []
  for (let i = 0; i < trailPts.length; i += 1) {
    const t = i / Math.max(1, trailPts.length - 1)
    const pt = trailPts[i]
    const halfW = (11 * (1 - t * 0.62) + 2) * scale
    const yOff = (-6 + t * 24) * scale
    leftEdge.push([pt.x - halfW, pt.y + yOff])
    rightEdge.unshift([pt.x + halfW, pt.y + yOff])
  }
  const poly = [...leftEdge, ...rightEdge]
  drawPolygon(g, poly, tint, alpha, rim, 1.1, alpha * 0.95)
  return true
}

function drawHero(g, hero, sx, sy, w, h, camera, scale, time, isAfterimage = false, ghostAlpha = 0.35) {
  const flip = getFacingSign(hero)
  const isAttack = hero.action === 'attack' || hero.action === 'slash' || hero.action === 'ult'
  const isMoving = hero.action === 'move' || Math.hypot(hero.vx || 0, hero.vy || 0) > 1.5
  const isHit = !isAfterimage && (hero.hitFlash || 0) > 0
  const phase = getActionProgress(hero)
  const walk = isMoving && !isAfterimage ? Math.sin(time * 14) : 0
  const breathe = isAfterimage ? 0 : Math.sin(time * 4.2) * 1.1
  const S = scale * 1.12
  const alphaMul = isAfterimage ? ghostAlpha : (hero.iFrames > 0 && Math.floor(time * 24) % 2 === 0 ? 0.65 : 1)
  const P = (lx, ly) => [sx + lx * S * flip, sy + (ly + breathe) * S]

  if (!isAfterimage) {
    g.ellipse(sx, sy + 24 * S, 22 * S, 7.5 * S).fill({ color: 0x050816, alpha: 0.58 })
  }

  // Physics-trailed multi-segment cloak
  let drewTrail = false
  if (Array.isArray(hero.cloakTrail) && hero.cloakTrail.length >= 2) {
    const screenTrail = hero.cloakTrail.map((pt) => worldToScreen(pt.x, pt.y, w, h, camera))
    drewTrail = drawCloakRibbon(
      g,
      screenTrail,
      sx,
      sy,
      flip,
      S,
      isAfterimage ? ghostAlpha * 0.75 : 0.94 * alphaMul,
      isAfterimage ? '#3ce7ff' : '#23285e',
      isAfterimage ? '#9ef6ff' : '#9472ff'
    )
  }
  if (!drewTrail) {
    const sweep = Math.sin(time * 4.8) * 2.5 + (isAttack ? Math.sin(phase * Math.PI) * 8 : 0)
    drawPolygon(
      g,
      [P(-14, -6), P(-22 + sweep * 0.3, 22), P(-9 + sweep * 0.15, 16), P(0, 27), P(9 + sweep * 0.15, 16), P(22 + sweep * 0.3, 22), P(14, -6)],
      isAfterimage ? '#42e8ff' : '#23285e',
      0.94 * alphaMul,
      isAfterimage ? '#9ef6ff' : '#9472ff',
      1.1
    )
  }

  // Greaves / Legs
  drawPolygon(g, [P(-8, 12), P(-2, 16), P(-6, 31 + walk * 2.4), P(-13, 29 + walk * 2.4)], isAfterimage ? '#55e8ff' : '#27356d', alphaMul, '#7fe7ff', 0.9)
  drawPolygon(g, [P(2, 16), P(8, 12), P(13, 29 - walk * 2.4), P(6, 31 - walk * 2.4)], isAfterimage ? '#55e8ff' : '#27356d', alphaMul, '#7fe7ff', 0.9)

  // Layered chest armor & pauldrons
  const armorFill = isAfterimage ? '#55ebff' : isHit ? '#ffffff' : '#4a85d4'
  drawPolygon(g, [P(-12, -6), P(-6, -16), P(6, -16), P(12, -6), P(9, 14), P(0, 19), P(-9, 14)], armorFill, 0.96 * alphaMul, '#c8ffff', 1.1)
  drawPolygon(g, [P(-17, -9), P(-9, -14), P(-7, -3), P(-15, -1)], isAfterimage ? '#72f0ff' : '#d2e8ff', 0.95 * alphaMul, '#7de7ff', 0.9)
  drawPolygon(g, [P(17, -9), P(9, -14), P(7, -3), P(15, -1)], isAfterimage ? '#72f0ff' : '#d2e8ff', 0.95 * alphaMul, '#7de7ff', 0.9)

  // Helm + bright cyan visor
  drawPolygon(g, [P(-8, -16), P(-4, -24), P(5, -24), P(9, -16), P(6, -8), P(-6, -8)], isAfterimage ? '#9cf6ff' : isHit ? '#ffffff' : '#e8ffff', alphaMul, '#aefaff', 0.9)
  drawPolyline(g, [P(-6, -14), P(7, -14)], isAfterimage ? '#ffffff' : '#5ef2ff', 3.2 * S, alphaMul)

  if (!isAfterimage) {
    // Greatsword with dynamic swing angle + crescent slash ribbon
    const aim = typeof hero.aimAngle === 'number' ? hero.aimAngle : (flip < 0 ? Math.PI : 0)
    const swingDir = (hero.comboStep || 0) % 2 === 0 ? 1 : -1
    const swingOffset = isAttack ? (-1.25 + phase * 2.5) * swingDir : -0.55 * flip
    const swordAngle = aim + swingOffset
    const hx = sx + Math.cos(aim) * 11 * S
    const hy = sy + Math.sin(aim) * 6 * S + breathe * S
    const bladeLen = 38 * S
    const bx = hx + Math.cos(swordAngle) * bladeLen
    const by = hy + Math.sin(swordAngle) * bladeLen
    const perpX = -Math.sin(swordAngle) * 3.2 * S
    const perpY = Math.cos(swordAngle) * 3.2 * S

    // Broad greatsword blade polygon
    drawPolygon(
      g,
      [
        [hx - perpX, hy - perpY],
        [hx + Math.cos(swordAngle) * bladeLen * 0.82 - perpX * 0.7, hy + Math.sin(swordAngle) * bladeLen * 0.82 - perpY * 0.7],
        [bx, by],
        [hx + Math.cos(swordAngle) * bladeLen * 0.82 + perpX * 0.7, hy + Math.sin(swordAngle) * bladeLen * 0.82 + perpY * 0.7],
        [hx + perpX, hy + perpY],
      ],
      '#fff4c9',
      0.98,
      '#ff809f',
      1.1
    )
    // Crossguard
    drawPolyline(g, [[hx - perpX * 2.1, hy - perpY * 2.1], [hx + perpX * 2.1, hy + perpY * 2.1]], '#ffd27a', 3 * S, 0.96)

    // Filled crescent energy slash ribbon during attack/skill
    if (isAttack && phase > 0.05 && phase < 0.95) {
      const arcFade = Math.sin(phase * Math.PI)
      const aStart = aim - 1.25 * swingDir
      const aEnd = aim + (-1.25 + phase * 2.5) * swingDir
      const minA = Math.min(aStart, aEnd)
      const maxA = Math.max(aStart, aEnd)
      const slashColor = hero.action === 'slash' ? '#f4b860' : hero.action === 'ult' ? '#ffd670' : '#ff6b92'
      drawCrescentArc(g, sx, sy, 46 * S, 36 * S, minA, maxA, 0.62, slashColor, arcFade * 0.72, 16)
      drawCrescentArc(g, sx, sy, 46 * S, 36 * S, minA, maxA, 0.86, '#fff8de', arcFade * 0.9, 16)
    }

    // Translucent hexagonal Void Aegis barrier dome when shield > 0
    if ((hero.shield || 0) > 0) {
      const shieldPulse = 0.85 + Math.sin(time * 5.2) * 0.15
      const rDome = 34 * S * shieldPulse
      const hexPts = []
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3 + time * 0.4
        hexPts.push([sx + Math.cos(a) * rDome, sy - 2 * S + Math.sin(a) * rDome * 0.88])
      }
      drawPolygon(g, hexPts, '#5ed8e8', 0.16, '#8ff6ff', 1.6, 0.78)
      drawSegmentedArc(g, sx, sy - 2 * S, rDome * 1.08, rDome * 0.95, -time * 1.4, Math.PI * 2 - time * 1.4, '#b8fbff', 1.2, 0.65, 12)
    }
  }
}

const DEATH_TEXTURE_KEY = {
  treasure_imp: 'crawler',
}

function renderDeathSprites(spritePool, textures, w, h, engine, anim, depthScale) {
  const camera = engine.camera || { x: 50, y: 50 }
  for (let i = 0; i < anim.deaths.length; i += 1) {
    const d = anim.deaths[i]
    if (!d.active) continue
    const kindTex = resolveKindTexture(textures, DEATH_TEXTURE_KEY[d.kind] || d.kind, mobZoneIndex(engine))
    const tex = kindTex ? kindTex.tex : textures.crawler
    if (!tex) continue
    const cfg = SPRITE_CONFIG[d.kind] || SPRITE_CONFIG.crawler
    const t = clamp(d.t / d.dur)
    const fade = Math.pow(1 - t, 1.4)
    const p = worldToScreen(d.x, d.y, w, h, camera)
    const s = depthScale(p.y)
    const baseScale = ((cfg.size * s) / Math.max(1, tex.width || 512)) * (kindTex?.scale || 1)
    const sx = baseScale * d.flip * (1 + t * 0.28)
    const sy = baseScale * (1 - t * 0.5)
    const skew = hashNoise(d.seed) * 0.25 * t
    const oy = -t * 6 * s
    spritePool.acquire(tex, p.x, p.y + oy, sx, sy, cfg.anchorX, cfg.anchorY, d.y - 0.2, {
      tint: 0xffffff,
      alpha: fade * 0.85,
      skewX: skew,
    })
    spritePool.acquire(tex, p.x, p.y + oy, sx * 1.04, sy * 1.04, cfg.anchorX, cfg.anchorY, d.y - 0.19, {
      tint: parseColor(d.color),
      alpha: (1 - t) * 0.9,
      skewX: skew,
      blendMode: 'add',
    })
  }
}

// Pierce dash echoes (additive hero ghosts along the dash line) and phase-decoy copies of the hero.
function renderSkillSprites(spritePool, textures, w, h, engine, time, depthScale, camera) {
  const cfg = SPRITE_CONFIG.hero
  const heroFlip = getFacingSign(engine.hero)

  const vfxList = engine.vfx || []
  let echoFx = 0
  for (let i = vfxList.length - 1; i >= 0 && echoFx < 2; i -= 1) {
    const fx = vfxList[i]
    if ((fx.type || fx.kind) !== 'pierce') continue
    if (!isNum(fx.x1) || !isNum(fx.y1) || !isNum(fx.x2) || !isNum(fx.y2)) continue
    const prog = getProgressFromTimed(fx)
    if (prog > 0.85) continue
    echoFx += 1
    const dirFlip = fx.x2 < fx.x1 ? -1 : 1
    for (let k = 0; k < 4; k += 1) {
      const t = (k + 1) / 5
      const wx = fx.x1 + (fx.x2 - fx.x1) * t
      const wy = fx.y1 + (fx.y2 - fx.y1) * t
      const gp = worldToScreen(wx, wy, w, h, camera)
      const s = depthScale(gp.y)
      const baseScale = (cfg.size * s) / Math.max(1, textures.hero.width || 512)
      const alpha = clamp(1 - prog * 1.2) * (0.16 + 0.34 * t)
      if (alpha <= 0.01) continue
      spritePool.acquire(
        textures.hero,
        gp.x,
        gp.y,
        baseScale * dirFlip * 1.08,
        baseScale * 0.94,
        cfg.anchorX,
        cfg.anchorY,
        wy - 0.08,
        { tint: parseColor(fx.color || '#7deeff'), alpha, skewX: -0.28 * dirFlip, blendMode: 'add' }
      )
    }
  }

  const decoys = engine.decoys || []
  for (let i = 0; i < decoys.length; i += 1) {
    const d = decoys[i]
    if (!d || !isNum(d.x) || !isNum(d.y) || !(d.life > 0)) continue
    const dp = worldToScreen(d.x, d.y, w, h, camera)
    const s = depthScale(dp.y)
    const baseScale = (cfg.size * s) / Math.max(1, textures.hero.width || 512)
    const flip = d.facing != null || isNum(d.aimAngle) ? getFacingSign(d) : heroFlip
    const maxLife = d.maxLife > 0 ? d.maxLife : Math.max(d.life, 0.01)
    const age = Math.max(0, maxLife - d.life)
    const fadeIn = clamp(age / 0.18)
    const fadeOut = clamp(d.life / 0.6)
    const flicker = d.life < 0.9 ? 0.65 + 0.35 * (Math.floor(time * 16) % 2) : 1
    const shimmer = 0.88 + 0.12 * Math.sin(time * 9 + i * 2.3)
    const alpha = 0.56 * fadeIn * fadeOut * shimmer * flicker
    const bob = Math.sin(time * 3.1 + i) * 1.6 * s
    const breathe = Math.sin(time * 3.8 + i) * 0.022
    // Slight jittering horizontal skew gives a holographic shimmer
    const skewX = Math.sin(time * 23 + i) * 0.035 * flip
    spritePool.acquire(
      textures.hero,
      dp.x,
      dp.y + bob,
      baseScale * flip * (1 + breathe),
      baseScale * (1 - breathe),
      cfg.anchorX,
      cfg.anchorY,
      d.y - 0.02,
      { tint: 0x9cc8ff, alpha, skewX }
    )
    spritePool.acquire(
      textures.hero,
      dp.x + Math.sin(time * 7 + i) * 2.2 * s,
      dp.y + bob,
      baseScale * flip * 1.05,
      baseScale * 1.02,
      cfg.anchorX,
      cfg.anchorY,
      d.y - 0.019,
      { tint: 0x5fd4ff, alpha: (0.14 + 0.1 * Math.sin(time * 11 + i)) * fadeIn * fadeOut * flicker, blendMode: 'add' }
    )
  }
}

function renderSprites(spritePool, textures, w, h, engine, time, anim) {
  spritePool.beginFrame()
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = clamp(Math.min(w, h) / 760, 0.72, 1.35)
  const depthScale = (sy) => (0.86 + clamp(sy / h) * 0.24) * scaleFactor

  // Hero dash afterimages
  if (textures.hero) {
    const cfg = SPRITE_CONFIG.hero
    const afterimages = engine.afterimages || []
    for (let i = 0; i < afterimages.length; i += 1) {
      const img = afterimages[i]
      const ap = worldToScreen(img.x, img.y, w, h, camera)
      const s = depthScale(ap.y)
      const baseScale = (cfg.size * s) / Math.max(1, textures.hero.width || 512)
      const flip = getFacingSign(img)
      const alpha = typeof img.alpha === 'number'
        ? img.alpha * 0.68
        : img.maxLife ? clamp((img.life || 0) / img.maxLife) * 0.45 : 0.35
      spritePool.acquire(
        textures.hero,
        ap.x,
        ap.y,
        baseScale * flip * 1.06,
        baseScale * 0.96,
        cfg.anchorX,
        cfg.anchorY,
        img.y - 0.1,
        { tint: 0x62ecff, alpha, skewX: -0.18 * flip, blendMode: 'add' }
      )
    }
  }

  // Skills v6: pierce dash echoes + phase decoys (translucent blue-tinted hero copies)
  if (textures.hero) {
    renderSkillSprites(spritePool, textures, w, h, engine, time, depthScale, camera)
  }

  // Dissolving corpses (behind living actors at the same depth)
  renderDeathSprites(spritePool, textures, w, h, engine, anim, depthScale)

  // Mobs, Treasure Imp & Boss sprites with full walk/scurry, windup charge, & strike animations
  const mobs = engine.mobs || []
  const zoneIdx = mobZoneIndex(engine)
  for (let i = 0; i < mobs.length; i += 1) {
    const mob = mobs[i]
    if (!isMobRenderable(mob)) continue
    const st = anim.getMob(mob.id)
    const isBoss = mob.kind === 'boss'
    const isGuardian = mob.kind === 'guardian'
    const isHound = mob.kind === 'hound'
    const isCrawler = mob.kind === 'crawler'
    const isImp = mob.kind === 'treasure_imp'
    const isWindup = (mob.windupTimer || 0) > 0
    const isAttack = (mob.attackAnim || 0) > 0
    const isHit = (mob.hitFlash || 0) > 0
    const isStunned = (mob.stunTimer || 0) > 0 || mobIsStaggered(mob) || (isBoss && mobIsBroken(mob))
    const stt = readMobStatus(mob)
    const isFrozen = stt.frozen
    const isPhase2 = isBoss && (mob.phase || 1) >= 2
    const bossId = isBoss ? getBossArchetype(mob) : null
    const speed = Math.hypot(mob.vx || 0, mob.vy || 0)
    const isMoving = speed > 0.45 && !isWindup && !isStunned && !isFrozen

    // Base art for the kind (borrowed + tinted for kinds without their own art), then the pose image if one exists.
    const kindTex = resolveKindTexture(textures, mob.kind, zoneIdx)
    if (!kindTex) continue
    const posePick = selectPoseTexture(textures, kindTex.key, kindTex.tex, isFrozen ? null : getMobPose(mob), st, time)
    const tex = posePick.tex
    const borrowedTint = kindTex.tint
    const bossRecoloured = isBoss && kindTex.key.startsWith('d:')
    const isStaggered = mobIsStaggered(mob)
    const isBroken = isBoss && mobIsBroken(mob)
    const isEnraged = mobIsEnraged(mob, engine)

    const cfg = SPRITE_CONFIG[mob.kind] || SPRITE_CONFIG.crawler
    const mp = worldToScreen(mob.x, mob.y, w, h, camera)
    const s = depthScale(mp.y)
    const flip = getFacingSign(mob)
    // small per-individual size spread so packs don't look stamped out
    const sizeVar = isBoss ? 1 : 1 + idNoise(mob.id) * 0.05
    const baseScale = ((cfg.size * s) / Math.max(1, tex.width || 512)) * (kindTex.scale || 1) * sizeVar
    const stride = mob.stridePhase || time * 4 + i * 1.7

    let ox = 0
    let oy = 0
    let sxMul = isPhase2 ? 1.07 : 1.0
    let syMul = isPhase2 ? 1.07 : 1.0
    let rot = 0
    let skewX = 0

    if (isImp) {
      // Rapid shimmering scale + zippy golden imp bounce
      const impShimmer = 1 + Math.sin(time * 18 + i * 1.7) * 0.085
      sxMul *= impShimmer
      syMul *= 2 - impShimmer
    }

    if (isFrozen) {
      // Iced over: held perfectly still (no bob, lean, wobble or knockback)
    } else if (isStunned) {
      rot = Math.sin(time * 17) * 0.1
      oy = Math.sin(time * 6) * 1.5 * s
      sxMul *= 0.96
      syMul *= 0.96
    } else if (isAttack) {
      const atkDur = Math.max(0.15, mob.attackDuration || 0.38)
      const prog = clamp(1 - (mob.attackAnim || 0) / atkDur)
      const snap = Math.sin(Math.min(1, prog * 1.35) * Math.PI)
      const lungeA = mob.lungeAngle ?? (flip < 0 ? Math.PI : 0)
      if (isHound) {
        // Mid-air pouncing claw lunge
        ox += Math.cos(lungeA) * snap * 18 * s
        oy += Math.sin(lungeA) * snap * 10 * s - snap * 13 * s
        sxMul *= 1 + snap * 0.22
        syMul *= 1 - snap * 0.14
        skewX = -0.24 * snap * flip
        rot = 0.14 * snap * flip
      } else if (isCrawler || isImp) {
        // Ferocious rear-up & bite snap
        ox += Math.cos(lungeA) * snap * 14 * s
        oy += Math.sin(lungeA) * snap * 7 * s - snap * 6 * s
        sxMul *= 1 + snap * 0.18
        syMul *= 1 - snap * 0.12
        rot = -0.16 * snap * flip
        skewX = -0.18 * snap * flip
      } else if (isGuardian || isBoss) {
        // Heavy downward slam compression
        const slamWave = prog < 0.3 ? (1 - prog / 0.3) : 0
        const squash = Math.sin(Math.min(1, prog * 1.4) * Math.PI)
        oy += -slamWave * 16 * s + squash * 5 * s
        sxMul *= 1 + squash * 0.2
        syMul *= 1 - squash * 0.16
        rot = (isBoss ? 0.08 : 0.1) * squash * flip
      }
      // Motion smear ghost on peak strike
      if (snap > 0.35 && (isHound || isCrawler || isBoss)) {
        spritePool.acquire(
          tex,
          mp.x + ox * 0.45,
          mp.y + oy * 0.45,
          baseScale * flip * sxMul * 0.98,
          baseScale * syMul * 0.98,
          cfg.anchorX,
          cfg.anchorY,
          mob.y - 0.08,
          { tint: parseColor(mob.color || '#ff7a95'), alpha: snap * 0.38, rotation: rot, skewX, blendMode: 'add' }
        )
      }
    } else if (isWindup) {
      const wDur = Math.max(0.2, mob.windupDuration || 1.1)
      const charge = clamp(1 - (mob.windupTimer || 0) / wDur)
      const vib = Math.sin(time * (28 + charge * 42)) * (1.2 + charge * 3.2) * s
      ox += vib
      if (isBoss) {
        oy -= charge * 14 * s
        sxMul *= 1 + charge * 0.12
        syMul *= 1 + charge * 0.14
        rot = Math.sin(time * 22) * 0.045 * charge
      } else if (isGuardian) {
        oy -= 6 * s + charge * 14 * s
        sxMul *= 1 + charge * 0.08
        syMul *= 1 + charge * 0.1
      } else {
        // Coil back before pounce
        ox -= flip * charge * 6 * s
        sxMul *= 1 - charge * 0.12
        syMul *= 1 + charge * 0.12
        skewX = 0.16 * charge * flip
      }
    } else if (isMoving) {
      if (isHound) {
        // Bounding elastic wolf gallop
        const hop = Math.abs(Math.sin(stride))
        oy -= hop * 8.5 * s
        sxMul *= 0.94 + hop * 0.16
        syMul *= 1.07 - hop * 0.13
        skewX = (-0.14 - Math.cos(stride) * 0.08) * flip
        rot = Math.cos(stride) * 0.09 * flip
      } else if (isCrawler || isImp) {
        // Fast insectoid skitter scurry
        const step = Math.sin(stride * (isImp ? 1.45 : 1))
        oy -= Math.abs(step) * (isImp ? 6.4 : 4.2) * s
        sxMul *= 1 + step * 0.09
        syMul *= 1 - step * 0.08
        rot = step * (isImp ? 0.11 : 0.08)
        skewX = -0.1 * flip
      } else if (isBoss) {
        // Heavy titan stomp march
        const stomp = Math.abs(Math.sin(stride))
        oy -= stomp * 6.5 * s
        sxMul *= 1.05 - stomp * 0.07
        syMul *= 0.96 + stomp * 0.06
        rot = Math.sin(stride) * 0.045
      } else {
        // Guardian floating arcane glide
        oy -= 5 * s + Math.sin(stride) * 4.5 * s
        skewX = -0.08 * flip
        rot = 0.04 * flip
      }
    } else {
      // Idle breathing
      const breathe = Math.sin(time * (isBoss ? 2.4 : 3.6) + i * 1.3)
      oy += breathe * (isBoss ? 2.8 : 2.0) * s
      sxMul *= 1 + breathe * 0.025
      syMul *= 1 - breathe * 0.025
    }

    // Renderer-tracked reactions: directional knockback + squash, crit punch, lean, spawn-in
    const hitAmt = st ? st.hit : isHit ? 1 : 0
    const critAmt = st ? st.crit : 0
    if (isFrozen) {
      // no hit reaction motion while frozen (the white hit flash overlay below still plays)
    } else if (st && hitAmt > 0) {
      const kb = hitAmt * hitAmt
      ox += st.hitDx * kb * (isBoss ? 4 : 9) * s
      oy += st.hitDy * kb * 3 * s
      sxMul *= 1 + hitAmt * 0.12
      syMul *= 1 - hitAmt * 0.1
    } else if (isHit) {
      ox += Math.sin(time * 82) * 4.5 * s
      sxMul *= 0.94
      syMul *= 1.06
    }
    if (critAmt > 0) {
      const pop = 1 + critAmt * (isBoss ? 0.05 : 0.12)
      sxMul *= pop
      syMul *= pop
    }
    if (st && isMoving && !isBoss && !isFrozen) {
      rot += st.lean * 0.07
    }
    let spawnAlpha = 1
    if (st && st.age < 0.42) {
      const sp = spawnProgress(st.age)
      const grow = Math.max(0.05, easeOutBack(sp))
      sxMul *= grow
      syMul *= grow
      oy -= (1 - sp) * 16 * s
      spawnAlpha = Math.min(1, sp * 2.2)
    }
    if (st) st.lift = Math.max(0, -oy)

    // Boss phase-2 pulsing aura silhouette
    if (isPhase2) {
      const auraPulse = 1.09 + Math.sin(time * 5.2) * 0.04
      spritePool.acquire(
        tex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul * auraPulse,
        baseScale * syMul * auraPulse,
        cfg.anchorX,
        cfg.anchorY,
        mob.y - 0.03,
        { tint: parseColor(mob._phase2Color || mob.color || '#ff3864'), alpha: 0.26 + Math.sin(time * 5.2) * 0.1, rotation: rot, skewX, blendMode: 'add' }
      )
    }

    let tint = 0xffffff
    if (isFrozen) tint = 0xb8e6ff
    else if (isHit) tint = isImp ? 0xffffff : 0xffdde8
    else if (isBroken) tint = 0x7d8aa6
    else if (isStaggered) tint = 0xc9b4ff
    else if (isStunned) tint = 0x99b8d9
    else if (isImp) tint = 0xffe37a
    // A boss using its zone recolour (derived art) is already coloured: only light warm/red shifts
    else if (isWindup) tint = isBoss ? (bossRecoloured ? 0xffead2 : bossId === 'arbiter' ? 0xc4f2ff : 0xff9ec2) : 0xffe4a8
    else if (isPhase2) tint = bossRecoloured ? 0xffd8d8 : bossId === 'arbiter' ? 0xb5eeff : bossId === 'devourer' ? 0xff7eb6 : 0xffb3c8
    else if (isBoss) tint = bossRecoloured ? 0xffffff : bossId === 'arbiter' ? 0x9ee8ff : bossId === 'devourer' ? 0xff9bc2 : 0xffffff
    else if (borrowedTint != null) tint = borrowedTint
    if (isEnraged && !isHit && !isBroken) tint = mixTint(tint, 0xff4a4a, 0.35 + Math.sin(time * 9) * 0.12)
    if (!isFrozen && (stt.burn > 0 || stt.shock > 0 || stt.chill > 0)) tint = statusSpriteTint(tint, stt, time)

    // Pose change: brief pop, and the outgoing pose fades out on top
    if (posePick.pop > 0) {
      const pp = 1 + posePick.pop * 0.07
      sxMul *= pp
      syMul *= pp
    }

    // Shimmering additive golden aura duplicate behind Treasure Imp
    if (isImp) {
      const shimmerAlpha = 0.28 + Math.sin(time * 14 + i) * 0.14
      spritePool.acquire(
        tex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul * 1.12,
        baseScale * syMul * 1.12,
        cfg.anchorX,
        cfg.anchorY,
        mob.y - 0.05,
        { tint: 0xffd866, alpha: shimmerAlpha, rotation: rot, skewX, blendMode: 'add' }
      )
    }

    // Elite: affix-coloured rim light (an additive, slightly larger copy behind the sprite)
    if (mob.affix?.color && !isBoss && !isImp) {
      const rim = 0.34 + Math.sin(time * 4.2 + i) * 0.1
      spritePool.acquire(
        tex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul * 1.08,
        baseScale * syMul * 1.08,
        cfg.anchorX,
        cfg.anchorY,
        mob.y - 0.04,
        { tint: parseColor(mob.affix.color), alpha: rim * spawnAlpha, rotation: rot, skewX, blendMode: 'add' }
      )
    }

    spritePool.acquire(
      tex,
      mp.x + ox,
      mp.y + oy,
      baseScale * flip * sxMul,
      baseScale * syMul,
      cfg.anchorX,
      cfg.anchorY,
      mob.y,
      { tint, alpha: (isStunned ? 0.88 : 1) * spawnAlpha, rotation: rot, skewX }
    )
    if (posePick.prevTex && posePick.fade > 0) {
      spritePool.acquire(
        posePick.prevTex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul,
        baseScale * syMul,
        cfg.anchorX,
        cfg.anchorY,
        mob.y + 0.0005,
        { tint, alpha: posePick.fade * spawnAlpha, rotation: rot, skewX }
      )
    }
    // Frozen: cold additive sheen over the held sprite (the ice shell is drawn in renderMobStatusFx)
    if (isFrozen) {
      spritePool.acquire(
        tex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul * 1.03,
        baseScale * syMul * 1.03,
        cfg.anchorX,
        cfg.anchorY,
        mob.y + 0.0015,
        { tint: 0x9fe0ff, alpha: 0.38 + Math.sin(time * 5 + i) * 0.06, rotation: rot, skewX, blendMode: 'add' }
      )
    }
    // Enrage: hot additive rim
    if (isEnraged) {
      spritePool.acquire(
        tex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul * 1.05,
        baseScale * syMul * 1.05,
        cfg.anchorX,
        cfg.anchorY,
        mob.y - 0.04,
        { tint: 0xff3a30, alpha: 0.22 + Math.sin(time * 9) * 0.08, rotation: rot, skewX, blendMode: 'add' }
      )
    }

    // White hit flash / golden crit flash overlays
    if (hitAmt > 0.04) {
      spritePool.acquire(
        tex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul,
        baseScale * syMul,
        cfg.anchorX,
        cfg.anchorY,
        mob.y + 0.001,
        { tint: 0xffffff, alpha: hitAmt * 0.7, rotation: rot, skewX, blendMode: 'add' }
      )
    }
    if (critAmt > 0.04) {
      spritePool.acquire(
        tex,
        mp.x + ox,
        mp.y + oy,
        baseScale * flip * sxMul * 1.06,
        baseScale * syMul * 1.06,
        cfg.anchorX,
        cfg.anchorY,
        mob.y + 0.002,
        { tint: 0xffd879, alpha: critAmt * 0.6, rotation: rot, skewX, blendMode: 'add' }
      )
    }
  }

  // Sentinels
  if (textures.sentinel) {
    const cfg = SPRITE_CONFIG.sentinel
    const sentinels = engine.sentinels || []
    for (let i = 0; i < sentinels.length; i += 1) {
      const sen = sentinels[i]
      const sp = worldToScreen(sen.x, sen.y, w, h, camera)
      const s = depthScale(sp.y)
      const baseScale = (cfg.size * s) / Math.max(1, textures.sentinel.width || 512)
      const bob = Math.sin(time * 4.8 + i * 2.1) * 5.5 * s
      const aimCos = typeof sen.aimAngle === 'number' ? Math.cos(sen.aimAngle) : 1
      const flip = aimCos < 0 ? -1 : 1
      const recoil = (sen.fireFlash || 0) > 0 ? -Math.cos(sen.aimAngle || 0) * 5 * s : 0
      const flashScale = (sen.fireFlash || 0) > 0 ? 1.15 : 1
      spritePool.acquire(
        textures.sentinel,
        sp.x + recoil,
        sp.y - 16 * s + bob,
        baseScale * flip * flashScale,
        baseScale * flashScale,
        cfg.anchorX,
        cfg.anchorY,
        sen.y,
        { tint: (sen.fireFlash || 0) > 0 ? 0xffd6e6 : 0xffffff, alpha: 0.96, rotation: Math.sin(time * 3 + i) * 0.08 }
      )
    }
  }

  // Hero sprite with Anticipation -> Strike -> Follow-Through, Run Stride, & Per-Skill Animations
  const hero = engine.hero
  if (hero && !hero.isDead && textures.hero) {
    const cfg = SPRITE_CONFIG.hero
    const hp = worldToScreen(hero.x, hero.y, w, h, camera)
    const s = depthScale(hp.y)
    const baseScale = (cfg.size * s) / Math.max(1, textures.hero.width || 512)
    const flip = getFacingSign(hero)
    const speed = Math.hypot(hero.vx || 0, hero.vy || 0)
    const isMoving = speed > 0.45
    const act = hero.action || 'idle'
    const phase = hero.actionDuration ? clamp(1 - (hero.actionTimer || 0) / hero.actionDuration) : 1
    const aim = typeof hero.aimAngle === 'number' ? hero.aimAngle : (flip < 0 ? Math.PI : 0)

    let ox = 0
    let oy = 0
    let sxMul = 1
    let syMul = 1
    let rot = 0
    let skewX = 0
    let tint = 0xffffff
    const parryOn = (hero.parryTimer || 0) > 0
    const whirlOn = !parryOn && (hero.whirlTimer || 0) > 0

    if (parryOn) {
      // Braced guard stance: crouched, leaning into the block, with a faint tremble
      const brace = Math.min(1, (hero.parryTimer || 0) * 14)
      ox -= Math.cos(aim) * 3 * s * brace
      oy += 2.5 * s * brace + Math.sin(time * 60) * 0.5 * s
      sxMul = 1 + 0.07 * brace
      syMul = 1 - 0.07 * brace
      skewX = 0.1 * brace * flip
      rot = -0.05 * brace * flip
      tint = 0xe6f4ff
    } else if (whirlOn) {
      // Spin about the vertical axis (width flips through a thin edge-on frame) + additive spin ghosts
      const spin = time * 18
      const cs = Math.cos(spin)
      const width = 0.3 + 0.7 * Math.abs(cs)
      sxMul = width * (cs < 0 ? -1 : 1)
      syMul = 1 + (1 - Math.abs(cs)) * 0.04
      oy -= 3 * s
      tint = 0xffe2c0
      for (let k = 1; k <= 2; k += 1) {
        const gcs = Math.cos(spin - k * 0.9)
        spritePool.acquire(
          textures.hero,
          hp.x,
          hp.y + oy,
          baseScale * flip * (0.3 + 0.7 * Math.abs(gcs)) * (gcs < 0 ? -1 : 1),
          baseScale,
          cfg.anchorX,
          cfg.anchorY,
          hero.y - 0.04 * k,
          { tint: k === 1 ? 0xffc27a : 0xff8a5a, alpha: 0.34 / k, blendMode: 'add' }
        )
      }
    } else if (act === 'attack' || act === 'slash') {
      // 3-Stage Anticipation (0..0.20) -> Explosive Strike (0.20..0.64) -> Recovery (0.64..1.0)
      const isSkillSlash = act === 'slash'
      const combo = hero.comboStep || 0
      if (phase < 0.2) {
        const t = phase / 0.2
        ox -= Math.cos(aim) * t * 7 * s
        oy += t * 2 * s
        sxMul = 1 - t * 0.1
        syMul = 1 + t * 0.09
        skewX = 0.16 * t * flip
        rot = -0.1 * t * flip
      } else if (phase < 0.65) {
        const t = (phase - 0.2) / 0.45
        const snap = Math.sin(t * Math.PI)
        const lungeDist = isSkillSlash ? 22 : combo === 2 ? 18 : 14
        ox += Math.cos(aim) * snap * lungeDist * s
        oy += Math.sin(aim) * snap * (lungeDist * 0.55) * s - snap * (isSkillSlash ? 6 : 3) * s
        sxMul = 1 + snap * (isSkillSlash ? 0.22 : 0.16)
        syMul = 1 - snap * (isSkillSlash ? 0.14 : 0.1)
        skewX = -(isSkillSlash ? 0.28 : 0.22) * snap * flip
        rot = (combo === 1 ? -0.16 : 0.18) * snap * flip

        // Additive motion-smear slash ghost(s)
        const ghostColor = isSkillSlash ? 0xffcc66 : combo === 1 ? 0x6ef0ff : combo === 2 ? 0xd496ff : 0xff92ad
        spritePool.acquire(
          textures.hero,
          hp.x + ox * 0.35,
          hp.y + oy * 0.35,
          baseScale * flip * sxMul * 0.98,
          baseScale * syMul,
          cfg.anchorX,
          cfg.anchorY,
          hero.y - 0.06,
          { tint: ghostColor, alpha: snap * 0.46, rotation: rot * 0.7, skewX: skewX * 1.15, blendMode: 'add' }
        )
      } else {
        const t = 1 - (phase - 0.65) / 0.35
        sxMul = 1 + t * 0.05
        syMul = 1 - t * 0.04
        skewX = -0.08 * t * flip
      }
      if (isSkillSlash) tint = 0xfff0c4
    } else if (act === 'nova') {
      // Leap upward gathering violet gravity, then slam down!
      if (phase < 0.48) {
        const t = Math.sin((phase / 0.48) * Math.PI * 0.5)
        oy -= t * 18 * s
        sxMul = 1 - t * 0.08
        syMul = 1 + t * 0.12
        rot = -0.08 * t * flip
      } else {
        const t = (phase - 0.48) / 0.52
        const slam = Math.sin(t * Math.PI)
        oy += slam * 4 * s
        sxMul = 1 + slam * 0.22
        syMul = 1 - slam * 0.18
      }
      tint = 0xe3c2ff
    } else if (act === 'heal') {
      const lift = Math.sin(phase * Math.PI)
      oy -= lift * 12 * s
      sxMul = 1 - lift * 0.04
      syMul = 1 + lift * 0.08
      tint = 0xb8ffd8
    } else if (act === 'shield' || act === 'summon' || act === 'cast') {
      const pop = Math.sin(phase * Math.PI)
      oy -= pop * 8 * s
      sxMul = 1 + pop * 0.08
      syMul = 1 + pop * 0.06
      tint = act === 'shield' ? 0xb4f7ff : 0xffcce0
    } else if (act === 'ult') {
      // Dramatic high levitation during Astral Judgment
      const hover = Math.sin(Math.min(1, phase * 1.15) * Math.PI)
      oy -= hover * 24 * s + Math.sin(time * 12) * 2.5 * s
      sxMul = 1 + hover * 0.08
      syMul = 1 + hover * 0.1
      tint = 0xfff3be
      // Golden radiant duplicate aura
      spritePool.acquire(
        textures.hero,
        hp.x,
        hp.y + oy,
        baseScale * flip * (sxMul + 0.09),
        baseScale * (syMul + 0.09),
        cfg.anchorX,
        cfg.anchorY,
        hero.y - 0.05,
        { tint: 0xffd670, alpha: hover * 0.42, blendMode: 'add' }
      )
    } else if (isMoving) {
      // Expressive 2-beat running stride with lean, hop & foot-plant squash-stretch
      const stride = hero.stridePhase || time * 11
      const hop = Math.abs(Math.sin(stride))
      const plant = 1 - hop
      oy -= hop * 7.2 * s
      sxMul = 0.95 + plant * 0.11
      syMul = 1.06 - plant * 0.11
      skewX = (-0.15 - Math.sin(stride) * 0.05) * flip
      rot = (0.06 + Math.cos(stride) * 0.05) * flip + anim.hero.lean * 0.05
    } else {
      // Calm combat-ready breathing
      const breathe = Math.sin(time * 3.8)
      oy += breathe * 1.6 * s
      sxMul = 1 + breathe * 0.022
      syMul = 1 - breathe * 0.022
    }

    const hs = anim.hero
    const heroHit = hs.hit
    if (heroHit > 0) {
      const kb = heroHit * heroHit
      tint = 0xff98aa
      ox += hs.hitDx * kb * 8 * s
      oy += hs.hitDy * kb * 3 * s
      sxMul *= 1 + heroHit * 0.08
      syMul *= 1 - heroHit * 0.08
    } else if ((hero.hitFlash || 0) > 0) {
      tint = 0xff98aa
      ox += Math.sin(time * 80) * 3.5 * s
    } else if ((hero.iFrames || 0) > 0 && act !== 'ult') {
      tint = 0xa8f5ff
    }
    let spawnAlpha = 1
    if (hs.age < 0.42) {
      const sp = spawnProgress(hs.age)
      const grow = Math.max(0.05, easeOutBack(sp))
      sxMul *= grow
      syMul *= grow
      spawnAlpha = Math.min(1, sp * 2.2)
    }
    hs.lift = Math.max(0, -oy)

    const heroPose = selectPoseTexture(textures, 'hero', textures.hero, getHeroPose(hero, phase), hs, time)
    const heroTex = heroPose.tex
    if (heroPose.pop > 0) {
      sxMul *= 1 + heroPose.pop * 0.05
      syMul *= 1 + heroPose.pop * 0.05
    }
    const heroAlpha = ((hero.iFrames || 0) > 0 ? 0.86 : 1) * spawnAlpha
    const chargeRatio = clamp(hero.chargeRatio || 0)
    if (chargeRatio > 0.02) {
      const chargeFull = Boolean(hero.chargeFull)
      const chargeTint = chargeFull ? 0xffe49a : parseColor(hero.chargeColor || '#ffd870')
      const chargePulse = chargeFull ? 0.5 + 0.5 * Math.sin(time * 14) : 0
      const auraScale = 1.04 + 0.07 * chargeRatio + 0.04 * chargePulse
      spritePool.acquire(
        heroTex,
        hp.x + ox,
        hp.y + oy,
        baseScale * flip * sxMul * auraScale,
        baseScale * syMul * auraScale,
        cfg.anchorX,
        cfg.anchorY,
        hero.y - 0.05,
        {
          tint: chargeTint,
          alpha: (0.18 + 0.3 * chargeRatio + 0.16 * chargePulse) * spawnAlpha,
          rotation: rot,
          skewX,
          blendMode: 'add',
        }
      )
      if (tint === 0xffffff) {
        tint = mixTint(tint, chargeTint, chargeFull ? 0.32 + 0.12 * chargePulse : 0.24 * chargeRatio)
      }
    }
    // Gear look: an active set (2+ pieces) or legendary/mythic gear shows as a rim light
    const look = getGearLook(engine.equipment)
    if (chargeRatio <= 0.02 && (look.setCount >= 2 || look.rank >= 4)) {
      const strength = look.setCount >= 4 ? 0.3 : look.setCount >= 2 ? 0.2 : 0.16
      spritePool.acquire(
        heroTex,
        hp.x + ox,
        hp.y + oy,
        baseScale * flip * sxMul * 1.06,
        baseScale * syMul * 1.06,
        cfg.anchorX,
        cfg.anchorY,
        hero.y - 0.05,
        {
          tint: parseColor(look.color),
          alpha: (strength + Math.sin(time * 3.1) * 0.06) * spawnAlpha,
          rotation: rot,
          skewX,
          blendMode: 'add',
        }
      )
    }
    spritePool.acquire(
      heroTex,
      hp.x + ox,
      hp.y + oy,
      baseScale * flip * sxMul,
      baseScale * syMul,
      cfg.anchorX,
      cfg.anchorY,
      hero.y,
      { tint, alpha: heroAlpha, rotation: rot, skewX }
    )
    drawHeroLookLayers(
      spritePool,
      textures,
      engine,
      heroPoseOf(textures, heroTex),
      hp.x + ox,
      hp.y + oy,
      baseScale * flip * sxMul,
      baseScale * syMul,
      cfg,
      hero.y,
      { tint, alpha: heroAlpha, rotation: rot, skewX }
    )
    if (heroPose.prevTex && heroPose.fade > 0) {
      spritePool.acquire(
        heroPose.prevTex,
        hp.x + ox,
        hp.y + oy,
        baseScale * flip * sxMul,
        baseScale * syMul,
        cfg.anchorX,
        cfg.anchorY,
        hero.y + 0.0005,
        { tint, alpha: heroPose.fade * heroAlpha, rotation: rot, skewX }
      )
    }
    if (heroHit > 0.04) {
      spritePool.acquire(
        heroTex,
        hp.x + ox,
        hp.y + oy,
        baseScale * flip * sxMul,
        baseScale * syMul,
        cfg.anchorX,
        cfg.anchorY,
        hero.y + 0.001,
        { tint: 0xffffff, alpha: heroHit * 0.6, rotation: rot, skewX, blendMode: 'add' }
      )
    }
  }
}

// Combat-v5 per-mob state overlays (actor layer, above the sprite):
// warden shield bubble, hound miss-stagger swirl, boss BREAK cracks + countdown.
function drawMobCombatState(g, mob, px, py, s, time) {
  const isBoss = mob.kind === 'boss'
  const bodyH = isBoss ? 120 : mob.kind === 'guardian' || mob.kind === 'warden' ? 62 : 42
  const cy = py - bodyH * 0.5 * s

  const shield = mobShieldAmount(mob)
  if (shield > 0) {
    const r = (isBoss ? 82 : mob.kind === 'guardian' ? 46 : 36) * s
    const pulse = 1 + Math.sin(time * 5 + (mob.x || 0)) * 0.035
    const frac = mob.maxHp > 0 ? clamp(shield / (mob.maxHp * 0.25)) : 1
    g.ellipse(px, cy, r * pulse, r * 0.92 * pulse).fill({ color: 0xc48bff, alpha: 0.08 + frac * 0.08 })
    drawEllipseOutline(g, px, cy, r * pulse, r * 0.92 * pulse, '#e2c2ff', 1.6 * s, 0.45 + frac * 0.4)
    drawSegmentedArc(g, px, cy, r * 1.04, r * 0.96, time * 1.8, time * 1.8 + Math.PI * 2 * frac, '#f3e4ff', 2 * s, 0.75, 10)
  }

  if (!isBoss && mobIsStaggered(mob)) {
    // Dizzy swirl + small purple stars: this is the punish window
    const hy = py - (bodyH + 14) * s
    drawSegmentedArc(g, px, hy, 16 * s, 6 * s, time * 6, time * 6 + Math.PI * 1.6, '#c9a2ff', 2 * s, 0.9, 8)
    for (let k = 0; k < 3; k += 1) {
      const a = time * 5 + (k * Math.PI * 2) / 3
      drawFourPointStar(g, px + Math.cos(a) * 18 * s, hy + Math.sin(a) * 6 * s, 5 * s, 2 * s, time * 3, '#e7d3ff', 0.95)
    }
  }

  if (isBoss && mobIsBroken(mob)) {
    const prog = mobBrokenProgress(mob)
    // Jagged cracks across the body
    for (let k = 0; k < 5; k += 1) {
      const seed = (mob.id ? String(mob.id).length : 3) * 13 + k * 7
      const a0 = hashNoise(seed) * Math.PI * 2
      const pts = [[px, cy]]
      let x = px
      let y = cy
      for (let j = 0; j < 4; j += 1) {
        const a = a0 + (hashNoise(seed + j * 3) - 0.5) * 1.1
        x += Math.cos(a) * 16 * s
        y += Math.sin(a) * 14 * s
        pts.push([x, y])
      }
      drawPolyline(g, pts, '#fff4d6', 2.2 * s, 0.85)
      drawPolyline(g, pts, '#ffb347', 4.5 * s, 0.25)
    }
    // Countdown ring at the feet
    drawEllipseOutline(g, px, py + 4 * s, 70 * s, 26 * s, '#5c6680', 3 * s, 0.6)
    drawSegmentedArc(g, px, py + 4 * s, 70 * s, 26 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog, '#ffd34d', 3.4 * s, 0.95, 24)
  }
}

function renderActors(g, w, h, engine, time, textures = {}) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = clamp(Math.min(w, h) / 760, 0.72, 1.35)
  const depthScale = (sy) => (0.86 + clamp(sy / h) * 0.24) * scaleFactor

  // Cyan Dash Afterimages (fallback only if hero texture not loaded)
  if (!textures.hero) {
    const afterimages = engine.afterimages || []
    for (let i = 0; i < afterimages.length; i += 1) {
      const img = afterimages[i]
      const ap = worldToScreen(img.x, img.y, w, h, camera)
      const alpha = typeof img.alpha === 'number'
        ? img.alpha
        : img.maxLife ? clamp((img.life || 0) / img.maxLife) * 0.5 : 0.35
      drawHero(g, img, ap.x, ap.y, w, h, camera, depthScale(ap.y), time, true, alpha)
    }
  }

  // Collect all Y-sorted procedural actors (or overlays for textured actors)
  const entries = []
  const chests = engine.chests || []
  for (let i = 0; i < chests.length; i += 1) {
    if (chests[i] && !chests[i].opened) {
      entries.push({ type: 'chest', y: chests[i].y, data: chests[i] })
    }
  }
  const shrines = engine.shrines || []
  for (let i = 0; i < shrines.length; i += 1) {
    if (shrines[i] && shrines[i].active !== false) {
      entries.push({ type: 'shrine', y: shrines[i].y, data: shrines[i] })
    }
  }
  const orbitBlades = engine.orbitBlades || []
  for (let i = 0; i < orbitBlades.length; i += 1) {
    entries.push({ type: 'blade', y: orbitBlades[i].y, data: orbitBlades[i] })
  }
  const drops = engine.lootDrops || []
  for (let i = 0; i < drops.length; i += 1) {
    entries.push({ type: 'loot', y: drops[i].y, data: drops[i] })
  }
  const sentinels = engine.sentinels || []
  for (let i = 0; i < sentinels.length; i += 1) {
    if (!textures.sentinel) {
      entries.push({ type: 'sentinel', y: sentinels[i].y, data: sentinels[i] })
    }
  }
  const mobs = engine.mobs || []
  for (let i = 0; i < mobs.length; i += 1) {
    if (isMobRenderable(mobs[i])) entries.push({ type: 'mob', y: mobs[i].y, data: mobs[i] })
  }
  if (engine.hero && !engine.hero.isDead) {
    entries.push({ type: 'hero', y: engine.hero.y, data: engine.hero })
  }

  entries.sort((a, b) => a.y - b.y)

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]
    const p = worldToScreen(entry.data.x, entry.data.y, w, h, camera)
    const s = depthScale(p.y)
    if (entry.type === 'chest') {
      drawTreasureChest(g, entry.data, p.x, p.y, s, time)
    } else if (entry.type === 'shrine') {
      drawShrine(g, entry.data, p.x, p.y, s, time)
    } else if (entry.type === 'blade') {
      drawOrbitBlade(g, entry.data, engine.hero, p.x, p.y, s, time)
    } else if (entry.type === 'loot') {
      drawLootCrystal(g, entry.data, p.x, p.y, s, time)
    } else if (entry.type === 'sentinel') {
      drawSentinel(g, entry.data, p.x, p.y, s, time)
    } else if (entry.type === 'mob') {
      const mob = entry.data
      const isImp = mob.kind === 'treasure_imp'
      const hasMobTex = Boolean(resolveKindTexture(textures, mob.kind, mobZoneIndex(engine)))

      // Elite affix colored ring at feet
      if (mob.affix?.color) {
        const rx = (mob.kind === 'boss' ? 56 : mob.kind === 'guardian' ? 32 : 25) * s
        const ry = rx * 0.42
        drawSegmentedArc(g, p.x, p.y + 6 * s, rx, ry, time * 2.2, Math.PI * 2 + time * 2.2, mob.affix.color, 2.2 * s, 0.85, 16)
      }

      // Chill/frozen visuals are drawn by renderMobStatusFx (render/statusFx.js);
      // the engine's legacy frostTimer only mirrors the chill timer now.

      if (hasMobTex) {
        // Treasure Imp floating golden crown + sparkles over gold-tinted sprite
        if (isImp) {
          const crownY = p.y - 52 * s + Math.sin(time * 8 + i) * 3 * s
          drawPolygon(
            g,
            [
              [p.x - 10 * s, crownY + 5 * s],
              [p.x - 12 * s, crownY - 4 * s],
              [p.x - 4 * s, crownY + 1 * s],
              [p.x, crownY - 8 * s],
              [p.x + 4 * s, crownY + 1 * s],
              [p.x + 12 * s, crownY - 4 * s],
              [p.x + 10 * s, crownY + 5 * s],
            ],
            '#ffd866',
            0.96,
            '#fff8d6',
            1.2 * s
          )
          for (let k = 0; k < 3; k += 1) {
            const a = time * 4.5 + (k * Math.PI * 2) / 3
            drawFourPointStar(g, p.x + Math.cos(a) * 24 * s, p.y - 24 * s + Math.sin(a) * 10 * s, 5 * s, 1.8 * s, time * 4, '#fff4b0', 0.92)
          }
        }
        // Draw windup charge converging streaks, stun stars, or boss forge charge rings
        if ((mob.windupTimer || 0) > 0) {
          const wDur = Math.max(0.2, mob.windupDuration || 1.1)
          const charge = clamp(1 - (mob.windupTimer || 0) / wDur)
          const cy = p.y - (mob.kind === 'boss' ? 70 : mob.kind === 'guardian' ? 46 : 28) * s
          const rRing = (mob.kind === 'boss' ? 68 : 36) * s * (1.2 - charge * 0.45)
          const cCol = mob.kind === 'boss' ? '#ff5286' : mob.kind === 'guardian' ? '#ffd066' : mob.color
          drawSegmentedArc(g, p.x, cy, rRing, rRing * 0.85, time * 4, time * 4 + Math.PI * 2, cCol, 2.2 * s, 0.45 + charge * 0.5, 16)
          for (let k = 0; k < 6; k += 1) {
            const a = time * 2.5 + (k * Math.PI) / 3
            const rOut = rRing * 1.35
            const rIn = rRing * (0.25 + (1 - charge) * 0.5)
            drawPolyline(g, [[p.x + Math.cos(a) * rOut, cy + Math.sin(a) * rOut * 0.8], [p.x + Math.cos(a) * rIn, cy + Math.sin(a) * rIn * 0.8]], '#fff3cc', 1.6 * s, 0.35 + charge * 0.55)
          }
        }
        if ((mob.stunTimer || 0) > 0) {
          for (let k = 0; k < 3; k += 1) {
            const a = time * 4.5 + (k * Math.PI * 2) / 3
            const starR = mob.kind === 'boss' ? 42 : 24
            drawFourPointStar(g, p.x + Math.cos(a) * starR * s, p.y - (mob.kind === 'boss' ? 124 : 56) * s + Math.sin(a) * 6 * s, 6 * s, 2.5 * s, time * 3, '#ffd966', 0.92)
          }
        }
      } else {
        drawMob(g, mob, p.x, p.y, s, time)
      }
      drawMobCombatState(g, mob, p.x, p.y, s, time)
    } else if (entry.type === 'hero') {
      const hero = entry.data
      if (textures.hero) {
        // Dynamic 3-hit combo slash ribbons, per-skill cast animations, & Void Aegis dome
        const act = hero.action || 'idle'
        const isAttack = act === 'attack' || act === 'slash'
        const phase = hero.actionDuration ? clamp(1 - (hero.actionTimer || 0) / hero.actionDuration) : 1
        const aim = typeof hero.aimAngle === 'number' ? hero.aimAngle : (getFacingSign(hero) < 0 ? Math.PI : 0)
        const combo = hero.comboStep || 0
        const swingDir = combo === 1 ? -1 : 1
        if (isAttack && phase > 0.14 && phase < 0.9) {
          const t = clamp((phase - 0.14) / 0.76)
          const arcFade = Math.sin(t * Math.PI)
          const span = act === 'slash' ? 2.8 : combo === 2 ? 3.9 : 2.35
          const aStart = aim - span * 0.5 * swingDir
          const aEnd = aStart + t * span * swingDir
          const minA = Math.min(aStart, aEnd)
          const maxA = Math.max(aStart, aEnd)
          const slashColor = act === 'slash' ? '#f4b860' : combo === 1 ? '#62ebff' : combo === 2 ? '#c785ff' : '#ff6b92'
          const radX = (act === 'slash' ? 76 : combo === 2 ? 68 : 56) * s
          const radY = (act === 'slash' ? 56 : combo === 2 ? 52 : 42) * s
          drawCrescentArc(g, p.x, p.y - 30 * s, radX, radY, minA, maxA, 0.56, slashColor, arcFade * 0.82, 18)
          drawCrescentArc(g, p.x, p.y - 30 * s, radX * 1.04, radY * 1.04, minA, maxA, 0.85, '#fff8de', arcFade * 0.95, 18)
          if (act === 'slash') {
            drawCrescentArc(g, p.x, p.y - 30 * s, radX * 1.24, radY * 1.24, minA, maxA, 0.72, '#ffd670', arcFade * 0.55, 16)
          }
        } else if (act === 'nova' && phase < 0.95) {
          const vortexR = phase < 0.48 ? 64 * s * (1 - phase * 1.2) : 22 * s + (phase - 0.48) * 140 * s
          const fade = Math.sin(phase * Math.PI)
          drawSegmentedArc(g, p.x, p.y - 26 * s, vortexR, vortexR * 0.6, time * 7, time * 7 + Math.PI * 2, '#c586ff', 2.4 * s, fade * 0.9, 18)
          drawEllipseOutline(g, p.x, p.y - 26 * s, vortexR * 0.7, vortexR * 0.42, '#f0d8ff', 1.5 * s, fade * 0.75)
        } else if (act === 'heal' && phase < 0.95) {
          const fade = Math.sin(phase * Math.PI)
          for (let r = 0; r < 2; r += 1) {
            const pts = []
            for (let k = 0; k <= 12; k += 1) {
              const tt = k / 12
              const ang = time * 6 + r * Math.PI + tt * Math.PI * 2.5
              pts.push([p.x + Math.cos(ang) * 28 * s, p.y - tt * 72 * s - phase * 16 * s])
            }
            drawPolyline(g, pts, r === 0 ? '#74f5b2' : '#d6ffeb', 2.4 * s, fade * 0.85)
          }
        } else if (act === 'ult' && phase < 0.95) {
          const fade = Math.sin(phase * Math.PI)
          drawSegmentedArc(g, p.x, p.y - 78 * s, 44 * s, 16 * s, time * 4, time * 4 + Math.PI * 2, '#ffd670', 2.6 * s, fade * 0.95, 20)
          drawEllipseOutline(g, p.x, p.y - 78 * s, 32 * s, 11 * s, '#fff7d6', 1.6 * s, fade * 0.85)
        }
        if ((hero.shield || 0) > 0) {
          const shieldPulse = 0.88 + Math.sin(time * 5.2) * 0.1
          const rDome = 44 * s * shieldPulse
          const hexPts = []
          for (let k = 0; k < 6; k += 1) {
            const a = (k * Math.PI) / 3 + time * 0.4
            hexPts.push([p.x + Math.cos(a) * rDome, p.y - 34 * s + Math.sin(a) * rDome * 0.92])
          }
          drawPolygon(g, hexPts, '#5ed8e8', 0.16, '#8ff6ff', 1.8, 0.82)
          drawSegmentedArc(g, p.x, p.y - 34 * s, rDome * 1.08, rDome * 0.96, -time * 1.4, Math.PI * 2 - time * 1.4, '#b8fbff', 1.2, 0.65, 12)
        }
      } else {
        drawHero(g, hero, p.x, p.y, w, h, camera, s, time, false, 1)
      }
    }
  }
}

// ============================================================================
// LAYER 5: ADDITIVE VFX, ZONES ENERGY, ORBIT TRAILS, PROJECTILES & PARTICLES
// ============================================================================
function renderVfx(g, w, h, engine, time) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = clamp(Math.min(w, h) / 760, 0.72, 1.35)

  // Additive Zone VFX (Black Hole accretion & gravity streaks, Thunder Field arcs, Sanctuary runes & crosses, Dash Bomb star-mine)
  const zones = engine.zones || []
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i]
    if ((z.life ?? 1) <= 0) continue
    const p = worldToScreen(z.x, z.y, w, h, camera)
    const rWorld = z.radius || 12
    const rx = (rWorld / 100) * w
    const ry = (rWorld / 100) * h
    const lifeRatio = z.maxLife ? clamp((z.life || 0) / z.maxLife) : 1
    const fade = clamp(Math.min(1, lifeRatio * 4.5), 0.12, 1)

    if (z.kind === 'black_hole') {
      const col = z.color || '#9d66ff'
      // Intense swirling violet accretion arcs
      drawSegmentedArc(g, p.x, p.y, rx * 0.96, ry * 0.96, time * 2.8 + i, Math.PI * 2 + time * 2.8 + i, col, 2.5 * scaleFactor, 0.76 * fade, 22)
      drawSegmentedArc(g, p.x, p.y, rx * 0.72, ry * 0.72, -time * 4.4 - i, Math.PI * 2 - time * 4.4 - i, '#d88cff', 2.4 * scaleFactor, 0.86 * fade, 18)
      drawSegmentedArc(g, p.x, p.y, rx * 0.44, ry * 0.44, time * 6.8 + i, Math.PI * 2 + time * 6.8 + i, '#f0dcff', 1.8 * scaleFactor, 0.9 * fade, 14)

      // Inward-sucking gravitational streak lines spiraling into singularity
      for (let k = 0; k < 10; k += 1) {
        const u = (time * 1.9 + k * 0.37 + i * 0.19) % 1
        const rHead = 1.06 - u * 0.78
        const rTail = Math.min(1.12, rHead + 0.24)
        const baseA = (k * Math.PI * 2) / 10 + time * 1.1 + u * 0.95
        const tailA = baseA - 0.34
        const hx = p.x + Math.cos(baseA) * rx * rHead
        const hy = p.y + Math.sin(baseA) * ry * rHead
        const tx = p.x + Math.cos(tailA) * rx * rTail
        const ty = p.y + Math.sin(tailA) * ry * rTail
        const sAlpha = Math.sin(u * Math.PI) * 0.85 * fade
        drawPolyline(g, [[tx, ty], [hx, hy]], k % 2 === 0 ? '#c882ff' : '#80e5ff', 1.9 * scaleFactor, sAlpha)
      }
    } else if (z.kind === 'thunder_field') {
      const col = z.color || '#66e4ff'
      // Crackling cyan-violet circular electric perimeter
      drawSegmentedArc(g, p.x, p.y, rx, ry, time * 3.6 + i, Math.PI * 2 + time * 3.6 + i, col, 2.6 * scaleFactor, 0.88 * fade, 24)
      drawSegmentedArc(g, p.x, p.y, rx * 0.88, ry * 0.88, -time * 4.8 - i, Math.PI * 2 - time * 4.8 - i, '#b87dff', 2 * scaleFactor, 0.72 * fade, 20)

      // Randomized dancing mini lightning arcs inside the field (~16Hz crackle)
      const tick = Math.floor(time * 16) + i * 31
      for (let k = 0; k < 5; k += 1) {
        const seed = tick * 19 + k * 73
        const a1 = (hashNoise(seed) + 1) * Math.PI
        const a2 = a1 + 1.1 + hashNoise(seed + 7) * 1.6
        const rad1 = 0.25 + (hashNoise(seed + 13) + 1) * 0.35
        const rad2 = 0.25 + (hashNoise(seed + 29) + 1) * 0.35
        const x1 = p.x + Math.cos(a1) * rx * rad1
        const y1 = p.y + Math.sin(a1) * ry * rad1
        const x2 = p.x + Math.cos(a2) * rx * rad2
        const y2 = p.y + Math.sin(a2) * ry * rad2
        drawLightningSegment(g, x1, y1, x2, y2, k % 2 === 0 ? col : '#c088ff', 2.2 * scaleFactor, 0.85 * fade, seed, 4, 11 * scaleFactor)
      }
    } else if (z.kind === 'sanctuary') {
      // Warm emerald-gold rotating sacred rune circle
      drawSegmentedArc(g, p.x, p.y, rx * 0.96, ry * 0.96, time * 0.9 + i, Math.PI * 2 + time * 0.9 + i, '#6ef5be', 2.4 * scaleFactor, 0.85 * fade, 24)
      drawSegmentedArc(g, p.x, p.y, rx * 0.72, ry * 0.72, -time * 1.4 - i, Math.PI * 2 - time * 1.4 - i, '#ffd870', 1.8 * scaleFactor, 0.8 * fade, 18)
      // Inscribed rotating sacred diamond/square runes
      for (let sq = 0; sq < 2; sq += 1) {
        const sqPts = []
        for (let c = 0; c <= 4; c += 1) {
          const a = time * 0.6 + sq * (Math.PI / 4) + (c * Math.PI) / 2
          sqPts.push([p.x + Math.cos(a) * rx * 0.7, p.y + Math.sin(a) * ry * 0.7])
        }
        drawPolyline(g, sqPts, sq === 0 ? '#78f5c2' : '#ffe082', 1.4 * scaleFactor, 0.52 * fade)
      }
      // Gentle rising light motes
      for (let k = 0; k < 7; k += 1) {
        const u = (time * 0.65 + k * 0.143 + i * 0.2) % 1
        const ang = k * 2.1 + time * 0.4
        const rad = 0.25 + (k % 3) * 0.24
        const mx = p.x + Math.cos(ang) * rx * rad
        const my = p.y + Math.sin(ang) * ry * rad - u * 44 * scaleFactor
        const mAlpha = Math.sin(u * Math.PI) * 0.85 * fade
        g.circle(mx, my, 2.4 * scaleFactor).fill({ color: k % 2 === 0 ? 0x9cffd4 : 0xffe694, alpha: mAlpha })
      }
      // Rising `+` holy cross glyphs
      for (let c = 0; c < 4; c += 1) {
        const u = (time * 0.55 + c * 0.25 + i * 0.3) % 1
        const ang = c * (Math.PI * 0.5) + time * 0.5
        const cx = p.x + Math.cos(ang) * rx * 0.5
        const cy = p.y + Math.sin(ang) * ry * 0.5 - (8 + u * 36) * scaleFactor
        const arm = 5.5 * scaleFactor
        const cAlpha = Math.sin(u * Math.PI) * 0.9 * fade
        const cCol = c % 2 === 0 ? '#a8ffd8' : '#ffea9e'
        drawPolyline(g, [[cx - arm, cy], [cx + arm, cy]], cCol, 2 * scaleFactor, cAlpha)
        drawPolyline(g, [[cx, cy - arm], [cx, cy + arm]], cCol, 2 * scaleFactor, cAlpha)
      }
    } else if (z.kind === 'dash_bomb') {
      const prog = clamp(1 - lifeRatio)
      const flashFreq = 10 + prog * 30
      const pulse = 0.62 + Math.sin(time * flashFreq) * 0.38
      const starR = (14 + prog * 7) * scaleFactor * (0.9 + pulse * 0.22)
      const rot = time * (4 + prog * 11)
      const col = prog > 0.75 && pulse > 0.72 ? '#fff4b8' : (z.color || '#72ebff')
      drawFourPointStar(g, p.x, p.y, starR, starR * 0.32, rot, col, 0.92)
      drawFourPointStar(g, p.x, p.y, starR * 0.62, starR * 0.2, -rot * 1.4, '#ffffff', 0.96)
      drawEllipseOutline(g, p.x, p.y, starR * 0.85, starR * 0.45, '#b6f8ff', 1.6 * scaleFactor, 0.75 * pulse)
    }
  }

  // Orbit Blades additive cyan-gold crescent motion trails
  const orbitBlades = engine.orbitBlades || []
  const hero = engine.hero
  if (orbitBlades.length > 0 && hero && !hero.isDead) {
    const hp = worldToScreen(hero.x, hero.y, w, h, camera)
    for (let i = 0; i < orbitBlades.length; i += 1) {
      const b = orbitBlades[i]
      const bp = worldToScreen(b.x, b.y, w, h, camera)
      const dx = bp.x - hp.x
      const dy = (bp.y - 14 * scaleFactor) - (hp.y - 14 * scaleFactor)
      const orbitDist = Math.hypot(dx, dy)
      const col = b.color || '#7bf0ff'
      if (orbitDist > 10 && orbitDist < Math.max(w, h) * 0.6) {
        const ang = Math.atan2(dy, dx)
        drawCrescentArc(g, hp.x, hp.y - 14 * scaleFactor, orbitDist, orbitDist, ang - 0.85, ang + 0.06, 0.82, col, 0.62, 12)
        drawCrescentArc(g, hp.x, hp.y - 14 * scaleFactor, orbitDist * 1.03, orbitDist * 1.03, ang - 0.55, ang + 0.04, 0.92, '#ffd870', 0.72, 10)
      }
      const heading = getOrbitBladeHeading(b, hero)
      const tailX = bp.x - Math.cos(heading) * 32 * scaleFactor
      const tailY = bp.y - 14 * scaleFactor - Math.sin(heading) * 32 * scaleFactor
      drawPolyline(g, [[tailX, tailY], [bp.x, bp.y - 14 * scaleFactor]], col, 4.5 * scaleFactor, 0.58)
      drawPolyline(g, [[tailX, tailY], [bp.x, bp.y - 14 * scaleFactor]], '#fff6cc', 1.6 * scaleFactor, 0.78)
    }
  }

  // Hero charge converging ring, radial progress arc & full-charge orbiting sparks
  if (hero && !hero.isDead && (hero.chargeRatio || 0) > 0.02) {
    const hp = worldToScreen(hero.x, hero.y, w, h, camera)
    drawHeroCharge(g, hp, scaleFactor, hero.chargeRatio || 0, Boolean(hero.chargeFull), hero.chargeColor, time)
  }

  // Particles: dot, diamond, spark, cross
  if (engine.settings?.effects !== false) {
    const particles = engine.particles || []
    for (let i = 0; i < particles.length; i += 1) {
      const pt = particles[i]
      const pp = worldToScreen(pt.x, pt.y, w, h, camera)
      const lifeRatio = pt.maxLife ? clamp((pt.life || 0) / pt.maxLife) : (pt.alpha ?? 0.8)
      const alpha = clamp((pt.alpha ?? 1) * lifeRatio)
      if (alpha <= 0.01) continue
      const r = (pt.size || pt.radius || 3.2) * scaleFactor
      const shape = pt.shape || pt.type || pt.kind || 'dot'
      const color = pt.color || '#8aefff'

      if (shape === 'dot') {
        g.circle(pp.x, pp.y, r).fill({ color: parseColor(color), alpha })
        g.circle(pp.x, pp.y, r * 0.45).fill({ color: 0xffffff, alpha: alpha * 0.6 })
      } else if (shape === 'diamond') {
        drawPolygon(
          g,
          [[pp.x, pp.y - r * 1.4], [pp.x + r, pp.y], [pp.x, pp.y + r * 1.4], [pp.x - r, pp.y]],
          color,
          alpha
        )
      } else if (shape === 'spark') {
        const vx = pt.vx || 1
        const vy = pt.vy || 0
        const len = Math.max(0.01, Math.hypot(vx, vy))
        const dx = (vx / len) * r * 3.2
        const dy = (vy / len) * r * 3.2
        drawPolyline(g, [[pp.x - dx, pp.y - dy], [pp.x + dx, pp.y + dy]], color, Math.max(1.2, r * 0.6), alpha)
      } else if (shape === 'cross') {
        drawFourPointStar(g, pp.x, pp.y, r * 2.1, r * 0.45, 0, color, alpha)
      }
    }
  }

  // Projectiles with glowing motion trails
  const projectiles = engine.projectiles || []
  for (let i = 0; i < projectiles.length; i += 1) {
    const proj = projectiles[i]
    const pp = worldToScreen(proj.x, proj.y, w, h, camera)
    const color = proj.color || '#7deeff'
    const r = (proj.radius || (proj.size ? proj.size * 2.2 : 4.5)) * scaleFactor

    if (Array.isArray(proj.trail) && proj.trail.length >= 2) {
      const trailPts = proj.trail.map((tp) => {
        const sp = worldToScreen(tp.x, tp.y, w, h, camera)
        return [sp.x, sp.y]
      })
      trailPts.push([pp.x, pp.y])
      drawPolyline(g, trailPts, color, r * 1.35, 0.55)
    } else {
      const vx = proj.vx ?? Math.cos(proj.angle || 0)
      const vy = proj.vy ?? Math.sin(proj.angle || 0)
      const mag = Math.max(0.01, Math.hypot(vx, vy))
      const tailX = pp.x - (vx / mag) * 24 * scaleFactor
      const tailY = pp.y - (vy / mag) * 24 * scaleFactor
      drawPolyline(g, [[tailX, tailY], [pp.x, pp.y]], color, r * 1.4, 0.65)
    }
    g.circle(pp.x, pp.y, r * 1.2).fill({ color: parseColor(color), alpha: 0.9 })
    g.circle(pp.x, pp.y, r * 0.6).fill({ color: 0xffffff, alpha: 0.98 })
  }

  // Combat VFX list
  const vfxList = engine.vfx || []
  for (let i = 0; i < vfxList.length; i += 1) {
    const fx = vfxList[i]
    const kind = fx.type || fx.kind || 'shockwave'
    const progress = getProgressFromTimed(fx)
    const fade = Math.sin(progress * Math.PI)
    const color = fx.color || '#b88aff'
    const p = worldToScreen(isNum(fx.x) ? fx.x : (fx.x1 ?? 0), isNum(fx.y) ? fx.y : (fx.y1 ?? 0), w, h, camera)

    if (kind === 'shockwave' || kind === 'ring' || kind === 'nova' || kind === 'burst') {
      const rWorld = fx.radius || 18
      const rx = (rWorld / 100) * w * (0.25 + progress * 0.78)
      const ry = (rWorld / 100) * h * (0.25 + progress * 0.78)
      drawEllipseOutline(g, p.x, p.y, rx, ry, color, 3.2 * scaleFactor, fade * 0.9)
      drawEllipseOutline(g, p.x, p.y, rx * 0.84, ry * 0.84, '#ffffff', 1.4 * scaleFactor, fade * 0.65)
      drawSegmentedArc(g, p.x, p.y, rx * 1.06, ry * 1.06, progress * 3, progress * 3 + Math.PI * 2, color, 1.8 * scaleFactor, fade * 0.6, 18)
    } else if (kind === 'beam' || kind === 'laser' || kind === 'bolt') {
      const from = fx.from ? worldToScreen(fx.from.x, fx.from.y, w, h, camera)
        : fx.fromX != null ? worldToScreen(fx.fromX, fx.fromY, w, h, camera) : p
      const to = fx.to ? worldToScreen(fx.to.x, fx.to.y, w, h, camera)
        : fx.x2 != null ? worldToScreen(fx.x2, fx.y2, w, h, camera) : p
      drawPolyline(g, [[from.x, from.y], [to.x, to.y]], color, 7 * scaleFactor * (1 - progress * 0.5), fade * 0.72)
      drawPolyline(g, [[from.x, from.y], [to.x, to.y]], '#ffffff', 2.2 * scaleFactor, fade)
      drawFourPointStar(g, to.x, to.y, 16 * scaleFactor * (1 - progress * 0.4), 4 * scaleFactor, progress * 2, '#fff8de', fade)
    } else if (kind === 'claw') {
      // 3 sharp diagonal enemy claw-slash marks
      const ang = (fx.angle ?? 0) + 0.55
      const len = (fx.radius || 8) * 4.4 * scaleFactor * (0.45 + progress * 0.65)
      const cosA = Math.cos(ang)
      const sinA = Math.sin(ang)
      const perpX = -sinA
      const perpY = cosA
      for (let c = -1; c <= 1; c += 1) {
        const off = c * 9 * scaleFactor
        const cx = p.x + perpX * off
        const cy = p.y - 24 * scaleFactor + perpY * off
        const x1 = cx - cosA * len * 0.55
        const y1 = cy - sinA * len * 0.55
        const x2 = cx + cosA * len * 0.55
        const y2 = cy + sinA * len * 0.55
        drawPolyline(g, [[x1, y1], [x2, y2]], color, 3.6 * scaleFactor * (1 - progress * 0.4), fade * 0.9)
        drawPolyline(g, [[x1, y1], [x2, y2]], '#ffffff', 1.3 * scaleFactor, fade * 0.85)
      }
    } else if (kind === 'slash' || kind === 'crescent') {
      const angle = fx.angle ?? 0
      const span = fx.span ?? 1.4
      const rx = ((fx.radius || 14) / 100) * w
      const ry = ((fx.radius || 14) / 100) * h
      drawCrescentArc(g, p.x, p.y, rx, ry, angle - span * 0.5, angle + span * 0.5, 0.58, color, fade * 0.85, 16)
      drawCrescentArc(g, p.x, p.y, rx * 1.03, ry * 1.03, angle - span * 0.45, angle + span * 0.45, 0.85, '#ffffff', fade * 0.9, 14)
    } else if (kind === 'heal') {
      const r = 36 * scaleFactor * (0.45 + progress * 0.75)
      drawEllipseOutline(g, p.x, p.y, r, r * 0.5, '#78f2ad', 2.2 * scaleFactor, fade * 0.85)
      for (let c = 0; c < 3; c += 1) {
        const cx = p.x + (c - 1) * 14 * scaleFactor
        const cy = p.y - (10 + progress * 32 + c * 6) * scaleFactor
        const arm = 6 * scaleFactor
        drawPolyline(g, [[cx - arm, cy], [cx + arm, cy]], '#a8ffd0', 2 * scaleFactor, fade)
        drawPolyline(g, [[cx, cy - arm], [cx, cy + arm]], '#a8ffd0', 2 * scaleFactor, fade)
      }
    } else if (kind === 'shield') {
      const r = 42 * scaleFactor * (0.5 + progress * 0.6)
      drawSegmentedArc(g, p.x, p.y, r, r * 0.82, progress * 2, progress * 2 + Math.PI * 2, '#7ceeff', 2.4 * scaleFactor, fade * 0.85, 14)
    } else if (kind === 'summon') {
      const r = 32 * scaleFactor * (0.4 + progress * 0.7)
      drawSegmentedArc(g, p.x, p.y, r, r * 0.42, time * 3, time * 3 + Math.PI * 2, '#ff8eb0', 2 * scaleFactor, fade * 0.9, 16)
      drawPolyline(g, [[p.x, p.y], [p.x, p.y - 64 * scaleFactor * fade]], '#ffc4d9', 2.2 * scaleFactor, fade)
    } else if (kind === 'impact' || kind === 'hit') {
      const r = 24 * scaleFactor * (0.4 + progress * 0.9)
      drawFourPointStar(g, p.x, p.y, r, r * 0.24, fx.angle || progress * 1.2, color, fade)
      drawEllipseOutline(g, p.x, p.y, r * 0.8, r * 0.8, '#ffffff', 1.5, fade * 0.75)
    } else if (kind === 'pillar' || kind === 'skybeam' || kind === 'starfall' || kind === 'ultPillar') {
      const beamW = (24 - progress * 10) * scaleFactor
      const beamH = h * 0.85
      drawPolygon(
        g,
        [[p.x - beamW, p.y], [p.x - beamW * 0.35, p.y - beamH], [p.x + beamW * 0.35, p.y - beamH], [p.x + beamW, p.y]],
        color || '#ffd670',
        fade * 0.45
      )
      drawPolygon(
        g,
        [[p.x - beamW * 0.36, p.y], [p.x - 2, p.y - beamH], [p.x + 2, p.y - beamH], [p.x + beamW * 0.36, p.y]],
        '#ffffff',
        fade * 0.78
      )
      const ringR = 54 * scaleFactor * (0.3 + progress * 0.85)
      drawEllipseOutline(g, p.x, p.y, ringR, ringR * 0.42, '#ffe9a8', 2.5 * scaleFactor, fade * 0.95)
      drawFourPointStar(g, p.x, p.y, 28 * scaleFactor * fade, 6 * scaleFactor, progress * 2, '#ffffff', fade)
    } else if (kind === 'lightning') {
      // Jagged multi-segment electric bolt (supports fx.points[] or fx.from/fx.to)
      const boltCol = fx.color || '#6ceeff'
      const tickSeed = Math.floor(time * 28) * 13 + i * 47
      if (Array.isArray(fx.points) && fx.points.length >= 2) {
        for (let seg = 0; seg < fx.points.length - 1; seg += 1) {
          const pA = worldToScreen(fx.points[seg].x, fx.points[seg].y, w, h, camera)
          const pB = worldToScreen(fx.points[seg + 1].x, fx.points[seg + 1].y, w, h, camera)
          drawLightningSegment(g, pA.x, pA.y, pB.x, pB.y, boltCol, 3.6 * scaleFactor * (1 - progress * 0.35), fade, tickSeed + seg * 29, 5, 13 * scaleFactor)
          drawFourPointStar(g, pB.x, pB.y, 11 * scaleFactor * fade, 3 * scaleFactor, progress * 3 + seg, '#ffffff', fade * 0.9)
        }
      } else {
        const from = fx.from ? worldToScreen(fx.from.x, fx.from.y, w, h, camera)
          : fx.fromX != null ? worldToScreen(fx.fromX, fx.fromY, w, h, camera)
            : { x: p.x, y: p.y - 170 * scaleFactor }
        const to = fx.to ? worldToScreen(fx.to.x, fx.to.y, w, h, camera)
          : fx.x2 != null ? worldToScreen(fx.x2, fx.y2, w, h, camera)
            : p
        const hopped = Boolean(fx.from || fx.fromX != null)
        if (hopped) {
          // Chain hop: snappy zap + a faint tether that lingers, with a node ring on both ends
          // so several hops in a row read as one connected chain.
          const zap = chainEnvelope(progress)
          strokeLine(g, from.x, from.y, to.x, to.y, boltCol, 5 * scaleFactor, (1 - progress) * 0.28)
          drawLightningSegment(g, from.x, from.y, to.x, to.y, boltCol, 4.2 * scaleFactor * (1 - progress * 0.3), zap, tickSeed, 7, 16 * scaleFactor)
          drawLightningSegment(g, from.x, from.y, to.x, to.y, '#ffffff', 1.6 * scaleFactor, zap * 0.7, tickSeed + 311, 5, 9 * scaleFactor)
          drawChainNode(g, from.x, from.y, scaleFactor, progress, boltCol, false)
          drawChainNode(g, to.x, to.y, scaleFactor, progress, boltCol, true)
        } else {
          drawLightningSegment(g, from.x, from.y, to.x, to.y, boltCol, 4.2 * scaleFactor * (1 - progress * 0.35), fade, tickSeed, 7, 16 * scaleFactor)
          drawFourPointStar(g, to.x, to.y, 16 * scaleFactor * fade, 4 * scaleFactor, progress * 3, '#e8fbff', fade)
          drawEllipseOutline(g, to.x, to.y, 20 * scaleFactor * (0.4 + progress * 0.8), 9 * scaleFactor * (0.4 + progress * 0.8), boltCol, 2 * scaleFactor, fade * 0.8)
        }
      }
    } else if (kind === 'meteor') {
      // Falling molten star + landing marker (when `delay` is set) and the crater impact.
      drawMeteorFx(g, fx, p, w, h, scaleFactor, progress, time)
    } else if (kind === 'whirl') {
      // Blade storm that sticks to the hero while hero.whirlTimer runs.
      const an = followHeroAnchor(fx, engine.hero, 'whirlTimer')
      if (an.active) {
        const wp = worldToScreen(an.x, an.y, w, h, camera)
        const rWorld = fx.radius || 10
        drawWhirl(g, wp, (rWorld / 100) * w, (rWorld / 100) * h, scaleFactor, time, fx.color || '#ffb36b', edgeFade(progress, 10, 6), i * 1.7)
      }
    } else if (kind === 'pierce') {
      if (isNum(fx.x1) && isNum(fx.y1) && isNum(fx.x2) && isNum(fx.y2)) {
        const pa = worldToScreen(fx.x1, fx.y1, w, h, camera)
        const pb = worldToScreen(fx.x2, fx.y2, w, h, camera)
        const widthPx = clamp(((fx.width || 3) / 100) * h * 1.4, 8, 44)
        drawPierce(g, pa.x, pa.y, pb.x, pb.y, widthPx, scaleFactor, progress, fx.color || '#7deeff', time)
      }
    } else if (kind === 'parry_stance') {
      const hero = engine.hero
      const an = followHeroAnchor(fx, hero, 'parryTimer')
      if (an.active) {
        const sp = worldToScreen(an.x, an.y, w, h, camera)
        const ss = (0.86 + clamp(sp.y / h) * 0.24) * scaleFactor
        const aim = hero && isNum(hero.aimAngle) ? hero.aimAngle : (isNum(fx.angle) ? fx.angle : 0)
        drawParryStance(g, sp, ss, time, aim, fx.color || '#ffe9a0', edgeFade(progress, 12, 8))
      }
    } else if (kind === 'parry_success') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const ss = (0.86 + clamp(p.y / h) * 0.24) * scaleFactor
        drawParrySuccess(g, p, (14 / 100) * w, (14 / 100) * h, ss, progress, fx.color || '#ffe9a0', i * 3.1)
      }
    } else if (kind === 'whirlwind_slash') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const rWorld = isNum(fx.radius) && fx.radius > 0 ? fx.radius : 12
        drawWhirlwindSlash(g, p, (rWorld / 100) * w, (rWorld / 100) * h, scaleFactor, progress, time, fx.color, i * 1.9)
      }
    } else if (kind === 'aftershock') {
      if (isNum(fx.x) && isNum(fx.y)) {
        drawAftershock(g, fx, p, w, h, scaleFactor, progress, time, i * 2.3)
      }
    } else if (kind === 'guard_burst') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const rWorld = isNum(fx.radius) && fx.radius > 0 ? fx.radius : 16
        drawGuardBurst(g, p, (rWorld / 100) * w, (rWorld / 100) * h, scaleFactor, progress, fx.color, i * 2.7)
      }
    } else if (kind === 'support_share') {
      if (isNum(fx.x1) && isNum(fx.y1) && isNum(fx.x2) && isNum(fx.y2)) {
        const pa = worldToScreen(fx.x1, fx.y1, w, h, camera)
        const pb = worldToScreen(fx.x2, fx.y2, w, h, camera)
        drawSupportShare(g, pa.x, pa.y, pb.x, pb.y, scaleFactor, progress, time, fx.color)
      }
    } else if (kind === 'dash_cancel') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const p2 = worldToScreen(isNum(fx.x2) ? fx.x2 : fx.x, isNum(fx.y2) ? fx.y2 : fx.y, w, h, camera)
        const rWorld = isNum(fx.radius) && fx.radius > 0 ? fx.radius : 12
        drawDashCancel(g, fx, p, p2, (rWorld / 100) * w, (rWorld / 100) * h, scaleFactor, progress)
      }
    } else if (kind === 'charge_release') {
      if (isNum(fx.x) && isNum(fx.y)) {
        const rWorld = isNum(fx.radius) && fx.radius > 0 ? fx.radius : 14
        drawChargeRelease(g, fx, p, (rWorld / 100) * w, (rWorld / 100) * h, scaleFactor, progress)
      }
    } else if (kind === 'reaction') {
      drawReactionFx(g, fx, p, w, h, scaleFactor, progress)
    } else if (kind === 'ult' || kind === 'ultCircle' || kind === 'magicCircle' || kind === 'judgment') {
      // Full-arena ultimate magic circle
      const rWorld = fx.radius || 38
      const rx = (rWorld / 100) * w * (0.72 + Math.sin(progress * Math.PI * 0.5) * 0.28)
      const ry = (rWorld / 100) * h * (0.72 + Math.sin(progress * Math.PI * 0.5) * 0.28)
      const rot = time * 0.8
      drawSegmentedArc(g, p.x, p.y, rx, ry, rot, rot + Math.PI * 2, '#ffd670', 3 * scaleFactor, fade * 0.85, 36)
      drawSegmentedArc(g, p.x, p.y, rx * 0.76, ry * 0.76, -rot * 1.4, -rot * 1.4 + Math.PI * 2, '#86f2ff', 2.2 * scaleFactor, fade * 0.8, 28)
      drawEllipseOutline(g, p.x, p.y, rx * 0.92, ry * 0.92, '#fff1bd', 1.4, fade * 0.65)
      // Inscribed twin rotated squares (octagram star)
      for (let sq = 0; sq < 2; sq += 1) {
        const sqPts = []
        for (let c = 0; c <= 4; c += 1) {
          const a = rot + sq * (Math.PI / 4) + (c * Math.PI) / 2
          sqPts.push([p.x + Math.cos(a) * rx * 0.86, p.y + Math.sin(a) * ry * 0.86])
        }
        drawPolyline(g, sqPts, sq === 0 ? '#ffd87a' : '#7aeaff', 1.8 * scaleFactor, fade * 0.72)
      }
    }
  }

  // Screen flash overlay
  const flash = engine.screenFlash
  if (flash) {
    const fAlpha = typeof flash === 'number' ? flash : (flash.alpha || 0)
    const fColor = typeof flash === 'object' && flash.color ? flash.color : '#ffffff'
    if (fAlpha > 0.01) {
      g.rect(0, 0, w, h).fill({ color: parseColor(fColor), alpha: clamp(fAlpha, 0, 0.6) })
    }
  }
}

// ============================================================================
// LAYER 6: WORLD UI (HP/STAGGER/ECLIPSE BARS + POOLED TEXT)
// ============================================================================
// Floating text style by category (docs/COMBAT_V5.md §2). 'loot' is never drawn
// (it goes to the HUD loot feed). Texts without `cat` keep the pre-v5 look.
function floatTextStyle(ft, defaultFill = '#ffffff') {
  const lifeRatio = ft.maxLife ? clamp((ft.life || 0) / ft.maxLife) : (ft.alpha ?? 1)
  const age = clamp(1 - lifeRatio)
  const cat = ft.cat
  if (cat === 'loot') return null
  if (cat === 'dmg') {
    return { fill: ft.color || '#f1edf9', fontSize: 12, alpha: clamp(lifeRatio * 1.6, 0, 0.92), scale: ft.scale || 1 }
  }
  if (cat === 'crit') {
    const pop = 1 + Math.max(0, 1 - age * 5) * 0.45 + Math.sin(clamp(age * 2) * Math.PI) * 0.08
    return { fill: '#ffd34d', fontSize: 20, alpha: clamp(lifeRatio * 1.4, 0, 1), scale: (ft.scale || 1) * pop }
  }
  if (cat === 'heal') {
    return { fill: ft.color || '#6ff0a6', fontSize: 13, alpha: clamp(lifeRatio * 1.4, 0, 1), scale: ft.scale || 1 }
  }
  if (cat === 'status') {
    // Short-lived: gone by ~65% of the engine lifetime
    const pop = 1 + Math.max(0, 1 - age * 6) * 0.18
    return { fill: ft.color || '#ffe0a0', fontSize: 14, alpha: clamp((lifeRatio - 0.35) * 2.6, 0, 1), scale: (ft.scale || 1) * pop }
  }
  const isCrit = Boolean(ft.crit || ft.isCrit || ft.kind === 'crit')
  const isSpecial = ft.kind === 'dodge' || ft.kind === 'perfect' || ft.kind === 'stagger'
  const baseSize = ft.size || (isCrit ? 18 : isSpecial ? 15 : 13)
  const popScale = isCrit ? 1 + Math.sin(age * Math.PI) * 0.24 : 1
  return {
    fill: ft.color || (isCrit ? '#ffd666' : defaultFill),
    fontSize: baseSize,
    alpha: clamp(lifeRatio * 1.4, 0, 1),
    scale: (ft.scale || 1) * popScale,
  }
}

function renderWorldUi(hpG, floatPool, labelPool, w, h, engine, time) {
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = clamp(Math.min(w, h) / 760, 0.72, 1.35)
  const showNames = engine.settings?.showNames !== false
  const showDamageNumbers = engine.settings?.numbers !== false

  floatPool.beginFrame()
  labelPool.beginFrame()

  // Mob HP bars, Boss/Elite Stagger bars, Eclipse Mark diamonds, and Names
  const mobs = engine.mobs || []
  for (let i = 0; i < mobs.length; i += 1) {
    const m = mobs[i]
    if (!isMobRenderable(m)) continue
    const mp = worldToScreen(m.x, m.y, w, h, camera)
    const isBoss = m.kind === 'boss'
    const isImp = m.kind === 'treasure_imp'
    const isElite = Boolean(m.elite || m.isElite || m.affix)
    const hasStagger = isBoss || isElite || (m.maxStagger || 0) > 0
    const barW = (isBoss ? 116 : isElite ? 72 : isImp ? 64 : 54) * scaleFactor
    const barH = (isBoss ? 7 : 5) * scaleFactor
    const topOffset = (isBoss ? 148 : m.kind === 'guardian' ? 84 : 68) * scaleFactor
    const bx = mp.x - barW * 0.5
    const by = mp.y - topOffset

    // HP bar backdrop & fill
    const hpRatio = m.maxHp > 0 ? clamp(m.hp / m.maxHp) : 0
    const hpColor = isImp ? '#ffd666' : isBoss ? '#ff3f70' : isElite ? (m.affix?.color || '#ff9d42') : '#e8506d'
    hpG.rect(bx - 1, by - 1, barW + 2, barH + 2).fill({ color: 0x070812, alpha: 0.85 })
    hpG.rect(bx, by, barW * hpRatio, barH).fill({ color: parseColor(hpColor), alpha: 0.96 })
    hpG.rect(bx - 1, by - 1, barW + 2, barH + 2).stroke({ color: isImp ? 0xffe680 : isBoss ? 0xffa6c4 : 0x4b4166, width: 1, alpha: 0.85 })

    // Boss/Elite gold Stagger bar
    let uiTopY = by
    if (hasStagger && (m.maxStagger || 0) > 0) {
      const stagRatio = clamp((m.stagger ?? m.maxStagger) / m.maxStagger)
      const sy2 = by + barH + 2
      const sh2 = 3.5 * scaleFactor
      hpG.rect(bx - 1, sy2 - 1, barW + 2, sh2 + 2).fill({ color: 0x070812, alpha: 0.82 })
      hpG.rect(bx, sy2, barW * stagRatio, sh2).fill({ color: (m.stunTimer || 0) > 0 ? 0xfff0a0 : 0xf4c556, alpha: 0.96 })
    }

    // Status pips (mark / burn / shock / chill / frozen) above the bars
    const stt = readMobStatus(m)
    if (stt.any) uiTopY = drawStatusPips(hpG, mp.x, uiTopY, scaleFactor, time, stt)

    if (isImp) {
      labelPool.acquire('★ 虛空星盜', mp.x, uiTopY - 10 * scaleFactor, {
        fill: '#ffe47a',
        fontSize: 12.5,
        alpha: 0.98,
        scale: 1 + Math.sin(time * 8 + i) * 0.05,
      })
    }
    if (isBoss && mobIsBroken(m)) {
      const bp = 1 + Math.sin(time * 14) * 0.06
      labelPool.acquire('BREAK!', mp.x, uiTopY - 26 * scaleFactor, { fill: '#ffd34d', fontSize: 18, alpha: 1, scale: bp })
    } else if (!isBoss && mobIsStaggered(m)) {
      labelPool.acquire('破綻', mp.x, uiTopY - 22 * scaleFactor, { fill: '#e2c8ff', fontSize: 12, alpha: 0.95 })
    }
    if (!isImp && showNames && (isBoss || isElite || engine.targetId === m.id)) {
      const baseName = m.name || m.kind
      const affixPrefix = m.affix?.label && !baseName.includes(`[${m.affix.label}]`) ? `[${m.affix.label}] ` : ''
      const enrageTag = mobIsEnraged(m, engine) ? '狂暴 ' : ''
      const nameStr = isBoss ? `★ ${enrageTag}${affixPrefix}${baseName}` : `${affixPrefix}${baseName}`
      labelPool.acquire(nameStr, mp.x, uiTopY - 8 * scaleFactor, {
        fill: isBoss ? (mobIsEnraged(m, engine) ? '#ff8a7a' : '#ffd2e2') : m.affix?.color ? m.affix.color : isElite ? '#ffd596' : '#e6e0f8',
        fontSize: isBoss ? 13 : 11,
        alpha: 0.96,
      })
    }
  }

  // Safe Zone floating label: ✦ 安全區 ✦
  const telegraphs = engine.telegraphs || []
  for (let i = 0; i < telegraphs.length; i += 1) {
    const t = telegraphs[i]
    if ((t.shape || t.type) !== 'safezone') continue
    const tp = worldToScreen(t.x, t.y, w, h, camera)
    const ry = ((t.radius || 14) / 100) * h
    const pulse = 1 + Math.sin(time * 8) * 0.07
    labelPool.acquire('✦ 安全區 ✦', tp.x, tp.y - Math.min(ry * 0.25, 22 * scaleFactor), {
      fill: '#4ff5d0',
      fontSize: 15,
      alpha: 1,
      scale: pulse,
    })
  }

  // Active Shrine floating labels & interaction hints
  const shrines = engine.shrines || []
  for (let i = 0; i < shrines.length; i += 1) {
    const sh = shrines[i]
    if (!sh || sh.active === false) continue
    const def = SHRINE_DEFAULTS[sh.kind] || SHRINE_DEFAULTS.fury
    const sp = worldToScreen(sh.x, sh.y, w, h, camera)
    const bob = Math.sin(time * 3.2 + (sh.x || 0)) * 3.5 * scaleFactor
    labelPool.acquire(sh.label || def.label, sp.x, sp.y - 72 * scaleFactor + bob, {
      fill: sh.color || def.color,
      fontSize: 12,
      alpha: 0.98,
    })
    labelPool.acquire('靠近/點擊啟動', sp.x, sp.y - 57 * scaleFactor + bob, {
      fill: '#e6f6ff',
      fontSize: 9.5,
      alpha: 0.84,
    })
  }

  // Unopened Treasure Chest floating labels
  const chests = engine.chests || []
  for (let i = 0; i < chests.length; i += 1) {
    const ch = chests[i]
    if (!ch || ch.opened) continue
    const cp = worldToScreen(ch.x, ch.y, w, h, camera)
    const bob = Math.sin(time * 4 + i) * 2.5 * scaleFactor
    labelPool.acquire('💎 星穹秘寶箱 (點擊開啟)', cp.x, cp.y - 40 * scaleFactor + bob, {
      fill: ch.rarity === 'mythic' ? '#ff85b3' : '#ffe27a',
      fontSize: 12,
      alpha: 0.98,
    })
  }

  // Hovered, nearby, or Mythic Loot Labels
  const drops = engine.lootDrops || []
  const hero = engine.hero
  const pointerWorld = engine.pointerWorld
  for (let i = 0; i < drops.length; i += 1) {
    const d = drops[i]
    const rarity = d.rarity || d.item?.rarity || 'common'
    const isMythic = rarity === 'mythic'
    const nearHero = hero ? Math.hypot(d.x - hero.x, d.y - hero.y) < 15 : false
    const nearPointer = pointerWorld ? Math.hypot(d.x - pointerWorld.x, d.y - pointerWorld.y) < 6.5 : false
    if (!isMythic && !nearHero && !nearPointer) continue
    const dp = worldToScreen(d.x, d.y, w, h, camera)
    const rInfo = RARITIES[rarity] || RARITIES.common
    const itemName = d.item?.name || d.label || d.name || '星塵掉落'
    const prefix = isMythic ? `★ [${rInfo.label}] ` : `[${rInfo.label}] `
    // Only real equipment shows a rarity tag; gold / crystal / material drops borrow a rarity
    // purely for their colour and must not read as "[傳說] +4G".
    labelPool.acquire(d.item ? `${prefix}${itemName}` : itemName, dp.x, dp.y - (isMythic ? 42 : 34) * scaleFactor, {
      fill: isMythic ? '#ff78ad' : rInfo.color,
      fontSize: isMythic ? 12.5 : 11.5,
      alpha: 0.98,
    })
  }

  // Floating damage / crit / perfect-dodge numbers
  if (showDamageNumbers) {
    const floats = engine.floatingTexts || []
    for (let i = 0; i < floats.length; i += 1) {
      const ft = floats[i]
      const style = floatTextStyle(ft)
      if (!style) continue
      const fp = worldToScreen(ft.x, ft.y, w, h, camera)
      floatPool.acquire(String(ft.text ?? ''), fp.x, fp.y, style)
    }
  }

  floatPool.endFrame()
  labelPool.endFrame()
}

// ============================================================================
// VOID CHRONICLE 3.0 — SAFE SANCTUARY HUB SCENE (engine.scene === 'hub')
// ============================================================================
function drawHubPillar(g, glowG, vfxG, pillar, sx, sy, scale, time, idx) {
  const S = scale
  const ph = pillar.h * S
  const pw = 11 * S
  const accent = pillar.accent || '#ffd670'
  const pulse = 0.78 + Math.sin(time * 2.6 + idx * 1.4) * 0.22

  // Ground shadow & stepped obsidian-gold plinth
  g.ellipse(sx, sy + 5 * S, 18 * S, 6.5 * S).fill({ color: 0x050712, alpha: 0.62 })
  drawPolygon(
    g,
    [
      [sx - pw * 1.45, sy + 2 * S],
      [sx - pw * 1.1, sy - 6 * S],
      [sx + pw * 1.1, sy - 6 * S],
      [sx + pw * 1.45, sy + 2 * S],
      [sx + pw * 0.85, sy + 6 * S],
      [sx - pw * 0.85, sy + 6 * S],
    ],
    '#14182e',
    0.96,
    '#c99d4e',
    1.3 * S,
    0.82
  )

  // Fluted dark-obsidian column
  drawPolygon(
    g,
    [
      [sx - pw * 0.72, sy - 5 * S],
      [sx - pw * 0.56, sy - ph],
      [sx + pw * 0.56, sy - ph],
      [sx + pw * 0.72, sy - 5 * S],
    ],
    '#181d38',
    0.96,
    '#b88e47',
    1.2 * S,
    0.76
  )
  // Specular vertical flute & golden trim bands
  drawPolyline(g, [[sx - pw * 0.16, sy - 8 * S], [sx - pw * 0.12, sy - ph + 4 * S]], '#5a6a9c', 1.4 * S, 0.45)
  drawPolyline(g, [[sx - pw * 0.68, sy - ph * 0.35], [sx + pw * 0.68, sy - ph * 0.35]], '#e6be6c', 1.5 * S, 0.65)
  drawPolyline(g, [[sx - pw * 0.62, sy - ph * 0.72], [sx + pw * 0.62, sy - ph * 0.72]], accent, 1.4 * S, 0.62 * pulse)

  // Gilded capital crown
  drawPolygon(
    g,
    [
      [sx - pw * 0.95, sy - ph],
      [sx - pw * 1.15, sy - ph - 6 * S],
      [sx + pw * 1.15, sy - ph - 6 * S],
      [sx + pw * 0.95, sy - ph],
    ],
    '#25223d',
    0.96,
    '#ffd67a',
    1.3 * S,
    0.88
  )

  // Floating starlight lantern crystal above pillar
  const flameY = sy - ph - 16 * S + Math.sin(time * 3.1 + idx * 1.7) * 2.5 * S
  drawPolygon(
    g,
    [
      [sx, flameY - 9 * S],
      [sx + 5.5 * S, flameY],
      [sx, flameY + 8 * S],
      [sx - 5.5 * S, flameY],
    ],
    accent,
    0.94,
    '#fff8dc',
    1.1 * S,
    0.92
  )
  drawFourPointStar(vfxG, sx, flameY, 10 * S * pulse, 2.5 * S, time * 0.9 + idx, '#fff6d4', 0.78 * pulse)
  drawAdditiveGlow(glowG, sx, flameY, 44 * S * pulse, accent, 0.24 * pulse)
  drawAdditiveGlow(glowG, sx, sy, 26 * S, '#d8ad5e', 0.1)
}

function drawHubStation(g, vfxG, glowG, st, sx, sy, scale, time, isHovered) {
  const S = scale * (isHovered ? 1.05 : 1.0)
  const col = st.color || '#ffd670'
  const boost = isHovered ? 1.38 : 1.0
  const pulse = 0.84 + Math.sin(time * 3.4 + st.x * 0.2) * 0.16

  // Contact shadow
  g.ellipse(sx, sy + 6 * S, (st.id === 'portal' ? 52 : 30) * S, (st.id === 'portal' ? 16 : 11) * S)
    .fill({ color: 0x040612, alpha: 0.62 })

  if (st.id === 'portal') {
    // ── 星界傳送門: Grand Swirling Vertical Cyan-Violet Stargate Ring ──
    const cx = sx
    const cy = sy - 50 * S
    const rx = 40 * S
    const ry = 50 * S

    // Stepped obsidian-gold stargate dais base
    drawPolygon(
      g,
      [
        [sx - 52 * S, sy + 8 * S],
        [sx - 42 * S, sy - 6 * S],
        [sx + 42 * S, sy - 6 * S],
        [sx + 52 * S, sy + 8 * S],
        [sx + 34 * S, sy + 14 * S],
        [sx - 34 * S, sy + 14 * S],
      ],
      '#141933',
      0.98,
      isHovered ? '#fff0b2' : '#d6aa59',
      1.8 * S,
      0.92
    )
    drawPolyline(g, [[sx - 36 * S, sy + 1 * S], [sx + 36 * S, sy + 1 * S]], '#72ebff', 2 * S, 0.75)

    // Flanking sculpted stargate pylons
    for (const side of [-1, 1]) {
      const px = sx + side * 46 * S
      drawPolygon(
        g,
        [
          [px - 7 * S, sy + 4 * S],
          [px - 4 * S, sy - 42 * S],
          [px + 4 * S, sy - 42 * S],
          [px + 7 * S, sy + 4 * S],
        ],
        '#191e3c',
        0.96,
        '#d9af62',
        1.4 * S,
        0.85
      )
      const capY = sy - 49 * S + Math.sin(time * 3.2 + side) * 2.2 * S
      drawPolygon(
        g,
        [[px, capY - 7 * S], [px + 4.5 * S, capY], [px, capY + 7 * S], [px - 4.5 * S, capY]],
        '#72ebff',
        0.95,
        '#ffffff',
        1 * S
      )
    }

    // Swirling cosmic vortex interior
    g.ellipse(cx, cy, rx * 0.86, ry * 0.86).fill({ color: 0x0b0f2c, alpha: 0.94 })
    g.ellipse(cx, cy, rx * 0.68, ry * 0.68).fill({ color: 0x26246e, alpha: 0.68 * pulse })
    g.ellipse(cx, cy, rx * 0.44, ry * 0.44).fill({ color: 0x4bc8f0, alpha: 0.42 * pulse })

    // Swirling vortex crescent streams (additive)
    for (let k = 0; k < 4; k += 1) {
      const a0 = time * (2.1 + k * 0.35) + (k * Math.PI) / 2
      const ratio = 0.78 - k * 0.14
      const vCol = k % 2 === 0 ? '#72ebff' : '#b774ff'
      drawCrescentArc(vfxG, cx, cy, rx * ratio, ry * ratio, a0, a0 + 2.35, 0.66, vCol, 0.66 * boost, 14)
    }
    drawFourPointStar(vfxG, cx, cy, 18 * S * pulse * boost, 4.5 * S, time * 1.8, '#e8fbff', 0.94)
    drawFourPointStar(vfxG, cx, cy, 11 * S * pulse, 2.8 * S, -time * 2.6, '#d094ff', 0.88)

    // Outer metallic obsidian-gold stargate ring
    drawEllipseOutline(g, cx, cy, rx * 1.06, ry * 1.06, '#141933', 9 * S, 0.96)
    drawEllipseOutline(g, cx, cy, rx * 1.09, ry * 1.09, isHovered ? '#ffe794' : '#d6a957', 2.4 * S, 0.94)
    drawEllipseOutline(g, cx, cy, rx * 0.94, ry * 0.94, '#72ebff', 2 * S, 0.88)

    // Rotating rune spokes around the gate ring
    for (let k = 0; k < 8; k += 1) {
      const a = (k * Math.PI) / 4 + time * 0.42
      const x1 = cx + Math.cos(a) * rx * 0.88
      const y1 = cy + Math.sin(a) * ry * 0.88
      const x2 = cx + Math.cos(a) * rx * 1.15
      const y2 = cy + Math.sin(a) * ry * 1.15
      drawPolyline(g, [[x1, y1], [x2, y2]], k % 2 === 0 ? '#ffe082' : '#7cf0ff', 2.4 * S, 0.92)
      const nx = cx + Math.cos(a) * rx * 1.04
      const ny = cy + Math.sin(a) * ry * 1.04
      g.circle(nx, ny, 3.2 * S).fill({ color: k % 2 === 0 ? 0x72ebff : 0xc682ff, alpha: 0.96 })
    }

    // Counter-rotating additive energy rings
    drawSegmentedArc(vfxG, cx, cy, rx * 1.18, ry * 1.18, time * 1.2, Math.PI * 2 + time * 1.2, '#72ebff', 2.2 * S, 0.72 * boost, 24)
    drawSegmentedArc(vfxG, cx, cy, rx * 0.82, ry * 0.82, -time * 2.1, Math.PI * 2 - time * 2.1, '#c47dff', 2 * S, 0.78 * boost, 18)

    // Orbiting portal sparkles
    for (let k = 0; k < 5; k += 1) {
      const u = (time * 0.55 + k * 0.2) % 1
      const a = time * 1.4 + k * 1.25
      const spX = cx + Math.cos(a) * rx * (0.4 + u * 0.7)
      const spY = cy + Math.sin(a) * ry * (0.4 + u * 0.6) - u * 18 * S
      g.circle(spX, spY, 2.2 * S).fill({ color: k % 2 === 0 ? 0x9cf6ff : 0xdfb2ff, alpha: Math.sin(u * Math.PI) * 0.9 })
    }

    drawAdditiveGlow(glowG, cx, cy, 86 * S * pulse * boost, '#56dcff', 0.34 * boost)
    drawAdditiveGlow(glowG, cx, cy, 56 * S * pulse, '#b574ff', 0.28 * boost)
  } else if (st.id === 'blacksmith') {
    // ── 星穹鍛造爐: Glowing Amber-Orange Forge Anvil Pedestal + Rising Embers ──
    // Octagonal stone hearth base
    drawPolygon(
      g,
      [
        [sx - 28 * S, sy + 4 * S],
        [sx - 21 * S, sy - 9 * S],
        [sx + 21 * S, sy - 9 * S],
        [sx + 28 * S, sy + 4 * S],
        [sx + 18 * S, sy + 12 * S],
        [sx - 18 * S, sy + 12 * S],
      ],
      '#1d1728',
      0.98,
      isHovered ? '#ffe099' : '#d88246',
      1.8 * S,
      0.92
    )
    // Glowing molten hearth trough
    g.ellipse(sx, sy - 6 * S, 19 * S, 7 * S).fill({ color: 0xff6b2b, alpha: 0.72 * pulse })
    g.ellipse(sx, sy - 6 * S, 11 * S, 4 * S).fill({ color: 0xffe07d, alpha: 0.88 * pulse })

    // Sculpted forge anvil pedestal
    drawPolygon(
      g,
      [
        [sx - 11 * S, sy - 6 * S],
        [sx - 8 * S, sy - 20 * S],
        [sx + 8 * S, sy - 20 * S],
        [sx + 11 * S, sy - 6 * S],
      ],
      '#282038',
      0.98,
      '#ff9d5c',
      1.4 * S
    )
    // Anvil horn & broad striking face
    drawPolygon(
      g,
      [
        [sx - 25 * S, sy - 28 * S],
        [sx - 12 * S, sy - 32 * S],
        [sx + 20 * S, sy - 32 * S],
        [sx + 23 * S, sy - 24 * S],
        [sx + 12 * S, sy - 20 * S],
        [sx - 12 * S, sy - 20 * S],
      ],
      '#312844',
      0.98,
      isHovered ? '#fff0b2' : '#ffab66',
      1.8 * S,
      0.96
    )
    drawPolyline(g, [[sx - 16 * S, sy - 30 * S], [sx + 18 * S, sy - 30 * S]], '#ffe4a3', 2 * S, 0.86)

    // Hovering heated forged blade above anvil
    const swordY = sy - 46 * S + Math.sin(time * 3.8) * 3 * S
    drawPolygon(
      g,
      [
        [sx - 18 * S, swordY],
        [sx - 6 * S, swordY - 3.5 * S],
        [sx + 14 * S, swordY - 3 * S],
        [sx + 22 * S, swordY],
        [sx + 14 * S, swordY + 3 * S],
        [sx - 6 * S, swordY + 3.5 * S],
      ],
      '#ff9a4d',
      0.95,
      '#fff5cc',
      1.3 * S
    )
    drawPolyline(g, [[sx - 10 * S, swordY - 7 * S], [sx - 10 * S, swordY + 7 * S]], '#ffd870', 2.4 * S, 0.95)

    // Rising glowing ember sparks (additive)
    for (let k = 0; k < 8; k += 1) {
      const u = (time * 0.72 + k * 0.125) % 1
      const ex = sx + Math.sin(time * 3.8 + k * 2.1) * 18 * S
      const ey = sy - 10 * S - u * 66 * S
      const er = (2.8 - u * 1.4) * S
      const eAlpha = Math.sin(u * Math.PI) * 0.95 * boost
      const eCol = k % 2 === 0 ? '#ff9d5c' : '#ffe27a'
      drawPolygon(vfxG, [[ex, ey - er * 1.4], [ex + er, ey], [ex, ey + er * 1.4], [ex - er, ey]], eCol, eAlpha)
    }

    drawAdditiveGlow(glowG, sx, sy - 22 * S, 64 * S * pulse * boost, '#ff853d', 0.34 * boost)
    drawAdditiveGlow(glowG, sx, sy - 38 * S, 36 * S * pulse, '#ffd670', 0.24 * boost)
  } else if (st.id === 'merchant') {
    // ── 星港交易所: Warm Golden Trading Kiosk Crystal Prism + Rotating Coin-Halo ──
    // Hexagonal gilded trading kiosk pedestal
    drawPolygon(
      g,
      [
        [sx - 24 * S, sy + 4 * S],
        [sx - 18 * S, sy - 10 * S],
        [sx + 18 * S, sy - 10 * S],
        [sx + 24 * S, sy + 4 * S],
        [sx + 14 * S, sy + 11 * S],
        [sx - 14 * S, sy + 11 * S],
      ],
      '#1a1a38',
      0.98,
      isHovered ? '#fff4bd' : '#ffd670',
      1.8 * S,
      0.94
    )
    // Ornate kiosk counter body with gold filigree
    drawPolygon(
      g,
      [
        [sx - 18 * S, sy - 8 * S],
        [sx - 15 * S, sy - 25 * S],
        [sx + 15 * S, sy - 25 * S],
        [sx + 18 * S, sy - 8 * S],
      ],
      '#241f46',
      0.98,
      '#e8ba58',
      1.6 * S
    )
    drawPolyline(g, [[sx - 14 * S, sy - 17 * S], [sx + 14 * S, sy - 17 * S]], '#ffd870', 1.6 * S, 0.85)
    g.circle(sx, sy - 17 * S, 3.6 * S).fill({ color: 0x72ebff, alpha: 0.92 })

    // Floating multi-faceted warm golden trading crystal prism
    const prismY = sy - 48 * S + Math.sin(time * 3.1 + 1.2) * 3.5 * S
    const spinW = (11 + Math.abs(Math.cos(time * 2.0)) * 5) * S
    drawPolygon(
      g,
      [
        [sx, prismY - 21 * S],
        [sx + spinW, prismY],
        [sx, prismY + 19 * S],
        [sx - spinW, prismY],
      ],
      '#ffd15c',
      0.95,
      '#fff8d6',
      1.6 * S,
      0.96
    )
    drawPolygon(
      g,
      [
        [sx, prismY - 17 * S],
        [sx + spinW * 0.45, prismY - 1 * S],
        [sx, prismY + 11 * S],
        [sx - spinW * 0.25, prismY - 1 * S],
      ],
      '#fff9dc',
      0.72
    )

    // Rotating golden coin-halo around the crystal prism
    drawSegmentedArc(vfxG, sx, prismY + 2 * S, 28 * S, 11 * S, time * 1.8, Math.PI * 2 + time * 1.8, '#ffe07d', 1.8 * S, 0.85 * boost, 16)
    for (let k = 0; k < 5; k += 1) {
      const a = time * 1.9 + (k * Math.PI * 2) / 5
      const cx = sx + Math.cos(a) * 26 * S
      const cy = prismY + 2 * S + Math.sin(a) * 10 * S
      const coinW = (2.6 + Math.abs(Math.cos(a * 2 + time)) * 2.4) * S
      g.ellipse(cx, cy, coinW, 4.6 * S).fill({ color: 0xffd666, alpha: 0.95 })
      g.ellipse(cx, cy, coinW, 4.6 * S).stroke({ color: 0xfff8d4, width: 1 * S, alpha: 0.9 })
    }

    drawAdditiveGlow(glowG, sx, prismY, 58 * S * pulse * boost, '#ffd05c', 0.34 * boost)
  } else if (st.id === 'trainer') {
    // ── 星靈導師: Floating Violet-Cyan Arcane Obelisk + Orbiting Star Rings ──
    // Sacred rune plinth
    drawPolygon(
      g,
      [
        [sx - 23 * S, sy + 4 * S],
        [sx - 17 * S, sy - 8 * S],
        [sx + 17 * S, sy - 8 * S],
        [sx + 23 * S, sy + 4 * S],
        [sx + 13 * S, sy + 11 * S],
        [sx - 13 * S, sy + 11 * S],
      ],
      '#171836',
      0.98,
      isHovered ? '#e8c4ff' : '#c47dff',
      1.8 * S,
      0.92
    )

    // Floating segmented arcane obelisk
    const bob = Math.sin(time * 2.9 + 2.4) * 4 * S
    const obY = sy - 38 * S + bob
    drawPolygon(
      g,
      [
        [sx, obY - 32 * S],
        [sx + 12 * S, obY - 12 * S],
        [sx + 9 * S, obY + 18 * S],
        [sx, obY + 25 * S],
        [sx - 9 * S, obY + 18 * S],
        [sx - 12 * S, obY - 12 * S],
      ],
      '#1e1a44',
      0.98,
      '#c47dff',
      2 * S,
      0.96
    )
    // Cyan-violet glowing inner core crystal
    drawPolygon(
      g,
      [
        [sx, obY - 22 * S],
        [sx + 6.5 * S, obY - 3 * S],
        [sx, obY + 15 * S],
        [sx - 6.5 * S, obY - 3 * S],
      ],
      '#9d74ff',
      0.88,
      '#84f2ff',
      1.3 * S,
      0.94
    )
    drawFourPointStar(vfxG, sx, obY - 3 * S, 11 * S * pulse, 3 * S, time * 1.4, '#e6fbff', 0.92)

    // Floating capstone spire
    const capY = obY - 40 * S + Math.sin(time * 4.2) * 2 * S
    drawPolygon(
      g,
      [[sx, capY - 8 * S], [sx + 5 * S, capY + 2 * S], [sx, capY + 5 * S], [sx - 5 * S, capY + 2 * S]],
      '#72ebff',
      0.96,
      '#ffffff',
      1 * S
    )

    // Twin orbiting star rings (additive)
    drawSegmentedArc(vfxG, sx, obY - 2 * S, 31 * S, 12 * S, time * 2.1, Math.PI * 2 + time * 2.1, '#c47dff', 2 * S, 0.86 * boost, 18)
    drawSegmentedArc(vfxG, sx, obY - 2 * S, 14 * S, 32 * S, -time * 1.6, Math.PI * 2 - time * 1.6, '#72ebff', 1.8 * S, 0.82 * boost, 18)
    for (let k = 0; k < 3; k += 1) {
      const a = time * 2.2 + (k * Math.PI * 2) / 3
      const ox = sx + Math.cos(a) * 31 * S
      const oy = obY - 2 * S + Math.sin(a) * 12 * S
      drawFourPointStar(vfxG, ox, oy, 6.2 * S, 2 * S, time * 3 + k, k % 2 === 0 ? '#8ef5ff' : '#e6b8ff', 0.95)
    }

    drawAdditiveGlow(glowG, sx, obY, 62 * S * pulse * boost, '#b572ff', 0.34 * boost)
    drawAdditiveGlow(glowG, sx, obY - 6 * S, 36 * S * pulse, '#72ebff', 0.24 * boost)
  } else {
    // ── 懸賞看板: Emerald-Gold Holographic Mission Board Pillar + Pulsing Quest Badge ──
    // Obsidian-emerald pillar base
    drawPolygon(
      g,
      [
        [sx - 26 * S, sy + 4 * S],
        [sx - 20 * S, sy - 7 * S],
        [sx + 20 * S, sy - 7 * S],
        [sx + 26 * S, sy + 4 * S],
        [sx + 16 * S, sy + 11 * S],
        [sx - 16 * S, sy + 11 * S],
      ],
      '#122029',
      0.98,
      isHovered ? '#ffe894' : '#71e0a0',
      1.8 * S,
      0.92
    )

    // Twin gilded board pillars
    for (const side of [-1, 1]) {
      const px = sx + side * 20 * S
      drawPolygon(
        g,
        [
          [px - 3.5 * S, sy - 4 * S],
          [px - 2.8 * S, sy - 54 * S],
          [px + 2.8 * S, sy - 54 * S],
          [px + 3.5 * S, sy - 4 * S],
        ],
        '#1b2538',
        0.98,
        '#d9b05c',
        1.4 * S
      )
    }
    // Top ornate gilded arch beam
    drawPolygon(
      g,
      [
        [sx - 25 * S, sy - 52 * S],
        [sx - 18 * S, sy - 59 * S],
        [sx + 18 * S, sy - 59 * S],
        [sx + 25 * S, sy - 52 * S],
      ],
      '#222a40',
      0.98,
      '#ffd670',
      1.6 * S
    )

    // Emerald-gold holographic mission board screen
    const holoPulse = 0.8 + Math.sin(time * 4.5) * 0.2
    drawPolygon(
      g,
      [
        [sx - 17 * S, sy - 14 * S],
        [sx - 17 * S, sy - 50 * S],
        [sx + 17 * S, sy - 50 * S],
        [sx + 17 * S, sy - 14 * S],
      ],
      '#155e49',
      0.66 * holoPulse,
      '#74f5b4',
      1.8 * S,
      0.94
    )
    // Holographic bounty cards & scan lines
    for (let c = -1; c <= 1; c += 1) {
      const cardX = sx + c * 10 * S
      const cardY = sy - 33 * S + (c === 0 ? -2 * S : 2 * S)
      drawPolygon(
        g,
        [
          [cardX - 4 * S, cardY - 8 * S],
          [cardX + 4 * S, cardY - 8 * S],
          [cardX + 4 * S, cardY + 7 * S],
          [cardX - 4 * S, cardY + 7 * S],
        ],
        c === 0 ? '#ffe082' : '#96ffca',
        0.42 + (isHovered ? 0.22 : 0),
        '#d6ffea',
        0.9 * S,
        0.82
      )
      drawPolyline(g, [[cardX - 2.5 * S, cardY - 3 * S], [cardX + 2.5 * S, cardY - 3 * S]], '#ffffff', 1.1 * S, 0.78)
      drawPolyline(g, [[cardX - 2.5 * S, cardY + 1.5 * S], [cardX + 2 * S, cardY + 1.5 * S]], '#ffe899', 1.1 * S, 0.72)
    }
    // Sweeping horizontal hologram scan bar
    const scanU = (time * 0.7) % 1
    const scanY = sy - 49 * S + scanU * 34 * S
    drawPolyline(vfxG, [[sx - 16 * S, scanY], [sx + 16 * S, scanY]], '#a6ffcf', 2 * S, 0.72 * boost)

    // Pulsing golden-emerald Quest Badge hovering above top arch
    const badgeY = sy - 70 * S + Math.sin(time * 4.8) * 3.2 * S
    const badgeScale = 1 + Math.sin(time * 6) * 0.08
    drawPolygon(
      g,
      [
        [sx, badgeY - 10 * S * badgeScale],
        [sx + 9 * S * badgeScale, badgeY],
        [sx, badgeY + 10 * S * badgeScale],
        [sx - 9 * S * badgeScale, badgeY],
      ],
      '#ffd666',
      0.96,
      '#fffbe0',
      1.5 * S
    )
    // Exclamation glyph inside quest badge
    drawPolyline(g, [[sx, badgeY - 5 * S], [sx, badgeY + 1.5 * S]], '#162822', 2.4 * S, 0.96)
    g.circle(sx, badgeY + 4.8 * S, 1.4 * S).fill({ color: 0x162822, alpha: 0.96 })
    drawFourPointStar(vfxG, sx, badgeY, 15 * S * badgeScale, 3.5 * S, time * 1.2, '#a8ffd0', 0.65 * boost)

    drawAdditiveGlow(glowG, sx, sy - 34 * S, 60 * S * pulse * boost, '#68e8a8', 0.3 * boost)
    drawAdditiveGlow(glowG, sx, badgeY, 34 * S * pulse, '#ffd670', 0.28 * boost)
  }

  // Hover highlight celebratory sparkles around station
  if (isHovered) {
    for (let k = 0; k < 4; k += 1) {
      const u = (time * 1.1 + k * 0.25) % 1
      const a = time * 2.4 + (k * Math.PI) / 2
      const rx = (st.id === 'portal' ? 52 : 30) * S
      const spX = sx + Math.cos(a) * rx
      const spY = sy - u * 64 * S + Math.sin(a) * 10 * S
      drawFourPointStar(vfxG, spX, spY, 6 * S, 1.8 * S, time * 4 + k, col, Math.sin(u * Math.PI) * 0.95)
    }
  }
}

function renderHubScene(bgG, telegraphG, glowG, actorG, vfxG, spritePool, textures, labelPool, width, height, engine, time) {
  spritePool.beginFrame()
  const camera = engine.camera || { x: 50, y: 50 }
  const scaleFactor = clamp(Math.min(width, height) / 760, 0.72, 1.35)
  const depthScale = (sy) => (0.86 + clamp(sy / height) * 0.24) * scaleFactor
  const pxShift = (50 - camera.x) * (width / 100) * 0.18
  const pyShift = (50 - camera.y) * (height / 100) * 0.18

  // ── 1. Warm Obsidian-Gold Cosmic Sky & Starfield (bgG) ──
  bgG.rect(0, 0, width, height).fill({ color: 0x080a17, alpha: 1 })
  const maxDim = Math.max(width, height)
  bgG.ellipse(width * 0.5 + pxShift * 0.5, height * 0.42 + pyShift * 0.5, maxDim * 0.58, maxDim * 0.42)
    .fill({ color: 0x1c2246, alpha: 0.38 })
  bgG.ellipse(width * 0.34 + pxShift * 0.4, height * 0.54 + pyShift * 0.4, maxDim * 0.38, maxDim * 0.28)
    .fill({ color: 0x4b311a, alpha: 0.28 })
  bgG.ellipse(width * 0.68 - pxShift * 0.35, height * 0.32 + pyShift * 0.35, maxDim * 0.34, maxDim * 0.24)
    .fill({ color: 0x184359, alpha: 0.22 })
  bgG.ellipse(width * 0.5 + pxShift * 0.25, height * 0.22 + pyShift * 0.25, maxDim * 0.28, maxDim * 0.18)
    .fill({ color: 0x3b2a5c, alpha: 0.24 })

  // Twinkling cosmic starfield
  for (let i = 0; i < STAR_SEEDS.length; i += 1) {
    const s = STAR_SEEDS[i]
    const sx = (s.x * width + pxShift * 0.32 + width) % width
    const sy = (s.y * height + pyShift * 0.32 + height) % height
    const twinkle = 0.24 + (Math.sin(time * s.speed + i) + 1) * 0.34
    const col = i % 3 === 0 ? '#ffe196' : i % 4 === 0 ? '#84f0ff' : '#e6ecff'
    if (s.sparkle) {
      drawFourPointStar(bgG, sx, sy, s.size * 3.2, s.size * 0.78, time * 0.35 + i, col, twinkle)
    } else {
      bgG.circle(sx, sy, s.size).fill({ color: parseColor(col), alpha: twinkle })
    }
  }

  // ── 2. Grand Circular Obsidian-Gold Sanctuary Plaza Platform (upgraded drawDais) ──
  const plaza = worldToScreen(50, 52, width, height, camera)
  const plazaRx = (43 / 100) * width
  const plazaRy = (39 / 100) * height

  // Deep drop shadow & stepped outer obsidian ring
  bgG.ellipse(plaza.x, plaza.y + 10 * scaleFactor, plazaRx * 1.03, plazaRy * 1.03).fill({ color: 0x03050d, alpha: 0.78 })
  bgG.ellipse(plaza.x, plaza.y, plazaRx, plazaRy).fill({ color: 0x101427, alpha: 0.94 })
  drawEllipseOutline(bgG, plaza.x, plaza.y, plazaRx, plazaRy, '#c99c4e', 2.8 * scaleFactor, 0.78)
  drawEllipseOutline(bgG, plaza.x, plaza.y, plazaRx * 0.975, plazaRy * 0.975, '#72ebff', 1.2 * scaleFactor, 0.36)

  // Concentric marble-obsidian tile terraces
  bgG.ellipse(plaza.x, plaza.y, plazaRx * 0.92, plazaRy * 0.92).fill({ color: 0x151a31, alpha: 0.92 })
  bgG.ellipse(plaza.x, plaza.y, plazaRx * 0.76, plazaRy * 0.76).fill({ color: 0x111529, alpha: 0.92 })
  bgG.ellipse(plaza.x, plaza.y, plazaRx * 0.56, plazaRy * 0.56).fill({ color: 0x171c36, alpha: 0.92 })
  bgG.ellipse(plaza.x, plaza.y, plazaRx * 0.33, plazaRy * 0.33).fill({ color: 0x10152a, alpha: 0.96 })

  // Radial marble masonry joints & inlaid antique-gold rings
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8
    const isCardinal = i % 2 === 0
    drawPolyline(
      bgG,
      [
        [plaza.x + Math.cos(a) * plazaRx * 0.33, plaza.y + Math.sin(a) * plazaRy * 0.33],
        [plaza.x + Math.cos(a) * plazaRx * 0.92, plaza.y + Math.sin(a) * plazaRy * 0.92],
      ],
      isCardinal ? '#cfa356' : '#586894',
      (isCardinal ? 1.4 : 1.0) * scaleFactor,
      isCardinal ? 0.32 : 0.16
    )
  }
  drawSegmentedArc(bgG, plaza.x, plaza.y, plazaRx * 0.92, plazaRy * 0.92, time * 0.06, Math.PI * 2 + time * 0.06, '#e2b766', 1.8 * scaleFactor, 0.52, 36)
  drawEllipseOutline(bgG, plaza.x, plaza.y, plazaRx * 0.76, plazaRy * 0.76, '#cfa356', 1.3 * scaleFactor, 0.35)
  drawSegmentedArc(bgG, plaza.x, plaza.y, plazaRx * 0.56, plazaRy * 0.56, -time * 0.09, Math.PI * 2 - time * 0.09, '#72ebff', 1.4 * scaleFactor, 0.38, 28)

  // Warm Golden Compass Rose at the heart of the Sanctuary Dais
  const compRx = plazaRx * 0.31
  const compRy = plazaRy * 0.31
  drawSegmentedArc(bgG, plaza.x, plaza.y, compRx, compRy, time * 0.16, Math.PI * 2 + time * 0.16, '#ffd670', 2.2 * scaleFactor, 0.76, 28)
  drawSegmentedArc(bgG, plaza.x, plaza.y, compRx * 0.76, compRy * 0.76, -time * 0.26, Math.PI * 2 - time * 0.26, '#72ebff', 1.6 * scaleFactor, 0.68, 20)
  // 8-point compass rose star (4 gold cardinal needles + 4 cyan diagonal needles)
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4
    const isMajor = i % 2 === 0
    const lenMul = isMajor ? 0.92 : 0.64
    const sideW = isMajor ? 0.13 : 0.09
    const tipX = plaza.x + Math.cos(a) * compRx * lenMul
    const tipY = plaza.y + Math.sin(a) * compRy * lenMul
    const lX = plaza.x + Math.cos(a - Math.PI * 0.5) * compRx * sideW
    const lY = plaza.y + Math.sin(a - Math.PI * 0.5) * compRy * sideW
    const rX = plaza.x + Math.cos(a + Math.PI * 0.5) * compRx * sideW
    const rY = plaza.y + Math.sin(a + Math.PI * 0.5) * compRy * sideW
    drawPolygon(bgG, [[plaza.x, plaza.y], [lX, lY], [tipX, tipY]], isMajor ? '#f4ca6c' : '#6ae4f5', isMajor ? 0.52 : 0.4)
    drawPolygon(bgG, [[plaza.x, plaza.y], [rX, rY], [tipX, tipY]], isMajor ? '#9c7334' : '#357b99', isMajor ? 0.45 : 0.34)
  }
  bgG.ellipse(plaza.x, plaza.y, compRx * 0.22, compRy * 0.22).fill({ color: 0x161c38, alpha: 0.96 })
  drawEllipseOutline(bgG, plaza.x, plaza.y, compRx * 0.22, compRy * 0.22, '#ffe08a', 1.8 * scaleFactor, 0.85)
  drawFourPointStar(bgG, plaza.x, plaza.y, 12 * scaleFactor, 4 * scaleFactor, time * 0.35, '#fff3cc', 0.82)
  drawAdditiveGlow(glowG, plaza.x, plaza.y, 96 * scaleFactor, '#ffd670', 0.14)
  drawAdditiveGlow(glowG, plaza.x, plaza.y, 58 * scaleFactor, '#72ebff', 0.11)

  // ── 3. Interactive Energy Conduits & Station Ground Selection Rings (Hover Highlight!) ──
  const pointerWorld = engine.pointerWorld
  const hero = engine.hero
  const hoveredMap = new Map()

  for (let i = 0; i < HUB_STATIONS.length; i += 1) {
    const st = HUB_STATIONS[i]
    const sp = worldToScreen(st.x, st.y, width, height, camera)
    const isHovered = pointerWorld
      ? Math.hypot(pointerWorld.x - st.x, pointerWorld.y - st.y) <= (st.radius || 7.5) + 2.5
      : false
    const nearHero = hero ? Math.hypot(hero.x - st.x, hero.y - st.y) <= (st.radius || 7.5) + 4 : false
    hoveredMap.set(st.id, isHovered)

    // Illuminated energy conduit from central compass rose to station
    drawPolyline(
      bgG,
      [[plaza.x, plaza.y], [sp.x, sp.y]],
      st.color || '#ffd670',
      (isHovered ? 3.2 : 1.6) * scaleFactor,
      isHovered ? 0.55 : 0.2
    )
    if (isHovered) {
      drawPolyline(vfxG, [[plaza.x, plaza.y], [sp.x, sp.y]], '#fff4cc', 1.4 * scaleFactor, 0.52)
    }

    // Ground selection ring & hover highlight
    const rx = Math.max(38 * scaleFactor, ((st.radius || 7.5) / 100) * width)
    const ry = Math.max(20 * scaleFactor, ((st.radius || 7.5) / 100) * height * 0.62)
    const ringPulse = 1 + Math.sin(time * (isHovered ? 7 : 2.6) + i) * (isHovered ? 0.05 : 0.025)
    const activeAlpha = isHovered ? 0.96 : nearHero ? 0.72 : 0.44

    telegraphG.ellipse(sp.x, sp.y + 4 * scaleFactor, rx * ringPulse, ry * ringPulse)
      .fill({ color: parseColor(st.color), alpha: isHovered ? 0.22 : nearHero ? 0.11 : 0.06 })
    drawSegmentedArc(
      telegraphG,
      sp.x,
      sp.y + 4 * scaleFactor,
      rx * ringPulse,
      ry * ringPulse,
      time * (isHovered ? 2.2 : 0.75) + i,
      Math.PI * 2 + time * (isHovered ? 2.2 : 0.75) + i,
      st.color,
      (isHovered ? 3.0 : 1.8) * scaleFactor,
      activeAlpha,
      24
    )
    drawEllipseOutline(
      telegraphG,
      sp.x,
      sp.y + 4 * scaleFactor,
      rx * 0.76 * ringPulse,
      ry * 0.76 * ringPulse,
      isHovered ? '#fff6d4' : st.color,
      (isHovered ? 1.8 : 1.1) * scaleFactor,
      isHovered ? 0.88 : 0.34
    )
    if (isHovered) {
      drawAdditiveGlow(glowG, sp.x, sp.y + 4 * scaleFactor, rx * 0.95, st.color, 0.32)
    }
  }

  // Hub click-to-walk waypoint marker
  if (engine.moveMarker) {
    const m = engine.moveMarker
    const mp = worldToScreen(m.x, m.y, width, height, camera)
    const fade = typeof m.life === 'number'
      ? clamp(m.life / 1.4)
      : typeof m.timer === 'number' && (m.maxTimer || m.duration)
        ? clamp(m.timer / (m.maxTimer || m.duration))
        : 0.85
    const pulse = 1 + Math.sin(time * 8) * 0.14
    drawSegmentedArc(telegraphG, mp.x, mp.y, 18 * pulse, 9 * pulse, time * 2, Math.PI * 2 + time * 2, '#ffd670', 1.8, fade * 0.85, 16)
    drawEllipseOutline(telegraphG, mp.x, mp.y, 9.5 * pulse, 4.8 * pulse, '#8ef5ff', 1.2, fade * 0.75)
  }

  // ── 4. Hero Sprite (with Walking Stride Animation in Hub!) ──
  if (hero && !hero.isDead) {
    const hp = worldToScreen(hero.x, hero.y, width, height, camera)
    const s = depthScale(hp.y)
    drawAdditiveGlow(glowG, hp.x, hp.y - 6 * s, 44 * s, '#72ebff', 0.2)
    drawAdditiveGlow(glowG, hp.x, hp.y, 26 * s, '#ffd670', 0.12)

    if (textures.hero) {
      const cfg = SPRITE_CONFIG.hero
      const baseScale = (cfg.size * s) / Math.max(1, textures.hero.width || 512)
      const flip = getFacingSign(hero)
      const speed = Math.hypot(hero.vx || 0, hero.vy || 0)
      const isMoving = speed > 0.45

      let oy = 0
      let sxMul = 1
      let syMul = 1
      let rot = 0
      let skewX = 0

      if (isMoving) {
        const stride = hero.stridePhase || time * 10.5
        const hop = Math.abs(Math.sin(stride))
        const plant = 1 - hop
        oy -= hop * 6.8 * s
        sxMul = 0.95 + plant * 0.1
        syMul = 1.05 - plant * 0.1
        skewX = (-0.13 - Math.sin(stride) * 0.045) * flip
        rot = (0.05 + Math.cos(stride) * 0.045) * flip
      } else {
        const breathe = Math.sin(time * 3.4)
        oy += breathe * 1.5 * s
        sxMul = 1 + breathe * 0.02
        syMul = 1 - breathe * 0.02
      }

      // Ground contact shadow beneath hero sprite
      actorG.ellipse(hp.x, hp.y + 4 * s, 21 * s, 7 * s).fill({ color: 0x040712, alpha: 0.56 })
      spritePool.acquire(
        textures.hero,
        hp.x,
        hp.y + oy,
        baseScale * flip * sxMul,
        baseScale * syMul,
        cfg.anchorX,
        cfg.anchorY,
        hero.y,
        { tint: 0xffffff, alpha: 1, rotation: rot, skewX }
      )
      drawHeroLookLayers(spritePool, textures, engine, '', hp.x, hp.y + oy, baseScale * flip * sxMul, baseScale * syMul, cfg, hero.y, {
        tint: 0xffffff,
        alpha: 1,
        rotation: rot,
        skewX,
      })
    }
  }

  // ── 5. Y-Sorted Perimeter Pillars, 5 Interactive Stations, Relaxing Allies & Fallback Hero ──
  const entries = []
  for (let i = 0; i < HUB_PILLAR_SEEDS.length; i += 1) {
    entries.push({ type: 'pillar', y: HUB_PILLAR_SEEDS[i].wy, data: HUB_PILLAR_SEEDS[i], idx: i })
  }
  for (let i = 0; i < HUB_STATIONS.length; i += 1) {
    entries.push({ type: 'station', y: HUB_STATIONS[i].y, data: HUB_STATIONS[i], idx: i })
  }
  if (hero && !hero.isDead && !textures.hero) {
    entries.push({ type: 'heroFallback', y: hero.y, data: hero, idx: 0 })
  }

  entries.sort((a, b) => a.y - b.y)

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]
    if (entry.type === 'pillar') {
      const p = worldToScreen(entry.data.wx, entry.data.wy, width, height, camera)
      drawHubPillar(actorG, glowG, vfxG, entry.data, p.x, p.y, depthScale(p.y), time, entry.idx)
    } else if (entry.type === 'station') {
      const st = entry.data
      const p = worldToScreen(st.x, st.y, width, height, camera)
      const isHovered = Boolean(hoveredMap.get(st.id))
      drawHubStation(actorG, vfxG, glowG, st, p.x, p.y, depthScale(p.y), time, isHovered)
    } else if (entry.type === 'heroFallback') {
      const p = worldToScreen(entry.data.x, entry.data.y, width, height, camera)
      drawHero(actorG, entry.data, p.x, p.y, width, height, camera, depthScale(p.y), time, false, 1)
    }
  }

  // ── 6. Warm Drifting Sanctuary Starlight Motes & Hub Particles (vfxG) ──
  for (let i = 0; i < MOTE_SEEDS.length; i += 1) {
    const m = MOTE_SEEDS[i]
    const mx = (m.x * width + Math.sin(time * m.speed + m.phase) * 18 + width) % width
    const my = (m.y * height - time * m.speed * 15 + height * 3) % height
    const alpha = 0.1 + (Math.sin(time * 1.9 + m.phase) + 1) * 0.14
    const col = i % 3 === 0 ? '#72ebff' : '#ffd87a'
    vfxG.circle(mx, my, m.size * 1.15).fill({ color: parseColor(col), alpha })
  }

  // Render any active Hub particles (e.g. crafting, clicking stations)
  if (engine.settings?.effects !== false && Array.isArray(engine.particles)) {
    for (let i = 0; i < engine.particles.length; i += 1) {
      const pt = engine.particles[i]
      const pp = worldToScreen(pt.x, pt.y, width, height, camera)
      const lifeRatio = pt.maxLife ? clamp((pt.life || 0) / pt.maxLife) : (pt.alpha ?? 0.8)
      const alpha = clamp((pt.alpha ?? 1) * lifeRatio)
      if (alpha <= 0.01) continue
      const r = (pt.size || pt.radius || 3) * scaleFactor
      vfxG.circle(pp.x, pp.y, r).fill({ color: parseColor(pt.color || '#ffd670'), alpha })
    }
  }

  // ── 7. Crisp Station Labels & Relaxing Guild Ally Names (labelPool) ──
  for (let i = 0; i < HUB_STATIONS.length; i += 1) {
    const st = HUB_STATIONS[i]
    const sp = worldToScreen(st.x, st.y, width, height, camera)
    const s = depthScale(sp.y)
    const isHovered = Boolean(hoveredMap.get(st.id))
    const labelText = st.id === 'portal'
      ? `${st.icon} ${st.name} (點擊出擊)`
      : `${st.icon} ${st.name}`
    const labelOffset = st.id === 'bounty' ? 88 * s : 84 * s
    const hoverLift = isHovered ? -4 * s : 0
    const labelY = st.id === 'portal'
      ? sp.y + 26 * s + hoverLift
      : Math.max(46 * scaleFactor, sp.y - labelOffset + hoverLift)

    labelPool.acquire(labelText, sp.x, labelY, {
      fill: isHovered ? '#ffffff' : st.color,
      fontSize: isHovered ? 14 : (st.id === 'portal' ? 13.5 : 12.5),
      alpha: 1,
      scale: isHovered ? 1.06 : 1,
    })
    if (st.sub) {
      labelPool.acquire(st.sub, sp.x, labelY + 16 * scaleFactor, {
        fill: isHovered ? '#ffeaa8' : '#b8c8e6',
        fontSize: 9.8,
        alpha: isHovered ? 0.96 : 0.72,
      })
    }
  }

}

// ============================================================================
// REACT COMPONENT
// ============================================================================
export default function PixiArena({ engine, onSyncHud, onOpenPanel }) {
  const hostRef = useRef(null)
  const engineRef = useRef(engine)
  const syncHudRef = useRef(onSyncHud)
  const openPanelRef = useRef(onOpenPanel)

  engineRef.current = engine
  syncHudRef.current = onSyncHud
  openPanelRef.current = onOpenPanel

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    let disposed = false
    let isReady = false
    let app = null
    let effekseerOverlay = null

    const initPixi = async () => {
      const pixiApp = new Application()
      await pixiApp.init({
        antialias: true,
        autoDensity: true,
        backgroundAlpha: 0,
        preference: 'webgl',
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        resizeTo: host,
      })

      if (disposed) {
        pixiApp.destroy(true, true)
        return
      }

      app = pixiApp
      isReady = true
      app.canvas.className = 'arena-pixi-canvas'
      // Absolutely positioned so the canvas never feeds back into the host's size.
      app.canvas.style.position = 'absolute'
      app.canvas.style.inset = '0'
      app.canvas.style.display = 'block'
      app.canvas.setAttribute('aria-hidden', 'true')
      host.appendChild(app.canvas)

      const root = new Container()
      const bgGraphics = new Graphics()
      const floorTexLayer = new ZoneFloorLayer()
      const decalLayer = new ZoneDecalLayer()
      const atmosphereLayer = new AtmosphereLayer()
      const sceneryGraphics = new Graphics()
      const telegraphGraphics = new Graphics()
      const glowGraphics = new Graphics()
      glowGraphics.blendMode = 'add'
      const spriteLayer = new Container()
      spriteLayer.sortableChildren = true
      const spritePool = new SpritePool(spriteLayer, 240)
      const textures = {}
      const anim = new ActorAnimator()
      let lastSceneKey = ''
      let lastHeroLookKey = ''
      const shadowGraphics = new Graphics()
      const overlayGraphics = new Graphics()

      loadSpriteTextures(textures, Assets, () => disposed)
      loadDerivedTextures(textures, Assets, () => disposed)
      loadArenaTextures(textures, Assets, () => disposed)

      const actorGraphics = new Graphics()
      const vfxGraphics = new Graphics()
      vfxGraphics.blendMode = 'add'
      // Cinematic pass (settings.cinematic): bloom = blurred additive copies of the glow and skill
      // VFX layers, plus a gentle contrast / saturation grade on the whole stage.
      const vfxBloomGraphics = new Graphics()
      vfxBloomGraphics.blendMode = 'add'
      const vfxBloomBlur = new BlurFilter({ strength: 14, quality: 3 })
      vfxBloomGraphics.filters = [vfxBloomBlur]
      vfxBloomGraphics.alpha = 0.4 // halo only: stronger bloom washes big skills over the actors
      const glowBloomGraphics = new Graphics()
      glowBloomGraphics.blendMode = 'add'
      glowBloomGraphics.filters = [new BlurFilter({ strength: 10, quality: 2 })]
      glowBloomGraphics.alpha = 0.45
      const grade = new ColorMatrixFilter()
      grade.contrast(0.14, false)
      grade.saturate(0.16, true)
      let cinematicOn = null
      const particleFxLayer = new ParticleFxLayer(180)
      effekseerOverlay = new EffekseerOverlay(host)

      const worldUiContainer = new Container()
      const hpBarGraphics = new Graphics()
      const floatTextLayer = new Container()
      const labelLayer = new Container()
      worldUiContainer.addChild(hpBarGraphics, floatTextLayer, labelLayer)

      const floatPool = new TextPool(floatTextLayer, 56, { fontSize: 14, fontWeight: '900' })
      const labelPool = new TextPool(labelLayer, 56, { fontSize: 11, fontWeight: '700' })

      root.addChild(
        bgGraphics,
        floorTexLayer.container,
        decalLayer.container,
        atmosphereLayer.container,
        sceneryGraphics,
        telegraphGraphics,
        shadowGraphics,
        glowGraphics,
        glowBloomGraphics,
        spriteLayer,
        actorGraphics,
        vfxBloomGraphics,
        vfxGraphics,
        particleFxLayer.container,
        overlayGraphics,
        worldUiContainer
      )
      app.stage.addChild(root)

      app.ticker.add(() => {
        if (disposed) return
        const eng = engineRef.current
        if (!eng) return

        const dt = Math.min(0.05, app.ticker.deltaMS / 1000)
        const modalOpen = Boolean(document.querySelector('.modal-backdrop, .intro-overlay-backdrop'))
        gamepadBridge.poll(eng, { paused: modalOpen })
        if (typeof eng.update === 'function') {
          eng.update(dt)
        }

        const sceneKey = `${eng.scene}:${eng.stageModeId}:${eng.activeZoneId || ''}`
        if (sceneKey !== lastSceneKey) {
          lastSceneKey = sceneKey
          anim.reset()
          effekseerOverlay.clearAll()
        }
        if (eng.scene !== 'hub') ensureZoneVariants(textures, Assets, mobZoneIndex(eng), () => disposed)
        const heroLook = getHeroLook(eng.equipment)
        const heroLookKey = `${heroLook.blade}|${heroLook.cloth}|${heroLook.glow}`
        if (heroLookKey !== lastHeroLookKey) {
          lastHeroLookKey = heroLookKey
          ensureDerived(textures, Assets, ['', 'windup', 'attack', 'hurt'].flatMap((pose) => heroLookLayers(heroLook, pose)), () => disposed)
        }
        if (eng.scene !== 'hub') {
          anim.update(eng, dt, getFacingSign)
        }

        const width = host.clientWidth
        const height = host.clientHeight
        if (!width || !height) return

        const time = typeof eng.time === 'number' ? eng.time : performance.now() / 1000
        const shake = eng.settings?.shake === false ? 0 : (eng.screenShake || 0)
        const punch = eng.scene === 'hub' ? 0 : anim.punch
        const zoomPulse = eng.scene === 'hub' || eng.settings?.shake === false ? 0 : (eng._cameraZoomPulse || 0)
        root.pivot.set(width / 2, height / 2)
        root.position.set(width / 2 + Math.sin(time * 86) * shake * 2.6, height / 2 + Math.cos(time * 73) * shake * 1.9)
        root.scale.set(1 + punch * 0.014 + zoomPulse * 0.055)

        const cinematic = eng.settings?.cinematic !== false
        if (cinematic !== cinematicOn) {
          cinematicOn = cinematic
          root.filters = cinematic ? [grade] : null
          vfxBloomGraphics.visible = cinematic
          glowBloomGraphics.visible = cinematic
        }
        vfxBloomGraphics.clear()
        glowBloomGraphics.clear()
        bgGraphics.clear()
        sceneryGraphics.clear()
        telegraphGraphics.clear()
        glowGraphics.clear()
        actorGraphics.clear()
        vfxGraphics.clear()
        shadowGraphics.clear()
        overlayGraphics.clear()
        hpBarGraphics.clear()

        if (eng.scene === 'hub') {
          floorTexLayer.hide()
          decalLayer.hide()
          atmosphereLayer.hide()
          particleFxLayer.hideAll()
          effekseerOverlay.setEnabled?.(false)
          floatPool.beginFrame()
          labelPool.beginFrame()
          renderHubScene(
            bgGraphics,
            telegraphGraphics,
            glowGraphics,
            actorGraphics,
            vfxGraphics,
            spritePool,
            textures,
            labelPool,
            width,
            height,
            eng,
            time
          )
          // Render any hub floating feedback notices cleanly
          const floats = eng.floatingTexts || []
          const cam = eng.camera || { x: 50, y: 50 }
          for (let i = 0; i < floats.length; i += 1) {
            const ft = floats[i]
            const style = floatTextStyle(ft, '#ffe494')
            if (!style) continue
            const fp = worldToScreen(ft.x, ft.y, width, height, cam)
            floatPool.acquire(String(ft.text ?? ''), fp.x, fp.y, style)
          }
          floatPool.endFrame()
          labelPool.endFrame()
        } else {
          const theme = getZoneTheme(eng.zoneThemeIndex || eng.riftDepth || 1)
          const sf = clamp(Math.min(width, height) / 760, 0.65, 1.3)
          const cam = eng.camera || { x: 50, y: 50 }
          renderBackground(bgGraphics, width, height, eng, time, sceneryGraphics)
          floorTexLayer.update(textures, theme, width, height, cam, sf)
          decalLayer.update(eng, theme, width, height, sf, time)
          atmosphereLayer.update(textures, eng, theme, width, height, cam, time, sf)
          if (eng.stageModeId === 'zone_boss') {
            renderZoneBossFloor(sceneryGraphics, width, height, eng, time)
          }
          renderTelegraphs(telegraphGraphics, width, height, eng, time)
          renderGlows(glowGraphics, width, height, eng, time)
          if (cinematic) {
            renderGlows(glowBloomGraphics, width, height, eng, time)
            renderVfx(vfxBloomGraphics, width, height, eng, time)
          }
          // renderSprites stores per-actor lift that renderShadows reads (layer order is fixed by the container)
          renderSprites(spritePool, textures, width, height, eng, time, anim)
          renderShadows(shadowGraphics, width, height, eng, anim)
          renderActors(actorGraphics, width, height, eng, time, textures)
          renderMobStatusFx(vfxGraphics, actorGraphics, width, height, eng, time)
          renderVfx(vfxGraphics, width, height, eng, time)
          renderSpawnPortals(vfxGraphics, width, height, eng, anim, time)
          renderDeathFx(vfxGraphics, width, height, eng, anim)
          particleFxLayer.render(textures, eng, theme, width, height, cam, time, sf)
          const fxOn = eng.settings?.effects !== false
          effekseerOverlay.setEnabled?.(fxOn)
          if (fxOn) effekseerOverlay.render(eng, width, height, dt)
          renderArenaOverlay(overlayGraphics, width, height, eng, time, anim)
          renderWorldUi(hpBarGraphics, floatPool, labelPool, width, height, eng, time)
        }
      })
    }

    initPixi().catch((err) => {
      console.error('PixiArena failed to initialize:', err)
    })

    // resizeTo only listens to window resize; layout changes (e.g. the left rail
    // collapsing in combat) also change the host size.
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (isReady && app) app.resize()
          })
        : null
    resizeObserver?.observe(host)

    return () => {
      disposed = true
      resizeObserver?.disconnect()
      if (effekseerOverlay) {
        effekseerOverlay.destroy()
        effekseerOverlay = null
      }
      if (isReady && app) {
        app.destroy(true, true)
        app = null
      }
    }
  }, [])

  const handlePointerDown = (e) => {
    const eng = engineRef.current
    const host = hostRef.current
    if (!eng || !host) return
    const rect = host.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const { x: wx, y: wy } = screenToWorld(sx, sy, rect.width, rect.height, eng.camera)
    const result = eng.handleArenaClick?.(wx, wy)
    if (typeof result === 'string' && result.startsWith('station:')) {
      openPanelRef.current?.(result.slice(8))
    }
    syncHudRef.current?.()
  }

  const handlePointerMove = (e) => {
    const eng = engineRef.current
    const host = hostRef.current
    if (!eng || !host) return
    const rect = host.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const { x: wx, y: wy } = screenToWorld(sx, sy, rect.width, rect.height, eng.camera)
    eng.setPointerWorld?.(wx, wy)
    const hit = eng.hitTestArena?.(wx, wy)
    let isInteractive = hit != null
    if (!isInteractive && eng.scene === 'hub') {
      isInteractive = HUB_STATIONS.some((st) => Math.hypot(wx - st.x, wy - st.y) <= (st.radius || 7.5) + 2.5)
    }
    host.style.cursor = isInteractive ? 'pointer' : (eng.scene === 'hub' ? 'default' : 'crosshair')
  }

  return (
    <div
      ref={hostRef}
      className="arena-pixi-root"
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'auto', cursor: 'crosshair' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
    />
  )
}
