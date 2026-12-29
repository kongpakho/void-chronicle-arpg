import assert from 'node:assert/strict'
import {
  Duel, bounds, danger, dist, emptyInput, hpMax, HZ, MEMORY, pathInfo, relics, STEP
} from '../../src/three/echo/combat.ts'
import {sigil} from '../../src/three/echo/sigils.ts'

const paths = ['blade', 'shift', 'focus']
const seeds = 256
const expectedSkill = {blade:'cleave', shift:'swap', focus:'rewind'}
const nextPath = style => paths[(paths.indexOf(style) + 1) % paths.length]
assert.deepEqual(Object.keys(pathInfo).sort(), [...paths].sort())
assert.equal(relics.length, 40)
assert.equal(new Set(relics.map(([name]) => name)).size, relics.length)
for (const [name, description, school] of relics) {
  assert(name.trim() && description.trim())
  assert(school === 'common' || paths.includes(school))
}

function checkOffer(g, excluded = []) {
  assert.equal(g.mode, 'choice')
  assert.equal(g.choices.length, 3)
  assert.equal(new Set(g.choices).size, 3)
  for (const id of g.choices) {
    assert(Number.isInteger(id) && id >= 0 && id < relics.length)
    assert(!g.active.has(id) && !excluded.includes(id))
    if (g.wave === 1) assert(id !== sigil.sundering && id !== sigil.ember)
    if (g.health >= hpMax - 35) assert.notEqual(id, sigil.vow)
  }
  const schools = new Set(g.choices.map(id => relics[id][2]))
  assert(schools.size === 3 && schools.has('common') && schools.has(g.style))
}

function redraw(g) {
  const first = [...g.choices]
  const before = [g.wave, g.health, g.time, ...g.active]
  assert.equal(g.canReroll, true)
  assert.equal(g.reroll(), true)
  checkOffer(g, first)
  assert.equal(g.canReroll, false)
  const second = [...g.choices]
  assert.equal(g.reroll(), false)
  g.choose(first[0]) // A queued click on a replaced card cannot grant it.
  assert.equal(g.mode, 'choice')
  assert.deepEqual(g.choices, second)
  assert.deepEqual([g.wave, g.health, g.time, ...g.active], before)
}

function ready(g) {
  assert.equal(g.mode, 'ready')
  assert.equal(g.canSkill, false)
  assert.equal(g.canReroll, false)
  assert.equal(g.reroll(), false)
  assert.equal(g.echo, null)
  assert.equal(g.twin, null)
  assert.equal(g.rewindPoint, null)
  assert.equal(g.riposte, false)
  assert.equal(g.slowTicks, 0)
  assert.equal(g.echoTime + g.dashCD + g.parryCD, 0)
  for (const items of [g.history, g.playback, g.arrows, g.bombs, g.events, g.choices]) assert.equal(items.length, 0)
  const style = g.style
  assert.equal(g.equip('unknown'), false)
  assert.equal(g.equip(nextPath(style)), true)
  assert.equal(g.style, nextPath(style))
  assert.equal(g.equip(style), true)
  assert.equal(g.style, style)
}

