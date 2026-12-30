import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP,impactSeconds,swingSeconds} from '../../src/three/echo/combat.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
const {clashMotion}=await import('../../src/three/echo/clashRig.ts')
hooks.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
if(new URL(import.meta.url).searchParams.has('opengame')){
  art.strikes=JSON.parse(await readFile(new URL('../../art_raw/opengame/knight.json',import.meta.url),'utf8'))
  art.mocap=JSON.parse(await readFile(new URL('../../public/echo/mocap.json',import.meta.url),'utf8'))
}
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])
  art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}

const hero=actor(art,texture,'hero')
const bone=id=>hero.root.getObjectByName(id)
const vec=()=>new T.Vector3()
const tip=vec(),heel=vec(),other=vec()
function elbow(side){
  const joint=bone('lowerarm_'+side).getWorldPosition(vec())
  const upper=bone('upperarm_'+side).getWorldPosition(vec()).sub(joint)
  const lower=bone('hand_'+side).getWorldPosition(vec()).sub(joint)
  return T.MathUtils.radToDeg(upper.angleTo(lower))
}
const point=left=>{
  if(left)hero.offBlade(tip,heel)
  else hero.blade(tip,heel)
  return tip.clone()
}
// Measured before the inertia changes, starting each quick cut from
// fifteen idle ticks. Each entry is the largest tip displacement in 1/60 s.
const baseline={
  sword:[1.839,1.865,1.464],twins:[1.659,1.218,1.108],greatsword:[1.260,.763,.629],
  spear:[.946,.796,.598],staff:[1.098,.924,.665]
}
const peak=[],previous=[],classic=[],staffBend=[]
let time=0,wristTurn=0,gripError=0,frozenError=0,clearance=Infinity,ticks=0
function cut(id,combo,quick,legacy=false){
  time+=1
  hero.setWeapon(id)
  const idle={...frame(0,0),weapon:legacy?undefined:id}
  for(let n=0;n<15;n++)hero.update({...idle,age:n*STEP},time+=STEP,STEP)
  const move=weapons[id].combo[combo],authored=!quick&&id==='sword'
  const duration=authored?swingSeconds[combo]:move.ticks*STEP
  const contact=authored?impactSeconds[combo]:move.hit*STEP
  const hit=Math.ceil(contact/STEP-1e-9),left=id==='twins'&&combo===1
  const wrist=bone(left?'hand_l':'hand_r')
  const weapon=bone('hand_r').children.find(child=>child.isGroup)
  let last,rotation,impact,max=0
  for(let i=0;i<Math.ceil(duration/STEP-1e-9);i++){
    const f=Object.freeze({...idle,pose:'swing',art:quick?'quick':undefined,age:i*STEP,duration,
      combo,contactAt:authored?undefined:contact,hit:i===hit})
    hero.update(f,time+=STEP,STEP)
    const pos=point(left)
    if(f.hit)impact=pos
    if(legacy)continue
    const q=wrist.getWorldQuaternion(new T.Quaternion())
    if(last){
      max=Math.max(max,pos.distanceTo(last))
      wristTurn=Math.max(wristTurn,T.MathUtils.radToDeg(q.angleTo(rotation)))
    }
    last=pos;rotation=q
    const arm=elbow('r')
    if(id==='staff')staffBend.push(arm)
    assert(arm>29&&arm<179.6,id+' right elbow')
    if(id==='spear'||id==='greatsword'){
      const hand=bone('hand_l').localToWorld(new T.Vector3(0,.09,.012))
      const grip=weapon.localToWorld(new T.Vector3(0,id==='spear'?-.168:-.184,0))
      gripError=Math.max(gripError,hand.distanceTo(grip))
      assert(elbow('l')>29&&elbow('l')<176,id+' supporting arm')
    }
    const head=bone('Head').localToWorld(new T.Vector3(0,.13,0))
    const butt=weapon.localToWorld(new T.Vector3(0,id==='spear'?-.65:-.3,0))
    hero.blade(tip,heel)
    const closest=new T.Line3(butt,tip).closestPointToPoint(head,true,other)
    clearance=Math.min(clearance,head.distanceTo(closest))
    hero.update(f,time,0)
    frozenError=Math.max(frozenError,pos.distanceTo(point(left)))
    ticks++
  }
  assert(impact)
  if(!legacy&&quick){
    const prior=baseline[id][combo]
    assert(max<prior,id+' '+combo+' tip step '+max)
    previous.push(prior);peak.push(max)
  }else if(!legacy&&authored)classic.push(max)
  return impact
}

for(const id of weaponIds)for(let combo=0;combo<3;combo++){
  const strike=cut(id,combo,true)
  const ordinary=cut(id,combo,false)
  if(id==='sword'){
    assert.equal(clashMotion()({...frame(0,0),pose:'swing',combo},.5),undefined)
    // Combat uses XZ. The foot solver damps the avatar's visual height
    // according to the preceding pose, with small vertical variation.
    const delta=cut(id,combo,false,true).sub(ordinary)
    assert(Math.hypot(delta.x,delta.z)<1e-5&&Math.abs(delta.y)<.006,'classic GLB contact moved')
  }else assert(strike.distanceTo(ordinary)<.003,id+' inconsistent contact')
}
const mean=a=>a.reduce((sum,x)=>sum+x,0)/a.length
assert(Math.max(...classic)<1.25)
assert(wristTurn<65,'discontinuous wrist roll '+wristTurn)
assert(frozenError<1e-5,'hit stop drift '+frozenError)
assert(gripError<.008,'slipped supporting hand '+gripError)
assert(clearance>.15,'helmet clearance '+clearance)
assert(Math.max(...staffBend)-Math.min(...staffBend)>35)
console.log('Weapon inertia: 30 cuts, '+ticks+' held poses. Mean peak tip step '+
  mean(previous).toFixed(3)+' → '+mean(peak).toFixed(3)+' m. Max wrist turn '+wristTurn.toFixed(1)+
  '°, grip error '+(gripError*1000).toFixed(4)+' mm, helmet clearance '+clearance.toFixed(3)+' m.')
