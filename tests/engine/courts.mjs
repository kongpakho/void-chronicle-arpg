import assert from 'node:assert/strict'
import {blocked, confine, courts, rayLimit, route, travel} from '../../src/three/echo/courts.ts'
import {bounds, dist, Duel, emptyInput, face, frame, hpMax, HZ, MEMORY} from '../../src/three/echo/combat.ts'
import {Clash} from '../../src/three/echo/clash.ts'
import {begin, freshSave, makeDuel} from '../../src/three/echo/adventure.ts'

const body = .39
const eps = 1e-5
const center = {x:0,z:0}
const dimensions = [[9.8,9.35,2.2],[13.2,7.25,3.3],[11.5,10.6,6]]
const near = (value,wanted,tolerance=eps)=>assert(Math.abs(value-wanted)<=tolerance,value+' expected '+wanted)

// Use the eight half planes and distance to each pillar as an independent
// oracle. An axis clamp alone permits walking off the four chamfered corners.
function legal(c,p,r=body) {
  const x = Math.abs(p.x), z = Math.abs(p.z)
  // The outer dimensions already limit the center of an actor. Only
  // the interiors of columns expand with the moving actor's radius.
  return x<=c.x+eps && z<=c.z+eps &&
    x+z<=c.x+c.z-c.cut+eps &&
    c.blocks.every(b=>dist(p,b)>=b.r+r-eps)
}
function check(c,p,r=body) {
  assert(legal(c,p,r),'outside court '+courts.indexOf(c)+' at '+[p.x,p.z]+' with radius '+r)
}
function walk(c,from,to,r) {
  const p = {...from}
  const stride = .085
  for (let i=0;i<600 && dist(p,to)>.02;i++) {
    const goal = route(c,p,to,r)
    const distance = dist(p,goal)
    assert(distance>0,'navigation stalled at '+JSON.stringify(p))
    const scale = Math.min(1,stride/distance)
    travel(c,p,(goal.x-p.x)*scale,(goal.z-p.z)*scale,r)
    check(c,p,r)
  }
  assert(dist(p,to)<=.02,'unreachable '+JSON.stringify({from,to,p,r}))
}

