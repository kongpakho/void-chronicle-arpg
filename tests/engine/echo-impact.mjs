import assert from 'node:assert/strict'
import {
  Duel, dist, emptyInput, enemy, frame, hpMax, HZ, MEMORY, SLASH_HALF_ARC, STEP,
} from '../../src/three/echo/combat.ts'
import {hitStop} from '../../src/three/echo/impact.ts'
import {Direction} from '../../src/three/echo/direction.ts'

function near(actual, expected) {
  assert(Math.abs(actual-expected)<1e-9, actual+' should be close to '+expected)
}
function run(g, ticks, keys={}) {
  for (let i=0;i<ticks;i++) g.step({...emptyInput(),...keys})
}
function one(g, kind) {
  const events = g.events.filter(e=>e.kind===kind)
  assert.equal(events.length,1,kind)
  return events[0]
}
function arena(kind, style='shift') {
  const g = kind==='astron' ? Duel.practice(style) : new Duel(0,style)
  // Stop pursuit and automatic attacks to isolate sword travel and impulses.
  const m = enemy(kind,1.2,1.6,1000)
  m.speed = 0
  g.hero = frame(0,0)
  g.enemies = [m]
  return {g,m}
}

// Hold J through one combo. Contact stays at the near side of the target's
// pre-impact position even after recoil moves the target away.
{
  const {g,m} = arena('lancer')
  const ticks = []
  for (let i=1;i<=90;i++) {
    const {x,z} = m
    g.events.length = 0
    run(g,1,{attack:true})
    if (!g.hero.hit) {
      assert.equal(g.events.length,0)
      continue
    }
    const c = ticks.length, blade = one(g,'blade'), hit = one(g,'hit')
    ticks.push(i)
    assert.equal(g.history.at(-1).hit,true)
    assert.equal(hit.combo,c)
    assert.equal(hit.value,[24,27,43][c])
    assert.deepEqual([hit.ghost, hit.blocked],[false,false])
    near(hit.angle,Math.atan2(.6,.8))
    near(blade.angle,hit.angle)
    near(m.impactYaw,hit.angle)
    near(hit.force,[.31,.5,.84][c])
    near(blade.force,hit.force)
    near(m.impactForce,hit.force)
    near(hit.x,x)
    near(hit.z,z)
    near(hit.contact.x,x-.6*.78*m.radius)
    near(hit.contact.z,z-.8*.78*m.radius)
    near(hit.contact.y,[1.14,1.23,1.02][c])
    const push = [.06998,.1,.15372][c]
    near(m.x-x,.6*push)
    near(m.z-z,.8*push)
    near(hitStop(hit),[.0160153,.02725,.0605088][c])
  }
  assert.deepEqual(ticks,[12,41,73])
  assert.equal(g.damageDealt,94)
}

// Off-axis targets use the actual approach for the contact but the swing
// bearing for recoil. A target just beyond the blade arc takes no damage.
for (const offset of [0,.001]) {
  const {g,m} = arena('hound')
  const angle = Math.atan2(m.x,m.z)+SLASH_HALF_ARC+offset
  g.slash(frame(0,0,angle),false)
  if (offset) {
    assert.deepEqual(g.events.map(e=>e.kind),['blade'])
    assert.equal(m.hp,m.max)
  } else {
    const hit = one(g,'hit')
    near(hit.contact.y,.51)
    near(hit.contact.x,1.2-.6*.78*m.radius)
    near(m.impactYaw,angle)
    near(dist(hit,m),.06998*1.2)
  }
}

// A replay may overlap the exact target center. The swing bearing then
// provides a finite contact point. Elite mass reduces the actual recoil.
{
  const {g,m} = arena('warden')
  m.elite = true
  g.slash(frame(m.x,m.z,Math.PI/2),true)
  const hit = one(g,'hit')
  near(hit.contact.x,hit.x-.78*m.radius)
  near(hit.contact.z,hit.z)
  near(m.x-hit.x,.52*(.021+.158*.72))
  near(m.z,hit.z)
}

for (const approach of ['front','back','echo']) {
  const {g,m} = arena('warden')
  const blocked = approach==='front'
  const blade = approach==='back' ? frame(m.x,m.z-1.5) : frame(m.x,m.z+1.5,Math.PI)
  g.slash(blade,approach==='echo')
  const reaction = one(g,blocked?'block':'shatter'), hit = one(g,'hit')
  assert.equal(hit.blocked,blocked)
  assert.equal(m.stun>0,!blocked)
  assert.equal(hit.value,blocked?5:approach==='back'?36:18)
  assert.deepEqual(reaction.contact,hit.contact)
  near(hit.contact.y,blocked?1.33:1.14)
  near(dist(hit.contact,hit),(blocked?1.02:.78)*m.radius)
  near(hit.force,blocked?.16:.72)
  near(dist(m,hit),blocked?.016:.79*(.021+.158*.72))
  if (blocked) near(hitStop(hit),.012)
  const d = new Direction()
  for (const e of g.events) d.cue(e)
  near(d.freeze,blocked?.023:.069) // reaction and chip damage stop once
}

