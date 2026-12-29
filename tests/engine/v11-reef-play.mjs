import assert from 'node:assert/strict'
import {begin,bank,chooseSigil,decide,finishRoom,freshV11,makeDuel,readSave} from '../../src/three/echo/adventure.ts'
import {danger,dist,emptyInput,HZ,STEP} from '../../src/three/echo/combat.ts'

// A single repeatable input policy, not a player win-rate estimate. No direct
// edits to combat state, damage, health, equipment or draft outcomes.
function fight(g){
  const axis=n=>Math.abs(n)<.06?0:Math.sign(n)
  for(let tick=0;tick<90*HZ&&(g.mode==='ready'||g.mode==='fight');tick++){
    if(g.exploring){
      assert(g.leaveRoom())
      break
    }
    const nearest=g.enemies.filter(m=>m.hp).sort((a,b)=>dist(g.hero,a)-dist(g.hero,b))[0]
    const keys=emptyInput()
    if(nearest&&dist(g.hero,nearest)>1.5){
      keys.x=axis(nearest.x-g.hero.x)
      keys.z=axis(nearest.z-g.hero.z)
    }
    keys.attack=true
    keys.echo=g.hasEcho
    keys.swap=g.canSkill&&g.echoTime>=HZ
    keys.parry=g.parryCD<=STEP&&g.enemies.some(m=>m.warning&&m.warning.time<.19&&danger(m.warning,g.hero))
    g.step(keys)
    g.events.length=0
  }
  assert.ok(['choice','won'].includes(g.mode),[g.roomTitle,g.style,g.clash,g.mode,g.health].join(' '))
}

const now=Date.UTC(2026,11,29,10)
for(const combat of ['break','classic']){
  for(const style of ['blade','shift','focus']){
    let s=freshV11()
    s.style=style
    s.extra.combat=combat
    assert.throws(()=>begin(s,false,22,'reef',now))
    s.profile.wins=1
    begin(s,false,22,'reef',now)
    const route=[]
    // Five rooms, two sigil drafts and two route decisions.
    for(let i=0;i<9;i++){
      s=readSave(s)
      assert.equal(s.extra.trail,'reef')
      if(s.run.step.startsWith('fork'))decide(s,0)
      else if(s.run.step.startsWith('choice'))chooseSigil(s,s.run.choices[0])
      else{
        const g=makeDuel(s)
        assert.equal(g.expeditionName,'霜潮遺跡')
        assert.equal(g.clash,combat==='break')
        route.push(g.roomTitle)
        fight(g)
        finishRoom(s,g)
      }
    }
    assert.deepEqual(route,['霜蝕長廊','冰棘哨港','沉鐘礁庭','守潮壁壘','霜潮領主'])
    s=readSave(s)
    assert.equal(s.run.step,'won')
    bank(s,now)
    s=readSave(s)
    assert.equal(s.run,null)
    assert.equal(s.extra.trail,'standard')
    assert.equal(s.extra.data.reef.wins,1)
    assert.equal(s.profile.wins,2)
    assert.equal(s.profile.deepWins,0)
    assert.throws(()=>bank(s,now))
  }
}
console.log('Reef play: 6 five-room victories, both combat systems, three styles, reload and single settlement passed')
