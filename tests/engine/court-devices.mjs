import assert from 'node:assert/strict'
import {Clash} from '../../src/three/echo/clash.ts'
import {dist,emptyInput,face,hpMax,MEMORY} from '../../src/three/echo/combat.ts'
import {begin,freshSave,makeDuel} from '../../src/three/echo/adventure.ts'

function match(trial,wave) {
  if(!trial){
    const save=freshSave()
    begin(save,false,379)
    save.run.step=wave===2?'forge':'tower'
    return makeDuel(save)
  }
  const g=new Clash()
  for(let i=0;i<wave;i++){
    g.mode='choice'
    g.choices=[i*3]
    g.choose(i*3)
  }
  return g
}
function act(g,command={}){
  g.events.length=0
  g.step({...emptyInput(),...command})
  return g.events
}
function stand(p,at,x=0,z=0){
  p.x=at.x+x;p.z=at.z+z
}

for(const trial of [false,true]){
  // A single diagonal roll from the spawn point can flank the archer.
  const tower=match(trial,1)
  for(let n=0;n<30;n++)act(tower,{dash:n===0,x:-1,z:1})
  assert.equal(tower.history.filter(f=>f.warp).length,1)
  assert(dist(tower.hero,tower.court.pads[1])<2)
  for(const i of [0,1]){
    const g=match(trial,1),[source,target]=[g.court.pads[i],g.court.pads[1-i]]
    for(const enemy of g.enemies)enemy.stun=10
    stand(g.hero,source)
    act(g,{x:1})
    assert(dist(g.hero,source)<.2,'Walking over a gate must not trigger it')
    g.hero.yaw=face(source,target)
    const events=act(g,{dash:true})
    assert.equal(events.filter(e=>e.terrain==='gate').length,1)
    assert(dist(g.hero,target)<.001 && g.hero.warp)
    const at=g.history.length-1
    for(let n=2;n<MEMORY;n++)assert(!act(g).some(e=>e.terrain==='gate'),'A roll may cross only once')
    assert(g.hasEcho)
    act(g,{echo:true})
    for(let n=0;n<at;n++)act(g)
    assert(g.echo.warp&&dist(g.echo,target)<.001,'Preserve the portal seam in the recording')
    assert(!g.events.some(e=>e.terrain==='gate'))
  }
  for(let i=0;i<4;i++){
    const g=match(trial,2),p=g.court.pads[i],v=g.vents[i],m=g.enemies[0]
    g.mode='fight'
    m.cooldown=10
    stand(g.hero,p)
    act(g)
    assert.equal(v.warm,1.15)
    const original=m.hp
    stand(g.hero,p,0,p.z>0?-2.6:2.6)
    stand(m,p)
    for(let t=0;t<68;t++){
      act(g)
      assert(v.warm>0&&m.hp===original,'The hot area always telegraphs first')
    }
    assert(act(g).some(e=>e.terrain==='vent'))
    assert.equal(m.hp,original-88)
    assert(!m.armored&&m.fracture>1&&m.stun>1&&!m.warning)
    if(trial)assert.equal(m.resolve,m.resolveMax-120)
    assert.equal(g.health,hpMax)
    assert.equal(v.cool,4)
    m.stun=8
    for(let t=0;t<240;t++)act(g)
    assert.equal(m.hp,original-88)
    assert.equal(v.warm,0)
    act(g)
    assert.equal(v.warm,1.15,'A boss can set off a fresh vent')
  }
  for(const roll of [true,false]){
    const g=match(trial,2),boss=g.enemies[0]
    g.mode='fight'
    boss.stun=8
    stand(g.hero,g.court.pads[1])
    for(let t=0;t<66;t++)act(g)
    act(g,roll?{dash:true}:{parry:true})
    act(g);act(g);act(g)
    assert.equal(g.health===hpMax,roll,'Dodge the eruption, it cannot be guarded')
    if(trial&&roll)assert.equal(g.evades,1)
    if(trial){
      g.mode='lost'
      g.retry()
      assert(g.vents.every(v=>!v.warm&&!v.cool))
    }
  }
}
console.log('Court devices: two-way gates, echo seams, four vents, armour, rolls, cooldowns and replay reset passed')
