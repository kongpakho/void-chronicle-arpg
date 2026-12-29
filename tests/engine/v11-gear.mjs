import assert from 'node:assert/strict'
import {gear,itemBoost,itemName,describeBoost,slotNames,rarityNames} from '../../src/three/echo/gear.ts'

const route=['chapel','skirmish','tower','elite','forge']
const home={run:null,extra:{trail:'standard'}}
const context=(seed,step='won',rooms=route,deep=false,trail='standard')=>({
  run:{seed,step,route:rooms,deep},extra:{trail},now:0
})
const preview=(g,page='',ctx=home)=>gear.panel(g,ctx,page)
const roundTrip=g=>assert.deepEqual(gear.read(JSON.parse(JSON.stringify(g))),g)
const refuse=(g,cmd,ctx=home)=>{
  const before=structuredClone(g)
  assert.throws(()=>gear.act(g,ctx,cmd))
  assert.deepEqual(g,before)
}
const turnIn=ctx=>{
  const g=gear.fresh()
  gear.settle(g,ctx)
  roundTrip(g)
  return g
}

// Starting a room, killing a few enemies or deciding to leave at the
// first checkpoint never creates loot without a cleared fight.
assert.deepEqual(turnIn(home),gear.fresh())
for(const step of ['lost','retreat']){
  assert.deepEqual(turnIn(context(14,step,[])),gear.fresh())
  assert.equal(turnIn(context(14,step,['chapel'])).items.length,1)
}
assert.deepEqual(turnIn(context(14,'fork1',['chapel'])),gear.fresh())
assert.equal(turnIn(context(1,'won',['chapel','event','tower','puzzle','forge'])).items.length,3)
assert.equal(turnIn(context(2,'retreat',route.slice(0,4))).items.length,3)

// No wall-clock randomness, no duplicate slots, distinct drop pools and
// at least one premium piece for the boss, whatever the input seed.
const tiers=new Set(),affixes=new Set()
for(const seed of [...Array(256).keys(),0xffffffff]){
  const g=turnIn(context(seed))
  assert.deepEqual(g,turnIn({...context(seed),now:Date.now()}))
  assert.equal(g.items.length,4)
  assert.equal(new Set(g.items.map(i=>i.slot)).size,4)
  assert.ok(g.items[0].rarity>=1)
  assert.ok(turnIn(context(seed,'won',route,true)).items[0].rarity>=2)
  assert.ok(turnIn(context(seed,'won',route,false,'spire')).items[0].rarity>=2)
  for(const item of g.items){
    tiers.add(item.rarity);affixes.add(item.affix)
    assert.ok(itemName(item).includes(slotNames[item.slot]))
  }
}
assert.equal(tiers.size,4)
assert.equal(affixes.size,4)

const g=turnIn(context(0))
const initial=gear.boost(g,home)
assert.deepEqual(initial,{power:0,guard:0,sync:0,heal:0})
const page=preview(g).actions.find(a=>a.label==='全部裝備').page
const [equip,salvage]=preview(g,page).rows[0].actions
assert.ok(salvage.confirm)
assert.ok(preview(g,page,context(1)).rows.every(r=>r.actions.every(a=>a.disabled)))
refuse(g,equip.command,context(0))
refuse(g,salvage.command,context(0))
gear.act(g,home,equip.command)
const first=g.items.find(i=>equip.command==='equip:'+i.id)
assert.equal(g.equipped[first.slot],first.id)
assert.deepEqual(gear.boost(g,home),itemBoost(first))
assert.ok(preview(g).rows[first.slot].tag===rarityNames[first.rarity])
refuse(g,equip.command)
refuse(g,salvage.command)
const remove=preview(g,page).rows[0].actions[0]
refuse(g,remove.command,context(1))
gear.act(g,home,remove.command)
assert.deepEqual(gear.boost(g,home),initial)
refuse(g,remove.command)
gear.act(g,home,salvage.command)
assert.equal(g.dust,2**first.rarity)
assert.ok(!g.items.some(i=>i.id===first.id))
for(const command of [salvage.command,'remove:0','equip:02','equip:-1','equip:1.5','invalid','salvage:9999'])
  refuse(g,command)
roundTrip(g)

// Switching equipment in one slot does not affect the other slots.
const full=gear.fresh()
for(let n=0;n<6;n++)gear.settle(full,context(n))
assert.equal(full.items.length,24)
const alternatives=full.items.filter(i=>i.slot===0)
const other=full.items.find(i=>i.slot===2)
for(const item of [other,alternatives[0],alternatives[1]])gear.act(full,home,'equip:'+item.id)
assert.deepEqual(full.equipped,[alternatives[1].id,0,other.id,0])
const snapshot=structuredClone(full)
const overflow=turnIn(context(7))
gear.settle(full,context(7))
assert.deepEqual(full,{...snapshot,dust:overflow.items.reduce((total,i)=>total+2**i.rarity,0)})
const seen=new Set()
let current=page
while(current){
  const view=preview(full,current)
  for(const row of view.rows){
    const id=row.actions[0].command.split(':')[1]
    assert.ok(!seen.has(id));seen.add(id)
  }
  current=view.actions.find(a=>a.label==='下一頁')?.page
}
assert.equal(seen.size,24)
gear.act(full,home,'salvage:'+alternatives[0].id)
gear.settle(full,context(7))
assert.equal(full.items.at(-1).rarity,overflow.items[0].rarity)
assert.equal(full.items.at(-1).id,25)
roundTrip(full)

const stats=['power','guard','sync','heal']
for(let index=0;index<4;index++){
  const max=gear.fresh()
  for(let slot=0;slot<4;slot++){
    max.items.push({id:max.nextId++,slot,rarity:3,temper:3,affix:index})
    max.equipped[slot]=slot+1
  }
  roundTrip(max)
  const b=gear.boost(max,home)
  assert.equal(b[stats[index]],index<2?.15:15)
  assert.ok(!describeBoost(b).includes('undefined'))
}

const isolated=gear.read(full)
isolated.items[0].temper=1
assert.equal(full.items[0].temper,0)
for(const corrupt of [
  x=>{x.equipped[0]=x.equipped[2]},x=>{x.equipped[1]=9999},x=>x.equipped.pop(),
  x=>{x.items[1].id=x.items[0].id},x=>{x.nextId=x.items.at(-1).id},
  x=>x.items.push({...x.items[0],id:x.nextId++}),x=>{x.items[0].temper=4},
  x=>{x.items[0].slot=-1},x=>{x.items[0].affix=1.5},x=>{x.items[0].rarity=NaN},
  x=>{x.items[0].power=500},x=>{x.dust=-1},x=>{x.dust=1e9},x=>{x.unknown=[]}
]){
  const invalid=structuredClone(full)
  corrupt(invalid)
  assert.throws(()=>gear.read(invalid))
}
console.log('Gear: seeded loot, route gates, rarity floors, loadouts, salvage, capacity and save validation passed')
