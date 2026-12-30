// The same GLB, mixer, two-bone grips and equipment mounts used in play.
// Only texture painting is stubbed for Node.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'
import {campaignDuel} from '../../src/three/echo/clash.ts'
import {clashAfterimage} from '../../src/three/echo/clashAfterimage.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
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
if(new URL(import.meta.url).searchParams.has('opengame')){
  art.strikes=JSON.parse(await readFile(new URL('../../art_raw/opengame/knight.json',import.meta.url),'utf8'))
  art.mocap=JSON.parse(await readFile(new URL('../../public/echo/mocap.json',import.meta.url),'utf8'))
}
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}

const hero=actor(art,texture,'hero'),echo=actor(art,texture,'echo')
const right=hero.root.getObjectByName('hand_r'),left=hero.root.getObjectByName('hand_l')
const tip=new T.Vector3(),heel=new T.Vector3(),off=new T.Vector3(),baseTip=new T.Vector3(),other=new T.Vector3()
const length={sword:1.69-.192,twins:1.12-.142,greatsword:1.93-.244,spear:2.16-1.396,staff:1.82-1.192}
let time=0
function update(f){
  time+=STEP
  hero.update(f,time,STEP)
  echo.update(f,time,STEP)
  hero.blade(tip,heel)
  echo.blade(other,baseTip)
  assert.ok(other.distanceTo(tip)<1e-5,'synchronized rig pose')
  assert.ok(Math.abs(tip.distanceTo(heel)-length[f.weapon]*1.13)<1e-5)
  const dual=hero.offBlade(off,baseTip)
  assert.equal(dual,f.weapon==='twins')
  if(dual){
    assert.equal(echo.offBlade(other,baseTip),true)
    assert.ok(off.distanceTo(other)<1e-5)
  }
  if(f.hit||f.pose==='cast'){
    hero.update(f,time,0)
    hero.blade(other,baseTip)
    assert.ok(other.distanceTo(tip)<1e-5,'held pose must be stable')
  }
  const weapon=right.children.find(n=>n.isGroup)
  if(f.pose!=='roll'&&(f.weapon==='spear'||f.weapon==='greatsword')){
    const hand=left.localToWorld(new T.Vector3(0,.09,.012))
    const grip=weapon.localToWorld(new T.Vector3(0,f.weapon==='spear'?-.168:-.184,0))
    assert.ok(hand.distanceTo(grip)<.008,f.weapon+' left hand slipped')
  }
  if(f.weapon!=='sword'||f.art==='quick'){
    const head=hero.root.getObjectByName('Head').localToWorld(new T.Vector3(0,.13,0))
    const butt=weapon.localToWorld(new T.Vector3(0,f.weapon==='spear'?-.65:-.3,0))
    const near=new T.Line3(butt,tip).closestPointToPoint(head,true,other)
    assert.ok(head.distanceTo(near)>.15,f.weapon+' intersects the helmet')
  }
}

