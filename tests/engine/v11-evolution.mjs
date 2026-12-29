import assert from 'node:assert/strict'
import {begin,freshV11,makeDuel,readSave} from '../../src/three/echo/adventure.ts'
import {boosts,command,context} from '../../src/three/echo/campaign.ts'
import {Duel,emptyInput,STEP} from '../../src/three/echo/combat.ts'
import {evolution as e,evolutionLook,previewEvolution} from '../../src/three/echo/evolution.ts'
import {fittingSet} from '../../src/three/echo/gear.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'

function loadout(rank=1,affix){
  const s=freshV11()
  s.profile.gold=3000;s.profile.shards=30
  s.extra.data.gear={nextId:5,dust:100,items:fittingSet(rank,affix).reverse(),equipped:[1,2,3,4]}
  return readSave(s)
}
const state=s=>s.extra.data.evolution
const effect=s=>e.boost(state(s),context(s))
const look=s=>evolutionLook(s.extra.data)
const panel=(s,page='')=>e.panel(state(s),context(s),page)
function act(s,cmd){
  command(s,'evolution',cmd)
  assert.deepEqual(readSave(JSON.parse(JSON.stringify(s))),s)
}
function deny(s,cmd){
  const before=structuredClone(s)
  assert.throws(()=>command(s,'evolution',cmd),cmd)
  assert.deepEqual(s,before,'declined operation mutated state: '+cmd)
}
const stats=['power','guard','sync','heal']
const slots=[0,1,2,3]
const points=(i,n)=>i<2?n/100:n
const none={power:0,guard:0,sync:0,heal:0}

// Set bonuses derive from the worn pieces, not stored progress. Rank upgrades
// and reforge previews must not activate them before an actual transaction.
for(const i of slots){
  const s=loadout(1,i),key=stats[i]
  assert.deepEqual(effect(s),{...none,[key]:points(i,6)})
  assert.deepEqual([look(s).set,look(s).setAffix],[4,i])
  assert.equal(panel(s,'sets').rows[i].progress[0],4)
  const page=s.extra.data.craft
  const reforge='reforges:1:1:'+i+':'+((i+1)%4)+':'+page.reforges
  command(s,'craft',reforge)
  assert.deepEqual(effect(s),{...none,[key]:points(i,3)})
  assert.equal(look(s).set,2)
  command(s,'gear','remove:2')
  assert.equal(effect(s)[key],points(i,3))
  command(s,'gear','remove:3')
  assert.deepEqual(effect(s),none)
  assert.equal(look(s).set,0)
}
{
  const s=loadout(1,0)
  for(const i of s.extra.data.gear.items)if(i.slot>=2)i.affix=2
  assert.deepEqual(effect(s),{...none,power:.03,sync:3})
  assert.equal(look(s).setAffix,0)
}

// Unique socket occupancy survives switching, reforging, removal and salvage.
// Empty slots reserve a gem but grant no stats until a piece is worn again.
for(const slot of slots){
  const s=loadout(),key=stats[slot]
  if(slot)act(s,'buy:'+slot+':0')
  const initial=boosts(s)
  act(s,'socket:'+slot+':'+slot+':-1')
  assert.equal(effect(s)[key],points(slot,2))
  assert.equal(look(s).gems[slot],slot)
  deny(s,'socket:'+((slot+1)%4)+':'+slot+':-1')
  const id=slot+1
  command(s,'gear','remove:'+id)
  assert.equal(look(s).gems[slot],-1)
  assert.deepEqual(effect(s),none)
  command(s,'gear','equip:'+id)
  act(s,'socket:'+slot+':-1:'+slot)
  assert.deepEqual(boosts(s),initial)
  act(s,'socket:'+slot+':'+slot+':-1')
  command(s,'gear','remove:'+id)
  command(s,'gear','salvage:'+id)
  assert.deepEqual(effect(s),none)
  act(s,'socket:'+slot+':-1:'+slot)
  deny(s,'socket:'+slot+':'+slot+':-1')
  act(s,'socket:'+((slot+1)%4)+':'+slot+':-1')
  assert.equal(effect(s)[key],points(slot,2))
}
{
  const s=loadout(3,0)
  const {gold}=s.profile
  for(let n=1;n<4;n++)act(s,'buy:0:'+n)
  assert.equal(s.profile.gold,gold-75)
  deny(s,'buy:0:4')
  deny(s,'buy:0:1')
  for(const i of slots)act(s,'socket:'+i+':0:-1')
  assert.equal(effect(s).power,.14)
  assert.ok(Math.abs(boosts(s).power-.29)<1e-9)
  act(s,'buy:1:0')
  act(s,'socket:0:1:0')
  assert.equal(effect(s).guard,.02)
  assert.equal(effect(s).power,.12)
  act(s,'socket:0:0:1')
  // +15% gear, +6% sword, +14% requested. The practical gain is 9%.
  s.extra.data.arsenal.levels.sword=3
  assert.equal(boosts(s).power,.30)
  assert.match(panel(s,'stats').rows[0].tag,/\+9%/)
  assert.match(panel(s,'stats').rows[0].detail,/已達上限/)
  assert.match(panel(s).intro,/攻擊 \+9%/)
}

