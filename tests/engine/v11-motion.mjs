// Sample the production GLB, skinned vertices, armour, weapon IK and mantle.
// No WebGL context is required to measure world-space contact and foot drift.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {castTicks,contactTick} from '../../src/three/echo/astral.ts'
import {frame,HZ,STEP} from '../../src/three/echo/combat.ts'
import {fittingSet} from '../../src/three/echo/gear.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
hook.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}

const hero=actor(art,texture,'hero'),echo=actor(art,texture,'echo')
assert.equal(echo.setGear,undefined)
const outfit=fittingSet(3)
hero.setGear(outfit)
const {root}=hero,avatar=root.children[0]
const joint=name=>avatar.getObjectByName(name).getWorldPosition(new T.Vector3())
const mounts=()=>root.getObjectsByProperty('isGroup',true).filter(g=>g.name.startsWith('Worn '))
const attached=mounts()
assert.equal(attached.length,6)
hero.setGear(outfit)
assert.ok(mounts().every((g,i)=>g===attached[i]))
const tip=new T.Vector3(),heel=new T.Vector3(),other=new T.Vector3()
let time=0
const contacts={}
for(const rate of [60,15])for(const invocation of ['blade','shift','focus']){
  const dt=1/rate
  time+=1
  let peak=0,woundUp=false
  const planted={}
  for(let i=-8;i<castTicks+6;i+=HZ/rate){
    const cast=i>=0&&i<castTicks
    const f=Object.freeze({...frame(0,0),pose:cast?'cast':'idle',invocation:cast?invocation:undefined,
      age:(i<0?i+8:cast?i:i-castTicks)*STEP,duration:cast?castTicks*STEP:0})
    time+=dt
    hero.update(f,time,dt)
    echo.update(f,time,dt)
    hero.blade(tip,heel)
    echo.blade(other,heel)
    assert.ok(tip.distanceTo(other)<1e-5,'gear must not alter the replay')
    if(!cast){
      assert.ok(Math.abs(avatar.rotation.y)<1e-6&&Math.hypot(avatar.position.x,avatar.position.z)<1e-6)
      continue
    }
    root.updateMatrixWorld(true)
    assert.ok(new T.Box3().setFromObject(root,true).min.y>-.006,'equipment below floor')
    peak=Math.max(peak,avatar.rotation.y)
    if(i>=6&&i<=21){
      for(const side of invocation==='blade'?['l']:['l','r']){
        const point=joint('ball_'+side)
        point.y=0
        planted[side]??=point
        assert.ok(point.distanceTo(planted[side])<.004,invocation+' foot drift')
      }
    }
    if(i<contactTick&&joint('hand_l').y>2)woundUp=true
    if(i===contactTick){
      if(invocation==='blade')assert.ok(tip.z>2.3&&Math.abs(tip.x)<.18&&tip.y<1.7)
      if(invocation==='shift')assert.ok(woundUp&&joint('hand_l').y<1.6&&tip.z>1.8)
      if(invocation==='focus')assert.ok(tip.y>3.2&&Math.abs(tip.x)<.2)
      if(rate===60)contacts[invocation]=tip.clone()
      else assert.ok(contacts[invocation].distanceTo(tip)<.025,'low-rate contact')
    }
    for(let j=0;j<3;j++)hero.update(f,time,0)
    hero.blade(other,heel)
    assert.ok(tip.distanceTo(other)<1e-5,'pose accumulated during pause')
  }
  assert.ok(invocation==='blade'?peak>=Math.PI*2-.01:peak===0)
}
hero.setGear([])
assert.equal(mounts().length,0)
// Freeze the base clip and let the hit response decay on the torso. A tilt
// applied solely to the root would knock both feet off the support surface.
const idle=Object.freeze({...frame(0,0),age:.4})
const head=()=>joint('Head').sub(joint('pelvis'))
hero.update(idle,time+=1,STEP)
const initial=head(),foot=joint('ball_l')
hero.react('damage')
for(let i=1;i<=60;i++){
  hero.update(idle,time+=STEP,STEP)
  if(i===2)assert.ok(head().z<initial.z-.04)
  assert.ok(joint('ball_l').distanceTo(foot)<.018)
}
assert.ok(head().distanceTo(initial)<.001)
console.log('Hero motion: equipped GLB, three skill contacts at 60/15 Hz, planted feet, replay, pause and recovery passed')
