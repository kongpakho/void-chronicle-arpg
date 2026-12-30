import assert from 'node:assert/strict'
import {Duel,emptyInput,enemy,frame,MEMORY,STEP} from '../../src/three/echo/combat.ts'
import {armCampaign,campaignDuel} from '../../src/three/echo/clash.ts'
import {Field} from '../../src/three/echo/field.ts'
import {astral} from '../../src/three/echo/astral.ts'
import {weapons} from '../../src/three/echo/weapons.ts'
import {sigil} from '../../src/three/echo/sigils.ts'

const wait=emptyInput(),attack={...wait,attack:true}
function arena(breaking,id,distance=1.7){
  const g=breaking?campaignDuel(7,'blade'):new Duel(7,'blade')
  const m=enemy('lancer',0,distance)
  m.hp=m.max=2000
  g.field=new Field('chapel',7)
  g.enemies=[m]
  // Keep the target in place to measure simulated distance and contact
  // timing independently of its decision to advance or counterattack.
  g.advance=()=>{}
  if(breaking)armCampaign(g)
  Object.assign(g.hero,{x:0,z:0,yaw:0})
  assert.equal(g.weaponId,undefined)
  g.weapon=4
  if(id)g.setWeapon(id)
  assert.equal(g.weapon,4)
  assert.equal(g.weaponId,id)
  return {g,m}
}

for(const breaking of [false,true]){
  const old=arena(breaking)
  old.g.step({...wait,weaponSkill:true})
  assert.equal(old.g.mode,'ready')
  assert.equal(old.g.weaponArt,undefined)
  for(const id of ['twins','greatsword','spear','staff']){
    const {g,m}=arena(breaking,id)
    const moves=weapons[id].combo
    let index=0,start=0,hp=m.hp
    for(let t=0;t<120&&index<3;t++){
      g.events.length=0
      g.step(attack)
      g.setWeapon('sword')
      assert.equal(g.weaponId,id)
      const move=moves[index]
      if(!g.hero.hit){assert.equal(hp,m.hp);continue}
      assert.equal(t,start+move.hit)
      assert.equal(g.hero.combo,index)
      assert.equal(g.hero.range,move.reach)
      assert.equal(g.hero.arc,move.arc/2)
      assert.equal(g.hero.duration,move.ticks*STEP)
      assert.equal(g.hero.contactAt,move.hit*STEP)
      assert.equal(hp-m.hp,move.damage)
      assert.equal(m.impactWeapon,id)
      const trace=g.events.find(e=>e.kind===(id==='staff'?'bolt':'weaponCut'))
      assert.equal(trace.weapon,id)
      assert.equal(trace.combo,index)
      assert(!trace.ghost)
      hp=m.hp;index++;start+=move.ticks
    }
    assert.equal(index,3)
    if(breaking)assert.equal(g.breaks,+(id==='greatsword'))
    if(id==='staff')assert.equal(g.hero.z,0)

    // A saved hit must retain its own range and half-angle, even after
    // entering another combo step. Preview and replay use the same sector.
    const strike=g.history.find(f=>f.hit)
    const path=g.preview().path
    assert.equal(path.find(f=>f.hit),strike)
    const put=(distance,angle)=>{
      m.x=strike.x+distance*Math.sin(angle)
      m.z=strike.z+distance*Math.cos(angle)
    }
    put(strike.range+m.radius+.005,0);assert(!g.connects(strike,m))
    put(1,strike.arc+.005);assert(!g.connects(strike,m))
    put(1,strike.arc-.005);assert(g.connects(strike,m))
    const echo=arena(breaking,id)
    echo.g.history=[strike,...Array.from({length:MEMORY-1},()=>frame(0,0))]
    echo.g.step({...wait,x:1,echo:true})
    assert.equal(echo.m.max-echo.m.hp,Math.round(moves[0].damage*.75))
    assert(echo.g.events.some(e=>e.weapon===id&&e.ghost))
  }

  for(const id of ['spear','staff']){
    const {g,m}=arena(breaking,id,weapons[id].combo[0].reach)
    for(let i=0;i<=weapons[id].combo[0].hit;i++)g.step(attack)
    assert.equal(m.max-m.hp,weapons[id].combo[0].damage)
    const hidden=arena(breaking,id)
    const pillar=hidden.g.court.blocks[0]
    Object.assign(hidden.g.hero,{x:pillar.x,z:pillar.z-1.58})
    Object.assign(hidden.m,{x:pillar.x,z:pillar.z+1.58})
    hidden.g.active.add(sigil.beam)
    for(let i=0;i<=weapons[id].combo[0].hit;i++)hidden.g.step(attack)
    const miss=hidden.g.events.find(e=>e.kind===(id==='staff'?'bolt':'weaponCut'))
    assert(miss.z<=pillar.z-pillar.r+1e-8)
    assert.equal(hidden.m.hp,hidden.m.max)
    assert.equal(hidden.g.hero.range,weapons[id].combo[0].reach+.8)
  }

  // Weapon art wins a simultaneous press, cannot echo, and releases
  // controls back to the ordinary F ability after the final cast frame.
  const {g}=arena(breaking,'twins')
  g.astral=astral()
  g.step({...wait,weaponSkill:true,astral:true})
  assert.equal(g.hero.weaponSkill,'twins')
  for(let i=0;i<weapons.twins.skillTicks;i++)g.step(wait)
  assert(!g.astral.cooldown&&!g.astral.pending&&!g.astral.effect)
  assert(!g.weaponArt.effect&&g.weaponArt.cooldown>0)
  assert(!g.history.some(f=>f.hit))
  assert.equal(g.history.filter(f=>f.pulse?.key==='C').length,weapons.twins.skillHits.length)
  while(!g.hasEcho)g.step(wait)
  g.step({...wait,echo:true})
  assert(g.canSkill)
  g.step({...wait,swap:true})
  assert(!g.canSkill)
  assert(g.events.some(e=>e.kind==='cleave'))
}
console.log('v11 weapons: dual-mode combos, hit sectors, reach, cover, posture, replay and skill priority passed')
