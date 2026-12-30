import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {Art,basic,batch,mesh,orb,PI,round,tube} from './art'
import {armour,furnace} from './regalia'
import {armament,heroFinish,towerShield} from './armament'
import {brocade,mantle,plume,type DrapeContacts} from './mantle'
import {footwork,rollContacts,shortest,soleHeight,stride,step,type Gait} from './gait'
import {forged} from './metalwork'
import {impactSeconds as impactTime,type Enemy,type Frame,type Species} from './combat'
import {droppedItem,groundSupport,hammerBeat,reaction,type HammerBeat} from './reactions'
import {hurtRig} from './hurtMotion'
import {mocapMotion} from './mocapMotion'
import type {Court} from './courts'
import {ragdollRuntime} from './ragdollRuntime'
import {ragdollHound} from './ragdollHound'
import {shieldGrip} from './ragdollPose'
import {fallMotion} from './fallMotion'
import {fallen} from './tumble'
import {clashHands,clashMotion,type ClashPose} from './clashRig'
import {heroMotion,invocationPose} from './heroMotion'
import {wornKit} from './wornKit'
import type {GearItem} from './gear'
import {weaponMotion} from './weaponMotion'
import {openGameCuts} from './openGameCuts'
import type {WeaponId} from './weapons'
import {finery,type EvolutionLook} from './evolutionLook'

export type Role = Species | 'hero' | 'echo'
// The split echo needs its own mixer, bones and cloth, but wears the same
// armour. Keep the extra stage slot out of the model viewer's role list.
export type ActorSlot = Role | 'twin'
export type Response = 'damage' | 'execute' | 'sync' | 'swap' | 'riposte'
export type Actor = {
  root:T.Group
  update:(frame:Frame,t:number,dt:number,enemy?:Enemy,court?:Court|null,defeat?:number,angle?:number)=>void
  resetPhysics?:()=>void
  react?:(kind:Response,angle?:number,damage?:number)=>void
  blade?:(tip:T.Vector3,heel:T.Vector3)=>void
  offBlade?:(tip:T.Vector3,heel:T.Vector3)=>boolean
  hammerHead?:(out:T.Vector3)=>T.Vector3
  setSkin?:(id:number,level:number)=>void
  setGear?:(items:GearItem[])=>void
  setWeapon?:(id:WeaponId)=>void
  setFinery?:(look:EvolutionLook)=>void
}

// Only the hero's own surfaces change. Keep the cached plate geometry
// and the cloth simulation intact when switching outfits.
function wardrobe(avatar:T.Object3D,weapon:T.Group,m:ReturnType<typeof armour>){
  const cloak=avatar.getObjectByName('Star mantle') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const hair=avatar.getObjectByName('Horsehair') as T.Mesh
  const tint=hair.geometry.attributes.color as T.BufferAttribute
  const natural=tint.array.slice()
  const upgrade=heroFinish(weapon,m)
  const colors=[
    {cape:0x652b9f,cloth:m.fabric.color.getHex(),steel:m.steel.color.getHex(),
      trim:m.gold.color.getHex(),core:m.glow.color.getHex(),edge:m.edge.color.getHex()},
    {cape:0x115dae,cloth:0x2274be,steel:0x416f9f,trim:0xc6ecff,core:0xb6ffff,edge:0x46faff},
    {cape:0xae1426,cloth:0xdf3031,steel:0x704453,trim:0xffaa56,core:0xff8325,edge:0xff3217},
  ]
  let worn=0,rank=0
  return (id:number,level:number)=>{
    const skin=id===1||id===2?id:0
    const n=T.MathUtils.clamp(Math.floor(level)||0,0,5)
    if(skin===worn&&n===rank)return
    const c=colors[skin]
    if(skin!==worn){
      cloak.material.map=brocade(c.cape)
      m.steel.color.setHex(c.steel)
      m.gold.color.setHex(c.trim)
      m.glow.color.setHex(c.core)
      m.fabric.color.setHex(c.cloth)
      if(!skin)tint.array.set(natural)
      else{
        const base=new T.Color(c.cape),tip=new T.Color(c.core),hairColor=new T.Color()
        for(let i=0;i<tint.count;i++){
          hairColor.lerpColors(base,tip,natural[3*i+2]*.87)
          tint.setXYZ(i,hairColor.r,hairColor.g,hairColor.b)
        }
      }
      tint.needsUpdate=true
    }
    upgrade(c.edge,n)
    worn=skin;rank=n
  }
}

