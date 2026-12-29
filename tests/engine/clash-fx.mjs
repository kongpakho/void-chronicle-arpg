import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Clash} from '../../src/three/echo/clash.ts'
import {STEP,emptyInput,frame} from '../../src/three/echo/combat.ts'
import {contest} from '../../src/three/echo/duelWindow.ts'
import {bladeTrail} from '../../src/three/echo/bladeTrail.ts'
import {fragments} from '../../src/three/echo/fragments.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,c,next){
  if(c.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,c)
}})
const {effects}=await import('../../src/three/echo/effects.ts')
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
hook.deregister()
// Run the first duel against the actual GLB. Use a calibrated straight
// blade for the independent contact vs miss and teleport tests below.
const strokes=[],noop=()=>{}
const ctx=new Proxy({
  stroke(){strokes.push(this.strokeStyle)},
  createLinearGradient(){return {addColorStop:noop}},
  createRadialGradient(){return {addColorStop:noop}}
},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const art=new Art(),texture=new T.Texture()
const glb=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(glb).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}

function setup(low,reduced,real=false){
  globalThis.matchMedia=()=>({matches:reduced})
  const game=new Clash(),scene=new T.Scene()
  scene.userData.echoLowPower=low
  const fx=effects(scene),chips=fragments(scene),blade=bladeTrail(scene,false)
  const strip=scene.getObjectByName('Solar blade'),plate=scene.getObjectByName('Shattered plate')
  const sparks=scene.getObjectByName('Steel contacts')
  const model=real?actor(art,texture,'hero'):{blade(tip,heel){
    const h=game.hero
    heel.set(h.x,1.12,h.z-.45)
    tip.set(h.x,1.12,h.z-2.42)
  }}
  let t=0
  const count=scene.children.length
  const cue=e=>{fx.add(e);chips.add(e)}
  function draw(){
    strokes.length=0
    model.update?.(game.hero,t,STEP)
    blade.draw(model,game.hero,STEP)
    fx.draw(game,STEP,t+=STEP)
    chips.draw(STEP)
    assert.equal(scene.children.length,count)
    for(const o of scene.children){
      if(!o.visible)continue
      if(o.isInstancedMesh){
        assert(o.count<=o.instanceMatrix.count)
        assert(o.instanceMatrix.array.every(Number.isFinite))
      }
      if(o.geometry)for(const a of Object.values(o.geometry.attributes))assert(a.array.every(Number.isFinite))
    }
  }
  return {game,scene,fx,blade,strip,plate,sparks,cue,draw}
}

for(const low of [false,true])for(const reduced of [false,true]){
  const {game,scene,strip,plate,sparks,cue,draw}=setup(low,reduced,true)
  const light=scene.children.find(o=>o.isPointLight)
  const seen=new Set()
  for(let i=0;i<119;i++){
    game.step({...emptyInput(),heavy:i<32||i===74})
    for(const e of game.events){cue(e);seen.add(e.kind)}
    draw()
    if(game.hero.art==='charge'){
      assert(!strip.visible,'a held blade must never paint a swing')
      assert(strokes.includes(game.hero.held===1?'#fff6c0':'#ffb640'))
      assert.equal(light.intensity>0,!reduced)
    }
    if(game.events.some(e=>e.kind==='rupture')){
      assert(strokes.includes('#ff964b'))
      assert.equal(sparks.visible,!reduced)
      assert.equal(plate.visible,!reduced)
      if(low)assert(plate.count<=8)
    }
    if(game.events.some(e=>e.kind==='hit'&&e.art==='verdict')){
      assert(strokes.includes('#9dcdff'));seen.add('verdict')
    }
    for(const e of game.events){
      if(e.kind!=='hit'||!e.art)continue
      assert(strip.visible)
      const {attributes,index,drawRange}=strip.geometry
      const tip=index.getX(drawRange.count-2)-2 // Two outer halo vertices.
      const end=new T.Vector3().fromBufferAttribute(attributes.position,tip)
      assert(end.distanceTo(e.contact)<.001,e.art+' light must terminate on the struck plate')
    }
    game.events.length=0
  }
  for(const cue of ['charged','rupture','verdict'])assert(seen.has(cue),cue)
}

// A real impact arrests the ribbon, a miss keeps swinging. Simulate one
// frozen frame and a follow-through to catch stale contact data on retry.
for(const art of ['quick','rush','smash','verdict']){
  const {game,strip,fx,blade,cue,draw}=setup(false,false)
  game.mode='fight'
  const h=game.hero={...frame(0,0,Math.PI),pose:'swing',art,age:.07,duration:.36,contactAt:.1}
  const p={x:0,y:1.12,z:-1.39}
  const extent=()=>{
    const {index,attributes,drawRange}=strip.geometry
    const last=index.getX(drawRange.count-2)
    return attributes.position.getZ(last)
  }
  for(const hit of [true,false]){
    fx.reset();blade.clear()
    h.age=.07;h.hit=false;draw()
    h.age=.1;h.hit=true
    if(hit)cue({kind:'hit',art,x:0,z:-1.8,angle:Math.PI,force:.8,value:32,contact:p})
    draw()
    assert(strip.visible)
    assert.equal(extent()>-1.6,hit)
    const end=extent()
    draw()
    assert.equal(end,extent())
    h.hit=false;h.age+=STEP;draw()
    assert.equal(extent()>-1.6,hit)
  }
}

