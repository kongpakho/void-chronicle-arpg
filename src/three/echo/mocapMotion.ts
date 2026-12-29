import {MathUtils,Quaternion,Vector3,type Object3D} from 'three'
import type {ClashPose} from './clashRig'
import type {Frame} from './combat'
import type {Gait} from './gait'

export type MocapClip={source:string;fps:number;bones:Record<string,number[]>;contact?:number}
export type MocapData={version:1;clips:{run:MocapClip;walk:MocapClip;strike?:MocapClip}}

const {clamp,smoothstep,lerp}=MathUtils
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const lengths=new WeakMap<MocapClip,number>()
function validClip(value:unknown):value is MocapClip{
  if(!record(value)||typeof value.source!=='string'||!value.source.trim()||
    typeof value.fps!=='number'||!Number.isFinite(value.fps)||value.fps<=0||!record(value.bones))return false
  let length=0
  for(const track of Object.values(value.bones)){
    if(!Array.isArray(track)||track.length<8||track.length%4||length&&length!==track.length)return false
    length=track.length
    for(let i=0;i<length;i+=4){
      if(!Number.isFinite(track[i])||!Number.isFinite(track[i+1])||
        !Number.isFinite(track[i+2])||!Number.isFinite(track[i+3]))return false
      const norm=Math.hypot(track[i],track[i+1],track[i+2],track[i+3])
      if(Math.abs(norm-1)>.025)return false
    }
  }
  const n=length/4,c=value.contact
  if(!n||(c!==undefined&&(typeof c!=='number'||!Number.isInteger(c)||c<0||c>=n)))return false
  lengths.set(value as MocapClip,n)
  return true
}
export function parseMocap(raw:unknown):MocapData|undefined{
  if(!record(raw)||raw.version!==1||!record(raw.clips))return
  const {run,walk,strike}=raw.clips
  if(!validClip(run)||!validClip(walk))return
  return {version:1,clips:{run,walk,strike:validClip(strike)?strike:undefined}}
}
export async function loadMocap(url:string):Promise<MocapData|undefined>{
  try{
    const response=await fetch(url)
    if(response.ok)return parseMocap(await response.json())
  }catch{
    // The original glTF animations remain playable when this optional
    // asset is unavailable in an offline build or an older deployment.
  }
}

export function mocapFrames(clip:MocapClip){
  return lengths.get(clip)??(Object.values(clip.bones)[0]?.length??0)/4
}
const next=new Quaternion()
// The cyclic clips contain a single left contact at phase zero. Strikes
// instead play through their last sample once and never wrap back to rest.
export function sampleMocap(clip:MocapClip,bone:string,phase:number,target:Quaternion,loop=true){
  const track=clip.bones[bone]
  if(!Array.isArray(track)||!track.length||!Number.isFinite(phase))return false
  const n=track.length/4
  const sample=loop?(phase-Math.floor(phase))*n:clamp(phase,0,1)*(n-1)
  const i=Math.min(n-1,Math.floor(sample)),j=i+1===n?(loop?0:i):i+1
  target.fromArray(track,i*4).normalize()
  if(sample>i)target.slerp(next.fromArray(track,j*4).normalize(),sample-i)
  return true
}