// A timed parry arms the blade path's heavy riposte. The lethal strike
// retains its contact, bearing and impulse even when only 58 HP remain.
{
  const {g,m} = arena('lancer','blade')
  m.yaw = Math.atan2(-m.x,-m.z)
  g.warn(m)
  m.warning.time = STEP
  run(g,1,{parry:true})
  const counter = one(g,'counter')
  near(dist(counter.contact,g.hero),.62)
  near(counter.contact.y,1.22)
  assert.equal(g.riposte,true)
  assert.equal(m.hp,58)
  g.events.length = 0
  run(g,60,{attack:true})
  const hit = one(g,'hit'), drop = one(g,'drop')
  assert.equal(one(g,'riposte').combo,2)
  assert.equal(hit.value,58)
  assert.equal(g.damageDealt,m.max)
  assert.equal(g.kills,1)
  assert.equal(hit.force,1)
  assert.deepEqual(drop,{...hit,kind:'drop',value:0})
  near(dist(drop,m),0)
  assert.equal(g.riposte,false)
}

// Replay real recorded impacts and use F before the first blue strike.
{
  const {g,m} = arena('astron')
  run(g,73,{attack:true})
  run(g,MEMORY-73)
  const live = g.events.filter(e=>e.kind==='hit')
  assert.equal(live.length,3)
  g.events.length = 0
  run(g,1,{echo:true})
  run(g,1,{swap:true})
  run(g,MEMORY-2)
  const hits = g.events.filter(e=>e.kind==='hit')
  assert.deepEqual(hits.map(e=>e.value),[18,9,20,10,32,16])
  assert.deepEqual(g.events.filter(e=>e.kind==='blue'||e.kind==='twin').map(e=>e.kind),
    ['blue','twin','blue','twin','blue','twin'])
  for (const [c,source] of live.entries()) {
    const blue = hits[2*c], twin = hits[2*c+1]
    for (const e of [blue,twin]) {
      assert(e.ghost && e.combo===c)
      near(e.angle,source.angle)
      near(e.contact.y,[2.37,2.46,2.25][c])
      near(dist(e,m),0)
    }
    near(blue.force,.76*source.force)
    near(twin.force,.52*source.force)
    assert(hitStop(twin)<hitStop(blue) && hitStop(blue)<hitStop(source))
  }
  assert.equal(g.syncs,0)
}

function marked(phase, record=false) {
  const {g,m} = arena('astron','focus')
  m.x = 0
  m.z = 2.25
  m.phase = phase-1
  m.hp = (phase===2?639:310)+24
  if (record) {
    g.mode = 'fight'
    run(g,MEMORY)
  }
  run(g,11,{attack:true})
  assert.equal(g.brand,null)
  run(g,1)
  assert.equal(m.phase,phase)
  assert.equal(one(g,'quake').value,phase)
  const mark = g.brand
  assert.deepEqual(mark,{x:g.hero.x,z:g.hero.z,radius:phase===2?1.72:2.12,full:1.32,time:1.32})
  return {g,m,mark}
}

for (const phase of [2,3]) {
  for (const choice of ['wait','guard','roll','run','edge','outside']) {
    const {g,mark} = marked(phase)
    const {x,z,radius} = mark
    run(g,79,{x:choice==='run'?1:0})
    assert(g.brand && g.brand.time>0 && g.brand.time<STEP)
    assert.equal(g.health,hpMax)
    if (choice==='edge' || choice==='outside') g.hero.x = x+radius+(choice==='outside'?.001:0)
    run(g,1,{parry:choice==='guard', dash:choice==='roll', x:choice==='roll'?1:0})
    assert.equal(g.brand,null)
    const stomp = one(g,'stomp')
    assert.deepEqual([stomp.x,stomp.z,stomp.value],[x,z,radius])
    if (choice==='guard') assert.equal(g.hero.pose,'guard')
    if (choice==='roll') assert(g.hero.pose==='roll' && dist(g.hero,stomp)<radius)
    if (choice==='run') assert(dist(g.hero,stomp)>radius)
    assert.equal(g.counters,0)
    const hurt = ['wait','guard','edge'].includes(choice)
    assert.equal(g.health,hpMax-(hurt?16:0))
    assert.equal(g.events.filter(e=>e.kind==='damage').length,Number(hurt))
    run(g,5)
    one(g,'stomp')
  }

  // Focus slows only the enemy clock. Two seconds of playback consume
  // one second of the fuse, then twenty full ticks consume the remainder.
  const {g,mark} = marked(phase,true)
  run(g,1,{echo:true})
  run(g,2*HZ-1)
  assert.equal(g.slowTicks,0)
  assert.equal(g.echoTime,2*HZ)
  near(mark.time,.32)
  run(g,19)
  assert.equal(g.brand,mark)
  run(g,1)
  assert.equal(g.brand,null)
  one(g,'stomp')
  assert.equal(g.health,hpMax-16)
}

