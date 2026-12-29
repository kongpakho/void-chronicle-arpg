import assert from 'node:assert/strict'
import {Duel, emptyInput, enemy, frame, hpMax, HZ, MEMORY} from '../../src/three/echo/combat.ts'
import {sigil, relics} from '../../src/three/echo/sigils.ts'

const tested = new Set()
const target = (x = 0, z = 2) => ({...enemy('astron', x, z, 100), speed:0})
const step = (g, keys = {}) => g.step({...emptyInput(), ...keys})
function wait(g, ticks) {
  for (let i = 0; i < ticks; i++) step(g)
}
function check(id, verify, style = relics[id][2] === 'shift' ? 'blade' : 'shift') {
  // Test each school on a different path: affinity only affects the draft.
  const g = new Duel(0, style)
  const m = target()
  g.hero = frame(0, 0)
  g.mode = 'fight'
  g.enemies = [m]
  if (id !== sigil.vow) g.active.add(id)
  try {
    verify(g, m)
    if (style !== relics[id][2]) tested.add(id)
  } catch (err) {
    throw new Error('Failed sigil ' + relics[id][0] + ' on ' + style, {cause:err})
  }
}
function swing(g, combo = 0, ghost = false) {
  const start = g.damageDealt
  g.slash({...g.hero, combo}, ghost)
  return g.damageDealt - start
}
function parry(g, m, age = 0) {
  step(g, {parry:true})
  g.hero.age = age
  g.incoming(m)
}
function summon(g, x = 0, z = 0) {
  g.history = Array.from({length:MEMORY}, () => frame(x, z))
  step(g, {echo:true})
  assert(g.canSkill)
}

check(sigil.ember, (g, m) => {
  g.health = 40
  g.wound(m, m.hp, 0)
  g.wound(m, 80, 0)
  assert.equal(g.health, 52)
})
check(sigil.feather, g => {
  step(g, {dash:true})
  assert.equal(g.dashCD, .52)
})
check(sigil.night, (g, m) => {
  g.incoming(m)
  assert.equal(g.health, hpMax - 17)
})
check(sigil.beam, (g, m) => {
  m.z = 3 + m.radius
  assert.equal(swing(g), 24)
  m.z += .01
  assert.equal(swing(g), 0)
})
check(sigil.chase, g => {
  step(g, {x:1})
  assert(Math.abs(g.hero.x * HZ / 5.05 - 1.30) < .005)
})
check(sigil.vow, g => {
  g.mode = 'choice'
  g.health = 5
  g.choices = [sigil.vow]
  g.choose(sigil.vow)
  assert.equal(g.health, hpMax)
  assert(g.spent.has(sigil.vow))
})
check(sigil.shelter, (g, m) => {
  parry(g, m) // A successful guard must not consume the shield.
  wait(g, HZ)
  g.incoming(m)
  assert.equal(g.health, hpMax)
  assert(g.spent.has(sigil.shelter))
  assert.equal(g.events.filter(e => e.kind === 'shelter').length, 1)
  wait(g, HZ)
  g.incoming(m)
  assert.equal(g.health, hpMax - m.power)
  g.encounter()
  assert.equal(g.spent.size, 0)
  g.mode = 'fight'
  g.incoming(g.enemies[0])
  assert.equal(g.health, hpMax - m.power)
})
check(sigil.rebirth, (g, m) => {
  g.health = 10
  g.incoming(m)
  assert.equal(g.health, 1)
  assert(g.spent.has(sigil.rebirth))
  assert.equal(g.events.filter(e => e.kind === 'rebirth').length, 1)
  wait(g, 2 * HZ - 1)
  g.incoming(m)
  assert.equal(g.mode, 'fight')
  step(g)
  g.incoming(m)
  assert.equal(g.mode, 'lost')
})
check(sigil.rebirth, (g, m) => {
  g.active.add(sigil.frost)
  g.health = 1
  g.incoming(m)
  assert.equal(g.health, 1)
  assert.equal(g.slowTicks, 0)
  assert(!g.events.some(e => e.kind === 'damage'), 'no negative zero damage')
})
check(sigil.comet, g => {
  step(g, {dash:true, x:1})
  wait(g, 30)
  g.hero = frame(0, 0)
  g.slash(frame(-5, 0), true)
  assert.equal(swing(g), 48)
  assert.equal(swing(g), 24)
})

