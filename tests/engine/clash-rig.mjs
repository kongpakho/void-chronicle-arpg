// The GLB, mixer, IK, armour and actual swordplay inputs all run here.
// Mock only the paint context; no WebGL context is needed to sample a blade.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Duel,emptyInput,enemy,STEP} from '../../src/three/echo/combat.ts'
import {Swordplay} from '../../src/three/echo/swordplay.ts'
import {Clash} from '../../src/three/echo/clash.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
hook.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
const glb=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(glb).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}
const hero=actor(art,texture,'hero'),copy=actor(art,texture,'echo')
const left=hero.root.getObjectByName('hand_l')
const weapon=hero.root.getObjectByName('hand_r').children.find(n=>n.isGroup)
const heel=new T.Vector3(),tip=new T.Vector3(),other=new T.Vector3(),copyHeel=new T.Vector3()
let time=0
const attacks={
  chain:['quick0','quick1','quick2'],charge:['smash2'],tap:['smash2'],
  rush:['quick0','rush0'],sweep:['quick0','quick1','smash1'],verdict:['verdict2']
}
for(const [scenario,expected] of Object.entries(attacks)){
  const g=new Duel(),control=new Swordplay(),hits=[]
  g.enemies=[]
  if(scenario==='verdict')g.enemies=[{...enemy('lancer',g.hero.x,g.hero.z+1.8),broken:1}]
  g.hero.yaw=0
  time+=2
  let previous,held=0,lowest=Infinity
  for(let i=-10;i<96;i++){
    const k=emptyInput()
    if(scenario==='chain')k.tap=[0,8,19].includes(i)
    if(scenario==='charge')k.heavy=i>=0&&i<48
    if(scenario==='tap'||scenario==='verdict')k.heavy=i===0
    if(scenario==='sweep'||scenario==='rush'){
      k.tap=i===0||scenario==='sweep'&&i===8
      k.heavy=i===(scenario==='rush'?9:20)
    }
    control.step(g,k)
    const f=Object.freeze({...g.hero})
    time+=STEP
    hero.update(f,time,STEP);copy.update(f,time,STEP)
    hero.blade(tip,heel);copy.blade(other,copyHeel)
    assert(tip.distanceTo(other)<1e-5,scenario+' mismatched replay at '+i)
    assert(Math.abs(tip.distanceTo(heel)-1.13*(1.69-.192))<1e-5)
    const local=hero.root.worldToLocal(tip.clone())
    assert(Number.isFinite(local.length()))
    if(f.art==='charge'){
      assert(!f.hit)
      if(f.held===1){
        const free=left.localToWorld(new T.Vector3(0,.09,.012))
        const grip=weapon.localToWorld(new T.Vector3(0,-.184,0))
        assert(free.distanceTo(grip)<.04,'left hand lost the grip')
        assert(tip.y>3.4,'sword did not clear the helmet')
        held++
      }
    }
    if(f.hit){
      hits.push(f.art+f.combo)
      assert(Math.abs(f.contactAt-f.age)<1e-6)
      assert(Math.abs(local.x)<.19&&local.z>2.53,scenario+' contact missed centre line')
      assert(local.y>.29&&local.y<1.42,scenario+' strike missed body height')
      // Hit stop and the turntable may sample the same pose repeatedly.
      hero.update(f,time,0);hero.blade(other,heel)
      assert(other.distanceTo(tip)<.0001,'unstable impact pose during pause')
    }
    if(f.art){
      if(previous&&f.age===0)assert(local.distanceTo(previous)<.42,scenario+' jumped on transition '+i)
      lowest=Math.min(lowest,tip.y)
      if(i%4===0||f.hit){
        hero.root.updateMatrixWorld(true)
        const floor=new T.Box3().setFromObject(hero.root,true).min.y
        assert(floor>-.006,scenario+' mesh underground at '+i+' ('+floor+')')
      }
    }
    previous=local
  }
  assert.deepEqual(hits,expected)
  if(scenario==='charge')assert(held>10&&lowest<.08&&lowest>=0)
}

// A break must remain legible after the ordinary red flash has expired.
for(const kind of ['lancer','warden','hound','astron']){
  const m=enemy(kind,0,0),unit=actor(art,texture,kind)
  const head=kind==='hound'?unit.root.children[0].children[0]:unit.root.getObjectByName('Head')
  m.pose='stagger';m.age=.18;m.impactYaw=Math.PI/2;m.impactForce=.74
  const sample=()=>{
    unit.update(m,time+=STEP,STEP,m)
    return head.getWorldPosition(new T.Vector3()).y
  }
  m.flash=.09;sample()
  const ordinary=unit.root.position.x
  m.resolveMax=100;sample()
  assert(unit.root.position.x>ordinary*1.2)
  m.flash=0
  for(let i=0;i<40;i++)sample()
  const high=sample()
  m.broken=.9
  for(let i=0;i<30;i++)sample()
  assert(sample()<high-.095,kind+' did not buckle')
  m.broken=0
  for(let i=0;i<45;i++)sample()
  assert(Math.abs(sample()-high)<.012)
}

// The first opponent is already stooped in guard. Compare against that
// actual silhouette, since a stagger can look deep only relative to idle.
{
  const g=new Clash(),guard=actor(art,texture,'warden')
  const head=guard.root.getObjectByName('Head')
  let before=0,after=0,brokenFrames=0
  for(let i=0;i<100;i++){
    g.step({...emptyInput(),heavy:i<=35})
    const m=g.enemies[0]
    guard.update(m,time+=STEP,STEP,m)
    const height=head.getWorldPosition(other).y
    if(!m.broken&&!brokenFrames)before=height
    if(m.broken&&++brokenFrames===23){after=height;break}
  }
  assert(after>0&&before-after>.16,'a broken guard must buckle visibly below its blocking pose')
}
console.log('Clash rig: chained cuts, timed hand IK, high guard, sweep, thrust, verdict, replay and break recovery passed')
