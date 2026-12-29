import assert from 'node:assert/strict'
import {
  bank,begin,chooseSigil,decide,freshSave,freshV11,makeDuel,retreat,returnToTown
} from '../../src/three/echo/adventure.ts'
import {command} from '../../src/three/echo/campaign.ts'
import {bonuses} from '../../src/three/echo/progression.ts'
import {gameVault,previewSave} from '../../src/three/echo/saves.ts'
import {journeyKey,legacyKey} from '../../src/three/echo/vault.ts'
import {dist,emptyInput,HZ} from '../../src/three/echo/combat.ts'
import {Clash} from '../../src/three/echo/clash.ts'
import {route} from '../../src/three/echo/courts.ts'

import {previous} from './fixtures/armory.mjs'

const now=Date.UTC(2026,11,30)
const original=JSON.stringify(previous)
const records=new Map([[journeyKey,original]])
const storage={
  getItem:key=>records.get(key)??null,
  setItem:(key,value)=>records.set(key,value)
}
const old=gameVault(false,storage)
const legacy=freshSave()
begin(legacy,false,17)
old.save(legacy)
const untouched=records.get(legacyKey)
const slot=gameVault(true,storage)
const s=slot.load()
assert.deepEqual(previewSave(slot,original,true),s)
assert.equal(records.get(journeyKey),original)
assert.throws(()=>old.parseText(original))
const {arsenal,techniques,evolution,eclipse,...rest}=s.extra.data
const initial={equipped:'sword',levels:{sword:0,twins:-1,greatsword:-1,spear:-1,staff:-1},dropSeeds:[]}
assert.deepEqual(arsenal,initial)
assert.equal(s.extra.version,2)
for(const [id,value] of Object.entries({techniques,evolution,eclipse})){
  assert.deepEqual(value,freshV11().extra.data[id])
}
assert.deepEqual({...s,extra:{...s.extra,version:1,data:rest}},previous.data)
assert.equal(s.extra.combat,'break')
assert.equal(s.run.step,'choice1')
assert.ok(s.run.redrawn)
assert.throws(()=>command(s,'arsenal','forge:twins:-1',now))

// Only a missing arsenal is eligible for migration. Reject partial records
// before replacing the old slot or modifying an unrelated v10 expedition.
for(const spoil of [
  x=>{delete x.arsenal;delete x.gear},
  x=>{delete x.arsenal;x.unknown={}},
  x=>{x.arsenal=null},
  x=>{x.arsenal=undefined},
  x=>{x.arsenal.equipped='twins'},
  x=>{x.arsenal.levels.sword=99},
]){
  const bad=structuredClone(s)
  spoil(bad.extra.data)
  assert.throws(()=>slot.save(bad))
  assert.equal(records.get(journeyKey),original)
}
slot.save(s)
assert.equal(JSON.parse(records.get(journeyKey)).revision,previous.revision+1)
assert.deepEqual(slot.load(),s)
chooseSigil(s,s.run.choices[0])
decide(s,0)
const first=makeDuel(s)
assert.equal(first.weaponId,'sword')
assert.equal(first.weapon,1)
assert.deepEqual(first.outfit.map(i=>i.id),[1])
returnToTown(s,first)
retreat(s)
bank(s,now)
assert.equal(s.run,null)
assert.equal(s.extra.data.gear.equipped[2],1)

// This old seed drops a staff at settlement. Forge another type, keep the
// original smithy rank, and distinguish acquiring from equipping a weapon.
assert.equal(s.extra.data.arsenal.levels.staff,0)
assert.equal(s.extra.data.arsenal.equipped,'sword')
const arm=action=>command(s,'arsenal',action,now)
const funds=()=>[s.profile.gold,s.profile.shards]
const [gold,shards]=funds()
assert.throws(()=>arm('equip:twins'))
arm('forge:twins:-1')
assert.equal(s.extra.data.arsenal.equipped,'sword')
assert.deepEqual(funds(),[gold-40,shards-1])
arm('equip:twins')
arm('forge:twins:0')
assert.throws(()=>arm('forge:twins:0'))
assert.deepEqual(funds(),[gold-90,shards-2])
assert.equal(s.profile.weapon,1)
assert.equal(s.extra.data.arsenal.levels.twins,1)
arm('equip:staff')
assert.equal(s.extra.data.arsenal.levels.staff,0)
slot.save(s)
const ready=slot.exportText(s)

