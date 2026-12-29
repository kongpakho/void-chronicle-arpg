import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {begin,freshSave,freshV11,makeDuel,readSave,returnToTown} from '../../src/three/echo/adventure.ts'
import {Duel,emptyInput,enemy,frame,hpMax,HZ,MEMORY} from '../../src/three/echo/combat.ts'
import {Clash} from '../../src/three/echo/clash.ts'
import {blocked} from '../../src/three/echo/courts.ts'
import {arts,castTicks,contactTick} from '../../src/three/echo/astral.ts'
import {sigil} from '../../src/three/echo/sigils.ts'
import {fittingSet} from '../../src/three/echo/gear.ts'

// Exercise the production keyboard, pointer and step handlers. Node needs
// the same extension fallback that Vite provides for controls.ts.
const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {controls}=await import('../../src/three/echo/controls.ts')
hook.deregister()
class Element{
  classList={add(){},remove(){}}
  firstElementChild={removeAttribute(){}}
  setPointerCapture(){}
}
const buttons=new Map(),events={}
function el(id){
  if(!buttons.has(id))buttons.set(id,new Element())
  return buttons.get(id)
}
globalThis.Element=Element
globalThis.document={getElementById:el}
globalThis.window={addEventListener:(name,fn)=>{events[name]=fn}}
let g,tip,rerolls=0
const input=controls({
  duel:()=>g,hot:()=>g.mode==='fight'||g.mode==='ready',enabled:()=>true,
  wake(){},tip:s=>{tip=s},reroll:()=>rerolls++,equip:style=>g.equip(style),
  pause:()=>input.clear()
})
function key(code,up=false,repeat=false){
  const e={code,key:code.replace('Digit',''),repeat,preventDefault(){this.consumed=true}}
  events[up?'keyup':'keydown'](e)
  return !!e.consumed
}
function tap(code){key(code);key(code,true)}
function touch(action,id='astral'){
  const e={pointerId:3,pointerType:'touch',button:0,preventDefault(){}}
  el(id)['onpointer'+action](e)
  if(action==='up')el(id).onlostpointercapture(e)
}
function step(n=1){for(let i=0;i<n;i++)input.step()}
function load(duel){g=duel;input.clear();tip=''}
function room(style='blade',mode='break',room='chapel'){
  const s=freshV11()
  s.style=style;s.extra.combat=mode
  begin(s,false,127)
  s.run.step=room
  load(makeDuel(s))
  return s
}
function dummy(x=1.7,z=0){
  return Object.assign(enemy('lancer',x,z),{stun:100,max:2000,hp:2000})
}
function training(style,mode){
  room(style,mode)
  g.hero=frame(0,0)
  g.enemies=[dummy()]
}
const hits=()=>g.events.filter(e=>e.kind==='hit').map(e=>e.value)

assert.equal(contactTick,12)
assert.equal(castTicks,26)
for(const mode of ['classic','break']){
  for(const [style,damage,cd] of [['blade',110,9],['shift',48,11],['focus',52,14]]){
    training(style,mode)
    g.health=90
    const m=g.enemies[0]
    assert.ok(key('KeyR'))
    step()
    assert.equal(g.mode,'fight')
    assert.equal(g.astral.effect.style,style)
    assert.equal(g.astral.cooldown,cd*HZ)
    // A held R must not queue another cast when the cooldown expires.
    for(let tick=0;tick<cd*HZ+3;tick++){
      if(tick){
        if(tick%6===0)key('KeyR',false,true)
        step()
      }
      assert.equal(g.astral.cooldown,Math.max(0,cd*HZ-tick))
      assert.equal(g.hero.pose==='cast',tick<castTicks)
      assert.equal(g.hero.invocation,tick<castTicks?style:undefined)
      assert.equal(g.hero.hit,false)
      const pulses=style==='shift'?Math.min(3,Math.floor(tick/12)):Number(tick>=12)
      assert.equal(g.damageDealt,pulses*damage)
      assert.equal(g.health,90+(style==='focus'&&tick>=12?12:0))
      if(style==='focus'&&tick===161){
        assert.equal(g.slowTicks,0)
        // Twelve full-speed ticks followed by exactly 150 half-speed ticks.
        assert.ok(Math.abs(m.stun-(100-(12+75)/HZ))<1e-7)
      }
      if(tick===88)assert.equal(g.astral.effect,null)
    }
    assert.deepEqual(hits(),style==='shift'?[48,48,48]:[damage])
    assert.equal(g.syncs,0)
    key('KeyR',true)
    touch('down');touch('up');step()
    assert.equal(g.astral.cooldown,arts[style].cd*HZ)
    tap('KeyR');step()
    assert.match(tip,/冷卻/)
    assert.equal(g.astral.pending,0)
    assert.equal(g.astral.effect.tick,1)
  }
}

