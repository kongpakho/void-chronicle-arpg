import assert from 'node:assert/strict'
import {Duel,enemy,emptyInput,frame,HZ,MEMORY} from '../../src/three/echo/combat.ts'
import {Field} from '../../src/three/echo/field.ts'
import {campaignDuel,armCampaign} from '../../src/three/echo/clash.ts'
import {astral} from '../../src/three/echo/astral.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'
import {techniqueFor} from '../../src/three/echo/techniques.ts'
import {techniqueReady} from '../../src/three/echo/techniqueCast.ts'

const wait=emptyInput(),X={...wait,technique:true},V={...wait,ultimate:true}
function testRoom(id,slot=0,rank=1,breaking=false){
  const g=breaking?campaignDuel(7,'blade'):new Duel(7,'blade')
  g.field=new Field('chapel',7)
  g.astral=astral()
  Object.assign(g.hero,{x:0,z:0,yaw:0})
  const m=enemy('lancer',0,1.75)
  m.max=m.hp=5000
  g.enemies=[m]
  // Remove only the AI's movement and attacks. The real clock, separation,
  // collision, damage, posture, replay and input priority are all active.
  g.advance=()=>{}
  if(breaking)armCampaign(g)
  g.setWeapon(id)
  g.setTechnique(slot%3,rank)
  return {g,m,s:g.technique}
}
const step=(g,n,keys=wait)=>{for(let i=0;i<n;i++)g.step(keys)}
let sequences=0
for(const breaking of [false,true])for(const id of weaponIds)for(let slot=0;slot<=3;slot++){
  const ultimate=slot===3
  for(const rank of ultimate?[1]:[1,2,3]){
    const {g,m,s}=testRoom(id,slot,rank,breaking)
    const spec=techniqueFor(id,slot,rank)
    g.health=80
    assert(!techniqueReady(g,true))
    g.step(V)
    assert.equal(g.mode,'ready')
    if(ultimate)s.energy=100
    assert(techniqueReady(g,ultimate))
    const ticks=[]
    for(let i=0;i<=spec.ticks;i++){
      g.events.length=0
      g.step(i===0?ultimate?V:X:wait)
      if(i<spec.ticks){
        assert.equal(s.effect.tick,i)
        assert.equal(s.effect.slot,slot)
        assert.equal(s.effect.targets.length,spec.hits.length)
        assert.equal(g.hero.technique,slot)
        assert.equal(g.hero.weaponSkill,id)
        assert(!g.hero.hit&&!techniqueReady(g,ultimate))
      }
      if(!i){
        assert.equal(s.energy,0)
        assert.equal(s.cooldown,spec.cd*HZ)
        if(spec.effect==='ward')assert(g.invulnerable>0)
      }
      for(const e of g.events)if(e.kind==='hit'){
        assert.equal(e.technique,slot)
        assert.equal(e.weaponSkill,id)
        assert.equal(e.value,spec.damage)
        ticks.push(i)
      }
    }
    assert.deepEqual(ticks,spec.hits)
    assert.equal(m.max-m.hp,spec.damage*spec.hits.length)
    assert.equal(s.energy,ultimate?0:8)
    assert.equal(g.health,spec.effect==='heal'?88:80)
    if(spec.effect==='slow')assert(g.slowTicks>0)
    if(spec.effect==='stun')assert.equal(m.stun,.45)
    if(spec.shape==='dash')assert(g.hero.z>3)
    assert(!s.effect&&!g.hero.weaponSkill&&g.hero.technique===undefined)
    assert(g.history.every(f=>!f.hit))
    assert.deepEqual(g.history.flatMap((f,i)=>f.pulse?[i]:[]),ultimate?spec.hits.slice(0,1):spec.hits)
    assert(g.history.filter(f=>f.pulse).every(f=>f.weaponSkill===id&&f.technique===slot))
    assert(!techniqueReady(g,ultimate))
    sequences++
  }
}

