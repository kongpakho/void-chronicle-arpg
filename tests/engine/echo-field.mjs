import assert from 'node:assert/strict'
import {Field} from '../../src/three/echo/field.ts'
import {bounds,dist,Duel,emptyInput,frame,hitsSlash,HZ,MEMORY,SLASH_HALF_ARC} from '../../src/three/echo/combat.ts'

const rooms=['chapel','skirmish','tower','elite']
const at=p=>Object.freeze(frame(p.x,p.z))
const center=frame(0,0)
const strike=(g,f,reach=2.2)=>g.strike(f,reach,SLASH_HALF_ARC)
function hold(g,ticks,hero,echo=null,twin=null){
  for(let i=0;i<ticks;i++)g.tick(hero,echo,twin)
}

// An intact hiding place cannot be looted. Test all sites without reading
// private state and check that repeats or two simultaneous slashes pay once.
function search(kind,seed){
  const g=new Field(kind,seed)
  assert.equal(g.containers.length,4)
  assert.equal(g.plates.length,0)
  assert.deepEqual(new Set(g.containers.map(c=>c.kind)),new Set(['crate','barrel']))
  for(const c of g.containers){
    assert.ok(Math.abs(c.x)+c.radius<=bounds.x&&Math.abs(c.z)+c.radius<=bounds.z)
    g.tick(at(c),null,null)
  }
  assert.equal(g.chestPoint,null)
  assert.equal(g.treasure,null)
  assert.equal(g.chest,false)
  assert.match(g.searchHint(center),/^↑.*0 \/ 4$/)
  const hiddenHint=g.hint
  for(const c of g.containers){
    strike(g,at(c))
    strike(g,at(c))
  }
  assert.equal(g.broken,4)
  assert.deepEqual(g.events,g.containers.map(({x,z})=>({kind:'break',x,z})))
  const loot=g.treasure
  assert.ok(loot)
  assert.match(g.searchHint(frame(loot.x+2,loot.z)),/^←.*取寶$/)
  assert.match(g.searchHint(frame(loot.x,loot.z-2)),/^↓.*取寶$/)
  assert.notEqual(g.hint,hiddenHint)
  g.events.length=0
  hold(g,HZ,center,at(loot),at(loot))
  g.tick(frame(loot.x+1.16,loot.z),null,null)
  assert.equal(g.chest,false)
  assert.equal(g.events.length,0)
  hold(g,HZ,at(loot))
  assert.equal(g.chest,true)
  assert.equal(g.searchHint(center),g.hint)
  assert.equal(g.treasure,null)
  assert.deepEqual(g.chestPoint,loot)
  assert.deepEqual(g.events,[{kind:'chest',...loot}])
  g.events.length=0
  strike(g,at(loot))
  g.tick(at(loot),null,null)
  assert.equal(g.events.length,0)
  return JSON.stringify(loot)
}
for(const kind of rooms){
  const locations=new Set()
  for(const seed of [0,1,2,3,4,5,6,7,-1,0x80000000,0xffffffff]){
    const location=search(kind,seed)
    assert.equal(search(kind,seed),location)
    locations.add(location)
  }
  assert.equal(locations.size,4)
}
assert.equal(new Set(rooms.map(kind=>search(kind,5))).size,4)

// Match the real sword cone, including the extended reach and boundary angles.
for(const reach of [2.2,3]){
  for(const yaw of [0,SLASH_HALF_ARC,SLASH_HALF_ARC+.001,Math.PI]){
    for(const extra of [-.01,0,.01]){
      const g=new Field('tower',0),p=g.containers[0]
      const f=frame(p.x,p.z-(reach+p.radius+extra),yaw)
      strike(g,f,reach)
      assert.deepEqual(g.containers.map(c=>c.broken),g.containers.map(c=>hitsSlash(f,c,reach)))
    }
  }
}
{
  const g=new Field('chapel',0),[a,b]=g.containers.slice(2)
  const f=frame((a.x+b.x)/2,(a.z+b.z)/2,Math.atan2(a.z-b.z,b.x-a.x))
  strike(g,f)
  assert.equal(g.broken,2)
  assert.ok(a.broken&&b.broken)
}
for(const kind of ['forge','puzzle']){
  const g=new Field(kind,0)
  strike(g,center,100)
  hold(g,MEMORY,center)
  assert.equal(g.containers.length+g.events.length+g.broken,0)
  assert.equal(g.cleared,false)
  assert.equal(g.chest,false)
  if(kind==='forge')assert.equal(g.plates.length,0)
}

