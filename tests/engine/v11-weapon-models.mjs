import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {weapons} from '../../src/three/echo/weapons.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {weaponModel}=await import('../../src/three/echo/weaponModels.ts')
hooks.deregister()

const palette=()=>Object.fromEntries(['suit','steel','silver','edge','gold','glow']
  .map(name=>[name,new T.MeshBasicMaterial({name})]))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' ≠ '+b)
function measure(model){
  const {root,tip,heel,butt}=model
  assert.ok(root.position.equals(new T.Vector3(0,.09,.012)))
  close(root.rotation.x,Math.PI/2)
  assert.ok(tip>heel&&heel>0&&butt<0)
  const bounds=new T.Box3(),p=new T.Vector3()
  let triangles=0
  assert.ok(root.children.length<=6)
  assert.equal(new Set(root.children.map(m=>m.material)).size,root.children.length)
  for(const part of root.children){
    assert.ok(part.isMesh&&part.receiveShadow&&part.castShadow)
    part.updateMatrix()
    const {position,uv,normal}=part.geometry.attributes
    assert.equal(position.count,uv.count)
    assert.equal(position.count,normal.count)
    assert.ok(uv.array.every(Number.isFinite))
    triangles+=position.count/3
    for(let i=0;i<position.count;i++){
      close(p.fromBufferAttribute(normal,i).length(),1)
      p.fromBufferAttribute(position,i).applyMatrix4(part.matrix)
      bounds.expandByPoint(p)
      if(Math.abs(p.y)<.06)assert.ok(Math.hypot(p.x,p.z)<.05,'grip clearance')
    }
  }
  assert.ok(triangles>500&&triangles<=2100)
  close(bounds.min.y,butt)
  close(bounds.max.y,tip)
  return bounds
}

for(const id of ['twins','greatsword','spear','staff']){
  const hand=new T.Bone(),m=palette()
  const hero=weaponModel(hand,id,m)
  assert.equal(hero.root.parent,hand)
  const bounds=measure(hero)
  const core=hero.root.children.find(x=>x.material.name==='glow')
  assert.equal(core.material.color.getHex(),weapons[id].color)
  const ghost=weaponModel(new T.Bone(),id,palette())
  for(const [i,part] of ghost.root.children.entries()){
    const original=hero.root.children[i]
    assert.equal(part.geometry,original.geometry,'shared geometry')
    assert.notEqual(part.material,original.material,'independent actor palette')
    part.material=new T.MeshPhongMaterial()
    assert.notEqual(part.material,original.material,'spectral replacement stays local')
  }
  if(id==='twins'){
    const left=weaponModel(new T.Bone(),id,m,true)
    const other=measure(left)
    assert.ok(bounds.max.x+ bounds.min.x>.035,'asymmetric hooks')
    close(bounds.max.x,-other.min.x)
    close(bounds.min.x,-other.max.x)
  }
}
console.log('v11.12 weapon meshes passed: geometry budget, grip, tips, mirrored hooks, glow and echo instances')
