import assert from 'node:assert/strict'
import {bestiary as book} from '../../src/three/echo/bestiary.ts'
import {Duel,enemy} from '../../src/three/echo/combat.ts'
import {Field} from '../../src/three/echo/field.ts'
import {freshProfile,readProfile} from '../../src/three/echo/progression.ts'

const seed=101
const state=book.fresh()
const ctx={
  profile:freshProfile(),style:'blade',run:null,now:0,
  extra:{version:1,combat:'classic',trail:'standard',data:{bestiary:state}},
}
const panel=(page='')=>book.panel(state,ctx,page)
function rejected(command){
  const before=structuredClone(ctx)
  assert.throws(()=>book.act(state,ctx,command))
  assert.deepEqual(ctx,before)
}
function room(kind='chapel',wave=0){
  const g=new Duel(seed,'blade')
  g.wave=wave
  g.encounter()
  g.field=new Field(kind,seed)
  g.mode='fight'
  return g
}
function clear(g){
  for(const m of g.enemies)g.wound(m,m.hp,0)
  g.exploring=true
  assert(g.leaveRoom())
  book.cleared(state,ctx,g)
}
assert.equal(panel().rows.length,8)
assert(panel().rows.every(r=>r.tag==='未遭遇'))
assert.equal(panel().actions[0].page,'awards')
rejected('claim:scout')
rejected('claim:__proto__')
ctx.run={seed}

// A live encounter, a replay from another seed, and a puzzle grant nothing.
const first=room()
book.cleared(state,ctx,first)
ctx.run.seed++
clear(room())
ctx.run.seed--
clear(room('puzzle',1))
assert.deepEqual(state,book.fresh())

// A loss reveals actual enemies and distinguishes kills from sightings.
first.wound(first.enemies[1],100,0)
first.counters=9
first.mode='lost'
book.cleared(state,ctx,first)
assert.equal(state.encounters.hound,2)
assert.equal(state.encounters.warden,1)
assert.equal(state.encounters.archer,1)
assert.equal(state.best.counters,0)
assert(panel().rows.some(r=>r.title==='弓手'&&r.tag==='已目擊'&&r.detail.includes('石柱')))
const g=room()
g.counters=1
clear(g)
assert.equal(g.mode,'choice')
const old=book.read(state)
book.cleared(state,ctx,g)
book.cleared(state,ctx,first)
assert.deepEqual(state,old)
assert.equal(state.best.counters,1)
assert.equal(state.encounters.warden,2)
assert(panel('awards').rows[0].actions[0].disabled)
rejected('claim:scout')
ctx.run=null
const claim=panel('awards').rows[0].actions[0]
assert.equal(claim.page,'awards')
assert(!claim.disabled)
book.act(state,ctx,claim.command)
assert.equal(ctx.profile.gold,65)
assert.equal(ctx.profile.shards,2)
rejected(claim.command)
rejected('claim:guard')
assert.equal(panel('awards').rows[0].tag,'已領取')

// The elite and the frost boss share rigs but have separate discoveries.
ctx.run={seed}
const hallway=room('tower',1)
Object.assign(hallway,{counters:2,pincers:1,executions:1,breaks:2})
clear(hallway)
const elite=room('elite',1)
elite.enemies=[{...enemy('warden',0,0),elite:true}]
clear(elite)
clear(room('forge',2))
assert.equal(state.encounters.elite,2)
assert.equal(state.encounters.astron,2)
assert.equal(state.encounters.tide,0)
ctx.run=null
rejected('claim:atlas')
ctx.run={seed}
ctx.extra.trail='reef'
clear(room('forge',2))
ctx.run=null
assert(panel().rows.every(r=>r.tag==='已擊倒'))
const gold=ctx.profile.gold
ctx.profile.gold=Number.MAX_SAFE_INTEGER
rejected('claim:atlas')
ctx.profile.gold=gold
for(const row of panel('awards').rows){
  if(row.tag==='已領取')continue
  const command=row.actions[0].command
  book.act(state,ctx,command)
  rejected(command)
}
assert.equal(state.claimed.length,6)
assert.deepEqual(readProfile(ctx.profile),ctx.profile)
assert.deepEqual(book.read(JSON.parse(JSON.stringify(state))),state)
const copy=book.read(state)
copy.claimed.length=0
copy.best.counters=0
copy.encounters.warden=0
assert.equal(state.claimed.length,6)
assert.equal(state.best.counters,2)
assert.equal(state.encounters.warden,2)
for(const mutate of [
  s=>s.claimed.push('scout'),s=>s.claimed=['unknown'],s=>s.claimed=[,'scout'],
  s=>s.encounters.tide=1,s=>s.encounters.hound=3,s=>s.encounters.fake=0,
  s=>delete s.encounters.warden,s=>s.best.breaks=0,s=>s.best.pincers=1.5,
  s=>s.best.counters=-1,s=>s.best.executions=Infinity,s=>s.extra=true,
]){
  const bad=structuredClone(state)
  mutate(bad)
  assert.throws(()=>book.read(bad))
}
assert.throws(()=>book.read(null))
console.log('v11.8 bestiary: discoveries, battle records, elite and tide variants, claims and save validation passed')
