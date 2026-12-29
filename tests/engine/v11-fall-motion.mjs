import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Duel,STEP,enemy} from '../../src/three/echo/combat.ts'
import {tumbleHit,stepTumble} from '../../src/three/echo/tumble.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,context)
}})
const {actor}=await import('../../src/three/echo/knight.ts')
const {Art}=await import('../../src/three/echo/art.ts')
hooks.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
const raw=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(raw).buffer,'')
for(const name of ['steel','cloth','rock','leather','rust','stone'])
  art.textures[name]={map:texture,normalMap:texture,roughnessMap:texture}

// Measure skinned vertices, shield, polearms and instanced paws in world space,
// independently of the contact solver. Fabric is free to trail the body in air.
const matrix=new T.Matrix4(),p=new T.Vector3()
function measure(root){
  root.updateMatrixWorld(true)
  let bottom=Infinity,all=Infinity,part=''
  root.traverseVisible(n=>{
    if(!n.isMesh)return
    const rigid=n.name!=='Star mantle'&&n.name!=='Horsehair'
    for(let i=0;i<(n.isInstancedMesh?n.count:1);i++){
      if(n.isInstancedMesh){
        n.getMatrixAt(i,matrix)
        matrix.premultiply(n.matrixWorld)
      }else matrix.copy(n.matrixWorld)
      for(let j=0;j<n.geometry.attributes.position.count;j++){
        n.getVertexPosition(j,p).applyMatrix4(matrix)
        if(p.y<all){all=p.y;part=n.name||n.material.name}
        if(rigid)bottom=Math.min(bottom,p.y)
      }
    }
  })
  return {all,bottom,part}
}

const game=new Duel(7)
const up=new T.Vector3(0,1,0)
const motion=rig=>{
  rig.updateMatrixWorld(true)
  return [rig,...['Head','spine_03','thigh_l','calf_r','hand_r'].map(k=>rig.getObjectByName(k))]
    .filter(Boolean).flatMap(n=>n.matrixWorld.toArray())
}
let checked=0,peakError=0
for(const kind of ['warden','lancer','oracle','archer','hound']){
  const body=actor(art,texture,kind),root=body.root
  let t=0
  for(const [i,angle] of [0,Math.PI/2,Math.PI,Math.PI*1.5].entries()){
    const m=enemy(kind,0,0)
    m.yaw=.32
    const draw=(dt=STEP)=>body.update(m,t+=dt,dt,m)
    t+=.8
    draw()
    assert.ok(tumbleHit(game,m,angle,{heavy:true,finish:i===1,ultimate:i===2}))
    const state=m.tumble
    let horizontal=false,peak=0
    for(let tick=0;tick<80;tick++){
      draw()
      const {phase,height,progress}=state
      if(phase==='ready')break
      if(phase==='down'){
        const dir=up.clone().applyQuaternion(root.quaternion)
        horizontal=Math.abs(dir.y)<.16
        if(kind!=='hound')assert.ok(dir.x*Math.sin(angle)+dir.z*Math.cos(angle)>.97)
      }
      if(tick%6===0||height===state.maxHeight||progress===0){
        const {all,bottom,part}=measure(root)
        assert.ok(all>-.007,kind+' '+part+' penetrated the floor at '+phase+' '+all)
        assert.ok(Math.abs(bottom-height)<.017,kind+' at '+phase+' bottom '+bottom+' vs '+height)
        peakError=Math.max(peakError,Math.abs(bottom-height))
        peak=Math.max(peak,bottom)
        checked++
        const pose=motion(root)
        for(let n=0;n<3;n++)draw(0)
        const drift=Math.max(...motion(root).map((v,j)=>Math.abs(v-pose[j])))
        assert.ok(drift<.00002,kind+' paused drift at '+phase+' '+drift)
      }
      stepTumble(m,STEP);m.age+=STEP
    }
    assert.equal(state.phase,'ready')
    assert.ok(horizontal)
    assert.ok(Math.abs(peak-state.maxHeight)<.017)
    assert.ok(up.clone().applyQuaternion(root.quaternion).y>.999)
    // Death during a live launch must switch to the ordinary landing.
    m.tumble=undefined
    assert.ok(tumbleHit(game,m,angle,{heavy:true}))
    stepTumble(m,12*STEP)
    draw()
    const apex=m.tumble.height,facing=root.quaternion.clone()
    m.hp=0;m.tumble=undefined;m.impactForce=1
    draw()
    assert.ok(Math.abs(measure(root).bottom-apex)<.017)
    assert.ok(root.quaternion.angleTo(facing)<1e-5)
    m.dead=.1;draw()
    const descent=measure(root)
    assert.ok(descent.bottom>0&&descent.bottom<apex)
    m.dead=.59
    draw()
    const dead=measure(root)
    assert.ok(dead.all>-.007&&dead.bottom<.08,kind+' failed to land after interruption')
    m.dead=.9;draw();assert.ok(!root.visible)
    m.tumble=undefined;m.hp=m.max;m.dead=m.impactForce=0
    draw()
    assert.ok(root.visible&&up.clone().applyQuaternion(root.quaternion).y>.999)
  }
}
console.log('Live falls passed: 5 production rigs, 4 bearings, '+checked+' vertex checks, max clearance '+
  peakError.toFixed(4)+'m, pause, interruption and reset')
