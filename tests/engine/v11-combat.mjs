import assert from 'node:assert/strict'
import {freshV11,freshSave,begin,makeDuel,finishRoom,readSave,chooseSigil,decide,returnToTown,redraw,bank} from '../../src/three/echo/adventure.ts'
import {emptyInput,dist,danger,STEP,enemy,frame,hpMax,HZ} from '../../src/three/echo/combat.ts'
import {Clash,armCampaign} from '../../src/three/echo/clash.ts'
import {route} from '../../src/three/echo/courts.ts'
import {sigil} from '../../src/three/echo/sigils.ts'

// A moving player who charges shields, follows a break, and reads warnings.
function controls(g){
  const k=emptyInput()
  const nearest=g.enemies.filter(m=>m.hp>0).sort((a,b)=>dist(g.hero,a)-dist(g.hero,b))[0]
  if(!nearest)return k
  const d=dist(g.hero,nearest)
  if(d>1.55){
    const goal=route(g.court,g.hero,nearest)
    const distance=dist(g.hero,goal)||1
    k.x=(goal.x-g.hero.x)/distance
    k.z=(goal.z-g.hero.z)/distance
  }
  k.echo=g.hasEcho
  k.swap=g.canSkill&&g.echoTime>=HZ
  if(g.brand&&g.brand.time<.18&&dist(g.brand,g.hero)<=g.brand.radius&&g.dashCD<=STEP)k.dash=true
  else if(g.enemies.some(m=>m.warning&&m.warning.time<.18&&danger(m.warning,g.hero))){
    if(g.parryCD<=STEP)k.parry=true
    else k.dash=g.dashCD<=STEP
  }else if(g.punish)k.heavy=true
  else if(nearest.kind==='warden'){
    if(g.hero.art==='charge')k.heavy=g.hero.held<1
    else k.heavy=(g.hero.pose==='idle'||g.hero.pose==='run')&&d<=2.8
  }else if(g.hero.hit&&g.hero.art==='quick'&&g.hero.combo===0)k.heavy=true
  else k.attack=true
  return k
}

function fight(g){
  for(let i=0;i<90*HZ&&['ready','fight'].includes(g.mode)&&!g.exploring;i++)g.step(controls(g))
  assert.ok(g.exploring||['choice','won'].includes(g.mode),g.field.kind+' '+g.mode)
}

const newRoom=(s=freshV11())=>{
  begin(s,false,123)
  return makeDuel(s)
}
assert.equal(newRoom(freshSave()).clash,false)
const classic=freshV11()
classic.extra.combat='classic'
assert.equal(newRoom(classic).clash,false)
assert.equal(new Clash().standaloneClash,true)

for(const deep of [false,true])for(const style of ['blade','shift','focus']){
  let s=freshV11()
  if(deep)s.profile.wins=1
  s.style=style
  begin(s,deep,123)
  let breaks=0,verdicts=0
  for(const room of ['chapel','skirmish','tower','elite','forge']){
    s=readSave(structuredClone(s))
    const g=makeDuel(s)
    assert.equal(g.clash,true)
    assert.equal(g.standaloneClash,false)
    assert.equal(g instanceof Clash,false)
    assert.equal(g.seed,123)
    assert.equal(g.field.kind,room)
    assert.deepEqual([...g.active],s.run.active)
    assert.ok(g.enemies.every(m=>m.resolve>0&&m.resolve===m.resolveMax))
    if(room==='forge')assert.ok(g.enemies[0].armored)
    fight(g)
    breaks+=g.breaks
    verdicts+=g.verdicts
    if(g.exploring)assert.ok(g.leaveRoom())
    finishRoom(s,g)
    if(room==='chapel'||room==='tower'){
      assert.equal(g.mode,'choice')
      assert.equal(g.canReroll,room==='chapel')
      if(g.canReroll)redraw(s)
      s=readSave(s)
      chooseSigil(s,s.run.choices[0])
      decide(s,0)
      if(room==='tower'){
        const fork=structuredClone(s)
        fork.run.step='puzzle'
        const puzzle=makeDuel(fork)
        assert.equal(puzzle.clash,false)
        assert.equal(puzzle.enemies.length,0)
      }
    }
  }
  assert.ok(breaks>0&&verdicts>0)
  assert.equal(s.run.step,'won')
  assert.equal(s.run.active.length,2)
  bank(s)
  assert.equal(readSave(s).profile.wins,deep?2:1)
}

// Suspend an active room, restart at the checkpoint, then search with actual
// movement and sword inputs. Banking a cleared search must not duplicate loot.
{
  const s=freshV11(),initial=newRoom(s)
  initial.step({...emptyInput(),heavy:true})
  initial.cancelCharge()
  assert.notEqual(initial.hero.art,'charge')
  returnToTown(s,initial)
  const resumed=readSave(s),g=makeDuel(resumed)
  assert.equal(g.mode,'ready')
  fight(g)
  assert.ok(g.exploring)
  for(let i=0;i<30*HZ&&!g.field.chest;i++){
    const target=g.field.treasure??g.field.containers.find(c=>!c.broken)
    const p=route(g.court,g.hero,target)
    const d=dist(g.hero,p)||1
    const k={...emptyInput(),x:(p.x-g.hero.x)/d,z:(p.z-g.hero.z)/d}
    if(!g.field.treasure&&dist(g.hero,target)<1.8){k.attack=true;k.aim=target}
    g.step(k)
  }
  assert.ok(g.field.chest)
  returnToTown(resumed,g)
  assert.equal(resumed.run.step,'choice1')
  assert.equal(readSave(resumed).run.reward.chests,1)
  assert.throws(()=>finishRoom(resumed,g))
}
{
  const s=freshV11(),g=newRoom(s)
  g.step({...emptyInput(),x:1})
  for(let i=0;i<30*HZ&&g.mode==='fight';i++)g.step(emptyInput())
  assert.equal(g.mode,'lost')
  finishRoom(s,g)
  assert.equal(readSave(s).run.step,'lost')
  bank(s)
  assert.equal(s.profile.wins,0)
}

// Campaign equipment, movement sigils, third-hit healing and longer reach.
{
  const g=newRoom()
  g.active=new Set([sigil.dawn,sigil.harvest,sigil.beam,sigil.watch,sigil.feather,sigil.mine])
  g.power=.25
  g.health=80
  const m=enemy('lancer',0,3.1)
  g.enemies=[m]
  armCampaign(g)
  g.slash({...frame(0,0),combo:2,art:'quick'},false)
  assert.equal(g.damageDealt,Math.round(31*2*1.25))
  assert.equal(g.health,86)
  g.step({...emptyInput(),dash:true})
  assert.equal(g.dashCD,.52)
  assert.equal(g.bombs.length,1)
  assert.equal(g.parryLimit,.75)
}
{
  const g=newRoom()
  const m=enemy('warden',0,0)
  g.enemies=[m]
  armCampaign(g)
  g.step({...emptyInput(),parry:true})
  g.incoming(m)
  assert.equal(g.counters,1)
  assert.equal(g.health,hpMax)
  assert.equal(m.resolve,m.resolveMax-60)
}
{
  const g=newRoom()
  const oracle=enemy('oracle',0,0,0)
  g.enemies=[oracle]
  oracle.yaw=Math.atan2(g.hero.x,g.hero.z)
  armCampaign(g)
  g.advance(oracle)
  assert.equal(oracle.warning.type,'circle')
  assert.equal(oracle.warning.x,g.hero.x)
}
console.log('Break campaigns: six completed expeditions, sigils, chest search, charge, posture, parry, caster, save/resume, loss and classic compatibility passed')
