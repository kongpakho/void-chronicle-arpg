import * as T from 'three'
import {reefLook} from './reefLook'
import {gearWake} from './gearWake'
import {astralFX} from './astralFX'
import {weaponFX} from './weaponFX'
import {weaponLibrary} from './weaponLibrary'
import {worldEffects} from './worldEffects'
import {v11} from './version'
import {techniqueFX} from './techniqueFX'
import {eclipseLook} from './eclipseLook'
import {cameraHit} from './impact'
import {createStage} from './stage'
import {cleaveSeconds,effects} from './effects'
import {bladeTrail} from './bladeTrail'
import {fragments} from './fragments'
import {fieldView} from './fieldView'
import {courtView} from './courtView'
import {forgeShot} from './forgeShot'
import {clashLens} from './clashLens'
import {clashAfterimage} from './clashAfterimage'
import {Direction} from './direction'
import {frame,impactSeconds,swingSeconds,type Cue,type Duel,type Event,type Frame,type Point} from './combat'

// Duration, zoom and point of interest are independent of hit stop.
const kicks:Partial<Record<Cue,number>>={
  hit:.046,land:.029,damage:.15,counter:.18,shatter:.14,quake:.31,sync:.11,pincer:.18,execute:.23,
  cleave:.14,riposte:.11,detonate:.16,rupture:.205,wall:.125,evade:.038,intercept:.183,flashcut:.102
}
const accents:Partial<Record<Cue,number>>={
  counter:.045,sync:.048,pincer:.078,execute:.155,quake:-.088,
  cleave:-.052,riposte:.052,slow:-.038,rewind:-.063,detonate:.046,rupture:.081,wall:.051,evade:-.045,intercept:.083,flashcut:.075
}