// All finishes are global purchases and per-weapon selections. Switching and
// reverting the look must never affect equipped type, skill or combat bonuses.
{
  const s=loadout()
  deny(s,'wear:sword:1')
  const {gold,shards}=s.profile
  for(const i of [1,2,3]){
    act(s,'unlock:'+i)
    deny(s,'unlock:'+i)
  }
  assert.deepEqual([s.profile.gold,s.profile.shards],[gold-170,shards-6])
  deny(s,'wear:staff:1')
  for(const id of weaponIds.slice(1))command(s,'arsenal','forge:'+id+':-1')
  const base=boosts(s)
  for(const [i,id] of weaponIds.entries()){
    const skin=i%3+1
    act(s,'wear:'+id+':'+skin)
    assert.equal(evolutionLook(s.extra.data,id).skin,skin)
    assert.equal(s.extra.data.arsenal.equipped,'sword')
    assert.deepEqual(boosts(s),base)
  }
  command(s,'arsenal','equip:staff')
  assert.equal(look(s).skin,2)
  act(s,'wear:staff:0')
  assert.equal(look(s).skin,0)
  assert.equal(evolutionLook(s.extra.data,'sword').skin,1)
  const before=structuredClone(s)
  for(const page of ['','sets','gems','legend','stats','skins',...slots.map(i=>'socket:'+i),...weaponIds.map(id=>'skin:'+id)]){
    const p=panel(s,page)
    assert.ok(p.title&&p.rows.length)
    for(const r of p.rows)if(r.art!==undefined)assert.ok(Number.isInteger(r.art)&&r.art>=0&&r.art<16)
  }
  assert.deepEqual(s,before)
  begin(s,false,412)
  deny(s,'wear:staff:3')
  deny(s,'socket:0:0:-1')
  assert.equal(makeDuel(s).weaponId,'staff')
}
assert.deepEqual(previewEvolution(1).gems,slots)
assert.deepEqual(previewEvolution(2,0).gems,[0,0,0,0])
assert.equal(previewEvolution(99).skin,0)

// True one-shot combat effects. The legendary hook must also preserve the
// independently advancing reef and eclipse AI.
for(const id of weaponIds)for(const combat of ['classic','break']){
  const s=loadout(3)
  s.extra.combat=combat
  s.extra.data.arsenal.levels[id]=0
  s.extra.data.arsenal.equipped=id
  begin(s,false,42)
  const g=makeDuel(s)
  g.step({...emptyInput(),attack:true})
  assert.equal(g.hero.combo,2,id+' '+combat+' must open with a third strike')
}
for(const mode of ['classic','break'])for(const trail of ['standard','reef','eclipse']){
  const s=loadout(3)
  s.profile.wins=1;s.extra.combat=mode
  begin(s,false,443,trail)
  const g=makeDuel(s)
  assert.deepEqual(g.finery.legendary,[true,true,true,true])
  assert.equal(g.riposte,true)
  g.step({...emptyInput(),dash:true})
  assert.equal(g.dashCD,0)
  g.health=85;g.echoes=1;g.dashCD=.5
  g.onEnemyTick(STEP)
  assert.deepEqual([g.health,g.slowTicks,g.dashCD],[93,90,.5])
  g.health=60;g.slowTicks=0;g.echoes++
  g.onEnemyTick(STEP)
  assert.deepEqual([g.health,g.slowTicks],[60,0])
}
{
  const s=loadout(3),g=new Duel()
  let external=0
  g.onEnemyTick=()=>external++
  e.setup(state(s),context(s),g)
  g.health=0;g.onEnemyTick(STEP)
  assert.deepEqual([external,g.health],[1,0])
  const puzzle=new Duel()
  puzzle.field={kind:'puzzle'}
  e.setup(state(s),context(s),puzzle)
  assert.ok(!puzzle.riposte&&!puzzle.onEnemyTick)
}

const blank=e.fresh()
{
  const legacy=loadout(2)
  legacy.extra.version=1
  for(const key of ['techniques','eclipse','evolution'])delete legacy.extra.data[key]
  const updated=readSave(legacy)
  assert.deepEqual(updated.extra.data.evolution,blank)
  assert.deepEqual(updated.extra.data.gear,legacy.extra.data.gear)
  assert.deepEqual(effect(updated),none)
  delete updated.extra.data.evolution
  assert.throws(()=>readSave(updated),'a damaged current save must not silently restore missing gems')
}
for(const patch of [
  {gems:[0,0,-1,-1]},{gems:[2,-1,-1,-1]},{gems:[-1,-1,4,-1]},
  {owned:[0,0,0,0]},{owned:[1,5,0,0]},{owned:[1,0,0,-1]},{owned:[]},
  {skins:{...blank.skins,sword:1}},{skins:{}},{unlocked:[false,true,true,true]},
  {unlocked:[true,1,false,false]},{unexpected:0},
])assert.throws(()=>e.read({...blank,...patch}))
{
  const s=freshV11()
  s.profile.gold=24;s.profile.shards=0
  deny(s,'buy:2:0')
  deny(s,'unlock:1')
  deny(s,'socket:0:0:-1')
  deny(s,'wear:__proto__:1')
  state(s).unlocked[1]=true
  state(s).skins.twins=1
  assert.throws(()=>readSave(s))
}
console.log('Evolution: sets, capped stats, sockets, salvage, 5 weapon looks, legendary triggers and save integrity passed')
