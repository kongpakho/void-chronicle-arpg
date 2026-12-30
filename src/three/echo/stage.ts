import * as T from 'three'
import {Art,halo} from './art'
import {actor,type Actor,type ActorSlot} from './knight'
import {buildChapel} from './chapel'
import {belfry} from './belfry'
import {forgeGate} from './forge'
import {atmosphere} from './atmosphere'
import {RenderBudget} from './pacing'
import type {Court} from './courts'
import {v11} from './version'
import {loadMocap} from './mocapMotion'
import {strikePack} from './strikePack.js'
import type {Rapier} from './ragdollTypes'

let physics:Promise<Rapier|undefined>|undefined
function loadPhysics(){
  return physics??=import('@dimforge/rapier3d-compat').then(async({default:R})=>{
    await R.init()
    return R
  }).catch(error=>{
    console.warn('Ragdoll solver unavailable, using the animated recovery.',error)
    return undefined
  })
}

// The playable build and model viewer use the same assets, lights, character
// rigs and stage transitions. Neither renderer owns a second copy of these.
export async function createStage(host:HTMLElement,progress:(value:number)=>void){
  const renderer=new T.WebGLRenderer({powerPreference:'high-performance',antialias:true,alpha:false})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(42,1,.1,66)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.09
  const art=new Art()
  if(v11){
    // Both enhancements are optional. Load them alongside the model; a
    // missing pack must leave the original animation and combat operable.
    const [mocap,rapier]=await Promise.all([
      loadMocap('./echo/mocap.json'),loadPhysics(),art.load(progress)
    ])
    art.mocap=mocap;art.rapier=rapier
    art.strikes=strikePack
    renderer.domElement.dataset.strikes=art.strikes?'opengame':'procedural'
    renderer.domElement.dataset.capture=mocap?'cmu':'clips'
    renderer.domElement.dataset.physics=rapier?'rapier':'kinematic'
  }else await art.load(progress)
  const smoke=halo()
  const lighting=buildChapel(scene,art,smoke)
  const tower=belfry(scene,art,smoke)
  const gate=forgeGate(scene,art,smoke)
  const display=atmosphere(renderer,scene,camera)
  const actors=new Map<ActorSlot,Actor>()
  function resetPhysics(){
    for(const a of actors.values())a.resetPhysics?.()
  }
  const obtain=(slot:ActorSlot)=>{
    if(!actors.has(slot)){
      const body=actor(art,smoke,slot)
      scene.add(body.root)
      actors.set(slot,body)
    }
    return actors.get(slot)!
  }
  const viewport={width:0,height:0}
  const budget=new RenderBudget()
  let lastWave=-1,lastLevel=-1,reflection=0,shadow=0
  const small=matchMedia('(pointer: coarse)').matches
  function resize(){
    if(Math.abs(host.clientWidth-viewport.width)+Math.abs(host.clientHeight-viewport.height)>120)budget.roomChanged()
    const width=viewport.width=host.clientWidth,height=viewport.height=host.clientHeight
    const ratio=Math.min(window.devicePixelRatio,1.6,Math.sqrt((small?930000:1950000)/Math.max(1,width*height)))
    renderer.setDrawingBufferSize(width,height,ratio*budget.scale)
    camera.aspect=width/Math.max(1,height)
    camera.updateProjectionMatrix()
    reflection=shadow=1
  }
  const observer=new ResizeObserver(resize)
  observer.observe(host);resize()
  renderer.domElement.setAttribute('aria-label','殘響共鳴 3D 場景')
  host.appendChild(renderer.domElement)
  function prepare(target:T.Scene,wave:number,frameTime:number){
    const changed=wave!==lastWave
    if(changed){budget.roomChanged();lastWave=wave}
    budget.sample(frameTime,document.hidden)
    const low=display.reduced||budget.level===2
    if(lastLevel!==budget.level){
      if(lastLevel!==-1||budget.level!==0)resize()
      lastLevel=budget.level
      renderer.domElement.dataset.quality=low?'direct':budget.level?'balanced':'full'
    }
    target.userData.echoLowPower=low
    reflection+=frameTime;shadow+=frameTime
    target.userData.echoReflectionDue=changed||!frameTime||reflection+.0005>=budget.mirrorInterval
    if(target.userData.echoReflectionDue)reflection=0
    if(changed||!frameTime||shadow+.0005>=budget.shadowInterval){
      renderer.shadowMap.needsUpdate=true
      shadow=0
    }
  }
  let lastCourt:Court|null=null
  function setStage(wave:number,phase:number,t:number,dt:number,frameTime=dt,court:Court|null=null){
    if(court!==lastCourt){lastCourt=court;reflection=shadow=1}
    prepare(scene,wave,frameTime)
    lighting(dt,t,wave===2,phase,wave===1,court)
    tower.draw(wave===1,dt,court)
    gate(phase,dt,t,court)
    for(const a of actors.values())a.root.visible=false
  }
  function renderTown(target:T.Scene,view:T.Camera,dt:number){
    prepare(target,-2,dt)
    renderer.render(target,view)
  }
  return {scene,camera,viewport,obtain,setStage,render:display.render,cue:tower.cue,smoke,art,renderTown,resetPhysics,
    setQuality:budget.setQuality.bind(budget)}
}
