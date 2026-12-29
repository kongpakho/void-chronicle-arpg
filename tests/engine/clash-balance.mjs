import assert from 'node:assert/strict'
import {Clash} from '../../src/three/echo/clash.ts'
import {danger, dist, emptyInput, hpMax, HZ, STEP} from '../../src/three/echo/combat.ts'

// Reproduce with --report. Vary charge and reaction timing independently of
// the nine upgrade pairs. A loss before a choice repeats the same opening.
// "Still" means no directional input. Sword lunges and skills can still move.
const styles = ['blade','shift','focus']
const pairs = 9
const plans = {
  stillJ:{still:true, noEcho:true}, stillEF:{still:true}, approach:{},
  guardJ:{defense:'guard'}, rollJ:{defense:'roll'}, mixedJ:{defense:'mixed'},
  pureL:{strike:'charge', noEcho:true}, charge:{strike:'charge'}, protectedL:{strike:'charge', defense:'mixed'},
  thrust:{strike:'thrust', defense:'mixed'}, sweep:{strike:'sweep', defense:'mixed'},
  adaptive:{strike:'adapt', defense:'mixed'},
}

function defend(g, k, mode, tick, sample) {
  if (!mode) return
  const mixed = mode==='mixed'
  // Vary how often the player checks telegraphs and how early they react.
  if (mixed && (tick+sample)%(4+2*sample)!==0) return
  const lead = mixed ? .16+.04*sample : .19
  const mark = g.brand
  if (mixed && mark && mark.time<lead && dist(mark,g.hero)<=mark.radius && g.dashCD<=STEP) {
    k.dash = true
    return
  }
  const incoming = g.enemies.find(m=>m.warning && m.warning.time<lead && danger(m.warning,g.hero))
  if (!incoming) return
  const roll = mixed && g.dashCD<=STEP && (g.parryCD>STEP || incoming.warning.type==='circle')
  if (roll || mode==='roll') k.dash = g.dashCD<=STEP
  else k.parry = g.parryCD<=STEP
}

function controls(plan, sample) {
  let hold = 0, release = 0
  return (g,tick) => {
    const k = {...emptyInput(), heavy:false}
    const target = g.enemies.filter(m=>m.hp>0).sort((a,b)=>dist(a,g.hero)-dist(b,g.hero))[0]
    if (!target) return k
    const distance = dist(target,g.hero)
    if (!plan.still && distance>1.5) {
      k.x = Math.sign(target.x-g.hero.x)
      k.z = Math.sign(target.z-g.hero.z)
    }
    if (!plan.noEcho) {
      k.echo = g.hasEcho
      k.swap = g.canSkill && g.echoTime>=HZ
    }
    defend(g,k,plan.defense,tick,sample)
    if (!plan.strike) {
      k.attack = true
      return k
    }
    if (k.parry || k.dash) {
      hold = release = 0
      return k
    }
    if (hold>0) {
      hold--
      k.heavy = true
    } else if (release>0) {
      release--
    } else if (g.punish) {
      k.heavy = true
      release = 8
    } else {
      let strike = plan.strike
      if (strike==='adapt') {
        const nearby = g.enemies.filter(m=>m.hp && dist(m,g.hero)<3)
        strike = target.kind==='warden' ? 'charge' : nearby.length>1 ? 'sweep' : 'thrust'
      }
      if (strike==='charge') {
        if (distance<=2.8 && (g.hero.pose==='idle'||g.hero.pose==='run')) {
          k.heavy = true
          hold = Math.ceil(HZ*(.52+.04*sample))-1
          release = 3
        }
      } else {
        const connected = g.hero.art==='quick' && g.hero.hit && g.events.some(e=>e.kind==='hit' && !e.ghost)
        if (connected && g.hero.combo===(strike==='thrust'?0:1)) {
          k.heavy = true
          hold = 3
          release = 8
        } else k.attack = true
      }
    }
    return k
  }
}

function playRoom(g, plan, sample) {
  const input = controls(plan,sample)
  const {counters,evades,breaks,verdicts} = g
  const hammer = [0,0,0]
  let ticks = 0, damage = 0, marks = 0, charged = 0, rush = 0, sweep = 0
  while ((g.mode==='ready'||g.mode==='fight') && ticks<60*HZ) {
    const k = input(g,ticks++)
    const mark = g.brand
    const phase = g.enemies[0].phase
    g.events.length = 0
    g.step(k)
    for (const e of g.events) {
      if (e.kind==='damage') damage += e.value
      // Count committed hammer blows separately from warning circles and
      // from the two phase-transition eruptions, including avoided swings.
      if (e.kind==='stomp' && mark && e.value===mark.radius) marks++
      else if (e.foe==='astron' && (e.kind==='stomp'||e.kind==='cast')) hammer[phase-1]++
      if (e.kind==='blade') {
        if (e.art==='rush') rush++
        if (e.art==='smash' && e.combo===1) sweep++
        if (e.art==='smash' && e.held===1) charged++
      }
    }
    for (const m of g.enemies) {
      assert(m.resolveMax>0 && m.resolve>=0 && m.resolve<=m.resolveMax && m.broken>=0,m.kind+' posture')
    }
    assert(g.health>=0 && g.health<=hpMax)
  }
  return {
    cleared:g.mode==='choice'||g.mode==='won', stalled:g.mode==='ready'||g.mode==='fight',
    damage, seconds:ticks/HZ, hammer, marks, charged, rush, sweep,
    breaks:g.breaks-breaks, followups:g.verdicts-verdicts, counters:g.counters-counters, evades:g.evades-evades,
  }
}