{
  const {game,plate,cue,draw}=setup(false,false)
  game.mode='fight';game.warn(game.enemies[0])
  cue({kind:'wall',x:6.35,z:5.35,angle:.1,value:24})
  draw()
  assert(plate.count>0)
  const matrix=new T.Matrix4()
  for(let i=0;i<plate.count;i++){
    plate.getMatrixAt(i,matrix)
    assert(matrix.elements[12]<6.35&&matrix.elements[14]<5.35,'corner chips must rebound on both axes')
  }
  assert.equal(strokes.at(-1),'#ff6442','the enemy warning must remain on top')
  const evade=Object.freeze({kind:'evade',origin:{x:0,z:0},x:0,z:1,angle:0,value:0})
  game.hero.pose='roll';cue(evade);draw()
  assert.equal(evade.z,1)
}
{
  // The thrust travels much farther than a normal walk between slow frames.
  const {game,strip,draw}=setup(true,false)
  game.mode='fight'
  const h=game.hero={...frame(0,2.6),pose:'swing',art:'rush',duration:.38,contactAt:.1}
  draw()
  h.z=0;h.age=1/15;draw()
  assert(strip.visible,'a legitimate thrust was mistaken for a teleport')
  h.warp=true;draw()
  assert(!strip.visible)
}

// Meet the warden's first real tell, then spend the earned follow-up. Repaint
// without simulation steps to reproduce the hit freeze and verify the shards
// scatter on release, rather than finishing behind the camera flash.
const complexity=[]
for(const reduced of [false,true])for(const low of [false,true]){
  const {game,scene,strip,sparks,fx,cue,draw}=setup(low,reduced,true)
  const flare=scene.getObjectByName('Clash facets')
  const {position,color}=flare.geometry.attributes
  const seen=[]
  let triggered=false,returned=false,held
  for(let i=0;i<240;i++){
    const intercept=!triggered&&!!contest(game)
    const follow=!returned&&game.flashTime>0&&game.hero.age>(game.hero.contactAt??0)+.065
    if(intercept)triggered=true
    if(follow)returned=true
    game.step({...emptyInput(),z:i===0?-1:0,tap:intercept||follow})
    const event=game.events.find(e=>e.kind==='intercept'||e.kind==='flashcut')
    for(const e of game.events)cue(e)
    game.events.length=0
    draw()
    if(held){
      assert.notDeepEqual(position.array,held,'facets must move on the next simulation tick')
      held=undefined
    }
    if(event){
      const cold=event.kind==='flashcut'
      seen.push(event.kind)
      assert.equal(flare.visible,!reduced)
      assert(!sparks.visible,'the chip damage must not generate a second contact flash')
      assert(strokes.includes(cold?'#74f3ff':'#ffdc86'))
      assert(strip.visible)
      const {attributes,index,drawRange}=strip.geometry
      const last=index.getX(drawRange.count-2)
      const blade=attributes.color
      assert(blade.getX(last-2)>3,'the thin inner edge must stay white-hot')
      assert.equal(blade.getZ(last-4)>blade.getX(last-4),cold,'blade temperature must match the attack')
      if(!reduced){
        assert.equal(color.getZ(0)>color.getX(0),cold)
        if(!cold)complexity.push(flare.geometry.drawRange.count)
        held=position.array.slice()
        for(let j=0;j<5;j++)draw()
        assert.deepEqual(position.array,held,'presentation time must not advance frozen prisms')
      }
    }
    if(seen.length===2&&!flare.visible&&!held)break
  }
  assert.deepEqual(seen,['intercept','flashcut'])
  assert(!flare.visible,'the local cut must expire after the clash')
  fx.reset()
  assert.equal(flare.geometry.drawRange.count,0)
}
assert(complexity[0]>complexity[1]&&complexity[1]>0,'low power retains the core with fewer facets')

// A precision dodge enters the same return strike from a lateral roll.
// The old departure trail must not shift the new cut away from the shield.
{
  const {game,scene,strip,sparks,cue,draw}=setup(false,false,true)
  let dodged=false,followed=false
  const seen=[]
  for(let i=0;i<150;i++){
    const dash=!dodged&&!!contest(game,.09)
    const tap=!followed&&game.flashTime>0&&game.hero.pose==='roll'&&game.hero.age>.11
    dodged||=dash;followed||=tap
    game.step({...emptyInput(),z:i===0?-1:0,x:dash?1:0,dash,tap})
    for(const e of game.events){
      cue(e)
      if(e.kind==='evade'||e.kind==='flashcut')seen.push(e.kind)
    }
    const hit=game.events.find(e=>e.kind==='flashcut')
    game.events.length=0
    draw()
    if(hit){
      assert(game.hero.empowered&&strip.visible)
      assert(scene.getObjectByName('Clash facets').visible&&!sparks.visible)
      const {attributes,index,drawRange}=strip.geometry
      const tip=index.getX(drawRange.count-2)-2
      assert(new T.Vector3().fromBufferAttribute(attributes.position,tip).distanceTo(hit.contact)<.001)
      break
    }
  }
  assert.deepEqual(seen,['evade','flashcut'])
}
console.log('Clash FX: charge, break, verdict, contact stops, wall rebound, warnings, intercept and flashcut timing, colours and motion profiles passed')