// Exercise actual inputs in the chapel, without granting kills or forcing
// the room to clear. C must work both with and without the break rules.
function engage(g){
  for(let i=0;i<5*HZ&&g.damageDealt===0;i++){
    const nearest=g.enemies.slice().sort((a,b)=>dist(g.hero,a)-dist(g.hero,b))[0]
    const k=emptyInput()
    if(dist(g.hero,nearest)>2){
      const goal=route(g.court,g.hero,nearest),d=dist(g.hero,goal)||1
      k.x=(goal.x-g.hero.x)/d;k.z=(goal.z-g.hero.z)/d
    }else if(!g.weaponArt.cooldown)k.weaponSkill=true
    g.step(k)
  }
  assert.equal(g.mode,'fight')
  assert.ok(g.weaponArt.cooldown>0)
  assert.equal(g.astral.cooldown,0)
  assert.ok(g.damageDealt>0)
}

for(const mode of ['classic','break']){
  const campaign=previewSave(slot,ready,true)
  command(campaign,'guide',mode,now)
  command(campaign,'arsenal','equip:twins',now)
  begin(campaign,false,123,'standard',now)
  const before=structuredClone(campaign)
  assert.throws(()=>command(campaign,'arsenal','equip:staff',now))
  assert.throws(()=>command(campaign,'arsenal','forge:twins:1',now))
  assert.deepEqual(campaign,before)
  const g=makeDuel(campaign)
  assert.equal(g.clash,mode==='break')
  assert.equal(g.weaponId,'twins')
  assert.equal(g.hero.weapon,'twins')
  assert.equal(g.weaponArt.id,'twins')
  assert.equal(g.weapon,1)
  assert.ok(Math.abs(g.power-bonuses(campaign.profile).power-.02)<1e-9)
  engage(g)
  g.setWeapon('staff')
  assert.equal(g.weaponId,'twins')
  returnToTown(campaign,g)
  slot.save(campaign)
  const retry=slot.load()
  assert.deepEqual(retry,before)
  const room=makeDuel(retry)
  assert.equal(room.weaponId,'twins')
  assert.equal(room.weaponArt.cooldown,0)
  assert.equal(room.weaponArt.effect,null)
  assert.equal(room.damageDealt,0)
  assert.equal(room.power,g.power)
  engage(room)
  returnToTown(retry,room)
  retreat(retry)
  bank(retry,now)
  assert.deepEqual(retry.extra.data.arsenal,before.extra.data.arsenal)
  command(retry,'arsenal','equip:staff',now)
  begin(retry,false,321,'standard',now)
  const staff=makeDuel(retry)
  assert.equal(staff.weaponId,'staff')
  assert.equal(staff.power,bonuses(retry.profile).power)
}

// Spend the remaining expedition gold on a copy of the export. Every type
// must still be usable when the next fight is built from a reloaded save.
const collection=slot.parseText(ready)
command(collection,'arsenal','forge:greatsword:-1',now)
command(collection,'arsenal','forge:spear:-1',now)
for(const id of ['sword','twins','greatsword','spear','staff']){
  if(id!==collection.extra.data.arsenal.equipped)command(collection,'arsenal','equip:'+id,now)
  const run=slot.parseText(slot.exportText(collection))
  begin(run,false,248,'standard',now)
  const g=makeDuel(run)
  assert.equal(g.weaponId,id)
  assert.equal(g.weaponArt.id,id)
  engage(g)
}
assert.equal(slot.parseText(ready).extra.data.arsenal.levels.spear,-1)

// Old modes and new characters must not inherit any loadout from this slot.
assert.equal(records.get(legacyKey),untouched)
assert.deepEqual(old.load(),legacy)
for(const g of [makeDuel(old.load()),new Clash()]){
  assert.equal(g.weaponId,undefined)
  assert.equal(g.weaponArt,undefined)
}
const transferred=previewSave(slot,untouched,true)
assert.equal(transferred.extra.combat,'classic')
assert.equal(makeDuel(transferred).weaponId,'sword')
assert.deepEqual(freshV11().extra.data.arsenal,initial)
console.log('v11.12 armory flow passed: v11.11 vault migration, gear and rank preservation, forging, combat, resume and v10 isolation')
