import assert from 'node:assert/strict'
import {begin,freshSave,freshV11,makeDuel} from '../../src/three/echo/adventure.ts'
import {emptyInput,enemy,frame,HZ} from '../../src/three/echo/combat.ts'
import {isWeapon,weaponIds,weapons} from '../../src/three/echo/weapons.ts'

const ids=['sword','twins','greatsword','spear','staff']
assert.deepEqual(weaponIds,ids)
assert.deepEqual(Object.keys(weapons),ids)
for(const value of [undefined,null,false,0,1,{},['sword'],new String('sword'),
  '', 'sword ', 'Sword', '長劍', 'toString','__proto__','constructor']){
  assert.equal(isWeapon(value),false)
}
assert.deepEqual(ids.map(id=>weapons[id].name),['長劍','雙刀','巨劍','長槍','法杖'])
assert.deepEqual(ids.map(id=>weapons[id].skill),['裂空斬','幻影亂舞','大地崩裂','龍牙突刺','隕石風暴'])
assert.equal(new Set(ids.map(id=>weapons[id].color)).size,ids.length)

const positive=n=>Number.isFinite(n)&&n>0
const tick=n=>Number.isSafeInteger(n)&&n>0
const cycle=w=>w.combo.reduce((duration,s)=>duration+s.ticks,0)
for(const id of ids){
  assert.ok(isWeapon(id))
  const w=weapons[id]
  assert.ok(w.detail.trim().length)
  assert.ok(Number.isInteger(w.color)&&w.color>=0&&w.color<=0xffffff)
  assert.equal(w.combo.length,3)
  assert.equal(w.reach,w.combo[1].reach)
  for(const strike of w.combo){
    assert.ok(positive(strike.damage)&&positive(strike.reach))
    assert.ok(positive(strike.arc)&&strike.arc<=Math.PI*2)
    assert.ok(tick(strike.hit)&&tick(strike.ticks)&&strike.hit<strike.ticks)
    assert.ok(Number.isFinite(strike.lunge)&&strike.lunge>=0)
  }
  assert.ok(positive(w.skillDamage)&&positive(w.skillRadius))
  assert.ok(Number.isFinite(w.skillReach)&&w.skillReach>=0)
  assert.ok(tick(w.skillTicks)&&tick(w.cd*HZ)&&w.cd*HZ>w.skillTicks)
  assert.ok(w.skillHits.length)
  let prior=0
  for(const at of w.skillHits){
    assert.ok(tick(at)&&at>prior&&at<w.skillTicks,id+' contact order')
    prior=at
  }
}

// Distinct silhouettes should also play differently at the controller.
const {sword,twins,greatsword,spear,staff}=weapons
assert.ok(cycle(twins)<cycle(sword)&&cycle(sword)<cycle(greatsword))
assert.ok(twins.reach<sword.reach&&sword.reach<greatsword.reach&&
  greatsword.reach<spear.reach&&spear.reach<staff.reach)
assert.ok(spear.combo.every(s=>s.arc<sword.combo[0].arc))
assert.ok(staff.combo.every(s=>!s.lunge))
assert.deepEqual(ids.map(id=>weapons[id].skillHits.length),[1,6,1,1,3])
assert.equal(twins.skillReach,0)
assert.equal(greatsword.skillReach,0)
assert.ok(greatsword.skillRadius>twins.skillRadius)

// Reference the actual pre-weapon longsword timings in both control schemes.
// Start from a new checkpoint, then hold attack through the loop boundary.
const before=structuredClone(weapons)
function attacks(save,mode,lastTick,weapon,input=()=>({attack:true})){
  if(save.extra)save.extra.combat=mode
  save.style='blade'
  begin(save,false,123)
  const game=makeDuel(save)
  game.hero=frame(0,0)
  if(weapon)game.hero.weapon=weapon
  game.enemies=[Object.assign(enemy('lancer',1.45,0),{stun:60,hp:2000,max:2000})]
  const hits=[],starts=[]
  for(let n=0;n<=lastTick;n++){
    const was=game.damageDealt
    game.step({...emptyInput(),...input(n)})
    if(game.hero.pose==='swing'&&game.hero.age===0)starts.push(n)
    if(game.hero.hit)hits.push([n,game.hero.combo,game.damageDealt-was])
    else assert.equal(game.damageDealt,was)
  }
  return {starts,hits}
}
const original={starts:[0,26,55,96],hits:[[11,0,24],[40,1,27],[72,2,43],[107,0,24]]}
assert.deepEqual(attacks(freshSave(),'classic',107),original)
assert.deepEqual(attacks(freshV11(),'classic',107),original)
const quick=attacks(freshV11(),'break',75)
assert.deepEqual(quick,{starts:[0,18,39,70],hits:[[5,0,17],[25,1,21],[50,2,31],[75,0,17]]})
for(const id of ids){
  const w=weapons[id],end=cycle(w)
  const run=input=>attacks(freshV11(),'break',end,id,input)
  const held=run(n=>({attack:true,tap:n===0}))
  assert.deepEqual(held.starts,[0,w.combo[0].ticks,end-w.combo[2].ticks,end])
  for(const interval of [2,4,7,10]){
    const mashed=run(n=>({attack:n%interval===0,tap:n%interval===0}))
    assert.deepEqual(mashed,held,id+' cadence at '+interval+' ticks per press')
  }
  assert.deepEqual(run(n=>({attack:n<w.combo[0].ticks,tap:n===0})).starts,[0])
  assert.deepEqual(run(n=>({attack:n===0,tap:n===0})).starts,[0])
  assert.deepEqual(run(n=>({attack:n<7&&n%2===0,tap:n<7&&n%2===0})).starts,[0,w.combo[0].ticks])
}
for(const [i,s] of sword.combo.entries()){
  assert.equal(s.ticks,quick.starts[i+1]-quick.starts[i])
  assert.equal(s.hit,quick.hits[i][0]-quick.starts[i])
  assert.equal(s.damage,quick.hits[i][2])
}
assert.deepEqual(weapons,before)
console.log('Weapons: five kits, action timings, hit sequences and default sword in both combat modes passed')