// Frost glass with a brighter rim. The shape, skinning and cloth motion are
// shared with the hero, so the ghost still reads during crossing attacks.
function spectral(avatar:T.Object3D,twin:boolean) {
  const glass=new Map<T.Material,T.MeshPhongMaterial>()
  // Uniforms let both echoes share the same shader program on a split.
  const rim=twin?new T.Vector3(.28,1.86,.98):new T.Vector3(.4,1.56,2)
  const limit=twin?new T.Vector3(.75,2.95,1.93):new T.Vector3(.78,2.6,3.3)
  avatar.traverse(n=>{
    if(!(n instanceof T.Mesh))return
    const source=n.material
    if(n.parent?.parent?.name==='hand_r'&&!n.userData.weaponFinish)n.userData.weaponFinish=source.name
    if(!glass.has(source)){
      const bright=['edge','glow','gold','silver'].includes(source.name)
      const mat=new T.MeshPhongMaterial({
        color:twin?(bright?0xafffd3:0x12c594):(bright?0xabfdff:0x268dda),
        emissive:twin?(bright?0x24ae78:0x064a30):(bright?0x2897b5:0x073654),
        shininess:44,transparent:true,depthWrite:true,opacity:bright?.68:twin?.28:.37,
        side:source.side,forceSinglePass:true,
        map:source.alphaTest?source.map:null, alphaTest:source.alphaTest?.05:0
      })
      mat.onBeforeCompile=shader=>{
        shader.uniforms.echoRim={value:rim}
        shader.uniforms.echoLimit={value:limit}
        shader.fragmentShader='uniform vec3 echoRim, echoLimit;\n'+shader.fragmentShader.replace('#include <map_fragment>',[
          '#ifdef USE_MAP',
          'vec4 pattern = texture2D(map, vMapUv);',
          'diffuseColor.a *= pattern.a;',
          'diffuseColor.rgb += pattern.g * vec3(.46, .68, .72);',
          '#endif'
        ].join('\n')).replace('#include <opaque_fragment>',[
          'float edgeLight = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0);',
          'outgoingLight = echoLimit * (1. - exp(-outgoingLight / echoLimit)) + echoRim * edgeLight;',
          'diffuseColor.a = min(1., diffuseColor.a + edgeLight * .52);',
          '#include <opaque_fragment>'
        ].join('\n'))
      }
      glass.set(source,mat)
    }
    n.material=glass.get(source)!
    n.renderOrder=3
    n.castShadow=false
  })
}

const swordClips=['Sword_Regular_A','Sword_Regular_B','Sword_Regular_C']
// Normalised contact times sampled from the source rig. The hands cross the
// attack plane at different points in each clip, independent of their duration.
const bladeImpact=[.588,.484,.35]

function animate(avatar:T.Object3D,clips:T.AnimationClip[],role:Role) {
  const mixer=new T.AnimationMixer(avatar)
  const layers=clips.map(c=>({name:c.name,action:mixer.clipAction(c),duration:c.duration,start:0,weight:0}))
  const shield=role==='warden',boss=role==='astron'
  const ranged=role==='archer'||role==='oracle'
  const idle=shield||boss?'Idle_Shield_Loop':'Sword_Idle'
  // The source guard carries a shield. The Forgelord's free hand should
  // hang below the furnace, with the elbow clear of the chest shutters.
  const restLayer=layers.find(l=>l.name===idle)!
  const upper=avatar.getObjectByName('upperarm_l')!,forearm=avatar.getObjectByName('lowerarm_l')!
  const arm=upper.quaternion.clone(),elbow=forearm.quaternion.clone()
  let previous='',age=-1,blend=0,elapsed=0,locomotion=0,initial=0
  return (f:Frame,g:Gait,dt:number,reset:boolean,stance?:ClashPose,braced=false)=>{
    // The deep lean in B and C can bring the helmet through a returning
    // grip during a quick cancel. Use A's footwork beneath the same
    // independent wrist, elbow and torso curves for those attacks.
    const quick=f.weapon==='sword'&&f.art==='quick'
    const clip=braced?idle:f.pose==='swing'?swordClips[quick?0:f.art==='charge'?2:f.combo]:
      f.pose==='roll'?'Roll':f.pose==='run'?'Jog_Fwd_Loop':
      f.pose==='strike'?(shield?'Shield_OneShot':ranged?'Spell_Simple_Shoot':'Sword_Attack'):
      f.pose==='guard'?'Sword_Block':f.pose==='stagger'?'Hit_Chest':
      f.pose==='cast'&&f.invocation!=='blade'&&(!f.weaponSkill||f.weaponSkill==='staff')?'Spell_Simple_Shoot':idle
    if(reset||previous!==clip||f.age<age){
      // A new action can interrupt an existing fade. Start at the current
      // mixture, rather than briefly restoring the interrupted clip to 100%.
      for(const layer of layers)layer.start=layer.weight
      initial=locomotion
      blend=reset?0:stance?(f.art==='charge'?.142:f.art==='smash'?.105:.077):f.pose==='roll'||f.pose==='stagger'?.044:
        f.pose==='guard'?.063:f.pose==='idle'?.154:f.pose==='run'?.117:.076
      previous=clip;elapsed=0
    }
    age=f.age;elapsed=stance?Math.min(f.age,elapsed+dt):elapsed+dt
    const mix=blend&&!f.hit?T.MathUtils.smoothstep(elapsed,0,blend):1
    locomotion=T.MathUtils.lerp(initial,f.pose==='run'?1:0,mix)
    const jog=g.span>0?.26+.74*g.pace:0
    let pos=Math.min(.991,f.age/Math.max(.001,f.duration))
    if(stance)pos=stance.sample
    else if(f.pose==='swing'){
      const hit=Math.max(.001,f.contactAt??impactTime[f.combo]),frame=bladeImpact[f.combo],end=f.combo===2?.6:.976
      // Pin the contact sample. The return cut draws back further before
      // accelerating, and the heavy third stroke dwells at full extension.
      const u=Math.min(1,f.age/hit),v=T.MathUtils.clamp((f.age-hit)/(f.duration-hit),0,1)
      const wind=f.combo===2?.48:f.combo===1?.26:.11
      const recover=f.combo===2?-.28:f.combo===1?.127:.23
      pos=f.hit?frame:f.age<hit?frame*(u+wind*u*(1-u)*(1-2*u)):
        T.MathUtils.lerp(frame,end,v+recover*v*(1-v))
      if(f.combo===2)pos+=.102*T.MathUtils.smoothstep(f.age,.43,f.duration)
    }else if(f.pose==='stagger')pos=Math.min(.41,f.age*2.4)
    else if(f.pose==='guard')pos=Math.min(.53,pos*1.62)
    else if(f.pose==='strike'&&!shield&&!ranged)pos=.326+pos*.64
    const contact=f.contactAt??impactTime[f.combo]
    const recover=quick&&f.pose==='swing'&&!f.hit
      ?T.MathUtils.smoothstep(f.age-contact,(f.duration-contact)*.31,(f.duration-contact)*.88):0
    for(const layer of layers){
      const {action,name,duration}=layer
      const target=f.pose==='run'?(name===clip?jog:name===idle?1-jog:0):
        recover?(name===clip?1-recover:name===idle?recover:0):Number(name===clip)
      layer.weight=T.MathUtils.lerp(layer.start,target,mix)
      if(!layer.weight){
        if(action.isScheduled())action.stop()
        continue
      }
      if(!action.isScheduled()){action.play();action.paused=true}
      action.weight=layer.weight
      // Align the source rig's lowest hip at phase .10 with mid-stance.
      if(name==='Jog_Fwd_Loop')action.time=duration*((1.1+g.phase-g.support*.5)%1)
      else if(name===idle&&target)action.time=f.age%duration
      else if(name===clip)action.time=duration*pos
    }
    if(boss){upper.quaternion.copy(arm);forearm.quaternion.copy(elbow)}
    mixer.update(0)
    if(boss){
      arm.copy(upper.quaternion);elbow.copy(forearm.quaternion)
      const open=restLayer.weight
      upper.rotateX(-.64*open).rotateZ(-.352*open)
      forearm.rotateX(-.36*open).rotateZ(.103*open)
    }
    return locomotion
  }
}

