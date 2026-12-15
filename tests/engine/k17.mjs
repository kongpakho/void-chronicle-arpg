// UX / level design / CP v2: death recap, explore wave pullback, next-wave preview, loot feed
// merging, damage number fan-out, CP report + advice, one-click best gear.
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const base = new URL('../../src/game/', import.meta.url).href
const { GameEngine } = await import(base + 'engine.js')
const C = await import(base + 'constants.js')
const { mulberry32 } = await import(base + 'rng.js')

let passed = 0
let failed = 0
const assert = (c, msg) => {
  if (!c) {
    failed++
    console.error('FAIL:', msg)
  } else {
    passed++
    console.log('ok  -', msg)
  }
}
Math.random = mulberry32(1717)

function explore(wave = 1) {
  store.clear()
  const e = new GameEngine()
  e.enterExplore('frontier_obsidian')
  e._hazardDef = null
  e.hazards = []
  e.zoneProgress.frontier_obsidian.wave = wave
  e.mobs = []
  e._spawnExploreWave(wave)
  return e
}

// ---------------------------------------------------------------- death recap
{
  const e = explore(4)
  const sniper = e._spawnMob('sniper', 60, 40, {})
  e.mobs.push(sniper)
  e.hero.iFrames = 0
  e.hero.shield = 0
  e.hero.hp = 30
  e._damageHero(9999, e._damageSource(sniper, 'sniperBeam'))
  assert(e.hero.isDead, 'lethal hit kills the hero')
  const d = e.lastDeath
  assert(d && d.by === sniper.name && d.attack === '貫穿光束', 'recap names the killer and its attack')
  assert(d.byText.includes(sniper.name) && d.byText.includes('貫穿光束'), 'recap text reads naturally')
  assert(d.tip.includes('狙擊手'), 'attack-specific tip')
  assert(e.bannerText.includes(sniper.name) && e.bannerSub.includes('狙擊手'), 'revive banner names the killer and carries the tip')

  const h = explore(2)
  h.hero.iFrames = 0
  h.hero.shield = 0
  h.hero.hp = 5
  h._damageHero(9999, h._damageSource(null, 'faultEruption'))
  assert(h.lastDeath.by === '斷層噴發' && h.lastDeath.tip.includes('斷層'), 'field hazards are named in the recap')
}

// ---------------------------------------------------------------- explore wave pullback
{
  const e = explore(8)
  const die = () => {
    e.hero.iFrames = 0
    e.hero.shield = 0
    e.hero.hp = 1
    e._damageHero(9999, { attack: 'bite' })
  }
  die()
  e.revive()
  assert(e.wave === 8, 'first death on a wave: no pullback')
  die()
  e.revive()
  assert(e.wave === 6, 'second death on the same wave: pulled back 2 waves')
  assert(e.zoneProgress.frontier_obsidian.wave === 6, 'resume point follows the pullback')
  const w1 = explore(1)
  for (let i = 0; i < 3; i++) {
    w1.hero.iFrames = 0
    w1.hero.shield = 0
    w1.hero.hp = 1
    w1._damageHero(9999, { attack: 'bite' })
    w1.revive()
  }
  assert(w1.wave === 1, 'never below wave 1')
}

// ---------------------------------------------------------------- next-wave preview
{
  const e = explore(4)
  e._forceWaveEvent = undefined
  let matched = 0
  let announced = 0
  for (let i = 0; i < 40; i++) {
    e.wave = 4 + (i % 2) // waves 5 / 6 next; 6 is an elite wave (no event)
    const text = e._waveClearPreview()
    const pre = e._nextWaveEvent
    if (pre.event) {
      announced++
      assert(text.includes(pre.event.name), `preview names the event (${pre.event.name})`)
      e.mobs = []
      e._spawnExploreWave(pre.wave)
      if (e.waveEvent?.id === pre.event.id) matched++
    }
    if (pre.wave % 3 === 0) assert(pre.event === null, 'no event announced on elite waves')
  }
  assert(announced > 0 && matched === announced, `announced events are the ones that spawn (${matched}/${announced})`)
}

// ---------------------------------------------------------------- loot feed merge
{
  const e = explore(1)
  e.lootFeed = []
  for (let i = 0; i < 6; i++) {
    e._pushLootFeed('', '#ffd670', null, { kind: 'gold', amount: 10, unit: '星幣 +' })
    e._pushLootFeed('', '#72ebff', null, { kind: 'crystal', amount: 2, unit: '星晶 +' })
  }
  assert(e.lootFeed.length === 2, 'alternating gold / crystal pickups merge into 2 lines')
  assert(e.lootFeed.find((x) => x.kind === 'gold').amount === 60 && e.lootFeed.find((x) => x.kind === 'crystal').amount === 12, 'amounts add up')
}

// ---------------------------------------------------------------- damage number fan-out
{
  const e = explore(1)
  e.floatingTexts = []
  for (let i = 0; i < 6; i++) e._spawnFloatingText(String(100 + i), 50, 40, '#fff', 14, false, false, 'dmg')
  const xs = e.floatingTexts.map((t) => t.x)
  const ys = e.floatingTexts.map((t) => t.y)
  assert(Math.max(...xs) - Math.min(...xs) > 4, 'burst on one spot spreads sideways')
  assert(Math.min(...ys) < 40 - 2, 'and steps upward')
}

