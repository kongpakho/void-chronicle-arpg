// Offline pose checks. Keep the real GLB, rig, armour, mixer and cloth. Only
// paint operations and textures are stubbed because no pixels are rendered.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Duel,enemy,emptyInput,frame,impactSeconds,MEMORY,STEP} from '../../src/three/echo/combat.ts'

const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(specifier,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(specifier))specifier+='.ts'
  return next(specifier,context)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {Art}=await import('../../src/three/echo/art.ts')
const {previewPose}=await import('../../src/three/echo/motion.ts')
hooks.deregister()
const noop=()=>{}
const context=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(obj,key)=>obj[key]??noop})
globalThis.document={createElement:tag=>{
  assert.equal(tag,'canvas')
  return {getContext:()=>context}
}}
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
const art=new Art(),texture=new T.Texture()
art.models.knight=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
for(const name of ['steel','cloth','rock','leather','rust','stone']){
  art.textures[name]={map:texture,normalMap:texture,roughnessMap:texture}
}
const roles=['hero','echo','twin','warden','hound','lancer','archer','oracle','astron']
const models=Object.fromEntries(roles.map(role=>[role,actor(art,texture,role)]))
for(const role of roles)assert.equal(!!models[role].blade,['hero','echo','twin'].includes(role))
assert.notEqual(models.echo.root.getObjectByName('hand_r'),models.twin.root.getObjectByName('hand_r'))

// Measure the actual soles, not just the height of the ankle joints.
function soles(root){
  const pieces=[],point=new T.Vector3()
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return
    const indices=mesh.geometry.attributes.skinIndex,vertices=[]
    for(let i=0;i<indices.count;i++){
      if(/^(foot|ball)_/.test(mesh.skeleton.bones[indices.getX(i)].name))vertices.push(i)
    }
    if(vertices.length)pieces.push({mesh,vertices})
  })
  assert(pieces.length)
  return ()=>{
    root.updateMatrixWorld(true)
    let floor=Infinity
    for(const {mesh,vertices} of pieces)for(const i of vertices){
      floor=Math.min(floor,mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).y)
    }
    return floor
  }
}

for(const role of roles.filter(r=>r!=='hound')){
  const model=models[role],low=soles(model.root)
  const ally=!!model.blade,f=ally?frame(0,0):enemy(role,0,0)
  const speed=ally?(role==='hero'?5.05:6.55):role==='archer'?-f.speed:f.speed
  const size=model.root.children[0].scale.y
  const feet=['ball_l','ball_r'].map(name=>model.root.getObjectByName(name))
  for(const hz of [60,15]){
    const dt=1/hz
    f.yaw=0
    let time=hz===60?1:10,previous=[],planted=0,slip=0
    for(const pose of ['idle','run','guard',ally?'idle':'strike','idle']){
      const length=pose==='run'?hz*3:Math.ceil(hz*.35)
      for(let i=0;i<length;i++){
        f.pose=pose;f.age=i*dt;f.duration=pose==='guard'?.46:pose==='strike'?.48:0
        if(pose==='run')f.z+=speed*dt
        if(pose==='guard')f.yaw=2.94
        model.update(f,time+=dt,dt,ally?undefined:f)
        const floor=low()
        assert(floor>-.006*size,`${role} ${pose} at ${hz} Hz below ground: ${floor}`)
        if(pose==='guard'&&i===length-1)assert(Math.abs(model.root.rotation.y-f.yaw)<.01)
        if(pose!=='run'||f.age<.28)continue
        const points=feet.map(joint=>joint.getWorldPosition(new T.Vector3()))
        points.forEach((p,j)=>{
          const before=previous[j]
          if(before&&Math.max(before.y,p.y)<.0551*size){
            planted++
            slip+=Math.hypot(p.x-before.x,p.z-before.z)*hz
          }
        })
        previous=points
      }
    }
    assert(planted>3&&slip/planted<.01,`${role} ${hz} Hz contacts ${planted}, drift ${slip/planted}`)
  }
}

// Pausing a pose still permits turning the model. Cloth and limbs stay fixed
// relative to the body while the world-space blade rotates with it.
{
  const hero=models.hero,tip=new T.Vector3(),heel=new T.Vector3()
  const f={...frame(0,0),pose:'run',age:.37}
  hero.update(f,25,STEP)
  hero.blade(tip,heel)
  const expected=tip.clone().applyAxisAngle(new T.Vector3(0,1,0),1.84)
  const positions=hero.root.getObjectByName('Star mantle').geometry.attributes.position.array
  const frozen=positions.slice()
  f.yaw=1.84
  hero.update(f,25,0)
  hero.blade(tip,heel)
  assert(tip.distanceTo(expected)<1e-5)
  assert(frozen.every((v,i)=>Math.abs(v-positions[i])<1e-5))
}

