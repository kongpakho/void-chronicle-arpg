import assert from 'node:assert/strict'
import { GameEngine } from '../../src/game/engine.js'
import { buildSavePayload, applySaveData } from '../../src/game/save.js'
import { mulberry32 } from '../../src/game/rng.js'
import { EXPLORE_ZONES } from '../../src/game/constants.js'

Math.random = mulberry32(310)
function fresh() {
  const e = new GameEngine()
  e.blockSaves()
  e.gold = 0
  e.auto = true
  e.activeElixirs = ['reserve']
  return e
}
function step(e, n) {
  for (let i = 0; i < n; i++) e.update(1 / 60)
}

const legacy = fresh()
assert(!legacy.guard() && !legacy.strike())
legacy.setKey('w', true)
step(legacy,120)
legacy.setKey('w', false)
assert.equal(legacy.nearbyStation()?.id,'portal')
assert(legacy.hero.y>=34)
legacy.hero.x=89
legacy.dash({dir:{dx:1,dy:0}})
assert(Math.hypot(legacy.hero.x-50,legacy.hero.y-52) <= 40.01)
const data = JSON.parse(JSON.stringify(buildSavePayload(legacy)))
delete data.settings.keybinds.strike
delete data.settings.keybinds.guard
data.settings.keybinds.skill1 = 'j'
data.settings.keybinds.skill2 = 'k'
const old = fresh()
applySaveData(old,data)
assert.equal(old.settings.keybinds.skill1,'j')
assert.equal(old.settings.keybinds.skill2,'k')
const keys = Object.values(old.settings.keybinds)
assert.equal(new Set(keys).size,keys.length)

const duel = fresh()
duel.enterTrial('expedition')
duel.hero.iFrames = 0
const life = duel.hero.hp
assert(duel.guard())
assert(!duel.guard() && !duel.strike())
duel._damageHero(100)
assert.equal(duel.hero.hp,life)
assert(duel.duel.riposte>0)
assert(duel.strike())
assert.equal(duel.duel.step,3)
assert.equal(duel.duel.riposte,0)
assert(!duel.strike())
duel.enterTrial('expedition')
duel.hero.iFrames = 0
duel.guard()
step(duel,18)
duel._damageHero(100)
assert(duel.hero.hp < life && life-duel.hero.hp <= 35)
assert.equal(duel.duel.riposte,0)

duel.enterTrial('expedition')
duel.blessings.sword_aura=1
const dummy=duel.mobs[0]
dummy.x=duel.hero.x
dummy.y=duel.hero.y-6
dummy.hp=dummy.maxHp=10000
for(const n of [1,2,3]) {
  assert(duel.strike())
  assert.equal(duel.duel.step,n)
  if (n<3) step(duel,20)
}
assert(duel.projectiles.some(p=>p.kind==='crescent'))
duel.returnToHub()
assert(!duel.duel.held && !duel.duel.step)

for(const route of [['rest','rest','rest'],['peril','rest','peril'],['peril','peril','peril']]) {
  const e=fresh()
  assert(e.enterTrial('expedition'))
  assert.equal(e.getHudSnapshot().auto,false)
  assert.equal(e.gold,0)
  assert.equal(e.hero.hp,e.hero.maxHp)
  assert.deepEqual(e.activeElixirs,['reserve'])
  for(const id of route) {
    assert(e.mobs.length >= 5)
    e.hero.hp=100
    e.mobs.forEach(m=>m.alive=false)
    step(e,1)
    assert.equal(e.waveState,'passage')
    assert(!e.dash() && !e.strike() && !e.guard() && !e.castSkill('1'))
    const {passages} = e.getHudSnapshot()
    assert.equal(passages.length,2)
    assert.notEqual(passages[0].theme,passages[1].theme)
    const gate = passages.find(g=>g.id===id)
    assert(!e.blessings[gate.seal.id])
    assert.notEqual(gate.theme,e.zoneThemeIndex)
    assert(!e.choosePassage('bogus'))
    const time=e.stageTimer
    step(e,180)
    assert.equal(e.stageTimer,time)
    if (e.wave===1) {
      e.handleArenaClick(gate.x,gate.y)
      step(e,80)
    } else assert(e.choosePassage(id))
    assert.equal(e.waveState,'combat')
    assert(!e.choosePassage(id))
    assert.equal(e.blessings[gate.seal.id],1)
    assert.equal(e.zoneThemeIndex,gate.theme)
    assert.equal(e.hero.hp,id==='peril'?100:100+Math.round(.45*e.hero.maxHp))
  }
  assert.equal(e.mobs[0].kind,'boss')
  assert.equal(e.mobs[0].bossId,EXPLORE_ZONES[e.zoneThemeIndex-1].bossId)
  e.mobs.forEach(m=>m.alive=false)
  step(e,1)
  assert.equal(e.waveState,'cleared')
  const peril=route.filter(s=>s==='peril').length
  assert.equal(e.lastClearSummary.gold,1000+peril*500)
  assert.equal(e.lastClearSummary.cores,peril>=2?1:0)
  const gold=e.gold
  step(e,130)
  assert.equal(e.gold,gold)
  assert.equal(e.statsTotals.expeditions,1)
  const save=JSON.parse(JSON.stringify(buildSavePayload(e)))
  const loaded=fresh()
  applySaveData(loaded,save)
  assert.equal(loaded.gold,gold)
  assert.deepEqual(loaded.blessings,{})
  assert.equal(loaded.statsTotals.expeditions,1)
  e.returnToHub()
  assert.equal(e.scene,'hub')
  assert.deepEqual(e.blessings,{})
}
for(const timeout of [true,false]) {
  const e=fresh()
  e.enterTrial('expedition')
  if(timeout) e.stageTimer=.01
  else {
    e.hero.iFrames=0
    e._damageHero(1e6)
  }
  step(e,2)
  assert.equal(e.waveState,'failed')
  assert.equal(e.lastClearSummary.gold,0)
  assert(e.enterTrial('expedition'))
  assert.equal(e.peril,0)
  assert.equal(e.hero.hp,e.hero.maxHp)
}
// Exercise complete fights using the same expert controller as the balance tests.
// No enemy removals, manual damage or changes to the character's starting gear.
for (const seed of [1,2,7,9]) {
  Math.random=mulberry32(seed)
  const e=fresh()
  e.enterTrial('expedition')
  e._autoActive=()=>true
  e._autoPlayStyle='expert'
  e._expertSkill=.9
  let phaseTwo=false
  for(let i=0;i<14000;i++){
    if(e.waveState==='passage') e.choosePassage(seed%2===0?'peril':'rest')
    if(e.waveState!=='combat') break
    if(e.mobs.some(m=>m.kind==='boss' && m.phase===2)) phaseTwo=true
    step(e,1)
  }
  assert(phaseTwo)
  assert.equal(e.waveState,'cleared')
  assert(e.stageKills>=16)
}
console.log('PASS expedition routes, rewards, retry, save migration, combos, guard and riposte')
