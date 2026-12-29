import assert from 'node:assert/strict'
import {bank,begin,chooseSigil,finishRoom,freshV11,makeDuel,readSave,retreat} from '../../src/three/echo/adventure.ts'
import {emptyInput,HZ,STEP} from '../../src/three/echo/combat.ts'
import {courts,confine} from '../../src/three/echo/courts.ts'
import {eclipse,eclipseBosses,eclipsePractice} from '../../src/three/echo/eclipse.ts'
import {tickEclipse} from '../../src/three/echo/eclipseAI.ts'
import {freshProfile} from '../../src/three/echo/progression.ts'

const idle=emptyInput()
const advance=(g,frames)=>{for(let i=0;i<frames;i++)g.step(idle)}
const route=['chapel','skirmish','tower','elite','forge']
const initial=eclipse.fresh()
assert.deepEqual(eclipse.read(initial),initial)
assert.notEqual(eclipse.read(initial).defeats,initial.defeats)
for(const raw of [null,[],{},{...initial,other:0},{...initial,wins:1},{...initial,best:1},
  {...initial,defeats:[1,1,1,0]},{...initial,defeats:[2,1,2,0,0]},
  {...initial,defeats:[Number.NaN,0,0,0,0]},{...initial,defeats:[-1,0,0,0,0]}]){
  assert.throws(()=>eclipse.read(raw))
}
for(const i of [-1,.1,5,NaN])assert.throws(()=>eclipsePractice(i))

const patterns=new Set()
for(const breaking of [false,true])for(const [index,b] of eclipseBosses.entries()){
  const g=eclipsePractice(index,breaking,'focus')
  const m=g.enemies[0],a=g.eclipse
  assert.equal(g.field,null)
  assert.equal(g.clash,breaking)
  assert.equal(g.standaloneClash,false)
  assert.equal(g.court,courts[b.wave])
  assert.equal(g.enemies.length,1)
  assert.equal(m.kind,b.kind)
  assert.equal(g.bossName,b.title)
  assert.equal(a.index,index)
  assert.equal(g.mode,'ready')
  assert.equal(g.style,'focus')
  assert.ok(g.equip('blade'))
  g.mode='fight'
  for(const phase of [1,2,3]){
    if(phase>1){
      const target=Math.floor(m.max*(phase===2?.68:.33))
      g.wound(m,m.hp-target,0)
      assert.equal(m.warning,null)
      assert.equal(a.zones.length,phase-1)
      assert.ok(a.zones.every(w=>w.time===w.full))
      assert.equal(g.arrows.length,0)
    }
    assert.equal(m.phase,phase)
    for(let frame=0;frame<HZ*5&&!m.warning;frame++)g.step(idle)
    assert.ok(m.warning,b.title+' must wind up before a hit')
    assert.ok(m.warning.full>.55)
    assert.ok(a.zones.length<=5)
    assert.ok(a.zones.every(w=>['circle','line'].includes(w.type)&&w.time>0&&w.time<=w.full))
    patterns.add(a.label)
    const before=m.warning.time
    g.slowTicks=1
    g.step(idle)
    assert.ok(Math.abs(m.warning.time-(before-STEP/2))<1e-7)
    assert.equal(confine(g.court,{x:m.x,z:m.z},m.radius),undefined)
  }
  g.wound(m,m.hp,0)
  advance(g,HZ)
  assert.equal(g.mode,'won')
  assert.equal(a.zones.length,0)
  assert.equal(g.kills,1)
  g.encounter()
  assert.equal(g.eclipse,undefined)
  assert.equal(g.onEnemyTick,undefined)
}
assert.equal(patterns.size,5)