// Replay an actual recorded combo. Check contacts, not only the final poses.
{
  const duel=new Duel(),history=[],hits=new Set()
  const target=enemy('archer',5,-4,1000)
  target.speed=0;duel.enemies=[target]
  const tip=new T.Vector3(),heel=new T.Vector3()
  for(let i=0;i<2*MEMORY;i++){
    duel.step({...emptyInput(),attack:true,echo:i===MEMORY})
    const live=i<MEMORY
    const f=live?duel.hero:duel.echo
    if(!live&&i===2*MEMORY-1){assert.equal(f,null);break}
    const model=live?models.hero:models.echo
    const frozen=Object.freeze({...f})
    model.update(frozen,30+i*STEP,STEP)
    model.blade(tip,heel)
    assert(Math.abs(tip.distanceTo(heel)-1.13*(1.69-.192))<1e-5)
    if(f.hit){
      hits.add(f.combo)
      assert(f.age>=impactSeconds[f.combo]&&f.age-impactSeconds[f.combo]<STEP)
      assert.equal(model.root.rotation.y,f.yaw)
      const local=model.root.worldToLocal(tip.clone())
      assert(local.z>2.3&&Math.abs(local.x)<.25,`blade off axis in combo ${f.combo}`)
    }
    if(live)history.push(tip.clone())
    else{
      assert(tip.distanceTo(history[i-MEMORY])<1e-5,`echo mismatch on frame ${i-MEMORY}`)
      models.twin.update({...f,x:f.x+3},30+i*STEP,STEP)
      models.twin.blade(tip,heel)
      tip.x-=3
      assert(tip.distanceTo(history[i-MEMORY])<1e-5,'the second skeleton follows the original clip')
      model.blade(tip,heel)
      assert(tip.distanceTo(history[i-MEMORY])<1e-5,'the first skeleton stays in place')
    }
  }
  assert.equal(hits.size,3)
}

// Real accessories extend beyond the stock rig's contact points. Measure
// every armour vertex and the entire weapon, including the crossguard.
for(const [role,clip] of [['hero','attack'],['hero','roll'],['astron','attack']]){
  const model=models[role],root=model.root,point=new T.Vector3()
  const f=role==='hero'?frame(0,0):enemy(role,0,0)
  const subject=role==='hero'?undefined:f
  const hand=root.getObjectByName('hand_r')
  const pieces=[]
  root.traverse(mesh=>{if(mesh.isSkinnedMesh||mesh.name==='Horsehair')pieces.push(mesh)})
  hand.traverse(mesh=>{if(mesh.isMesh)pieces.push(mesh)})
  assert(pieces.some(mesh=>!mesh.isSkinnedMesh&&mesh.name!=='Horsehair'))
  for(const hz of [60,15]){
    let bottom=Infinity,weapon=Infinity
    for(let i=-hz;i<=Math.ceil(hz*(clip==='roll'?.48:1.6));i++){
      previewPose(f,subject,i<0?'run':clip,(i<0?i+hz:i)/hz)
      model.update(f,60+i/hz,1/hz,subject)
      if(i<0)continue
      root.updateMatrixWorld(true)
      for(const mesh of pieces){
        let low=Infinity
        for(let j=0;j<mesh.geometry.attributes.position.count;j++){
          low=Math.min(low,mesh.getVertexPosition(j,point).applyMatrix4(mesh.matrixWorld).y)
        }
        bottom=Math.min(bottom,low)
        if(!mesh.isSkinnedMesh&&mesh.name!=='Horsehair')weapon=Math.min(weapon,low)
      }
    }
    assert(bottom>=-.006,`${role} ${clip} ${hz} Hz penetration: ${bottom}`)
    if(clip==='attack')assert(weapon<.12,`${role} weapon never reached the ground: ${weapon}`)
  }
}

// The hound's four paws have independent support periods. Check that each
// diagonal pair takes a turn and that the two links stay connected.
{
  const dog=models.hound,f=enemy('hound',0,0)
  const [upper,lower,paw]=dog.root.children.filter(obj=>obj.isInstancedMesh)
  const matrix=new T.Matrix4(),p=new T.Vector3(),joint=new T.Vector3()
  const counts=[0,0,0,0],previous=[]
  for(let i=0;i<210;i++){
    f.age=i*STEP;f.pose='run'
    if(i<150)f.z+=f.speed*STEP
    if(i>=150){
      f.pose=i<181?'guard':'strike'
      f.warning=i<181?{full:.52,time:.52-(i-150)*STEP}:null
      f.age=(i<181?i-150:i-181)*STEP
    }
    dog.update(f,45+i*STEP,STEP,f)
    dog.root.updateMatrixWorld(true)
    for(let j=0;j<4;j++){
      upper.getMatrixAt(j,matrix)
      joint.set(0,-.289,0).applyMatrix4(matrix)
      lower.getMatrixAt(j,matrix)
      assert(joint.distanceTo(p.setFromMatrixPosition(matrix))<1e-5)
      joint.set(0,-.382,0).applyMatrix4(matrix)
      paw.getMatrixAt(j,matrix)
      assert(joint.distanceTo(p.setFromMatrixPosition(matrix))<1e-5)
      p.setFromMatrixPosition(matrix).applyMatrix4(dog.root.matrixWorld)
      if(i>20&&i<150&&Math.max(p.y,previous[j].y)<.0511){
        counts[j]++
        assert(p.distanceTo(previous[j])<.0003)
      }
      previous[j]=p.clone()
    }
  }
  assert(counts.every(count=>count>20&&count<100))
}
console.log('Echo motion: 60/15 Hz strides, armour, sword, roll, hammer, guard, paused turntable, twin replay and hound passed')