// Rotate about the grip, preserving the authored reach. Express world up in
// the weapon's frame so the same contact works under pitch, recoil and yaw.
function groundWeapon(weapon:T.Group,hammer:boolean){
  const axis=new T.Vector3()
  // Support of the hammer's bevelled billet, caps and raised stars, or
  // the sword tip and both swept wings of the guard, relative to the grip.
  const support=hammer?
    (x:number,y:number,z:number)=>1.18*y-Math.max(
      .53*Math.abs(x)+.266*Math.abs(y)+.194*Math.abs(z),
      .57*Math.abs(x)+.225*Math.abs(y)+.187*Math.abs(z),
      .246*Math.abs(x)+.251*Math.abs(y)+.279*Math.abs(z)):
    (x:number,y:number,z:number)=>Math.min(1.69*y,.342*y-.388*Math.abs(x)-.045*Math.abs(z))
  return (clearance=0)=>{
    weapon.updateWorldMatrix(true,false)
    const e=weapon.matrixWorld.elements,x=e[1],y=e[5],z=e[9],height=e[13]
    const radial=Math.hypot(x,z),size=Math.hypot(radial,y)
    const limit=.026+clearance
    if(height+support(x,y,z)>=limit||radial<1e-6)return
    const current=Math.atan2(y,radial)
    let lo=current,hi=PI/2
    for(let i=0;i<11;i++){
      const middle=(lo+hi)/2,r=size*Math.cos(middle)/radial
      if(height+support(x*r,size*Math.sin(middle),z*r)<limit)lo=middle
      else hi=middle
    }
    weapon.rotateOnAxis(axis.set(z,0,-x).divideScalar(radial),hi-current)
  }
}

function orientHammer(weapon:T.Group,avatar:T.Object3D) {
  const hand=new T.Quaternion(),dir=new T.Vector3(),up=new T.Vector3(0,1,0)
  return ({lift,slam}:HammerBeat)=>{
    dir.set(-.84+.436*lift+.688*slam,.16+1.18*lift-1.193*slam,.45-.699*lift+.052*slam).normalize()
    hand.identity()
    for(let bone=weapon.parent;bone&&bone!==avatar;bone=bone.parent)hand.premultiply(bone.quaternion)
    weapon.quaternion.setFromUnitVectors(up,dir).premultiply(hand.invert())
  }
}

type Stage=(avatar:T.Object3D,weapon:T.Group,role:Role)=> {
  restore():void
  clearance?(f:Frame,floor:(value:number)=>void,warning:number):void
  pose(f:Frame,enemy:Enemy|undefined,beat:HammerBeat|undefined,dt:number,reset:boolean):void
  fabric?:DrapeContacts
  inertia:number
}

