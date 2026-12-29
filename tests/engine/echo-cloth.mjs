// Measure the posed production rig and dynamic meshes. Canvas is stubbed,
// so this checks the construction of the embroidery, not its rendered colour.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'

const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {Art}=await import('../../src/three/echo/art.ts')
const {previewPose}=await import('../../src/three/echo/motion.ts')
hooks.deregister()
const noop=()=>{},ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const art=new Art(),texture=new T.Texture()
art.models.knight=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
for(const name of ['steel','cloth','rock','leather','rust','stone']){
  art.textures[name]={map:texture,normalMap:texture,roughnessMap:texture}
}

const hero=actor(art,texture,'hero')
const get=(body,name)=>body.root.getObjectByName(name)
const cape=get(hero,'Star mantle'),hair=get(hero,'Horsehair')
const vertices=mesh=>mesh.geometry.attributes.position
const width=cape.geometry.parameters.widthSegments+1
const count=vertices(cape).count
const hem=count-width
const point=new T.Vector3(),anchor=new T.Vector3(),previous=new T.Vector3()
function world(mesh,i,out=point){
  return out.fromBufferAttribute(vertices(mesh),i).applyMatrix4(mesh.matrixWorld)
}
assert.ok(count<=512&&vertices(hair).count<=1024)
const trunk=new T.Line3()
const segments=['_l','_r'].flatMap(s=>[
  ['thigh'+s,'calf'+s],['calf'+s,'foot'+s]
]).map(([a,b])=>({start:get(hero,a),end:get(hero,b),line:new T.Line3()}))
const nearest=new T.Vector3()
let time=0
for(const hz of [60,15,10]){
  time=hz===60?10:hz*4
  const dt=1/hz,f=frame(0,0)
  for(const clip of ['idle','run','guard','attack','roll','turn']){
    let floor=Infinity,torso=Infinity,legs=Infinity,minWidth=Infinity,maxLength=0
    let drift=0,movement=0
    for(let i=0;i<2*hz;i++){
      previewPose(f,undefined,clip==='turn'?'run':clip,i/hz)
      f.yaw=clip==='turn'?Math.PI*(Math.floor(i*4/hz)%2):0
      if(clip==='run')f.z+=5.05*dt
      if(clip==='turn')f.z+=Math.cos(f.yaw)*6.55*dt
      if(f.pose==='roll')f.z+=dt*10*(1-.72*f.age/f.duration)
      hero.update(f,time+=dt,dt)
      hero.root.updateMatrixWorld(true)
      get(hero,'pelvis').getWorldPosition(trunk.start)
      get(hero,'spine_03').getWorldPosition(trunk.end)
      for(const s of segments){
        s.start.getWorldPosition(s.line.start)
        s.end.getWorldPosition(s.line.end)
      }
      world(cape,(width-1)/2,anchor)
      for(let j=0;j<count;j++){
        world(cape,j)
        floor=Math.min(floor,point.y)
        maxLength=Math.max(maxLength,point.distanceTo(anchor))
        torso=Math.min(torso,point.distanceTo(trunk.closestPointToPoint(point,true,nearest)))
        for(const {line} of segments){
          legs=Math.min(legs,point.distanceTo(line.closestPointToPoint(point,true,nearest)))
        }
      }
      for(let j=0;j<vertices(hair).count;j++)floor=Math.min(floor,world(hair,j).y)
      world(cape,hem,anchor)
      minWidth=Math.min(minWidth,world(cape,count-1).distanceTo(anchor))
      if(i){
        const d=anchor.distanceTo(previous)
        drift+=d
        movement=Math.max(movement,d)
      }
      previous.copy(anchor)
    }
    const label=clip+' at '+hz+' Hz'
    assert.ok(floor>=.015,label+' floor '+floor)
    assert.ok(torso>.2&&legs>.06,label+' body clearance '+[torso,legs])
    assert.ok(maxLength<2.35,label+' stretched fabric '+maxLength)
    if(clip==='turn')assert.ok(minWidth>.6,label+' collapsed hem '+minWidth)
    if(clip==='idle')assert.ok(drift>.1&&movement<.2,label+' idle wind '+[drift,movement])
  }
}

// A warp severs the old momentum. Compare to a fresh ghost at the destination.
const ghost=actor(art,texture,'echo'),twin=actor(art,texture,'twin')
const f={...frame(-5.6,-4.7,2.1),warp:true,pose:'run',age:.37}
time+=STEP
for(const body of [hero,ghost,twin])body.update(f,time,STEP)
for(const mesh of [cape,hair]){
  const snapshot=vertices(mesh).array.slice()
  for(const body of [ghost,twin]){
    const other=vertices(get(body,mesh.name))
    assert.notEqual(other,vertices(mesh))
    assert.ok(snapshot.every((v,i)=>Math.abs(v-other.array[i])<1e-5),mesh.name+' warp')
  }
}
const maps=new Set()
const saved=[cape,hair].map(mesh=>vertices(mesh).array.slice())
for(const id of [1,2,0]){
  hero.setSkin(id,2)
  maps.add(cape.material.map)
  hero.update({...f,warp:false,yaw:f.yaw+id},time,0)
  for(const [i,mesh] of [cape,hair].entries()){
    const array=vertices(mesh).array
    assert.ok(saved[i].every((v,j)=>Math.abs(v-array[j])<1e-5),mesh.name+' paused fitting')
  }
}
assert.equal(maps.size,3)
assert.equal(get(twin,'Star mantle').material.map,cape.material.map)
console.log('Echo cloth: GLB torso and leg clearance, floor, turns, idle wind, warp, three dyes and paused fittings passed at 60/15/10 Hz')
