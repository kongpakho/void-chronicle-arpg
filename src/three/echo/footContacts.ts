import {MathUtils} from 'three'
import type {Frame} from './combat'
import type {Gait} from './gait'

const {smoothstep,lerp}=MathUtils
const arc=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x))
export type FootTarget={x:number;z:number;turn:number;pitch:number;curl:number;lift:number}
function shoe(side:number){
  const pose:FootTarget={x:0,z:0,turn:0,pitch:.536,curl:0,lift:0}
  return {side,pose,rest:{...pose,x:side*.212,z:side*.173,turn:side>0?-.1:-.76},
    x:0,z:0,yaw:0,held:false,dx:0,dz:0,dyaw:0,start:{...pose}}
}
type Shoe=ReturnType<typeof shoe>

// Horizontal support targets are world coordinates. The solver works in
// avatar space, including the wider X scale on large enemies. Keep a
// separate record on each actor so a replay can start anywhere in a clip.
export function footContacts(scale:{x:number;z:number}){
  const left=shoe(1),right=shoe(-1)
  let mode:'none'|'run'|'ready'|'stand'='none'
  let x=0,z=0,yaw=0,sin=0,cos=1
  let moving:Shoe|undefined,elapsed=0,duration=0,other:Shoe|undefined,launching=false

  function save(boot:Shoe){
    const p=boot.pose,u=p.x*scale.x,v=p.z*scale.z
    boot.x=x+cos*u+sin*v
    boot.z=z-sin*u+cos*v
    boot.yaw=p.turn+yaw
  }
  function anchor(boot:Shoe){
    const p=boot.pose,u=boot.x-x,v=boot.z-z
    p.x=(cos*u-sin*v)/scale.x
    p.z=(sin*u+cos*v)/scale.z
    p.turn=arc(boot.yaw-yaw)
  }
  function reorient(boot:Shoe,f:Frame,turn:number){
    const u=boot.x-x,v=boot.z-z,c=Math.cos(turn),s=Math.sin(turn)
    boot.x=f.x+u*c+v*s;boot.z=f.z-u*s+v*c
    boot.yaw+=turn
  }
  function reset(boot:Shoe){
    boot.held=false
    boot.dx=boot.dz=boot.dyaw=0
  }
  function support(boot:Shoe,swing:number,track:boolean,weight:number){
    const p=boot.pose
    if(launching&&swing>0&&p.lift>=.00235){
      // Start with the standing toe still down, then take the trailing
      // foot through the swing arc. Blending bone rotations here can
      // lower the toe below the floor and lift the entire body.
      const a=p.x,b=p.z,angle=p.turn
      anchor(boot)
      p.x=lerp(p.x,a,weight);p.z=lerp(p.z,b,weight)
      p.turn+=arc(angle-p.turn)*weight
      p.lift*=weight;p.curl*=weight
      p.pitch=lerp(.536,p.pitch,weight)
      boot.held=false
      return
    }
    if(!track)reset(boot)
    else if(swing===0||p.lift<.00235){
      if(boot.held){
        const a=p.x,b=p.z,angle=p.turn
        anchor(boot)
        boot.dx=p.x-a;boot.dz=p.z-b;boot.dyaw=arc(p.turn-angle)
        // A reversal or abrupt knockback can put the old target outside
        // the stride. Release that contact rather than winding up a knee.
        if(Math.hypot(boot.dx,boot.dz)>.51||Math.abs(boot.dyaw)>1.35){
          p.x=a;p.z=b;p.turn=angle
          reset(boot)
        }
      }else reset(boot)
      boot.held=true
    }else{
      // Carry the last correction through toe-off, easing it out before
      // the next heel strike instead of snapping to the nominal arc.
      boot.held=false
      const fade=1-smoothstep(swing,0,.45)
      p.x+=boot.dx*fade;p.z+=boot.dz*fade;p.turn+=boot.dyaw*fade
    }
    save(boot)
  }
  function start(boot:Shoe){
    moving=boot;elapsed=0
    Object.assign(boot.start,boot.pose)
    const d=Math.hypot(boot.rest.x-boot.pose.x,boot.rest.z-boot.pose.z)
    duration=.108+.084*Math.min(1,d/.42)
  }
  function error(boot:Shoe){
    const p=boot.pose,r=boot.rest
    return Math.hypot(p.x-r.x,p.z-r.z)+.14*Math.abs(arc(p.turn-r.turn))
  }
  function settle(boot:Shoe,dt:number){
    const p=boot.pose
    if(boot===moving){
      const a=boot.start,b=boot.rest
      // End the flight just before the toe can skim across the floor
      // for one extra frame while the body is still turning.
      if(elapsed>=duration*.94)elapsed=duration
      const t=elapsed/duration,s=smoothstep(t,0,1)
      const lift=Math.sin(t*Math.PI)**2
      // The first part of a pivot is still over the original toe.
      p.x=lerp(p.x,b.x,s);p.z=lerp(p.z,b.z,s)
      p.turn+=arc(b.turn-p.turn)*s
      p.lift=a.lift*(1-s)+lift*.086
      p.pitch=lerp(a.pitch,b.pitch,s)+lift*.21
      p.curl=a.curl*(1-s)
      if(t===1)save(boot)
    }else{
      const drop=Math.min(1,dt/.054)
      p.lift=Math.max(0,p.lift-drop*.32)
      p.pitch=lerp(p.pitch,.536,drop)
      p.curl*=1-drop
    }
  }
  function update(f:Frame,g:Gait,weight:number,swingL:number,swingR:number){
    if(!g.clock)return weight
    const {reset:clear,yaw:angle,dt,preview}=g.clock
    const stalled=f.pose==='run'&&!preview&&g.span<=.01
    const run=f.pose==='run'&&!stalled
    const stand=f.pose==='idle'||f.pose==='guard'||stalled
    const distance=Math.hypot(f.x-x,f.z-z)
    const turn=arc(angle-yaw)
    if(launching&&!run&&stand){
      save(left);save(right)
    }
    // A paused viewer is a turntable, not a step. Move both cached
    // anchors with the model while keeping all joint targets unchanged.
    if(!dt&&!clear&&turn){
      reorient(left,f,turn);reorient(right,f,turn)
    }
    const invalid=clear||(!run&&!stand)||distance>.92||(dt>0&&Math.abs(turn)>1.12)
    if(invalid){
      mode='none';moving=other=undefined;launching=false
      reset(left);reset(right)
    }
    x=f.x;z=f.z;yaw=angle;sin=Math.sin(yaw);cos=Math.cos(yaw)
    if(!dt&&stand&&!stalled&&mode==='stand')return 1
    if(run){
      const launch=(mode==='stand'||mode==='ready')&&distance>.00001
      const track=(!preview||launch||launching)&&(weight>.999||launch||mode==='run')
      if(mode!=='run'){
        reset(left);reset(right)
        if(launch)left.held=right.held=true
      }
      launching=(launch||launching)&&weight<1
      support(left,swingL,track,weight);support(right,swingR,track,weight)
      moving=other=undefined;mode=track?'run':'none'
      return launching?1:weight
    }
    launching=false
    if(!stand)return weight
    if(mode==='none'||(mode==='ready'&&(!dt||Math.abs(turn)<.001)&&distance<.0001)){
      Object.assign(left.pose,left.rest);Object.assign(right.pose,right.rest)
      save(left);save(right)
      if(weight)return weight
      mode='ready'
      return 0
    }
    anchor(left);anchor(right)
    if(mode==='run'){
      const first=left.pose.lift>=right.pose.lift?left:right
      start(first)
      other=first===left?right:left
    }else if(!moving){
      const l=error(left),r=error(right)
      const threshold=Math.abs(turn)>.006?.048:.022
      if(Math.max(l,r)>threshold)start(l>r?left:right)
    }
    elapsed+=dt
    settle(left,dt);settle(right,dt)
    if(moving&&elapsed>=duration){
      moving=undefined
      if(other){start(other);other=undefined}
    }
    mode='stand';left.held=right.held=false
    return 1
  }
  return {left,right,update}
}
