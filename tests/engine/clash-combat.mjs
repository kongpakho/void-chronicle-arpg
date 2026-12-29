import assert from 'node:assert/strict'
import {Clash} from '../../src/three/echo/clash.ts'
import {contest} from '../../src/three/echo/duelWindow.ts'
import {Duel,emptyInput,hitsSlash,STEP} from '../../src/three/echo/combat.ts'

const press={attack:true,tap:true}
const tick=(g,input={})=>{
  g.events.length=0
  g.step({...emptyInput(),...input})
  return g.events.map(e=>e.kind)
}
function until(g,check,limit=180,input={}){
  for(let i=0;i<limit;i++){
    if(check(g))return
    tick(g,input)
  }
  assert(check(g),'timed out on '+check)
}
function first(g){
  for(let n=1;n<30;n++)if(tick(g,n===1?press:{}).includes('blade'))return n
}
assert.equal(first(new Duel()),12)
assert.equal(first(new Clash()),6)
{
  const g=new Clash()
  tick(g,{...press,z:1})
  assert.equal(g.hero.yaw,0,'a retreating cut never snaps behind the stick')
  for(let i=0;i<35;i++)tick(g)
  assert.equal(g.enemies[0].hp,g.enemies[0].max)
  assert.equal(g.history.filter(f=>f.hit).length,1)
}
{
  const g=new Clash()
  first(g)
  tick(g,{heavy:true})
  until(g,()=>g.hero.art==='rush')
  assert(g.hero.age<.01)
  until(g,()=>g.hero.hit)
  assert.equal(g.hero.arc,.63)
  const {hero:h}=g
  assert(!hitsSlash(h,{x:h.x+1,z:h.z},g.reach))
  // A held heavy that started before the end of recovery is not lost.
  until(g,()=>g.hero.held===1,90,{heavy:true})
  tick(g,{dash:true})
  assert.equal(g.hero.pose,'roll')
  for(let i=0;i<30;i++)assert(!tick(g).includes('blade'))
}
function approaching(n){
  const g=new Clash()
  tick(g,{x:1})
  until(g,()=>contest(g)?.warning.time<=n*STEP+1e-6)
  return g
}
for(const delay of [12,8,4,1]){
  const g=approaching(delay)
  tick(g,press)
  until(g,()=>g.intercepts===1,9)
  assert.equal(g.health,120)
  assert(g.events.some(e=>e.kind==='intercept'))
  assert.equal(g.enemies[0].warning,null)
  tick(g,press)
  until(g,()=>g.events.some(e=>e.kind==='flashcut'),22)
  assert(g.hero.empowered&&g.punish)
  assert.equal(g.flashTime,0)
  tick(g,{heavy:true})
  until(g,()=>g.verdicts===1,25)
  assert(!g.punish)
}
{
  const g=approaching(7)
  for(let n=0;n<10;n++)tick(g,{attack:true})
  assert.equal(g.intercepts,0,'held attack is never a timed press')
  assert(g.health<120&&g.hero.pose==='stagger')
  const h=approaching(6)
  tick(h,{dash:true,x:1})
  until(h,()=>h.evades>0)
  assert.equal(h.health,120)
  assert(h.flashTime>0)
  tick(h,press)
  until(h,()=>h.hero.empowered&&h.hero.hit,20)
  assert.equal(h.dashCD,0)
  const m=h.enemies[0]
  m.warning={type:'circle',time:.1,full:1,radius:4,reach:4,x:h.hero.x,z:h.hero.z,yaw:0}
  assert.equal(contest(h),undefined,'ground slams cannot be intercepted')
  m.warning.type='arrow'
  assert.equal(contest(h),undefined,'a flying arrow is not a blade')
}
{
  const g=new Clash()
  tick(g,{heavy:true})
  for(let i=0;i<34;i++)tick(g,{heavy:true})
  assert.equal(g.hero.held,1)
  tick(g)
  until(g,()=>g.punish)
  const m=g.enemies[0]
  assert.equal(m.resolve,0)
  assert.equal(m.warning,null)
  tick(g,{heavy:true})
  until(g,()=>g.verdicts===1)
  assert(g.hero.hit)
  assert(m.resolve>0)
  until(g,()=>g.hasEcho,240)
  const history=g.history.map(f=>({...f}))
  tick(g,{echo:true})
  for(let f=0;f<80;f++){
    if(f)tick(g)
    const old=history[f]
    assert.equal(g.echo?.art,old.art)
    assert.equal(g.echo?.hit,old.hit)
    if(old.hit)assert(g.events.some(e=>e.kind==='blue'&&e.art===old.art))
  }
}
{
  const g=new Clash('shift')
  g.mode='fight'
  const enter=()=>{
    for(const m of g.enemies)g.wound(m,m.hp,0)
    until(g,()=>g.mode==='choice')
  }
  enter()
  g.choose(3)
  assert.equal(g.wave,0)
  g.hero.art='charge';g.hero.held=.5;g.hero.empowered=true
  g.choose(1)
  assert.equal(g.hero.art,undefined);assert.equal(g.hero.empowered,undefined)
  assert.equal(g.health,120)
  g.mode='fight'
  const checkpoint=g.time
  until(g,()=>g.mode==='lost',2400)
  g.retry()
  assert.equal(g.wave,1)
  assert.equal(g.time,checkpoint)
  assert.equal(g.health,120)
  assert.deepEqual(g.techniques,[1])
  assert.equal(g.hero.pose,'idle')
  assert(g.enemies.every(m=>m.hp===m.max&&m.resolve===m.resolveMax))
  g.mode='fight';enter();g.choose(5)
  assert.equal(g.wave,2);assert.deepEqual(g.techniques,[1,5])
  const boss=g.enemies[0]
  assert(boss.armored)
  const damage=g.attackDamage(boss,100)
  boss.armored=false
  assert(g.attackDamage(boss,100)>damage)
}
console.log('Clash combat: input latency, branching, cancels, contact, 4 intercept windows, dodge, replay, growth and retry passed')