// Lost touch and pause discard pending inputs, but each source is independent.
for(const mode of ['classic','break']){
  training('blade',mode)
  touch('down');touch('cancel');step()
  assert.equal(g.astral.cooldown,0)
  tap('KeyR');touch('down');touch('cancel');step()
  assert.equal(g.hero.pose,'cast')
  training('blade',mode)
  tap('Space');tap('KeyR');step()
  assert.ok(g.astral.pending>0)
  tap('Escape')
  assert.equal(g.astral.pending,0)
  step(40)
  assert.equal(g.astral.cooldown,0)
  touch('down');step(9*HZ+3)
  assert.equal(g.astral.cooldown,0)
  touch('up')
  el('astral').onclick({detail:0})
  step()
  assert.equal(g.hero.pose,'cast')
}

// C is a one-shot command, independent of R and of any cancelled pointer.
for(const mode of ['classic','break']){
  training('blade',mode);g.setWeapon('twins')
  touch('down','weapon-skill');touch('cancel','weapon-skill');step()
  assert.equal(g.weaponArt.cooldown,0)
  tap('Space');tap('KeyC');step()
  assert.ok(g.weaponArt.pending>0)
  tap('Escape');step(45)
  assert.equal(g.weaponArt.cooldown,0)
  assert.ok(key('KeyC'))
  touch('down','weapon-skill');touch('cancel','weapon-skill')
  step()
  assert.equal(g.hero.weaponSkill,'twins')
  assert.equal(g.weaponArt.cooldown,HZ*9)
  tap('KeyR');step(42)
  assert.equal(g.astral.cooldown,0)
  for(let i=0;i<9*HZ;i++){if(!(i%6))key('KeyC',false,true);step()}
  key('KeyC',true)
  assert.equal(g.weaponArt.cooldown,0)
  touch('down','weapon-skill');touch('up','weapon-skill');step()
  assert.equal(g.weaponArt.cooldown,HZ*9)
  training('shift',mode);g.setWeapon('staff')
  g.enemies=[dummy(0,10)]
  tap('KeyC');step()
  assert.match(tip,/公尺/)
  assert.equal(g.mode,'ready')
  assert.equal(g.weaponArt.cooldown,0)
}

// Taps, cancelled touches and button repeats all pass through the real
// controller. Energy and cooldown must not change until a cast actually starts.
for(const mode of ['classic','break']){
  training('blade',mode);g.setWeapon('sword');g.setTechnique(0,1)
  tap('KeyV');step()
  assert.equal(g.mode,'ready')
  assert.match(tip,/能量/)
  touch('down','technique');touch('cancel','technique')
  step()
  assert.equal(g.technique.cooldown,0)
  tap('Space');tap('KeyX');step()
  assert.ok(g.technique.pending>0)
  tap('Escape');step(50)
  assert.equal(g.technique.cooldown,0)
  assert.ok(key('KeyX'))
  step()
  assert.equal(g.technique.effect.slot,0)
  assert.equal(g.technique.cooldown,6*HZ)
  for(let i=0;i<=6*HZ;i++){if(!(i%6))key('KeyX',false,true);step()}
  key('KeyX',true)
  assert.equal(g.technique.cooldown,0)
  g.technique.energy=100
  touch('down','ultimate');touch('cancel','ultimate');step()
  assert.equal(g.technique.energy,100)
  touch('down','ultimate');touch('up','ultimate');step()
  assert.equal(g.technique.effect.slot,3)
  assert.equal(g.technique.energy,0)
  tap('KeyC');tap('KeyR');step()
  assert.equal(g.weaponArt.cooldown,0)
  assert.equal(g.astral.cooldown,0)
  training('blade',mode);g.setWeapon('staff');g.setTechnique(0,1)
  g.enemies=[dummy(0,15)]
  tap('KeyX');step()
  assert.equal(g.mode,'ready')
  assert.equal(g.technique.cooldown,0)
  assert.match(tip,/可見/)
}

