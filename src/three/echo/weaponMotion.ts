import * as T from 'three'
import type {ClashPose} from './clashRig'
import {HZ,impactSeconds,type Frame} from './combat'
import {weaponModel} from './weaponModels'
import {weapons,type WeaponId} from './weapons'
import type {Palette} from './regalia'
import {groundSupport} from './reactions'
import {gesture,perform} from './techniqueMotion'

const {smoothstep,lerp,clamp}=T.MathUtils
type Model=ReturnType<typeof weaponModel>
type Pair={main:Model;off?:Model}
type Grip={handle:T.Vector3;elevation:number;heading:number}

// The right hand is driven by the existing clash rig. The left hand has
// two distinct targets: its own blade or a point on the *actual* shaft,
// after the right arm has been clamped to its anatomical reach.
function leftGrip(avatar:T.Object3D){
  const upper=avatar.getObjectByName('upperarm_l')!
  const lower=avatar.getObjectByName('lowerarm_l')!
  const wrist=avatar.getObjectByName('hand_l')!
  const a=lower.position.length(),b=wrist.position.length()
  const grip=new T.Quaternion(),parent=new T.Quaternion(),q=new T.Quaternion(),gripCorrection=new T.Quaternion()
  const angles=new T.Euler(0,0,0,'YXZ')
  const origin=new T.Vector3(),target=new T.Vector3(),line=new T.Vector3(),elbow=new T.Vector3()
  const dir=new T.Vector3(),to=new T.Vector3()
  const bones=[upper,lower,wrist].map(bone=>({bone,raw:new T.Quaternion()}))
  let dirty=false
  function restore(){
    if(dirty)for(const {bone,raw} of bones)bone.quaternion.copy(raw)
    dirty=false
  }
  function aim(bone:T.Object3D,local:T.Vector3,from:T.Vector3,destination:T.Vector3){
    q.multiplyQuaternions(parent,bone.quaternion)
    dir.copy(local).applyQuaternion(q).normalize()
    to.subVectors(destination,from).normalize()
    q.premultiply(gripCorrection.setFromUnitVectors(dir,to)).normalize()
    bone.quaternion.copy(parent).invert().multiply(q)
    parent.copy(q)
  }
  function drive(goal:Grip,offset:T.Vector3,weight:number){
    if(weight<=0)return
    for(const {bone,raw} of bones)raw.copy(bone.quaternion)
    dirty=true
    parent.identity()
    for(let n=upper.parent;n&&n!==avatar;n=n.parent)parent.premultiply(n.quaternion)
    parent.normalize()
    avatar.worldToLocal(upper.getWorldPosition(origin))
    grip.setFromEuler(angles.set(-goal.elevation,goal.heading,1.25))
    target.copy(goal.handle).sub(dir.copy(offset).applyQuaternion(grip))
    line.subVectors(target,origin)
    const length=clamp(line.length(),Math.abs(a-b)+.008,a+b-.001)
    line.normalize()
    target.copy(origin).addScaledVector(line,length)
    const reach=(a*a+length*length-b*b)/(2*length)
    elbow.set(.9,-.72,-.4).projectOnPlane(line).normalize()
      .multiplyScalar(Math.sqrt(Math.max(0,a*a-reach*reach))).addScaledVector(line,reach).add(origin)
    aim(upper,lower.position,origin,elbow)
    aim(lower,wrist.position,elbow,target)
    wrist.quaternion.copy(parent).invert().multiply(grip)
    if(weight<1)for(const {bone,raw} of bones)bone.quaternion.slerp(raw,1-weight)
  }
  return {restore,drive}
}

