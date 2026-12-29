import assert from 'node:assert/strict'
import {Duel,dist,emptyInput,enemy,STEP} from '../../src/three/echo/combat.ts'
import {freshV11,begin,makeDuel} from '../../src/three/echo/adventure.ts'
import {armCampaign} from '../../src/three/echo/clash.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'
import {fallen,stepTumble,tumbleHit} from '../../src/three/echo/tumble.ts'

const g=new Duel(17,'blade')
const body=()=>enemy('lancer',2,-3)
const normal={basic:true},heavy={heavy:true},ultimate={ultimate:true}
const advance=(m,frames,dt=STEP)=>{for(let i=0;i<frames;i++)stepTumble(m,dt)}
const start=()=>({x:2,z:-3,yaw:1,reach:4,radius:.7,time:.5,full:.9,type:'line'})

// Every level follows one ballistic arc with a fixed contact and recovery
// time. Halving enemy time must double the frame count, not the height.
for(const [hit,ticks,down] of [[heavy,24,14],[{finish:true},28,16],[ultimate,32,18]]){
  const m=body(),slow=body()
  for(const foe of [m,slow]){
    foe.warning=start()
    assert.equal(tumbleHit(g,foe,.91,hit),true)
    assert.equal(foe.warning,null)
    assert.equal(foe.tumble.phase,'air')
    assert.ok(fallen(foe))
    assert.equal(foe.stun,0)
    assert.equal(foe.tumble.angle,.91)
    assert.equal(foe.tumble.height,0)
    assert.ok(foe.tumble.velocity>0)
    assert.equal(tumbleHit(g,foe,.22,ultimate),false)
    assert.equal(foe.tumble.angle,.91)
  }
  const total=ticks+down+15
  for(let f=1;f<=total;f++){
    assert.equal(stepTumble(m,STEP),true)
    advance(slow,2,STEP/2)
    assert.equal(m.tumble.phase,slow.tumble.phase)
    assert.equal(m.tumble.height,slow.tumble.height)
    assert.equal(m.tumble.progress,slow.tumble.progress)
    assert.ok(m.tumble.progress>=0&&m.tumble.progress<=1)
    assert.ok(m.tumble.height>=0&&m.tumble.height<=m.tumble.maxHeight)
    assert.deepEqual([m.x,m.z],[2,-3])
    assert.equal(fallen(m),f<total)
    assert.equal(m.stun,0)
    if(f===ticks/2){
      assert.equal(m.tumble.height,m.tumble.maxHeight)
      assert.equal(m.tumble.velocity,0)
    }
    if(f===ticks){
      assert.equal(m.tumble.phase,'down')
      assert.equal(m.tumble.height,0)
      assert.equal(m.tumble.velocity,0)
    }
    if(f===ticks+down)assert.equal(m.tumble.phase,'rise')
    assert.equal(tumbleHit(g,m,.13,ultimate),false)
  }
  assert.equal(m.stun,0)
  assert.equal(m.pose,'idle')
  assert.equal(m.tumble.phase,'ready')
  for(let i=0;i<78;i++){
    assert.equal(tumbleHit(g,m,.1,normal),false)
    assert.equal(tumbleHit(g,m,.1,heavy),false)
    assert.equal(stepTumble(m,STEP),false)
  }
  assert.equal(m.tumble,undefined)
  assert.equal(tumbleHit(g,m,0,heavy),true)
}

