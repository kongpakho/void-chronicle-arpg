import assert from 'node:assert/strict'
import {Duel,enemy,emptyInput,MEMORY} from '../../src/three/echo/combat.ts'
import {campaignDuel} from '../../src/three/echo/clash.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'
import {techniqueFor} from '../../src/three/echo/techniques.ts'
import {astral} from '../../src/three/echo/astral.ts'
import {sigil} from '../../src/three/echo/sigils.ts'
import {worldEvents} from '../../src/three/echo/worldEvents.ts'

const tick=(g,k={})=>g.step({...emptyInput(),...k})
function room(id,style='blade',slot=0,breaking=true){
  const g=breaking?campaignDuel(0,style):new Duel(0,style)
  g.setWeapon(id);g.setTechnique(slot,1);g.astral=astral()
  Object.assign(g.hero,{x:0,z:0,yaw:0})
  const m=enemy('lancer',0,1.6)
  Object.assign(m,{hp:5000,max:5000,resolve:200,resolveMax:200,broken:0})
  g.enemies=[m];g.advance=()=>{}
  return {g,m}
}
function record(g,input){
  for(let i=0;i<MEMORY;i++)tick(g,i?{}:input)
  assert(g.hasEcho)
  g.events.length=0
}
function play(g,n=MEMORY){
  for(let i=0;i<n;i++)tick(g,{echo:i===0})
}
const hits=g=>g.events.filter(e=>e.kind==='hit'&&e.ghost).map(e=>e.value)
for(const breaking of [true,false])for(const id of weaponIds){
  for(const slot of [-1,0,1,2,3]){
    const {g,m}=room(id,'blade',Math.max(slot,0)%3,breaking)
    if(slot===3)g.technique.energy=100
    record(g,{weaponSkill:slot===-1,technique:slot>=0&&slot<3,ultimate:slot===3})
    const spec=slot===-1?weapons[id]:techniqueFor(id,slot)
    const times=slot===-1?spec.skillHits:spec.hits
    const energy=g.technique.energy,health=g.health,hp=m.hp
    const cd=[g.weaponArt.cooldown,g.technique.cooldown]
    const replay=[]
    for(let i=0;i<MEMORY;i++){
      tick(g,{echo:i===0})
      if(g.echo?.pulse)replay.push(i)
    }
    assert.deepEqual(replay,slot===3?times.slice(0,1):times)
    const expected=slot===3?[]:times.map(()=>Math.round((spec.skillDamage??spec.damage)*.5))
    assert.deepEqual(hits(g),expected,id+' slot '+slot)
    assert.equal(hp-m.hp,expected.reduce((a,b)=>a+b,0))
    assert.equal(g.technique.energy,energy)
    assert.equal(g.health,health)
    assert.deepEqual([g.weaponArt.cooldown,g.technique.cooldown],cd.map(n=>Math.max(0,n-MEMORY)))
    assert.equal(g.syncs,0)
    assert(!g.history.some(f=>f.pulse))
  }
}
for(const [style,values] of [['shift',[17,17,17]],['blade',[39]],['focus',[18]]]){
  const {g}=room('sword',style)
  g.health=50
  record(g,{astral:true})
  const hp=g.health
  play(g)
  assert.deepEqual(hits(g),values)
  assert.equal(g.health,hp)
  assert.equal(g.slowTicks,0)
}
// A live X after the recorded C (or a V mark) consumes one pairing.
for(const ultimate of [false,true])for(const flank of [false,true]){
  const {g,m}=room('sword')
  if(ultimate)g.technique.energy=100
  record(g,ultimate?{ultimate}:{weaponSkill:true})
  if(flank)g.hero.z=3.2
  const t=g.history.findIndex(f=>f.pulse)
  play(g,t+1)
  const fx=worldEvents();fx.step(g)
  assert(fx.live.some(f=>f.id==='echo'))
  if(ultimate)assert.deepEqual(hits(g),[])
  tick(g,{technique:true})
  for(let i=0;i<20;i++)tick(g)
  assert.equal(g.syncs,1)
  assert.equal(g.pincers,Number(flank))
  assert.equal(m.resolve,186)
  assert.equal(g.events.find(e=>e.kind===(flank?'pincer':'sync')).value,techniqueFor('sword',0).damage+(flank?32:16))
  assert.equal(!!m.fracture,flank)
}
{
  const {g,m}=room('sword','shift')
  record(g,{weaponSkill:true})
  const pulse=g.history.find(f=>f.pulse).pulse
  g.hero.x=3
  tick(g,{echo:true});tick(g,{swap:true})
  assert.equal(pulse.origin.x,0)
  assert.equal(g.playback.find(f=>f.pulse).pulse.origin.x,3)
  const hp=m.hp
  for(let i=0;i<45;i++)tick(g)
  assert.equal(m.hp,hp,'twin cannot duplicate the original skill')
}
{
  const {g,m}=room('sword')
  record(g,{weaponSkill:true})
  m.x=4
  play(g)
  assert.deepEqual(hits(g),[],'replay must miss a moving target')
}
{
  const {g,m}=room('sword')
  record(g,{weaponSkill:true})
  const f=g.history.find(f=>f.pulse)
  assert(g.previewConnects(f,m))
  Object.defineProperty(g,'court',{value:{...g.court,blocks:[{x:0,z:.8,r:.25}]}})
  assert(!g.previewConnects(f,m))
  play(g)
  assert.deepEqual(hits(g),[],'current cover blocks recorded attacks')
}
{
  const {g}=room('sword')
  record(g,{weaponSkill:true})
  play(g,g.history.findIndex(f=>f.pulse)+1)
  tick(g,{attack:true})
  for(let i=0;i<10;i++)tick(g)
  assert.equal(g.syncs,1)
  assert.equal(g.events.find(e=>e.kind==='sync').skillKey,'C')
}
{
  const {g}=room('sword')
  g.active.add(sigil.reflux)
  record(g,{weaponSkill:true})
  play(g)
  assert(g.hasEcho)
  assert.deepEqual(hits(g),[50])
  play(g)
  assert.deepEqual(hits(g),[50],'a replay never records itself')
}
console.log('Echo skills: 50 weapon casts, 3 astrals, V marks, pressure, flank, movement, cover, swap and resources passed')