export function warrior(art:Art,halo:T.Texture,slot:Exclude<ActorSlot,'hound'>,stage?:Stage):Actor {
  const role=slot==='twin'?'echo':slot
  const ally=role==='hero'||role==='echo',ghost=role==='echo'
  const boss=role==='astron',shield=role==='warden'
  const src=art.models.knight,avatar=clone(src.scene),root=new T.Group()
  const size=boss?2.25:shield?1.33:ally?1.13:1.01
  avatar.scale.set(size*(boss?1.27:1),size,size)
  root.add(avatar)
  const m=armour(art,avatar,role)
  const archer=role==='archer'
  const weapon=armament(avatar.getObjectByName(archer?'hand_l':'hand_r')!,role,m)
  const staff=role==='oracle',pole=staff||role==='lancer'
  const grip=new T.Quaternion(),aim=new T.Quaternion(),angle=new T.Euler(-.08,.1,-.29)
  const wall=shield?towerShield(root,m):null
  const hammer=boss?orientHammer(weapon,avatar):null
  const effort=boss?hammerBeat():null
  const floorWeapon=ally||boss?groundWeapon(weapon,boss):null
  const rollFloor=ally?rollContacts(avatar):null
  const rest=weapon.quaternion.clone()
  const carry=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-.9,.14,.41).normalize())
  const core=boss?furnace(avatar.getObjectByName('spine_03')!,m,halo):null
  const layer=stage?.(avatar,weapon,role)
  const cloak=mantle(avatar,art,ally?0x652b9f:role==='oracle'?0x156357:0x8c182b,size,layer?.inertia,layer?.fabric)
  const crest=ally||shield?plume(avatar.getObjectByName('Head')!,shield):null
  if(ghost)spectral(avatar,slot==='twin')
  const sample=animate(avatar,src.animations,role)
  const capture=mocapMotion(avatar,art.mocap)
  const motionArt=ally?clashMotion():null
  const channel=ally?invocationPose():null
  const torso=ally?heroMotion(avatar,art.mocap?.clips.strike,!!art.strikes):null
  const kit=role==='hero'?wornKit(avatar,halo):null
  const decor=ally?finery(halo,ghost):null
  function setFinery(look:EvolutionLook){
    decor?.setFinery(look)
    kit?.setFinery(look)
  }
  const plates:(()=>number)[]=[]
  function setGear(items:GearItem[]){
    kit!.setGear(items)
    plates.length=0
    if(items.length)avatar.traverse(node=>{
      if(node instanceof T.Group&&node.name.startsWith('Worn '))plates.push(groundSupport(node))
    })
  }
  const hands=ally?clashHands(avatar,weapon):null
  const cuts=ally&&art.strikes?openGameCuts(avatar,art.strikes):undefined
  const arms=ally?weaponMotion(avatar,weapon,m,ghost?model=>spectral(model,slot==='twin'):undefined,cuts):null
  const gait=stride(size)
  const legs=footwork(avatar)
  const temp=new T.Vector3()
  const feet=['ball_l','ball_r','foot_l','foot_r'].map(k=>avatar.getObjectByName(k)!)
  const reactToHit=ally?null:reaction(root,size)
  const hurt=ally?null:hurtRig(avatar)
  const fall=ally?null:fallMotion(root,avatar)
  const contact=groundSupport(avatar,weapon)
  const release=ally?null:droppedItem(weapon)
  const shieldFloor=wall?droppedItem(wall,true):null
  const dynamics=!ghost&&art.rapier?ragdollRuntime(avatar,art.rapier):undefined
  const shieldMount=dynamics&&wall?shieldGrip(root,avatar,wall):undefined
  function resetPhysics(){
    if(layer){layer.restore();blink=true}
    if(dynamics){dynamics.reset();blink=true}
  }
  const gripPosition=weapon.position.clone()
  const collapse:Frame={x:0,z:0,yaw:0,pose:'stagger',age:0,duration:0,combo:0,hit:false}
  let last=-1,impact=0,pulse=0,gilt=0,height=.06,prevDead=0,deflection=0,blink=false
  let inputYaw=NaN,solvedYaw=0
  let incoming:number|undefined
  function react(kind:Response,angle?:number,damage?:number){
    if(kind==='damage'){
      impact=damage===undefined?1:T.MathUtils.clamp(.69+damage/46,.78,1.26)
      incoming=angle
    }
    else if(kind==='swap')blink=true
    else if(kind==='riposte')gilt=1
    else pulse=kind==='execute'?1:.48
  }
  function update(f:Frame,t:number,dt:number,enemy?:Enemy,court:Court|null=null,defeat?:number,angleOfBlow?:number){
    layer?.restore()
    const dead=enemy?.dead||0
    const tumble=enemy&&fallen(enemy)?enemy.tumble:undefined
    root.visible=dead<(dynamics?1.35:boss?.81:.708)
    if(!root.visible){if(dynamics?.active)resetPhysics();return}
    const reset=blink||!!f.warp&&defeat===undefined||last<0||t-last>.28||prevDead>dead||
      Math.hypot(f.x-root.position.x,f.z-root.position.z)>1.67
    // Sample the previous *displayed* pose before the mixer restores
    // temporary IK and recoil. Each actor owns its simulation only in flight.
    dynamics?.begin({court,enemy,defeat,angle:angleOfBlow,reset,dt,x:f.x,z:f.z})
    const physical=dynamics?.active
    if(reset){impact=0;pulse=0;gilt=0;height=.06;deflection=0}
    last=t;prevDead=dead;blink=false
    const flash=Math.min(1,(enemy?.flash||0)/.13)*(1-T.MathUtils.smoothstep(dead,0,.152))
    impact=Math.max(flash,impact*Math.exp(-dt*14))
    pulse*=Math.exp(-dt*7)
    gilt*=Math.exp(-dt*6)
    // Most of the response is carried by the upper spine. Tilting the
    // whole body here would slide the planted foot on every hit.
    const recoil=ally?.023*impact+.012*pulse:0
    const yawDelta=shortest(f.yaw-root.rotation.y)
    const locked=reset||dt===0||dead>0||!!tumble||f.pose==='roll'||f.hit||!!enemy?.warning
    const rate=f.pose==='swing'?45:f.pose==='guard'?39:24
    // Keep the damped heading at pause. A previewer can still deliberately
    // turn a frozen character by supplying a different requested yaw.
    const yaw=dt===0&&!reset&&f.yaw===inputYaw?solvedYaw:
      locked?f.yaw:f.yaw-yawDelta*Math.exp(-dt*rate)
    inputYaw=f.yaw;solvedYaw=yaw
    const motion=gait(f,yaw,dt,reset,enemy?.speed??5.05)
    const response=enemy?reactToHit?.(enemy,yaw,dt,reset):undefined
    if(physical){
      root.position.set(f.x,.028,f.z)
      root.rotation.set(0,yaw,0,'YXZ')
    }else if(!response){
      root.position.set(f.x,.028,f.z)
      root.rotation.set(-recoil,yaw,recoil*.26,'YXZ')
    }
    const beat=effort?.(f,enemy)
    const impactClip=f.weapon==='sword'&&f.art==='quick'?0:f.combo
    const original=channel?.(f)??motionArt?.(f,bladeImpact[impactClip])
    const hold=arms?.prepare(f,original,reset)
    const stance=f.pose==='swing'||f.pose==='cast'?hold:undefined
    arms?.restore()
    hands?.restore(f,reset)
    cuts?.restore()
    fall?.restore()
    hurt?.restore()
    torso?.restore()
    legs.restore()
    capture?.restore()
    collapse.age=dead
    // Long shafts and paired grips need a planted base.
    const braced=arms&&!arms.standard&&f.pose==='swing'&&(!f.art||f.art==='quick')
    const running=sample(dead?collapse:f,motion,dt,reset,stance,!!braced)
    capture?.apply(dead?collapse:f,motion,running)
    if(!dead && f.pose!=='roll'&&(dt>0||reset)){
      if(running<1){
        // Offset the rig only. Combat and recorded positions stay untouched.
        let low=Infinity
        for(const foot of feet)low=Math.min(low,foot.getWorldPosition(temp).y)
        const target=T.MathUtils.clamp(avatar.position.y+.055*size-low,-.058*size,.156*size)
        height=reset?target:T.MathUtils.damp(height,target,26,dt)
      }
      if(running>0){
        const bob=-Math.cos(4*PI*(motion.phase-motion.support*.5))
        const rise=(.017+motion.pace*.036)*Math.min(1,motion.span)
        const pelvis=.806+bob*rise
        height=T.MathUtils.lerp(height,size*(pelvis-legs.hipHeight())-root.position.y,running)
      }
    }else if(dead||f.pose==='roll')height=T.MathUtils.damp(height,.062,20,dt)
    avatar.position.y=height
    legs.adjust(dead?collapse:f,motion,dead||f.pose==='roll'?0:running,(height+root.position.y)/size,response,beat,stance)
    torso?.apply(f,motion,dt,reset,impact,pulse,arms?.gesture,
      f.weapon&&incoming!==undefined?incoming-yaw:undefined)
    cuts?.apply()
    if(response)hurt?.(response.hurt)
    if(!dead&&(running<1||recoil>.001||response?.forward||response?.side||response?.broken||f.pose==='roll'||f.pose==='swing')){
      const back=rollFloor&&f.pose==='roll'?rollFloor():Infinity
      const floor=Math.min(soleHeight(feet[0]),soleHeight(feet[1]),back)
      const lower=stance?.235*stance.weight:.415*(response?.broken??0)
      avatar.position.y+=Math.max(-size*lower,.0028*size-floor)/Math.cos(recoil)
    }
    const prone=!physical&&tumble&&fall&&enemy?fall.pose(tumble,yaw,enemy):0
    const interrupted=physical||tumble?undefined:fall?.interrupted(enemy,reset)
    if(wall){
      deflection=T.MathUtils.damp(deflection,enemy?.stun||enemy?.broken?1:0,14,dt)
      const shock=impact*(enemy?.resolveMax?1.74:1)
      wall.rotation.set(1.16*deflection-.14*shock-(response?.hurt.shield??0),0,-.36*deflection)
      wall.position.set(.25,1.05-.61*deflection+.018*Math.sin(t*3.2),.57-.093*shock)
    }
    if(archer||pole){
      // Strip the sword clip's wrist roll while keeping its hand position.
      // The staff tips forward into the cast. A lance follows the attack lane.
      if(pole){
        const charge=enemy?.warning?1-enemy.warning.time/enemy.warning.full:0
        const release=f.pose==='strike'?1-T.MathUtils.smoothstep(f.age,0,f.duration||.48):0
        const lean=staff?Math.max(T.MathUtils.smoothstep(charge,.71,1),release):Math.max(charge,release)
        const rest=staff?(f.pose==='run'?.39:.18):1.02
        const pitch=T.MathUtils.lerp(rest,staff?1.16:1.63,lean)
        angle.set(reset?pitch:T.MathUtils.damp(angle.x,pitch,24,dt),0,staff?.22:.11)
      }
      grip.identity()
      for(let bone=weapon.parent;bone&&bone!==avatar;bone=bone.parent)grip.premultiply(bone.quaternion)
      weapon.quaternion.copy(grip).invert().multiply(aim.setFromEuler(angle))
    }
    if(shield)weapon.quaternion.copy(rest)
    if(hammer&&core&&beat){
      hammer(beat)
      // Seal the exposed core as its weight takes the Forgelord down.
      core(dead>.12?1:enemy?.phase??1,!dead&&(!!enemy?.stun||!!enemy?.broken),t,dt,reset)
      if(dead)m.edge.color.multiplyScalar(1-T.MathUtils.smoothstep(dead,.12,.64))
    }
    if(ally){
      weapon.quaternion.copy(rest)
      if(hold){
        capture?.carry(f,motion,hold)
        arms?.align(hold)
        hands?.drive(hold)
      }
      if(f.pose==='roll'&&arms?.standard){
        // Carry the sword outside the shoulder through the forward tumble.
        const phase=f.age/(f.duration||.43)
        const hold=T.MathUtils.smoothstep(phase,0,.25)*(1-T.MathUtils.smoothstep(phase,.57,.94))
        grip.identity()
        for(let bone=weapon.parent;bone&&bone!==avatar;bone=bone.parent)grip.premultiply(bone.quaternion)
        weapon.quaternion.slerp(grip.invert().multiply(carry),hold)
      }
    }
    weapon.position.copy(gripPosition)
    if(physical)shieldMount?.capture()
    const simulated=dynamics?.apply()
    if(simulated){
      shieldMount?.apply()
      // Capsule contact already supplies altitude. Only correct visible
      // armour sinking below the paving, never snap a falling body down.
      root.position.y+=Math.max(0,.004-contact())
    }else if(tumble)root.position.y+=.006+tumble.height-contact()
    else if(dead||interrupted!==undefined)root.position.y+=.008-contact()
    // In a deep lunge or a break the lower knee plate can land before
    // the soles. Keep its actual support point above the paving too.
    else if(stance||response?.broken)root.position.y+=Math.max(0,.004-contact())
    if(!dead){
      if(layer&&!simulated&&!tumble)layer.pose(f,enemy,beat,dt,reset)
      // Keep the mallet above the floor until the warning has expired.
      const clearance=enemy?.warning?.time??0
      const liftLimit=.71*T.MathUtils.smoothstep(clearance,0,.082)
      if(!simulated&&!tumble&&layer?.clearance&&floorWeapon&&(!arms||arms.standard))layer.clearance(f,floorWeapon,liftLimit)
      else if(!arms||arms.standard)floorWeapon?.(liftLimit)
      else arms.finish(f,hold)
      // A weapon or fitted plate can become the support during a tuck.
      // Keep attack contacts identical on the unarmoured echo skeleton.
      if(arms&&(!arms.standard||plates.length)&&f.pose==='roll'){
        let low=arms.bottom()
        for(const support of plates)low=Math.min(low,support())
        root.position.y+=Math.max(0,.003-low)
      }
    }
    if(simulated){
      const loose=dead?T.MathUtils.smoothstep(dead,.17,.66):0
      shieldFloor?.(loose,0,!dead)
      release?.(loose,0,!dead)
    }else if(tumble){
      shieldFloor?.(prone,tumble.height,true)
      release?.(prone,tumble.height,true)
    }else if(response){
      root.position.y+=interrupted??response.air
      shieldFloor?.(response.fall,interrupted)
      release?.(response.fall,interrupted)
    }
    const lift=running*(.32+.68*motion.pace)
    crest?.(t,lift,motion.turn,f.pose==='roll'||!!dead||!!tumble,reset,dt,f)
    if(layer?.fabric)layer.fabric.defer(()=>cloak(f,t,dt,reset,yaw,lift,motion.turn))
    else cloak(f,t,dt,reset,yaw,lift,motion.turn)
    kit?.update(f,t,dt)
    if(arms&&decor){
      decor.update(arms.current.main.root,arms.current.off?.root,f,t,dt)
      if(arms.gesture)gilt=Math.max(gilt,arms.gesture.glint)
    }
    m.steel.emissive.setRGB(.31*impact+.09*pulse,.062*impact+.41*pulse,.029*impact+.53*pulse)
    m.gold.emissive.setRGB(.29*pulse+1.86*gilt,.14*pulse+.91*gilt,.031*pulse+.19*gilt)
  }
  if(arms){
    const {blade,offBlade,setWeapon}=arms
    const actor={root,update,react,blade,offBlade,setWeapon,setFinery,resetPhysics}
    return role==='hero'?{...actor,setSkin:wardrobe(avatar,weapon,m),setGear}:actor
  }
  if(boss)return {root,update,react,resetPhysics,hammerHead:out=>weapon.localToWorld(out.set(0,1.18,0))}
  return {root,update,react,resetPhysics}
}

