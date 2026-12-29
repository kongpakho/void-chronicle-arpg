import * as T from 'three'
import type {Enemy,Frame} from './combat'
import {cutYaw} from './impact.ts'
import {hurtAt,hurtPose,recoilScale} from './hurtMotion.ts'

const {smoothstep,clamp}=T.MathUtils
const pulse=(t:number,from:number,to:number)=>
  t<=from||t>=to?0:Math.sin(Math.PI*smoothstep(t,from,to))

// Wind up over the shoulder, pause at the top, then drive the head down.
// Keep it planted for the first part of the strike before lifting it again.
export function hammerBeat(){
  const beat={lift:0,slam:0,brace:0}
  return (f:Frame,enemy?:Enemy)=>{
    const wind=enemy?.warning
    const charge=wind?1-wind.time/wind.full:0
    const drive=smoothstep(charge,.755,1)**1.44
    beat.lift=smoothstep(charge,.066,.62)*(1-drive)
    beat.slam=wind?drive:f.pose==='strike'?1-smoothstep(f.age,.086,.47):0
    beat.brace=pulse(charge,0,.58)*.64+beat.slam
    return beat
  }
}
export type HammerBeat=ReturnType<ReturnType<typeof hammerBeat>>

// The impact direction stays in world space as the target turns. Only
// rendered transforms are displaced, never the simulation or its hit boxes.
export function reaction(root:T.Group,size:number){
  const axis=new T.Vector3(),tilt=new T.Quaternion()
  const body={side:0,forward:0,bend:0,air:0,fall:0,broken:0,hurt:hurtPose()}
  let age=1,flash=0
  return (m:Enemy,yaw:number,dt:number,reset:boolean)=>{
    const boss=m.kind==='astron',dog=m.kind==='hound',trial=!!m.resolveMax
    const force=clamp(m.impactForce||0,0,1)
    const weapon=m.impactBlocked?undefined:m.impactWeapon
    const angle=cutYaw(m.impactYaw||0,weapon,m.impactCombo),delta=angle-yaw
    const lateral=Math.sin(delta),forward=Math.cos(delta)
    const dead=m.dead
    if(reset){age=1;flash=0;body.broken=0}
    // The live fall controller already owns position and pose during a
    // launch. It must not receive a second displacement or a stale flinch.
    const phase=m.tumble?.phase
    if(m.hp>0&&!m.broken&&(phase==='air'||phase==='down'||phase==='rise')){
      age=1;flash=0
      body.side=body.forward=body.bend=body.air=body.fall=body.broken=0
      hurtAt(body.hurt,m,yaw,size,age,lateral,forward,0)
      root.position.set(m.x,dog?0:.028,m.z)
      root.rotation.set(0,yaw,0,'YXZ')
      return body
    }
    // Flash freezes in hit stop. Continue the recovery only after it ends.
    if(dead)age=dead
    else if(m.flash>0)age=.13-m.flash
    else if(flash>0)age=.13
    else age+=dt
    flash=m.flash
    // Only weapon-enabled duels record a contact height. Preserve the
    // original clip and recoil amplitude on classic and legacy recordings.
    const local=m.impactHeight!==undefined
    const scale=local?recoilScale(m):1
    hurtAt(body.hurt,m,yaw,size,age,lateral,forward,local?scale:0)
    // A frontal strike absorbed by a shield has low damage force even
    // when it is the blow that shatters the guard.
    const guard=trial&&m.kind==='warden'&&(m.impactWeapon?m.impactBlocked:force>0&&force<.25)
    const push=guard?(m.broken?.94:.33):force
    const heavy=smoothstep(push,.48,.96)
    // The split-second hit pose must read even through hit stop. Return
    // past neutral on a heavy strike, then leave the broken target folded.
    const broken=trial&&!dead?smoothstep(m.broken??0,0,.174):0
    body.broken=reset?broken:T.MathUtils.damp(body.broken,broken,broken?23:16,dt)
    if(body.broken<.0001)body.broken=0
    const load=scale*(boss?.46:m.kind==='warden'?.81:1)*(trial?(boss?1.92:1.39):1)
    const onset=trial?.69+.31*smoothstep(age,0,.034):.38+.62*smoothstep(age,0,.046)
    // Alternate the fast cuts without stacking the previous recoil. A thrust
    // slides the victim back, while a heavy blade compresses the upper body.
    const rapid=weapon==='twins',pierced=weapon==='spear',crushed=weapon==='greatsword'
    const yieldTime=rapid?.137+.055*heavy:.178+.17*heavy+(crushed?.048:0)
    const returnStroke=trial&&!dead&&!rapid?.133*heavy*pulse(age,.16,.4):0
    const kick=(onset*(1-smoothstep(age,.049,yieldTime))-returnStroke)*push*load
    const brace=pulse(age,.05,yieldTime+.092)*heavy*load
    const settle=boss?.554:dog?.355:.425
    const fall=smoothstep(dead,boss?.063:0,settle)
    const landing=clamp((dead-settle)/.156,0,1)
    const arc=4*landing*(1-landing)
    const leap=clamp(dead/settle,0,1)
    // A spell lifts light targets briefly. Feet on a pierced or grounded
    // target stay near the floor even on a powerful third hit.
    const lift=weapon==='staff'?(.085+.12*push)*pulse(age,.008,.274):
      heavy*(trial?.164:.094)*pulse(age,.022,.212)*(pierced?.13:crushed?.41:1)
    const air=boss?0:dead?(.084+heavy*.29)*4*leap*(1-leap)+.059*arc:lift*(1-body.broken)*scale
    body.side=lateral*kick
    body.forward=forward*kick
    const buckle=crushed&&!dead?(m.impactSkill?.29:.19)*push*pulse(age,0,.29)*(1-body.broken):0
    body.bend=.111*brace+.132*fall+(dog?.137:.876)*body.broken+buckle*scale+body.hurt.knee
    body.air=air
    body.fall=fall
    // Tilt around the horizontal axis perpendicular to the incoming blow.
    // A grounded boss buckles first, while lighter targets are lifted.
    const lean=kick*(dog?.17:.107)+fall*(boss?1.39:1.52)-.047*arc
    const drift=(dog?.46:boss?.07:.19)*kick*(pierced?1.31:weapon==='staff'?.56:1)+(.27+heavy*.27)*fall
    const pivot=drift-(dog?.47:.57)*size*Math.sin(fall*1.52)
    root.position.set(m.x+pivot*Math.sin(angle),dog?0:.028,m.z+pivot*Math.cos(angle))
    root.rotation.set(0,yaw,0,'YXZ')
    if(dog&&dead){
      // A quadruped pitches under the blow, then rolls onto its ribs. A
      // straight hit should never leave the hound balanced on its muzzle.
      root.rotateX(forward*(.17*kick+.56*Math.sin(Math.PI*fall)))
      root.rotateZ((lateral<0?1:-1)*(1.52*fall-.047*arc)-.17*lateral*kick)
    }else if(lean)root.quaternion.multiply(tilt.setFromAxisAngle(axis.set(forward,0,-lateral),lean))
    return body
  }
}
export type Reaction=ReturnType<ReturnType<typeof reaction>>

