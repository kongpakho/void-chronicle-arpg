import type Rapier from '@dimforge/rapier3d-compat'
import {Batch, tau} from './batch'
import {mulberry32} from '../game/rng.js'

// Simulate secondary motion independently so a slower GPU never alters damage or loot.
let modulePromise: Promise<typeof Rapier> | undefined
/** Downward acceleration in world units/s², stronger than real gravity so shards land quickly. */
const GRAVITY = -57
/** Most shards alive at once; bursts beyond this are skipped. */
const MAX_PIECES = 68
/** How long a shard lives before it shrinks away: base seconds plus a random extra. */
const LIFE_BASE = 1.5, LIFE_JITTER = .65
export async function fractureWorld() {
  const RAPIER = await (modulePromise ??= import('@dimforge/rapier3d-compat').then(async ({default: RAPIER}) => {
    await RAPIER.init()
    return RAPIER
  }))
  const rand = mulberry32(729)
  let world: Rapier.World
  const pieces: {body: Rapier.RigidBody; color: string; size: number; life: number}[] = []
  function reset() {
    world?.free()
    world = new RAPIER.World({x: 0, y: GRAVITY, z: 0})
    world.createCollider(RAPIER.ColliderDesc.cuboid(65, .5, 65).setTranslation(50, -.5, 50))
    pieces.length = 0
  }
  reset()
  return {
    reset,
    free: () => world.free(),
    burst(x: number, z: number, color: string, count = 9) {
      for (let i = 0; i < count && pieces.length < MAX_PIECES; i++) {
        const angle = rand() * tau, size = .34 + rand() * .64, speed = 5 + rand() * 14
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x + Math.cos(angle) * 2, 2 + rand() * 4, z + Math.sin(angle) * 2)
          .setLinvel(speed * Math.cos(angle), 7 + rand() * 15, speed * Math.sin(angle))
          .setAngvel({x: rand() * 14, y: rand() * 11, z: rand() * 9}))
        world.createCollider(RAPIER.ColliderDesc.cuboid(size * .6, size * .8, size * .54).setRestitution(.41), body)
        pieces.push({body, color, size, life: LIFE_BASE + rand() * LIFE_JITTER})
      }
    },
    update(batch: Batch, dt: number) {
      if (!pieces.length) return
      if (dt > 0) {
        const steps = Math.ceil(dt * 60)
        world.timestep = dt / steps
        for (let i = 0; i < steps; i++) world.step()
      }
      for (let i = pieces.length - 1; i >= 0; i--) {
        const piece = pieces[i], body = piece.body
        piece.life -= dt
        if (piece.life <= 0) {world.removeRigidBody(body); pieces.splice(i, 1); continue}
        const pos = body.translation(), size = piece.size * Math.min(1, piece.life * 3)
        const spin = body.rotation()
        const pitch = Math.atan2(2 * (spin.w * spin.x + spin.y * spin.z), 1 - 2 * (spin.x ** 2 + spin.y ** 2))
        batch.add('gem', piece.color, pos.x, pos.y, pos.z, size, size * 1.6, size, pitch, spin.y * 3, spin.z * 3)
      }
    }
  }
}
export type Physics = Awaited<ReturnType<typeof fractureWorld>>