// A long weapon must clear terrain at *both* ends. Bound the crossguard,
// head and shaft separately instead of moving the actor off the ground.
function clearance(){
  const axis=new T.Vector3()
  return (model:Model,id:WeaponId)=>{
    const {root,tip,butt,heel}=model
    root.updateWorldMatrix(true,false)
    const e=root.matrixWorld.elements
    const x=e[1],y=e[5],z=e[9],height=e[13],radial=Math.hypot(x,z)
    const scale=Math.hypot(radial,y)
    const wide=id==='greatsword'?.424:id==='staff'?.288:.249
    const guard=id==='staff'?1.49:id==='spear'?1.65:heel+.085
    const support=(u:number)=>Math.min(tip*u-.022,butt*u-.062,guard*u-wide,
      (tip-.24)*u-(id==='greatsword'?.165:.093))
    if(scale<1e-6||radial<1e-6||height+scale*support(y/scale)>.021)return
    const start=Math.atan2(y,radial)
    let low=0,high=1
    for(let i=0;i<11;i++){
      const k=(low+high)/2
      if(height+scale*support(Math.sin(start*(1-k)))<.021)low=k
      else high=k
    }
    root.rotateOnAxis(axis.set(z,0,-x).divideScalar(radial),-start*high)
  }
}

function edge(model:Model,tip:T.Vector3,heel:T.Vector3){
  model.root.updateWorldMatrix(true,false)
  tip.set(0,model.tip,0).applyMatrix4(model.root.matrixWorld)
  heel.set(0,model.heel,0).applyMatrix4(model.root.matrixWorld)
}

// Shaft axis runs along local +Y, which is hand-local +Z after mounting.
// Moving the right palm down the spear gives the leading arm room to push.
const backGrip=.42
const spacing=(id:WeaponId)=>id==='spear'?.252:-.184
function sharedGrip(avatar:T.Object3D,offset:T.Vector3){
  const axis=new T.Vector3(),temp=new T.Vector3()
  const wrist=new T.Quaternion(),angle=new T.Euler(0,0,0,'YXZ')
  function limit(side:'l'|'r'){
    const shoulder=avatar.getObjectByName('upperarm_'+side)!
    const reach=avatar.getObjectByName('lowerarm_'+side)!.position.length()+
      avatar.getObjectByName('hand_'+side)!.position.length()-.004
    return {shoulder,reach,center:new T.Vector3(),side:side==='l'?1:-1}
  }
  const arms=[limit('r'),limit('l')]
  return (s:ClashPose,gap:number)=>{
    // In the frame of the rear grip the reachable set is the intersection
    // of the two shoulders' reach spheres. Project before either IK solve.
    for(const arm of arms){
      avatar.worldToLocal(arm.shoulder.getWorldPosition(arm.center))
      wrist.setFromEuler(angle.set(-s.elevation,s.heading,arm.side*1.25))
      arm.center.add(temp.copy(offset).applyQuaternion(wrist))
      if(arm.side===1)arm.center.addScaledVector(axis.set(0,0,1).applyQuaternion(wrist),-gap)
    }
    for(let pass=0;pass<5;pass++){
      let moved=false
      for(const {center,reach} of arms){
        temp.subVectors(s.handle,center)
        if(temp.lengthSq()>reach*reach+1e-8){
          s.handle.copy(center).add(temp.setLength(reach))
          moved=true
        }
      }
      if(!moved)break
    }
  }
}

function stance():ClashPose{
  return {handle:new T.Vector3(),elevation:0,heading:0,weight:1,both:0,
    sample:0,knee:0,twist:0,pitch:0,roll:0,entering:false}
}

function pose(g:Grip,x:number,y:number,z:number,heading:number,elevation:number){
  g.handle.set(x,y,z)
  g.heading=heading
  g.elevation=elevation
}

function copyGrip(out:ClashPose,source:ClashPose){
  out.handle.copy(source.handle)
  out.heading=source.heading;out.elevation=source.elevation
  out.knee=source.knee;out.pitch=source.pitch;out.twist=source.twist
  out.roll=source.roll;out.weight=source.weight
}

// Remember the outgoing pose only once per transition. Repeated samples
// during hit stop always interpolate from the same endpoints.
function blendGrip(out:ClashPose,from:ClashPose,t:number){
  out.handle.lerp(from.handle,t)
  out.heading=lerp(out.heading,from.heading,t)
  out.elevation=lerp(out.elevation,from.elevation,t)
  out.knee=lerp(out.knee,from.knee,t)
  out.pitch=lerp(out.pitch,from.pitch,t)
  out.twist=lerp(out.twist,from.twist,t)
  out.roll=lerp(out.roll,from.roll,t)
  out.weight=lerp(out.weight,from.weight,t)
}

