import assert from 'node:assert/strict'
import {Duel,STEP,enemy,frame} from '../../src/three/echo/combat.ts'
import {campaignDuel} from '../../src/three/echo/clash.ts'
import {Field} from '../../src/three/echo/field.ts'
import {displacement,impactAt} from '../../src/three/echo/impact.ts'
import {advanceImpulse,clearImpulse,hitImpulse,launchImpulse} from '../../src/three/echo/impulse.ts'

const near=(actual,expected,tol=1e-7)=>assert(Math.abs(actual-expected)<tol,actual+' vs '+expected)
function fixture(breaking=false,modern=true,kind='lancer'){
  const g=breaking?campaignDuel(23,'blade'):new Duel(23,'blade')
  g.field=new Field('chapel',g.seed)
  if(modern)g.setWeapon('greatsword')
  const m=enemy(kind,0,0,10)
  m.speed=0;m.hp=m.max=3000
  g.enemies=[m]
  const hit=impactAt(m,0,.84,{...frame(0,-1),weapon:'greatsword',combo:2})
  return {g,m,hit}
}
function run(g,m,fps=60){
  const walls=[],positions=[]
  for(let i=0;i<fps;i++){
    const wall=advanceImpulse(g,m,1/fps)
    if(wall)walls.push(wall)
    if(g.court){
      const {x,z,cut,blocks}=g.court
      assert(Math.abs(m.x)<=x+1e-8&&Math.abs(m.z)<=z+1e-8)
      assert(Math.abs(m.x)+Math.abs(m.z)<=x+z-cut+1e-8)
      for(const b of blocks)assert(Math.hypot(m.x-b.x,m.z-b.z)>=b.r+m.radius-1e-8)
    }
    positions.push({...m})
  }
  return {walls,positions}
}

// Contact plus integrated travel equals the old classic displacement.
// Compare actual wound + advance with a direct half-speed integration.
for(const modern of [false,true]){
  const {g,m,hit}=fixture(false,modern)
  const total=displacement(m,hit)
  g.wound(m,30,0,hit)
  near(m.z,total*(modern?.32:1))
  const first=m.z
  g.advance(m,STEP)
  if(modern)assert(m.z>first&&m.z<total)
  for(let i=0;i<60;i++)g.advance(m,STEP)
  near(m.z,total)
  assert.equal(m.hp,2970)
}
const expected=(13-.32)*STEP/-Math.expm1(-8.2*STEP)
for(const fps of [30,60,120]){
  const a=fixture()
  hitImpulse(a.g,a.m,0,a.hit)
  const {positions}=run(a.g,a.m,fps)
  near(a.m.z,displacement(a.m,a.hit))
  assert(positions.at(-1).z===positions.at(-10).z)
  const b=fixture(true)
  launchImpulse(b.g,b.m,0,13,'smash')
  // Echo, fire, wall damage, and normal melee must not inject a second
  // impulse or cancel the motion already in flight.
  hitImpulse(b.g,b.m,Math.PI,{...b.hit,ghost:true})
  hitImpulse(b.g,b.m,Math.PI,impactAt(b.m,Math.PI,1))
  hitImpulse(b.g,b.m,Math.PI,b.hit)
  const trace=run(b.g,b.m,fps)
  near(b.m.z,expected)
  if(fps===60)near(trace.positions[0].z,13*STEP)
  assert(!trace.walls.length)
  let last=0,v=Infinity
  for(const p of trace.positions){
    const velocity=(p.z-last)*fps
    assert(velocity>=0&&velocity<=v+1e-7)
    last=p.z;v=velocity
  }
}

// Pillar, outer boundary and chamfer collisions are swept. Only the first
// contact can trigger damage. Grazing preserves a damped tangent.
for(const target of ['pillar','edge','corner']){
  const {g,m}=fixture(true)
  const {x,z,cut,blocks}=g.court
  let yaw=Math.PI/2
  if(target==='pillar'){
    const b=blocks[1]
    m.x=b.x-b.r-m.radius-.15;m.z=b.z
  }else if(target==='edge'){m.x=x-.1;yaw-=.35}
  else{m.x=x-cut/2-.1;m.z=z-cut/2-.1;yaw=Math.PI/4}
  launchImpulse(g,m,yaw,13,'smash')
  const {walls,positions}=run(g,m)
  assert.equal(walls.length,1)
  near(walls[0].angle,yaw)
  near(walls[0].speed,13)
  assert.equal(walls[0].art,'smash')
  if(target==='edge'){
    near(positions[0].x,x)
    assert(m.x<x&&m.x>x-.15)
    assert(m.z>positions[0].z&&m.z<.26)
  }
}
for(const speed of [2.99,3,3.01]){
  const {g,m}=fixture(true)
  m.z=g.court.z-.01
  launchImpulse(g,m,0,speed,'rush')
  assert.equal(run(g,m).walls.length,Number(speed>3))
}

// The existing wall-damage handler still has sole ownership of rewards.
for(const modern of [false,true])for(const bonus of [false,true]){
  const {g,m}=fixture(true,modern)
  if(bonus)g.techniques.push(1)
  m.z=g.court.z-.18
  Object.assign(g.hero,{x:0,z:m.z-1.5,yaw:0,art:'rush',combo:0})
  g.slash(g.hero,false)
  const before=m.hp
  for(let i=0;i<60;i++)g.advance(m,STEP)
  assert.equal(before-m.hp,bonus?67:24)
  assert.equal(g.events.filter(e=>e.kind==='wall').length,1)
}

// The eight-hit finisher keeps the victim close until the last contact.
// A hit during the fall does not restart the launch or fling it backwards.
for(const breaking of [false,true]){
  const {g,m,hit}=fixture(breaking)
  const skill={...hit,weapon:'twins',weaponSkill:'twins',technique:3,pulses:8}
  for(let pulse=0;pulse<7;pulse++)g.wound(m,15,0,{...skill,pulse})
  assert(m.z>0&&m.z<.06)
  const before=m.z
  g.wound(m,15,0,{...skill,pulse:7})
  assert.equal(m.tumble.phase,'air')
  const contact=m.z
  g.advance(m,STEP)
  assert(m.z>contact&&contact>before)
  const falling=m.z
  launchImpulse(g,m,Math.PI,15,'verdict')
  hitImpulse(g,m,Math.PI,{...skill,pulse:7})
  assert.equal(m.z,falling)
  for(let i=0;i<45;i++)g.advance(m,STEP)
  near(m.z-before,displacement(m,hit)*3.4)
  assert(m.z<.7)
}
for(const kind of ['elite','astron','eclipse','cancel','dead']){
  const {g,m}=fixture(true,true,kind==='astron'?'astron':'warden')
  m.elite=kind==='elite'
  if(kind==='eclipse')g.eclipse={index:0}
  launchImpulse(g,m,0,13,'smash')
  if(kind==='cancel')clearImpulse(m)
  if(kind==='dead')g.wound(m,m.hp,0)
  run(g,m)
  if(kind==='elite')assert(m.z>0&&m.z<expected*.56)
  else assert.equal(m.z,0)
}
console.log('v11.17 impulses: 32% classic contact, 30/60/120 Hz agreement, 13 m/s launch '+expected.toFixed(3)+' m, single wall credit, skill and boss limits passed')
