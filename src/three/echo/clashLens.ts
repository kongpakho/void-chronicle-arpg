import * as T from 'three'
import type {Duel,Event} from './combat'

// The two duelists set the frame. Keep room for the flank in the second
// encounter, and pull out to cover the full recording in preview.
export function clashLens(scene:T.Scene){
  const center=new T.Vector3(),stamp=new T.Vector3()
  let distance=0,energy=0,age=0,cold=false,side=0
  function cue(e:Event){
    const power=e.kind==='intercept'?1:e.kind==='flashcut'?.93:e.kind==='evade'?.73:
      e.kind==='rupture'?.84:e.kind==='wall'?.67:e.kind==='counter'?.76:
      e.kind==='hit'&&e.art==='verdict'?.9:e.kind==='hit'&&e.art==='smash'&&e.held===1?.54:0
    if(!power||e.ghost||power<energy*Math.exp(-age*15))return
    center.set(e.contact?.x??e.x,e.contact?.y??1.1,e.contact?.z??e.z)
    energy=power;age=0;cold=e.kind==='evade'||e.kind==='flashcut'
    side=Math.sin(e.angle)*.52+Math.cos(e.angle)*.41
  }
  function frame(g:Duel,aim:T.Vector3,aspect:number,dt:number,zoom:number){
    const h=g.hero,boss=g.wave===2,duel=g.wave===0
    let left=h.x,right=h.x,front=h.z,back=h.z
    for(const m of g.enemies)if(m.hp||m.dead<.6){
      left=Math.min(left,m.x);right=Math.max(right,m.x)
      front=Math.max(front,m.z);back=Math.min(back,m.z)
    }
    const narrow=aspect<1
    const middle=narrow?.31:.47
    const cx=(left+right)/2,cz=(front+back)/2
    aim.set(cx+(h.x-cx)*middle,boss?1.83:duel?.93:1.2,cz+(h.z-cz)*middle-.33)
    const width=right-left,depth=front-back
    const preferred=(g.clash?(boss?13.5:duel?9.8:12.1):(boss?16.7:14.35))*(narrow?1.22:1)
    const min=Math.max(preferred,(width*1.18+3.42)/(.757*aspect),depth*1.35+(boss?7:5.6))
    const target=Math.min(narrow?20:18.8,min)*zoom
    distance=distance&&!h.warp?T.MathUtils.damp(distance,target,6.8,dt):target
    // Offscreen units stay on the map. They must never pull the player off
    // the foreground edge, even after crossing the tower in a single tick.
    const side=distance*.21*aspect,frontLimit=Math.max(.55,distance*.226-aim.y*1.04)
    aim.x=T.MathUtils.clamp(aim.x,h.x-side,h.x+side)
    aim.z=T.MathUtils.clamp(aim.z,h.z-frontLimit,h.z+distance*.25)
    return distance
  }
  function sweep(camera:T.PerspectiveCamera,dt:number,factor:number){
    const pulse=factor*energy*Math.exp(-Math.max(0,age-.072)*16)
    if(pulse>.008){
      const offset=side*pulse*Math.sin(age*23)
      camera.rotateZ(.033*offset)
      camera.position.x+=.24*offset
      camera.updateMatrixWorld()
      stamp.copy(center).project(camera)
      scene.userData.clashU=.5+stamp.x*.5
      scene.userData.clashV=.5+stamp.y*.5
      scene.userData.clashCold=cold
      scene.userData.clashPulse=pulse
    }else scene.userData.clashPulse=0
    age+=dt
  }
  function clear(){energy=age=distance=0;scene.userData.clashPulse=0}
  return {frame,cue,sweep,clear}
}