// Starfall chooses the nearest *visible* target at cast time. It does not
// track a moving target, strike behind a pillar, or relocate on later hits.
room('shift')
g.enemies=[Object.assign(enemy('warden',-6,-6),{stun:100})]
assert.ok(blocked(g.court,g.hero,g.enemies[0]))
tap('KeyR');step(35)
assert.match(tip,/視線|掩體/)
assert.equal(g.astral.cooldown,0)
assert.equal(g.astral.effect,null)
assert.deepEqual(hits(),[])
// A valid key press also needs a valid target at the end of its buffer.
Object.assign(g.enemies[0],{x:g.hero.x+1.5,z:g.hero.z})
tap('KeyK');tap('KeyR');step()
assert.ok(g.astral.pending)
Object.assign(g.enemies[0],{x:-6,z:-6})
step(35)
assert.equal(g.astral.cooldown,0)
assert.equal(g.astral.pending,0)
Object.assign(g.enemies[0],{x:g.hero.x+1.5,z:g.hero.z})
tap('KeyR');step(13)
assert.deepEqual(hits(),[48])
training('shift')
const pillar=g.court.blocks[0]
g.hero=frame(pillar.x-1.5,pillar.z)
const hidden=dummy(pillar.x+1.5,pillar.z)
const target=dummy(g.hero.x,g.hero.z+4)
const other=dummy(g.hero.x+1.6,g.hero.z+4)
g.enemies=[hidden,target,other]
tap('KeyR');step()
assert.equal(g.astral.effect.x,target.x)
assert.equal(g.astral.effect.z,target.z)
target.z+=4
step(36)
assert.equal(hidden.hp,hidden.max)
assert.equal(target.hp,target.max)
assert.equal(other.hp,other.max-144)
training('blade')
g.hero=frame(pillar.x-1.5,pillar.z)
g.enemies=[hidden,dummy(4,3)]
tap('KeyR');step(13)
assert.deepEqual(hits(),[])

// Real forge placement and break-mode armor, including phase protection.
for(const [state,expected] of [['armored',40],['exposed',110],['brand',13]]){
  room('blade','break','forge')
  g.hero=frame(0,1.5)
  assert.ok(g.enemies[0].armored)
  if(state==='exposed')g.enemies[0].fracture=1
  if(state==='brand')g.brand={x:6,z:0,radius:1.5,time:1,full:1}
  tap('KeyR');step(13)
  assert.deepEqual(hits(),[expected])
}

// R buffers behind defense and committed strikes without cancelling them.
for(const mode of ['break','classic']){
  for(const [code,pose] of [['Space','roll'],['KeyK','guard'],['KeyJ','swing']]){
    training('blade',mode)
    tap(code)
    if(code==='KeyJ')step()
    tap('KeyR');step()
    assert.equal(g.hero.pose,pose)
    assert.ok(g.astral.pending)
    for(let i=0;i<32&&!g.astral.cooldown;i++)step()
    assert.equal(g.hero.pose,'cast')
    if(code==='KeyJ')assert.equal(hits().length,1)
    assert.equal(g.astral.pending,0)
  }
}
training('blade')
key('KeyL');step(8);tap('KeyR');step(33)
assert.equal(g.hero.art,'charge')
assert.equal(g.astral.pending,0)
key('KeyL',true);step(40)
assert.equal(g.astral.cooldown,0)
assert.equal(hits().length,1)

