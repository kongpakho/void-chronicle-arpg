import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {dist,Duel,enemy,frame,MEMORY} from '../../src/three/echo/combat.ts'
import {confine,courts,travel} from '../../src/three/echo/courts.ts'
import {Field} from '../../src/three/echo/field.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,c,next){
  if(c.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,c)
}})
const {controls}=await import('../../src/three/echo/controls.ts')
const {Clash}=await import('../../src/three/echo/clash.ts')
hook.deregister()

// Deliver down, up and the separate capture-loss event as the browser does.
class Button {
  captures=new Set()
  classList={add(){},remove(){}}
  firstElementChild={setAttribute(){},removeAttribute(){}}
  style={}
  contains(node){return node===this}
  setPointerCapture(id){this.captures.add(id)}
  hasPointerCapture(id){return this.captures.has(id)}
  getBoundingClientRect(){return {top:40,bottom:100,left:40,right:100}}
}
const elements=new Map(),events={}
const el=id=>{
  if(!elements.has(id))elements.set(id,new Button())
  return elements.get(id)
}
globalThis.Element=Button
globalThis.window={addEventListener(type,fn){events[type]=fn}}
globalThis.document={getElementById:el,elementFromPoint:x=>x<0?null:el(x>180?'pause':'arena')}

let g=new Duel(),last,cancels=0,pixels=20
g.clash=true
g.mode='fight'
g.hero=frame(0,0)
g.enemies=[enemy('lancer',.8,0),enemy('warden',-2,0),enemy('archer',5,0)]
g.cancelCharge=()=>cancels++
g.step=input=>{last={...input}}
const noop=()=>{}
const input=controls({
  duel:()=>g,enabled:()=>true,hot:()=>true,pause:()=>input.clear(),wake:noop,tip:noop,
  pick:(x,y)=>({x:(x-80)/pixels,z:(y-80)/pixels})
})
function step(expected){
  input.step()
  for(const [name,v] of Object.entries(expected))assert.deepEqual(last[name],v,name)
}
function key(code,up=false,repeat=false){
  const e={code,repeat,preventDefault(){this.blocked=true}}
  events[up?'keyup':'keydown'](e)
  return !!e.blocked
}
function pointer(id,action,n,options={}){
  const button=el(id)
  const e={pointerId:n,pointerType:n===1?'mouse':'touch',button:0,buttons:1,clientX:40,clientY:80,
    preventDefault(){this.blocked=true},...options}
  button['onpointer'+action](e)
  if(action==='up'||action==='cancel'){
    button.captures.delete(n)
    button.onlostpointercapture(e)
  }
  return !!e.blocked
}

key('KeyJ')
step({tap:true,attack:true,heavy:false})
key('KeyJ',false,true)
step({tap:false,attack:true})
key('KeyJ',true)
key('KeyJ');key('KeyJ',true)
step({tap:true,attack:true})
assert.ok(key('KeyL'))
key('KeyL',true)
step({heavy:true,attack:false,tap:false})
step({heavy:false})

// A real chord can have a stick, two attacks and an independent L key.
pointer('arena','down',2);pointer('arena','move',2,{clientX:75})
pointer('attack','down',3);pointer('heavy','down',4)
step({x:1,tap:true,attack:true,heavy:true})
pointer('heavy','up',4)
step({x:1,tap:false,attack:true,heavy:false})
assert.equal(cancels,0)
pointer('heavy','down',4);key('KeyL')
pointer('heavy','cancel',4)
step({heavy:true,attack:true})
assert.equal(cancels,0)
key('KeyL',true)
pointer('heavy','down',4);pointer('heavy','up',4)
step({heavy:true})
step({heavy:false})
pointer('heavy','down',4);pointer('heavy','move',4,{clientX:140})
step({heavy:false,attack:true})
assert.equal(cancels,1)
pointer('attack','cancel',3);pointer('arena','up',2)
step({x:0,attack:false})

