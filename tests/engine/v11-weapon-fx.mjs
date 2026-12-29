import assert from 'node:assert/strict'
import * as T from 'three'
import {Duel,enemy,emptyInput,HZ,STEP} from '../../src/three/echo/combat.ts'
import {weaponFX} from '../../src/three/echo/weaponFX.ts'
import {weaponIds,weapons} from '../../src/three/echo/weapons.ts'

const scene=new T.Scene(),halo=new T.Texture()
const fx=weaponFX(scene,halo)
const group=()=>scene.getObjectByName('武器光跡')
const live=()=>group().children.filter(o=>o.visible)
const geometry=()=>group().children[0].geometry
const meteor=()=>live().find(o=>o.geometry?.isIcosahedronGeometry||o.geometry?.type==='IcosahedronGeometry')
let peak=0
function inspect(){
  const g=geometry(),n=g.drawRange.count,indices=g.index.array
  assert(group().visible)
  assert(n>0&&n%3===0&&n<=indices.length)
  peak=Math.max(n,peak)
  const count=g.attributes.position.updateRanges[0].count/3
  assert(count>0&&count<=g.attributes.position.count)
  for(let i=0;i<n;i++)assert(indices[i]<count)
  for(const attr of Object.values(g.attributes)){
    assert.equal(attr.updateRanges[0].count,count*attr.itemSize)
    assert(attr.array.subarray(0,count*attr.itemSize).every(Number.isFinite))
  }
  return n
}
function room(id){
  const g=new Duel(17)
  g.setWeapon(id)
  const m=enemy('warden',g.hero.x+.34,g.hero.z-2.1,6)
  m.hp=m.max=20000;m.speed=0
  g.enemies=[m]
  return g
}
fx.draw(room('sword'),STEP,false)
assert(!group(),'an idle room does not allocate effects')

// Drive the real simulator, including the final tick of each move. Neither
// the reduced-motion pass nor quality changes may modify gameplay.
let frames=0
for(const id of weaponIds){
  const g=room(id),spec=weapons[id]
  for(let i=0;i<spec.skillTicks;i++){
    g.step({...emptyInput(),weaponSkill:i===0})
    const cast=g.weaponArt.effect
    assert.equal(cast.tick,i)
    const snapshot=structuredClone(cast)
    scene.userData.echoLowPower=false
    fx.draw(g,STEP,false)
    const n=inspect()
    const mesh=geometry(),version=mesh.index.version
    fx.draw(g,.1,false)
    assert.equal(mesh.index.version,version,'hit stop must not reupload buffers')
    if(id==='staff'){
      const expected=spec.skillHits.find(t=>i>=t-12&&i<t)
      assert.equal(!!meteor(),expected!==undefined)
      if(expected!==undefined){
        assert(meteor().position.y>0)
        if(expected-i===1){
          const hit=cast.targets[spec.skillHits.indexOf(expected)]
          assert(Math.hypot(hit.x-meteor().position.x,hit.z-meteor().position.z)<.2)
        }
      }
    }
    scene.userData.echoLowPower=true
    fx.draw(g,STEP,false)
    assert(inspect()<=n)
    assert(live().filter(o=>o.isSprite).length<=1)
    fx.draw(g,STEP,true)
    inspect()
    assert(!meteor()&&!live().some(o=>o.isSprite))
    assert.deepEqual(cast,snapshot)
    frames++
  }
  g.step(emptyInput())
  fx.draw(g,STEP,false)
  assert(!group().visible)
}

// Normal hits come through cue() before play clears the queue. A staff beam
// originates in the crystal itself and ends on the contact, even off axis.
const rig={blade(tip,heel){tip.set(1,2,3);heel.set(1,1,3)}}
const shared=geometry()
scene.userData.echoLowPower=false
for(const id of weaponIds){
  fx.reset()
  const g=room(id)
  for(let i=0;i<=weapons[id].combo[0].hit+2;i++)g.step({...emptyInput(),attack:true})
  const event=g.events.find(e=>e.kind==='bolt'||e.kind==='weaponCut')
  if(id==='sword'){assert(!event);continue}
  assert.equal(event.weapon,id)
  fx.cue(event)
  g.events.length=0
  fx.draw(g,STEP,false,false,rig)
  inspect()
  assert.equal(geometry(),shared)
  if(id==='staff'){
    const pos=shared.attributes.position
    assert(new T.Vector3().fromBufferAttribute(pos,0).distanceTo(new T.Vector3(1,1.47,3))<1e-6)
    assert(new T.Vector3().fromBufferAttribute(pos,1).distanceTo(new T.Vector3(event.x,1,event.z))<1e-6)
  }
  fx.draw(g,STEP,false,true)
  assert(!group().visible)
  fx.draw(g,STEP,false)
  inspect()
  g.time+=1
  fx.draw(g,STEP,false)
  assert(!group().visible)
}

// Saturate the contact pool alongside the heaviest cast. No object per
// particle, stale cue after reset, or accidental disposal of stage textures.
const burst=room('greatsword')
for(let t=0;t<=weapons.greatsword.skillHits[0]+2;t++)burst.step({...emptyInput(),weaponSkill:t===0})
for(let i=0;i<32;i++)fx.cue({kind:'bolt',origin:{x:0,z:1},weapon:'staff',x:i/10,z:4,angle:0,value:3,ghost:true})
fx.draw(burst,1/HZ,false)
inspect()
assert(group().children.length<=6)
fx.reset()
fx.draw(room('sword'),STEP,false)
assert(!group().visible)
let disposed=false
halo.addEventListener('dispose',()=>assert.fail('stage owns the texture'))
shared.addEventListener('dispose',()=>{disposed=true})
fx.dispose()
assert(disposed&&!group())
console.log('Weapon FX: '+frames+' ticks, normal hits, staff crystal, three meteors, reduced motion, buffers and disposal passed. Peak indices '+peak)