// Two ghosts, a lone player, or everyone standing on one plate cannot solve it.
{
  const g=new Field('puzzle',5),[a,b]=g.plates
  const left=at(a),right=at(b)
  assert.ok(b.x-a.x>a.radius+b.radius)
  hold(g,HZ,center,left,right)
  hold(g,HZ,left)
  hold(g,HZ,left,left,left)
  hold(g,HZ,frame(a.x-a.radius-.01,a.z),right)
  assert.equal(g.progress,0)
  assert.equal(g.events.length,0)
  hold(g,29,left,right)
  assert.equal(g.progress,29/30)
  assert.equal(g.cleared,false)
  g.tick(left,null,null)
  assert.equal(g.progress,0)
  hold(g,29,right,right,left)
  assert.ok(b.hero&&a.echo&&b.echo)
  assert.equal(g.cleared,false)
  g.tick(right,right,left)
  assert.equal(g.cleared,true)
  hold(g,HZ,center)
  hold(g,HZ,left,right)
  assert.equal(g.progress,1)
  assert.deepEqual(g.events,[{kind:'solved',x:0,z:a.z}])
}

function walk(game,p){
  for(let i=0;i<HZ*2&&dist(game.hero,p)>.1;i++){
    game.step({...emptyInput(),x:p.x-game.hero.x,z:p.z-game.hero.z})
  }
  assert.ok(dist(game.hero,p)<=.1)
}
// Follow the hints using actual movement and the duel's rolling history.
for(const start of [0,1]){
  const game=new Duel()
  const g=game.field=new Field('puzzle',0)
  game.enemies=[]
  walk(game,g.plates[start])
  for(let i=0;i<MEMORY;i++)game.step(emptyInput())
  assert.equal(game.mode,'fight')
  assert.match(g.hint,start===0?/右盤/:/左盤/)
  walk(game,g.plates[1-start])
  assert.match(g.hint,/殘響.*E/)
  assert.equal(g.progress,0)
  for(let i=0;i<HZ/2;i++)game.step({...emptyInput(),echo:i===0})
  assert.equal(g.cleared,true)
  assert.equal(game.events.filter(e=>e.kind==='solved').length,1)
  assert.equal(g.events.length,0)
  for(let i=0;i<HZ;i++)game.step(emptyInput())
  assert.equal(game.mode,'won')
}
{
  const g=new Field('puzzle',0)
  hold(g,MEMORY,at(g.plates[0]))
  hold(g,MEMORY,center)
  assert.doesNotMatch(g.hint,/E/)
  assert.equal(g.cleared,false)
}
{
  const game=new Duel()
  const g=game.field=new Field('chapel',0)
  game.mode='fight'
  const c=g.containers[0]
  game.history=Array.from({length:MEMORY},(_,i)=>({...frame(c.x,c.z-2),hit:i===0}))
  game.step({...emptyInput(),echo:true})
  assert.deepEqual(g.treasure,{x:c.x,z:c.z})
  walk(game,c)
  assert.equal(g.chest,true)
  assert.deepEqual(game.events.filter(e=>e.kind==='break'||e.kind==='chest').map(e=>e.kind),['break','chest'])
}
console.log('Echo field: hidden loot, slash geometry, solo and twin rules, continuous overlap and replay hints passed')
