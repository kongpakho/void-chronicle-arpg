import assert from 'node:assert/strict'
import {begin, chooseSigil, decide, finishRoom, freshSave, makeDuel} from '../../src/three/echo/adventure.ts'
import {danger, dist, emptyInput, HZ, STEP} from '../../src/three/echo/combat.ts'

// Run with --report to compare builds. These are deterministic input probes,
// not estimates of player win rates. "Still" means no directional input:
// auto-facing, sword lunges, knockback and the shift skill can still move us.
const styles = ['blade', 'shift', 'focus']
const period = HZ / 5 // one 5 Hz cycle for the campaign's twelve seeds
const rates = [3,4,5,6]
const mobile = {move:true, echo:true}
const mixed = {...mobile, defense:'mixed'}
const boss = {
  stillJ:{}, stillGuard:{defense:'guard'}, stillEcho:{echo:true},
  stillEchoGuard:{echo:true, defense:'guard'},
  roll:{...mobile, defense:'roll'}, ignoreMark:{...mixed, ignoreMark:true}, mixed,
}
// A single tap frequency can accidentally line up with the entire boss fight.
// Sweep every starting offset at several rates, then weight each rate equally.
for (const hz of rates) {
  const tap = {defense:'tap', interval:HZ/hz}
  boss['stillTap'+hz] = tap
  boss['stillEchoTap'+hz] = {...tap, echo:true}
}
const campaign = {
  attack:mobile, tap:{...mobile, defense:'tap'}, guard:{...mobile, defense:'guard'},
  roll:boss.roll, mixed,
}

function input(g, tactic, frame, offset) {
  const k = {...emptyInput(), attack:true}
  if (tactic.move) {
    const target = g.enemies.filter(m=>m.hp).sort((a,b)=>dist(a,g.hero)-dist(b,g.hero))[0]
    if (target && dist(target,g.hero)>1.5) {
      k.x = Math.sign(target.x-g.hero.x)
      k.z = Math.sign(target.z-g.hero.z)
    }
  }
  if (tactic.echo) {
    k.echo = g.hasEcho
    k.swap = g.canSkill && g.echoTime>=HZ
  }
  const defense = tactic.defense
  if (!defense) return k
  if (defense==='tap') {
    k.parry = (frame+offset)%(tactic.interval ?? period)===0
    return k
  }

  // Guard/roll read every enemy wind-up. Mixed checks only every 4–8 ticks
  // and varies reaction timing, keeping both settings identical in each pair.
  const combine = defense==='mixed'
  if (combine && (frame+offset)%(4+offset%5)!==0) return k
  const lead = combine ? .14+.04*(offset%4) : .19
  const incoming = g.enemies.find(m=>m.warning && m.warning.time<lead && danger(m.warning,g.hero))
  const mark = g.brand
  if (combine && !tactic.ignoreMark && mark && mark.time<lead && dist(g.hero,mark)<=mark.radius && g.dashCD<=STEP) {
    k.dash = true
  } else if (incoming) {
    const roll = combine && g.dashCD<=STEP && (g.parryCD>STEP || incoming.warning.type==='circle')
    if (roll || defense==='roll') k.dash = g.dashCD<=STEP
    else k.parry = g.parryCD<=STEP
  }
  return k
}

function play(style, deep, singleBoss, tactic, seed) {
  const s = freshSave()
  s.profile.wins = Number(deep) // unlock depth without upgrades, potions or gear
  s.style = style
  begin(s,deep,seed)
  const r = s.run
  if (singleBoss) r.step = 'forge' // full health and no sigils for the isolated fight
  let damage = 0
  while (r.step!=='won' && r.step!=='lost') {
    if (r.step.startsWith('choice')) {
      chooseSigil(s,r.choices[(seed+r.active.length)%3])
      continue
    }
    if (r.step.startsWith('fork')) {
      decide(s,0) // compare the same five fights, no random events or puzzles
      continue
    }
    const g = makeDuel(s)
    for (let i=0; g.mode==='ready' || g.mode==='fight'; i++) {
      if (g.exploring) {
        assert(g.leaveRoom())
        break
      }
      if (i>=60*HZ) assert.fail([style,deep,r.step,tactic.defense,seed,'timeout'].join(' '))
      g.step(input(g,tactic,i,seed))
      // Sum actual HP removed, including damage later offset by healing.
      for (const event of g.events) if (event.kind==='damage') damage += event.value
      g.events.length = 0
    }
    finishRoom(s,g)
  }
  return {won:r.step==='won', damage, seconds:r.seconds, counters:r.counters}
}