// Aiming at the second enemy must not revert to the nearest one on hold.
const aim={x:-2,z:0}
pointer('arena','down',1)
step({attack:true,tap:true,aim})
pointer('arena','move',1,{clientX:130})
step({attack:true,tap:false,x:0,aim})
pointer('arena','up',1)
step({attack:false,aim:undefined})
pointer('arena','down',1);pointer('arena','up',1)
step({attack:true,tap:true,aim})
step({attack:false,aim:undefined})
const middle={button:1,buttons:4}
assert.ok(pointer('arena','down',1,middle))
step({heavy:true,aim})
pointer('arena','up',1,middle)
step({heavy:false,aim})
step({aim:undefined})
assert.equal(cancels,1)
for(const x of [-1,190]){
  pointer('arena','down',1,middle)
  step({heavy:true})
  pointer('arena','move',1,{...middle,clientX:x})
  pointer('arena','up',1,middle)
  step({heavy:false,aim:undefined})
}
assert.equal(cancels,3)
pointer('arena','down',1,{button:2})
step({dash:true})
pointer('arena','down',1,{clientX:180})
pointer('arena','up',1,{clientX:180})
step({x:1,attack:false,aim:undefined})
pointer('arena','down',1,{...middle,clientX:80,clientY:160})
step({x:0,heavy:true,aim:undefined})
el('arena').onlostpointercapture({pointerId:1})
step({heavy:false})
assert.equal(cancels,4)

// Preview and pause interrupt an already-charging attack. Releasing the
// physical key after either interruption must not queue a delayed smash.
g.history=Array.from({length:MEMORY},()=>frame(0,0))
key('KeyL');step({heavy:true})
key('KeyE')
assert.ok(input.holding)
assert.equal(cancels,5)
key('KeyJ');key('KeyJ',true)
key('KeyE',true)
step({heavy:false,attack:false,echo:true})
key('KeyL',true)
key('KeyE');key('Escape');key('KeyE',true)
assert.equal(input.holding,false)
step({heavy:false,echo:false})
key('KeyL');step({heavy:true})
key('Escape')
assert.equal(cancels,7)
step({heavy:false})
key('KeyL',true)

// A real charge released at the farther opponent keeps the selected side,
// even for a complete click between steps. Losing focus cancels the charge.
for(const duration of [0,8]){
  g=new Clash()
  input.clear()
  g.hero=frame(0,0)
  g.enemies=[enemy('lancer',1.15,0,999),enemy('lancer',-2,0,999)]
  for(const enemy of g.enemies)enemy.speed=0
  pointer('arena','down',1,middle)
  for(let i=0;i<duration;i++)input.step()
  pointer('arena','up',1,middle)
  if(!duration)input.step()
  assert.equal(g.hero.art,'charge')
  input.step()
  assert.equal(g.hero.art,'smash')
  assert.ok(Math.sin(g.hero.yaw)<-.98)
}
g=new Clash()
input.clear()
key('KeyL');input.step()
assert.equal(g.hero.art,'charge')
input.clear()
key('KeyL',true)
input.step()
assert.equal(g.hero.art,undefined)
pointer('heavy','down',7)
input.step()
assert.equal(g.hero.art,'charge')
pointer('heavy','up',7,{clientX:160})
input.step()
assert.equal(g.hero.art,undefined)

// Standard rooms keep their existing one-shot mouse attack and movement.
g=new Duel()
g.step=input=>{last={...input}}
input.clear()
assert.equal(key('KeyL'),false)
pointer('arena','down',1,middle)
step({attack:false,heavy:undefined,tap:undefined,aim:undefined})
const foe=g.enemies[0]
foe.x=-2;foe.z=0
pointer('arena','down',1)
step({attack:true})
step({attack:false})
pointer('arena','up',1)

