import assert from 'node:assert/strict'
import {defaults,loadOptions,saveOptions} from '../../src/three/echo/preferences.ts'
import {RenderBudget} from '../../src/three/echo/pacing.ts'

const local=new Map([['void-chronicle:echo:v10','unchanged']])
const opts={quality:'balanced',shake:0,volume:.2,muted:true,cinematic:false}
assert.equal(saveOptions(opts,(key,value)=>local.set(key,value)),true)
assert.equal(local.get('void-chronicle:echo:v10'),'unchanged')
assert.deepEqual(loadOptions(k=>local.get(k)),opts)
for(const bad of [null,'{','null','"x"','[]','{"shake":"1","volume":null,"quality":"ultra","muted":1}']){
  assert.deepEqual(loadOptions(()=>bad),defaults())
}
assert.deepEqual(loadOptions(()=>'{"volume":-1,"shake":2}'),{...defaults(),volume:0,shake:1})
const fail=()=>{throw Error('private browsing')}
assert.deepEqual(loadOptions(fail),defaults())
assert.equal(saveOptions(opts,fail),false)
const budget=new RenderBudget()
const run=(frames,fps)=>{while(frames--)budget.sample(1/fps,false)}
// Include the initial 1.2s warmup and the restart following the first drop.
run(190,28)
assert.equal(budget.level,2)
for(const [quality,level,scale] of [['full',0,1],['balanced',1,.87],['fast',2,.74]]){
  budget.setQuality(quality)
  budget.roomChanged()
  run(2400,120)
  run(600,25)
  assert.equal(budget.level,level)
  assert.equal(budget.scale,scale)
}
budget.setQuality('auto')
assert.equal(budget.level,2)
run(4000,120)
assert.equal(budget.level,0)
console.log('Echo settings: isolated persistence, invalid data, 3 manual presets, automatic recovery passed')
