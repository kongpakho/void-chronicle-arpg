import assert from 'node:assert/strict'
import {
  applyAction, bonuses, emptyReward, freshProfile, grant, offers, readProfile, skinNames
} from '../../src/three/echo/progression.ts'

function buy(p, id, expected = true) {
  const before = structuredClone(p)
  assert.equal(applyAction(p, id), expected, id)
  if (!expected) assert.deepEqual(p, before, 'refused action must not charge: ' + id)
  assert.deepEqual(readProfile(JSON.stringify(p)), p, 'round trip after ' + id)
}
const funds = (p, gold, shards) => grant(p, {...emptyReward(), gold, shards})
const stages = ['forge', 'stars', 'merchant', 'quests']
function checkMenu(p) {
  const before = structuredClone(p)
  const items = stages.flatMap(s => offers(p, s))
  assert.deepEqual(p, before)
  assert.equal(new Set(items.map(o => o.id)).size, items.length)
  for (const item of items) {
    assert(item.name && item.detail && item.action)
    buy(readProfile(p), item.id, !item.disabled)
  }
}

// Reject malformed or inconsistent saves instead of resetting or mutating them.
{
  const p = freshProfile()
  const detached = readProfile(p)
  detached.talents[0]++
  detached.claimed.push('patrol')
  assert.deepEqual(p, freshProfile())
  assert.deepEqual(bonuses(p), {power:0, guard:0, sync:0, heal:0})
  for (const raw of [null, undefined, [], {}, '', '{', 'null', 'not JSON']) {
    assert.throws(() => readProfile(raw))
  }
  for (const key of Object.keys(p)) {
    const broken = {...p}
    delete broken[key]
    assert.throws(() => readProfile(broken), key)
  }
  for (const patch of [
    {version:2}, {unknown:0}, {gold:-1}, {shards:'1'}, {kills:3.5}, {puzzles:NaN},
    {chests:Infinity}, {syncs:2**53}, {potions:10}, {weapon:6}, {skin:1}, {skin:2},
    {skin:3}, {deepWins:1}, {talents:[]}, {talents:new Array(6)}, {talents:[4,0,0,0,0,0]},
    {talents:[1,1,0,0,0,0]}, {claimed:['bogus']}, {claimed:['patrol']},
    {claimed:['patrol','patrol'], kills:3},
  ]) assert.throws(() => readProfile({...p,...patch}))
  const before = structuredClone(p)
  for (const patch of [{gold:-1}, {kills:NaN}, {deepWins:1}, {gold:Number.MAX_SAFE_INTEGER}]) {
    assert.throws(() => grant(p, {...emptyReward(), gold:10, ...patch}))
    assert.deepEqual(p, before)
  }
  checkMenu(p)
  buy(p, 'unknown', false)
  buy(p, 'stars:99', false)
}

// The first purchase spends the starting purse. Higher levels and cosmetics
// remain locked until paid for or earned, and swapping skins costs nothing.
{
  const p = freshProfile()
  assert.equal(skinNames.length, 3)
  buy(p, 'forge:upgrade')
  assert.deepEqual([p.weapon, p.gold, p.shards], [1,5,0])
  buy(p, 'forge:upgrade', false)
  buy(p, 'forge:skin:1', false)
  funds(p, 710, 25)
  for (let level = 2; level <= 5; level++) {
    buy(p, 'forge:upgrade')
    assert.equal(bonuses(p).power, level * .04)
    if (level === 2) buy(p, 'forge:skin:1')
  }
  assert.deepEqual([p.gold, p.shards, p.skin], [0,0,1])
  buy(p, 'forge:upgrade', false)
  buy(p, 'forge:skin:2', false)
  grant(p, {...emptyReward(), wins:1})
  buy(p, 'forge:skin:2', false)
  grant(p, {...emptyReward(), wins:1, deepWins:1})
  buy(p, 'forge:skin:2')
  buy(p, 'forge:skin:2', false)
  buy(p, 'forge:skin:0')
  assert.equal(p.skin, 0)
  assert.equal(bonuses(p).power, .20)
}

// Every branch is independent and its second star unlocks at rank two.
{
  const p = freshProfile()
  funds(p, 0, 62)
  const stars = offers(p, 'stars')
  const branches = new Set(stars.map(s => s.branch))
  assert.equal(branches.size, 3)
  for (const branch of branches) {
    const [first, second] = stars.filter(s => s.branch === branch)
    assert.equal(second.requires, first.id)
    assert(second.locked)
    buy(p, second.id, false)
    buy(p, first.id)
    buy(p, second.id, false)
    buy(p, first.id)
    buy(p, second.id)
    buy(p, first.id)
    buy(p, second.id)
    buy(p, second.id)
    buy(p, first.id, false)
    buy(p, second.id, false)
  }
  assert.equal(p.shards, 0)
  assert.deepEqual(bonuses(p), {power:.09, guard:.15, sync:15, heal:15})
  funds(p, 760, 26)
  for (let i = 0; i < 5; i++) buy(p, 'forge:upgrade')
  assert.deepEqual(bonuses(p), {power:.29, guard:.15, sync:15, heal:15})
}

{
  const p = freshProfile()
  buy(p, 'merchant:dust', false)
  buy(p, 'merchant:gold')
  assert.deepEqual([p.gold, p.shards], [75,0])
  buy(p, 'merchant:gold', false)
  buy(p, 'merchant:dust')
  assert.deepEqual([p.gold, p.shards], [15,1])
  buy(p, 'merchant:potion', false)
  funds(p, 285, 0)
  for (let i = 0; i < 9; i++) buy(p, 'merchant:potion')
  buy(p, 'merchant:potion', false)
  assert.deepEqual([p.potions, p.gold], [9,30])
}

// Finish a first run, cash in only the completed tasks, then progress to
// deeper runs. The rewards applied by the run layer are never mutated.
{
  const p = freshProfile()
  const reward = Object.freeze({...emptyReward(), gold:100, shards:7, kills:8,
    syncs:5, elites:1, puzzles:1, chests:1, wins:1})
  const claimed = new Set()
  function claimReady() {
    for (const q of offers(p, 'quests')) {
      const ready = q.rank === q.max && !claimed.has(q.id)
      const gold = p.gold, shards = p.shards
      buy(p, q.id, ready)
      if (ready) {
        assert(p.gold > gold && p.shards > shards)
        claimed.add(q.id)
        buy(p, q.id, false)
      }
    }
  }
  claimReady()
  assert.equal(claimed.size, 0)
  grant(p, reward)
  checkMenu(p)
  claimReady()
  assert.equal(claimed.size, 6)
  assert.deepEqual([p.gold,p.shards], [405,21])
  for (let i = 0; i < 3; i++) buy(p, 'forge:upgrade')
  for (let i = 0; i < 6; i++) grant(p, {...reward,deepWins:1})
  claimReady()
  assert.deepEqual([p.kills,p.wins,p.deepWins], [56,7,6])
  assert.equal(claimed.size, 9)
  assert.equal(p.claimed.length, offers(p, 'quests').length)
  checkMenu(p)
}
console.log('Echo progression: strict saves, atomic rewards, forge, 3 skins, 3 talent branches, trade and 9 quests passed')
