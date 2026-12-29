import assert from 'node:assert/strict'
import {techniques,techniqueFor} from '../../src/three/echo/techniques.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'
import {freshProfile} from '../../src/three/echo/progression.ts'
import {begin,freshSave,freshV11,makeDuel,readSave} from '../../src/three/echo/adventure.ts'

const state=techniques.fresh()
const arsenal={equipped:'sword',levels:{sword:0,twins:-1,greatsword:-1,spear:-1,staff:-1}}
const ctx={profile:freshProfile(),style:'blade',run:null,extra:{data:{arsenal}},now:0}
const panel=page=>techniques.panel(state,ctx,page)
const action=command=>techniques.act(state,ctx,command)
function reject(command){
  const before=structuredClone({state,ctx})
  assert.throws(()=>action(command))
  assert.deepEqual({state,ctx},before)
}
const used=new Set(),sprites=[]
const available=panel('')
assert.deepEqual(available.actions.map(a=>a.page),weaponIds)
for(const id of weaponIds){
  const p=panel(id)
  assert.equal(p.actions.find(a=>a.primary).page,id)
  assert.equal(state.selected[id],0)
  assert.deepEqual(state.ranks[id],[1,1,1])
  for(let slot=0;slot<=3;slot++){
    const row=p.rows[slot],spec=techniqueFor(id,slot)
    assert.ok(!used.has(spec.name)&&spec.name&&spec.detail)
    used.add(spec.name)
    sprites.push(row.move)
    assert.equal(row.title,spec.name)
    assert.ok(row.detail.includes(spec.detail))
    assert.ok(Number.isInteger(spec.color)&&spec.color>=0&&spec.color<=0xffffff)
    assert.ok(spec.radius>0&&spec.damage>0&&spec.ticks>0)
    assert.equal(spec.reach===0,spec.shape==='circle')
    assert.ok(spec.hits.length)
    for(const [i,hit] of spec.hits.entries()){
      assert.ok(Number.isInteger(hit)&&hit>(spec.hits[i-1]??0)&&hit<spec.ticks)
    }
    if(slot===3){
      assert.equal(spec.cd+spec.threshold+spec.bonus,0)
      assert.equal(techniqueFor(id,slot,3).damage,spec.damage)
      assert.match(row.tag,/V/)
      assert.ok(!row.actions?.length)
    }else{
      assert.ok(spec.cd>0&&spec.threshold>=2&&spec.threshold<=5&&spec.bonus>0)
      assert.ok(row.detail.includes(spec.threshold+' 連擊'))
      assert.ok(row.detail.includes(Math.round(spec.bonus*100)+'%'))
      assert.equal(row.tag.includes('X'),slot===0)
      for(const rank of [2,3]){
        const next=techniqueFor(id,slot,rank)
        assert.deepEqual(next,{...spec,damage:Math.round(spec.damage*(rank===2?115:130)/100)})
      }
    }
  }
}
assert.equal(used.size,20)
assert.deepEqual(sprites,Array.from({length:20},(_,i)=>i))
assert.deepEqual(state,techniques.fresh())
for(const args of [['toString',1],['sword',.5],['spear',4],['twins',-1],['staff',0,0],['staff',0,4]]){
  assert.throws(()=>techniqueFor(...args))
}

// The preview for a different weapon must not change the equipped weapon.
// Duplicate confirmations cannot purchase the next tier or double charge.
for(const cmd of ['select:sword:0','learn:sword:3:1','select:staff:3','select:staff:01',
  'select:constructor:1','learn:sword:0:2','learn:sword:0:1:x','learn:__proto__:0:1'])reject(cmd)
ctx.profile.gold=44
assert.equal(panel('sword').rows[0].actions[0].disabled,true)
reject('learn:sword:0:1')
ctx.profile.gold=45
ctx.profile.shards=0
reject('learn:sword:0:1')
ctx.profile.shards=1
ctx.run={step:'chapel'}
assert.ok(panel('twins').rows.flatMap(r=>r.actions??[]).filter(a=>a.command).every(a=>a.disabled))
reject('learn:sword:0:1')
reject('select:twins:1')
ctx.run=null

