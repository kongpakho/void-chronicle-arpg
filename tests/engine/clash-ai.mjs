import assert from 'node:assert/strict'
import {frame, face, danger, dist, emptyInput, hpMax, HZ, STEP} from '../../src/three/echo/combat.ts'
import {blocked, rayLimit} from '../../src/three/echo/courts.ts'
import {Clash} from '../../src/three/echo/clash.ts'

// Observe contacts including those that roll immunity absorbs. Keep the real
// player controller, stagger handling, collision separation and projectile clock.
class Arena extends Clash {
  contacts = []
  incoming(m, mark) {
    this.contacts.push({kind:m.kind, time:this.time, immune:this.invulnerable>0, mark:!!mark})
    super.incoming(m, mark)
  }
}
function arena(wave, phase = 1) {
  const g = new Arena()
  while (g.wave < wave) {
    g.mode = 'fight'
    for (const m of g.enemies) g.wound(m, m.hp, 0)
    until(g, () => g.mode === 'choice')
    g.choose(g.choices[0])
  }
  g.mode = 'fight'
  if (wave === 2) g.enemies[0].phase = phase
  return g
}
function advance(g, ticks, input = {}) {
  for (let n = 0; n < ticks; n++) g.step({...emptyInput(), ...input})
}
function until(g, done, limit = HZ * 5) {
  for (let n = 0; !done(); n++) {
    assert(n < limit && g.mode === 'fight', 'expected AI action at ' + g.time)
    advance(g, 1)
  }
}
function wind(g, type) {
  const m = g.enemies[0]
  until(g, () => m.warning !== null)
  assert.equal(m.warning.type, type)
  return m.warning
}

// The lane stays fixed even though the shield travels down it. Being
// invulnerable still routes a contact to the precision-dodge handler.
for (const response of ['hit', 'step', 'roll', 'parry']) {
  const g = arena(0), [m] = g.enemies
  const w = wind(g, 'line')
  const lock = [w.x,w.z,w.yaw,w.radius,w.reach]
  if (response === 'step') {
    g.hero.x += Math.cos(w.yaw)*(w.radius+.01)
    g.hero.z -= Math.sin(w.yaw)*(w.radius+.01)
  }
  until(g, () => w.time <= .042)
  assert.deepEqual([w.x,w.z,w.yaw,w.radius,w.reach], lock)
  assert(m.z > w.z + .5)
  assert.equal(g.contacts.length, 0)
  advance(g, 1, {dash:response === 'roll', parry:response === 'parry'})
  until(g, () => !m.warning)
  assert.equal(g.contacts.length, Number(response !== 'step'))
  assert.equal(g.health, response === 'hit' ? hpMax - m.power : hpMax)
  if (response === 'roll') {
    assert(g.contacts[0].immune)
    assert.equal(g.evades, 1)
  }
  if (response === 'parry') {
    assert.equal(g.counters, 1)
    assert(m.stun > 0)
    wind(g, 'line') // the interrupted sweep cannot resume
  } else {
    wind(g, 'arc')
    until(g, () => !m.warning)
    const yaw = m.yaw
    advance(g, HZ, {x:1})
    assert.equal(m.yaw, yaw)
    assert.equal(m.warning, null)
  }
}
{
  const g = arena(0), [m] = g.enemies
  const w = wind(g, 'line')
  g.slowTicks = 48
  advance(g, 48)
  assert(Math.abs(w.full - w.time - 24*STEP) < 1e-8)
  m.warning = null // cancellation with no new pose
  advance(g, 15)
  assert.equal(m.warning, null)
  assert.equal(g.contacts.length, 0)
  wind(g, 'line')
}

