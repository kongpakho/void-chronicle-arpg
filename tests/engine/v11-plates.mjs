import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const root=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(specifier,context,next){
  if(context.parentURL?.startsWith(root.href)&&/^\.\/[\w-]+$/.test(specifier))specifier+='.ts'
  return next(specifier,context)
}})
const {limbPlate}=await import('../../src/three/echo/kitPlates.ts')
const {batch}=await import('../../src/three/echo/art.ts')
hooks.deregister()
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
scene.updateMatrixWorld(true)
const materials=[new T.MeshStandardMaterial(),new T.MeshStandardMaterial(),new T.MeshBasicMaterial()]
const vec=new T.Vector3()
for(const slot of [0,3])for(const side of ['l','r']){
  const arm=slot===0,sign=side==='l'?-1:1
  const joint=scene.getObjectByName((arm?'lowerarm_':'calf_')+side)
  const end=joint.getObjectByName((arm?'hand_':'foot_')+side)
  const anchor=arm?new T.Vector3(sign*.171,.03,0):new T.Vector3(0,.006,-.244)
  let previous=0
  for(let tier=0;tier<4;tier++){
    const g=new T.Group()
    limbPlate(g,slot,side,tier,...materials)
    assert.ok(g.children.every(m=>m.isMesh&&!m.children.length&&materials.includes(m.material)))
    batch(g)
    assert.equal(g.children.length,3)
    let count=0,closest=Infinity
    for(const m of g.children){
      const {position,normal,uv}=m.geometry.attributes
      count+=position.count/3
      assert.equal(position.count,normal.count)
      assert.equal(position.count,uv.count)
      for(const attr of [position,normal,uv])assert.ok(attr.array.every(Number.isFinite))
      if(m.material===materials[2])for(let i=0;i<position.count;i++){
        closest=Math.min(closest,vec.fromBufferAttribute(position,i).distanceTo(anchor))
      }
    }
    assert.ok(count>previous&&count<=2500)
    previous=count
    assert.ok(closest<.005,'glow stays on the stone')
    const local=new T.Box3().setFromObject(g,true)
    assert.ok(local.max.y<end.position.y-.005,'wrist and ankle stay free')
    joint.add(g)
    const world=new T.Box3().setFromObject(g,true)
    assert.ok(sign===-1?world.min.x>0:world.max.x<0,'bind pose keeps both limbs apart')
    if(tier===3){
      if(arm)assert.ok(local.max.z>.13&&local.min.z<-.13)
      else assert.ok(sign===-1?local.max.x>.16:local.min.x<-.16,'greave wing faces out')
    }
    g.removeFromParent()
    for(const m of g.children)m.geometry.dispose()
  }
}
for(const m of materials)m.dispose()
console.log('Limb plates: 16 GLB mounts, material batches, articulation clearance and gem anchors passed')
