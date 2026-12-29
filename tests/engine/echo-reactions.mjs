// Use the shipped skeleton and the actual armour. Canvas paint is irrelevant
// to the bone matrices, so these tests also run on machines without WebGL.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Duel,enemy,STEP} from '../../src/three/echo/combat.ts'

const folder=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(folder.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {Art}=await import('../../src/three/echo/art.ts')
const {forgeShot}=await import('../../src/three/echo/forgeShot.ts')
const {Direction}=await import('../../src/three/echo/direction.ts')
hooks.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const context=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const art=new Art(),texture=new T.Texture()
const raw=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')
for(const kit of ['steel','cloth','rock','leather','rust','stone']){
  art.textures[kit]={map:texture,normalMap:texture,roughnessMap:texture}
}

// Independent of the runtime support calculation. Include all instanced
// paws, rigid weapons, cloth and weighted vertices on each landing.
function bounds(root){
  root.parent?.updateWorldMatrix(true,false)
  root.updateMatrixWorld(true)
  const matrix=new T.Matrix4(),p=new T.Vector3()
  let min=Infinity,max=-Infinity,part=''
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    const count=mesh.isInstancedMesh?mesh.count:1
    for(let i=0;i<count;i++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(i,matrix);matrix.premultiply(mesh.matrixWorld)
      }else matrix.copy(mesh.matrixWorld)
      for(let j=0;j<mesh.geometry.attributes.position.count;j++){
        mesh.getVertexPosition(j,p).applyMatrix4(matrix)
        if(p.y<min){min=p.y;part=mesh.name||mesh.material.name}
        max=Math.max(max,p.y)
      }
    }
  })
  assert(Number.isFinite(min+max))
  return {min,max,part}
}

for(const kind of ['warden','lancer','oracle','archer','hound','astron']){
  const model=actor(art,texture,kind),root=model.root
  const m=enemy(kind,1.1,-.8)
  m.yaw=.68
  let t=0
  function draw(dt=STEP){
    const pose=Object.freeze({...m})
    model.update(pose,t+=dt,dt,pose)
  }
  draw()
  const height=bounds(root).max
  for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    m.impactYaw=yaw
    const direction=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw))
    let light=0
    for(const force of [.18,1]){
      m.impactForce=force;m.flash=.085
      draw()
      const travel=root.position.clone().sub(new T.Vector3(m.x,0,m.z)).dot(direction)
      const up=new T.Vector3(0,1,0).applyQuaternion(root.quaternion)
      assert(up.dot(direction)>0&&travel>0,kind+' took a hit from the wrong side')
      if(force===1)assert(travel>light*3)
      else light=travel
      const {min,part}=bounds(root)
      assert(min>-.006,`${kind} ${part} under ground on hit: ${min}`)
      m.flash=0
      for(let i=0;i<28;i++)draw()
      assert(Math.hypot(root.position.x-m.x,root.position.z-m.z)<1e-5)
    }
    m.hp=0;m.flash=.13
    for(const dead of [STEP,.172,.353,.456,.59]){
      m.dead=dead
      draw()
      const {min,max,part}=bounds(root)
      assert(min>-.006,`${kind} ${part} below ground at ${dead}: ${min}`)
      if(dead===.59){
        assert(min<.08,kind+' did not land')
        assert(max<height*.85,`${kind} standing after death: ${max} / ${height}`)
      }
    }
    m.dead=.82;draw();assert(!root.visible)
    m.dead=m.flash=m.impactForce=0;m.hp=m.max
    draw()
    assert(root.visible)
    assert.equal(root.position.x,m.x)
    assert.equal(root.position.z,m.z)
    assert(root.quaternion.angleTo(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),m.yaw))<1e-6)
  }
}

// Advance actual attack warnings. Windups shorten across phases, but the
// hammer must meet the floor at release and stay down through the hit stop.
const boss=actor(art,texture,'astron'),hand=boss.root.getObjectByName('hand_r')
for(const phase of [1,2,3]){
  const duel=Duel.practice(),m=duel.enemies[0]
  m.phase=phase
  m.yaw=0
  let t=phase*5
  boss.update(m,t,STEP,m)
  const wrist=boss.root.getObjectByName('hand_l').getWorldPosition(new T.Vector3())
  const core=boss.root.getObjectByName('spine_03').getWorldPosition(new T.Vector3())
  assert(wrist.x>core.x+.3&&wrist.y<core.y-.3)
  duel.warn(m)
  let before=0
  while(m.warning){
    boss.update(m,t+=STEP,STEP,m)
    before=bounds(hand).min
    duel.advance(m)
  }
  for(let i=0;i<5;i++){
    boss.update(m,t+=STEP,STEP,m)
    const floor=bounds(hand).min
    assert(floor>=-.005&&floor<.12&&floor<before,`phase ${phase} contact ${i}: ${floor} / ${before}`)
    duel.advance(m)
  }
}
// A roll past the boss can leave the broad end of the hammer between the
// camera and his chest. Use the actual rig, including the wrist transform.
const stage=forgeShot(new T.Scene()),head=new T.Vector3()
const core=()=>boss.root.getObjectByName('spine_03').getWorldPosition(new T.Vector3())
const ray=new T.Ray()
let closest=Infinity,where='',cases=0
for(const aspect of [390/844,1366/768]){
  const camera=new T.PerspectiveCamera(42,aspect,.1,66)
  for(const [x,z] of [[0,0],[-6,4.8],[6,4.8],[-5,-4],[5,-4]]){
    for(let i=0;i<24;i++){
      const g=Duel.practice(),m=g.enemies[0],d=new Direction()
      m.x=x;m.z=z;m.yaw=Math.PI*i/12
      m.impactYaw=m.yaw+Math.PI;m.impactForce=.9
      g.hero.x=x+Math.sin(m.yaw)*1.6;g.hero.z=z+Math.cos(m.yaw)*1.6
      const t=30+cases++
      boss.update(m,t,STEP,m)
      m.hp=0
      d.cue({kind:'drop',foe:'astron',x,z,angle:m.impactYaw,value:0})
      const aim=new T.Vector3(x*.5,1.58,z*.46-.77)
      for(const u of [0,.18,.32,.45]){
        d.elapsed=u*1.7
        m.dead=Math.max(STEP,(d.elapsed-.11)*.32)
        boss.update(m,t+u,STEP,m)
        camera.position.set(aim.x,12,aim.z+13)
        stage.draw(g,d,camera,aim,false,boss)
        if(!u)continue
        const chest=core()
        boss.hammerHead(head)
        ray.set(camera.position,chest.clone().sub(camera.position).normalize())
        const distance=ray.distanceToPoint(head)
        if(head.distanceTo(camera.position)<chest.distanceTo(camera.position)&&distance<closest){
          closest=distance
          where=JSON.stringify({aspect,x,z,i,u})
        }
        camera.updateMatrixWorld()
        const p=chest.project(camera)
        assert(Math.abs(p.x)<1&&Math.abs(p.y)<1,'lost core '+JSON.stringify({aspect,x,z,i,u,p}))
      }
    }
  }
}
assert(closest>1.4,'hammer blocks core '+closest+' '+where)
console.log('Echo reactions: 6 rigs, four hit directions, landing, reset, 3 hammer releases and '+cases+' finisher angles passed')
