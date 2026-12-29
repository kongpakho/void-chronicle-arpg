import assert from 'node:assert/strict'
import * as T from 'three'
import {Duel,STEP,emptyInput,enemy,frame} from '../../src/three/echo/combat.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {hitStop,impactAt} from '../../src/three/echo/impact.ts'
import {reaction} from '../../src/three/echo/reactions.ts'
import {contactSparks} from '../../src/three/echo/contactSparks.ts'

function duel(id){
  const g=new Duel()
  g.hero=frame(0,0)
  if(id)g.setWeapon(id)
  const m=enemy('lancer',0,1.4,999)
  m.speed=0;m.hp=m.max=3000
  g.enemies=[m]
  return {g,m}
}
function sample(id,combo=0,ghost=false){
  const {g,m}=duel(id)
  g.hero.combo=combo
  g.slash(g.hero,ghost)
  const hit=g.events.find(e=>e.kind==='hit')
  assert.equal(hit.weapon,id)
  assert.equal(m.impactWeapon,id)
  assert.equal(m.impactForce,hit.force)
  const root=new T.Group(),react=reaction(root,1)
  m.flash=.065
  const pose={...react(m,0,STEP,true)}
  const x=root.position.x-m.x,z=root.position.z-m.z
  const at=[m.x,m.z]
  for(let i=0;i<40;i++){
    m.flash=Math.max(0,m.flash-STEP)
    react(m,0,STEP,false)
  }
  assert.deepEqual([m.x,m.z],at)
  assert.deepEqual([root.position.x,root.position.z],at)
  return {x,z,...pose,hit,pause:hitStop(hit)}
}
const legacy=sample()
assert.equal(legacy.hit.force,.31)
assert(Math.abs(legacy.pause-.0160153)<1e-8)
const {sword,twins,greatsword,spear,staff}=Object.fromEntries(weaponIds.map(id=>[id,sample(id)]))
assert.equal(sword.pause,legacy.pause)
assert(twins.pause<staff.pause&&staff.pause<sword.pause&&sword.pause<spear.pause&&spear.pause<greatsword.pause)
assert(twins.x>0&&sample('twins',1).x<0)
assert.equal(spear.x,0)
assert(spear.z>sword.z)
assert(greatsword.bend>sword.bend)
assert(staff.air>0&&spear.air===0)

const scene=new T.Scene(),sparks=contactSparks(scene)
const mesh=scene.getObjectByName('Steel contacts'),geometry=mesh.geometry
const {position,color}=geometry.attributes
function checkSpray(e,low=false){
  sparks.reset()
  assert(sparks.add(e))
  sparks.draw(STEP,false,low)
  assert(mesh.visible)
  assert(geometry.drawRange.count>0&&geometry.drawRange.count<=(low?108:216)*6)
  const count=geometry.drawRange.count/6*4
  assert(position.array.subarray(0,count*3).every(Number.isFinite))
  // The second ray has the weapon's tint, independent of the white core.
  return new T.Color().fromBufferAttribute(color,5)
}
for(const id of weaponIds){
  const {hit}=sample(id)
  const c=checkSpray(hit)
  const expected=new T.Color(weapons[id].color).multiplyScalar(1.62)
  assert(c.toArray().every((v,i)=>Math.abs(v-expected.toArray()[i])<1e-5))
  assert.deepEqual(checkSpray(hit,true),c)
  const ghost=sample(id,0,true).hit
  assert(ghost.force<hit.force)
  assert(checkSpray(ghost).b>checkSpray(ghost).r)
  const {g,m}=duel(id)
  const chip=impactAt(m,0,.16,g.hero,false,true)
  assert.equal(chip.force,.16)
  assert.equal(hitStop({...hit,...chip}),.012)
  g.step({...emptyInput(),weaponSkill:true})
  for(let tick=1;tick<weapons[id].skillTicks;tick++)g.step(emptyInput())
  const hits=g.events.filter(e=>e.kind==='hit')
  assert.equal(hits.length,weapons[id].skillHits.length)
  assert(hits.every(e=>e.weaponSkill===id&&e.weapon===id))
  assert.equal(m.impactSkill,true)
  if(id==='twins'){
    assert.deepEqual(hits.map(e=>e.combo),[0,1,0,1,0,1])
    assert(hits.reduce((s,e)=>s+hitStop(e),0)<.1)
  }
  if(id==='spear')assert(hits[0].contact.z<hits[0].z)
  if(id==='greatsword')assert(hitStop(hits[0])>.1)
  g.wound(m,1,0)
  assert.equal(m.impactWeapon,undefined)
  assert.equal(m.impactSkill,false)
}
sparks.draw(STEP,true,false)
assert(!mesh.visible)
assert.equal(geometry.drawRange.count,0)
assert.equal(scene.children.length,1)
console.log('Weapon impacts: five contact profiles, skill cadence, directional recoil, shield/ghost, sparks and reduced motion passed')
