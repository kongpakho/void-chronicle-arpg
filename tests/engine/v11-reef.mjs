import assert from 'node:assert/strict'
import * as T from 'three'
import {Duel, emptyInput, STEP} from '../../src/three/echo/combat.ts'
import {armCampaign, campaignDuel} from '../../src/three/echo/clash.ts'
import {courts,confine} from '../../src/three/echo/courts.ts'
import {Field} from '../../src/three/echo/field.ts'
import {freshProfile} from '../../src/three/echo/progression.ts'
import {reef,tideFor} from '../../src/three/echo/reef.ts'
import {reefLook} from '../../src/three/echo/reefLook.ts'

const state=reef.fresh()
const ctx={profile:freshProfile(),style:'blade',extra:{trail:'reef'},run:null,now:0}
assert.equal(reef.unlocked(state,ctx),false)
assert.equal(reef.panel(state,ctx,'').actions[0].disabled,true)
ctx.profile.wins=1
assert.equal(reef.unlocked(state,ctx),true)
assert.equal(reef.panel(state,ctx,'').actions[0].disabled,false)
for(const raw of [null,[],{}, {...state,novel:1},{wins:1,best:-1},{wins:.5,best:1},{wins:2,best:0},
  {wins:0,best:1},{wins:1,best:Number.NaN}])assert.throws(()=>reef.read(raw))

const rooms=['chapel','skirmish','tower','elite','puzzle','forge']
function encounter(kind,breaking=false,trail='reef'){
  const g=breaking?campaignDuel(18,'blade'):new Duel(18,'blade')
  g.wave=kind==='forge'?2:['chapel','skirmish'].includes(kind)?0:1
  g.encounter()
  g.field=new Field(kind,g.seed,courts[g.wave])
  if(kind==='puzzle')g.enemies=[]
  const original=g.field
  reef.setup(state,{...ctx,run:{step:kind},extra:{trail}},g)
  if(breaking)armCampaign(g)
  assert.strictEqual(g.field,original)
  return g
}
const vanilla=encounter('chapel',false,'standard')
assert.equal(vanilla.expeditionName,undefined)
assert.equal(vanilla.onEnemyTick,undefined)
const puzzle=encounter('puzzle')
assert.deepEqual(puzzle.field.plates,new Field('puzzle',18).plates)
assert.equal(puzzle.onEnemyTick,undefined)
assert.equal(puzzle.enemies.length,0)
assert.equal(new Set(rooms.map(step=>reef.roomName(state,{...ctx,run:{step}}))).size,6)
for(const breaking of [true,false]){
  for(const room of rooms.filter(k=>k!=='puzzle')){
    const g=encounter(room,breaking)
    assert.equal(g.expeditionName,'霜潮遺跡')
    assert.equal(new Set(g.enemies.map(m=>m.kind)).size,g.enemies.length)
    for(const m of g.enemies){
      assert.equal(confine(g.court,{x:m.x,z:m.z},m.radius),undefined)
      if(breaking)assert.ok(m.resolve>0)
    }
    g.mode='fight'
    for(let i=0;i<255;i++)g.step(emptyInput())
    assert.ok(g.events.some(e=>e.kind==='stomp'))
  }

  // The first cast uses the enemy clock and locks onto the echo. Move both
  // possible targets before impact, leaving the caller inside instead.
  const g=encounter('forge',breaking)
  assert.equal(g.bossName,'霜潮領主')
  const king=g.enemies[0]
  g.mode='fight'
  g.slowTicks=120
  king.stun=12
  for(let i=0;i<200;i++)g.step(emptyInput())
  assert.equal(tideFor(g),undefined)
  g.echo={...g.hero,x:king.x,z:king.z}
  g.onEnemyTick(STEP)
  const first=tideFor(g)
  assert.equal(first.x,king.x)
  g.echo=null
  g.hero.x=-4
  const health=g.health
  king.stun=0
  g.onEnemyTick(first.full)
  assert.equal(g.health,health)
  assert.ok(king.stun>0&&king.hp<king.max)
  const second=tideFor(g)
  assert.equal(second.repeat,true)
  assert.equal(second.x,first.x)
  assert.ok(second.radius>first.radius)
  Object.assign(g.hero,{x:first.x-2.6,z:first.z,pose:'guard',age:0})
  g.onEnemyTick(second.full)
  assert.ok(g.health<health)
  assert.equal(tideFor(g),undefined)
  assert.equal(g.counters,0)
  g.onEnemyTick(5)
  assert.ok(tideFor(g))
  g.wound(king,360,0)
  g.onEnemyTick(STEP)
  assert.ok(g.brand)
  assert.equal(tideFor(g),undefined)

  const hallway=encounter('chapel',breaking)
  hallway.onEnemyTick(2)
  assert.ok(tideFor(hallway))
  hallway.wound(hallway.enemies[0],999,0)
  hallway.onEnemyTick(STEP)
  assert.equal(tideFor(hallway),undefined)
}

const scene=new T.Scene()
scene.fog=new T.FogExp2(0x080504,.02)
const sun=new T.DirectionalLight(0xffdab7,3)
scene.add(sun)
const original=sun.color.clone()
const draw=reefLook(scene)
draw(vanilla,1,false)
assert.equal(scene.children.length,1)
const battle=encounter('forge')
battle.onEnemyTick(2.5)
draw(battle,3,false)
assert.notDeepEqual(sun.color,original)
assert.equal(scene.children.length,2)
assert.ok(scene.children[1].visible)
draw.restore()
assert.deepEqual(sun.color,original)
assert.equal(scene.fog.color.getHex(),0x080504)
assert.equal(scene.children[1].visible,false)
draw(puzzle,4,true)
draw.restore()
draw(vanilla,5,false)
assert.equal(scene.children[1].visible,false)

const settle=(step,seconds,trail='reef')=>reef.settle(state,{...ctx,extra:{trail},run:{step,seconds}})
settle('retreat',17)
settle('lost',58)
settle('won',100,'standard')
assert.deepEqual(state,reef.fresh())
settle('won',75.4)
assert.deepEqual([ctx.profile.gold,ctx.profile.shards],[110,5])
assert.deepEqual(state,{wins:1,best:76})
settle('won',84)
settle('won',64.1)
assert.deepEqual([ctx.profile.gold,ctx.profile.shards],[170,9])
const restored=reef.read(state)
assert.notEqual(restored,state)
assert.deepEqual(restored,{wins:3,best:65})
console.log('Reef: six rooms, classic and break tides, phase interruption, visuals, records and rewards passed')