// Use only ordinary movement, attack, parry, replay and F inputs in combat.
function play(style, seed, {practice = false, rotate = false} = {}) {
  const g = practice ? Duel.practice(style) : new Duel(seed, style)
  const label = style + ' ' + (practice ? 'practice' : 'seed ' + seed)
  const offers = [], picks = [], phases = new Set(), rooms = new Set()
  const redrawWave = Math.floor(seed / 3) % 3 // independent of the chosen card
  // A flawless run should never be offered a redundant full heal. Alternate
  // with an exposed opening and guard only at the forge to exercise low HP.
  const exposed = !practice && seed % 2 === 0
  let uses = 0
  ready(g)
  assert.equal(g.style, style)
  assert.equal(g.health, hpMax)
  assert.equal(g.time + g.active.size + g.kills + g.echoes + g.counters + g.syncs + g.damageDealt, 0)
  assert.equal(g.wave, practice ? 2 : 0)
  for (let i = 0; i < HZ * 120 && g.mode !== 'won' && g.mode !== 'lost'; i++) {
    if (g.mode === 'choice') {
      checkOffer(g)
      assert.equal(g.equip(nextPath(style)), false)
      assert.equal(g.canReroll, redrawWave >= g.wave)
      offers.push([...g.choices])
      if (redrawWave === g.wave) {
        redraw(g)
        offers.push([...g.choices])
      } else if (!g.canReroll) assert.equal(g.reroll(), false)
      g.choose(-1)
      assert.equal(g.mode, 'choice')
      const pick = g.choices[(seed + g.wave) % 3]
      picks.push(pick)
      const restored = pick === sigil.vow ? hpMax : Math.min(g.health + 35, hpMax)
      g.choose(pick)
      g.choose(pick) // Double-clicking must not skip the next room.
      ready(g)
      assert.equal(g.health, restored)
      assert.equal(g.wave, picks.length)
      if (rotate) {
        style = nextPath(style)
        assert.equal(g.equip(style), true)
      }
      assert.deepEqual([...g.active], picks)
      assert.equal(g.style, style)
    }
    rooms.add(g.wave)
    if (g.wave === 2) phases.add(g.enemies[0].phase)
    const target = g.enemies.filter(m => m.hp).sort((a,b) => dist(a,g.hero) - dist(b,g.hero))[0]
    const k = {...emptyInput(), attack:true, echo:g.hasEcho, swap:g.canSkill && g.echoTime >= HZ}
    if (target && dist(target, g.hero) > 1.5) {
      k.x = Math.sign(target.x - g.hero.x)
      k.z = Math.sign(target.z - g.hero.z)
    }
    k.parry = (!exposed || g.wave === 2) && g.parryCD <= STEP && g.enemies.some(m =>
      m.warning && m.warning.time < .19 && danger(m.warning, g.hero))
    if (exposed && i < MEMORY) {
      k.x = k.z = 0
      k.attack = i === 0
      k.echo = false
    }
    const start = g.mode === 'ready'
    g.step(k)
    if (start) {
      assert.equal(g.equip(nextPath(style)), false)
      assert.equal(g.style, style)
      assert.equal(g.reroll(), false)
    }
    if (k.swap) {
      assert(g.events.some(e => e.kind === expectedSkill[style]), label)
      assert.equal(g.canSkill, false)
      assert(++uses <= g.echoes)
    }
    g.events.length = 0
    assert(g.history.length <= MEMORY && g.playback.length <= MEMORY && g.active.size <= 2)
    assert(g.health >= 0 && g.health <= hpMax)
    for (const f of [g.hero, g.echo, g.twin]) {
      if (f) assert(Math.abs(f.x) <= bounds.x && Math.abs(f.z) <= bounds.z, label)
    }
  }
  assert.equal(g.mode, 'won', label)
  assert.deepEqual([...rooms], practice ? [2] : [0, 1, 2])
  assert.deepEqual([...phases], [1, 2, 3])
  assert(uses > 0 && g.syncs > 0, label)
  assert.equal(g.kills, practice ? 1 : 8)
  assert.equal(g.active.size, practice ? 0 : 2)
  assert.equal(g.reroll(), false)
  return {offers, picks, uses, health:g.health, time:g.time, syncs:g.syncs, counters:g.counters}
}

for (const style of paths) {
  const first = play(style, 0)
  const equipped = new Set(first.picks)
  for (let seed = 1; seed < seeds; seed++) {
    for (const id of play(style, seed).picks) equipped.add(id)
  }
  assert.equal(equipped.size, relics.length, 'Every sigil must be obtainable by ' + style)
  play(style, 0, {practice:true})
  // New runs with the same inputs must not inherit the previous run's state.
  assert.deepEqual(play(style, 0), first)
}
play('blade', 9, {rotate:true})
console.log(`Echo runs: ${paths.length * seeds} full runs, 40 sigils, reroll limits, path changes, practice and replay determinism passed`)
