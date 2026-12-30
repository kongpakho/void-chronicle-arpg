import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {encounter,choreography,at} from '../../a2/encounter.mjs'
import {stroke} from '../../a2/stroke.mjs'
import {contacts} from '../../a2/contact.mjs'
const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {parseMocap}=await import('../../src/three/echo/mocapMotion.ts')
const {soleHeight}=await import('../../src/three/echo/gait.ts')
const {cast}=await import('../../a2/cast.js')
hooks.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const read=p=>readFile(new URL('../../'+p,import.meta.url))
const parse=async path=>new GLTFLoader().parseAsync(new Uint8Array(await read(path)).buffer,'')
const art=new Art(),texture=new T.Texture()
art.models.knight=await parse('public/echo/knight.glb')
art.mocap=parseMocap(JSON.parse(await read('public/echo/mocap.json')))
try{art.strikes=JSON.parse(await read('art_raw/opengame/knight.json'))}catch(e){if(e.code!=='ENOENT')throw e}
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}
const sets={Vesper:[],Sexton:[]}
;(await parse('public/a2/vestments.glb')).scene.traverse(o=>{
  if(o.isMesh)sets[o.userData.role].push({...o.userData,geometry:o.geometry})
})
const {parseActions}=await import('../../a2/actions.mjs')
const packed=new Uint8Array(await read('public/a2/convergence.bin')).buffer
const actions=parseActions(packed)
assert.equal(Object.keys(actions.clips).length,40)
assert.equal(actions.bones.length,23)
assert.throws(()=>parseActions(packed.slice(0,-100)),/Invalid Action/)
const {hero,echo,boss}=await import('../../a2/keyframes.mjs')
for(const [role,bank] of Object.entries({hero,echo,boss})){
  const binding=actions.bind(art.models.knight.scene,new T.Group(),role)
  for(const [key,clip] of Object.entries({...bank,pincer:null})){
    const end=actions.clips[role+'.'+key][1]
    const prior=binding.links.map(()=>new T.Quaternion())
    for(let i=0;i<=end;i+=.5){
      assert.ok(binding.sample(clip,i,!clip))
      assert.ok(binding.position.length()<2)
      binding.links.forEach(({q},j)=>{
        assert.ok(Math.abs(q.length()-1)<1e-6)
        if(i)assert.ok(prior[j].dot(q)>0,role+'.'+key+' flips at '+i)
        prior[j].copy(q)
      })
    }
  }
}
const rigs=cast(new T.Scene(),art,texture,sets,actions)
const pos=(rig,name)=>rig.root.getObjectByName(name).getWorldPosition(new T.Vector3())
const fmt=v=>v.toArray().map(x=>+x.toFixed(2))
const soles=rig=>['ball_l','ball_r'].map(n=>+soleHeight(rig.root.getObjectByName(n)).toFixed(3))
const hammer=new T.Vector3(),tip=hammer.clone(),heel=hammer.clone()
function run(){
  const g=encounter(),dt=1/60
  for(const rig of [rigs.boss,rigs.hero,rigs.echo])rig.resetPhysics()
  rigs.update(g,0,dt,false)
  const samples=[]
  for(let n=0;n<at(1050);){
    g.events.length=0
    g.step(choreography(g,n++))
    for(const e of g.events){
      if(e.kind==='damage')rigs.hero.react('damage',e.angle,e.value)
      if(e.kind==='sync'||e.kind==='pincer')rigs.hero.react('sync')
    }
    rigs.update(g,n*dt,dt,false)
    rigs.boss.hammerHead(hammer)
    rigs.hero.blade(tip,heel)
    if(g.events.some(e=>e.kind==='pincer')){
      assert.equal(contacts(g.events).filter(e=>e.kind==='hit'&&e.ghost).length,0)
    }
    if(n===at(483)){
      assert.ok(g.events.some(e=>e.kind==='pincer'))
      const other=new T.Vector3()
      rigs.echo.blade(other,heel)
      const guard=pos(rigs.boss,'upperarm_l').lerp(pos(rigs.boss,'lowerarm_l'),.72)
      assert.ok(other.distanceTo(tip)<.52,'both blades meet at the pauldron')
      assert.ok(tip.distanceTo(guard)<.2&&other.distanceTo(guard)<.45)
    }
    if([at(483),at(567),at(727),at(735)].includes(n)){
      samples.push([n,fmt(pos(rigs.boss,'pelvis')),fmt(hammer),fmt(pos(rigs.boss,'hand_r')),soles(rigs.boss),soles(rigs.hero),soles(rigs.echo)])
    }
    assert.ok(Number.isFinite(hammer.y+tip.y+heel.y))
    if(n%8===0)for(const rig of [rigs.hero,rigs.boss,rigs.echo]){
      if(!rig.root.visible)continue
      const cape=rig.root.getObjectByName('Star mantle')
      assert.ok(cape.geometry.attributes.position.array.every(Number.isFinite))
    }
  }
  return samples
}
// Sample the mounted sword, after the mixer, wrist correction and floor limit.
function swordPhrase(held){
  const g=encounter(),poses=[],hits=[]
  for(const rig of [rigs.boss,rigs.hero,rigs.echo])rig.resetPhysics()
  rigs.update(g,0,1/60,false)
  for(let i=0;i<115;i++){
    g.events.length=0
    const input=choreography(g,i)
    if(!held&&i>35)input.attack=false
    g.step(input)
    rigs.update(g,(i+1)/60,1/60,false)
    if(i<35)continue
    rigs.hero.blade(tip,heel)
    const dir=tip.clone().sub(heel).normalize().applyAxisAngle(new T.Vector3(0,1,0),-g.hero.yaw)
    const hip=pos(rigs.hero,'pelvis')
    if(g.events.some(e=>e.kind==='blade'))hits.push(i-35)
    const local=p=>p.sub(rigs.hero.root.position).applyAxisAngle(new T.Vector3(0,1,0),-g.hero.yaw)
    const line=local(pos(rigs.hero,'upperarm_l')).sub(local(pos(rigs.hero,'upperarm_r')))
    const feet=['ball_l','ball_r'].map(j=>pos(rigs.hero,j))
    poses.push({feet,weight:local(hip.clone()),turn:Math.atan2(-line.z,line.x),dir,axis:tip.clone().sub(heel).normalize(),hip,tip:tip.clone(),hand:pos(rigs.hero,'hand_r'),pose:g.hero.pose})
    assert.ok(tip.y>0&&Number.isFinite(dir.x))
  }
  assert.deepEqual(hits,held?[5,25,50]:[5])
  return poses
}
const single=swordPhrase(false)
assert.equal(single[18].pose,'idle')
assert.ok(single[17].hip.distanceTo(single[18].hip)<.06,'release carries the weight into idle')
assert.ok(single[20].feet[0].y>.1&&single[26].feet[1].y>.08,'recover one foot at a time')
const sequence=swordPhrase(true)
// Measure the supporting toe in the arena, and the torso relative to the
// controller. A rigid mesh translated across the floor must fail both.
for(const [start,end,support] of [[0,5,1],[5,14,0],[18,25,0],[29,36,1],[39,50,1],[51,60,0],[60,69,1]]){
  const stance=sequence.slice(start,end+1),anchor=stance[0].feet[support]
  const drift=Math.max(...stance.map(({feet})=>Math.hypot(feet[support].x-anchor.x,feet[support].z-anchor.z)))
  assert.ok(drift<.025,'planted toe at '+start+' slipped '+drift)
  assert.ok(Math.max(...stance.map(({feet})=>feet[1-support].y))>.12,'step clears the ground')
}
for(const [a,b,sign] of [[2,8,1],[21,28,-1],[45,53,1]]){
  const from=sequence[a],to=sequence[b]
  assert.ok(sign*(to.weight.x-from.weight.x)>.18,'load the landing leg')
  assert.ok(sign*(to.turn-from.turn)>1.2,'rotate through the cut')
  assert.ok(to.weight.z-from.weight.z>.13,'hips drive forward relative to the player')
}
for(const i of [18,39]){
  const a=sequence[i-1],b=sequence[i]
  assert.ok(a.dir.angleTo(b.dir)<.2&&a.hand.distanceTo(b.hand)<.15,'shared guard at the join')
}
assert.ok(sequence[4].dir.x<-.35&&sequence[6].dir.x>.6&&sequence[6].dir.y<-.15,'descending diagonal')
assert.ok(sequence[24].dir.x>.35&&sequence[26].dir.x<-.45&&sequence[26].dir.y>.4,'rising return')
assert.ok(sequence[47].dir.z<0&&sequence[48].dir.y>.95,'wind over the crown')
assert.ok(sequence[47].hip.y-sequence[53].hip.y>.23&&sequence[53].tip.y<.25,'compress into the finish')
for(const hit of [5,25,50]){
  const edge=sequence[hit+1].tip.clone().sub(sequence[hit-1].tip).normalize()
  assert.ok(Math.abs(edge.dot(sequence[hit].axis))<.47,'blade travels across the target')
}
const frames=run()
assert.deepEqual(run(),frames,'Restart must clear the pose, contact and cloth history')
const [pair,second,lift,slam]=frames
assert.ok(pair[1][1]<1.41,'brace at the first pincer')
assert.ok(Math.min(...pair[6])>.18,'echo leaves the floor')
assert.ok(pair[2][1]<1.3,'maul drops when flanked')
assert.ok(lift[2][1]-slam[2][1]>1.8,'maul descends on the strike')
assert.ok(lift[1][1]-slam[1][1]>.21,'pelvis drives the blow')
for(const frame of frames){
  assert.ok(Math.max(...frame[4].map(Math.abs))<.04,'boss plants both feet')
  assert.ok(Math.min(...frame[5].map(Math.abs))<.04,'hero has a supporting foot')
}
assert.ok(Math.max(...second[6])<Math.max(...pair[6]))
console.log('Fourth Bell: planted knees, airborne echo, maul travel and restart passed')
for(const hit of [5/60,7/60,11/60]){
  const f={pose:'swing',duration:.35,contactAt:hit,age:hit,combo:0}
  assert.equal(stroke(f).drive,1)
  assert.equal(stroke(f).arc,0)
  assert.equal(stroke({...f,age:.35}).weight,0)
}