// Sample from attack time rather than integrating frame deltas. A paused hit,
// a recorded echo and a low-frame-rate catch-up share the same hand position.
function envelope(t:number,start:number,peak:number,end:number){
  return smoothstep(t,start,peak)*(1-smoothstep(t,peak,end))
}

// A cut is fastest as it crosses the target. Use a quadratic drive into
// contact and a decelerating arc out, rather than easing to rest twice.
function quickCut(f:Frame,s:ClashPose,pre:number,post:number){
  const third=f.combo===2,back=f.combo===1
  const side=back?1:-1
  const drive=pre*pre
  const follow=1-(1-Math.min(1,post/(third?.41:.39)))**2
  const settle=smoothstep(post,.32,.98)
  const load=envelope(pre,0,.42,1)
  const turn=1-drive-follow
  const leading=side*((1-drive)*.88-follow*.94)
  s.weight=smoothstep(pre,0,third?.62:back?.78:.84)
  // Finish A across the body ready for B. Finish B outside the sword
  // shoulder, rising into the overhead cut. Only C returns fully to idle.
  if(third)s.weight*=1-smoothstep(post,.37,.98)
  s.heading=third?-.46*(1-drive)-.57*follow:
    side*((back?1.16:1.12)*(1-drive)-1.27*follow+.23*settle)
  s.elevation=third?1.36*(1-drive)-.124-.24*follow+.72*settle:
    (back?.34:.24)*turn+(back?.52:.49)*settle+(back?-.037-.18*load:.034)
  // Keep the guard clear of the visor during the cross-body return
  // and the descending overhead stroke.
  const clearance=third?.10*envelope(pre,0,.68,1):back?.16*load:0
  s.handle.set(third?-.44*(1-drive)-.19*follow-.29*envelope(pre,0,.61,1):.34*leading-(back?.26:0)*settle,
    third?.97+.61*(1-drive)-.11*follow+.21*settle:
      .97+.13*turn+(back?.27:.23)*settle,
    .846-.38*(1-drive)-.26*follow-.115*settle+clearance)
  // Shoulder leads the cutting edge. Keep some torsion in the ready
  // pose instead of squaring both shoulders between the first two cuts.
  s.twist=side*(third?.135:.32)*(1-pre-follow+.51*settle)
  s.pitch=-.09*load+(third?.18:.112)*drive+.047*follow-.16*settle
  s.roll=side*(third?.092:.074)*turn
  s.knee=.11*load+(third?.273:.18)*drive+.043*follow-.15*settle
}

// Corrections from the quick-cut grip to the three authored GLB contact
// directions, in avatar-space radians. Fade in and out around that sample.
const clipYaw=[-.173,.347,.003],clipPitch=[-.248,-.262,.048]
function longsword(f:Frame,s:ClashPose){
  if(f.hit)return
  const hit=f.contactAt??impactSeconds[f.combo]
  const pre=clamp(f.age/Math.max(hit,1/HZ),0,1)
  const post=clamp((f.age-hit)/Math.max(f.duration-hit,1/HZ),0,1)
  if(f.art==='quick')return quickCut(f,s,pre,post)
  // Bring the point back around the outside of the right shoulder. Retiring
  // the cross-body grip sooner avoids a fast overhead roll into the idle clip.
  const side=f.combo===0?-1:1
  const enter=smoothstep(pre,0,f.combo===1?.91:.82)
  const returnToGuard=smoothstep(post,f.combo===0?.31:.42,1)
  s.weight=enter*(1-returnToGuard)
  const load=envelope(pre,0,.41,1)
  const arrest=envelope(post,.04,.46,1)
  const recover=smoothstep(post,.3,.84)
  s.heading+=side*(f.combo===1?-.36:-.11)*load
  s.heading=lerp(s.heading,-.88,recover*.76)
  s.elevation+=(f.combo===2?.092:-.093)*arrest
  s.handle.x=lerp(s.handle.x,-.325,recover)
  s.handle.y+=.06*arrest
  s.handle.z+=.08*load
  if(!f.art){
    const align=smoothstep(pre,.12,.69)*(1-smoothstep(post,.036,.43))
    s.heading+=clipYaw[f.combo]*align
    s.elevation+=clipPitch[f.combo]*align
    // Clip B ducks into the return cut. Route the edge under the visor.
    if(f.combo===1)s.elevation-=.192*load
  }
}

