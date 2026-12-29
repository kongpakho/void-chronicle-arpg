import assert from 'node:assert/strict'
import {arsenal as a} from '../../src/three/echo/arsenal.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {freshProfile} from '../../src/three/echo/progression.ts'

const others=weaponIds.filter(id=>id!=='sword')
const town=()=>({profile:freshProfile(),run:null})
const reload=s=>a.read(JSON.parse(JSON.stringify(s)))
function deny(s,ctx,cmd){
  const before=structuredClone({s,ctx})
  assert.throws(()=>a.act(s,ctx,cmd),cmd)
  assert.deepEqual({s,ctx},before,cmd+' must be atomic')
}
const blank=a.fresh()
assert.equal(blank.equipped,'sword')
assert.equal(blank.levels.sword,0)
assert.equal(a.boost(blank,town()).power,0)
assert.deepEqual(reload(blank),blank)

// Forging is reachable on a brand-new character. The shared weapon rank,
// individual ranks and current selection have independent lifetimes.
for(const id of others){
  const s=a.fresh(),ctx=town()
  assert.equal(s.levels[id],-1)
  deny(s,ctx,'equip:'+id)
  deny(s,ctx,'forge:'+id+':0')
  const buy='forge:'+id+':-1'
  const actions=()=>a.panel(s,ctx,id).rows.find(row=>row.weapon===id).actions
  assert.ok(actions().some(action=>action.command===buy&&!action.disabled))
  const {profile:p}=ctx
  p.gold=39
  assert.ok(actions().every(action=>action.disabled))
  deny(s,ctx,buy)
  p.gold=50;p.shards=0
  deny(s,ctx,buy)
  p.shards=1
  assert.ok(a.act(s,ctx,buy).includes(weapons[id].name))
  assert.deepEqual([s.equipped,s.levels[id],p.gold,p.shards],['sword',0,10,0])
  p.gold=1000;p.shards=50;p.weapon=5
  deny(s,ctx,buy)
  for(const [rank,[gold,shards]] of [[50,1],[90,3],[140,5]].entries()){
    const prev=structuredClone(p)
    const cmd='forge:'+id+':'+rank
    a.act(s,ctx,cmd)
    assert.equal(s.levels[id],rank+1)
    assert.deepEqual(p,{...prev,gold:prev.gold-gold,shards:prev.shards-shards})
    deny(s,ctx,cmd)
    assert.equal(a.boost(s,ctx).power,0,'unworn upgrades may not stack')
  }
  deny(s,ctx,'forge:'+id+':3')
  assert.deepEqual(actions().map(action=>action.command),['equip:'+id])
  const locked={...ctx,run:{step:'chapel'}}
  deny(s,locked,'equip:'+id)
  deny(s,locked,'forge:sword:0')
  a.act(s,ctx,'equip:'+id)
  assert.deepEqual(actions(),[])
  deny(s,ctx,'equip:'+id)
  assert.equal(a.boost(s,ctx).power,.06)
  assert.equal(p.weapon,5)
  assert.deepEqual(reload(s),s)
  const calls=[]
  for(const kind of ['chapel','puzzle','forge'])
    a.setup(s,{...ctx,run:{step:kind}},{field:{kind},setWeapon:i=>calls.push(i)})
  assert.deepEqual(calls,[id,id])
  a.act(s,ctx,'equip:sword')
  a.act(s,ctx,'forge:sword:0')
  assert.equal(a.boost(s,ctx).power,.02)
  assert.equal(s.levels[id],3)
}
for(const cmd of ['equip:__proto__','equip:sword','forge:constructor:0','forge:sword:00','forge:sword:0:0','forge:sword:-1','forge:staff:-1x'])
  deny(a.fresh(),town(),cmd)

const early=['chapel'],tower=['chapel','event','tower']
const expedition=(seed,route=tower,step='retreat')=>({run:{seed,route,step}})
function noDrop(s,ctx){
  const before=structuredClone(s)
  assert.equal(a.settle(s,ctx),undefined)
  assert.deepEqual(s,before)
}
noDrop(blank,town())
noDrop(blank,expedition(0,[]))
noDrop(blank,expedition(0,[],'lost'))
noDrop(blank,expedition(0,tower,'fork2'))

// Compare independent settlements of the same checkpoint. All types are
// reachable without a boss kill, and the tower guarantees a missing type.
const firstDrops=new Set()
let hits=0
for(let seed=0;seed<1024;seed++){
  const ctx=expedition(seed,early,'lost')
  const s=a.fresh(),copy=reload(s)
  assert.equal(a.settle(s,ctx),a.settle(copy,ctx))
  assert.deepEqual(s,copy)
  const found=others.filter(id=>s.levels[id]>=0)
  assert.equal(found.length,s.dropSeeds.length)
  if(found.length){hits++;firstDrops.add(found[0])}
}
assert.deepEqual(firstDrops,new Set(others))
assert.ok(hits>300&&hits<385,'expected approximately one early drop in three')
for(const step of ['won','lost','retreat']){
  let s=a.fresh()
  const route=step==='won'?[...tower,'elite','forge']:tower
  for(const [i,seed] of [0,0xffffffff,17,42].entries()){
    const ctx=expedition(seed,route,step)
    const before=structuredClone(s)
    const message=a.settle(s,ctx)
    const acquired=others.filter(id=>before.levels[id]!==s.levels[id])
    assert.equal(acquired.length,1)
    assert.equal(s.levels[acquired[0]],0)
    assert.ok(message.includes(weapons[acquired[0]].name))
    assert.equal(s.equipped,'sword')
    assert.equal(s.dropSeeds.length,i+1)
    s=reload(s)
    noDrop(s,ctx)
    noDrop(s,expedition(0,route,step))
  }
  noDrop(s,expedition(43,route,step))
  assert.ok(others.every(id=>s.levels[id]===0))
}
const partial=a.fresh()
a.act(partial,town(),'forge:staff:-1')
for(let i=1;i<=3;i++)assert.ok(a.settle(partial,expedition(i)))
assert.equal(partial.levels.staff,0)
noDrop(partial,expedition(4))
const isolated=a.read(partial)
isolated.levels.staff=2
isolated.dropSeeds.pop()
assert.equal(partial.levels.staff,0)
assert.equal(partial.dropSeeds.length,3)

for(const invalid of [
  null,undefined,[],{}, {...blank,equipped:'staff'}, {...blank,equipped:'toString'},
  {...blank,unused:true}, {...blank,levels:null}, {...blank,levels:{sword:0}},
  ...[{sword:-1},{twins:4},{greatsword:0.5},{spear:'0'},{staff:-2},{unknown:0}].map(patch=>
    ({...blank,levels:{...blank.levels,...patch}})),
  {...blank,dropSeeds:[0]}, {...partial,dropSeeds:[1,1]},
  ...[-1,1.5,0x100000000,'2'].map(seed=>({...partial,dropSeeds:[seed]})),
])assert.throws(()=>a.read(invalid))
assert.deepEqual(blank,a.fresh())
console.log('Arsenal: 5 weapons, independent forge ranks, 1,024 seeds, drop replay guards, puzzle isolation and save validation passed')