// Use the actual panel commands to equip and upgrade all fifteen X attacks.
for(const id of weaponIds){
  for(const slot of [1,2,0]){
    const row=()=>panel(id).rows[slot]
    const equip=row().actions.find(a=>a.command.startsWith('select:'))
    assert.equal(equip.disabled,false)
    action(equip.command)
    reject(equip.command)
    assert.equal(state.selected[id],slot)
    assert.equal(arsenal.equipped,'sword')
    for(const [gold,shards] of [[45,1],[100,3]]){
      ctx.profile.gold=gold
      ctx.profile.shards=shards
      const rank=state.ranks[id][slot]
      const button=row().actions.find(a=>a.command.startsWith('learn:'))
      assert.ok(!button.disabled&&button.confirm.includes(techniqueFor(id,slot).name))
      const increase=techniqueFor(id,slot,rank+1)
      assert.ok(row().detail.includes(String(increase.damage)))
      action(button.command)
      assert.equal(ctx.profile.gold+ctx.profile.shards,0)
      assert.equal(state.ranks[id][slot],rank+1)
      ctx.profile.gold=100
      ctx.profile.shards=3
      reject(button.command)
      const copy=techniques.read(JSON.parse(JSON.stringify(state)))
      assert.deepEqual(copy,state)
      const calls=[]
      const duel={weaponId:id,field:{kind:'tower'},setTechnique:(...args)=>calls.push(args)}
      techniques.setup(copy,ctx,duel)
      assert.deepEqual(calls,[[slot,rank+1]])
      duel.field.kind='puzzle'
      techniques.setup(copy,ctx,duel)
      assert.equal(calls.length,1)
    }
    assert.ok(!row().actions.length)
    reject('learn:'+id+':'+slot+':3')
  }
}

// A validated save owns its arrays. Reject invalid ranks, missing weapons
// and future schema additions rather than silently consuming them.
const copy=techniques.read(state)
copy.ranks.staff[0]=1
copy.selected.staff=1
assert.equal(state.ranks.staff[0],3)
assert.equal(state.selected.staff,0)
for(const mutate of [
  s=>delete s.selected.sword,s=>delete s.ranks.staff,s=>s.ranks.sword=[1,1],
  s=>s.ranks.staff=[1,2,3,1],s=>s.ranks.staff=[0,1,1],s=>s.ranks.twins[1]=1.5,
  s=>s.ranks.twins[2]=4,s=>delete s.ranks.spear[1],s=>s.selected.greatsword=3,
  s=>s.selected.staff='2',s=>s.selected.unknown=0,s=>s.future=true,
]){
  const bad=structuredClone(state)
  mutate(bad)
  assert.throws(()=>techniques.read(bad))
}
for(const raw of [undefined,null,1,[],{},'{}'])assert.throws(()=>techniques.read(raw))

// Only the chosen skill and training levels belong in a checkpoint. A real
// load must restore the weapon first, then initialize clean combat timers.
for(const mode of ['break','classic'])for(const id of weaponIds){
  const save=freshV11()
  save.extra.combat=mode
  const data=save.extra.data
  data.arsenal.equipped=id
  data.arsenal.levels[id]=0
  data.techniques.ranks[id]=[2,3,1]
  data.techniques.selected[id]=1
  begin(save,false,522)
  const original=makeDuel(save)
  assert.equal(original.technique.id,id)
  original.technique.energy=100
  original.technique.cooldown=150
  original.technique.combo=4
  const loaded=readSave(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(loaded.extra.data.techniques,data.techniques)
  const restored=makeDuel(loaded)
  assert.equal(restored.weaponId,id)
  assert.equal(restored.technique.id,id)
  assert.equal(restored.technique.slot,1)
  assert.equal(restored.technique.rank,3)
  assert.equal(restored.technique.energy,0)
  assert.equal(restored.technique.cooldown,0)
  assert.equal(restored.technique.combo,0)
}
const old=freshSave()
begin(old,false,522)
assert.equal(makeDuel(readSave(old)).technique,undefined)
console.log('Techniques: 15 actives, 5 ultimates, panel commands, level costs, save validation and room setup passed')
