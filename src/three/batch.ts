import * as THREE from 'three'

export const tau = Math.PI * 2
export const gold = '#ce9141', gilt = '#ffe5a0', slate = '#3b4064', ink = '#14162f', silver = '#939ac3'
export type Tint = THREE.ColorRepresentation

function shapes() {
  return {
    box: new THREE.BoxGeometry(),
    gem: new THREE.OctahedronGeometry(1),
    rock: new THREE.DodecahedronGeometry(1),
    tip: new THREE.ConeGeometry(1, 1, 6),
    drum: new THREE.CylinderGeometry(1, 1, 1, 12),
    bevel: new THREE.CylinderGeometry(.72, 1, 1, 8),
    disk: new THREE.CylinderGeometry(1, 1, 1, 64),
    hoop: new THREE.TorusGeometry(1, .032, 6, 64),
    thread: new THREE.TorusGeometry(1, .009, 4, 80),
    plane: new THREE.PlaneGeometry(),
  }
}
type Shape = keyof ReturnType<typeof shapes>
export function painted(size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d')!)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Surfaces, passed as the last argument of Batch.add:
 * 0 SOLID: lit, flat-shaded, casts and receives shadows (default).
 * 1 EMISSIVE: unlit colour, used for gems, flames and blades that should glow.
 * 2 GLOW: additive soft sprite (the "mist" gradient), drawn last.
 * 3 SHADE: darkening soft sprite for contact shadows, drawn before glows.
 */
export const SOLID = 0, EMISSIVE = 1, GLOW = 2, SHADE = 3
/** Instances reserved per mesh. Boxes and gems make up most models; rings and disks are rare. */
const CAPACITY = {common: 2048, rare: 96, other: 640}

// A draw call per shape and surface, even for articulated limbs and moving ornaments.
// Models are drawn every frame with add() inside nested joint() calls: each joint pushes a
// translate/rotate/scale matrix, so the numbers in a model are local offsets and sizes in world
// units (a hero is about 8 units tall at scale 1), not tuning values.
export class Batch {
  private geo = shapes()
  private mist = painted(128, ctx => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [stop, alpha] of [[0, .88], [.14, .54], [.38, .22], [.70, .055], [1, 0]]) gradient.addColorStop(stop, 'rgba(255,255,255,' + alpha + ')')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
  private materials = [
    new THREE.MeshStandardMaterial({roughness: .78, metalness: .14, flatShading: true}),
    new THREE.MeshBasicMaterial(),
    new THREE.MeshBasicMaterial({map: this.mist, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide}),
    new THREE.MeshBasicMaterial({map: this.mist, transparent: true, depthWrite: false, side: THREE.DoubleSide}),
  ]
  private meshes = new Map<string, THREE.InstancedMesh>()
  private tint = new THREE.Color()
  private tmp = new THREE.Object3D()
  private stack = [new THREE.Matrix4()]
  private depth = 0
  group = new THREE.Group()
  constructor(scene: THREE.Scene, private dynamic = false) {scene.add(this.group)}
  clear() {for (const mesh of this.meshes.values()) mesh.count = 0}
  flush() {
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      for (const [attr, stride] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * stride)
        attr.needsUpdate = true
      }
    }
  }
  private matrix(x: number, y: number, z: number, sx: number, sy: number, sz: number, rx: number, ry: number, rz: number) {
    const obj = this.tmp
    obj.position.set(x, y, z)
    obj.scale.set(sx, sy, sz)
    obj.rotation.set(rx, ry, rz, 'YXZ')
    obj.updateMatrix()
    return obj.matrix.premultiply(this.stack[this.depth])
  }
  /** Draws everything in `draw` relative to a local frame: offset (x,y,z), yaw ry, uniform scale, then pitch rx and roll rz. */
  joint(x: number, y: number, z: number, ry: number, scale: number, draw: () => void, rx = 0, rz = 0) {
    const mat = this.matrix(x, y, z, scale, scale, scale, rx, ry, rz)
    const parent = this.stack[++this.depth] ??= new THREE.Matrix4()
    parent.copy(mat)
    draw()
    this.depth--
  }
  /** Adds one instance of `shape` at local position (x,y,z), size (sx,sy,sz) and rotation (rx,ry,rz, YXZ order). */
  add(shape: Shape, color: Tint, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, surface = SOLID) {
    const key = shape + surface
    let mesh = this.meshes.get(key)
    if (!mesh) {
      const capacity = shape === 'box' || shape === 'gem' ? CAPACITY.common : shape === 'thread' || shape === 'hoop' || shape === 'disk' ? CAPACITY.rare : CAPACITY.other
      mesh = new THREE.InstancedMesh(this.geo[shape], this.materials[surface], capacity)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.receiveShadow = surface === SOLID
      mesh.castShadow = surface === SOLID && shape !== 'disk'
      mesh.renderOrder = surface === GLOW ? 3 : surface === SHADE ? 1 : 0
      mesh.setColorAt(0, this.tint)
      if (this.dynamic) {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage)
      }
      this.meshes.set(key, mesh)
      this.group.add(mesh)
    }
    if (mesh.count >= mesh.instanceMatrix.count) return
    mesh.setMatrixAt(mesh.count, this.matrix(x, y, z, sx, sy, sz, rx, ry, rz))
    mesh.setColorAt(mesh.count++, this.tint.set(color))
  }
  ring(color: Tint, x: number, y: number, z: number, radius: number, bright = false, thin = false, tilt = Math.PI / 2) {
    this.add(thin ? 'thread' : 'hoop', color, x, y, z, radius, radius, radius, tilt, 0, 0, bright ? EMISSIVE : SOLID)
  }
  glow(color: Tint, x: number, y: number, z: number, width: number, height = width) {
    this.add('plane', color, x, y, z, width, height, 1, -.65, 0, 0, GLOW)
  }
  shade(x: number, z: number, size: number) {
    this.add('plane', '#06051a', x, .16, z, size, size * .8, 1, -Math.PI / 2, 0, 0, SHADE)
  }
  dispose() {
    this.group.removeFromParent()
    this.meshes.forEach(mesh => mesh.dispose())
    this.materials.forEach(material => material.dispose())
    Object.values(this.geo).forEach(geometry => geometry.dispose())
    this.mist.dispose()
  }
}
