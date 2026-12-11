// Atmosphere for the combat arena (settings.cinematic): drifting ground fog made from the
// Kenney smoke particle (CC0) and a soft light pool under the hero tinted by the gear look.
// Sits on the floor, under telegraphs and actors, so it never hides an attack warning.

import { BlurFilter, Container, Graphics, Sprite } from 'pixi.js'
import { WORLD_BOUNDS, worldToScreen } from '../constants.js'
import { getGearLook } from '../items.js'

const FOG_COUNT = 8
const FOG_SEEDS = Array.from({ length: FOG_COUNT }, (_, i) => ({
  x: (i * 37.3) % 100,
  y: 14 + ((i * 53.7) % 72),
  speed: 0.55 + ((i * 0.37) % 0.6),
  scale: 0.9 + ((i * 0.29) % 0.7),
  rot: i * 1.3,
  spin: (i % 2 ? 1 : -1) * (0.02 + (i % 3) * 0.012),
  alpha: 0.05 + (i % 4) * 0.016,
  tintB: i % 3 === 0,
}))

function hexNum(color) {
  return typeof color === 'string' ? parseInt(color.replace('#', ''), 16) : color
}

export class AtmosphereLayer {
  constructor() {
    this.container = new Container()
    this.fog = new Container()
    this.light = new Graphics()
    this.light.blendMode = 'add'
    this.light.filters = [new BlurFilter({ strength: 18, quality: 2 })]
    this.container.addChild(this.light, this.fog)
    this.sprites = []
    this.container.visible = false
  }

  hide() {
    this.container.visible = false
  }

  update(textures, engine, theme, w, h, camera, time, sf) {
    if (!theme || !w || !h || engine.scene !== 'combat' || engine.settings?.cinematic === false) {
      this.container.visible = false
      return
    }
    this.container.visible = true

    // -------- drifting ground fog
    const smoke = textures.pt_smoke
    if (smoke && this.sprites.length === 0) {
      for (let i = 0; i < FOG_COUNT; i += 1) {
        const sp = new Sprite(smoke)
        sp.anchor.set(0.5)
        sp.blendMode = 'add'
        this.fog.addChild(sp)
        this.sprites.push(sp)
      }
    }
    const spanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX + 30
    for (let i = 0; i < this.sprites.length; i += 1) {
      const seed = FOG_SEEDS[i]
      const sp = this.sprites[i]
      const wx = WORLD_BOUNDS.minX - 15 + ((((seed.x + time * seed.speed) % spanX) + spanX) % spanX)
      const wy = seed.y + Math.sin(time * 0.11 + i) * 3
      const p = worldToScreen(wx, wy, w, h, camera)
      const size = Math.max(w, h) * 0.42 * seed.scale
      sp.position.set(p.x, p.y)
      sp.scale.set(size / Math.max(1, smoke.width), (size * 0.55) / Math.max(1, smoke.height))
      sp.rotation = seed.rot + time * seed.spin
      sp.tint = hexNum(seed.tintB ? theme.riftA : theme.nebulaB)
      // fade in / out at the wrap edges so puffs never pop
      const u = (wx - (WORLD_BOUNDS.minX - 15)) / spanX
      const edge = Math.min(1, u / 0.12, (1 - u) / 0.12)
      sp.alpha = seed.alpha * Math.max(0, edge) * (0.8 + Math.sin(time * 0.4 + i * 2) * 0.2)
    }

    // -------- light pool under the hero (gear-tinted) + faint rift glow at the arena centre
    const g = this.light
    g.clear()
    const hero = engine.hero
    if (hero && !hero.isDead) {
      const p = worldToScreen(hero.x, hero.y, w, h, camera)
      const look = getGearLook(engine.equipment)
      const flicker = 1 + Math.sin(time * 2.3) * 0.04 + Math.sin(time * 7.1) * 0.02
      const r = 92 * sf * flicker
      g.ellipse(p.x, p.y, r, r * 0.55).fill({ color: hexNum(look.color), alpha: 0.12 })
      g.ellipse(p.x, p.y - 4 * sf, r * 0.55, r * 0.3).fill({ color: 0xfff2d6, alpha: 0.12 })
    }
    const c = worldToScreen(50, 50, w, h, camera)
    g.ellipse(c.x, c.y, 160 * sf, 80 * sf).fill({ color: hexNum(theme.riftA), alpha: 0.05 + Math.sin(time * 0.6) * 0.015 })
  }
}
