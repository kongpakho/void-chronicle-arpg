import assert from 'node:assert/strict'
import {Duel} from '../../src/three/echo/combat.ts'
import {Field} from '../../src/three/echo/field.ts'
import {journal} from '../../src/three/echo/journal.ts'

const ctx={extra:{trail:'standard',combat:'classic',data:{spire:{cleared:6}}},now:Date.UTC(2026,11,31,16)}
let state=journal.fresh()
let seed=0
const reload=()=>{state=journal.read(JSON.parse(JSON.stringify(state)))}
const view=(page='')=>journal.panel(state,ctx,page)
const text=(page='')=>JSON.stringify(view(page))
function begin({trail='standard',combat='classic',deep=false}={}){
  Object.assign(ctx.extra,{trail,combat})
  ctx.run={seed:++seed,deep,step:'chapel'}
  journal.enter(state,ctx)
}
function room(kind,time=10,hp=85,stats={}){
  const g=new Duel(ctx.run.seed,'blade')
  g.field=new Field(kind,g.seed)
  Object.assign(g,{health:hp,time,...stats})
  journal.cleared(state,ctx,g)
  reload()
  return g
}
function settle(step){
  ctx.run.step=step
  journal.settle(state,ctx)
  reload()
  const once=structuredClone(state)
  journal.settle(state,ctx)
  assert.deepEqual(state,once)
  assert.equal(state.current,null)
}
function clear(time,opts={}){
  begin(opts)
  room('chapel',time)
  if(opts.patrol)room('skirmish')
  room('tower')
  room(opts.elite?'elite':'puzzle')
  room('forge',10,22,{kills:1,counters:1,echoes:2,syncs:3,pincers:1,executions:1})
  settle('won')
}

assert.match(text(),/第一份戰報/)
begin()
settle('retreat')
assert.equal(state.recent.length,0)
begin()
const first=room('chapel',15.5)
journal.cleared(state,ctx,first)
assert.equal(state.current.samples.length,1)
assert.match(text(),/進行中/)
settle('retreat')
assert.match(text('run:0'),/撤離 · 0 分 15.5 秒/)

clear(20)
assert.match(text('run:0'),/通關 · 0 分 50.0 秒/)
assert.match(text('run:0'),/首次通關/)
assert.match(text('run:0'),/共鳴 3 · 夾擊 1 · 處決 1/)
assert.match(text('run:0'),/1 月 1 日/)
for(const variant of [{patrol:true},{elite:true},{trail:'reef'},{deep:true},{combat:'break'}]){
  clear(10,variant)
  assert.match(text('run:0'),/首次通關/)
}
clear(15)
assert.match(text(),/比上次快 5.0 秒/)
assert.match(text(),/最快 0 分 45.0 秒/)
assert.match(text('run:6'),/首次通關/) // later runs never leak into a past report
assert.match(text('history'),/霜潮遺跡/)
assert.match(text('history'),/燼星地城/)
assert.deepEqual(view('run:999'),view())
assert.deepEqual(view('run:__proto__'),view())

begin({combat:'break',trail:'spire'})
room('chapel',18,0,{breaks:1,verdicts:0,intercepts:2,evades:2})
ctx.extra.data.spire.cleared++
settle('lost')
assert.match(text('run:0'),/迴星塔 7 層 · 破勢/)
assert.match(text('run:0'),/破勢 1 · 追斬 0 · 精閃 2 · 截擊 2/)
assert.match(text(),/輕按重擊接追斬/)
assert.match(text('run:0'),/戰敗/)

// Import from an expedition that pre-dates the journal.
ctx.extra.trail='standard'
ctx.extra.combat='classic'
ctx.run={seed:11,step:'forge',deep:false}
room('forge',12,30)
settle('won')
assert.match(text(),/匯入之後/)
clear(16)
assert.match(text(),/比上次慢 1.0 秒/)
assert.match(text(),/最快 0 分 45.0 秒/)

function invalid(edit){
  const changed=structuredClone(state)
  edit(changed)
  assert.throws(()=>journal.read(changed),/戰誌/)
}
invalid(s=>s.bad=true)
invalid(s=>s.current={seed:-2,floor:0,samples:[]})
invalid(s=>s.recent[0].target='__proto__')
invalid(s=>s.recent[0].mode='tournament')
invalid(s=>s.recent[0].at=Infinity)
invalid(s=>s.recent[0].floor=5)
invalid(s=>s.recent[0].outcome='lost')
invalid(s=>s.recent[0].samples=[])
invalid(s=>s.recent[0].samples.reverse())
invalid(s=>s.recent[0].samples[0].ms=NaN)
invalid(s=>s.recent[0].samples[0].hp=121)
invalid(s=>s.recent[0].samples[0].style='unknown')
invalid(s=>s.recent[0].samples[0].kills=-1)
invalid(s=>s.recent[0].samples[0].evades=10)
invalid(s=>s.recent[0].samples[0].detail='not saved')
const clone=journal.read(state)
clone.recent[0].samples[0].ms=0
assert.equal(state.recent[0].samples[0].ms,16000)
for(let i=0;i<23;i++)clear(i+1,{patrol:true,elite:true})
assert.equal(state.recent.length,20)
assert.equal(state.recent.at(-1).samples[0].ms,4000)
assert.equal(view('history').rows.length,20)
invalid(s=>s.recent.push(s.recent[0]))
console.log('v11 journal: checkpoint, replay, retreat, loss, victory, route matching, floor, history and validation passed')
