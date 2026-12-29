import {MathUtils} from 'three'
import {HZ,type Frame} from './combat'
import type {ClashPose} from './clashRig'
import {techniqueFor} from './techniques'
import type {WeaponId} from './weapons'

const {smoothstep,lerp,clamp}=MathUtils
const full=2*Math.PI

// Sample absolute hit times rather than advancing a second clock. A held
// frame, a low-rate replay and a combat frame therefore use the same IK.
export type Gesture={tick:number;spin:number;lift:number;arm:number;elbow:number;wing:number;glint:number}
export function gesture():Gesture{
  return {tick:0,spin:0,lift:0,arm:0,elbow:0,wing:0,glint:0}
}

function reach(s:ClashPose,weight:number,x:number,y:number,z:number,yaw:number,pitch:number){
  s.handle.x=lerp(s.handle.x,x,weight)
  s.handle.y=lerp(s.handle.y,y,weight)
  s.handle.z=lerp(s.handle.z,z,weight)
  s.heading=lerp(s.heading,yaw,weight)
  s.elevation=lerp(s.elevation,pitch,weight)
}

export function perform(f:Frame,id:WeaponId,slot:number,s:ClashPose,off:ClashPose,b:Gesture){
  const {hits,ticks}=techniqueFor(id,slot)
  const n=f.age*HZ,first=hits[0],last=hits[hits.length-1]
  const end=Math.max(last+1,ticks-1)
  // Between two contacts, the first cut's follow-through becomes the
  // opposite cut's wind-up. Use the actual spacing of consecutive hits.
  let i=0
  while(i+1<hits.length&&n>(hits[i]+hits[i+1])*.5)i++
  const contact=hits[i]
  const start=i?(hits[i-1]+contact)*.5:first*.37
  const finish=i<hits.length-1?(contact+hits[i+1])*.5:lerp(last,end,.57)
  const phase=n<=contact?smoothstep(n,start,contact)-1:smoothstep(n,contact,finish)
  const push=1-Math.abs(phase),load=Math.max(0,-phase),tail=Math.max(0,phase)
  const sweep=(i%2?-1:1)*phase
  const open=smoothstep(n,0,first*(f.chained?.54:.68))
  const close=1-smoothstep(n,lerp(last,end,.38),end)
  const w=open*close
  const lead=f.chained?(1-smoothstep(n,0,first)):0
  const wind=1-smoothstep(n,first*.4,first)
  const ultimate=slot===3
  b.tick=n
  b.arm=b.elbow=b.wing=b.spin=b.lift=0
  b.glint=f.chained?(.65*lead+.35*push)*close:ultimate?(.28+.44*push)*w:0
  s.sample=clamp(n/ticks,0,.99)
  s.weight=id==='sword'?w:1
  if(id==='sword'){
    // A rising arc, a low thrust, two opposing wave cuts, and the corona.
    if(slot===0){
      const unwind=smoothstep(n,contact+2,end-2)
      reach(s,1,-.09+.25*sweep-.37*unwind,.94+.16*sweep,.54+.35*push,.04+1.45*sweep-.92*unwind,.035+.49*sweep)
      s.twist=.29*sweep;s.roll=.13*sweep;s.knee=.22-.1*tail;s.pitch=.14*push
    }else if(slot===1){
      reach(s,1,-.29+.24*push,.95+.07*load,.19+.76*push,-.39*load+.06,.18*load-.02)
      s.twist=.32*push-.16*load;s.roll=-.14*push;s.knee=.16+.13*push;s.pitch=.39*push
    }else if(slot===2){
      reach(s,1,-.09+.24*sweep,1.05-.31*sweep,.37+.49*push,.05+1.08*sweep,.01-.65*sweep)
      s.twist=.26*sweep;s.roll=-.14*sweep;s.knee=.13+.12*push;s.pitch=.18*push
    }else{
      reach(s,1,-.32+.1*push,1.04+.15*sweep,.44+.25*push,-1.35+.57*push,.16+.32*sweep)
      s.knee=.18+.12*push;s.roll=-.12*sweep;s.twist=-.19+.19*push
      b.spin=full*smoothstep(n,first,last);b.lift=w
    }
    b.arm=(slot===1?.73*push:.31*sweep)*w
    b.wing=(ultimate?.88:.27)*w;b.elbow=-.33*push*w
  }else if(id==='twins'){
    if(slot===0){
      reach(s,w,-.29+.21*push,.78,.32+.57*push,.16+1.21*phase,-.14)
      reach(off,w,.28-.14*push,1.15,.31+.51*push,-.17-1.13*phase,.05)
      s.knee=.23+.08*push;s.pitch=.34*push;s.roll=.17*sweep
    }else if(slot===1){
      reach(s,w,-.49,.9+.22*sweep,.41,-1.09-.22*push,.13*sweep)
      reach(off,w,.49,1.03-.17*sweep,.41,1.09+.22*push,-.18*sweep)
      s.knee=.14+.09*push;s.roll=.17*sweep
      b.spin=full*smoothstep(n,first,last);b.lift=w
    }else if(slot===2){
      const a=i%2?0:push,c=i%2?push:0
      reach(s,w,-.39+.32*a,.96+.13*sweep,.17+.78*a,-.89+.93*a+.6*sweep,-.19*sweep)
      reach(off,w,.39-.32*c,1.02-.15*sweep,.19+.71*c,.89-.93*c+.61*sweep,.19*sweep)
      s.twist=.32*(a-c);s.roll=.13*sweep;s.pitch=.19*push;s.knee=.18
    }else{
      // Both blades fan out over the shoulders. The projection, not the
      // character, travels to the locked target.
      const fan=Math.cos((n-first)/(last-first)*Math.PI*(hits.length-1))
      reach(s,w,-.42+.11*fan,1.29-.26*fan,.31+.24*push,-.67+.49*fan,.75-.58*fan)
      reach(off,w,.42+.11*fan,1.31+.26*fan,.32+.26*push,.67+.49*fan,.75+.58*fan)
      s.twist=.19*fan;s.pitch=.13*push;s.knee=.11;s.roll=.08*fan
    }
  }else if(id==='greatsword'){
    if(slot===1){
      reach(s,w,-.08+.31*sweep,1.03-.31*phase,.39+.45*push,.02+1.51*sweep,.49*load-.16*tail-.085)
      s.knee=.23+.12*push;s.twist=.31*sweep;s.pitch=.18*push;s.roll=-.16*sweep
    }else if(slot===2){
      // Brace the flat of the blade over the breastplate, then punch out.
      reach(s,w,-.28,.94+.11*push,.42+.28*push,.59+.64*push,.83-.56*push)
      s.knee=.17+.11*push;s.pitch=.12*push;s.twist=-.14*load;s.roll=-.09
    }else{
      const high=ultimate?1.54:1.37,low=ultimate?-.55:-.36
      const release=i===hits.length-1?tail:0
      reach(s,w,-.36+.31*push,1.58-.79*push-.29*release,.42+.39*push,
        -.39+.41*push,lerp(high,low,push)-.91*release)
      s.knee=.12+.22*push;s.pitch=-.14*load+.29*push;s.twist=.1*sweep
    }
  }else if(id==='spear'){
    if(slot===2){
      reach(s,w,-.18+.17*phase,1.02-.14*phase,.24+.27*push,.98*phase,.05+.16*phase)
      s.knee=.2;s.roll=-.12*phase;s.twist=.32*phase
      b.spin=-full*smoothstep(n,first,end-2);b.lift=open*(1-smoothstep(n,end-3,end))
    }else{
      const dash=slot===1
      const rise=slot===0?(1-i)*.06:ultimate?.17*sweep:0
      reach(s,w,-.25+.22*push,1.02+.12*sweep,-.11+(.85+(dash?.16:0))*push,
        .47*sweep+.009, .22*load-.035*push+rise)
      s.knee=.14+(dash?.19:.085)*push
      s.pitch=(dash?.43:ultimate?.32:.25)*push-.08*load
      s.twist=-.14*load+.3*push;s.roll=-.09*push
    }
  }else{
    // One hand keeps the staff, the open palm channels each new pulse.
    if(slot===0){
      reach(s,w,-.39+.16*push,1.42-.44*push,.26+.35*push,-.46+.56*push,1.52-1.18*push)
      s.knee=.18*push;s.pitch=-.09*wind+.14*push
      b.arm=(-.91*wind+.32*push)*w;b.elbow=-.34*load*w
    }else if(slot===1){
      reach(s,w,-.37+.25*push,1.05+.14*sweep,.26+.54*push,.06+.61*sweep,.65-.62*push)
      s.knee=.17*push;s.pitch=.17*push;s.twist=.11*sweep
      b.arm=.16*push*w;b.wing=.29*push*w
    }else if(slot===2){
      reach(s,w,-.38,1.04+.33*push,.27,-.38+.19*phase,1.31+.19*push)
      s.knee=.1*load;s.pitch=-.13*push;s.roll=.068*phase
      b.arm=(-.52-.46*push)*w;b.elbow=-.29*w;b.wing=.45*w
    }else{
      reach(s,w,-.31+.08*sweep,1.36-.17*push,.34+.19*push,-.28+.53*sweep,1.24-.36*push)
      s.pitch=.09*push;s.twist=.13*sweep;s.roll=-.09*sweep
      b.arm=(-.74+.55*push)*w;b.elbow=-.31*load*w;b.wing=.17*sweep*w
    }
  }
  // Chained entries borrow momentum from the last strike, then converge
  // on exactly the same authored impact transform as the normal cast.
  if(id!=='sword'){
    s.knee*=w;s.twist*=w;s.pitch*=w;s.roll*=w
  }
  s.twist-=.21*lead
  s.pitch+=.075*lead
  s.roll+=.09*lead
}
