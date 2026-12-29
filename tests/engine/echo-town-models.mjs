// Offline checks use the production meshes and animation code, replacing
// canvas drawing only. Inspect posed vertices, including the smith's tool.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'

const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(specifier,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(specifier))specifier+='.ts'
  return next(specifier,context)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {Art}=await import('../../src/three/echo/art.ts')
const {townsfolk}=await import('../../src/three/echo/townsfolk.ts')
hooks.deregister()

const texture=new T.Texture(),art=new Art()
for(const id of ['cloth','leather'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}
const scene=new T.Scene(),update=townsfolk(scene,art,texture)
assert.equal(scene.children.length,3)
const point=new T.Vector3(),tops=[]
for(const t of [0,.23,.81,1.66,2,2.3,2.4]){
  update(t,STEP)
  scene.updateMatrixWorld(true)
  for(const root of scene.children){
    const box=new T.Box3(),face=new T.Box3()
    root.traverse(mesh=>{
      if(!mesh.isSkinnedMesh)return
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.getVertexPosition(i,point)
        assert(mesh.boundingSphere.containsPoint(point),root.name+' outside culling sphere')
        point.applyMatrix4(mesh.matrixWorld)
        box.expandByPoint(point)
        if(Math.abs(point.y-.9475)<1e-5&&Math.hypot(point.x+4.5,point.z+2.5)<.1)face.expandByPoint(point)
      }
    })
    assert(box.min.y>=-.005&&box.min.y<.04&&box.max.y>1.7&&box.max.y<2.3,root.name)
    if(root.name==='Sanctuary smith'){
      tops.push(box.max.y)
      if(t===0||t===2.4){
        assert(face.getCenter(point).distanceTo(new T.Vector3(-4.5,.9475,-2.5))<1e-4,'hammer missed billet')
      }
    }
  }
}
assert(tops[4]>tops[0]+.18)

const noop=()=>{},context=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(obj,key)=>obj[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
const hero=actor(art,texture,'hero'),echo=actor(art,texture,'echo'),other=actor(art,texture,'hero')
assert.equal(echo.setSkin,undefined)
const F=frame(0,0),tip=new T.Vector3(),heel=new T.Vector3()
hero.update(F,0,STEP)
hero.blade(tip,heel)
const original=tip.clone()
const get=(obj,name)=>obj.root.getObjectByName(name)
const colors=obj=>['Armour steel','Armour gold'].map(name=>get(obj,name).material.color.getHex())
const palette=colors(hero),ghost=colors(echo),natural=get(hero,'Horsehair').geometry.attributes.color.array.slice()
const runes=get(hero,'Sword inlays'),maps=[get(hero,'Star mantle').material.map]
for(const id of [1,2,1,0]){
  for(let level=0;level<=5;level++){
    hero.setSkin(id,level)
    hero.blade(tip,heel)
    assert(tip.distanceTo(original)<1e-6)
    assert.equal(runes.visible,level>0)
    assert.equal(runes.geometry.drawRange.count,runes.geometry.attributes.position.count*level/5)
    const map=get(hero,'Star mantle').material.map
    maps[id]??=map
    assert.equal(map,maps[id])
    assert.deepEqual(colors(other),palette)
    assert.deepEqual(colors(echo),ghost)
    assert.equal(get(other,'Star mantle').material.map,maps[0])
    if(id)assert.notDeepEqual(colors(hero),palette)
  }
}
hero.setSkin(0,0)
assert.equal(new Set(maps).size,3)
assert.deepEqual(colors(hero),palette)
assert.deepEqual(get(hero,'Horsehair').geometry.attributes.color.array,natural)
console.log('Echo town models: three posed citizens, timed hammer contact, five forge steps, three isolated palettes and skin reset passed')