for(const weapon of weaponIds){
  const spec=weapons[weapon]
  time+=1
  hero.setWeapon(weapon)
  echo.setWeapon(weapon)
  hero.setGear(fittingSet(3))
  const groups=hand=>hand.children.filter(n=>n.isGroup)
  assert.equal(groups(right).length,1)
  assert.equal(groups(left).length,Number(weapon==='twins'))
  const equipped=groups(right)[0]
  const initial={...frame(0,0),weapon}
  for(const pose of ['idle','run','guard']){
    for(let i=0;i<20;i++)update({...initial,pose,age:i*STEP,duration:pose==='guard'?.46:0})
  }
  const previousTip=tip.clone()
  for(const [combo,move] of spec.combo.entries()){
    for(let i=0;i<move.ticks;i++){
      const f=Object.freeze({...initial,pose:'swing',art:'quick',age:i*STEP,combo,
        hit:i===move.hit,duration:move.ticks*STEP,contactAt:move.hit*STEP})
      update(f)
      if(weapon==='sword'&&combo&&i===0)
        assert.ok(tip.distanceTo(previousTip)<.2,'carry the blade across the combo boundary')
      if(weapon==='sword'&&combo===0&&i===move.ticks-1)
        assert.ok(tip.x>1,'finish on the opposite side for the return cut')
      if(f.hit&&(weapon==='sword'||weapon==='greatsword'))
        assert.ok(tip.distanceTo(previousTip)>.32,'blade slowed to a stop before contact')
      previousTip.copy(tip)
      if(!f.hit)continue
      const end=weapon==='twins'&&combo===1?off:tip
      const reach={sword:2.4,twins:1.58,greatsword:2.52,spear:3.14,staff:2.26}
      assert.ok(end.z>reach[weapon]&&Math.abs(end.x)<.2,weapon+' missed centre line')
      if(weapon==='twins'&&combo===2)assert.ok(off.z>1.58&&off.distanceTo(tip)>.13)
    }
  }
  if(weapon==='sword')for(const moveAway of [false,true]){
    const first=spec.combo[0]
    for(let i=0;i<first.ticks;i++)
      update({...initial,pose:'swing',art:'quick',combo:0,age:i*STEP,
        duration:first.ticks*STEP,contactAt:first.hit*STEP,hit:i===first.hit})
    previousTip.copy(tip)
    for(let i=0;i<=16;i++){
      const run=moveAway&&i>=8
      update({...initial,age:(run?i-8:i)*STEP,pose:run?'run':'idle'})
      assert.ok(tip.distanceTo(previousTip)<(i===0?.2:.85),'single cut snapped on recovery')
      previousTip.copy(tip)
    }
    if(!moveAway)assert.ok(tip.x<0,'settle back to the resting side')
  }
  let spin=0
  for(let i=0;i<spec.skillTicks;i++){
    update({...initial,weaponSkill:weapon,pose:'cast',age:i*STEP,duration:spec.skillTicks*STEP})
    spin=Math.max(spin,hero.root.children[0].rotation.y)
    if(!spec.skillHits.includes(i))continue
    if(weapon==='sword')assert.ok(tip.z>2.2&&Math.abs(tip.x)<.1)
    if(weapon==='greatsword')assert.ok(tip.y>0&&tip.y<.16)
    if(weapon==='spear')assert.ok(tip.z>3.15&&Math.abs(tip.x)<.12)
    if(weapon==='staff')assert.ok(tip.y>2.65)
  }
  if(weapon==='twins')assert.ok(spin>6.2)
  hero.setWeapon('sword')
  hero.setWeapon(weapon)
  assert.equal(groups(right)[0],equipped)
  hero.setGear([])
  for(let i=0;i<26;i++)update({...initial,pose:'roll',age:i*STEP,duration:26*STEP})
}

// Equipped rolls count contacting rigid plates but not soft glow sprites.
hero.setGear(fittingSet(3))
for(const weapon of weaponIds){
  time+=1
  hero.setWeapon(weapon)
  for(let i=0;i<26;i++){
    const f={...frame(0,0),pose:'roll',age:i*STEP,duration:26*STEP}
    hero.update(f,time+=STEP,STEP)
    hero.root.updateMatrixWorld(true)
    hero.root.traverse(m=>{
      if(!m.isMesh||!(m.parent.name.startsWith('weapon:')||m.parent.name.startsWith('Worn ')))return
      assert.ok(new T.Box3().setFromObject(m,true).min.y>-.006,weapon+' roll clipped the floor')
    })
  }
}
// A single scene and its pool live through successive expeditions. Snapshot
// both hands, retire the old geometry when their weapon changes, and ensure
// the first sword is restored exactly when re-equipped.
globalThis.matchMedia=()=>({matches:false})
const scene=new T.Scene()
scene.add(hero.root)
const trail=clashAfterimage(scene,hero),counts=new Map()
let previous
for(const id of [...weaponIds,'sword']){
  const duel=campaignDuel(0,'shift')
  duel.setWeapon(id)
  duel.mode='fight'
  hero.update(duel.hero,time+=STEP,STEP)
  hero.root.updateMatrixWorld(true)
  trail.clear()
  trail.cue({kind:'dash'})
  trail.draw(duel,STEP,false)
  const current=scene.children.filter(o=>o.name==='Clash afterimage')
  assert.equal(current.length,1)
  const snapshot=current[0]
  assert.ok(snapshot.visible)
  assert.notEqual(previous,snapshot)
  const count=snapshot.geometry.attributes.position.count
  if(counts.has(id))assert.equal(counts.get(id),count)
  counts.set(id,count)
  previous=snapshot
}
assert.ok(new Set(counts.values()).size>=4)
console.log('Five weapon rigs: mounting, paired grips, 15 strike contacts, signature casts, replay, hit stop, afterimage swaps and plated rolls passed')
