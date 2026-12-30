import assert from 'node:assert/strict'
import {Duel,emptyInput,enemy,HZ,STEP} from '../../src/three/echo/combat.ts'
import {armCampaign,campaignDuel} from '../../src/three/echo/clash.ts'
import {Field} from '../../src/three/echo/field.ts'
import {courts} from '../../src/three/echo/courts.ts'
import {astral} from '../../src/three/echo/astral.ts'
import {weapons,weaponIds} from '../../src/three/echo/weapons.ts'
import {thrusting,weaponSkillReady} from '../../src/three/echo/weaponArt.ts'

const cast={...emptyInput(),weaponSkill:true}
const idle=emptyInput()
const wait=(g,ticks)=>{for(let i=0;i<ticks;i++)g.step(idle)}
function dummy(x,z,kind='astron'){
  return {...enemy(kind,x,z),hp:5000,max:5000,stun:60}
}
function room(id,breaking=false){
  const g=breaking?campaignDuel(9,'blade'):new Duel(9,'blade')
  g.field=new Field('chapel',9,courts[0])
  g.astral=astral()
  g.setWeapon(id)
  Object.assign(g.hero,{x:0,z:0,yaw:0})
  g.enemies=[dummy(0,2)]
  if(breaking)armCampaign(g)
  return g
}
for(const breaking of [false,true])for(const id of weaponIds){
  const g=room(id,breaking),spec=weapons[id]
  const seen=[]
  g.astral.cooldown=120
  assert.ok(weaponSkillReady(g))
  for(let tick=0;tick<spec.skillTicks;tick++){
    const before=g.damageDealt
    g.step({...cast,attack:true,astral:true})
    const e=g.weaponArt.effect
    assert.equal(e.tick,tick)
    assert.equal(e.id,id)
    assert.equal(e.targets.length,spec.skillHits.length)
    assert.equal(g.hero.pose,'cast')
    assert.equal(g.hero.weaponSkill,id)
    assert.equal(g.hero.age,tick*STEP)
    assert.equal(g.hero.duration,spec.skillTicks*STEP)
    assert.equal(g.hero.hit,false)
    assert.equal(g.history.at(-1).weaponSkill,id)
    assert.equal(g.history.at(-1).pulse?.key,spec.skillHits.includes(tick)?'C':undefined)
    assert.equal(g.history.at(-1).hit,false)
    assert.equal(g.astral.effect,null)
    assert.equal(g.astral.cooldown,119-tick)
    assert.equal(g.weaponArt.cooldown,spec.cd*HZ-tick)
    assert.equal(thrusting(g),id==='spear'&&tick>=5&&tick<=10)
    assert.equal(g.damageDealt-before,spec.skillHits.includes(tick)?spec.skillDamage:0)
    if(g.damageDealt>before)seen.push(tick)
  }
  assert.deepEqual(seen,spec.skillHits)
  g.step(idle)
  assert.equal(g.hero.weaponSkill,undefined)
  assert.equal(g.weaponArt.effect,null)
  assert.ok(!weaponSkillReady(g))
  const total=g.damageDealt
  for(let t=0;t<60;t++)g.step(cast)
  assert.equal(g.damageDealt,total)
  g.encounter()
  assert.equal(g.weaponArt.cooldown,0)
  assert.equal(g.weaponId,id)
}

// A straight wave pierces the line. Neither a sidestep nor standing behind
// the caster qualifies, even with a large enemy radius.
{
  const g=room('sword')
  g.enemies.push(dummy(0,4,'warden'),dummy(2.8,3,'lancer'),dummy(0,-3,'oracle'))
  g.power=.25
  g.step(cast)
  wait(g,12)
  assert.deepEqual(g.enemies.map(m=>m.hp),[4875,4875,5000,5000])
}
// The centre ray hits the post; the hero must stop one body radius earlier.
for(const id of ['sword','spear','staff','greatsword']){
  const g=room(id)
  Object.assign(g.hero,{x:-7,z:-2.4,yaw:Math.PI/2})
  g.enemies=[dummy(-3,-2.4)]
  assert.equal(weaponSkillReady(g),id!=='staff')
  g.step(cast)
  if(id==='staff'){
    assert.equal(g.weaponArt.cooldown,0)
    continue
  }
  const end=g.weaponArt.effect.targets[0]
  if(id==='sword'||id==='spear'){
    assert.ok(Math.abs(end.x-(-4.95-.93-(id==='spear'?.39:0)))<1e-6)
  }
  wait(g,weapons[id].skillHits[0])
  assert.equal(g.damageDealt,0)
  if(id==='spear')assert.ok(Math.abs(g.hero.x-end.x)<1e-6)
}
{
  const g=room('spear')
  g.enemies=[dummy(0,2),dummy(0,4.8,'warden')]
  g.step(cast)
  wait(g,10)
  assert.equal(g.hero.z,weapons.spear.skillReach)
  assert.deepEqual(g.enemies.map(m=>m.hp),[4895,4895])
  const edge=room('spear')
  Object.assign(edge.hero,{x:7,z:6})
  edge.enemies=[dummy(8.6,7.6)]
  edge.step(cast)
  wait(edge,10)
  assert.ok(edge.hero.x+edge.hero.z<=courts[0].x+courts[0].z-courts[0].cut+1e-6)
}
// Meteor strikes the locked location rather than tracking a fleeing foe.
{
  const g=room('staff')
  g.enemies=[dummy(0,8.01)]
  g.step(cast)
  assert.equal(g.weaponArt.cooldown,0)
  g.enemies[0].z=7.8
  g.step(cast)
  const at=g.weaponArt.effect
  assert.deepEqual(at.targets,Array.from({length:3},()=>({x:0,z:7.8})))
  g.enemies[0].x=5
  g.enemies.push(dummy(0,7,'warden'))
  wait(g,43)
  assert.deepEqual(g.enemies.map(m=>m.hp),[5000,4865])
}
// Costs commit before first damage. Interrupted casts cannot leak late hits,
// reset an unfinished cooldown or dispatch another held skill.
for(const breaking of [false,true]){
  const g=room('twins',breaking)
  g.step({...cast,astral:true})
  assert.equal(g.astral.effect,null)
  wait(g,6)
  g.incoming(g.enemies[0])
  assert.equal(g.weaponArt.effect,null)
  assert.equal(g.hero.weaponSkill,undefined)
  wait(g,42)
  assert.equal(g.damageDealt,22)
  assert.equal(g.weaponArt.cooldown,weapons.twins.cd*HZ-48)
}
{
  const g=room('twins')
  g.step({...idle,astral:true})
  assert.ok(g.astral.effect)
  for(let t=0;t<55;t++)g.step(cast)
  assert.equal(g.weaponArt.effect,null)
  assert.equal(g.weaponArt.cooldown,0)
  assert.equal(g.weaponArt.pending,0)
}
{
  const g=room('staff')
  g.step(cast)
  g.enemies[0].hp=0
  g.step(cast)
  assert.equal(g.weaponArt.effect,null)
  assert.equal(g.weaponArt.pending,0)
  wait(g,HZ)
  assert.ok(g.exploring)
  assert.ok(!weaponSkillReady(g))
}
console.log('Weapon arts: all five timelines, both modes, targeting, cover, spear travel, interrupts, cooldowns and replay passed')
