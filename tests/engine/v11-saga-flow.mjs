import assert from 'node:assert/strict'
import {previous as v1111,v1112} from './fixtures/armory.mjs'
import {begin,bank,chooseSigil,finishRoom,freshSave,freshV11,makeDuel,retreat,returnToTown} from '../../src/three/echo/adventure.ts'
import {boosts,command} from '../../src/three/echo/campaign.ts'
import {gameVault,previewSave} from '../../src/three/echo/saves.ts'
import {journeyKey,legacyKey} from '../../src/three/echo/vault.ts'
import {danger,dist,emptyInput,HZ,STEP} from '../../src/three/echo/combat.ts'
import {blocked,route} from '../../src/three/echo/courts.ts'
import {techniqueFor} from '../../src/three/echo/techniques.ts'
import {eclipseBosses,eclipsePractice} from '../../src/three/echo/eclipse.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'

const now=Date.UTC(2026,11,30,12)
const records=new Map()
const storage={
  getItem:k=>records.get(k)??null,
  setItem:(k,v)=>records.set(k,v)
}
const legacy=gameVault(false,storage)
const old=freshSave()
assert.throws(()=>begin(old,false,3,'eclipse',now))
begin(old,false,4)
legacy.save(old)
const original=records.get(legacyKey)
const fresh=freshV11().extra
assert.equal(fresh.version,2)

// Use the actual old records, with their export envelopes and checksums.
// Import previews and a successful read must both be non-destructive.
function upgrade(record){
  const text=JSON.stringify(record)
  records.set(journeyKey,text)
  const slot=gameVault(true,storage)
  const value=slot.load(),source=record.data
  assert.deepEqual(value,previewSave(slot,text,true))
  assert.equal(records.get(journeyKey),text)
  assert.deepEqual(value.profile,source.profile)
  assert.deepEqual(value.run,source.run)
  assert.equal(value.style,source.style)
  assert.deepEqual(value.extra,{...source.extra,version:2,data:{...fresh.data,...source.extra.data}})
  for(const key of ['arsenal','techniques','evolution','eclipse']){
    const damaged=structuredClone(value)
    delete damaged.extra.data[key]
    assert.throws(()=>slot.save(damaged))
    assert.equal(records.get(journeyKey),text)
  }
  slot.save(value)
  assert.equal(JSON.parse(records.get(journeyKey)).revision,record.revision+1)
  assert.deepEqual(slot.load(),value)
  return slot
}
const older=upgrade(v1111).load()
assert.equal(older.run.step,'choice1')
assert.ok(older.run.redrawn)
assert.equal(older.extra.data.arsenal.equipped,'sword')
const slot=upgrade(v1112)
const s=slot.load()
assert.equal(makeDuel(s).weaponId,'staff')
assert.equal(s.extra.data.arsenal.levels.staff,1)
retreat(s)
bank(s,now)

// Use earned funds and existing equipment. No edits to character stats,
// inventory, health, loot, draft outcomes, room state or boss state.
const act=(id,action)=>command(s,id,action,now)
const {gold,shards}=s.profile
const prior=boosts(s)
act('techniques','select:staff:1')
act('techniques','learn:staff:1:1')
assert.throws(()=>act('techniques','learn:staff:1:1'))
act('techniques','learn:staff:1:2')
act('evolution','socket:2:0:-1')
assert.ok(Math.abs(boosts(s).power-prior.power-.02)<1e-9)
act('gear','remove:1')
assert.equal(s.extra.data.evolution.gems[2],0)
assert.equal(boosts(s).power,prior.power)
act('gear','equip:1')
act('gear','equip:2')
assert.throws(()=>act('evolution','socket:3:0:-1'))
const one=boosts(s).power
act('gear','equip:6') // Another 焰刃. Three item points and three from the pair.
assert.ok(Math.abs(boosts(s).power-one-.06)<1e-9)
act('gear','remove:6')
act('evolution','buy:2:0')
act('evolution','socket:3:2:-1')
assert.equal(boosts(s).sync,prior.sync+2)
const gemBonuses=boosts(s)
act('evolution','unlock:1')
act('evolution','wear:staff:1')
assert.deepEqual(boosts(s),gemBonuses)
assert.equal(s.profile.gold,gold-45-100-25-35)
assert.equal(s.profile.shards,shards-1-3-1)
assert.equal(s.extra.data.techniques.ranks.staff[1],3)
assert.equal(s.extra.data.techniques.selected.staff,1)
assert.equal(s.extra.data.evolution.skins.staff,1)
slot.save(s)
const loadout=slot.exportText(s)
assert.deepEqual(slot.load(),s)