export async function createWorld(host:HTMLElement,progress:(value:number)=>void){
  const stage=await createStage(host,progress)
  const {scene,camera,obtain,viewport}=stage
  const library=weaponLibrary(scene)
  const atmosphere=v11?worldEffects(scene,stage.smoke):undefined
  const drawReef=reefLook(scene)
  const eclipse=eclipseLook(scene,obtain)
  const fx=effects(scene)
  const field=fieldView(scene,stage.art,stage.smoke)
  let ground:ReturnType<typeof courtView>|undefined
  const shot=forgeShot(scene)
  const direction=new Direction()
  const debris=fragments(scene)
  const phantomLight=new T.PointLight(0x23eeff,0,3.4,1.7)
  const heart=new T.PointLight(0xff5319,0,6.5,1.6)
  scene.add(phantomLight,heart)
  const hero=obtain('hero'),ghost=obtain('echo')
  let wake:ReturnType<typeof gearWake>|undefined
  let runes:ReturnType<typeof astralFX>|undefined
  let weaponEffects:ReturnType<typeof weaponFX>|undefined
  let skillEffects:ReturnType<typeof techniqueFX>|undefined
  let finery:Duel['finery']
  const lens=clashLens(scene)
  let afterimage:ReturnType<typeof clashAfterimage>|undefined
  const gold=bladeTrail(scene,false),blue=bladeTrail(scene,true)
  const secondTrail=(body:typeof hero,tone:boolean|'twin')=>{
    let trail:ReturnType<typeof bladeTrail>|undefined
    const other={blade:body.offBlade}
    return {
      clear:()=>trail?.clear(),
      draw(pose:Frame,dt:number){
        if(pose.weapon!=='twins'||!other.blade){trail?.clear();return}
        trail??=bladeTrail(scene,tone)
        trail.draw(other,pose,dt)
      }
    }
  }
  const left=secondTrail(hero,false),reflection=secondTrail(ghost,true)
  const split=()=>({body:obtain('twin'),trail:bladeTrail(scene,'twin')})
  let twin:ReturnType<typeof split>|undefined
  let splitLeft:ReturnType<typeof secondTrail>|undefined
  const anchor=new T.Vector3(), aim=new T.Vector3(), point=new T.Vector3()
  const impact=new T.Vector3(),overview=new T.Vector3()
  const ray=new T.Raycaster(), floor=new T.Plane(new T.Vector3(0,1,0))
  const systemMotion=matchMedia('(prefers-reduced-motion: reduce)')
  let shakeScale=1,axisX=0,axisZ=0
  let crossing=false
  let t=0,shake=0,zoom=1,push=0,framing=0,extra=0
  // Stretch the horizontal contact of the second sword clip over one turn.
  // This is a visual follow-through only. Never put it into the replay or
  // hide an actual strike, dodge or block behind the skill animation.
  const sweep=frame(0,0)
  sweep.pose='swing';sweep.combo=1;sweep.duration=swingSeconds[1]
  let sweepTime=-1,sweepFrom=0
  function heroPose(h:Frame,dt:number){
    if(sweepTime<0)return h
    if(h.hit&&sweepTime===0)return h
    if(h.hit||h.warp||h.pose==='cast'||h.pose==='guard'||h.pose==='roll'||sweepTime>=cleaveSeconds){
      sweepTime=-1;gold.clear()
      return h
    }
    const u=T.MathUtils.smoothstep(sweepTime,0,cleaveSeconds)
    sweep.x=h.x;sweep.z=h.z
    sweep.weapon=h.weapon
    sweep.yaw=sweepFrom-Math.PI*2*u
    sweep.age=impactSeconds[1]-.015+.069*u
    sweepTime+=dt
    return sweep
  }
  function project(p:Point,y:number){
    const {width,height}=viewport
    point.set(p.x,y,p.z).project(camera)
    return [(point.x+1)*.5*width,(1-point.y)*.5*height]
  }
  function pick(x:number,y:number){
    const {width,height}=viewport
    ray.setFromCamera(new T.Vector2(x/width*2-1,1-y/height*2),camera)
    const hit=ray.ray.intersectPlane(floor,point)
    return hit?{x:hit.x,z:hit.z}:null
  }
  function cue(e:Event){
    if(e.terrain==='gate'){
      crossing=true
      gold.clear()
      lens.clear()
      push=0
    }
    if(afterimage){afterimage.cue(e);lens.cue(e)}
    weaponEffects?.cue(e)
    fx.add(e)
    debris.add(e)
    stage.cue(e)
    if(e.kind==='damage')hero.react?.('damage',e.angle,stage.art.mocap?e.value:undefined)
    if(e.kind==='sync'||e.kind==='execute'||e.kind==='pincer'||e.kind==='swap'){
      const reaction=e.kind==='pincer'?'sync':e.kind
      hero.react?.(reaction);ghost.react?.(reaction)
      twin?.body.react?.(reaction)
    }
    if(e.kind==='rewind'){hero.react?.('swap');gold.clear()}
    if(e.kind==='cleave'||e.kind==='riposte')hero.react?.('riposte')
    if(systemMotion.matches)return
    if(e.kind==='cleave'){sweepTime=0;sweepFrom=e.angle;gold.clear()}
    if((e.kind==='blade'||e.kind==='riposte')&&sweepTime>0){sweepTime=-1;gold.clear()}
    if(shakeScale===0)return
    const hit=e.kind==='hit'?cameraHit(e):null
    const strength=hit?.strength??kicks[e.kind]??0
    if(strength>=shake&&strength>0){
      const yaw=hit?.yaw??e.angle
      shake=strength;axisX=Math.sin(yaw);axisZ=Math.cos(yaw)
    }
    const accent=hit?.accent??accents[e.kind]??0
    if(Math.abs(accent)>Math.abs(push)){
      impact.set(e.contact?.x??e.x,e.contact?.y??(e.foe==='astron'?1.8:.97),e.contact?.z??e.z)
      push=accent
    }
  }
  function frameRecording(g:Duel,distance:number){
    // Frame the whole recording once, not just the moving ghost. This also
    // keeps the camera steady across rolls, teleports and the loop seam.
    let left=g.hero.x,right=left,back=g.hero.z,front=back
    for(const p of g.history){
      left=Math.min(left,p.x);right=Math.max(right,p.x)
      back=Math.min(back,p.z);front=Math.max(front,p.z)
    }
    overview.set((left+right)/2,.74,(back+front)/2+.24)
    const width=right-left+g.reach*1.8
    const depth=front-back
    const fit=Math.max(width/camera.aspect,(depth+4.4)*1.24)/(2*Math.tan(camera.fov*Math.PI/360))
    return Math.min(39,Math.max(distance*1.045,fit+depth*.32))
  }
  let lastWave=-1
  // Battle time is stopped while choosing a style. Let the rigs breathe
  // without writing idle frames into the player's four-second recording.
  const idle=frame(0,0)
  function resting(f:Frame){
    idle.x=f.x;idle.z=f.z;idle.yaw=f.yaw
    idle.weapon=f.weapon
    idle.age=t+Math.abs(.27*f.x+.61*f.z)
    return idle
  }
  function draw(g:Duel,dt:number,preview=-1,defeat?:number,blow?:number){
    const reduced=systemMotion.matches
    const h=g.hero,forge=g.wave===2,bells=g.wave===1
    t+=dt
    const entering=lastWave!==g.wave
    if(entering){
      stage.resetPhysics()
      lastWave=g.wave;fx.reset();debris.reset();gold.clear();blue.clear()
      hero.setSkin?.(g.skin,g.weapon)
      hero.setGear?.(g.outfit)
      if(g.outfit.length)wake??=gearWake(scene,stage.smoke)
      if(g.astral)runes??=astralFX(scene,stage.smoke)
      if(g.weaponId)weaponEffects??=weaponFX(scene,stage.smoke)
      if(g.technique)skillEffects??=techniqueFX(scene,stage.smoke)
      left.clear();reflection.clear();splitLeft?.clear()
      twin?.trail.clear();sweepTime=-1
    }
    const phase=forge ? g.enemies[0].phase : 0
    const low=!!scene.userData.echoLowPower
    if(g.finery&&(entering||finery!==g.finery||finery?.low!==low)){
      finery=g.finery
      finery.low=low
      hero.setFinery?.(finery);ghost.setFinery?.(finery);twin?.body.setFinery?.(finery)
      wake?.setFinery(finery)
    }
    stage.setStage(g.wave,phase,t,dt,dt,g.court)
    if(g.court)ground??=courtView(scene,stage.art,stage.smoke)
    ground?.draw(g,t,dt)
    field.draw(g,t,dt)
    const waiting=g.mode==='ready'&&!reduced
    const pose=waiting?resting(h):heroPose(h,dt)
    hero.update(pose,t,dt,undefined,g.court,defeat,blow)
    wake?.(hero,pose,g.outfit,dt,reduced||preview>=0||entering)
    runes?.(g,reduced)
    weaponEffects?.draw(g,dt,reduced,preview>=0,hero)
    skillEffects?.draw(g,reduced,preview>=0)
    if(g.clash||g.technique){
      afterimage??=clashAfterimage(scene,hero)
      afterimage.draw(g,dt,preview>=0)
    }
    gold.draw(hero,pose,dt)
    left.draw(pose,dt)
    const echo=g.echo??(preview>=0?g.history[preview]:null)
    if(echo){
      ghost.update(echo,t,dt)
      blue.draw(ghost,echo,dt)
      reflection.draw(echo,dt)
      phantomLight.position.set(echo.x,1.45,echo.z);phantomLight.intensity=preview<0?5:3
    }else{phantomLight.intensity=0;blue.clear();reflection.clear()}
    // Cache just one independent rig and ribbon across swaps and runs.
    // setStage hides unused actors each frame, including this one.
    if(g.twin){
      if(!twin){
        twin=split()
        if(g.finery)twin.body.setFinery?.(g.finery)
      }
      twin.body.update(g.twin,t,dt)
      twin.trail.draw(twin.body,g.twin,dt)
      splitLeft??=secondTrail(twin.body,'twin')
      splitLeft.draw(g.twin,dt)
    }else{twin?.trail.clear();splitLeft?.clear()}
    heart.intensity=0
    for(const m of g.enemies){
      obtain(m.kind).update(waiting?resting(m):m,t,dt,m,g.court)
      if(forge&&m.hp){
        heart.position.set(m.x+.55*Math.sin(m.yaw),2.75,m.z+.55*Math.cos(m.yaw))
        heart.intensity=(m.phase*10+Math.sin(t*5)*2)
      }
    }
    const portrait=camera.aspect<1.1
    const offset=portrait?.72:.39
    aim.set(h.x*offset,forge?1.58:bells?1.69:.51,h.z*(portrait?.57:.46)-(forge?.77:bells?.81:0))
    let base=(forge?16.7:bells?15.74:14.12)*zoom*Math.max(1,Math.min(1.26,1.12/camera.aspect))
    if(g.court)base=lens.frame(g,aim,camera.aspect,dt,zoom)
    // Both plates stay under the pointer as the hero walks across the room.
    if(g.field?.kind==='puzzle'){
      aim.set(0,1.15,-.34)
      base=Math.max(base,4.2/(camera.aspect*Math.tan(camera.fov*Math.PI/360))+1.8)
    }
    const ease=reduced?1:1-Math.exp(-dt*8)
    if(preview>=0)extra=frameRecording(g,base)-base
    framing+=((preview>=0?1:0)-framing)*ease
    const zoomKick=reduced||preview>=0?0:push*shakeScale
    aim.lerp(impact,Math.min(.75,Math.abs(zoomKick)*5)).lerp(overview,framing)
    anchor.lerp(aim,entering||crossing||g.court&&h.warp?1:1-Math.exp(-dt*7.7))
    crossing=false
    const d=base*(1-zoomKick)+extra*framing
    const pitch=g.clash?(forge?.56:bells?.55:.56):forge?.657:bells?.566:.807
    const amplitude=reduced||preview>=0?0:shake*shakeScale
    const kick=Math.sin(t*82)*amplitude
    camera.position.set(anchor.x+axisX*kick,anchor.y+d*Math.sin(pitch)+Math.sin(t*98)*amplitude*.61,
      anchor.z+d*Math.cos(pitch)+axisZ*kick)
    camera.lookAt(anchor)
    const focus=shot.draw(g,direction,camera,anchor,preview>=0,forge?obtain('astron'):undefined)
    if(g.clash)lens.sweep(camera,dt,reduced||preview>=0||direction.finishing?0:shakeScale)
    camera.updateMatrixWorld()
    library.draw(g,camera,reduced||preview>=0)
    atmosphere?.draw(g,dt,reduced||preview>=0)
    shake*=Math.exp(-dt*12)
    push*=Math.exp(-dt*(Math.abs(push)>.07?4.2:7))
    fx.draw(g,dt,t,preview)
    debris.draw(dt,g.court)
    eclipse.draw(g,t,reduced)
    drawReef(g,t,reduced)
    try{stage.render(phase,focus)}finally{drawReef.restore()}
  }
  function scale(d:number){zoom=T.MathUtils.clamp(zoom+d,.78,1.29)}
  function reset(){
    stage.resetPhysics()
    lastWave=-1;zoom=1;push=framing=shake=extra=0
    field.reset()
    weaponEffects?.reset()
    library.reset()
    atmosphere?.reset()
    skillEffects?.reset()
    eclipse.reset()
    left.clear();reflection.clear();splitLeft?.clear()
    lens.clear();afterimage?.clear()
    anchor.set(0,0,0)
    hero.react?.('swap');ghost.react?.('swap')
    if(twin){
      twin.body.root.visible=false
      twin.body.react?.('swap');twin.trail.clear()
    }
  }
  return {draw,cue,project,pick,scale,reset,stage,direction,
    observeEffects:(g:Duel)=>atmosphere?.step(g),
    setShake(value:number){shakeScale=value;if(!value){shake=0;push=0}}}
}