// A court is optional in the original duel. Click the same map coordinates
// with and without one, including the corner bevel and a solid pillar.
pixels=8
const pillar={x:0,z:0,r:.75}
const court={x:10,z:8,cut:2.5,blocks:[pillar],pads:[]}
function click(x,z,options={}){
  const p={clientX:80+x*pixels,clientY:80+z*pixels,...options}
  pointer('arena','down',1,p);pointer('arena','up',1,p)
}
function walkTo(x,z){
  click(x,z)
  let detour=0
  for(let i=0;i<300;i++){
    input.step()
    assert.ok(!last.attack&&!last.aim)
    const magnitude=Math.hypot(last.x,last.z)
    if(magnitude===0)return detour
    assert.ok(Math.abs(magnitude-1)<1e-6)
    travel(g.court,g.hero,last.x/12,last.z/12)
    for(const b of g.court?.blocks??[])assert.ok(dist(g.hero,b)>=b.r+.39-1e-6)
    detour=Math.max(detour,Math.abs(g.hero.z))
  }
  assert.fail('click-to-move never settled')
}
g.enemies=[]
g.hero=frame(3,2)
walkTo(8,6)
assert.ok(dist(g.hero,{x:6.35,z:5.35})<.15)
const observe=g.step
g={court,reach:g.reach,enemies:[],step:observe,cancelCharge:noop}
for(const clash of [false,true]){
  input.clear()
  g.clash=clash
  g.hero=frame(3,2)
  walkTo(8,6)
  assert.ok(dist(g.hero,{x:8,z:6})<.15)
  const clipped={x:10,z:8}
  confine(court,clipped)
  walkTo(10,8)
  assert.ok(dist(g.hero,clipped)<.15&&dist(g.hero,{x:10,z:8})>1)
  g.hero=frame(-3,0)
  const detour=walkTo(3,0)
  assert.ok(detour>pillar.r+.38&&dist(g.hero,{x:3,z:0})<.15)
  walkTo(0,0)
  assert.ok(dist(g.hero,pillar)<pillar.r+.39+.15)
  g.hero=frame(-1.5,0)
  g.enemies=[enemy('lancer',1.5,0)]
  click(1.5,0)
  step({attack:false,aim:undefined})
  assert.ok(Math.hypot(last.x,last.z)>.9)
  g.hero.z=g.enemies[0].z=.7
  click(1.5,1.3)
  step({attack:false,aim:undefined})
  // Projecting the centre of a post to its rim puts the walk target near
  // this rival, but the raw click hit solid stone.
  g.hero=frame(3,0)
  g.enemies[0].z=0
  click(0,0)
  step({x:-1,attack:false,aim:undefined})
  input.clear()
  g.enemies=[]
}
g.hero=frame(-1.5,0)
g.enemies=[enemy('lancer',1.5,0)]
click(1.5,0,middle)
step({heavy:true,aim:undefined})
step({heavy:false,aim:undefined})
g.hero.z=g.enemies[0].z=1.25
pointer('arena','down',1,{...middle,clientX:92,clientY:90})
step({heavy:true,aim:{x:1.5,z:1.25}})
g.hero.z=-1.25
pointer('arena','up',1,middle)
step({heavy:false,aim:undefined})
g.hero=frame(5.6,2)
g.enemies=[enemy('lancer',7.8,2)]
click(7.8,2)
input.step()
assert.ok(last.attack&&dist(last.aim,g.enemies[0])<1e-6)
// Cross both production posts along the line connecting their centres.
// Use the actual campaign and Clash movement code, with a passive rival.
for(const clash of [false,true])for(const wave of [0,1]){
  g=clash?new Clash():new Duel()
  input.clear()
  g.wave=wave
  if(!clash)g.field=new Field(wave?'tower':'chapel',0)
  assert.equal(g.court,courts[wave])
  const [a,b]=g.court.blocks
  const line=x=>a.z+(x-a.x)*(b.z-a.z)/(b.x-a.x)
  g.hero=frame(-8,line(-8))
  Object.assign(g.enemies[0],{x:0,z:-5,stun:100})
  click(8,line(8))
  for(let i=0;i<300;i++){
    input.step()
    for(const post of g.court.blocks)assert.ok(dist(g.hero,post)>=post.r+.39-1e-6)
  }
  assert.ok(dist(g.hero,{x:8,z:line(8)})<.15)
  assert.equal(g.hero.pose,'idle')
}
console.log('Clash input: tap, charge, mouse aim, touch chords, capture loss, preview, pause, court navigation and standard rooms passed')
