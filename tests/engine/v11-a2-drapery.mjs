import assert from 'node:assert/strict'
import {probe} from './a2-drape-probe.mjs'
import {echoPlacement} from '../../a2/drapery.js'
import {encounter} from '../../a2/encounter.mjs'
import {confine,slideContact} from '../../src/three/echo/courts.ts'
import {emptyInput,dist} from '../../src/three/echo/combat.ts'

const g=encounter(),m=g.enemies[0],court=g.court
const place=echoPlacement()
for(const fixed of [true,false])for(let i=0;i<64;i++){
  const a=i*Math.PI/32
  const h={x:12*Math.sin(a),z:12*Math.cos(a)}
  confine(court,h)
  const boss={x:h.x*.95,z:h.z*.95},before={...boss}
  slideContact(court,h,boss,m.radius+.39,fixed)
  assert.ok(dist(h,boss)>=1.44-1e-6)
  assert.ok(!confine(court,h)&&!confine(court,boss))
  if(fixed)assert.deepEqual(boss,before)
  Object.assign(g.hero,h)
  Object.assign(m,boss)
  g.echo=Object.freeze({...g.hero})
  const echo=place(g,1/60)
  assert.ok(dist(echo,m)>1.319&&dist(echo,h)>.809&&!confine(court,echo))
  assert.equal(dist(g.echo,h),0)
}
const replay=probe()
assert.equal(replay.length,3042)
const close=probe((g,i)=>{
  const k=emptyInput(),h=g.hero,b=g.enemies[0]
  const a=Math.atan2(b.x-h.x,b.z-h.z)+(i%96<48?.67:-.67)
  k.x=Math.sin(a);k.z=Math.cos(a)
  k.dash=i%143===51
  k.echo=g.hasEcho
  k.swap=i===320
  k.attack=i%85<22
  return k
},540)
assert.ok(close.some(r=>r.n==='echo'))
for(const frames of [replay,close]){
  const worst=Math.max(...frames.map(r=>r.stretch))
  const hits=frames.filter(r=>r.body||r.other||!(r.below>=0))
  console.log('A2 cloth',frames.length,'poses, max edge',worst,'collisions',hits.length,hits.slice(0,2))
  assert.equal(hits.length,0)
  assert.ok(worst<.65)
}