for(const breaking of [false,true]){
  // Count completed swings, not the number of victims. A normal attack can
  // cross the X threshold on the same frame as the buffered technique.
  const {g,s,m}=testRoom('sword',0,2,breaking)
  const second=enemy('oracle',.96,1.44)
  second.hp=second.max=m.hp
  g.enemies.push(second)
  const attack={...wait,attack:true}
  for(let t=0;t<80&&s.combo<2;t++)g.step(attack)
  assert.equal(s.combo,2);assert.equal(s.energy,20)
  assert.equal(second.hp,m.hp)
  const hp=m.hp
  g.step({...X,astral:true,weaponSkill:true})
  for(let t=0;t<10&&!s.effect;t++)g.step(wait)
  assert(s.effect.chained&&g.hero.chained)
  assert(!g.astral.pending&&!g.weaponArt.pending)
  const spec=s.effect.spec
  step(g,spec.ticks)
  assert.equal(hp-m.hp,Math.round(spec.damage*(1+spec.bonus)))
  assert.equal(s.energy,28);assert.equal(s.combo,0)
  assert.equal(g.astral.cooldown+g.weaponArt.cooldown,0)

  // A ghost and its twin cannot generate energy, and a cast alone cannot
  // seed any phantom attack. An interrupted cast still spends its cooldown.
  const t=testRoom('staff',1,1,breaking)
  const echo={...frame(0,0),weapon:'staff',combo:1,pose:'swing',range:6,arc:.45,hit:true}
  t.g.slash(echo,true);t.g.slash(echo,true,true)
  assert.equal(t.s.energy,0)
  t.g.step(X)
  step(t.g,11)
  const afterFirst=t.m.hp
  t.g.incoming(t.m)
  assert(!t.s.effect&&t.s.cooldown>0)
  step(t.g,MEMORY-t.g.history.length)
  t.g.step({...wait,echo:true})
  step(t.g,45)
  // Only the first of three pulses occurred before interruption.
  assert.equal(t.m.hp,afterFirst-Math.round(techniqueFor('staff',1).damage*.5))
  assert.equal(t.g.events.filter(e=>e.kind==='echoSkill').length,1)
  assert(!t.g.hero.weaponSkill)
  t.g.encounter()
  assert.equal(t.g.technique.energy+t.g.technique.cooldown,0)
}

// All shapes respect cover. A targeted cast cannot spend energy on a foe
// that cannot be acquired. Dashes stop with room for the hero's radius.
for(const [id,slot] of [['staff',0],['sword',1],['sword',0],['spear',0],['greatsword',2]]){
  const {g,s,m}=testRoom(id,slot)
  const block=g.court.blocks[0]
  Object.assign(g.hero,{x:block.x,z:block.z-1.45})
  Object.assign(m,{x:block.x,z:block.z+1.45})
  g.step(X)
  if(id==='staff'){
    assert(!s.cooldown&&!s.effect)
    continue
  }
  assert(s.effect)
  step(g,s.effect.spec.ticks)
  assert.equal(m.hp,m.max)
  assert(g.hero.z<=block.z-block.r-.39+1e-7)
  assert.equal(s.energy,0)
}
{
  const {g,s}=testRoom('twins',0)
  g.step({...wait,attack:true})
  step(g,3)
  assert.equal(s.combo,1)
  step(g,72)
  assert.equal(s.combo+s.window,0)
  s.energy=100
  g.step({...X,ultimate:true,weaponSkill:true,astral:true})
  assert(s.effect.ultimate)
  assert.equal(s.energy+s.cooldown+g.astral.cooldown+g.weaponArt.cooldown,0)
}
{
  const {g,m,s}=testRoom('staff')
  m.z=8
  step(g,9,{...wait,attack:true})
  assert.equal(s.energy+s.combo,0)
  g.step(X)
  assert(s.pending>0)
  g.cancelTechnique()
  assert.equal(s.pending,0)
  g.hero.pose='guard';g.hero.age=0
  g.incoming(m)
  assert.equal(s.energy,12)
  m.z=2
  g.hero.pose='idle';g.hero.duration=0
  for(let i=0;i<320&&!techniqueReady(g,true);i++)g.step({...wait,attack:true})
  assert.equal(s.energy,100)
  g.step(V)
  step(g,8)
  assert(s.effect.ultimate)
  assert.equal(s.energy,0)
}
console.log('v11.13 combat:',sequences,'rank/mode casts, chains, energy, cover, interrupts, priority and replay passed')
