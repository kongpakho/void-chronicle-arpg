import assert from 'node:assert/strict'
import { GameEngine } from '../../src/game/engine.js'
import { applySaveData, buildSavePayload } from '../../src/game/save.js'
import { mulberry32 } from '../../src/game/rng.js'
import { HUB_STATIONS } from '../../src/game/constants.js'

Math.random = mulberry32(83)
function fresh() {
  const engine = new GameEngine()
  engine.blockSaves()
  return engine
}
const e = fresh()
for (const st of HUB_STATIONS) {
  for (const offset of [-10, 0, 7]) {
    assert.equal(e.hitTestArena(st.x, st.y + offset), 'station')
    assert.equal(e.handleArenaClick(st.x, st.y + offset), 'station:' + st.panel)
  }
}
assert.equal(e.hitTestArena(50, 50), null)
e.gold = 0
e.activeElixirs = ['reserve']
e.auto = true
assert(e.enterTrial('eclipse'))
assert.equal(e.gold, 0)
assert.equal(e.getHudSnapshot().auto, false)
assert.deepEqual(e.activeElixirs, ['reserve'])
assert.deepEqual(e.combatElixirs, [])
assert.equal(e.chooseEclipseSeal('meteor_rain'), false)
e.eclipseRain = 0
e.update(.04)
assert(e.telegraphs.some(t => t.eclipse))
const target = e.mobs.find(m => m.id === e.targetId)
const hp = target.hp
assert(e.dash())
assert.equal(e.eclipseDodges, 1)
assert(target.hp < hp)

for (let wave = 1; wave <= 2; wave++) {
  e.mobs.forEach(m => { m.alive = false })
  e.update(.04)
  const timer = e.stageTimer
  assert.equal(e.waveState, 'draft')
  assert.equal(e.pendingBlessings.length, 3)
  assert.equal(e.dash(), false)
  assert.equal(e.castSkill('1'), false)
  assert.equal(e.castUltimate(), false)
  for (let i = 0; i < 50; i++) e.update(.05)
  assert.equal(e.stageTimer, timer)
  assert.equal(e.chooseEclipseSeal('unknown'), false)
  const seal = e.pendingBlessings[0].id
  assert(!e.blessings[seal])
  assert(e.chooseEclipseSeal(seal))
  assert.equal(e.chooseEclipseSeal(seal), false)
  assert.equal(e.blessings[seal], 1)
  assert.equal(e.zoneThemeIndex, wave + 1)
  assert.equal(e.cooldowns.dash, 0)
}
assert.equal(e.mobs[0].bossId, 'devourer')
e._spawnChest(50, 50, 'legendary')
e.mobs.forEach(m => { m.alive = false })
e.update(.04)
assert.equal(e.waveState, 'cleared')
assert.equal(e.chests.length + e.lootDrops.length, 0)
const gold = e.gold
const score = e.lastClearSummary.score
assert(score > 1000 && e.lastClearSummary.record)
assert(gold >= e.lastClearSummary.gold)
e.update(.04)
assert.equal(e.gold, gold)
const loaded = fresh()
applySaveData(loaded, JSON.parse(JSON.stringify(buildSavePayload(e))))
assert.equal(loaded.getHudSnapshot().eclipseBest, score)
assert.deepEqual(loaded.blessings, {})

for (const cause of ['timeout', 'death']) {
  assert(e.enterTrial('eclipse'))
  assert.equal(e.eclipseDodges, 0)
  assert.deepEqual(e.blessings, {})
  if (cause === 'timeout') e.stageTimer = .01
  else e._damageHero(1e6)
  e.update(.04)
  assert.equal(e.waveState, 'failed')
  assert.equal(e.lastClearSummary.gold, 0)
  assert.equal(e.statsTotals.eclipseBest, score)
}
e.returnToHub()
assert(e.enterExplore())
assert.equal(e.getHudSnapshot().auto, true)
assert.equal(e.getHudSnapshot().eclipseDodges, 0)
console.log('PASS eclipse trial, draft, rewards, save continuity and station hit areas')