// Flinches never erase a live attack, extend one another on the same tick
// or consume a break window. The third quick cut can feed into a finisher.
{
  const m=body()
  m.warning=start()
  assert.equal(tumbleHit(g,m,0,normal),false)
  assert.deepEqual(m.warning,start())
  m.warning=null
  for(const ticks of [6,8,9]){
    assert.ok(tumbleHit(g,m,0,normal))
    assert.equal(m.tumble.phase,'stagger')
    assert.equal(m.tumble.duration,ticks)
    for(let t=0;t<ticks;t++){
      assert.equal(tumbleHit(g,m,1,normal),false)
      assert.ok(stepTumble(m,STEP))
    }
  }
  assert.equal(tumbleHit(g,m,0,normal),false)
  const follow=structuredClone(m)
  assert.ok(tumbleHit(g,follow,.8,{finish:true}))
  assert.equal(follow.tumble.phase,'air')
  advance(m,75)
  assert.equal(m.tumble,undefined)
  assert.ok(tumbleHit(g,m,1,normal))
  advance(m,1)
  assert.ok(tumbleHit(g,m,1,heavy))
  assert.equal(m.tumble.phase,'air')
}
{
  const m=body()
  m.stun=.45
  assert.ok(tumbleHit(g,m,1,ultimate))
  assert.equal(m.stun,.45)
  advance(m,27)
  assert.equal(m.stun,0)
  assert.ok(fallen(m))
}
{
  const m=body()
  let suppressed=0
  for(let tick=0;tick<98;tick++){
    tumbleHit(g,m,0,normal)
    if(stepTumble(m,STEP))suppressed++
  }
  assert.equal(suppressed,23)
  m.stun=1.9
  assert.ok(tumbleHit(g,m,1,heavy))
  advance(m,53)
  assert.ok(m.stun>1)
}
for(const attributes of [{hp:0},{kind:'astron'},{armored:true},{broken:1.2},{poise:.8}]){
  const m=Object.assign(body(),attributes)
  const before=structuredClone(m)
  assert.equal(tumbleHit(g,m,0,ultimate),false)
  assert.deepEqual(m,before)
}
for(const hit of [{...ultimate,blocked:true},{...ultimate,ghost:true},{basic:false}]){
  const m=body()
  assert.equal(tumbleHit(g,m,.3,hit),false)
  assert.equal(m.tumble,undefined)
}
{
  const m=body()
  assert.equal(tumbleHit({eclipse:{}},m,0,ultimate),false)
  assert.equal(tumbleHit(g,m,NaN,ultimate),false)
  assert.ok(tumbleHit(g,m,0,ultimate))
  m.broken=m.stun=1.45
  assert.equal(stepTumble(m,STEP),false)
  assert.equal(m.tumble,undefined)
  assert.equal(m.stun,1.45)
  assert.equal(m.broken,1.45)
  const dead=body()
  assert.ok(tumbleHit(g,dead,1,heavy))
  dead.hp=0
  assert.equal(stepTumble(dead,STEP),false)
  assert.equal(dead.tumble,undefined)
}
// Use actual campaign controls with a durable sparring partner. Never assign
// a hit or a reaction directly. A posture break outranks the launch itself.
for(const mode of ['classic','break'])for(const id of weaponIds)for(const useUltimate of [false,true]){
  const save=freshV11()
  save.extra.combat=mode
  begin(save,false,439)
  const duel=makeDuel(save)
  duel.setWeapon(id)
  duel.setTechnique(0,1)
  const m=enemy('lancer',duel.hero.x,duel.hero.z-1.65,8)
  m.hp=m.max=2500
  duel.enemies=[m]
  if(mode==='break')armCampaign(duel)
  if(useUltimate)duel.technique.energy=100
  const phases=[]
  let requested=false,cast=false
  for(let i=0;i<260;i++){
    const keys=emptyInput()
    if(useUltimate)keys.ultimate=i===0
    else if(!requested&&duel.technique.combo<3){
      keys.attack=true
      if(dist(duel.hero,m)>1.8)keys.z=-1
    }else if(!requested)keys.technique=requested=true
    duel.step(keys)
    const effect=duel.technique.effect
    if(effect){
      assert.equal(effect.chained,!useUltimate)
      assert.equal(effect.ultimate,useUltimate)
      cast=true
    }
    const current=m.tumble?.phase
    if(current&&current!=='stagger'&&current!=='ready'&&phases.at(-1)!==current){
      if(current==='air'){
        const contact=duel.events.find(e=>e.kind==='hit'&&e.weaponSkill===id)
        assert.ok(contact)
        assert.equal(contact.pulse,contact.pulses-1)
      }
      phases.push(current)
    }
    duel.events.length=0
  }
  assert.ok(cast,mode+' '+id)
  if(duel.breaks){
    assert.equal(mode,'break')
    assert.equal(useUltimate,false)
    assert.deepEqual(phases,[])
  }else assert.deepEqual(phases,['air','down','rise'])
}
console.log('Tumble: fixed and slowed clocks, launch, recovery, stun limits, boss immunity and 20 five-weapon campaign casts passed')