assert.equal(courts.length,3)
const areas = []
for (const [index,c] of courts.entries()) {
  assert.deepEqual([c.x,c.z,c.cut],dimensions[index])
  assert.equal(c.blocks.length,index===2?0:2)
  // Four removed right triangles and disjoint, fully enclosed circles.
  const floor = 4*c.x*c.z - 2*c.cut**2
  near(floor,[356.84,361.02,415.6][index])
  const area = floor-c.blocks.reduce((s,b)=>s+Math.PI*b.r**2,0)
  areas.push(area.toFixed(1))
  assert(area>2*4*bounds.x*bounds.z)
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    const corner = {x:sx*(c.x-c.cut/2-.5),z:sz*(c.z-c.cut/2-.5)}
    const n = travel(c,corner,sx,sz)
    near(n.x,-sx/Math.SQRT2)
    near(n.z,-sz/Math.SQRT2)
    near(Math.abs(corner.x)+Math.abs(corner.z),c.x+c.z-c.cut)
    assert.equal(travel(c,corner,-sx,-sz),undefined)
  }
  for (const b of c.blocks) {
    assert(b.r>0)
    check({...c,blocks:c.blocks.filter(other=>other!==b)},b,b.r)
  }
  for (const r of [0,body,.65,1.05]) {
    // Correct bad endpoints, including corners far beyond the old bounds.
    for (let x=-15;x<=15;x+=.5) for (let z=-12;z<=12;z+=.5) {
      const p = {x,z}
      const valid = legal(c,p,r)
      confine(c,p,r)
      check(c,p,r)
      if (valid) near(dist(p,{x,z}),0)
      const once = {...p}
      confine(c,p,r)
      near(dist(p,once),0)
    }
    // Reach each axis extreme and each diagonal edge from the center.
    for (const sign of [-1,1]) {
      const a = c.cut/2+.1
      const goals = [{x:sign*(c.x-.1),z:0},{x:0,z:sign*(c.z-.1)},
        ...[-1,1].map(side=>({x:sign*(c.x-a),z:side*(c.z-a)}))]
      for (const goal of goals) {
        assert(Math.abs(goal.x)>bounds.x || Math.abs(goal.z)>bounds.z)
        check(c,goal,r)
        walk(c,center,goal,r)
      }
    }
    for (const b of c.blocks) {
      const middle = {x:b.x,z:b.z}
      confine(c,middle,r)
      check(c,middle,r)
      for (const sign of [-1,1]) {
        const offset = b.r+r+.7
        const from = {x:b.x-sign*offset,z:b.z}, to = {x:b.x+sign*offset,z:b.z}
        check(c,from,r)
        check(c,to,r)
        assert(blocked(c,from,to,r))
        assert(!blocked(c,from,{x:from.x+sign*.4,z:from.z},r))
        near(rayLimit(c,from,sign*Math.PI/2,30,r),.7)
        near(rayLimit(c,from,sign*Math.PI/2,.2,r),.2)
        // A single long real displacement must hit the near face, even
        // though the requested endpoint itself is completely unobstructed.
        const p = {...from}
        const normal = travel(c,p,to.x-from.x,0,r)
        assert(normal)
        near(normal.x,-sign)
        near(normal.z,0)
        check(c,p,r)
        near(p.x,b.x-sign*(b.r+r),.002)
        near(p.z,b.z,.002)
        assert(!blocked(c,p,from,r))
        assert.equal(travel(c,p,-sign*.1,0,r),undefined)
        const tangent = b.z+b.r+r
        assert(!blocked(c,{x:from.x,z:tangent},{x:to.x,z:tangent},r))
        assert(blocked(c,{x:from.x,z:tangent-.01},{x:to.x,z:tangent-.01},r))
        walk(c,from,to,r)
      }
    }
  }
}

function campaign(room,style='shift',deep=false) {
  const s = freshSave()
  s.style = style
  s.profile.wins = Number(deep)
  begin(s,deep,7)
  s.run.step = room
  return makeDuel(s)
}
function trial(index,style='shift') {
  const g = new Clash(style)
  // Advance via room resolution and upgrade selection, including the room
  // reset. Only the opponents in rooms preceding the test are removed.
  for (let i=0;i<index;i++) {
    for (const m of g.enemies) g.wound(m,m.hp,0)
    for (let t=0;t<HZ && g.mode!=='choice';t++) g.step({...emptyInput(),x:1})
    assert.equal(g.mode,'choice')
    g.choose(g.choices[0])
  }
  assert.equal(g.court,courts[index])
  return g
}

for (const g of [new Duel(),Duel.practice(),campaign('puzzle')]) {
  assert(g.court==null)
  const p = {x:0,z:0}
  travel(g.court,p,100,-100)
  assert.deepEqual(p,{x:bounds.x,z:-bounds.z})
  assert.equal(route(g.court,p,center),center)
  assert(!blocked(g.court,p,center))
}
for (const deep of [false,true]) {
  for (const [room,index] of Object.entries({chapel:0,skirmish:0,tower:1,elite:1,forge:2})) {
    const g = campaign(room,'shift',deep)
    assert.equal(g.court,courts[index],room)
    check(g.court,g.hero)
    for (const m of g.enemies) check(g.court,m,m.radius)
  }
}