// The archer actually changes bearing. No second wind-up obscures the first,
// no hidden second arrow, and leaving the ray dodges the travelling shot.
{
  const g = arena(1), [spear, bow] = g.enemies
  const warnings = []
  for (let n = 0; n < HZ * 9; n++) {
    advance(g, 1)
    assert(!(spear.warning && bow.warning))
    assert(g.arrows.length <= 1)
    const w = spear.warning ?? bow.warning
    if (w && w.full === w.time) warnings.push(w.type)
  }
  assert.deepEqual(warnings.slice(0, 4), ['line','arrow','arc','arrow'])
  assert(Math.cos(face(g.hero, spear) - face(g.hero, bow)) < -.5)
  assert.deepEqual(g.contacts.slice(0, 4).map(h=>h.kind), ['lancer','archer','lancer','archer'])
}
{
  const g = arena(1), [spear, bow] = g.enemies
  spear.hp = 0
  until(g, () => !!bow.warning)
  const w = bow.warning
  g.hero = frame(-4, -4)
  until(g, () => !!g.arrows.length)
  const [arrow] = g.arrows
  assert.equal(arrow.yaw, w.yaw)
  assert(danger(w, arrow) && !danger(w, g.hero))
  until(g, () => !g.arrows.length)
  assert.equal(g.contacts.length, 0)
}
{
  const g = arena(1)
  g.enemies[1].hp = 0
  wind(g, 'line')
  until(g, () => !g.enemies[0].warning)
  wind(g, 'arc')
}

for (const [phase, pattern] of [[1,['arc']], [2,['line','arc']], [3,['line','arc','circle']]]) {
  const g = arena(2, phase), [king] = g.enemies
  for (const type of pattern) {
    const w = wind(g, type), count = g.contacts.length
    until(g, () => w.time <= STEP + 1e-10)
    assert.equal(g.contacts.length, count)
    assert(danger(w, g.hero))
    advance(g, 1)
    assert.equal(g.contacts.length, count + 1)
    assert.equal(king.warning, null)
  }
  advance(g, HZ)
  assert.equal(king.warning, null, 'a full second to counter after the chain')
}
for (const [art, combo, held, fast] of [
  ['quick', 2, 0, true], ['quick', 1, 0, false],
  ['charge', 2, .61, true], ['charge', 2, .60, false],
]) {
  const g = arena(2, 2), [king] = g.enemies
  until(g, () => g.contacts.length === 2)
  until(g, () => king.cooldown <= STEP + 1e-10)
  Object.assign(g.hero, {pose:'swing', art, combo, held})
  g.advance(king, STEP)
  assert.equal(king.warning.type, 'circle')
  assert.equal(king.warning.full < .75, fast)
}
{
  const g = arena(2), [king] = g.enemies
  wind(g, 'arc')
  g.wound(king, 450, 0)
  assert.equal(king.phase, 2)
  assert(g.brand)
  while (g.brand) {
    advance(g, 1)
    assert.equal(king.warning, null)
  }
  assert.deepEqual(g.contacts.map(c=>c.mark), [true])
  wind(g, 'line')
  until(g, () => !king.warning)
  king.stun = .25 // a break in the gap between the two hits
  wind(g, 'line')
  assert.equal(g.contacts.length, 2)
}

function inside(court,m){
  const x=Math.abs(m.x),z=Math.abs(m.z)
  assert(x<=court.x+1e-7 && z<=court.z+1e-7 && x+z<=court.x+court.z-court.cut+1e-7)
  for(const b of court.blocks)assert(dist(m,b)>=b.r+m.radius-1e-6)
  assert(Number.isFinite(m.yaw))
}

// Put a pillar behind the hero and step aside. Both charging enemies stop
// on the stone, emit a single impact away from it and lose their follow-up.
for(const wave of [0,1]){
  const g=arena(wave), [m,bow]=g.enemies
  if(bow)bow.hp=0
  const b=g.court.blocks[1]
  Object.assign(m,{x:b.x-4,z:b.z,yaw:Math.PI/2,cooldown:0})
  g.hero=frame(b.x-b.r-.5,b.z)
  const w=wind(g,'line')
  assert(Math.abs(w.reach-(4-b.r))<1e-6)
  advance(g,28,{z:-1})
  until(g,()=>!m.warning)
  const impacts=g.events.filter(e=>e.kind==='wall')
  assert.equal(impacts.length,1)
  assert(impacts[0].normal.x<-.99)
  assert.equal(g.contacts.length,0)
  assert(m.stun>.8 && m.pose==='stagger')
  assert(Math.abs(dist(m,b)-b.r-m.radius)<1e-6)
  advance(g,42)
  assert.equal(m.warning,null)
  assert.equal(m.moves,1)
}