// The replay tape may contain the cast pose, but never a fictitious attack.
training('shift')
tap('KeyR');step(MEMORY)
assert.equal(g.hasEcho,true)
tap('KeyE');step(MEMORY)
assert.equal(g.echoes,1)
assert.deepEqual(hits(),[48,48,48])
assert.equal(g.syncs,0)

// R has no F cost. F during casting must not prime a free Falcon riposte.
training('blade')
g.active.add(sigil.falcon)
tap('KeyK');step(MEMORY)
key('KeyE')
assert.ok(input.holding)
tap('KeyR')
key('KeyE',true);step()
assert.ok(g.canSkill)
assert.equal(g.astral.cooldown,0)
tap('KeyR');step()
tap('KeyF');step()
assert.equal(g.riposte,false)
assert.ok(g.canSkill)
step(castTicks)
// The original F press is released when the animation finishes.
assert.ok(g.riposte)
assert.equal(g.canSkill,false)

// No casts in the clear interval, no stuck VFX while searching the room.
training('blade')
g.enemies[0].hp=1
tap('KeyJ');step()
tap('KeyR');step()
assert.ok(g.astral.pending)
step(32)
assert.ok(g.interlude>0&&!g.exploring)
assert.equal(g.astral.pending,0)
tap('KeyR');step(35)
assert.ok(g.exploring)
assert.equal(g.astral.cooldown,0)
training('blade')
g.enemies[0].hp=1
tap('KeyR');step(125)
assert.ok(g.exploring)
assert.equal(g.kills,1)
assert.equal(g.astral.effect,null)

// Equipment survives a checkpoint. Cast, cooldown and queued input do not.
const s=freshV11(),gear=s.extra.data.gear
gear.items=fittingSet(3);gear.nextId=5;gear.equipped=[1,0,3,0]
s.style='blade'
begin(s,false,521)
load(makeDuel(s))
const before=JSON.stringify(s)
assert.deepEqual(g.astral.equipment.map(item=>item.id),[1,3])
g.hero=frame(0,0);g.enemies=[dummy()]
tap('KeyR');step(13)
assert.deepEqual(hits(),[Math.round(110*1.09)])
returnToTown(s,g)
assert.equal(JSON.stringify(s),before)
load(makeDuel(readSave(JSON.parse(before))))
assert.deepEqual(g.astral,{pending:0,cooldown:0,effect:null,equipment:[gear.items[0],gear.items[2]]})
tap('Digit3');tap('KeyR');step()
assert.equal(g.astral.effect.style,'focus')
step(12)
assert.equal(g.health,hpMax)
g.mode='choice'
tap('KeyR')
assert.equal(rerolls,1)

// Puzzle rooms, legacy expeditions, trials and bare practice stay untouched.
room('blade','break','puzzle')
const legacy=freshSave()
begin(legacy,false,208)
for(const duel of [g,makeDuel(legacy),new Clash(),new Duel(),Duel.practice()]){
  load(duel)
  assert.equal(g.astral,undefined)
  assert.equal(g.weaponArt,undefined)
  assert.equal(g.technique,undefined)
  assert.equal(key('KeyX'),false)
  assert.equal(key('KeyV'),false)
  key('KeyX',true);key('KeyV',true)
  assert.equal(key('KeyC'),false)
  key('KeyC',true)
  assert.equal(key('KeyR'),false)
  key('KeyR',true);step()
  g.step({...emptyInput(),astral:true})
  assert.equal(g.mode,'ready')
  assert.equal(g.damageDealt,0)
}
console.log('Astral: keyboard, touch, timing, queue, visibility, armor, echo, checkpoint and legacy isolation passed')
