import assert from 'node:assert/strict'
import {story} from '../../src/three/echo/story.ts'
import {emptyReward,freshProfile,readProfile} from '../../src/three/echo/progression.ts'

const context=()=>({
  profile:freshProfile(),style:'blade',run:null,now:0,
  extra:{version:1,trail:'standard',combat:'classic',data:{}},
})
function reject(s,ctx,id){
  const before=structuredClone({s,ctx})
  assert.throws(()=>story.act(s,ctx,id))
  assert.deepEqual({s,ctx},before)
}
function accept(s,ctx,id){
  const p=story.panel(s,ctx,'')
  const visible=p.rows.flatMap(r=>r.actions??[]).find(a=>a.command===id)
  assert.ok(visible&&!visible.disabled)
  assert.ok(story.act(s,ctx,id))
  assert.deepEqual(readProfile(ctx.profile),ctx.profile)
  assert.deepEqual(story.read(JSON.parse(JSON.stringify(s))),s)
  reject(s,ctx,id)
}
function settle(s,ctx,trail,deep,step='won'){
  const win=step==='won'
  ctx.extra.trail=trail
  ctx.run={step,deep,route:win?['chapel','skirmish','tower','elite','forge']:[],
    reward:{...emptyReward(),wins:Number(win),deepWins:Number(win&&deep)}}
  const msg=story.settle(s,ctx)
  ctx.run=null
  return msg
}

const blank=story.fresh()
for(const bad of [
  null,[],{},false,{...blank,unexpected:true},{...blank,chapter:1.5},
  {...blank,chapter:1},{...blank,lead:'shield'},{...blank,vow:'sea'},{...blank,returned:true},
  {...blank,chapter:2,lead:'knot',vow:'sea'},{...blank,chapter:3,lead:'shield'},
  {...blank,chapter:3,lead:'forge',vow:'sea'},{...blank,chapter:3,lead:'shield',vow:'else'},
  {...blank,chapter:4,lead:'knot',vow:'sea'},{...blank,chapter:4,lead:'knot',vow:'sea',returned:1},
  {chapter:5,lead:'knot',vow:'sea',returned:true},
])assert.throws(()=>story.read(bad))
const copy=story.read(blank)
assert.notStrictEqual(copy,blank)
assert.deepEqual(copy,blank)

for(const lead of ['knot','shield'])for(const vow of ['shore','sea']){
  const s=story.fresh(),ctx=context(),knot=lead==='knot',shore=vow==='shore'
  assert.equal(story.panel(s,ctx,'').actions[0].start,'standard')
  reject(s,ctx,lead)
  reject(s,ctx,'ring')
  ctx.profile.kills=3
  ctx.run={step:'chapel'}
  assert.ok(story.panel(s,ctx,'').rows.at(-1).actions.every(a=>a.disabled))
  reject(s,ctx,lead)
  ctx.run=null
  accept(s,ctx,lead)
  reject(s,ctx,knot?'shield':'knot')
  ctx.profile[knot?'elites':'puzzles']=1
  reject(s,ctx,'listen')
  ctx.profile[knot?'puzzles':'elites']=1
  accept(s,ctx,'listen')
  reject(s,ctx,vow)
  ctx.profile.wins=3
  ctx.profile.deepWins=1
  settle(s,ctx,shore?'standard':'reef',shore)
  accept(s,ctx,vow)
  reject(s,ctx,shore?'sea':'shore')
  const next=story.panel(s,ctx,'')
  assert.equal(next.actions.some(a=>a.start==='reef'),!shore)
  assert.deepEqual(story.boost(s,ctx),{})
  for(const wrong of [
    ['standard',false],['spire',false],[shore?'reef':'standard',!shore],
    [shore?'standard':'reef',shore,'retreat'],[shore?'standard':'reef',shore,'lost'],
  ]){
    const before=structuredClone(s)
    assert.equal(settle(s,ctx,...wrong),undefined)
    assert.deepEqual(s,before)
    reject(s,ctx,'ring')
  }
  assert.ok(settle(s,ctx,shore?'standard':'reef',shore))
  assert.equal(settle(s,ctx,shore?'standard':'reef',shore),undefined)
  assert.deepEqual(story.boost(s,ctx),{})
  accept(s,ctx,'ring')
  assert.deepEqual(story.boost(s,ctx),shore?{heal:2}:{power:.02})
  assert.equal(ctx.profile.gold,knot?135:165)
  assert.equal(ctx.profile.shards,knot?6:4)
  assert.equal(story.panel(s,ctx,'log').rows.length,4)
  assert.match(story.panel(s,ctx,'').rows[0].detail,knot?/披肩/:/粉筆/)
  assert.match(story.panel(s,ctx,'').rows[0].title,shore?/守岸人/:/領航人/)
  assert.ok(!JSON.stringify(story.panel(s,ctx,'log')).includes('command'))
}

const rich=context()
rich.profile.kills=3
rich.profile.gold=Number.MAX_SAFE_INTEGER
reject(story.fresh(),rich,'knot')
console.log('v11.4 story passed: four routes, persistent decisions, settlement gates, grants and invalid states')
