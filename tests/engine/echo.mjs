import assert from 'node:assert/strict'
import {Duel,enemy,emptyInput,danger,dist,executable,frame,hitsSlash,hpMax,bounds,MEMORY,STEP} from '../../src/three/echo/combat.ts'

const run=(g,frames,input={})=>{
  for(let i=0;i<frames;i++)g.step({...emptyInput(),...input})
}
function duel(){
  const g=new Duel()
  g.enemies=[enemy('archer',5,-4,1000)]
  g.enemies[0].speed=0
  return g
}
function stationary(kind='lancer'){
  const g=new Duel()
  g.mode='fight'
  g.hero=frame(-5,-4)
  const m=enemy(kind,0,0,999)
  m.speed=0
  g.enemies=[m]
  return {g,m}
}
const front=()=>frame(0,1,Math.PI)
const behind=()=>frame(0,-1)

{
  const g=duel()
  run(g,600)
  assert.equal(g.time,0)
  run(g,1,{attack:true})
  run(g,24,{x:1})
  run(g,25,{z:1})
  run(g,MEMORY-51)
  assert.equal(g.history.length,MEMORY-1)
  run(g,1,{echo:true})
  assert.equal(g.echo,null)
  assert(g.hasEcho)
  const frames=[...g.history]
  assert.equal(frames.filter(p=>p.hit).length,1)
  for(let i=0;i<MEMORY;i++){
    run(g,1,{echo:true,x:-1})
    if(i<MEMORY-1)assert.deepEqual(g.echo,frames[i])
  }
  assert.equal(g.echoes,1)
  assert.equal(g.events.filter(e=>e.kind==='blue').length,1)
  assert.equal(g.echo,null)
  assert(!g.hasEcho)
  assert.equal(g.playback.length,0)
}
{
  // Reproducible opening with normal controls. Step behind the warden before
  // replaying the front-facing slashes from four seconds earlier.
  const g=new Duel()
  run(g,216,{attack:true})
  run(g,1,{attack:true,dash:true})
  run(g,MEMORY-217,{attack:true})
  run(g,1,{attack:true,echo:true})
  run(g,120,{attack:true})
  assert(g.events.some(e=>e.kind==='pincer'&&e.foe==='warden'))
  assert(g.events.some(e=>e.kind==='execute'&&e.foe==='warden'))
  assert(g.syncs>=2 && g.pincers>=1 && g.executions===1)
}
{
  const g=duel()
  const m=enemy('warden',0,0)
  g.enemies=[m]
  g.slash(front(),false)
  assert.equal(m.hp,m.max-5)
  g.slash(behind(),false)
  assert.equal(m.hp,m.max-41)
  assert(m.stun>1)
  m.stun=0
  g.slash(front(),true)
  assert(m.stun>1)
  assert.equal(m.hp,m.max-41-18-32)
  assert.equal(g.pincers,1)
  g.slash(front(),false)
  assert.equal(m.hp,m.max-41-18-32-29) // +20% during the armor break
  assert.equal(g.syncs,1) // the echo strike was already spent
}
{
  const {g,m}=stationary('warden')
  g.slash(front(),true)
  assert.equal(m.hp,m.max-18)
  assert(m.stun>1)
  run(g,16)
  const left=m.stun
  g.slash(front(),true)
  assert.equal(m.stun,left) // repeated blue hits do not refresh shield stagger
  assert.equal(g.syncs,0)
}
// Test the exact time limits, in both attack orders. Do not depend on wall time.
for(const [style,limit] of [['shift',27],['focus',42]]){
  for(const firstEcho of [false,true]){
    for(const gap of [0,limit,limit+1]){
      const {g,m}=stationary()
      g.mode='ready'
      assert.equal(g.equip(style),true)
      g.mode='fight'
      assert.equal(g.equip(style==='shift'?'focus':'shift'),false)
      g.slash(front(),firstEcho)
      run(g,gap)
      g.slash(front(),!firstEcho)
      const within=Number(gap<=limit)
      assert.equal(m.hp,m.max-24-18-16*within)
      assert.equal(g.syncs,within)
      assert.equal(g.pincers,0)
      assert.equal(g.events.filter(e=>e.kind==='sync').length,within)
      if(within){
        g.slash(front(),firstEcho)
        assert.equal(g.syncs,1)
      }
    }
  }
}
{
  const {g,m}=stationary()
  const second=enemy('lancer',4,0)
  g.enemies.push(second)
  g.slash(front(),false)
  g.slash(frame(4,1,Math.PI),true)
  assert.equal(g.syncs,0)
  assert.equal(m.lastSlash.ghost,false)
  assert.equal(second.lastSlash.ghost,true)
  g.slash(front(),true)
  assert.equal(g.syncs,1)
  assert.equal(m.lastSlash,null)
  g.slash(frame(4,1,Math.PI),false)
  assert.equal(g.syncs,2)
}
for(const degrees of [119,120,180]){
  const {g,m}=stationary()
  g.slash(front(),false)
  const a=degrees*Math.PI/180
  const second=frame(m.x+Math.sin(a),m.z+Math.cos(a),a+Math.PI)
  g.slash(second,true)
  assert.equal(g.pincers,Number(degrees>=120))
  assert.equal(m.fracture>0,degrees>=120)
  assert.equal(m.stun>0,degrees>=120)
}
{
  const {g,m}=stationary()
  g.slash(behind(),false)
  g.slash(frame(m.x,m.z),true)
  assert.equal(g.syncs,1)
  assert.equal(g.pincers,0) // no angle when an echo is at the enemy center
}
{
  const {g,m}=stationary('astron')
  m.phase=2;m.hp=500
  g.warn(m)
  g.slash(front(),false)
  g.slash(behind(),true)
  assert.equal(m.warning,null)
  assert(m.stun>0)
  run(g,37)
  assert.equal(m.stun,0)
  assert(m.poise>0)
  g.warn(m)
  g.slash(front(),false)
  g.slash(behind(),true)
  assert.equal(g.pincers,2)
  assert.deepEqual(g.events.filter(e=>e.kind==='pincer').map(e=>e.brokeArmor),[true,false])
  assert.equal(m.stun,0)
  assert(m.warning) // second pincer still gives extra damage without stun-lock
}
for(const [kind,life] of [['lancer',27],['astron',112]]){
  for(const extra of [0,1]){
    const {g,m}=stationary(kind)
    if(kind==='astron')m.phase=3
    m.hp=life+24+extra
    g.slash(front(),false)
    assert.equal(executable(m),!extra)
    g.slash(front(),true)
    assert.equal(g.executions,1-extra)
    if(extra){
      // A normal hit can still be lethal just above the execution threshold.
      assert.equal(m.hp,Math.max(0,life+extra-34))
      assert.equal(g.events.filter(e=>e.kind==='sync').length,1)
      continue
    }
    assert(!executable(m))
    assert.equal(g.kills,1)
    assert.equal(g.damageDealt,life+24)
    assert.equal(g.events.filter(e=>e.kind==='execute').length,1)
    assert.equal(g.events.filter(e=>e.kind==='drop').length,1)
    assert.equal(g.events.filter(e=>e.kind==='sync').length,0)
    g.slash(front(),true)
    assert.equal(g.executions,1)
  }
}
{
  const g=duel()
  run(g,MEMORY,{attack:true,x:1})
  const view=g.preview()
  assert.equal(view.path.length,MEMORY)
  assert.equal(view.start,0)
  const attacks=view.path.filter(f=>f.hit)
  const cues=g.events.filter(e=>e.kind==='blade')
  assert(attacks.length>1)
  assert.deepEqual(attacks.map(f=>[f.x,f.z,f.yaw]),cues.map(e=>[e.x,e.z,e.angle]))
  assert(cues.every(e=>e.value===view.reach))
  const center=frame(0,0)
  const edge=view.halfArc
  const towards=a=>({x:Math.sin(a),z:Math.cos(a)})
  assert(hitsSlash(center,towards(edge),view.reach))
  assert(!hitsSlash(center,towards(edge+.01),view.reach))
  assert(!hitsSlash(center,{x:0,z:2.7},view.reach))
  assert(hitsSlash(center,{x:0,z:2.7,radius:.5},view.reach))
  g.active.add(6)
  assert(hitsSlash(center,{x:0,z:2.7},g.preview().reach))
}
{
  const g=duel()
  g.mode='fight'
  g.hero=frame(5.9,2)
  const m=g.enemies[0];m.x=5.9;m.z=3.2
  // The first impact only reaches this archer at the exchanged position.
  const tape=Array.from({length:MEMORY},(_,i)=>{
    const x=i===2?2:i>=3?-1:0
    return Object.freeze({...frame(x,-2),hit:i===1})
  })
  g.history=tape.slice()
  assert(!g.canSwap)
  run(g,1,{echo:true,swap:true})
  assert(g.canSwap)
  assert.equal(g.preview().start,1)
  run(g,1,{swap:true})
  assert(!g.canSwap)
  assert.equal(g.echoTime,2)
  assert.equal(m.hp,m.max-18)
  assert.deepEqual([g.hero.x,g.hero.z,g.echo.x,g.echo.z],[0,-2,5.9,2])
  assert(g.hero.warp&&g.echo.warp)
  assert.equal(g.invulnerable,.2)
  assert.equal(g.preview().path[2].x,bounds.x)
  assert.equal(g.preview().path[3].x,4.9)
  assert.equal(tape[2].x,2)
  run(g,2,{swap:true})
  assert.equal(g.events.filter(e=>e.kind==='swap').length,1)
  assert.equal(g.events.filter(e=>e.kind==='blue').length,1)
  assert.equal(g.echo.x,4.9)
  assert(!g.hero.warp&&!g.echo.warp)
  run(g,9)
  assert(g.invulnerable>0)
  run(g,1)
  assert.equal(g.invulnerable,0)
  g.active.add(10)
  run(g,MEMORY-g.echoTime)
  assert(g.hasEcho)
  assert.equal(g.echoTime,0)
  run(g,1,{echo:true})
  assert(g.canSwap)
  assert.equal(g.echoes,2)
  g.encounter()
  assert(!g.canSwap)
  assert(!g.hasEcho)
}
{
  const g=new Duel(2,'focus')
  g.history=Array.from({length:MEMORY},()=>frame(4,3))
  g.mode='fight'
  run(g,1,{echo:true})
  assert(!g.canSwap)
  run(g,1,{swap:true})
  assert.equal(g.style,'focus')
  assert(!g.events.some(e=>e.kind==='swap'))
  assert.equal(g.echoTime,2)
}
{
  const g=duel()
  const m=g.enemies[0]
  run(g,1,{parry:true})
  g.incoming(m)
  assert.equal(g.counters,1)
  assert.equal(g.health,hpMax)
  assert.equal(m.hp,m.max-52)
  run(g,66)
  g.incoming(m)
  assert(g.health<hpMax)
  run(g,40)
  const hp=g.health
  run(g,1,{dash:true,z:1})
  g.incoming(m)
  assert.equal(g.health,hp)
  run(g,31,{dash:true,z:1})
  assert.notEqual(g.hero.pose,'roll')
  g.incoming(m);assert(g.health<hp)
}
{
  const w={x:0,z:0,yaw:0,type:'arc',radius:2,reach:3,time:.3,full:1}
  assert(danger(w,{x:0,z:1}));assert(!danger(w,{x:0,z:-1}))
  assert(!danger(w,{x:0,z:2.1}))
  w.type='circle';assert(danger(w,{x:0,z:-1}))
  w.type='line';w.radius=.5
  assert(danger(w,{x:.49,z:3}));assert(!danger(w,{x:.51,z:2.8}))
  assert(!danger(w,{x:.12,z:3.1}))
}
for(const [foe,kind] of [['archer','arrow'],['oracle','stomp'],['lancer','cast'],['astron','cast']]){
  const {g,m}=stationary(foe)
  g.warn(m)
  const {full}=m.warning
  run(g,Math.ceil(full/STEP)+1)
  assert.equal(g.events.filter(e=>e.kind===kind&&e.foe===foe).length,1)
  assert.equal(g.arrows.length,Number(foe==='archer'))
}
{
  const g=new Duel()
  run(g,1,{x:1})
  run(g,60*80)
  assert.equal(g.mode,'lost')
  const when=g.time
  run(g,23,{attack:true})
  assert.equal(g.time,when)
}
for(let seed=0;seed<14;seed++){
  const practice=seed>=12
  const g=practice?(seed===12?Duel.practice():Duel.practice('focus')):new Duel(seed)
  if(practice){
    assert.equal(g.mode,'ready')
    assert.equal(g.style,seed===12?'shift':'focus')
    assert.equal(g.health,hpMax)
    assert.equal(g.time+g.kills+g.counters+g.echoes+g.syncs+g.pincers+g.executions+g.damageDealt,0)
    assert.equal(g.enemies.length,1)
    assert.equal(g.enemies[0].kind,'astron')
    assert.equal(g.enemies[0].hp,g.enemies[0].max)
    assert.equal(g.history.length+g.events.length+g.active.size,0)
  }
  const phases=new Set(),waves=new Set()
  for(let i=0;i<8000&&g.mode!=='won'&&g.mode!=='lost';i++){
    if(g.mode==='choice'){
      assert.equal(new Set(g.choices).size,3)
      assert(g.choices.every(r=>!g.active.has(r)))
      g.choose(-1);assert.equal(g.mode,'choice')
      g.choose(g.choices[0])
      assert.equal(g.history.length,0)
      assert.equal(g.arrows.length,0)
    }
    const m=g.enemies.filter(e=>e.hp>0).sort((a,b)=>dist(a,g.hero)-dist(b,g.hero))[0]
    const k={...emptyInput(),attack:true,echo:true}
    if(m){
      if(dist(m,g.hero)>1.5){k.x=m.x-g.hero.x;k.z=m.z-g.hero.z}
      if(m.kind==='astron')phases.add(m.phase)
      k.parry=g.enemies.some(e=>e.warning&&e.warning.time<.19&&danger(e.warning,g.hero)) && g.parryCD<=STEP
    }
    waves.add(g.wave)
    g.step(k)
    assert(g.history.length<=MEMORY)
    assert(g.health<=hpMax && g.health>=0)
  }
  assert.deepEqual([...waves],practice?[2]:[0,1,2])
  assert.deepEqual([...phases],[1,2,3])
  assert.equal(g.mode,'won')
  assert.equal(g.kills,practice?1:8)
  assert.equal(g.active.size,practice?0:2)
  assert(g.syncs>0)
}
console.log('Echo: preview, resonance, pincer, swap, execution, defense, enemy cues, loss, 12 full runs and both practice styles passed')
