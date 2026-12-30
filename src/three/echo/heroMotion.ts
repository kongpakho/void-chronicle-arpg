import * as T from 'three'
import {castTicks,contactTick} from './astral'
import type {ClashPose} from './clashRig'
import {HZ,type Frame} from './combat'
import type {Gait} from './gait'
import {weapons} from './weapons'
import type {Gesture} from './techniqueMotion'
import {strikeBalance} from './heroBalance'
import type {MocapClip} from './mocapMotion'

const {clamp,damp,smoothstep}=T.MathUtils
const full=Math.PI*2

// Sample from the simulation clock, including at low frame rates and during
// hit stop. The same two-link arm solver that drives a cut owns the grip here.
export function invocationPose(){
  const s:ClashPose={sample:0,knee:0,twist:0,pitch:0,roll:0,weight:0,both:0,
    entering:false,handle:new T.Vector3(),heading:0,elevation:0}
  return (f:Frame)=>{
    if(f.pose!=='cast'||!f.invocation)return
    const tick=f.age*HZ
    const load=smoothstep(tick,0,7),strike=smoothstep(tick,7,contactTick)
    const release=smoothstep(tick,contactTick,18),settle=smoothstep(tick,18,castTicks)
    const wind=load*(1-strike)
    s.weight=smoothstep(tick,0,6)*(1-settle)
    s.sample=clamp(tick/castTicks,0,.995)
    if(f.invocation==='blade'){
      // Compress on the front leg, trail the point, cut through centre at
      // contact, then shorten the lever as the trailing foot comes around.
      s.knee=.13+.095*wind-.086*release
      s.twist=-.28*wind+.18*strike-.24*release
      s.pitch=.08+.093*wind-.112*release
      s.roll=.095*wind-.105*strike+.08*release
      s.handle.set(-.44+.275*strike-.18*release,.91+.15*wind+.24*release,.08+.79*strike-.47*release)
      s.heading=-1.49+1.17*strike+.82*release
      s.elevation=.29-.22*strike+.59*release
    }else if(f.invocation==='shift'){
      // The lead hand calls down the swords. The rear hand drops its blade
      // at the first arrival, letting the arm absorb the follow-through.
      // This clip has a planted two-foot base. Keep the hips over the feet
      // and move the shoulder girdle independently in the second pass.
      s.knee=s.twist=0
      s.pitch=-.11*wind+.15*strike-.08*release
      s.roll=.11*wind-.07*strike
      s.handle.set(-.33-.14*release,1.06+.46*wind-.23*strike,.12+.36*strike)
      s.heading=-.64-.55*wind+.27*strike
      s.elevation=.24+1.11*wind-.39*strike+.26*release
    }else{
      // Draw the hilt to the sternum and present the sword as a clock hand.
      s.knee=s.twist=0
      s.pitch=.085*wind-.04*strike+.055*release
      s.roll=-.05+.086*strike
      s.handle.set(-.12+.115*strike-.14*release,.96+.08*strike,.32+.42*strike-.19*release)
      s.heading=-1.42+1.4*strike+.89*release
      s.elevation=.45+1.02*strike-.44*release
    }
    return s
  }
}