// The hound's skeleton is built here. Reuse the three rigid pieces across
// all four legs so elbows, hocks and paws can move independently in three draws.
function houndLegs(root:T.Group,bone:T.Material){
  const upper=.289,lower=.382
  function part(build:(p:T.Group)=>void){
    const p=new T.Group()
    build(p);batch(p)
    const piece=p.children[0] as T.Mesh
    const instances=new T.InstancedMesh(piece.geometry,bone,4)
    instances.instanceMatrix.setUsage(T.DynamicDrawUsage)
    instances.castShadow=instances.receiveShadow=true
    instances.frustumCulled=false
    root.add(instances)
    return instances
  }
  const thigh=part(p=>{
    tube(p,bone,[[0,0,0],[0,-upper*.55,.015],[0,-upper,0]],.031,7)
    mesh(p,new T.OctahedronGeometry(.055),bone,0,-upper,0)
  })
  const shin=part(p=>{
    tube(p,bone,[[0,0,0],[0,-lower*.38,-.059],[0,-lower,0]],.026,8)
    mesh(p,new T.OctahedronGeometry(.039),bone,0,-lower*.38,-.059)
  })
  const paw=part(p=>{
    mesh(p,new T.DodecahedronGeometry(.063),bone,0,0,.028).scale.set(1,.74,1.38)
    for(let j=-1;j<2;j++)round(p,bone,j*.04,-.022,.11,.021,.001,.115,5).rotation.x=-1.12
  })
  const rightAxis=new T.Vector3(1,0,0)
  const matrix=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3(1,1,1)
  const down=new T.Vector3(0,-1,0),axis=new T.Vector3(),bend=new T.Vector3()
  const joint=new T.Vector3(),hip=new T.Vector3(),toe=new T.Vector3()
  function align(mesh:T.InstancedMesh,i:number,from:T.Vector3,to:T.Vector3){
    scale.y=from.distanceTo(to)/(mesh===thigh?upper:lower)
    rotation.setFromUnitVectors(down,axis.subVectors(to,from).normalize())
    mesh.setMatrixAt(i,matrix.compose(from,rotation,scale))
  }
  function sample(body:T.Group,g:Gait,run:number,lunge:number){
    for(let i=0;i<4;i++){
      const front=i<2,side=i%2?1:-1
      // A diagonal trot with a short delay between the shoulder and opposite hip.
      const {travel,lift,swing}=step(g,(i===0||i===3?0:.5)+(front?0:.042))
      hip.set(side*.149,.592,front?.314:-.324).applyQuaternion(body.quaternion).add(body.position)
      toe.set(side*.155+travel*g.side*run,.051+.139*lift*run,
        (front?.334:-.316)+travel*g.forward*run+(front?.24:-.03)*lunge)
      if(front)toe.y+=.099*lunge
      axis.subVectors(toe,hip)
      const distance=axis.length()
      axis.normalize()
      const along=(upper*upper+distance*distance-lower*lower)/(2*distance)
      const height=Math.sqrt(Math.max(0,upper*upper-along*along))
      bend.set(0,-axis.z,axis.y).normalize()
      joint.copy(hip).addScaledVector(axis,along).addScaledVector(bend,front?height:-height)
      align(thigh,i,hip,joint)
      align(shin,i,joint,toe)
      rotation.setFromAxisAngle(rightAxis,run*lift*(.5-swing)*1.12-(front?.41*lunge:0))
      scale.y=1
      paw.setMatrixAt(i,matrix.compose(toe,rotation,scale))
    }
    thigh.instanceMatrix.needsUpdate=shin.instanceMatrix.needsUpdate=paw.instanceMatrix.needsUpdate=true
  }
  return {sample,thigh,shin,paw,upper,lower}
}