// Sitting still across a column should not bait repeated free stuns. Test
// both approach directions at each post, including the narrower lancer.
for(const wave of [0,1])for(const index of [0,1])for(const side of [-1,1]){
  const g=arena(wave), [m,bow]=g.enemies, b=g.court.blocks[index]
  if(bow)bow.hp=0
  m.x=b.x-side*(b.r+m.radius+.65)
  m.z=b.z
  g.hero=frame(b.x+side*(b.r+.39+.65),b.z)
  m.yaw=face(m,g.hero)
  advance(g,HZ*12)
  assert(g.health<hpMax,'a stationary hero must eventually be reached')
  assert.equal(g.events.filter(e=>e.kind==='wall').length,0)
}

// A hidden target forces a real detour in both pillar layouts.
// A bow may draw only after the new ray is clear.
for(const wave of [0,1]){
  const g=arena(wave)
  const m=g.enemies.at(-1)
  if(wave===1)g.enemies[0].hp=0
  const b=g.court.blocks[0]
  Object.assign(m,{x:b.x-3.25,z:b.z,yaw:Math.PI/2,cooldown:0})
  g.hero=frame(b.x+2.9,b.z)
  assert(blocked(g.court,m,g.hero))
  let detour=0
  until(g,()=>{
    inside(g.court,m)
    detour=Math.max(detour,Math.abs(m.z-b.z))
    return !!m.warning
  },HZ*9)
  assert(detour>b.r)
  assert(!blocked(g.court,m,g.hero))
  assert.equal(m.warning.type,wave?'arrow':'line')
  assert(danger(m.warning,g.hero))
}

// Even without the lancer, a cornered archer seeks an interior firing post.
for(const side of [-1,1]){
  const g=arena(1), [spear,bow]=g.enemies, {x,z,cut}=g.court
  spear.hp=0
  Object.assign(bow,{x:side*(x-cut/2),z:z-cut/2,cooldown:1})
  g.hero=frame(bow.x-side*1.8,bow.z-1.8)
  bow.yaw=face(bow,g.hero)
  until(g,()=>!!bow.warning)
  assert(Math.abs(bow.x)+Math.abs(bow.z)<x+z-cut-1)
  assert(!blocked(g.court,bow,g.hero))
}

{
  const g=arena(1), [spear,bow]=g.enemies
  spear.hp=0
  const b=g.court.blocks[1]
  Object.assign(bow,{x:b.x-5,z:b.z,yaw:Math.PI/2,cooldown:0})
  g.hero=frame(b.x-2,b.z)
  advance(g,1)
  const w=bow.warning
  assert.equal(w.type,'arrow')
  assert.equal(w.reach,rayLimit(g.court,bow,w.yaw,16))
  g.hero=frame(b.x+2,b.z)
  until(g,()=>g.arrows.length>0)
  until(g,()=>!g.arrows.length)
  assert.equal(g.contacts.length,0)
}

// Disjoint duels have their own plans, even across stagger and chase cycles.
for (const wave of [0,1,2]) {
  const g = arena(wave)
  for (let i = 0; i < HZ*20; i++) {
    g.invulnerable = 1
    advance(g, 1, {x:Math.cos(i*.018), z:Math.sin(i*.018)})
    for (const m of g.enemies) {
      inside(g.court,m)
    }
  }
  assert(g.enemies.every(m => m.moves > 0))
}
console.log('Clash AI: fixed lanes, guard, dodge, flanking, phases, detours, real cover and charge collisions passed')