// Line of sight at charge start; sidestep before contact. The post, not
// the old hero position, is what terminates and interrupts this rush.
{
  const g=eclipsePractice(0)
  const m=g.enemies[0]
  Object.assign(m,{x:-8,z:-2.4,cooldown:0})
  Object.assign(g.hero,{x:-6.43,z:-2.4})
  g.mode='fight'
  g.step(idle)
  assert.equal(m.warning.type,'line')
  g.hero.z=1
  advance(g,78)
  assert.ok(g.events.some(e=>e.kind==='wall'))
  assert.ok(m.stun>0)
  assert.equal(g.health,120)
  assert.ok(m.x<=-4.95-.93-m.radius+1e-6)
}

// A ground strike bypasses guard, but a pillar blocks the same lane.
{
  const g=eclipsePractice(1)
  const a=g.eclipse
  g.mode='fight'
  Object.assign(g.hero,{x:-2,z:-2.4,pose:'guard',age:0})
  const zone={x:-7,z:-2.4,type:'line',yaw:Math.PI/2,reach:8,radius:.8,time:STEP,full:1}
  a.zones.push(zone)
  tickEclipse(g,STEP)
  assert.equal(g.health,120)
  a.zones.push({...zone,x:-3,time:STEP})
  tickEclipse(g,STEP)
  assert.ok(g.health<120)
  assert.equal(g.counters,0)
  assert.equal(a.zones.length,0)
}

// Check rewards separately from the full campaign, where the other feature
// hooks may grant additional rewards. Incomplete routes count defeated bosses.
{
  const ctx={extra:{trail:'eclipse'},profile:freshProfile(),run:null}
  const s=eclipse.fresh()
  assert.equal(eclipse.panel(s,ctx,'').actions[0].start,'eclipse')
  for(const key of route)assert.equal(eclipse.panel(s,ctx,key).rows.length,3)
  ctx.run={step:'lost',route:route.slice(0,2),seconds:22}
  eclipse.settle(s,ctx)
  assert.deepEqual(s.defeats,[1,1,0,0,0])
  assert.equal(ctx.profile.gold,50)
  ctx.run={step:'won',route,seconds:74.9}
  eclipse.settle(s,ctx)
  assert.deepEqual([ctx.profile.gold,ctx.profile.shards],[190,9])
  ctx.run.seconds=80
  eclipse.settle(s,ctx)
  assert.deepEqual([ctx.profile.gold,ctx.profile.shards],[260,13])
  assert.deepEqual(eclipse.read(s),{best:75,wins:2,defeats:[3,3,2,2,2]})
  ctx.run.route=['chapel','event']
  assert.throws(()=>eclipse.settle(s,ctx))
}

// Deterministic checkpoint test. Battle balance is tested separately using
// player inputs. Here each phase is explicitly traversed to isolate saving.
for(const combat of ['classic','break']){
  let s=freshV11()
  s.extra.combat=combat
  begin(s,false,533,'eclipse')
  for(const [i,room] of route.entries()){
    s=readSave(s)
    assert.equal(s.run.step,room)
    const g=makeDuel(s),m=g.enemies[0]
    assert.equal(g.eclipse.index,i)
    assert.equal(g.wave,eclipseBosses[i].wave)
    g.mode='fight'
    for(const ratio of [.67,.32,0])g.wound(m,m.hp-Math.floor(m.max*ratio),0)
    advance(g,HZ)
    if(g.exploring)assert.ok(g.leaveRoom())
    finishRoom(s,g)
    s=readSave(s)
    if(s.run.choices.length)chooseSigil(s,s.run.choices[0])
  }
  assert.equal(s.run.step,'won')
  bank(s)
  s=readSave(s)
  assert.deepEqual(s.extra.data.eclipse.defeats,[1,1,1,1,1])
  assert.equal(s.extra.data.eclipse.wins,1)
  assert.throws(()=>bank(s))
  begin(s,false,643,'eclipse')
  retreat(s)
  bank(s)
  assert.equal(s.extra.data.eclipse.wins,1)
}
console.log('Eclipse: five distinct bosses, three phases, marks, cover, charge, practice, route saves and settlement passed')