// ---------------------------------------------------------------- CP report and best gear
{
  store.clear()
  const e = new GameEngine()
  e.gold = 999999
  e.crystals = 99999
  const rand = mulberry32(5)
  for (let i = 0; i < 14; i++) e.inventory.push(C.generateItem(4, 'epic', null, 0, null, rand))
  const r = e.getCpReport()
  assert(r.cp === e._computeStats().cp, 'report CP matches stats')
  assert(Math.abs(r.parts.reduce((a, p) => a + p.value, 0) - r.cp) <= 3, 'CP parts add up to CP')
  assert(r.advice.length > 0 && r.advice.every((a, i, arr) => i === 0 || !(a.affordable && !arr[i - 1].affordable)), 'advice ranks affordable actions first')
  const eq = r.advice.find((a) => a.type === 'equip')
  if (eq) {
    const before = e._computeStats().cp
    e.equipItem(eq.itemId)
    assert(e._computeStats().cp - before === eq.gain, 'equip advice gain is exact')
  }
  const enh = e.getCpReport().advice.find((a) => a.type === 'enhance' && a.affordable && a.successRate >= 100)
  if (enh) {
    const before = e._computeStats().cp
    e.enhanceSlot(enh.slot)
    assert(e._computeStats().cp - before === enh.gain, 'enhance advice gain is exact')
  }
  const res = e.autoEquipBest()
  assert(res.swaps >= 0 && e.getCpReport().upgradeCount === 0, 'one-click best gear leaves no bag upgrade')
  const again = e.autoEquipBest()
  assert(again.swaps === 0 && again.gain === 0, 'second click is a no-op')
}

// ---------------------------------------------------------------- one-click set loadouts
{
  store.clear()
  const e = new GameEngine()
  const rand = mulberry32(21)
  for (let i = 0; i < 40; i++) e.inventory.push(C.generateItem(4, i % 2 ? 'legendary' : 'epic', null, 0, null, rand))
  const before = e._computeStats().cp
  const { current, options } = e.getSetLoadouts()
  assert(current === before, 'loadouts report the current CP')
  const loose = options.find((o) => o.kind === 'loose')
  assert(loose && loose.sets.length >= 0, 'a loose option is always offered')
  const sets = options.filter((o) => o.kind === 'set')
  assert(sets.length >= 4, `set options offered (${sets.length})`)
  assert(options.filter((o) => o.best).length >= 1, 'the highest-CP option is flagged')
  for (const o of sets) {
    assert(o.sets[0]?.setId === o.setId && o.sets[0].count >= 2, `${o.setId}: build wears its own set first (${o.label})`)
  }
  const pick = sets.find((o) => o.sets[0].count === 4) || sets[0]
  const invCount = e.inventory.length
  const res = e.equipLoadout(pick.items, pick.label)
  assert(e._computeStats().cp === pick.cp, `wearing ${pick.label} gives the previewed CP`)
  assert((e._getGearSetCounts()[pick.setId] || 0) === pick.sets[0].count, 'set piece count matches the preview')
  assert(e.inventory.length === invCount && res.swaps === pick.swaps, 'swapped-out gear goes back to the bag, nothing lost')
  const again = e.getSetLoadouts().options.find((o) => o.id === pick.id)
  assert(again.swaps === 0 && again.delta === 0, 'the worn build shows as worn')
  const back = e.getSetLoadouts().options.find((o) => o.kind === 'loose')
  e.equipLoadout(back.items, '散裝')
  assert(e._computeStats().cp === back.cp, 'switching to loose gives its previewed CP')
}

// ---------------------------------------------------------------- auto-spend skill points
{
  store.clear()
  const e = new GameEngine()
  e.skillPoints = 12
  const equipped = e.loadout.filter(Boolean)
  const res = e.autoSpendSkillPoints()
  assert(res.spent === 12 && e.skillPoints === 0, 'every skill point is spent')
  const lv = equipped.map((id) => e.skillLevels[id] || 1)
  assert(Math.max(...lv) - Math.min(...lv) <= 1, `levels stay even across the loadout (${lv.join('/')})`)
  assert(Object.keys(e.skillLevels).every((id) => equipped.includes(id) || (e.skillLevels[id] || 1) === 1), 'only equipped skills are raised')
  e.skillPoints = 40
  e.autoSpendSkillPoints()
  const lv2 = equipped.map((id) => e.skillLevels[id] || 1)
  assert(lv2.every((l) => l >= 5), 'every equipped skill reaches the Lv.5 cooldown breakpoint first')
  assert(lv2.every((l) => l <= 10), 'never past Lv.10')
  e.skillPoints = 500
  e.autoSpendSkillPoints()
  assert(equipped.every((id) => e.skillLevels[id] === 10) && e.skillPoints > 0, 'stops at max level and keeps leftover points')
}

console.log(`\n${failed ? `${failed} FAILED` : 'all passed'} (${passed} passed)`)
if (failed) process.exit(1)