// Fresh targets avoid pairing an ordinary swing with an earlier ghost hit.
for (const [id, combo, ghost, hp, damage] of [
  [sigil.binary, 0, true, 120, 36], [sigil.binary, 0, false, 120, 24],
  [sigil.dawn, 2, false, 120, 86], [sigil.dawn, 1, false, 120, 27],
  [sigil.crescendo, 2, true, 120, 62], [sigil.crescendo, 2, false, 120, 43],
  [sigil.lastHour, 0, false, 59, 41], [sigil.lastHour, 0, false, 60, 24],
  [sigil.zenith, 0, false, 90, 32], [sigil.zenith, 0, false, 89, 24],
]) check(id, g => {
  g.health = hp
  assert.equal(swing(g, combo, ghost), damage)
})

check(sigil.mirror, (g, m) => {
  g.health = 40
  parry(g, m)
  assert.equal(g.health, 56)
})
check(sigil.corona, (g, m) => {
  const inside = target(3.8, 0), outside = target(-3.81, 0)
  g.enemies.push(inside, outside)
  parry(g, m)
  assert.equal(m.max - m.hp, 52 + 60)
  assert.equal(inside.max - inside.hp, 60)
  assert.equal(outside.hp, outside.max)
})
check(sigil.watch, g => {
  step(g, {parry:true})
  assert.equal(g.parryCD, .75)
})
check(sigil.rebound, (g, m) => {
  g.dashCD = .7
  parry(g, m)
  assert.equal(g.dashCD, 0)
})
check(sigil.tempered, (g, m) => {
  parry(g, m)
  assert.equal(m.max - m.hp, 92)
})
check(sigil.harvest, g => {
  g.health = 40
  g.enemies.push(target(1, 2))
  swing(g, 2, true)
  swing(g, 1)
  assert.equal(g.health, 40)
  swing(g, 2)
  assert.equal(g.health, 52)
})
check(sigil.sundering, g => {
  const shield = enemy('warden', 0, 2)
  shield.yaw = Math.PI
  g.enemies = [shield]
  assert.equal(swing(g), 5)
  assert.equal(shield.stun, 0)
  assert.equal(swing(g, 2), 43)
  assert(shield.stun > 0)
})
check(sigil.falcon, g => {
  summon(g)
  assert(!g.riposte)
  step(g, {swap:true})
  step(g, {attack:true})
  assert.equal(g.hero.combo, 2)
  wait(g, 20)
  assert(g.events.some(e => e.kind === 'riposte'))
  assert(!g.riposte)
})
check(sigil.falcon, g => {
  summon(g)
  step(g, {swap:true, attack:true})
  assert.equal(g.hero.combo, 2, 'F and J together must empower this swing')
  wait(g, 20)
  assert.equal(g.events.filter(e => e.kind === 'riposte').length, 1)
  assert(!g.riposte)
}, 'blade')
for (const age of [.41, .42]) check(sigil.resolve, (g, m) => {
  parry(g, m, age)
  assert.equal(g.counters, Number(age < .42))
})

for (const flank of [false, true]) {
  const pair = g => {
    swing(g)
    g.slash(flank ? frame(0, 4, Math.PI) : g.hero, true)
  }
  check(sigil.chord, g => {
    pair(g)
    assert.equal(g.damageDealt, 24 + 18 + (flank ? 32 : 16) + 22)
  })
  check(sigil.cross, g => {
    g.health = 40
    pair(g)
    assert.equal(g.health, flank ? 60 : 40)
  })
}
for (const [style, limit] of [['blade', 42], ['focus', 57]]) {
  for (const gap of [limit, limit + 1]) check(sigil.harmony, g => {
    swing(g)
    wait(g, gap)
    swing(g, 0, true)
    assert.equal(g.syncs, Number(gap === limit))
  }, style)
}
check(sigil.passage, g => {
  g.parryCD = g.dashCD = .5
  swing(g)
  assert.equal(g.parryCD + g.dashCD, 1)
  swing(g, 0, true)
  assert.equal(g.parryCD + g.dashCD, 0)
})
check(sigil.reflux, g => {
  summon(g)
  wait(g, MEMORY - 1)
  assert(g.hasEcho)
  step(g, {echo:true})
  assert.equal(g.echoes, 2)
})
check(sigil.fountain, g => {
  g.health = 40
  summon(g)
  wait(g, HZ)
  assert.equal(g.health, 58)
})
check(sigil.veil, g => {
  summon(g)
  step(g, {swap:true})
  assert.equal(g.invulnerable, .65)
})
check(sigil.aurora, g => {
  g.health = 40
  summon(g)
  assert.equal(g.health, 40)
  step(g, {swap:true})
  step(g, {swap:true})
  assert.equal(g.health, 65)
})
check(sigil.eclipse, (g, m) => {
  summon(g)
  g.incoming(m)
  assert.equal(g.health, hpMax - 12)
  wait(g, MEMORY - 1)
  g.incoming(m)
  assert.equal(g.health, hpMax - 12 - 24)
})
for (const arrow of [false, true]) check(sigil.eclipse, (g, m) => {
  summon(g)
  wait(g, MEMORY - 2)
  if (arrow) g.arrows.push({x:0,z:0,yaw:0,remaining:2,owner:m})
  else {
    m.moves = 1 // circular attack
    g.warn(m)
    m.warning.time = 1 / HZ
  }
  step(g)
  assert.equal(g.echo, null)
  assert.equal(g.health, hpMax - 12, 'last replay tick still protects')
})

