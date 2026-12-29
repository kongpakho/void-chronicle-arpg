import assert from 'node:assert/strict'
import {contracts as c} from '../../src/three/echo/contracts.ts'
import {emptyReward, freshProfile} from '../../src/three/echo/progression.ts'

const DAY=86_400_000
const midnight=Date.parse('2026-12-30T00:00:00+08:00')
function session(now=midnight){
  const state=c.fresh()
  const ctx={profile:freshProfile(),style:'shift',extra:{version:1,combat:'classic',trail:'standard',data:{}},now,run:null}
  function snapshot(){
    const before=structuredClone({state,ctx})
    const panel=c.panel(state,ctx,'')
    assert.deepEqual({state,ctx},before)
    return panel
  }
  function act(command){
    const result=c.act(state,ctx,command)
    assert.deepEqual(c.read(JSON.parse(JSON.stringify(state))),state)
    return result
  }
  function deny(command){
    const before=structuredClone({state,ctx})
    assert.throws(()=>act(command))
    assert.deepEqual({state,ctx},before)
  }
  function enter(){
    ctx.run={step:'chapel',route:[],reward:emptyReward(),counters:0,pincers:0,executions:0,echoes:0}
    c.enter(state,ctx)
  }
  function finish(overrides={}){
    Object.assign(ctx.run,{step:'retreat',route:['chapel']},overrides)
    const result=c.settle(state,ctx)
    ctx.run=null
    assert.deepEqual(c.read(state),state)
    return result
  }
  return {state,ctx,snapshot,act,deny,enter,finish}
}
const command=(row)=>row.actions[0].command
const sign=(s,slot=0)=>s.act(command(s.snapshot().rows[slot]))
const full={step:'won',route:['chapel','skirmish','tower','elite','forge'],reward:{
  ...emptyReward(),kills:12,syncs:5,wins:1,elites:1,chests:1,
},counters:2,pincers:1,executions:1,echoes:3}

// Every objective must be reachable, including the two-run targets. Test both
// choices of rotation, transaction guards, rewards and the lack of a second claim.
const seen=new Set()
for(let day=0;day<5;day++)for(const swap of [false,true])for(let slot=0;slot<3;slot++){
  const s=session(midnight+DAY*day)
  const original=s.snapshot()
  if(swap){
    s.act(command(original))
    s.deny(command(original))
    s.deny(command(original.rows[slot]))
    s.deny(command(s.snapshot()))
    for(const row of s.snapshot().rows)assert.ok(!original.rows.some(t=>t.title===row.title))
  }
  const offered=s.snapshot()
  assert.equal(offered.rows.length,3)
  const row=offered.rows[slot]
  seen.add(row.title)
  s.enter()
  s.deny(command(row))
  s.finish()
  s.act(command(row))
  s.deny(command(offered))
  for(const other of offered.rows)s.deny(command(other))
  s.deny('claim-'+s.state.day+'-'+Number(swap))
  s.enter()
  s.finish({route:[],reward:full.reward,echoes:99,counters:99,executions:99,pincers:99})
  assert.equal(s.state.progress,0,'empty retreats never contribute')
  const win=row.title==='星盤校準'?{...full,route:['chapel','skirmish','tower','puzzle','forge'],
    reward:{...full.reward,elites:0,puzzles:1}}:full
  s.enter()
  s.finish(win)
  if(s.snapshot().rows[0].tag==='進行中'){
    assert.deepEqual(s.snapshot().rows[0].progress,[1,2])
    s.enter()
    s.finish(win)
  }
  const completed=s.snapshot().rows[0]
  assert.equal(completed.tag,'可領賞')
  assert.equal(completed.progress[0],completed.progress[1])
  const claim=command(completed)
  s.enter()
  s.deny(claim)
  s.finish(win)
  const {gold,shards}=s.ctx.profile
  s.act(claim)
  assert.equal(s.ctx.profile.gold-gold,[20,30,40][slot])
  assert.equal(s.ctx.profile.shards-shards,[1,1,2][slot])
  assert.equal(s.snapshot().rows[0].tag,'已領賞')
  s.deny(claim)
  s.ctx.now-=DAY
  s.enter()
  s.finish(win)
  s.deny(claim)
  assert.equal(s.snapshot().rows[0].tag,'已領賞')
  s.ctx.now+=2*DAY
  s.deny(claim)
  assert.equal(s.snapshot().rows.length,3)
}
assert.equal(seen.size,12)

// UTC+8 refresh and stale menu commands.
{
  const s=session(midnight-1)
  const prior=s.snapshot()
  assert.match(prior.title,/2026-12-29/)
  s.ctx.now++
  assert.match(s.snapshot().title,/2026-12-30/)
  s.deny(command(prior.rows[1]))
  s.deny(command(prior))
  sign(s)
  s.ctx.now+=DAY
  s.enter()
  s.finish(full)
  assert.equal(s.snapshot().rows.length,3,'expired, unsigned today')
}

// Retain a contract during a suspended run. Credit the departure day, even
// across midnight. An unclaimed reward stays available until collection.
{
  const s=session(midnight-1)
  sign(s)
  s.enter()
  s.ctx.now++
  assert.match(s.snapshot().title,/2026-12-29/)
  assert.match(s.finish({...full,step:'lost',route:['chapel']}),/已達標/)
  const claim=command(s.snapshot().rows[0])
  s.ctx.now+=DAY
  s.enter()
  s.finish({route:[]})
  assert.match(s.snapshot().title,/2026-12-29/)
  s.act(claim)
  s.deny(claim)
  assert.match(s.snapshot().title,/2026-12-31/)
  sign(s)
  s.enter()
  s.ctx.now+=DAY
  assert.match(s.finish({route:[]}),/未達標/)
  assert.equal(s.snapshot().rows.length,3)
}
{
  const s=session()
  sign(s)
  s.enter()
  s.finish(full)
  const claim=command(s.snapshot().rows[0])
  s.ctx.profile.shards=Number.MAX_SAFE_INTEGER
  s.deny(claim)
  assert.equal(s.state.claimed,false)
  assert.equal(s.ctx.profile.gold,50,'overflow must not even partially grant gold')
}

const fresh=c.fresh()
assert.notEqual(c.read(fresh),fresh)
for(const bad of [null,[],{},false,{...fresh,extra:0},{...fresh,day:Infinity},{...fresh,day:-2},
  {...fresh,swapped:true},{...fresh,slot:0},{...fresh,claimed:true},{...fresh,progress:1},
  {...fresh,day:5,claimed:true,slot:1},{...fresh,day:5,slot:3},{...fresh,day:5,slot:1.5},
  {...fresh,day:5,slot:1,progress:99},{...fresh,day:5,slot:1,progress:-1},
  {...fresh,swapped:'false'},{...fresh,claimed:0}])assert.throws(()=>c.read(bad))
console.log('v11.7 contracts passed: 12 jobs, rerolls, one-time payouts, UTC+8 rollover, offline clock and save validation')