export function weaponMotion(avatar:T.Object3D,sword:T.Group,m:Palette,spectral?:(root:T.Group)=>void,
  cuts?:ReturnType<typeof import('./openGameCuts').openGameCuts>){
  const right=avatar.getObjectByName('hand_r')!,left=avatar.getObjectByName('hand_l')!
  const offGrip=leftGrip(avatar),floor=clearance(),align=sharedGrip(avatar,sword.position)
  const cache=new Map<WeaponId,Pair>()
  const supports=new WeakMap<T.Group,()=>number>()
  function bottom(root:T.Group){
    let read=supports.get(root)
    if(!read){read=groundSupport(root);supports.set(root,read)}
    return read()
  }
  let pair:Pair={main:{root:sword,tip:1.69,heel:.192,butt:-.353}}
  cache.set('sword',pair)
  let id:WeaponId='sword',fallback:WeaponId='sword'
  function select(next:WeaponId){
    if(next===id)return
    pair.main.root.removeFromParent()
    pair.off?.root.removeFromParent()
    let entry=cache.get(next)
    if(!entry&&next!=='sword'){
      const main=weaponModel(right,next,m)
      if(next==='spear')main.root.position.z+=backGrip
      spectral?.(main.root)
      entry={main}
      if(next==='twins'){
        entry.off=weaponModel(left,next,m,true)
        spectral?.(entry.off.root)
      }
      cache.set(next,entry)
    }
    pair=entry!
    if(pair.main.root.parent!==right)right.add(pair.main.root)
    if(pair.off&&pair.off.root.parent!==left)left.add(pair.off.root)
    id=next
  }
  const s=stance(),second=stance(),gestureState=gesture()
  const prior=stance(),priorOff=stance(),origin=stance(),originOff=stance()
  let previous:Frame['pose']|undefined,art:Frame['art'],mode:Frame['technique']
  let lastWeapon:WeaponId|undefined,comboIndex=-1,priorAge=-1,transition=0,wasSkill=false
  let releasing=false,releaseOffset=0
  const aim=new T.Quaternion(),carry=new T.Euler(0,0,0,'YXZ')
  let offWeight=0,activeTechnique=false
  function sample(f:Frame,original:ClashPose|undefined){
    select(f.weaponSkill??f.weapon??fallback)
    offWeight=0
    activeTechnique=f.pose==='cast'&&!!f.weaponSkill&&f.technique!==undefined
    const skill=f.pose==='cast'&&!!f.weaponSkill&&!activeTechnique
    const strike=f.pose==='swing'&&(!f.art||f.art==='quick')
    if(id==='sword'&&!skill&&!activeTechnique){
      if(original&&strike&&f.weapon==='sword')longsword(f,original)
      return original
    }
    const guard=f.pose==='guard',running=f.pose==='run'
    const roll=f.pose==='roll'
    const wave=running?Math.sin(f.age*10):0
    const tick=f.age*HZ
    const spec=weapons[id],combo=spec.combo[f.combo]
    const hit=skill?spec.skillHits[0]:f.contactAt!==undefined?f.contactAt*HZ:combo.hit
    const duration=skill?spec.skillTicks:f.duration*HZ||combo.ticks
    const action=skill||strike
    const pre=action?(f.hit?1:clamp(tick/Math.max(1,hit),0,1)):0
    const post=action&&!f.hit?clamp((tick-hit)/Math.max(1,duration-hit),0,1):0
    const heavy=strike&&id==='greatsword'
    const cutting=heavy||strike&&id==='twins'
    const peak=heavy?.43:.53
    // The rising hand slows near the apex, then accelerates down into
    // contact. A heavy blade continues across the body after the hit.
    const fall=clamp((pre-peak)/(1-peak),0,1)
    const load=cutting?smoothstep(pre,0,peak)*(1-fall*fall):envelope(pre,0,peak,1)
    const wind=strike?(id==='twins'?.04:id==='spear'?.18:id==='staff'?.26:.38):.5
    const drive=clamp((pre-wind)/(1-wind),0,1)
    const extend=cutting?drive*drive*(1.65-.65*drive):smoothstep(pre,wind,1)
    const impact=extend*(1-smoothstep(post,heavy?.12:.04,heavy?.72:.65))
    const brake=heavy?.51:.29
    const through=cutting?(1-(1-Math.min(1,post/brake))**2)*(1-smoothstep(post,brake,1)):
      envelope(post,0,.44,1)
    const ready=guard?1:0
    s.knee=s.twist=s.pitch=s.roll=0
    s.weight=1
    s.sample=skill?clamp(tick/duration,0,.99):original?.sample??lerp(.29,.51,pre)+post*.28
    if(id==='twins'){
      // Alternate the leading shoulder. The two finishing cuts cross in
      // separate horizontal planes so the blades never share a grip.
      const dance=skill?smoothstep(tick,0,hit)*(1-smoothstep(tick,spec.skillHits.at(-1)!,duration)):0
      const phase=(tick-hit)*Math.PI/(spec.skillHits[1]-hit)
      const rightHit=skill?dance*(.5+.5*Math.cos(phase)):f.combo===1?0:impact
      const leftHit=skill?dance*(.5-.5*Math.cos(phase)):f.combo===0?0:impact
      const flank=skill?dance*Math.sin(phase):through-.14*load
      const cross=f.combo===2&&!skill
      const front=ready*.29
      pose(s,-.38+.252*rightHit+.18*front,.91+.12*rightHit+.36*ready+.073*wave,.19+.68*rightHit+front,
        -.79+.85*rightHit+.7*flank+.93*ready,.06+.41*ready+.14*flank-.13*rightHit)
      pose(second,.38-.252*leftHit-.18*front,.9+(cross?-.08:.19)*leftHit+.37*ready-.073*wave,.21+.68*leftHit+front,
        .79-.85*leftHit-.7*flank-.93*ready,.06+.41*ready-.16*flank-.06*leftHit)
      if(!skill&&!guard){
        // Let the lead wrist cross the centre before folding back. The
        // waiting hand stays outside the opposite shoulder.
        if(strike&&f.combo===0)second.heading+=.7*through
        if(strike&&f.combo===1)s.heading-=.7*through
        // Keep the trailing blade outside the leading wrist. Fold the elbow
        // between cuts rather than resting on a fully extended sword arm.
        const fold=1-rightHit
        s.handle.x+=.058*fold
        s.handle.y+=.149*fold
        s.handle.z-=.121*fold
        second.handle.z-=.093*rightHit*(1-leftHit)
        second.handle.y+=.073*rightHit*(1-leftHit)
      }
      offWeight=1
      s.twist=.28*(rightHit-leftHit)
      s.knee=.13*(rightHit+leftHit)
      s.pitch=.12*(rightHit+leftHit)
    }else if(id==='greatsword'){
      const overhead=skill||f.combo===2
      const sign=f.combo===1?1:-1
      const sweep=overhead?0:sign*(1.32*load-1.48*through)
      const raise=overhead?load:0
      pose(s,-.23+.2*impact-.12*raise+.17*sweep,.95+.04*wave+.15*ready+.78*raise-(skill?.2:.07)*impact,
        .37+.52*impact+.1*raise+.08*ready,-.5*(1-impact-ready)+sweep,
        1.06+.46*raise-(skill?1.61:1.12)*impact-(heavy?.52:.79)*through-.42*ready)
      if(heavy){
        // The wrists brake before the tip; let the two-handed blade settle
        // with a small counter-pull after the broad follow-through.
        const brake=envelope(post,.49,.77,1)
        s.handle.z-=.089*brake
        s.handle.y-=.068*through
        s.heading+=sign*.126*brake
        s.elevation+=.12*brake
      }
      s.knee=.21*load+.27*impact+.21*through
      s.twist=sweep*.16+.12*impact
      s.pitch=-.19*raise+.23*impact+.08*through
      s.roll=-sweep*.058
      offWeight=1
    }else if(id==='spear'){
      const extend=skill?1.19:1
      pose(s,-.23-.08*load+.19*impact,1.02+.03*wave+.22*ready+(f.combo===1?.1:-.02)*impact,
        .14-.32*load+.62*impact*extend+.17*ready,.38*(1-impact)+.68*ready,
        .37-.41*impact+.13*load-.29*ready)
      if(strike){
        // Pull the shaft back on its axis before letting the tip rise.
        const draw=envelope(post,.08,.53,.89)
        s.handle.z-=.147*draw
        s.heading-=.19*through
        s.elevation-=.135*through
        s.handle.z+=.047*envelope(post,.64,.85,1)
      }
      s.pitch=-.086*load+.29*impact*extend
      s.knee=.2*load+.25*impact
      s.twist=-.18*load+.3*impact
      s.roll=-.092*impact
      offWeight=1
    }else if(id==='staff'){
      const calling=skill?smoothstep(tick,0,hit*.68)*(1-smoothstep(tick,spec.skillHits.at(-1)!,duration)):0
      const pulse=skill?calling*Math.cos((tick-hit)*2*Math.PI/(spec.skillHits[1]-hit)):0
      const bolt=skill?0:impact
      pose(s,-.44+.29*bolt+.19*calling,.91+.033*wave+.34*load+.19*ready+.51*calling-.17*pulse,
        .19+.14*ready+.58*bolt+.1*calling, -.17+.23*bolt+.34*pulse,
        1.33-1.32*bolt-.48*ready-.33*pulse-.32*through)
      if(!skill&&!guard){
        const fold=1-bolt,kick=envelope(post,.015,.22,.55)
        s.handle.x+=.102*fold
        s.handle.y+=.204*fold-.096*load+.087*kick
        s.handle.z-=.123*fold+.174*kick
        s.elevation+=.223*kick-.082*envelope(post,.3,.55,.85)
        s.heading-=.163*kick
      }
      s.knee=.1*load+.14*bolt
      s.pitch=-.1*load+.14*bolt+.085*pulse
      s.twist=-.14*load+.21*bolt
    }else{
      // Longsword signature. Cut vertically through the launch point of
      // the travelling wave, with the edge aligned to the facing vector.
      pose(s,-.31+.26*impact,1.03+.49*load-.11*impact,.22+.65*impact,
        -.68+.69*impact+.9*through,.49+.63*load-.55*impact-.52*through)
      s.knee=.17*load+.22*impact
      s.pitch=-.12*load+.22*impact
      s.twist=-.27*load+.18*impact
    }
    if(activeTechnique){
      perform(f,id,f.technique!,s,second,gestureState)
      return s
    }
    // Preserve the three astral casts and break techniques. The off hand
    // releases its shaft for spell casting and retakes it on recovery.
    if(original&&!strike){
      if(f.invocation&&id!=='twins')offWeight=0
      original.both=0
      return original
    }
    if(f.pose==='stagger')return undefined
    if(id==='sword'&&skill)s.weight=smoothstep(tick,0,6)*(1-smoothstep(post,.53,1))
    if(roll){
      const phase=f.age/(f.duration||.43)
      s.weight=1-smoothstep(phase,0,.25)*(1-smoothstep(phase,.57,.94))
      offWeight*=s.weight
    }
    return s
  }
  function prepare(f:Frame,original:ClashPose|undefined,reset:boolean){
    const target=sample(f,original)
    cuts?.prepare(f,target,second)
    // If the player ends a chain, unwind the carried guard over the first
    // idle frames. Derive each sample from a fixed grip, including pauses.
    if(reset||id!=='sword'||(f.pose!=='idle'&&f.pose!=='run'))releasing=false
    else if(previous==='swing'&&art==='quick'&&comboIndex!==2&&lastWeapon===id){
      copyGrip(origin,prior)
      releaseOffset=0
      releasing=true
    }
    if(releasing){
      // Starting or stopping movement resets pose age, not grip recovery.
      if(previous!=='swing'&&previous!==f.pose)releaseOffset+=priorAge
      previous=f.pose
      priorAge=f.age
      const elapsed=releaseOffset+f.age
      if(elapsed<.21){
        copyGrip(s,origin)
        s.entering=false;s.both=0
        s.weight*=1-smoothstep(elapsed,0,.21)
        return s
      }
      releasing=false
    }
    if(!target||f.pose==='roll'||f.invocation){
      previous=undefined
      transition=0
      return target
    }
    const changed=f.pose!==previous||f.art!==art||f.combo!==comboIndex||mode!==f.technique||
      f.age<priorAge||reset||id!==lastWeapon
    if(changed){
      transition=0
      // The classic sword and heavy attacks already capture their own
      // starting pose. Leave those clips in charge of their handoff.
      if(!reset&&target===s&&previous!==undefined&&id===lastWeapon&&
        (wasSkill||activeTechnique||id!=='sword')){
        copyGrip(origin,prior);copyGrip(originOff,priorOff)
        const until=f.contactAt!==undefined?f.contactAt*HZ:
          f.pose==='swing'?weapons[id].combo[f.combo].hit:8
        const quick=f.pose==='swing'&&(!f.art||f.art==='quick')
        const fraction=quick&&id==='twins'?.53:quick&&id==='spear'?.62:.79
        transition=Math.min(f.chained?4.5:5.5,until*fraction)
      }
    }
    if(transition&&!f.hit&&f.age*HZ<transition){
      const weight=1-smoothstep(f.age*HZ,0,transition)
      blendGrip(s,origin,weight)
      if(pair.off)blendGrip(second,originOff,weight)
    }
    copyGrip(prior,target);copyGrip(priorOff,second)
    previous=f.pose;art=f.art;mode=f.technique;comboIndex=f.combo
    priorAge=f.age;lastWeapon=id;wasSkill=activeTechnique
    return target
  }

  const mount=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2)
  function roll(root:T.Group,side:number,weight:number,grip:Grip){
    aim.identity()
    for(let n=root.parent;n&&n!==avatar;n=n.parent)aim.premultiply(n.quaternion)
    // Blend in avatar space. Interpolating relative to the rolling wrist
    // can flip the shortest quaternion path halfway through recovery.
    carry.set(-lerp(grip.elevation,.065,weight),lerp(grip.heading,(id==='spear'?.33:1.205)*side,weight),1.25*side)
    root.quaternion.setFromEuler(carry).multiply(mount).premultiply(aim.invert())
  }
  const shaft=new T.Vector3()
  function seat(root:T.Group){
    root.position.copy(sword.position).add(shaft.set(0,backGrip,0).applyQuaternion(root.quaternion))
  }
  function finish(f:Frame,grip?:ClashPose){
    if(id==='sword')return
    const {main,off}=pair
    main.root.rotation.set(Math.PI/2,0,0)
    off?.root.rotation.set(Math.PI/2,0,0)
    if(f.pose==='roll'){
      const w=1-(grip?.weight??0)
      roll(main.root,-1,w,s)
      if(off)roll(off.root,1,w,second)
    }
    if(id==='spear')seat(main.root)
    floor(main,id)
    if(id==='spear')seat(main.root)
    if(grip&&offWeight){
      if(!off){
        const distance=spacing(id)-(id==='spear'?backGrip:0)
        avatar.worldToLocal(main.root.localToWorld(second.handle.set(0,distance,0)))
        second.elevation=grip.elevation
        second.heading=grip.heading
      }
      offGrip.drive(second,sword.position,offWeight)
    }
    if(off)floor(off,id)
  }
  return {
    prepare,restore:offGrip.restore,finish,
    get gesture(){return activeTechnique?gestureState:undefined},
    get current(){return pair},
    bottom:()=>Math.min(bottom(pair.main.root),pair.off?bottom(pair.off.root):Infinity),
    align(grip:ClashPose){
      if(offWeight&&(id==='spear'||id==='greatsword'))align(grip,spacing(id))
    },
    setWeapon:(next:WeaponId)=>{fallback=next;select(next)},
    blade:(tip:T.Vector3,heel:T.Vector3)=>edge(pair.main,tip,heel),
    offBlade:(tip:T.Vector3,heel:T.Vector3)=>{
      if(!pair.off)return false
      edge(pair.off,tip,heel)
      return true
    },
    get standard(){return id==='sword'}
  }
}