// The lancer must navigate around the post, then aim the lance at the
// stationary hero even while its shoulders still need a detour.
for (const b of courts[1].blocks) for (const sign of [-1,1]) {
  const g = campaign('tower'), m = g.enemies.find(e=>e.kind==='lancer')
  g.enemies = [m]
  g.mode = 'fight'
  Object.assign(m,{x:b.x-sign*(b.r+m.radius+.65),z:b.z})
  g.hero = frame(b.x+sign*(b.r+body+.65),b.z)
  m.yaw = face(m,g.hero)
  assert(blocked(g.court,m,g.hero))
  for (let i=0;i<8*HZ && g.health===hpMax;i++) {
    step(g)
    check(g.court,m,m.radius)
    if (m.warning) assert(!blocked(g.court,m,g.hero))
  }
  assert(g.health<hpMax,'lancer missed the stationary hero after rounding the post')
  assert(g.events.some(e=>e.kind==='damage' && e.foe==='lancer'))
}

// A roll cancelled into a long thrust must stop at the near side. A target
// in range just behind the stone cannot take the thrust through cover.
for (const index of [0,1]) for (const b of courts[index].blocks) {
  const g = trial(index), m = g.enemies[0]
  g.enemies = [m]
  Object.assign(m,{x:b.x+b.r+m.radius+.01,z:b.z,stun:100})
  g.hero = frame(b.x-b.r-body-.1,b.z,Math.PI/2)
  for (let i=0;i<35;i++) {
    step(g,{x:1,dash:i===0,tap:i===14,attack:i===14})
    assert(g.hero.x<b.x)
  }
  assert(g.events.some(e=>e.kind==='blade' && e.art==='rush'))
  near(dist(g.hero,b),b.r+body,.002)
  assert.equal(m.hp,m.max)
}

// Keep one passive opponent far away. Choose a clear straight lane away
// from pads so only player inputs and the actual movement code move us.
function lane(g) {
  const c = g.court
  for (const z of [0,1,-1,2,-2,3,-3]) {
    const from = {x:0,z}, to = {x:c.x,z}
    if (!legal(c,to) || blocked(c,from,to,body)) continue
    if (c.pads.some(p=>p.x>=-p.r-body && Math.abs(p.z-z)<p.r+body+.1)) continue
    const m = g.enemies[0]
    g.enemies = [m]
    Object.assign(m,{x:-4,z:0,stun:100})
    confine(c,m,m.radius)
    g.hero = frame(from.x,z,Math.PI/2)
    return
  }
  assert.fail('no clear lane')
}
function step(g,input={}) {
  g.step({...emptyInput(),...input})
  assert.equal(g.mode,'fight')
  for (const p of [g.hero,g.echo,g.twin]) if (p) check(g.court,p)
}
for (const [index,room] of ['chapel','tower','forge'].entries()) {
  for (const create of [style=>campaign(room,style),style=>trial(index,style)]) {
    for (const style of ['shift','focus']) {
      const g = create(style)
      lane(g)
      const move = {x:1}
      while (g.hero.x<bounds.x-.55 && g.time<10) step(g,move)
      step(g,{...move,dash:true})
      for (let i=0;i<26;i++) step(g)
      assert(g.hero.x>bounds.x+1,'dash clamped to legacy bounds')
      const outer = {...g.hero}
      for (let i=0;i<MEMORY;i++) step(g)
      for (let i=0;i<8;i++) step(g,move)
      const origin = {...g.hero}
      assert(dist(origin,outer)>.3)
      assert(g.hasEcho)
      step(g,{echo:true})
      near(dist(g.echo,outer),0)
      assert(g.canSkill)
      step(g,{swap:true})
      near(dist(g.hero,outer),0)
      near(dist(g.echo,style==='shift'?origin:outer),0)
      for (const p of g.playback) {
        check(g.court,p)
        assert(p.x>bounds.x,'translated echo fell back to legacy bounds')
      }
      for (let i=0;i<MEMORY;i++) step(g)
      assert.equal(g.echo,null)
      for (let i=0;i<2*HZ;i++) step(g,move)
      near(g.hero.x,g.court.x,.002)
    }
  }
}
console.log('Courts: net areas '+areas.join(', ')+', routing, collision, campaign and trial replay passed')
