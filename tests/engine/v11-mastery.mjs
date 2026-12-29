import assert from 'node:assert/strict'
import {mastery as m} from '../../src/three/echo/mastery.ts'
import {freshProfile} from '../../src/three/echo/progression.ts'

const ctx={profile:freshProfile(),run:null,style:'blade',extra:{version:1,combat:'classic',trail:'standard',data:{}},now:0}
const state=m.fresh()
const route=['chapel','event','tower','puzzle','forge']
function reward(step,count,deep=false){
  const text=m.settle(state,{...ctx,run:{step,route:route.slice(0,count),deep}})
  assert.deepEqual(m.read(JSON.parse(JSON.stringify(state))),state)
  return text
}
function reject(command){
  const before=structuredClone({state,ctx})
  assert.throws(()=>m.act(state,ctx,command))
  assert.deepEqual({state,ctx},before)
}
const pages=['blade','shift','focus']
function learn(index){
  const page=pages[Math.floor(index/4)],row=m.panel(state,ctx,page).rows[index%4]
  const [action]=row.actions
  assert.equal(action.page,page)
  assert.ok(!action.disabled)
  assert.ok(m.act(state,ctx,action.command))
  assert.deepEqual(m.read(state),state)
  reject(action.command)
}

assert.deepEqual(m.boost(state,ctx),{power:0,guard:0,sync:0,heal:0})
assert.deepEqual(m.panel(state,ctx,'').rows.flatMap(r=>r.actions??[]).map(a=>a.page),pages)
assert.ok(m.panel(state,ctx,'blade').rows[0].actions[0].disabled)
assert.equal(reward('retreat',0),undefined)
assert.equal(reward('lost',0),undefined)
assert.equal(reward('fork1',1),undefined)
assert.equal(state.xp,0)
reject('reset')
reject('learn:0:0')
reward('lost',1)
assert.equal(state.xp,12)
assert.match(reward('retreat',1),/2 級/)
assert.equal(state.xp,24)
reject('learn:1:0')
learn(0)
reject('learn:0:1')
assert.equal(m.boost(state,ctx).power,.02)
assert.match(reward('won',5),/4 級，專精 \+2/)
assert.equal(state.xp,114)
assert.equal(reward('won',5,true).includes('+135'),true)
ctx.run={step:'chapel'}
assert.ok(m.panel(state,ctx,'blade').rows[0].actions[0].disabled)
reject('learn:0:1')
reject('reset')
ctx.run=null
for(let i=0;i<5;i++)reward('won',5,true)
assert.equal(state.xp,816)
assert.equal(reward('won',5),undefined)
assert.deepEqual(m.panel(state,ctx,'').rows[0].progress,[816,816])
learn(0)
reject('learn:3:0')
assert.ok(m.panel(state,ctx,'blade').rows[1].actions[0].confirm)
learn(1)
reject('learn:2:0')
reject('learn:3:0')
for(const i of [1,3,4,4,5,5,7,8,8])learn(i)
reject('learn:10:0')
reject('learn:-1:0')
reject('learn:100:0')
for(const style of pages){
  assert.deepEqual(m.boost(state,{...ctx,style}),{power:.1,sync:12,guard:.04,heal:2})
}

ctx.profile.gold=0
m.act(state,ctx,'reset')
assert.equal(ctx.profile.gold,0)
assert.equal(state.usedFreeReset,true)
assert.ok(state.ranks.every(r=>!r))
for(const i of [8,8,10,10,11])learn(i)
assert.deepEqual(m.boost(state,ctx),{power:0,guard:.06,sync:0,heal:8})
ctx.profile.gold=29
reject('reset')
ctx.profile.gold++
m.act(state,ctx,'reset')
assert.equal(ctx.profile.gold,0)
assert.equal(state.xp,816)
const copy=m.read(state)
copy.ranks[8]=1
assert.equal(state.ranks[8],0)

for(const patch of [{xp:817},{xp:-1},{xp:0},{xp:1.5},{xp:NaN},{usedFreeReset:1},
  {ranks:new Array(12)},{ranks:[]},{ranks:null},{future:1}]){
  assert.throws(()=>m.read({...state,...patch}))
}
for(const prefix of [[1.5],[3],[0,1],[2,1,1],[2,0,0,1],[2,2,0,2],[2,2,0,1,2,0,2,1,2,1]]){
  const bad=structuredClone(state)
  bad.ranks.splice(0,prefix.length,...prefix)
  assert.throws(()=>m.read(bad))
}

// Every legal branch permutation must stay within its share of the expansion cap.
const trees=[[0,0,0,0],[1,0,0,0],[2,0,0,0],[2,1,0,0],[2,2,0,0],[2,2,0,1],[2,0,1,0],[2,0,2,0],[2,0,2,1]]
let builds=0
for(const a of trees)for(const b of trees)for(const c of trees){
  const ranks=[...a,...b,...c]
  if(ranks.reduce((n,r)=>n+r,0)>12)continue
  const boost=m.boost(m.read({...state,ranks}),ctx)
  assert.ok(boost.power<=.12&&boost.guard<=.12&&boost.sync<=12&&boost.heal<=12)
  builds++
}
console.log('Mastery: XP, level cap, skill prerequisites, resets, save validation and',builds,'builds passed')
