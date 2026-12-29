import {Batch, gold, gilt, ink, slate, tau, EMISSIVE} from './batch'
import {coffer, lantern, portal} from './citadel'
import type {Physics} from './fragments'
import type {Simulation} from './state'
import {mulberry32} from '../game/rng.js'

// Combat scenery: ruins() builds the arena border once per zone theme; Encounter.update() draws
// per-frame entities (breakable crystals, hazards, chests, shrines, loot, projectiles, particles, vfx).
const palette = ['', '#b28cff', '#76d8ff', '#ff6b46', '#51ffc8']
export function ruins(batch: Batch, zone: number) {
  const rand = mulberry32(111 + zone)
  const hue = palette[zone]
  for (let i = 0; i < 128; i++) {
    const side = i % 4, edge = rand() * 112 - 6, depth = rand() * 8
    const x = side < 2 ? (side === 1 ? 99 + depth : 1 - depth) : edge
    const z = side >= 2 ? (side === 3 ? 95 + depth : 5 - depth) : edge
    const height = (side === 3 ? .36 : 1) * (2 + rand() * 9)
    batch.add('rock', i % 2 ? slate : ink, x, .4, z, 4 + rand() * 2, height * .65, 4 + rand() * 2, rand() * .3, i)
    if (i % 3 === 0) {
      batch.add('gem', hue, x, height * .77, z, 1.65, height, 1.67, .16, i, .22)
      batch.glow(hue, x, height * .9, z, 9)
    }
    if (zone === 4 && i % 3 === 1) {
      for (let j = 0; j < 3; j++) batch.add('tip', j === 0 ? '#16323e' : '#20604a', x, height * .6 + j * 2, z, 4 - j, height, 4 - j)
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = i < 6 ? 2 : 98, z = 12 + i % 6 * 15
    batch.add('bevel', ink, x, 3, z, 2.35, 6, 2.35)
    batch.add('drum', gold, x, 5.8, z, 2, .55, 2)
    lantern(batch, x, 6, z, hue)
  }
  batch.ring(gold, 50, .08, 50, 32, false, true)
  batch.ring(hue, 50, .08, 50, 31, true, true)
}

// Crystals are scenery. Slashes break them and the second boss phase shatters any that remain.
export class Encounter {
  private shards = [[18, 30], [76, 24], [24, 68], [83, 65], [48, 16], [55, 82]]
  private previous = new Map<string, {x: number; y: number; color: string}>()
  private enraged = false
  update(batch: Batch, sim: Simulation, time: number, physics?: Physics) {
    const alive = new Map<string, {x: number; y: number; color: string}>()
    let rage = false
    for (const mob of sim.mobs) if (mob.alive) {
      alive.set(mob.id, mob)
      if (mob.kind === 'boss' && mob.phase > 1) rage = true
    }
    if (sim.settings.effects) for (const [id, mob] of this.previous) if (!alive.has(id)) physics?.burst(mob.x, mob.y, mob.color, 6)
    this.previous = alive
    const hue = palette[sim.zoneThemeIndex] || '#bd95ff'
    this.shards = this.shards.filter(([x, z]) => {
      if ((rage && !this.enraged) || sim.vfx.some(fx => ['slash', 'nova', 'meteor', 'ultCircle'].includes(fx.type) && Math.hypot(x - fx.x, z - fx.y) < (fx.radius || 10))) {
        if (sim.settings.effects) physics?.burst(x, z, hue)
        return false
      }
      batch.shade(x, z, 6)
      batch.add('rock', ink, x, .43, z, 2.3, 1.14, 2.34)
      for (let i = -1; i < 2; i++) batch.add('gem', hue, x + i, 1.8, z, .88, i === 0 ? 3.34 : 2, .98, 0, 0, -i * .57)
      batch.glow(hue, x, 2, z, 7)
      return true
    })
    this.enraged = rage
    if (sim.waveState === 'passage') for (const gate of sim.routeChoices) portal(batch, gate.x, gate.y, time, gate.risk ? '#ff786a' : '#70ffcc', true)
    for (const hazard of sim.hazards) {
      if (hazard.kind === 'pod') {
        batch.add('bevel', ink, hazard.x, 1.1, hazard.y, 1.83, 2.2, 1.83)
        batch.add('gem', '#ffcf71', hazard.x, 2.32, hazard.y, 1.5, .63, 1.5, 0, time, 0, EMISSIVE)
        batch.glow('#ffb766', hazard.x, 3, hazard.y, 7)
      } else if (hazard.kind === 'vent') {
        for (let i = 0; i < 6; i++) {
          const angle = i * tau / 6
          batch.add('rock', ink, hazard.x + Math.cos(angle) * 1.85, .5, hazard.y + Math.sin(angle) * 1.85, 1.14, .81, 1.14)
        }
        batch.glow('#ff6124', hazard.x, 1, hazard.y, 8 + Math.sin(7 * time))
      }
    }
    for (const chest of sim.chests) {
      batch.shade(chest.x, chest.y, 7)
      coffer(batch, chest.x, .1, chest.y, '#c55043')
      batch.glow(gilt, chest.x, 2, chest.y, 9)
    }
    for (const shrine of sim.shrines) {
      const tint = shrine.color || '#7efea8'
      batch.add('bevel', gold, shrine.x, 1, shrine.y, 1.47, 2, 1.47)
      batch.add('gem', tint, shrine.x, 3.5 + .4 * Math.sin(time * 3), shrine.y, 1.35, 2, 1.35, 0, time, 0, EMISSIVE)
      batch.glow(tint, shrine.x, 4, shrine.y, 9)
    }
    for (const drop of sim.lootDrops) {
      const color = drop.color || gilt
      batch.add('gem', color, drop.x, 1.8 + .31 * Math.sin(4 * time), drop.y, .78, 1.31, .78, 0, time, 0, EMISSIVE)
      batch.glow(color, drop.x, 2, drop.y, 6)
    }
    for (const ally of [...sim.sentinels, ...sim.decoys, ...sim.allies, ...sim.orbitBlades]) {
      if (!Number.isFinite(ally.x + ally.y)) continue
      batch.add('gem', '#74faff', ally.x, 3, ally.y, .71, 2.44, .75, .23, time, .48, EMISSIVE)
      batch.ring(gilt, ally.x, 3, ally.y, 1.69, true, false, .68)
      batch.glow('#6addff', ally.x, 3, ally.y, 6)
    }
    for (const shot of sim.projectiles) {
      const size = Math.min(1.64, Math.max(.67, (shot.size || 2) * .48)), color = shot.friendly ? shot.color || '#65ffff' : '#ff5236'
      batch.add('gem', color, shot.x, 2, shot.y, size, size, size * 1.7, 0, Math.atan2(shot.vx, shot.vy), 0, EMISSIVE)
      batch.glow(color, shot.x, 2, shot.y, 8)
      batch.ring(color, shot.x, .22, shot.y, size, true)
      shot.trail?.slice(-7).forEach((point, i) => batch.add('gem', color, point.x, 2, point.y, .1 * i + .1, .1 * i + .1, .1 * i + .1, 0, 0, 0, EMISSIVE))
    }
    for (const spark of sim.particles) {
      const fade = spark.life / spark.maxLife, size = spark.size * fade * .095
      batch.add('gem', spark.color, spark.x, 1 + Math.sin(fade * Math.PI) * 3, spark.y, size, size * 1.61, size, 0, 0, time * 6, EMISSIVE)
    }
    for (const fx of sim.vfx) {
      if (!Number.isFinite(fx.x + fx.y)) continue
      const progress = fx.elapsed / (fx.duration || .5), radius = fx.radius || 6, color = fx.color || '#71f8ff'
      if (fx.type === 'slash') {
        for (let i = 0; i < 21; i++) {
          const angle = (fx.angle || 0) + 2.4 * (progress - .5) + (i - 10) * .108
          const width = Math.max(.02, Math.sin(i * .15) * (1 - progress) * .78)
          batch.add('gem', i % 3 ? color : '#fffee4', fx.x + Math.cos(angle) * radius * .81, 2.4 + 1.5 * Math.sin(angle), fx.y + Math.sin(angle) * radius * .81, width, width * 1.34, radius * .13, 0, -angle, 0, EMISSIVE)
        }
      } else if (Number.isFinite(fx.x2 + fx.y2)) {
        const dx = fx.x2 - fx.x, dz = fx.y2 - fx.y
        batch.add('box', color, fx.x + dx * .5, 2, fx.y + dz * .5, 1.3 * (1 - progress), 1.3 * (1 - progress), Math.hypot(dx, dz), 0, Math.atan2(dx, dz), 0, EMISSIVE)
      } else {
        batch.ring(color, fx.x, .38, fx.y, radius * (.3 + .7 * progress), true, progress > .5)
        batch.glow(color, fx.x, 1, fx.y, radius * (1 - progress) * 2)
        if (['meteor', 'pillar', 'ultCircle', 'lightning'].includes(fx.type)) batch.add('gem', color, fx.x, 14, fx.y, 3 * (1 - progress), 19, 3 * (1 - progress), 0, time, 0, EMISSIVE)
      }
    }
  }
}
