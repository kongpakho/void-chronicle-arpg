import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'
const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,c,next){
  if(c.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,c)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {Art}=await import('../../src/three/echo/art.ts')
const {mantle,plume}=await import('../../src/three/echo/mantle.ts')
const {previewPose}=await import('../../src/three/echo/motion.ts')
hook.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const art=new Art(),tex=new T.Texture()
const raw=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:tex,normalMap:tex,roughnessMap:tex}
const hero=actor(art,tex,'hero'),cape=hero.root.getObjectByName('Star mantle'),hair=hero.root.getObjectByName('Horsehair')
const v=new T.Vector3()
function center(mesh,plume=false){
 const attr=mesh.geometry.attributes.position,total=attr.count,mid=new T.Vector3()
 for(let i=plume?72:total-31;i<total;i+=plume?75:1)mid.add(v.fromBufferAttribute(attr,i))
 return mid.divideScalar(plume?13:31).applyMatrix4(mesh.matrixWorld)
}

// Measure the live skeleton instead of assuming a fixed height above the ground.
const f=frame(0,0),sheets=[cape,hair]
let t=0,minFloor=Infinity,minTorso=Infinity
const torso=new T.Line3(),closest=new T.Vector3()
const pelvis=hero.root.getObjectByName('pelvis'),spine=hero.root.getObjectByName('spine_03')
function inspect(){
  hero.root.updateMatrixWorld(true)
  pelvis.getWorldPosition(torso.start)
  spine.getWorldPosition(torso.end)
  for(const m of sheets){
    const {position,normal}=m.geometry.attributes
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld)
      minFloor=Math.min(minFloor,v.y)
      if(m===cape)minTorso=Math.min(minTorso,torso.closestPointToPoint(v,true,closest).distanceTo(v))
      assert(Math.abs(v.fromBufferAttribute(normal,i).lengthSq()-1)<.001)
    }
  }
}
function clip(name,length){
  const samples=[]
  for(let i=0;i<length;i++){
    previewPose(f,undefined,name,STEP*i)
    if(f.pose==='run')f.z+=5.05*STEP
    hero.update(f,t+=STEP,STEP)
    inspect()
    samples.push(center(cape).y)
  }
  return samples
}
const mean=a=>a.reduce((n,x)=>n+x,0)/a.length
const idle=mean(clip('idle',60).slice(-15))
const flight=clip('run',75),brake=clip('idle',90)
const high=mean(flight.slice(-15)),rest=mean(brake.slice(-15))
assert(high>idle+.3)
assert(flight[3]<high-.16,'hem instantly snapped to running height')
assert(brake[6]>rest+.19,'lost momentum on brake')
assert(rest<brake[18]&&Math.abs(rest-idle)<.15)
clip('attack',126)
clip('roll',48)
assert(minFloor>=.015&&minTorso>.23)

// Pause and orbit. Vertex buffers remain untouched, including normal uploads.
const versions=()=>sheets.map(m=>[m.geometry.attributes.position.version,m.geometry.attributes.normal.version])
const paused=versions()
for(const yaw of [.1,1.3,1.8,Math.PI,0])hero.update({...f,yaw},t,0)
assert.deepEqual(versions(),paused)

// Even a short warp should discard velocity. Distance alone cannot detect it.
const fresh=actor(art,tex,'echo')
Object.assign(f,{z:f.z+.1,pose:'run',age:.31,warp:true,yaw:1.1})
hero.update(f,t+=STEP,STEP)
fresh.update(f,t,STEP)
for(const m of sheets){
  const expected=fresh.root.getObjectByName(m.name).geometry.attributes.position.array
  assert(m.geometry.attributes.position.array.every((p,i)=>Math.abs(expected[i]-p)<1e-5),m.name+' warp')
}

// Isolate cloth torque from animation and wind. Strike opposite sides of the
// same static rig and compare the positions in the model's own coordinates.
hero.update(frame(0,0),t+=STEP,STEP)
hero.root.updateMatrixWorld(true)
const avatar=cape.parent,head=hair.parent
function rig(){
  const cloth=mantle(avatar,art,0x652b9f,1.13)
  const crest=plume(head,false)
  const sheet=avatar.children.at(-1),tuft=head.children.at(-1)
  return (pose,i,turn)=>{
    cloth(pose,i*STEP,STEP,!i,0,0,turn)
    crest(i*STEP,0,turn,false,!i,STEP,pose)
    sheet.updateWorldMatrix(true,false)
    return [center(sheet).x,center(tuft,true).x]
  }
}
const left=rig(),right=rig()
function sweep(attack){
  let maxCloth=0,maxHair=0
  for(let i=0;i<100;i++){
    const pose=frame(0,0)
    const moving=i>=10&&i<=34
    if(attack&&moving)Object.assign(pose,{pose:'swing',duration:24*STEP,age:(i-10)*STEP,contactAt:10*STEP})
    const turn=!attack&&moving?.56:0
    const a=left(pose,i,turn),b=right({...pose,combo:1},i,-turn)
    maxCloth=Math.max(maxCloth,Math.abs(a[0]-b[0]))
    maxHair=Math.max(maxHair,Math.abs(a[1]-b[1]))
    if(i===99)assert(Math.abs(a[0]-b[0])<.07&&Math.abs(a[1]-b[1])<.02)
  }
  assert(maxCloth>.18&&maxHair>.12)
  return [maxCloth.toFixed(3),maxHair.toFixed(3)]
}
console.log('Fabric: mean hem idle/run/stop (m)',[idle,high,rest].map(v=>v.toFixed(3)),
  'floor/torso clearance',minFloor.toFixed(3),minTorso.toFixed(3),
  'opposite swing and turn separation (hem, plume)',sweep(true),sweep(false))