// Weights are local to each link. The fingers, weapon mount, and root
// translation remain under the existing combat and navigation controllers.
const joints:Record<string,number>={
  pelvis:.42,spine_01:.57,spine_02:.59,spine_03:.56,neck_01:.43,Head:.32,
  clavicle_l:.46,clavicle_r:.46,upperarm_l:.52,upperarm_r:.36,
  lowerarm_l:.42,lowerarm_r:.26,
  thigh_l:.75,thigh_r:.75,calf_l:.8,calf_r:.8,foot_l:.68,foot_r:.68
}
export function mocapMotion(avatar:Object3D,data?:MocapData){
  if(!data)return
  const {walk,run}=data.clips
  const tracks=[]
  for(const [name,weight] of Object.entries(joints)){
    const bone=avatar.getObjectByName(name)
    if(bone&&walk.bones[name]&&run.bones[name])
      tracks.push({name,bone,weight,raw:new Quaternion()})
  }
  if(!tracks.length)return
  const layers=tracks
  const walking=new Quaternion(),running=new Quaternion()
  let weapon:Frame['weapon'],pose:Frame['pose']|undefined,age=-1
  let amount=0,start=0
  let dirty=false
  function restore(){
    if(!dirty)return
    for(const layer of layers)layer.bone.quaternion.copy(layer.raw)
    dirty=false
  }
  function apply(f:Frame,g:Gait,weight:number){
    const ready=(f.pose==='run'||f.pose==='idle')&&!f.art&&!f.weaponSkill
    if(g.clock?.reset||weapon!==f.weapon||pose===undefined)start=ready?1:0
    else if(pose!==f.pose||f.age<age)start=amount
    weapon=f.weapon;pose=f.pose;age=f.age
    // A greatsword traverses a wider arc from ready to backswing. The
    // combat pose always takes over before its first contact.
    const heavy=weapon==='greatsword'&&f.pose==='swing'&&(!f.art||f.art==='quick')
    const release=Math.min((heavy?11:4)/60,Math.max(.001,(f.contactAt??.13)*.8))
    amount=ready?lerp(start,1,smoothstep(f.age,0,6/60)):
      !f.hit&&(f.pose==='swing'||f.pose==='cast')?start*(1-smoothstep(f.age,0,release)):0
    // The mixer already fades the running layer on stops. Retain its
    // frozen gait phase for this short release to avoid a pose jump.
    if(g.clock)g.clock.capture=0
    if(weight<=0||!g.span||(f.pose!=='run'&&f.pose!=='idle'&&f.pose!=='guard'))return
    const pace=smoothstep(g.pace,.14,.62)
    const drive=weight*smoothstep(g.span,0,.55)*lerp(.54,1,smoothstep(g.forward,-.45,.85))
    if(g.clock&&f.pose==='run')g.clock.capture=drive
    for(const {name,raw,bone,weight:influence} of layers){
      raw.copy(bone.quaternion)
      sampleMocap(pace===1?run:walk,name,g.phase,walking)
      if(pace>0&&pace<1){
        sampleMocap(run,name,g.phase,running)
        walking.slerp(running,pace)
      }
      bone.quaternion.slerp(walking,drive*influence)
    }
    dirty=true
  }
  const chest=avatar.getObjectByName('spine_03')
  const grip=new Vector3(),forward=new Vector3()
  let heading=0,elevation=0
  function carry(f:Frame,g:Gait,hold:ClashPose){
    if(!chest||!amount||f.hit)return
    const pole=f.weapon==='spear'
    if(!pole&&f.weapon!=='greatsword')return
    // Measure from the moving chest plate, not the root. The secondary
    // grip needs enough space behind the main hand for a bent elbow.
    if(f.pose==='run'||f.pose==='idle'){
      const drive=g.clock?.capture??0
      const bounce=.016*drive*Math.cos(g.phase*Math.PI*4)
      grip.set(pole?-.06:.003,(pole?.065:.175)+bounce,pole?.28:.4)
      forward.copy(grip);forward.z+=1
      avatar.worldToLocal(chest.localToWorld(grip))
      avatar.worldToLocal(chest.localToWorld(forward)).sub(grip)
      heading=(pole?.82:-.977)+clamp(Math.atan2(forward.x,forward.z),-.4,.4)*.7
      elevation=(pole?.115:.54)+bounce
    }
    // prepare() supplies a fresh base pose each frame. While winding
    // up, interpolate from the final carried grip in avatar coordinates.
    hold.handle.lerp(grip,amount)
    hold.heading=lerp(hold.heading,heading,amount)
    hold.elevation=lerp(hold.elevation,elevation,amount)
  }
  return {restore,apply,carry}
}