function hound(art:Art):Actor {
  const root=new T.Group(),body=new T.Group(),head=new T.Group()
  const jaw=new T.Group(),tail=new T.Group()
  root.add(body)
  body.add(head,tail)
  head.add(jaw)
  jaw.position.set(0,-.036,.012)
  tail.position.set(0,.629,-.34)
  head.position.set(0,.678,.419)
  const bone=art.surface('rock',0xe4cc9c,.09,.88)
  bone.normalScale.setScalar(.25)
  bone.aoMapIntensity=.35
  bone.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',[
      'vec3 pores = texture2D(map, vMapUv).rgb;',
      'float wear = smoothstep(.018, .36, dot(pores,vec3(.25,.6,.15)));',
      'diffuseColor.rgb *= mix(vec3(.41,.32,.27),vec3(.93,.89,.81),wear);'
    ].join('\n'))
  }
  const dark=forged(0x393341,.54,.58),brass=forged(0xe6a45d,.48,.64)
  const eyes=basic(0xff3909)
  eyes.color.multiplyScalar(2)
  // An exposed rib cage narrows at the haunches. Leave gaps between the ribs
  // so the ground shows through when the hound turns broadside.
  for(let i=0;i<7;i++){
    const u=i/6, z=.33-u*.648, width=.16+Math.sin(PI*u)*.043-.041*u
    for(const side of [-1,1]){
      const w=side*width
      tube(body,bone,[[0,.766,z],[w*.81,.709,z-.026],[w,.546,z-.054],
        [w*.79,.4+u*.072,z-.018],[w*.22,.34+u*.114,z+.018]],.019,8)
    }
    const vertebra=mesh(body,new T.DodecahedronGeometry(.07),bone,0,.766,z)
    vertebra.scale.set(1.04,.92,1.11)
    vertebra.rotation.x=-.33
    const barb=mesh(body,new T.OctahedronGeometry(.09),i===0||i===6?brass:dark,0,.828,z)
    barb.scale.set(.43,1.47-u*.35,.45)
    barb.rotation.x=-.54
  }
  tube(body,dark,[[0,.564,-.43],[0,.729,-.202],[0,.743,.202],[0,.668,.482]],.042)
  for(const z of [.32,.38]){
    const collar=mesh(body,new T.TorusGeometry(.152,.024,6,18),brass,0,.656,z)
    collar.scale.x=.89;collar.rotation.x=-.11
  }
  tube(tail,bone,[[0,0,0],[0,.002,-.152],[.057,-.196,-.394],[.107,-.137,-.637]],.031).castShadow=true
  for(const side of [-1,1]){
    for(const i of [-1,1]){
      const blade=mesh(body,new T.OctahedronGeometry(.128),bone,side*.14,.596,i*.308)
      blade.scale.set(.43,1.53,.89)
      blade.rotation.x=.44*i
      const plate=mesh(body,new T.IcosahedronGeometry(.12),dark,side*.175,.61,i*.303)
      plate.scale.set(.47,1.08,.94)
      const rivet=mesh(body,new T.OctahedronGeometry(.058),brass,side*.224,.627,i*.311)
      rivet.scale.set(.4,1.28,.89)
      const ember=mesh(body,new T.OctahedronGeometry(.024),eyes,side*.245,.628,i*.311)
      ember.scale.y=1.35
    }
    // Recessed eye sockets, swept horns and exposed canine teeth.
    const horn=round(head,bone,.127*side,.169,-.059,.002,.064,.319,6)
    horn.rotation.set(-.7,0,-side*.39)
    const ridge=mesh(head,new T.OctahedronGeometry(.126),bone,side*.086,.066,.111)
    ridge.scale.set(.58,.64,1.28);ridge.rotation.z=side*.27
    orb(head,dark,side*.111,.002,.161,.052,.049,.063)
    orb(head,eyes,side*.136,.001,.204,.024,.021,.032)
    tube(head,brass,[[side*.152,.019,.104],[side*.134,.053,.18],[side*.038,.035,.239]],.012,6)
    tube(jaw,bone,[[side*.136,0,0],[side*.127,-.053,.097],[side*.055,-.073,.273]],.031,7)
    for(let i=0;i<3;i++){
      round(head,bone,side*.074,-.113,.239+.037*i,.021,0,i===1?.141:.067,5)
    }
  }
  const crest=mesh(head,new T.OctahedronGeometry(.065),brass,0,.107,.151)
  crest.scale.set(.68,.48,1.36)
  crest.rotation.x=.65
  const mark=mesh(head,new T.OctahedronGeometry(.032),eyes,0,.13,.17)
  mark.rotation.x=.65
  mark.scale.set(.71,.81,1.42)
  const skull=mesh(head,new T.DodecahedronGeometry(.172),bone,0,.012,.046)
  skull.scale.set(.91,.837,1.04)
  const nose=round(head,bone,0,-.048,.23,.071,.125,.234,6)
  nose.rotation.x=PI/2+.14
  mesh(head,new T.OctahedronGeometry(.069),dark,0,-.068,.35)
  batch(body,true)
  batch(head,true)
  batch(jaw,true)
  const gait=stride(1,true),legs=houndLegs(root,bone)
  const reactToHit=reaction(root,1),contact=groundSupport(root)
  const fall=fallMotion(root)
  const dynamics=art.rapier?ragdollRuntime(root,art.rapier,()=>ragdollHound(root,body,head,tail,legs)):undefined
  let run=0,last=-1,previousDead=0
  function resetPhysics(){
    if(dynamics){dynamics.reset();last=-1;previousDead=0}
  }
  return {root,resetPhysics,update(f,t,dt,m,court=null){
    const dead=m?.dead||0
    const tumble=m&&fallen(m)?m.tumble:undefined
    root.visible=dead<(dynamics?1.35:.669)
    if(!root.visible){if(dynamics?.active)resetPhysics();return}
    const reset=last<0||t-last>.28||previousDead>dead||Math.hypot(f.x-root.position.x,f.z-root.position.z)>1.67
    dynamics?.begin({court,enemy:m,reset,dt,x:f.x,z:f.z})
    last=t;previousDead=dead
    const response=m?reactToHit(m,f.yaw,dt,reset):undefined
    if(!response||dynamics?.active){root.position.set(f.x,0,f.z);root.rotation.set(0,f.yaw,0,'YXZ')}
    const g=gait(f,f.yaw,dt,reset,m?.speed??2.6)
    const active=f.pose==='run'&&!dead?1:0
    run=reset?active:T.MathUtils.damp(run,active,25,dt)
    const phase=2*PI*(g.phase-g.support*.5)
    const beat=Math.sin(phase)*run
    const wind=m?.warning?1-m.warning.time/m.warning.full:0
    const strike=f.pose==='strike'?1-T.MathUtils.smoothstep(f.age,0,.39):0
    const lunge=Math.max(strike,T.MathUtils.smoothstep(wind,.75,1))
    const crouch=T.MathUtils.smoothstep(wind,0,.41)*(1-lunge)
    const forward=response?.forward??0,side=response?.side??0,bend=response?.bend??0
    const breath=Math.sin(t*4)
    body.position.set(.014*beat+.046*side,(1-run)*breath*.011-run*Math.cos(phase*2)*.022-.11*crouch-bend,
      lunge*.159-.059*crouch+.043*forward)
    body.rotation.set(beat*.044+.079*crouch-.057*lunge+.09*forward,-.28*g.turn+.049*beat,.047*beat-.118*side)
    head.rotation.set(.08+.044*breath-.078*beat+.16*crouch-.29*lunge+.26*forward,
      .069*Math.sin(t*3.2)+.48*g.turn+.33*side,-.079*beat-.153*side)
    if(response){
      head.rotation.x+=response.hurt.nod
      head.rotation.y+=response.hurt.turn
      head.rotation.z+=response.hurt.roll
    }
    jaw.rotation.x=.077+.059*breath+.52*crouch+.16*lunge+.628*bend
    tail.rotation.set(.14*breath+.24*beat-.32*crouch,.21*Math.sin(t*3.6)-.34*beat-.86*g.turn-.28*side,0)
    legs.sample(body,g,run,lunge)
    if(dynamics?.apply()){
      root.position.y+=Math.max(0,.004-contact())
    }else if(tumble&&m){
      fall.pose(tumble,f.yaw,m)
      root.position.y+=.006+tumble.height-contact()
    }else{
      const interrupted=fall.interrupted(m,reset)
      if(response&&(dead||forward||side||response.air||interrupted!==undefined))
        root.position.y+=.006+(interrupted??response.air)-contact()
    }
    bone.emissive.setHex(m?.flash&&dead<.115?0xf35613:0x000000)
    eyes.color.setHex(0xff3909).multiplyScalar(2*(1-T.MathUtils.smoothstep(dead,.08,.413)))
  }}
}
export function actor(art:Art,halo:T.Texture,slot:ActorSlot,stage?:Stage){
  return slot==='hound'?hound(art):warrior(art,halo,slot,stage)
}