// Check actual enemy time, including the activation tick for summons.
for (const [id, ticks, style] of [
  [sigil.winter, 90, 'shift'], [sigil.winter, 210, 'focus'],
  [sigil.frost, 90, 'shift'], [sigil.stillness, 60, 'shift'],
]) check(id, (g, m) => {
  const clock = target(5, 4)
  g.enemies.push(clock)
  if (id === sigil.winter) summon(g)
  else if (id === sigil.frost) g.incoming(m)
  else parry(g, m)
  wait(g, ticks - Number(id === sigil.winter))
  const normal = Number(id === sigil.stillness) // step to enter guard
  assert(Math.abs((100 - clock.cooldown) * HZ - (ticks / 2 + normal)) < 1e-7)
  assert.equal(g.slowTicks, 0)
  const before = clock.cooldown
  wait(g, 4)
  assert(Math.abs((before - clock.cooldown) * HZ - 4) < 1e-7)
}, style)

// The origin of each effect is (0,0). A second target's body overlaps the
// blast but its center is just beyond the radius. Damage must happen once.
for (const [id, delay, radius, damage] of [
  [sigil.mine, 48, 2, 24], [sigil.aftershock, 72, 3, 52],
  [sigil.rupture, 36, 2.5, 32], [sigil.wake, 60, 4, 70],
  [sigil.finale, MEMORY - 1, 3, 54],
]) check(id, (g, m) => {
  if (id === sigil.mine) step(g, {dash:true, z:1})
  else if (id === sigil.rupture) {
    g.hero = frame(0, -2)
    m.z = 0
    swing(g)
    swing(g, 0, true)
  } else {
    g.hero = frame(0, -4)
    summon(g)
    if (id === sigil.aftershock) step(g, {swap:true})
  }
  const inside = target(radius, 0), outside = target(-radius - .01, 0)
  g.enemies = [inside, outside]
  wait(g, delay - 1)
  assert.equal(inside.hp, inside.max)
  step(g)
  assert.equal(inside.hp, inside.max - damage)
  wait(g, 5)
  assert.equal(inside.hp, inside.max - damage)
  assert.equal(outside.hp, outside.max)
  assert.equal(g.bombs.length, 0)
})

// Interactions at the two-sigil limit: only a real injury can spend the
// extra life, and a shorter slow must not overwrite an ongoing long slow.
check(sigil.shelter, (g, m) => {
  g.active.add(sigil.rebirth)
  g.health = 5
  g.incoming(m)
  assert.equal(g.health, 5)
  wait(g, HZ)
  g.incoming(m)
  assert.equal(g.health, 1)
  step(g, {dash:true})
  assert(g.invulnerable > 1.9)
})
check(sigil.winter, (g, m) => {
  g.active.add(sigil.frost)
  summon(g)
  const remaining = g.slowTicks
  assert(remaining > 90)
  g.incoming(m)
  assert.equal(g.slowTicks, remaining)
}, 'focus')

assert.deepEqual([...tested].sort((a,b) => a-b), relics.map((_, id) => id))
console.log('Echo sigils: ' + tested.size + ' individual effects, thresholds, timing, blast radii and cross-path activation passed')
