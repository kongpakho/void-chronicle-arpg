import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {batch}=await import('../../src/three/echo/art.ts')
const {torsoPlate}=await import('../../src/three/echo/kitCuirass.ts')
hook.deregister()

const steel=new T.MeshStandardMaterial(),trim=new T.MeshStandardMaterial(),glow=new T.MeshBasicMaterial()
const mounts=[
  [0,-.111,.262],[.244,.191,-.267],[-.244,.191,-.267],
  [0,.038,.32],[0,.159,-.272],
]
let span=0,triangles=0
for(let rank=0;rank<4;rank++){
  const p=new T.Group()
  for(const slot of [1,2])torsoPlate(p,slot,rank,steel,trim,glow)
  assert.ok(p.children.every(n=>n.isMesh&&!n.children.length))
  batch(p)
  p.updateMatrixWorld(true)
  assert.equal(p.children.length,3)
  let count=0
  for(const {geometry} of p.children){
    const {position,normal,uv}=geometry.attributes
    count+=position.count/3
    for(const attr of [position,normal,uv]){
      assert.equal(attr.count,position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    for(let i=0;i<position.count;i++)
      assert.ok(position.getY(i)<.25||Math.abs(position.getX(i))>.16,'helmet clearance')
  }
  const box=new T.Box3().setFromObject(p,true)
  assert.ok(count>triangles&&count<4000)
  assert.ok(box.max.x>span&&box.max.x<.66)
  assert.ok(Math.abs(box.min.x+box.max.x)<1e-5)
  span=box.max.x
  triangles=count
  // A lathed gemstone has a tiny open axis. Sample just inside its crown.
  for(const [x,y,z] of mounts){
    const side=Math.sign(z)
    const ray=new T.Raycaster(new T.Vector3(x+.003,y,side),new T.Vector3(0,0,-side))
    const [hit]=ray.intersectObject(p)
    assert.equal(hit.object.material,glow)
    assert.ok(Math.abs(hit.point.z-z)<.002)
  }
  p.children.forEach(n=>n.geometry.dispose())
}
console.log('v11 cuirass passed: four tiers, helmet clearance, three batches and five visible gem mounts')
