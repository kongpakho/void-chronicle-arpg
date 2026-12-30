import assert from 'node:assert/strict'
import {at,encounter,choreography} from '../../a2/encounter.mjs'
import {emptyInput} from '../../src/three/echo/combat.ts'

function replay(step){
  const g=encounter(),events=[]
  let n=0
  for(let i=0;i<1800;i+=step){
    while(n<at(i)){
      g.events.length=0
      g.step(choreography(g,n++))
      for(const e of g.events)events.push([n,e.kind,e.value])
    }
  }
  assert(g.pincers>0&&g.syncs>g.pincers)
  assert(g.enemies[0].hp===0&&g.health>0)
  for(const kind of ['pincer','echoSkill','drop','sync','cast','evade','rupture'])
    assert(events.some(e=>e[1]===kind),kind)
  return events
}
for(let f=1;f<1800;f++)assert([0,1].includes(at(f)-at(f-1)))
assert.deepEqual(replay(1),replay(2))
assert.deepEqual(replay(2),replay(4))

// The controller, not the film player, owns every damage pulse.
const g=encounter()
const tick=k=>g.step({...emptyInput(),...k})
tick({weaponSkill:true})
for(let n=1;n<240;n++)tick({})
assert(g.hasEcho)
let m=g.enemies[0]
assert.equal(m.max-m.hp,100)
tick({echo:true,technique:true})
for(let n=0;n<24;n++)tick({})
assert.equal(g.syncs,1)
assert.equal(g.pincers,0)
assert.equal(m.max-m.hp,230)
const fresh=encounter()
assert(!fresh.history.length&&!fresh.syncs&&fresh.enemies[0].hp===fresh.enemies[0].max)
console.log('A2: full replay at 60/30/15 Hz, real flank, same-side sync and arena reset passed')
