// Retargeted CMU clips in the production renderer, with only canvas paint stubbed.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {fittingSet} from '../../src/three/echo/gear.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
const {soleHeight}=await import('../../src/three/echo/gait.ts')
const {parseMocap,loadMocap,mocapFrames,sampleMocap,mocapMotion}=await import('../../src/three/echo/mocapMotion.ts')
hook.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}

const text=await readFile(new URL('../../public/echo/mocap.json',import.meta.url),'utf8')
const raw=JSON.parse(text),data=parseMocap(raw)
assert.ok(data)
assert.equal(parseMocap({...raw,version:2}),undefined)
assert.equal(parseMocap({...raw,clips:{...raw.clips,walk:{...raw.clips.walk,source:''}}}),undefined)
assert.equal(await loadMocap('data:application/json,{}'),undefined)
assert.equal((await loadMocap('data:application/json,'+encodeURIComponent(text))).clips.walk.source,data.clips.walk.source)
const q=new T.Quaternion(),p=new T.Quaternion(),eps=1e-5
for(const [id,clip] of Object.entries(data.clips)){
  const n=mocapFrames(clip)
  assert.match(clip.source,/CMU/)
  assert.ok(n>30&&clip.fps>0)
  for(const [bone,track] of Object.entries(clip.bones)){
    assert.ok(art.models.knight.scene.getObjectByName(bone),bone)
    assert.equal(track.length,n*4)
    assert.ok(sampleMocap(clip,bone,0,q))
    assert.ok(sampleMocap(clip,bone,1,p,id!=='strike'))
    if(id==='strike'){
      assert.ok(p.angleTo(q.fromArray(track,(n-1)*4).normalize())<eps)
      continue
    }
    assert.ok(q.angleTo(p)<eps)
    sampleMocap(clip,bone,-.5/n,p)
    q.slerp(new T.Quaternion().fromArray(track,(n-1)*4).normalize(),.5)
    assert.ok(q.angleTo(p)<eps,'interpolate over '+id+' seam')
    sampleMocap(clip,bone,.5,p)
    assert.ok(p.angleTo(q.fromArray(track,n*2).normalize())<eps,'right touchdown at half phase')
  }
}
assert.equal(data.clips.strike.contact,raw.clips.strike.contact)
assert.equal(sampleMocap(data.clips.run,'absent',0,q),false)
assert.equal(mocapMotion(art.models.knight.scene),undefined)

const legacy=actor(art,texture,'hero')
art.mocap=data
const hero=actor(art,texture,'hero'),echo=actor(art,texture,'echo')
const joint=(rig,name)=>rig.root.getObjectByName(name)
const list=['Head','hand_l','calf_l','ball_l','ball_r']
const coords=rig=>list.map(name=>joint(rig,name).getWorldPosition(new T.Vector3()))
const check=(a,b,label)=>a.forEach((v,i)=>assert.ok(v.distanceTo(b[i])<eps,label+' '+list[i]))
const feet=['ball_l','ball_r'].map(name=>joint(hero,name))
const size=hero.root.children[0].scale.y
const result=[]
let time=0,peak=0,landings=0
for(const hz of [60,15])for(const speed of [1.4,2.75,5.05]){
  const f={...frame(0,0),pose:'run'}
  const dt=1/hz,travel=[0,0,0]
  let previous,frames=0,contacts=0
  time+=1
  for(let i=0;i<3*hz;i++){
    f.age=i*dt
    f.yaw=3*Math.max(0,f.age-1.3)
    f.x+=speed*Math.sin(f.yaw)*dt;f.z+=speed*Math.cos(f.yaw)*dt
    time+=dt
    for(const model of [hero,echo,legacy])model.update(f,time,dt)
    const pose=coords(hero),base=coords(legacy)
    check(pose,coords(echo),'ghost')
    if(i%9===0){
      hero.update(f,time,0)
      check(pose,coords(hero),'paused')
    }
    if(f.age>.4){
      frames++
      for(let k=0;k<3;k++)travel[k]+=pose[k].distanceTo(base[k])
      for(let k=3;k<5;k++){
        const a=pose[k],b=previous[k]
        const height=soleHeight(feet[k-3])
        assert.ok(height>-.004,'floor penetration')
        if(Math.max(a.y,b.y)>.0551*size)continue
        contacts++
        peak=Math.max(peak,Math.hypot(a.x-b.x,a.z-b.z)/dt)
        assert.ok(height<.008,'floating support')
      }
    }
    previous=pose
  }
  assert.ok(contacts>=5)
  landings+=contacts
  const mean=travel.map(v=>v/frames)
  assert.ok(mean[0]>.03&&mean[1]>.04&&mean[2]>.01,'captured torso, arms and knees should be observable')
  if(hz===60)result.push(mean.map(v=>(v*100).toFixed(1)).join('/'))
}
assert.ok(peak<.012,'slip '+peak)

// Carry the two-handed weapons clear of the breastplate and hand back
// full control to combat IK before contact, including a paused impact.
hero.setGear(fittingSet(3))
const chest=joint(hero,'spine_03'),hand=joint(hero,'hand_l'),right=joint(hero,'hand_r')
const tip=new T.Vector3(),heel=new T.Vector3(),prev=new T.Vector3(),point=new T.Vector3()
let clearance=Infinity
for(const weapon of weaponIds){
  time+=1
  const f={...frame(0,0),weapon,pose:'run'}
  const paired=weapon==='greatsword'||weapon==='spear'
  for(let i=0;i<100;i++){
    f.age=i*STEP;f.z+=5.05*STEP
    hero.update(f,time+=STEP,STEP)
    for(const side of ['l','r']){
      chest.worldToLocal(joint(hero,'lowerarm_'+side).getWorldPosition(point))
      clearance=Math.min(clearance,Math.hypot(point.x,point.z-.045))
    }
    if(paired){
      const mount=right.children.find(node=>node.isGroup)
      const grip=mount.localToWorld(point.set(0,weapon==='spear'?-.168:-.184,0))
      assert.ok(grip.distanceTo(hand.localToWorld(heel.set(0,.09,.012)))<.008)
    }
  }
  if(!paired)continue
  const move=weapons[weapon].combo[0]
  for(let i=-20;i<move.ticks+8;i++){
    const swing=i>=0&&i<move.ticks
    const clip=swing?{...f,pose:'swing',art:'quick',combo:0,age:i*STEP,hit:i===move.hit,
      duration:move.ticks*STEP,contactAt:move.hit*STEP}:
      {...f,pose:'idle',age:(i<0?i+20:i-move.ticks)*STEP}
    hero.update(clip,time+=STEP,STEP)
    hero.blade(tip,heel)
    if(i===0||i===move.ticks)assert.ok(tip.distanceTo(prev)<.05,'discontinuous carry '+weapon)
    if(i===move.hit)assert.ok(tip.z-f.z>(weapon==='spear'?3.14:2.52)&&Math.abs(tip.x)<.2,'late contact')
    prev.copy(tip)
    hero.update(clip,time,0)
    hero.blade(tip,heel)
    assert.ok(tip.distanceTo(prev)<eps,'unstable carry')
  }
}
assert.ok(clearance>.225,'elbow crossed the chest '+clearance)
console.log('CMU at 60/15 Hz, '+landings+' support pairs, peak drift '+peak.toExponential(2)+
  ' m/s, head/wrist/knee displacement in cm '+result.join(' | ')+', elbow radius '+clearance.toFixed(3))