const mean = (rows,key) => rows.reduce((sum,r)=>sum+r[key],0)/rows.length
let attempts = 0
function measure(style, deep, suite) {
  const results = {}
  for (const [name,tactic] of Object.entries(suite)) {
    // A plain solo fight has no random draft or variations in input timing.
    const varied = suite===campaign || tactic.defense==='mixed'
    const length = tactic.interval ?? (varied ? period : 1)
    const rows = Array.from({length}, (_,i)=>play(style,deep,suite===boss,tactic,i))
    const wins = rows.filter(r=>r.won)
    attempts += rows.length
    results[name] = {
      count:rows.length, wins:wins.length, rate:wins.length/rows.length,
      damage:mean(rows,'damage'), counters:mean(rows,'counters'),
      clear:wins.length ? mean(wins,'seconds') : Infinity,
    }
  }
  return results
}

function report(title, data) {
  if (!process.argv.includes('--report')) return
  console.log(title, styles.join(' | '), '  (wins/N, damage, counters, clear seconds on wins)')
  for (const key of Object.keys(data[0])) {
    console.log(key.padEnd(16), data.map(rows=>{
      const r = rows[key]
      return [r.wins+'/'+r.count,r.damage.toFixed(1),r.counters.toFixed(1),r.wins?r.clear.toFixed(1):'-'].join(' ')
    }).join(' | '))
  }
}

const normalTimes = []
for (const deep of [false,true]) {
  const depth = deep ? 'Deep' : 'Normal'
  const solo = styles.map(style=>measure(style,deep,boss))
  const runs = styles.map(style=>measure(style,deep,campaign))
  report(depth+' boss',solo)
  report(depth+' campaign',runs)
  for (const [i,style] of styles.entries()) {
    const b = solo[i], r = runs[i], label = depth+' '+style
    // Allow occasional lucky alignments. Repeated K should not reliably
    // replace watching the boss or erase the benefit of escaping an eruption.
    assert.equal(b.stillJ.wins,0,label+' held attack')
    const tap = rates.map(hz=>b['stillTap'+hz])
    const echoTap = rates.map(hz=>b['stillEchoTap'+hz])
    assert(mean(tap,'rate')<=2/3 && mean(echoTap,'rate')<=.75,label+' blind guard')
    assert(b.stillGuard.counters>mean(tap,'counters') && b.stillGuard.damage>0,label+' guard timing')
    assert(b.stillGuard.damage<mean(tap,'damage'),label+' guard benefit')
    assert(b.stillEchoGuard.damage<Math.min(b.stillEcho.damage,mean(echoTap,'damage')),label+' timed defense')
    assert(b.mixed.damage<b.ignoreMark.damage,label+' responding to the ground mark')
    assert(b.mixed.rate>=2/3 && b.mixed.clear<30,label+' boss pacing')
    assert(r.mixed.rate>=2/3 && r.mixed.clear<90,label+' campaign pacing')
    assert(r.guard.rate>=.5 && r.roll.rate>=.5,label+' guard and roll viability')
    assert(r.mixed.damage<r.tap.damage && r.mixed.damage<r.attack.damage,label+' active defense')
    if (deep) {
      assert.equal(b.stillEcho.wins,0,label+' no defense')
      assert(r.mixed.clear>normalTimes[i],label+' depth progression')
    } else normalTimes.push(r.mixed.clear)
  }
  const times = runs.map(r=>r.mixed.clear)
  assert(Math.max(...times)<1.5*Math.min(...times),depth+' style pacing gap')
}
console.log('Echo balance: '+attempts+' attempts, both depths, three styles, boss and five-room combat paths passed')