// A deterministic input policy, not a player win-rate estimate. Follow the
// court's paths, parry strikes and roll away from unguardable ground marks.
function controls(g){
  const k=emptyInput(),h=g.hero
  const target=g.enemies.find(m=>m.hp>0)
  if(!target)return k
  const d=dist(h,target),visible=!blocked(g.court,h,target)
  const move=(x,z)=>{
    const n=Math.hypot(x,z)||1
    k.x=x/n;k.z=z/n
  }
  if(!visible||d>(g.weaponId==='staff'?3.6:1.5)){
    const waypoint=route(g.court,h,target)
    move(waypoint.x-h.x,waypoint.z-h.z)
  }
  k.echo=g.hasEcho
  const ground=g.eclipse.zones.find(w=>w.time<.21&&danger(w,h))
  const mark=g.brand&&g.brand.time<.2&&dist(g.brand,h)<=g.brand.radius
  const imminent=target.warning&&target.warning.time<.16&&danger(target.warning,h)
  const projectile=g.arrows.some(a=>dist(h,a)<1.45)
  if((ground||mark)&&g.dashCD<=STEP){
    move(target.z-h.z,h.x-target.x)
    k.dash=true
  }else if((imminent||projectile)&&h.pose!=='guard'){
    if(g.parryCD<=STEP)k.parry=true
    else k.dash=g.dashCD<=STEP
  }else if(h.pose==='guard')return k
  else if(g.canSkill&&g.echoTime>HZ)k.swap=true
  else if(visible&&d<=6){
    const t=g.technique
    if(t.energy>=100)k.ultimate=true
    else if(!t.cooldown&&t.combo>=techniqueFor(t.id,t.slot,t.rank).threshold)k.technique=true
    else if(!g.weaponArt.cooldown)k.weaponSkill=true
    else if(!g.astral.cooldown)k.astral=true
    else k.attack=true
  }
  return k
}
function fight(g,policy='full'){
  let skills=0,chains=0,finishers=0
  for(let i=0;i<120*HZ&&['ready','fight'].includes(g.mode)&&!g.exploring;i++){
    const {energy,cooldown}=g.technique
    const k=controls(g)
    if(policy==='skills')k.dash=k.parry=false
    g.step(policy==='basic'?{...emptyInput(),x:k.x,z:k.z,attack:true}:k)
    if(!cooldown&&g.technique.cooldown){
      skills++
      if(g.technique.effect?.chained)chains++
    }
    if(energy===100&&g.technique.energy<energy)finishers++
    g.events.length=0
  }
  if(g.exploring)assert.equal(g.leaveRoom(),true)
  return {skills,chains,finishers,won:g.mode==='choice'||g.mode==='won'}
}