// Hit on the exact tick the old mark would have detonated. Phase three
// replaces it with a full new countdown. A killing blow cancels it outright.
for (const phase of [2,3]) {
  const {g,m,mark} = marked(phase)
  run(g,68)
  m.hp = phase===2 ? 310+24 : 24
  g.events.length = 0
  run(g,12,{attack:true})
  assert.equal(g.health,hpMax)
  assert(!g.events.some(e=>e.kind==='stomp'))
  assert.notEqual(g.brand,mark)
  if (phase===2) {
    assert.equal(one(g,'quake').value,3)
    assert.equal(g.brand.time,1.32)
    assert.equal(g.brand.radius,2.12)
    near(dist(g.hero,g.brand),0)
    assert(dist(mark,g.brand)>0)
  } else {
    one(g,'drop')
    assert.equal(g.brand,null)
    run(g,HZ)
    assert.equal(g.mode,'won')
    assert(!g.events.some(e=>e.kind==='stomp'))
  }
}
{
  const {g} = marked(3,true)
  run(g,1,{echo:true})
  assert(g.brand && g.slowTicks>0)
  g.encounter()
  assert.equal(g.mode,'ready')
  assert.equal(g.brand,null)
  assert.equal(g.enemies[0].phase,1)
  assert.equal(g.slowTicks+g.events.length,0)
}

// Camera time advances during a hit stop, simulation time does not.
{
  const d = new Direction(), g = Duel.practice()
  assert.equal(d.start(new Duel()),undefined)
  const arrival = d.start(g)
  assert.equal(arrival.kind,'arrival')
  near(dist(arrival,g.enemies[0]),0)
  near(d.advance(1.325,true),1.325)
  near(d.fraction,.5)
  d.skip()
  assert.equal(d.beat,'play')
  d.start(g)
  d.advance(STEP,false)
  assert.equal(d.beat,'play')
  d.start(g)
  d.advance(2.65,true)
  assert.equal(d.beat,'play')
  d.enabled = false
  assert.equal(d.start(g),undefined)
  d.enabled = true
  for (const phase of [2,3]) {
    const {g,m} = marked(phase)
    for (const e of g.events) d.cue(e)
    assert.equal(d.beat,'phase')
    assert.equal(d.phase,phase)
    near(dist(d.center,m),0)
    near(d.freeze,.12)
    near(d.advance(.06,false),0)
    near(d.fraction,.06/.8)
    near(d.advance(.37,false),.31*.52)
    near(d.slow,.31)
    near(d.advance(.5,false),.31*.52+.19)
    assert.equal(d.beat,'play')
  }
  for (const e of marked(2).g.events) d.cue(e)
  assert(d.freeze>0 && d.slow>0)
  d.start(g)
  assert.equal(d.phase,1)
  near(d.freeze+d.slow+d.elapsed,0)
  near(d.advance(STEP,true),STEP)
}
{
  const d = new Direction()
  for (const execute of [true,false]) {
    const {g,m} = arena('astron')
    m.phase = 3
    m.hp = execute ? 108 : 24
    const f = frame(0,0,.6)
    g.slash(f,false)
    if (execute) g.slash(f,true)
    const drop = one(g,'drop')
    assert.equal(g.executions,Number(execute))
    for (const fps of [30,60,144]) {
      d.reset()
      assert.equal(d.fraction,1)
      assert.equal(d.slow+d.freeze+d.elapsed,0)
      for (const e of g.events) d.cue(e)
      assert.equal(d.beat,execute?'execute':'finish')
      assert(d.finishing)
      near(dist(d.center,drop),0)
      near(d.bearing,f.yaw)
      const freeze = execute ? .15 : .108
      near(d.freeze,freeze)
      let simulated = 0
      for (let i=0;i<fps*2;i++) simulated += d.advance(1/fps,false)
      near(simulated,2-freeze-1.26*.68)
      near(d.fraction,1)
      near(d.slow+d.freeze,0)
    }
  }
}
console.log('Echo impact: combo contacts, shields, riposte, replay, both forge marks and camera timing passed')