function run(style, plan, pair, sample) {
  const g = new Clash(style)
  const rooms = []
  for (let wave=0;wave<3;wave++) {
    assert.equal(g.wave,wave)
    assert.equal(g.style,style)
    const room = playRoom(g,plan,sample)
    rooms.push(room)
    if (!room.cleared) break
    if (wave===2) {
      assert.equal(g.mode,'won')
      break
    }
    assert.equal(g.mode,'choice')
    assert.equal(g.choices.length,3)
    const id = g.choices[Math.floor(pair/3**wave)%3]
    g.choose(id)
    assert.equal(g.techniques[wave],id)
  }
  return {rooms, won:g.mode==='won', stalled:rooms.at(-1).stalled}
}

const sum = (rows,key)=>rows.reduce((n,r)=>n+r[key],0)
function measure(style, plan) {
  const timings = plan.defense==='mixed'||plan.strike==='charge' ? [0,1,2] : [0]
  const runs = timings.flatMap(t=>Array.from({length:pairs},(_,i)=>run(style,plan,i,t)))
  const wins = runs.filter(r=>r.won)
  const rooms = runs.flatMap(r=>r.rooms)
  const average = key=>sum(rooms,key)/runs.length
  return {
    count:runs.length, wins:wins.length, rate:wins.length/runs.length, stalled:sum(runs,'stalled'),
    damage:average('damage'), breaks:average('breaks'), followups:average('followups'),
    counters:average('counters'), evades:average('evades'),
    charged:average('charged'), rush:average('rush'), sweep:average('sweep'),
    seconds:wins.length ? sum(wins.flatMap(r=>r.rooms),'seconds')/wins.length : Infinity,
    waves:[0,1,2].map(wave=>{
      const played = runs.map(r=>r.rooms[wave]).filter(Boolean)
      const mean = key=>played.length?sum(played,key)/played.length:NaN
      const hammer = [0,1,2].map(i=>played.reduce((n,r)=>n+r.hammer[i],0)/played.length)
      return {clears:sum(played,'cleared'), damage:mean('damage'), seconds:mean('seconds'), hammer, marks:mean('marks')}
    }),
  }
}
const fmt = n=>Number.isFinite(n)?n.toFixed(1):'-'
function report(style, data) {
  console.log(style+' / Each room: clears, mean HP lost, mean seconds of entrants.')
  const fields = ['damage','breaks','followups','counters','evades','charged','rush','sweep']
  console.log('policy        N  warden          pair            boss            stalls',
    ...fields.map(k=>k.padStart(6)),' hammer I/II/III marks winSec')
  for (const [name,row] of Object.entries(data)) {
    const waves = row.waves.map(w=>[w.clears,fmt(w.damage),fmt(w.seconds)].join('/').padEnd(15))
    const boss = row.waves[2]
    console.log(name.padEnd(12), String(row.count).padStart(2), ...waves, String(row.stalled).padStart(6),
      ...fields.map(k=>fmt(row[k]).padStart(Math.max(k.length,6))), boss.hammer.map(fmt).join('/').padStart(16),
      fmt(boss.marks).padStart(5),fmt(row.seconds).padStart(6))
  }
}

assert.equal(new Clash().style,'blade')
const results = styles.map(style=>{
  const data = {}
  for (const [name,plan] of Object.entries(plans)) data[name] = measure(style,plan)
  if (process.argv.includes('--report')) report(style,data)
  return data
})
for (const [i,r] of results.entries()) {
  const name = styles[i]
  assert.equal(r.stillJ.wins,0,name+' held attack')
  assert(r.protectedL.breaks>0 && r.protectedL.followups>0,name+' break and punish')
  assert(r.thrust.rush>0 && r.sweep.sweep>0 && r.charge.charged>0,name+' tested all three heavy attacks')
  assert(r.guardJ.counters>0 && r.rollJ.evades>0,name+' tested both active defenses')
  assert(r.mixedJ.damage<r.approach.damage,name+' defense should save HP')
  assert(r.adaptive.rate>=2/3 && r.adaptive.rate>r.stillEF.rate,name+' using stance and defense')
}
console.log('Clash balance: '+sum(results.flatMap(r=>Object.values(r)),'count')+' attempts across three styles passed')
