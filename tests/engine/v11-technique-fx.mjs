import assert from 'node:assert/strict'
import * as T from 'three'
import {Duel,emptyInput,enemy} from '../../src/three/echo/combat.ts'
import {techniqueFor} from '../../src/three/echo/techniques.ts'
import {weaponIds} from '../../src/three/echo/weapons.ts'
import {techniqueFX} from '../../src/three/echo/techniqueFX.ts'

const scene=new T.Scene(),halo=new T.Texture(),fx=techniqueFX(scene,halo)
const group=()=>scene.getObjectByName('戰技光跡')
const mesh=()=>group().children[0].geometry
const gems=()=>group().getObjectByName('晶棱')
const eclipse=()=>group().getObjectByName('永夜核心')
const silhouettes=new Set()
let peak=0,peakGems=0,frames=0,contacts=0

function room(id,slot,rank,chained){
  const g=new Duel(9)
  g.setWeapon(id)
  g.setTechnique(slot===3?0:slot,rank)
  const m=enemy('warden',g.hero.x+.17,g.hero.z-2.12,8)
  m.hp=m.max=20000
  m.speed=0
  g.enemies=[m]
  if(slot===3)g.technique.energy=100
  if(chained){g.technique.combo=24;g.technique.window=72}
  return g
}
function step(g,slot,tick){
  g.step({...emptyInput(),technique:tick===0&&slot<3,ultimate:tick===0&&slot===3})
}
function inspect(){
  assert(group().visible)
  const geometry=mesh(),n=geometry.drawRange.count,indices=geometry.index.array
  assert(n>0&&n%3===0&&n<=indices.length)
  const count=geometry.attributes.position.updateRanges[0].count/3
  for(let i=0;i<n;i++)assert(indices[i]<count)
  peak=Math.max(peak,n)
  for(const attr of Object.values(geometry.attributes)){
    assert(count>0&&count<=attr.count)
    assert.equal(attr.updateRanges[0].count,count*attr.itemSize)
    assert(attr.array.subarray(0,count*attr.itemSize).every(Number.isFinite))
  }
  if(gems()?.visible){
    const c=gems()
    peakGems=Math.max(peakGems,c.count)
    assert(c.count>0&&c.count<=c.instanceMatrix.count)
    assert(c.instanceMatrix.array.subarray(0,c.count*16).every(Number.isFinite))
    assert(c.instanceColor.array.subarray(0,c.count*3).every(Number.isFinite))
  }
  return n
}

fx.draw(room('sword',0,1,false),false)
assert(!group(),'idle rooms never allocate a technique layer')
for(const id of weaponIds)for(let slot=0;slot<4;slot++){
  const spec=techniqueFor(id,slot,3),g=room(id,slot,3,true),hits=[]
  let first=0
  for(let tick=0;tick<spec.ticks;tick++){
    const before=g.damageDealt
    step(g,slot,tick)
    if(g.damageDealt>before)hits.push(tick)
    const e=g.technique.effect
    assert.equal(e.tick,tick)
    assert.equal(e.chained,slot<3)
    const snap=structuredClone(e)
    scene.userData.echoLowPower=false
    fx.draw(g,false)
    const n=inspect(),version=mesh().index.version
    if(tick===spec.hits[0]){
      first=n
      // Compare shape at contact independently of colour.
      const p=mesh().attributes.position
      let moment=0
      for(let j=0;j<p.updateRanges[0].count;j++)moment+=p.array[j]**2
      silhouettes.add(n+'/'+moment.toFixed(4))
      fx.draw(g,false,true)
      assert(!group().visible)
      fx.draw(g,false)
      assert.equal(inspect(),n)
    }else{
      fx.draw(g,false)
      assert.equal(mesh().index.version,version,'frozen ticks reuse the same upload')
    }
    const origin=spec.shape==='target'?e.targets[0]:spec.shape==='circle'?e:e.origin
    assert.deepEqual(group().position.toArray(),[origin.x,0,origin.z])
    assert.equal(group().rotation.y,e.yaw)
    assert.equal(!!eclipse()?.visible,id==='staff'&&slot===3)
    scene.userData.echoLowPower=true
    fx.draw(g,false)
    assert(inspect()<=n)
    assert(group().children.filter(o=>o.isSprite&&o.visible).length<=1)
    fx.draw(g,true)
    inspect()
    assert(!group().children.some(o=>o.isSprite&&o.visible))
    assert.deepEqual(e,snap)
    frames++
  }
  assert.deepEqual(hits,spec.hits,spec.name+' contact ticks')
  contacts+=hits.length
  step(g,slot,spec.ticks)
  fx.draw(g,false)
  assert(!group().visible)
  if(slot===3)continue
  scene.userData.echoLowPower=false
  let prior=0
  for(let rank=1;rank<=3;rank++){
    const basic=room(id,slot,rank,false)
    for(let i=0;i<=spec.hits[0];i++)step(basic,slot,i)
    fx.draw(basic,false)
    const n=inspect()
    assert(n>prior&&n<first,spec.name+' rank and chain markers')
    prior=n
    fx.reset()
    assert(!group().visible)
  }
}
assert.equal(silhouettes.size,20)
assert(group().children.length<=7)
let released=0
for(const asset of [mesh(),gems(),gems().geometry,eclipse().geometry])asset.addEventListener('dispose',()=>released++)
halo.addEventListener('dispose',()=>assert.fail('the halo belongs to the stage'))
fx.dispose()
assert(!group())
assert.equal(released,4)
console.log('Technique FX: 20 moves, '+frames+' ticks, '+contacts+' contact timings, rank, chain, quality and release passed. Peak '+peak+' indices, '+peakGems+' crystals.')