export function heroMotion(avatar:T.Object3D,strike?:MocapClip,openGame=false){
  const joint=(name:string)=>avatar.getObjectByName(name)!
  const ribs=joint('spine_02'),chest=joint('spine_03'),neck=joint('neck_01')
  const lead=joint('upperarm_l'),elbow=joint('lowerarm_l'),rear=joint('upperarm_r')
  const thigh=joint('thigh_r'),knee=joint('calf_r'),ankle=joint('foot_r'),toe=joint('ball_l')
  const balance=strikeBalance(avatar,strike,openGame)
  const joints=[ribs,chest,neck,lead,elbow,rear,thigh,knee,ankle,
    joint('pelvis'),joint('thigh_l'),joint('calf_l'),joint('foot_l'),
    ...(strike?[joint('spine_01'),joint('clavicle_l'),joint('clavicle_r')]:[])].map(b=>({b,q:new T.Quaternion()}))
  const turn=new T.Quaternion(),parent=new T.Quaternion(),axes=new T.Euler(0,0,0,'YXZ')
  const anchor=new T.Vector3(),pivot=new T.Vector3()
  let saved=false,turning=false,pace=0,drive=0,bank=0,brace=0,kick=0,follow=0
  // Undo additive rotations before the next mixer sample, even when Three
  // skips writes for unchanged tracks. Hands restore first, leg IK last.
  function restore(){
    if(!saved)return
    balance.restore()
    for(const {b,q} of joints)b.quaternion.copy(q)
    avatar.rotation.y=0
    avatar.position.x=avatar.position.z=0
  }
  // The bind axes of the left and right arm are mirrored. Express the pose
  // in avatar axes and conjugate it into each joint's current parent space.
  function bend(b:T.Object3D,pitch:number,yaw:number,roll:number){
    parent.identity()
    for(let n=b.parent;n&&n!==avatar;n=n.parent)parent.premultiply(n.quaternion)
    parent.normalize()
    turn.setFromEuler(axes.set(pitch,yaw,roll)).multiply(parent).premultiply(parent.invert())
    b.quaternion.premultiply(turn).normalize()
  }
  function pivotCut(n:number){
    const wind=smoothstep(n,0,7)
    const strike=clamp((n-7)/(contactTick-7),0,1)
    const spin=clamp((n-contactTick)/(castTicks-3-contactTick),0,1)
    // The two curves have the same angular speed at contact.
    const yaw=-.54*wind+.86*strike*strike+
      (full-.32)*spin*spin*(3-2*spin)+.344*(castTicks-3-contactTick)*spin*(1-spin)**2
    const lift=smoothstep(n,0,5)*(1-smoothstep(n,21,castTicks))
    pivotOnToe(yaw,lift,n)
  }
  function pivotOnToe(yaw:number,lift:number,n:number){
    thigh.rotateX(-.33*lift)
    knee.rotateX(.92*lift)
    ankle.rotateX(-.39*lift)
    // Pivot around the ball of the supporting foot. Only the render model
    // travels around the pivot; the collision capsule stays on its mark.
    avatar.worldToLocal(toe.getWorldPosition(pivot)).multiply(avatar.scale)
    if(!turning||n<5)anchor.copy(pivot)
    turning=true
    avatar.rotation.y=yaw
    pivot.applyQuaternion(avatar.quaternion)
    avatar.position.x=(anchor.x-pivot.x)*lift
    avatar.position.z=(anchor.z-pivot.z)*lift
  }
  function apply(f:Frame,g:Gait,dt:number,reset:boolean,impact:number,pulse:number,gesture?:Gesture,incoming?:number){
    if(reset){pace=drive=bank=brace=kick=follow=0;turning=false}
    for(const {b,q} of joints)q.copy(b.quaternion)
    saved=true
    const cast=f.pose==='cast'?f.invocation:undefined
    const dance=f.pose==='cast'&&f.weaponSkill==='twins'&&!gesture
    if(cast!=='blade'&&!dance&&!gesture?.lift)turning=false
    const running=f.pose==='run'
    if(dt>0){
      const speed=running?g.pace:0
      drive=damp(drive,speed-pace,17,dt)
      pace=damp(pace,speed,11,dt)
      bank=damp(bank,running?clamp(g.turn*1.7,-1,1):0,17,dt)
      brace=damp(brace,f.pose==='guard'?1:0,23,dt)
      kick=damp(kick,impact,38,dt)
      follow=damp(follow,kick,11,dt)
    }
    if(f.pose==='roll'||f.hit&&!gesture)return
    const quiet=f.pose==='idle'?1-pace:0
    const breath=Math.sin(f.age*2.46)*quiet
    const swing=running?Math.sin(g.phase*full)*pace:0
    // Project the incoming impulse into the current torso axes. A strike
    // from the rear folds the chest forward; side hits bank and unwind.
    const local=incoming!==undefined,sideHit=local?Math.sin(incoming):0
    const response=local?.42*kick-.23*follow:.34*kick-.19*follow
    const recoil=response*(local?-Math.cos(incoming):1)+.05*pulse
    const push=balance.apply(f)
    // Centripetal lean follows the travel tangent. A sidestep banks the
    // chest forward/back, while a reverse turn inverts the lateral lean.
    const forward=running?g.forward:1,side=running?g.side:0
    const pitch=(.077*pace+.16*drive)*forward-.176*bank*side+
      .096*brace-.023*breath-recoil+(push?.pitch??0)
    const roll=-.19*bank*forward-(.068*pace+.12*drive)*side+
      .028*swing+(local?-.92*response*sideHit:.055*kick)+(push?.roll??0)
    const twist=.064*swing+.073*brace+.103*bank+(local?.56*response*sideHit:-.078*kick)+(push?.yaw??0)
    bend(ribs,.51*pitch,.42*twist,.44*roll)
    bend(chest,.49*pitch,.58*twist,.56*roll)
    bend(neck,-.54*pitch,-.55*twist,-.58*roll)
    if(gesture){
      if(gesture.lift)pivotOnToe(gesture.spin,gesture.lift,gesture.tick)
      if(gesture.arm||gesture.elbow||gesture.wing){
        bend(lead,gesture.arm,0,gesture.wing)
        bend(elbow,gesture.elbow,-.21*gesture.wing,0)
      }
    }else if(dance){
      const n=f.age*HZ,hits=weapons.twins.skillHits
      const start=hits[0],end=hits[hits.length-1]
      const lift=smoothstep(n,0,start)*(1-smoothstep(n,end,weapons.twins.skillTicks))
      pivotOnToe(full*smoothstep(n,start,end),lift,n)
    }else if(cast){
      const n=f.age*HZ
      const load=smoothstep(n,0,7),strike=smoothstep(n,7,contactTick)
      const tail=smoothstep(n,contactTick,18),weight=1-smoothstep(n,18,castTicks)
      if(cast==='blade'){
        pivotCut(n)
        bend(lead,weight*(.35*load-.71*strike),0,.36*weight*load)
        bend(elbow,-.5*weight*load,.18*weight*strike,0)
      }else if(cast==='shift'){
        bend(ribs,0,weight*(-.16*load+.29*strike),0)
        bend(lead,weight*(-1.06*load+1.25*strike+.21*tail),.19*weight*load,.1*weight*load)
        bend(elbow,-.37*weight*(load-strike),0,.11*weight*load)
      }else{
        bend(ribs,0,weight*(.23*load-.22*strike),0)
        bend(lead,weight*(.41*load-.3*strike),weight*(-.64*load+1.41*strike),.1*weight*load)
        bend(elbow,-.54*weight*(load-strike),-.45*weight*(load-tail),0)
      }
    }else if(f.pose!=='swing'){
      bend(lead,.12*swing-.044*breath-.19*brace,0,.08*brace-.14*bank)
      bend(rear,-.084*swing-.034*breath+.12*kick,0,-.068*brace-.1*bank)
    }
  }
  return {apply,restore}
}