// Once a body has toppled the feet no longer determine contact. Evaluate
// only the height row of each bone transform, once per skeleton. The source
// mesh and attached rigid armour share the GLB's identity bind matrix.
export function groundSupport(root:T.Object3D,ignore?:T.Object3D){
  const rigid:T.Mesh[]=[],skin:T.SkinnedMesh[]=[]
  function collect(node:T.Object3D){
    if(node===ignore||node.name==='Star mantle'||node.name==='Horsehair')return
    if(node instanceof T.SkinnedMesh)skin.push(node)
    else if(node instanceof T.Mesh)rigid.push(node)
    for(const child of node.children)collect(child)
  }
  collect(root)
  const skeleton=skin[0]?.skeleton
  const rows=new Float32Array((skeleton?.bones.length??0)*4)
  const transform=new T.Matrix4()
  return ()=>{
    root.updateWorldMatrix(true,true)
    let low=Infinity
    if(skeleton){
      for(let i=0;i<skeleton.bones.length;i++){
        const e=transform.multiplyMatrices(skeleton.bones[i].matrixWorld,skeleton.boneInverses[i]).elements
        rows[4*i]=e[1];rows[4*i+1]=e[5];rows[4*i+2]=e[9];rows[4*i+3]=e[13]
      }
      for(const mesh of skin){
        const {position,skinIndex,skinWeight}=mesh.geometry.attributes
        const p=position.array,ids=skinIndex.array,weights=skinWeight.array
        const scale=skinWeight.normalized?1/255:1
        for(let j=0,k=0;j<p.length;j+=3,k+=4){
          let y=0
          for(let n=k;n<k+4;n++){
            if(!weights[n])continue
            const r=ids[n]*4
            y+=weights[n]*(p[j]*rows[r]+p[j+1]*rows[r+1]+p[j+2]*rows[r+2]+rows[r+3])
          }
          low=Math.min(low,y*scale)
        }
      }
    }
    for(const mesh of rigid){
      if(!mesh.visible)continue
      const p=mesh.geometry.attributes.position.array
      const instanced=mesh instanceof T.InstancedMesh
      for(let i=0;i<(instanced?mesh.count:1);i++){
        if(instanced){
          mesh.getMatrixAt(i,transform)
          transform.premultiply(mesh.matrixWorld)
        }
        const e=(instanced?transform:mesh.matrixWorld).elements
        for(let j=0;j<p.length;j+=3)low=Math.min(low,p[j]*e[1]+p[j+1]*e[5]+p[j+2]*e[9]+e[13])
      }
    }
    return low
  }
}

// A defeated enemy releases its grip as it lands. Move only the weapon
// along world up so a long pole or a shield cannot prop up the whole body.
export function droppedItem(item:T.Object3D,shield=false){
  const height=groundSupport(item)
  const local=new T.Vector3(),matrix=new T.Matrix3()
  const normal=new T.Vector3(),axis=new T.Vector3(),front=new T.Vector3(0,0,1)
  const tilt=new T.Quaternion(),start=new T.Quaternion()
  return (fall:number,airborne=0,attached=false)=>{
    const loose=smoothstep(fall,.28,.935)
    if(loose){
      item.updateWorldMatrix(true,false)
      const e=item.matrixWorld.elements
      normal.set(e[1],e[5],e[9]).normalize()
      if(shield){
        // Settle the shield on its broad face rather than its narrow rim.
        if(normal.z<0)normal.negate()
        tilt.setFromUnitVectors(front,normal)
        item.quaternion.multiply(start.identity().slerp(tilt,loose))
      }else{
        // The long axis of each weapon is local Y. Project it into the
        // horizontal plane in the same space as its scaled parent.
        const radial=Math.hypot(normal.x,normal.z)
        if(radial>.00001)axis.set(normal.z,0,-normal.x).divideScalar(radial)
        else axis.set(1,0,0)
        item.rotateOnAxis(axis,-Math.atan2(normal.y,radial)*loose)
      }
    }
    const offset=.012+airborne-height()
    if(offset<=0&&!fall)return
    const move=offset>0?offset:attached?0:offset*loose
    local.set(0,move,0).applyMatrix3(matrix.setFromMatrix4(item.parent!.matrixWorld).invert())
    item.position.add(local)
  }
}
