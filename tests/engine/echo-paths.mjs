import assert from 'node:assert/strict'
import {Duel,emptyInput,enemy,frame,HZ,MEMORY,STEP} from '../../src/three/echo/combat.ts'

const step=(g,n=1,input={})=>{
  const keys={...emptyInput(),...input}
  for(let i=0;i<n;i++)g.step(keys)
}
const cues=(g,kind)=>g.events.filter(e=>e.kind===kind)
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`)
const target=(x,z,kind='lancer')=>({...enemy(kind,x,z,999),speed:0,radius:0})
function arena(style,...targets){
  const g=new Duel(0,style)
  g.mode='fight'
  g.hero=frame(0,0)
  g.enemies=targets.length?targets:[target(5,-4)]
  return g
}
function record(g,pose=()=>frame(-3,0)){
  g.history=Array.from({length:MEMORY},(_,i)=>Object.freeze(pose(i)))
}

// F applies once to a replay that already exists, never to the activation tick.
for(const [style,skill,window] of [['blade','cleave',27],['shift','swap',27],['focus','rewind',42]]){
  const g=arena(style)
  g.mode='ready'
  assert.equal(g.equip('invalid'),false)
  assert.equal(g.equip(style),true)
  assert.equal(g.canSkill,false)
  step(g,1,{x:1})
  assert.equal(g.equip(style==='blade'?'focus':'blade'),false)
  record(g)
  step(g,1,{echo:true,swap:true})
  assert.equal(g.canSkill,true)
  assert.equal(g.canSwap,style==='shift')
  assert.equal(cues(g,skill).length,0)
  step(g,3,{swap:true})
  assert.equal(cues(g,skill).length,1)
  assert.equal(g.canSkill,false)
  step(g,MEMORY-g.echoTime)
  assert.equal(g.echo,null)
  assert.equal(g.twin,null)
  assert.equal(g.canSkill,false)
  step(g,1,{swap:true})
  assert.equal(cues(g,skill).length,1)
  record(g)
  step(g,1,{echo:true})
  assert.equal(g.canSkill,true)
  step(g,1,{swap:true})
  assert.equal(cues(g,skill).length,2)
  g.encounter()
  assert.equal(g.canSkill,false)
  assert.equal(g.twin,null)
  assert.equal(g.rewindPoint,null)
  assert.equal(g.slowTicks,0)
  assert.equal(g.bombs.length,0)
  assert.equal(g.riposte,false)
  assert.equal(g.events.length,0)

  for(const gap of [window,window+1]){
    const d=arena(style,target(0,2))
    d.slash(d.hero,false)
    step(d,gap)
    d.slash(d.hero,true)
    assert.equal(d.syncs,Number(gap===window),style+' sync at '+gap)
  }
}

// A perfect guard primes the next real swing. A recorded attack cannot spend it.
{
  const m=target(0,2,'astron'),g=arena('blade',m)
  step(g,1,{parry:true})
  g.incoming(m)
  assert.equal(g.riposte,true)
  g.slash(frame(5,4),true)
  assert.equal(g.riposte,true)
  const hp=m.hp
  for(let i=0;i<HZ&&!g.hero.hit;i++)step(g,1,{attack:true})
  assert.equal(g.hero.combo,2)
  assert.ok(hp-m.hp>43)
  assert.equal(cues(g,'riposte').length,1)
  assert.equal(g.riposte,false)
  step(g,HZ,{attack:true})
  assert.ok(cues(g,'blade').length>0)
  assert.equal(cues(g,'riposte').length,1)
  g.incoming(m)
  assert.equal(g.riposte,false)
  step(g,1,{parry:true})
  g.incoming(m)
  assert.equal(g.riposte,false,'a guard while immune cannot prime a riposte')
}
{
  const m=target(0,2),g=arena('blade',m)
  step(g,1,{parry:true})
  g.incoming(m)
  assert.equal(g.riposte,true)
  g.encounter()
  assert.equal(g.riposte,false)
}
{
  const front=target(0,3.49),back=target(0,-3.49),far=target(3.51,0)
  const g=arena('blade',front,back,far)
  record(g)
  step(g,1,{echo:true})
  step(g,1,{swap:true})
  assert.deepEqual(g.enemies.map(m=>m.max-m.hp),[70,70,0])
  assert.equal(cues(g,'cleave')[0].value,3.5)
}

// The threshold is measured before the second strike, including on the boss.
for(const style of ['blade','shift','focus']){
  for(const boss of [false,true]){
    const limit=style==='blade'?(boss?15:35):(boss?12:25)
    for(const extra of [0,1]){
      const m=target(0,1,boss?'astron':'lancer'),g=arena(style,m)
      g.slash(g.hero,false)
      m.max=100
      m.hp=limit+extra
      if(boss){
        m.phase=2
        assert.equal(g.executable(m),false)
        m.phase=3
      }
      assert.equal(g.executable(m),!extra)
      g.slash(g.hero,true)
      assert.equal(g.executions,1-extra)
    }
  }
}

// The shifted tape and original twin attack at different points on the same tick.
{
  const left=target(-3,2),right=target(3,2),g=arena('shift',left,right)
  g.hero=frame(3,0)
  g.slash(frame(-3,0),false)
  const before=left.hp
  record(g,i=>({...frame(i<2?-3:-2,0),hit:i===1}))
  step(g,1,{echo:true})
  step(g,1,{swap:true})
  assert.deepEqual([g.hero.x,g.echo.x,g.twin.x],[-3,3,-3])
  assert.equal(cues(g,'twin').length,1)
  assert.equal(right.max-right.hp,18)
  assert.equal(before-left.hp,9+16,'the twin deals half replay damage plus one sync')
  assert.equal(g.syncs,1)
  step(g)
  assert.deepEqual([g.echo.x,g.twin.x],[4,-2])
}
for(const primed of [false,true]){
  const m=target(0,2,'astron'),g=arena('shift',m)
  g.hero=frame(.5,0)
  if(primed)g.slash(g.hero,false)
  record(g,i=>({...frame(-.5,0),hit:i===1}))
  step(g,1,{echo:true})
  step(g,1,{swap:true})
  assert.equal(cues(g,'hit').length,2+Number(primed))
  assert.equal(g.syncs,Number(primed),'two ghosts must not pair with each other or reuse a strike')
}

// The enemy clock and arrows run at half speed for 120 ticks. The player and
// replay still advance every step and the first unrestricted tick runs in full.
{
  const m=target(5,-4,'oracle'),g=arena('focus',m)
  g.warn(m)
  const wind=m.warning.full
  g.arrows.push({x:-5,z:4,yaw:Math.PI/2,remaining:16,owner:m})
  record(g)
  step(g,1,{echo:true})
  assert.ok(g.slowTicks>0)
  step(g,2*HZ-1)
  assert.equal(cues(g,'slow').length,1)
  assert.equal(g.echoTime,2*HZ)
  near(g.hero.age,2)
  near(m.warning.time,wind-1)
  near(g.arrows[0].x,-5+7.9)
  step(g)
  assert.equal(g.slowTicks,0)
  near(m.warning.time,wind-1-STEP)
  near(g.arrows[0].x,-5+7.9*(1+STEP))
}
{
  const inside=target(0,2.99),outside=target(0,-3.01),moving=target(-2,0)
  const g=arena('focus',inside,outside,moving)
  record(g,i=>i===120?frame(4,1):frame(-4,-2))
  g.health=42
  assert.deepEqual([g.rewindPoint.x,g.rewindPoint.z],[4,1])
  step(g,1,{echo:true})
  step(g,HZ)
  assert.deepEqual([g.rewindPoint.x,g.rewindPoint.z],[4,1])
  step(g,1,{swap:true})
  assert.deepEqual([g.hero.x,g.hero.z,g.health],[4,1,42])
  assert.ok(g.hero.warp)
  assert.equal(g.rewindPoint,null)
  assert.equal(g.bombs.length,1)
  assert.deepEqual([g.bombs[0].x,g.bombs[0].z,g.bombs[0].radius],[0,0,3])
  step(g,47,{swap:true})
  assert.equal(cues(g,'detonate').length,0)
  assert.ok(g.enemies.every(m=>m.hp===m.max))
  moving.x=-5
  step(g)
  assert.equal(g.bombs.length,0)
  assert.deepEqual(g.enemies.map(m=>m.max-m.hp),[64,0,0])
  step(g,HZ)
  assert.equal(cues(g,'detonate').length,1)
}
// A late rewind must still detonate in this room even after playback ends.
{
  const g=arena('focus',target(0,2))
  record(g)
  step(g,1,{echo:true})
  step(g,MEMORY-2)
  assert.equal(g.canSkill,true)
  step(g,1,{swap:true})
  assert.equal(g.echo,null)
  assert.equal(g.canSkill,false)
  step(g,48)
  assert.equal(cues(g,'detonate').length,1)
}
console.log('Echo paths: skill gates, riposte, cleave, execution, split replay, slow clock and delayed rewind passed')