const path=['chapel','skirmish','tower','elite','forge']
const steps=['chapel','choice1','skirmish','tower','choice2','elite','forge']
const results=[]
for(const mode of ['classic','break']){
  let save=slot.parseText(loadout)
  command(save,'guide',mode,now)
  begin(save,false,815,'eclipse',now)
  const names=[]
  let skills=0,chains=0,finishers=0
  for(const step of steps){
    slot.save(save)
    save=slot.load()
    assert.equal(save.run.step,step)
    assert.equal(save.extra.trail,'eclipse')
    assert.throws(()=>command(save,'techniques','select:staff:0',now))
    assert.throws(()=>command(save,'evolution','socket:2:-1:0',now))
    if(step.startsWith('choice')){
      const fork=structuredClone(save)
      fork.run.step=step==='choice1'?'fork1':'fork2'
      fork.run.active.push(fork.run.choices[0])
      fork.run.choices=[]
      assert.throws(()=>slot.save(fork))
      chooseSigil(save,save.run.choices[0])
      continue
    }
    let g=makeDuel(save)
    assert.equal(g.clash,mode==='break')
    assert.equal(g.weaponId,'staff')
    assert.equal(g.technique.slot,1)
    assert.equal(g.technique.rank,3)
    assert.equal(g.technique.energy,0)
    assert.equal(g.finery.skin,1)
    assert.equal(g.finery.gems[2],0)
    assert.equal(g.finery.gems[3],2)
    assert.ok(g.eclipse)
    names.push(g.roomTitle)
    if(step==='tower'){
      const entry=structuredClone(save)
      for(let i=0;i<HZ;i++)g.step(controls(g))
      assert.equal(g.mode,'fight')
      returnToTown(save,g)
      slot.save(save)
      save=slot.load()
      assert.deepEqual(save,entry)
      g=makeDuel(save)
      assert.equal(g.technique.cooldown,0)
      assert.equal(g.technique.energy,0)
      assert.equal(g.health,entry.run.hp)
      assert.equal(g.time,0)
    }
    const count=fight(g)
    assert.ok(count.won,[g.roomTitle,mode,g.mode,'hp',g.health,'enemy',g.enemies[0].hp,'time',g.time].join(' '))
    skills+=count.skills
    chains+=count.chains
    finishers+=count.finishers
    finishRoom(save,g)
  }
  assert.deepEqual(names,eclipseBosses.map(b=>b.title))
  assert.ok(skills>0)
  assert.ok(chains>0)
  assert.ok(finishers>0)
  assert.equal(save.run.step,'won')
  assert.deepEqual(save.run.route,path)
  slot.save(save)
  save=slot.load()
  const elapsed=Math.ceil(save.run.seconds)
  bank(save,now)
  assert.equal(save.run,null)
  assert.equal(save.extra.trail,'standard')
  assert.deepEqual(save.extra.data.eclipse,{wins:1,best:elapsed,defeats:[1,1,1,1,1]})
  assert.throws(()=>bank(save,now))
  slot.save(save)
  assert.deepEqual(slot.load(),save)
  results.push({mode,skills,chains,finishers})
}
assert.equal(records.get(legacyKey),original)
assert.deepEqual(legacy.load(),old)
assert.equal(makeDuel(legacy.load()).technique,undefined)
assert.equal(makeDuel(legacy.load()).eclipse,undefined)
const transferred=previewSave(slot,original,true)
assert.deepEqual(transferred.run,old.run)
assert.deepEqual(transferred.extra,{...fresh,combat:'classic'})
assert.equal(records.get(legacyKey),original)
assert.deepEqual(freshV11().extra,fresh)
console.log('Saga: v11.11 and v11.12 migration, v10 isolation, gems, upgrades and 5-boss campaigns passed',results)

// Reproduce each practice encounter with only the starter weapon and no
// opening energy. These test combat logic without the campaign's loot.
function practice(index,id,breaking,style,skill,policy='full',precharged=false){
  const g=eclipsePractice(index,breaking,style)
  g.setWeapon(id)
  g.setTechnique(skill,1)
  // Only the separate practice benchmark mirrors play.ts preparePractice.
  // All full campaign runs and baseline inputs use the normal empty meter.
  if(precharged)g.technique.energy=100
  return fight(g,policy).won
}
for(let i=0;i<5;i++)assert.ok(practice(i,'sword',true,'blade',0),eclipseBosses[i].title)
if(process.argv.includes('--extended')){
  const policies={basic:0,skills:0,full:0}
  const wins=[0,0,0,0,0],practiceWins=[0,0,0,0,0]
  for(let i=0;i<5;i++)for(const id of weaponIds)for(const breaking of [false,true]){
    for(const style of ['blade','shift','focus'])for(let slot=0;slot<3;slot++){
      const won=Number(practice(i,id,breaking,style,slot))
      wins[i]+=won
      practiceWins[i]+=Number(practice(i,id,breaking,style,slot,'full',true))
      if(style==='blade'&&slot===0)policies.full+=won
    }
    for(const k of ['basic','skills'])policies[k]+=Number(practice(i,id,breaking,'blade',0,k))
  }
  console.log('Fixed zero-energy inputs, victories per boss /90:',wins)
  console.log('Precharged practice inputs, victories per boss /90:',practiceWins)
  console.log('Blade slot 1 victories /50: movement and J, skills without K/dash, full controls',policies)
}
