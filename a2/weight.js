import * as T from 'three'
import {clearance} from './clearance.js'
import {footwork} from './footwork.js'
import {leg,soleHeight} from '../src/three/echo/gait.ts'
import {arm} from '../src/three/echo/clashRig.ts'
import {smooth} from './stroke.mjs'
import {hero,echo as shade,boss as king,accents} from './keyframes.mjs'
import {sampleKeys,bladeClip,bladeFrame,hammerClip,hammerFrame} from './sample.mjs'

const {clamp,damp}=T.MathUtils
const up=new T.Vector3(0,1,0)

// A presentation layer on top of the authored clip and existing weapon motion.
// Restore every affected joint before the mixer samples its next pose.
export function staging(actions,cloth){
  let pairTick=-1
  const shoulder=new T.Vector3(),elbow=new T.Vector3()
  let flank=0,brace=0,enemy,entry=null,entryTick=Infinity
  function sample(g,dt){
    enemy=g.enemies[0]
    if(!g.time){entry=null;entryTick=Infinity}
    if(g.events.some(e=>e.kind==='swap')){entry='swap';entryTick=0}
    else if(g.events.some(e=>e.kind==='echo')){entry='summon';entryTick=0}
    else entryTick+=dt*60
    const a=g.hero,b=g.echo
    const ax=a.x-enemy.x,az=a.z-enemy.z
    const bx=b?b.x-enemy.x:0,bz=b?b.z-enemy.z:0
    const da=Math.hypot(ax,az),db=Math.hypot(bx,bz)
    const split=b&&da<3.85&&db<3.85&&(ax*bx+az*bz)<-.48*da*db
    // Match the live tape, including hit-stop. Never force an interaction
    // if the echo was swapped away or the boss is already attacking.
    const paired=split&&!a.warp&&!b.warp&&!enemy.warning&&!enemy.broken&&
      bladeClip(b,true)===shade.cleave&&(bladeClip(a)===hero.dawn||pairTick>=0&&b.age>=.38)
    pairTick=paired&&g.time?bladeFrame(b,shade.cleave):-1
    if(!g.time||!b||a.warp||b.warp)flank=0
    if(b)flank=damp(flank,split?1:0,split?37:12,dt)
    if(!g.time)brace=0
    brace=damp(brace,Math.max(flank,enemy.flash>0?.61:0),26,dt)
  }

  function mount(avatar,weapon,role){
    const boss=role==='astron',echo=role==='echo'
    const hips=avatar.getObjectByName('pelvis'),spine=avatar.getObjectByName('spine_01')
    const chest=avatar.getObjectByName('spine_03'),head=avatar.getObjectByName('Head')
    const legs=[leg(avatar,1),leg(avatar,-1)]
    const toes=['ball_l','ball_r'].map(name=>avatar.getObjectByName(name))
    const basis=new T.Matrix4(),cross=new T.Vector3(),face=new T.Vector3(),inverse=new T.Quaternion()
    const sword=arm(avatar,false),free=arm(avatar,true)
    const bones=[hips,spine,chest,head,weapon,...['thigh','calf','foot','ball'].flatMap(n=>
      ['l','r'].map(s=>avatar.getObjectByName(n+'_'+s)))]
    const guard=avatar.getObjectByName('upperarm_l'),forearm=avatar.getObjectByName('lowerarm_l')
    const action=actions?.bind(avatar,weapon,boss?'boss':role)
    const steps=action?.plans||action?.singleSword&&action.steps?footwork(avatar,toes,action.steps,boss):null
    if(action)for(const {node} of action.links)if(!bones.includes(node))bones.push(node)
    const saved=bones.map(node=>({node,q:new T.Quaternion(),p:new T.Vector3()}))
    const center=new T.Vector3(),facing=new T.Quaternion(),axis=new T.Vector3(),parent=new T.Quaternion()
    const hand=new T.Vector3(),counter=new T.Vector3(),direction=new T.Vector3(),rotation=new T.Quaternion()
    const foot={x:0,z:0,turn:0,pitch:.536,curl:0,lift:0}
    const rest=new Float64Array(16),row=new Float64Array(16),small=new Float64Array(6)
    let applied=false,load=0,maul=null,recoil=Infinity,lastFlash=0
    const arms=['upperarm_l','lowerarm_l','hand_l','upperarm_r','lowerarm_r','hand_r']
      .map(n=>avatar.getObjectByName(n))
    const carryBones=action?.plans?['clavicle_r','clavicle_l','spine_02','neck_01'].map(n=>avatar.getObjectByName(n)):[]
    const links=[spine,chest,head,...arms,...carryBones].map(node=>({
      node,base:node.quaternion.clone(),prior:node.quaternion.clone(),start:node.quaternion.clone()
    }))
    const solo=clip=>action?.singleSword&&(clip===hero.cut||clip===hero.return||clip===hero.finish)
    const priorAxis=new T.Vector3(),nextAxis=new T.Vector3(),limited=new T.Vector3()
    const origin=new T.Vector3(),desired=new T.Vector3(),carry=new T.Quaternion()
    const original=new T.Quaternion()
    const priorCenter=new T.Vector3(),displacement=new T.Vector3()
    let lastX=0,lastZ=0,vx=0,vz=0,bank=0,drive=0
    let supported=false
    let linked=false,signature=null,bridge=0,duration=0
    function pose(f,m,beat,dt,reset){
      for(const item of links)item.base.copy(item.node.quaternion)
      original.copy(weapon.quaternion)
      apply(f,m,beat,dt,reset)
      // Lean into a change of direction, then rock back on braking. Work
      // above the belt so both the authored contacts and foot locks survive.
      if(reset||f.warp||!signature)vx=vz=bank=drive=0
      else if(dt>0){
        const x=clamp((f.x-lastX)/dt,-7,7),z=clamp((f.z-lastZ)/dt,-7,7)
        const a=avatar.parent.rotation.y,c=Math.cos(a),s=Math.sin(a)
        const dx=x-vx,dz=z-vz
        const running=f.pose==='run',free=running||f.pose==='idle'
        const gain=boss?.74:echo?1.22:1
        drive=damp(drive,free?gain*clamp(((dx*s+dz*c)*.05+(x*s+z*c)*.016),-.13,.16):0,free?12:29,dt)
        bank=damp(bank,free?gain*clamp(((dz*s-dx*c)*.06+(z*s-x*c)*.022),-.19,.19):0,free?15:29,dt)
        vx=damp(vx,x,9,dt);vz=damp(vz,z,9,dt)
      }
      lastX=f.x;lastZ=f.z
      if(applied&&(f.pose==='run'||f.pose==='idle')&&!m?.warning&&!m?.broken){
        spine.rotateX(drive);chest.rotateZ(bank)
        head.rotateZ(-bank*.64);head.rotateX(-drive*.68)
      }
      const blade=boss?null:bladeClip(f,echo)
      const name=blade??maul??f.pose
      const contact=blade&&f.pose!=='guard'&&f.art!=='charge'?(f.contactAt??blade.contact/60):Infinity
      const direct=reset||f.warp||!signature
      if(direct)bridge=duration=0
      else if(name!==signature){
        for(const item of links)item.start.copy(item.prior)
        bridge=0
        const chain=signature===hero.cut&&blade===hero.return||signature===hero.return&&blade===hero.finish
        if(solo(blade))duration=chain?0:.059
        else if(solo(signature)&&!blade&&['run','idle'].includes(f.pose))duration=.12
        else duration=Math.min(contact,f.pose==='roll'?.049:f.pose==='guard'?.043:boss?.105:.072)
      }
      signature=name
      bridge+=dt
      const impact=!!f.hit||Math.abs(f.age-contact)<.001
      const blend=impact?1:duration?smooth(bridge,0,duration):1
      const unwind=blade&&!solo(blade)&&!impact&&!direct&&dt>0&&f.age>contact+.045
      // Carry interrupted joints into the next anticipation. The authored
      // contact frame always wins, including a one-tick interception.
      for(const item of links){
        if(blend<1)item.node.quaternion.slerp(item.start,1-blend)
        if(unwind&&(item.node===arms[3]||item.node===arms[4])){
          const distance=item.prior.angleTo(item.node.quaternion)
          if(distance>dt*36)item.node.quaternion.slerp(item.prior,1-dt*36/distance)
        }
        item.prior.copy(item.node.quaternion)
      }
      // Clip changes can rotate the wrist through the long arc. Limit the
      // free recovery only, in world space so a root pivot is included.
      weapon.getWorldPosition(origin)
      weapon.localToWorld(nextAxis.set(0,1,0)).sub(origin).normalize()
      const angle=priorAxis.angleTo(nextAxis)
      const step=(boss?30:blade&&f.age<contact?59:40)*dt
      if(!direct&&!impact&&angle>step&&dt>0&&(!blade||f.pose==='guard'||f.age>contact+.045||f.art==='charge'||f.age+.035<contact)){
        carry.setFromUnitVectors(priorAxis,nextAxis)
        rotation.identity().slerp(carry,step/angle)
        limited.copy(priorAxis).applyQuaternion(rotation)
        desired.copy(origin).add(limited)
        weapon.parent.worldToLocal(desired).sub(weapon.position).normalize()
        rotation.setFromUnitVectors(axis.copy(up).applyQuaternion(weapon.quaternion),desired)
        weapon.quaternion.premultiply(rotation)
        nextAxis.copy(limited)
      }

      if(boss&&m.broken)pointMaul(-.82-.07*Math.sin(f.age*5),-.48,1)
      if(boss&&pairTick>=0){
        guard.getWorldPosition(shoulder)
        shoulder.lerp(forearm.getWorldPosition(elbow),.72)
      }
      linked=true
    }
    function restore(){
      if(linked){
        steps?.remember()
        // Sample after the previous floor-clearance pass, before the mixer.
        weapon.getWorldPosition(origin)
        weapon.localToWorld(priorAxis.set(0,1,0)).sub(origin).normalize()
        for(const item of links)item.node.quaternion.copy(item.base)
        if(!applied)weapon.quaternion.copy(original)
        linked=false
      }
      if(!applied)return
      sword.restore();free.restore()
      for(const {node,q,p} of saved){node.quaternion.copy(q);node.position.copy(p)}
      applied=false
    }
    function pointMaul(yaw,pitch,spread){
      direction.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
      parent.identity()
      for(let node=weapon.parent;node&&node!==avatar;node=node.parent)parent.premultiply(node.quaternion)
      cross.crossVectors(up,direction).normalize()
      face.crossVectors(cross,direction)
      rotation.setFromRotationMatrix(basis.makeBasis(cross,direction,face)).premultiply(parent.invert())
      weapon.quaternion.slerp(rotation,spread)
    }
    // Gather the upper back before release, then follow the planted leg
    // through the strike. Keep the authored impact and both endpoints exact.
    function accentStroke(clip,tick,amount){
      const t=tick-clip.contact
      const phase=clamp(t/(t<0?clip.contact:clip.end-clip.contact),-1,1)
      const pulse=Math.sin(phase*Math.PI)*amount
      const lean=pulse*(boss?.125:echo?.102:.086)
      spine.rotateX(lean);head.rotateX(-.72*lean)
      chest.rotateZ((clip===hero.return||clip===shade.return||clip===king.hook?-1:1)*pulse*.07)
    }
    function apply(f,m,beat,dt,reset){
      if(reset){load=0;maul=null;recoil=Infinity;lastFlash=0}
      const accent=boss?(m.broken?accents.boss.broken:null):accents[role][f.pose]
      const blade=boss?null:bladeClip(f,echo)
      if(!boss&&!blade)supported=false
      const returning=!boss&&!blade&&steps?.release(f,dt,reset)
      const arrival=!boss&&entry&&entryTick<16?accents[role][entry]:null
      const stride=f.pose==='run'||f.pose==='idle'
      if(!boss&&!blade&&!accent&&!arrival&&!returning&&!stride)return
      for(const {node,q,p} of saved){q.copy(node.quaternion);p.copy(node.position)}
      applied=true
      if(returning)steps.settle(legs,f.pose==='run')
      if(!boss&&!arrival&&!accent&&!blade)return
      const rad=Math.PI/180
      if(accent){
        const duration=boss?.8:f.duration
        const tick=duration>0?f.age/duration*accent.at(-1)[0]:0
        const [,pitch,yaw,roll,chin,tilt]=sampleKeys(accent,tick,small)
        spine.rotateX(rad*pitch)
        chest.rotateY(rad*yaw);chest.rotateZ(rad*roll)
        head.rotateX(rad*chin);weapon.rotateZ(rad*tilt)
        if(boss){
          // Drop the heavy hand outside the helmet during a posture break.
          hand.set(-.64,.71,.44)
          sword.solve({heading:-.82,elevation:-.48},hand,weapon.position,1)
        }
        maul=null
        return
      }
      if(arrival){
        const [,pitch,yaw,roll,chin]=sampleKeys(arrival,entryTick,small)
        spine.rotateX(rad*pitch)
        chest.rotateY(rad*yaw);chest.rotateZ(rad*roll)
        head.rotateX(rad*chin)
        if(!blade)return
      }
      let track=blade,tick=0
      if(boss){
        if(m.warning)maul=hammerClip(m.warning)
        else if(f.pose!=='strike')maul=null
        if(m.flash>lastFlash+.001)recoil=0
        else if(m.flash<=0||m.flash<lastFlash)recoil+=dt*60
        lastFlash=m.flash
        if(maul){track=maul;tick=hammerFrame(f,m.warning,maul)}
        else if(recoil<=king.brace.end){track=king.brace;tick=recoil}
        load=damp(load,f.pose==='run'?.12:1,16,dt)
      }else tick=bladeFrame(f,blade)
      const k=track?sampleKeys(track.rows,tick,row):rest
      // The sword phrase has shared endpoint poses across both joins.
      // Keep them when chaining instead of sampling the idle wrist between cuts.
      const single=solo(blade)
      const mix=single?(blade===hero.cut?smooth(tick,-1.5,2):1):k[1]*.01
      const blend=(base,index)=>base+(k[index]-base)*mix
      const weight=boss?Math.max(load,mix):mix
      const pair=pairTick>=0&&(boss||blade===(echo?shade.cleave:hero.dawn))
      const clock=boss&&pair?pairTick:tick
      const plan=action?.footPlan(track,pair)
      const planted=steps&&(single||plan)
      if(!planted)supported=false
      if(boss&&!plan)steps?.release(f,dt,reset)
      if(weight<=0&&!planted)return
      const active=action?.sample(track,clock,pair)
      const strength=!active?0:boss&&pair?smooth(pairTick,0,8)*(1-smooth(pairTick,18,30)):single?smooth(mix,.28,1):mix
      const open=pair?strength*smooth(pairTick,3,10)*(1-smooth(pairTick,15,23)):0
      const resting=boss?(1-mix)*brace:0
      const airborne=echo?k[14]*.01*(.68+.32*flank):0
      const height=(avatar.position.y+avatar.parent.position.y/avatar.parent.scale.y)/avatar.scale.y
      parent.copy(hips.parent.quaternion)
      center.copy(hips.position).applyQuaternion(parent)
      const level=boss?blend(83-13*brace,2):k[2]
      const drop=clamp(level*.01-height-center.y,-.36,.085)
      center.y+=drop*weight+airborne-open*(boss?.045:echo?0:.046)
      center.z+=boss?blend(-3*brace,3)*.01*weight:k[3]*.01*weight
      if(echo)center.z+=.22*open*smooth(airborne,0,.22)
      const turn=(boss?blend(8*brace,5):k[5])*rad*weight
      center.x+=clamp(turn*.089,-.06,.06)
      hips.position.copy(center).applyQuaternion(inverse.copy(parent).invert())
      // Wind the belt first. Shoulder and head rotation lag by different amounts.
      hips.rotateY(.36*turn+.69*resting*load)
      if(strength){
        if(single){
          center.lerp(axis.copy(action.position).applyQuaternion(parent),strength)
          center.y-=height*strength
        }else if(plan){
          // The echo source already contains its jump. Add only the
          // difference between the live flight and the Blender clearance.
          axis.copy(action.position).applyQuaternion(parent)
          axis.y-=height+(echo?k[14]*.01-airborne:0)
          if(echo)axis.z+=.22*open*smooth(airborne,0,.22)
          const lateral=center.x
          center.lerp(axis,strength*(pair?.38:.78))
          if(!boss)center.x=T.MathUtils.lerp(lateral,axis.x,strength*(pair?.79:1))
        }else center.x+=(action.position.x-center.x)*strength
        hips.position.copy(center).applyQuaternion(inverse.copy(parent).invert())
        action.belt(strength*(single?1:boss&&pair?.55:.8))
      }
      facing.multiplyQuaternions(parent,hips.quaternion)
      if(planted){
        if(!single&&supported&&!reset&&!f.warp&&dt>0){
          displacement.copy(center);displacement.y+=height
          displacement.sub(priorCenter).clampLength(0,(boss?5.9:echo?7.8:6.8)*dt)
          center.copy(priorCenter).add(displacement);center.y-=height
        }
        steps.place(blade,clock,reset||f.warp,center,facing,height,plan,airborne)
        priorCenter.copy(center);priorCenter.y+=height;supported=true
        hips.position.copy(center).applyQuaternion(inverse.copy(parent).invert())
      }
      for(let i=0;i<2;i++){
        const sign=i?-1:1,lead=i===0
        foot.x=sign*(boss?.335+.114*resting+.046*mix:.213+.048*flank)
        foot.z=.01*(boss?blend(lead?27:-19,lead?11:12):k[lead?11:12])
        if(boss)foot.x+=sign*.068*open
        else if(!echo)foot.z+=open*(lead?.065:-.127)
        foot.lift=airborne*(lead?1.05:.84)+(lead?k[13]*.01:0)
        foot.turn=sign*(boss?.36:lead?.085:.34)
        foot.pitch=.536+(!boss&&!lead?clamp(k[3]*.021,0,.43):0)
        if(planted){
          const plant=steps.feet[i]
          foot.x=plant.x;foot.z=plant.z;foot.lift=plant.lift
          foot.pitch=plant.pitch;foot.turn=plant.turn
        }
        const support=planted?1:weight
        legs[i].solve(foot,support,center,facing,height,0,.217)
        if(support>.967){
          const scale=avatar.scale.y*avatar.parent.scale.y
          const correction=(foot.lift*scale+.006-soleHeight(toes[i]))/scale
          foot.lift+=clamp(correction,-.08,.08)
          legs[i].solve(foot,1,center,facing,height,0,.217)
        }
      }
      if(strength&&echo&&airborne>.06)action.flight(strength*smooth(airborne,.06,.29))
      const lean=rad*(boss?blend(5+8*brace,4):k[4])*weight
      spine.rotateX(lean*.79)
      chest.rotateX(lean*.21);chest.rotateY(.64*turn)
      head.rotateX(-lean*.56);head.rotateY(-.48*turn-.25*resting*load)
      if(single){
        // Only soles and floor clearance use IK. Steering the wrist at the
        // opponent would turn the crossing edge back into a thrust.
        action.swing(1)
        accentStroke(blade,tick,1)
        return
      }
      const chamber=plan&&f.art==='charge'
      if(chamber||plan&&!boss&&!pair&&blade!==hero.corona)action.torso(1)
      else if(strength)action.torso(strength*.91)
      // Let the elbow clear the opposite pauldron on cross-body swings.
      // The grip follows the longer outside arc before turning back.
      const outside=track===king.sweep||track===king.hook||track===hero.wheel||track===shade.backswing
      const reach=outside?smooth(k[9],10,47):track===hero.verdict?smooth(tick,8,12)*(1-smooth(tick,23,31)):0
      if(boss){
        const spread=Math.max(mix,Math.min(1,load*(.76+.91*brace)))
        const yaw=blend(-34,9)*rad-.19*open,pitch=blend(-22-11*brace,10)*rad-.21*open
        hand.set(blend(-68,6)*.01,blend(92-24*brace,7)*.01,blend(33,8)*.01+.23*reach)
        sword.solve({heading:yaw,elevation:pitch},hand,weapon.position,spread)
        counter.set(.61,.99-.14*resting+.19*Math.sin(pitch),blend(42,15)*.01)
        free.solve({heading:.24,elevation:-.84},counter,weapon.position,spread*.94)
        pointMaul(yaw,pitch,spread)
      }else{
        const target=avatar.worldToLocal(axis.set(enemy.x,echo?2.29:1.95,enemy.z))
        hand.set(.01*k[6],.01*k[7]+airborne,.01*k[8]+(echo?.22*open:0)+.16*reach)
        // Only the last few degrees home in on the target. Keep the authored arc.
        const focus=1-smooth(Math.abs(k[9])+Math.abs(k[10]),10,68)
        const yaw=clamp(Math.atan2(target.x,target.z),-.35,.35)
        const pitch=clamp(Math.atan2(target.y-hand.y,Math.max(.6,target.z-hand.z)),-.25,.52)
        const hold=open*(1-smooth(Math.abs(tick-blade.contact),3,6))
        const pose={heading:k[9]*rad*(1-.85*hold)+focus*(yaw+.097)+hold*(echo?.21:-.21),
          elevation:k[10]*rad*(1-hold)+focus*pitch-.1*hold}
        // Finish the follow-through on the authored side, outside the
        // breastplate. Blending two wrist rolls in the middle of a swing
        // can otherwise send the blade back through the chest.
        const engage=plan&&blade!==hero.corona?1:weight
        sword.solve(pose,hand,weapon.position,engage,true)
        counter.set(.48+.1*Math.abs(turn),1.07+airborne+.14*Math.sin(k[10]*rad),k[15]*.01)
        free.solve({heading:.86,elevation:-.76},counter,weapon.position,.84*engage)
      }
      if(strength)action.arms(strength*strength,boss?.96:.42+.58*(1-smooth(Math.abs(k[9]),5,55)),open,reach)
      // Carry the solved arms and weapon together to retain elbow clearance.
      if(track&&track.end>track.contact&&track!==king.brace&&f.pose!=='guard')accentStroke(track,clock,strength)
      if(open&&!boss)action.meet(shoulder,open*smooth(pairTick,7,12)*(1-smooth(pairTick,12,16)))
    }
    return {pose,restore,fabric:cloth?.mount(avatar,weapon,role),clearance:clearance(avatar,weapon,boss),inertia:echo?1.18:boss?.62:1}
  }
  return {sample,mount}
}
