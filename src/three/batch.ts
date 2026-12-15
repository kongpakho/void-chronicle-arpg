import * as T from 'three'

export const tau = Math.PI * 2
export const gold = '#ce9141', gilt = '#ffe5a0', slate = '#3b4064', ink = '#14162f', silver = '#939ac3'
export type Tint = T.ColorRepresentation

function shapes() {
  return {
    box: new T.BoxGeometry(),
    gem: new T.OctahedronGeometry(1),
    rock: new T.DodecahedronGeometry(1),
    tip: new T.ConeGeometry(1,1,6),
    drum: new T.CylinderGeometry(1,1,1,12),
    bevel: new T.CylinderGeometry(.72,1,1,8),
    disk: new T.CylinderGeometry(1,1,1,64),
    hoop: new T.TorusGeometry(1,.032,6,64),
    thread: new T.TorusGeometry(1,.009,4,80),
    plane: new T.PlaneGeometry(),
  }
}
type Shape = keyof ReturnType<typeof shapes>
export function painted(size: number, paint:(ctx:CanvasRenderingContext2D)=>void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d')!)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

// A draw call per shape and surface, even for articulated limbs and moving ornaments.
export class Batch {
  private geo = shapes()
  private mist = painted(128,ctx=>{
    const g = ctx.createRadialGradient(64,64,0,64,64,64)
    for (const [x,a] of [[0,.88],[.14,.54],[.38,.22],[.70,.055],[1,0]]) g.addColorStop(x,'rgba(255,255,255,'+a+')')
    ctx.fillStyle = g
    ctx.fillRect(0,0,128,128)
  })
  private materials = [
    new T.MeshStandardMaterial({roughness:.78,metalness:.14,flatShading:true}),
    new T.MeshBasicMaterial(),
    new T.MeshBasicMaterial({map:this.mist,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}),
    new T.MeshBasicMaterial({map:this.mist,transparent:true,depthWrite:false,side:T.DoubleSide}),
  ]
  private meshes = new Map<string,T.InstancedMesh>()
  private tint = new T.Color()
  private tmp = new T.Object3D()
  private stack = [new T.Matrix4()]
  private depth = 0
  group = new T.Group()
  constructor(scene:T.Scene, private dynamic = false) {scene.add(this.group)}
  clear() {for (const m of this.meshes.values()) m.count=0}
  flush() {
    for (const m of this.meshes.values()) {
      m.visible = m.count>0
      if (!m.visible) continue
      for (const [attr,n] of [[m.instanceMatrix,16],[m.instanceColor!,3]] as const) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,m.count*n)
        attr.needsUpdate=true
      }
    }
  }
  private matrix(x:number,y:number,z:number,sx:number,sy:number,sz:number,rx:number,ry:number,rz:number) {
    const obj=this.tmp
    obj.position.set(x,y,z)
    obj.scale.set(sx,sy,sz)
    obj.rotation.set(rx,ry,rz,'YXZ')
    obj.updateMatrix()
    return obj.matrix.premultiply(this.stack[this.depth])
  }
  joint(x:number,y:number,z:number,ry:number,s:number,draw:()=>void,rx=0,rz=0) {
    const mat=this.matrix(x,y,z,s,s,s,rx,ry,rz)
    const parent = this.stack[++this.depth] ??= new T.Matrix4()
    parent.copy(mat)
    draw()
    this.depth--
  }
  add(shape:Shape,c:Tint,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx=0,ry=0,rz=0,surface=0) {
    const key = shape+surface
    let mesh=this.meshes.get(key)
    if (!mesh) {
      const capacity = shape==='box'||shape==='gem' ? 2048 : shape==='thread'||shape==='hoop'||shape==='disk' ? 96 : 640
      mesh=new T.InstancedMesh(this.geo[shape],this.materials[surface],capacity)
      mesh.count=0
      mesh.frustumCulled=false
      mesh.receiveShadow = !surface
      mesh.castShadow = !surface && shape!=='disk'
      mesh.renderOrder = surface===2 ? 3 : surface===3 ? 1 : 0
      mesh.setColorAt(0,this.tint)
      if (this.dynamic) {
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      }
      this.meshes.set(key,mesh)
      this.group.add(mesh)
    }
    if (mesh.count>=mesh.instanceMatrix.count) return
    mesh.setMatrixAt(mesh.count,this.matrix(x,y,z,sx,sy,sz,rx,ry,rz))
    mesh.setColorAt(mesh.count++,this.tint.set(c))
  }
  ring(c:Tint,x:number,y:number,z:number,r:number,bright=false,thin=false,tilt=Math.PI/2) {
    this.add(thin?'thread':'hoop',c,x,y,z,r,r,r,tilt,0,0,+bright)
  }
  glow(c:Tint,x:number,y:number,z:number,s:number,h=s) {
    this.add('plane',c,x,y,z,s,h,1,-.65,0,0,2)
  }
  shade(x:number,z:number,size:number) {
    this.add('plane','#06051a',x,.16,z,size,size*.8,1,-Math.PI/2,0,0,3)
  }
  dispose() {
    this.group.removeFromParent()
    this.meshes.forEach(m=>m.dispose())
    this.materials.forEach(m=>m.dispose())
    Object.values(this.geo).forEach(g=>g.dispose())
    this.mist.dispose()
  }
}
