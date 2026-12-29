import assert from 'node:assert/strict'
import {bank,begin,chooseSigil,decide,finishRoom,freshSave,freshV11,makeDuel,readSave,redraw,retreat} from '../../src/three/echo/adventure.ts'
import {boosts,canEnter,command,context,features} from '../../src/three/echo/campaign.ts'
import {gameVault,previewSave} from '../../src/three/echo/saves.ts'
import {journeyKey,legacyKey} from '../../src/three/echo/vault.ts'
import {guide} from '../../src/three/echo/guide.ts'

const now=Date.UTC(2026,11,29,10)
const rows=new Map()
const storage={
  getItem:key=>rows.get(key)??null,
  setItem:(key,value)=>rows.set(key,value)
}
const old=gameVault(false,storage),slot=gameVault(true,storage)
assert.equal(old.load(),null)
assert.equal(slot.load(),null)

// Exercise the normal room transition rather than editing routes or rewards.
// Win/loss inputs themselves are covered by v11-combat and v11-reef-play.
function clear(save){
  const g=makeDuel(save)
  g.kills=g.enemies.length
  for(const e of g.enemies)e.hp=0
  g.time=12
  g.mode='fight'
  g.exploring=true
  assert.equal(g.leaveRoom(),true)
  finishRoom(save,g)
}
const legacy=freshSave()
begin(legacy,false,83)
clear(legacy)
redraw(legacy)
old.save(legacy)
const original=rows.get(legacyKey)
assert.equal(slot.load(),null)
const imported=previewSave(slot,original,true)
assert.deepEqual(imported.run,legacy.run)
assert.equal(imported.extra.combat,'classic')
assert.equal(rows.has(journeyKey),false)
assert.throws(()=>slot.parseText(original))
assert.throws(()=>old.parseText(slot.exportText(imported)))
assert.throws(()=>command(imported,'guide','break'))
chooseSigil(imported,imported.run.choices[1])
decide(imported,0)
assert.equal(makeDuel(imported).clash,false)
clear(imported)
retreat(imported)
bank(imported,now)
slot.save(imported)
assert.deepEqual(slot.load(),imported)
assert.equal(rows.get(legacyKey),original)
assert.deepEqual(old.load(),legacy)

// Stale writes, malformed backups, unknown modules and an invalid cross-mode
// checkpoint must not overwrite either slot.
const stale=gameVault(true,storage)
stale.load()
let s=freshV11()
slot.save(s)
assert.throws(()=>stale.save(imported))
assert.throws(()=>slot.save(legacy))
assert.throws(()=>old.save(s))
assert.throws(()=>previewSave(slot,original.replace('"gold":50','"gold":800'),true))
for(const spoil of [
  x=>x.trail='reef', x=>x.combat='wrong', x=>delete x.data.gear,
  x=>x.data.surprise={}, x=>x.data.mastery.xp=-1, x=>x.data.gear.items.push({}),
]){
  const bad=structuredClone(s)
  spoil(bad.extra)
  assert.throws(()=>slot.save(bad))
  assert.deepEqual(slot.load(),s)
}
assert.equal(s.extra.combat,'break')
assert.equal(canEnter(s,'reef'),false)
assert.throws(()=>begin(s,false,1,'spire',now))
assert.throws(()=>begin(s,false,1,'reef',now))
assert.ok(guide(s,'learn').rows.length)
const contract=s.extra.data.contracts
const board=features.find(f=>f.id==='contracts')
command(s,'contracts',board.panel(contract,context(s,now),'').rows[0].actions[0].command,now)

function complete(trail,deep,seed){
  begin(s,deep,seed,trail,now)
  for(let i=0;i<9;i++){
    slot.save(s)
    s=slot.load()
    const run=s.run
    assert.equal(s.extra.trail,trail)
    assert.throws(()=>command(s,'guide','classic'))
    if(run.step.startsWith('choice')){
      if(!run.redrawn)redraw(s)
      s=readSave(s)
      chooseSigil(s,s.run.choices[0])
    }else if(run.step.startsWith('fork'))decide(s,0)
    else clear(s)
  }
  assert.equal(s.run.step,'won')
  const count=s.extra.data.gear.items.length
  slot.save(s)
  s=slot.load()
  assert.ok(bank(s,now).length)
  assert.equal(s.extra.data.gear.items.length,count+4)
  assert.equal(s.extra.trail,'standard')
  assert.equal(s.extra.data.journal.recent[0].target,deep?'deep':trail)
  assert.throws(()=>bank(s,now))
  slot.save(s)
  s=slot.load()
}
complete('standard',false,222)
assert.ok(canEnter(s,'reef'))
assert.ok(!canEnter(s,'spire'))
const inventory=s.extra.data.gear
command(s,'gear','equip:'+inventory.items[0].id)
command(s,'gear','salvage:'+inventory.items[1].id)
command(s,'mastery','learn:0:0')
assert.ok(boosts(s).power>=.02)
command(s,'story','shield')
command(s,'guide','classic')
complete('standard',true,223)
assert.ok(canEnter(s,'spire'))
command(s,'guide','break')
complete('reef',false,224)
complete('spire',false,225)
assert.equal(s.extra.data.reef.wins,1)
assert.equal(s.extra.data.spire.cleared,1)
assert.equal(s.extra.data.journal.recent.length,4)
assert.equal(s.profile.deepWins,1)
const copy=structuredClone(s)
for(const f of features){
  const panel=f.panel(s.extra.data[f.id],context(s,now),'')
  assert.ok(panel.title&&Array.isArray(panel.rows))
}
assert.ok(guide(s,'').rows.length)
assert.deepEqual(s,copy,'viewing the handbook must not change the save')
assert.deepEqual(previewSave(slot,slot.exportText(s),true),s)
assert.equal(rows.get(legacyKey),original)
console.log('v11 integration: two isolated slots, explicit checkpoint migration, four routes, rewards, panels and backup passed')
