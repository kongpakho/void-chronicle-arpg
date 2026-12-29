import type {RigidBody,Collider,Vector} from '@dimforge/rapier3d-compat'
import type {Court} from './courts.ts'
import {addRagdollCourt} from './ragdollCourt.ts'
import type {Rapier,Segment,Launch,RagdollSimulation} from './ragdollTypes.ts'

const tick=1/120
type Link={part:Segment;body:RigidBody;shape:Collider}
const offset=(a:Vector,b:Vector)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})

// A raised guard or a crouch can start two non-neighbouring capsules inside
// each other. Exclude only those pairs instead of disabling self collision.
// Court colliders accept all memberships. Adjacent links are filtered by
// the joints themselves.
function filterCapture(links:Link[]){
  const masks=links.map(()=>0xffff)
  for(let i=0;i<links.length;i++){
    const a=links[i]
    for(let j=0;j<i;j++){
      const b=links[j]
      if(a.part.parent===b.part.name||b.part.parent===a.part.name)continue
      const size=a.part.halfHeight+a.part.radius+b.part.halfHeight+b.part.radius+.002
      if(a.part.center.distanceToSquared(b.part.center)>size*size)continue
      if(!a.shape.contactCollider(b.shape,.002))continue
      masks[i]&=~(1<<(j%16));masks[j]&=~(1<<(i%16))
    }
  }
  links.forEach(({shape},i)=>shape.setCollisionGroups(((1<<(i%16+16))|masks[i])>>>0))
}

// Start with a shared ballistic velocity and rigid rotation about the
// mass centre. A localised blow on the struck bone transfers momentum
// through real joints. Its horizontal mean is removed: combat already
// supplies the body's translation, including wall hits and sliding.
function launchBody(links:Link[],hit:Launch,mass:number){
  let x=0,y=0,z=0
  for(const {part:p} of links){
    x+=p.mass*p.center.x;y+=p.mass*p.center.y;z+=p.mass*p.center.z
  }
  x/=mass;y/=mass;z/=mass
  const target=links.find(l=>l.part.name===hit.hitBone)??links.find(l=>l.part.name==='spine_03')??links[0]
  const a=Math.sin(hit.angle),b=Math.cos(hit.angle)
  const force=Math.min(1.5,Math.max(0,hit.force))
  const spin=(hit.lift>4?2.4:1.38)+force*1.67
  const kick=1.92*force
  const angular={x:b*spin,y:.37*force,z:-a*spin}
  for(const link of links){
    const {part:p,body}=link
    const d=offset(p.center,{x,y,z})
    const local=kick*(Number(target===link)-target.part.mass/mass)
    body.setAngvel(angular,true)
    body.applyImpulse({
      x:p.mass*(angular.y*d.z-angular.z*d.y+a*local),
      y:p.mass*(hit.lift+angular.z*d.x-angular.x*d.z),
      z:p.mass*(angular.x*d.y-angular.y*d.x+b*local),
    },true)
  }
}

// Select by distance to the live capsule surface, not the bind joint.
// Off-centre contacts roll the limb in the direction of the blow. Convert
// the bounded angular kick through the actual world inertia tensor: a
// gauntlet and a massive shoulder must not receive the same torque.
function followUp(links:Link[],mass:number,point:Vector,angle:number,strength:number){
  let target=links[0],nearest=Infinity
  const delta=target.part.center.clone(),axis=delta.clone(),rotation=target.part.rotation.clone()
  for(const link of links){
    const {body,part}=link
    axis.set(0,1,0).applyQuaternion(part.rotation).applyQuaternion(rotation.copy(body.rotation()))
    delta.subVectors(point,body.translation())
    const along=Math.max(-part.halfHeight,Math.min(part.halfHeight,delta.dot(axis)))
    const gap=delta.addScaledVector(axis,-along).length()-part.radius
    if(gap<nearest){target=link;nearest=gap}
  }
  const {body,part}=target
  const dir=axis.set(Math.sin(angle),.12,Math.cos(angle))
  const kick=strength*1.7*Math.min(part.mass,mass*.14)
  // Equal and opposite impulses preserve the ongoing COM trajectory.
  // They change the pose, never the duration or height of the launch.
  for(const link of links){
    const j=kick*(Number(target===link)-link.part.mass/mass)
    link.body.applyImpulse({x:j*dir.x,y:j*dir.y,z:j*dir.z},true)
  }
  delta.subVectors(point,body.translation())
  delta.multiplyScalar(1/Math.max(delta.length(),part.radius)).cross(dir).multiplyScalar(2.3)
  delta.x+=.85*dir.z;delta.z-=.85*dir.x
  const {x,y,z}=delta.multiplyScalar(strength),i=body.effectiveAngularInertia()
  body.applyTorqueImpulse({
    x:i.m11*x+i.m12*y+i.m13*z,
    y:i.m21*x+i.m22*y+i.m23*z,
    z:i.m31*x+i.m32*y+i.m33*z,
  },true)
}

// Each corpse owns its entire solver. R is the caller's already initialised
// module. Capsules use the captured world orientation locally, leaving the
// rigid body's initial rotation at identity. Both joint frames then agree
// on the same hinge axis even when the pose is already flexed.
export function ragdollPhysics(R:Rapier,segments:Segment[],court:Court|null,launch:Launch):RagdollSimulation{
  const world=new R.World({x:0,y:-Math.abs(launch.gravity),z:0})
  const links:Link[]=[],byName=new Map<string,Link>()
  let mass=0
  try{
    world.timestep=tick
    // The hand weighs 0.6 kg and can land under a 19 kg torso. Extra
    // iterations and a small contact margin keep that chain together.
    world.numSolverIterations=12
    world.numInternalPgsIterations=3
    world.integrationParameters.contact_natural_frequency=50
    world.maxCcdSubsteps=2
    addRagdollCourt(R,world,court)
    for(const part of segments){
      const {x,y,z}=part.center
      if(byName.has(part.name)||!(part.mass>0&&part.radius>0&&part.halfHeight>=0))throw Error('Invalid ragdoll segment '+part.name)
      const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z)
        .setLinearDamping(.035).setAngularDamping(1.68).setCcdEnabled(true).setSoftCcdPrediction(.1))
      const shape=world.createCollider(R.ColliderDesc.capsule(part.halfHeight,part.radius)
        .setRotation(part.rotation).setMass(part.mass).setContactSkin(.004)
        .setFriction(.73).setRestitution(.032),body)
      const link={part,body,shape}
      mass+=part.mass
      byName.set(part.name,link);links.push(link)
    }
    if(!links.length)throw Error('Empty ragdoll skeleton')
    filterCapture(links)
    for(const {part,body} of links){
      if(!part.parent)continue
      const parent=byName.get(part.parent)
      if(!parent)throw Error('Missing ragdoll parent '+part.parent)
      const a=offset(part.anchor,parent.part.center),b=offset(part.anchor,part.center)
      const data=part.axis?R.JointData.revolute(a,b,part.axis):R.JointData.spherical(a,b)
      const joint=world.createImpulseJoint(data,parent.body,body,true)
      joint.setContactsEnabled(false)
      const [lo,hi]=part.limits
      if(joint instanceof R.RevoluteImpulseJoint)joint.setLimits(lo,hi)
      else{
        // Rapier 0.19 exposes spherical limits on the underlying typed
        // joint set. RawJointAxis.AngX, AngY, AngZ are 3, 4, 5. Keep the
        // correction inside the solver, never clamp a rendered bone.
        for(const axis of [3,4,5] as const)world.impulseJoints.raw.jointSetLimits(joint.handle,axis,lo,hi)
      }
    }
    launchBody(links,launch,mass)
  }catch(error){
    world.free()
    throw error
  }
  let freed=false,accumulator=0,x0:number|undefined,z0=0,coast=0,impactBudget=1.6
  function guide(dx:number,dz:number){
    // A common change in velocity preserves joint-relative motion. The
    // short coast removes residual speed when combat reaches an obstacle.
    if(Math.hypot(dx,dz)>1e-6)coast=6
    else if(!coast)return
    else coast--
    let vx=0,vz=0
    for(const {body,part} of links){
      const v=body.linvel()
      vx+=v.x*part.mass;vz+=v.z*part.mass
    }
    const k=Math.min(1,15*tick/Math.max(1e-8,Math.hypot(dx,dz)))
    const x=(dx*k/tick-vx/mass)*.78,z=(dz*k/tick-vz/mass)*.78
    for(const {body,part} of links)body.applyImpulse({x:x*part.mass,y:0,z:z*part.mass},true)
  }
  return {
    read(name){
      const body=byName.get(name)?.body
      if(body&&!freed)return {position:body.translation(),rotation:body.rotation()}
    },
    strike(point,angle,force){
      if(freed||impactBudget<=0||force<=0||![point.x,point.y,point.z,angle,force].every(Number.isFinite))return
      const strength=Math.min(force,impactBudget,1)
      impactBudget-=strength
      followUp(links,mass,point,angle,strength)
    },
    step(dt,x,z){
      if(freed||![dt,x,z].every(Number.isFinite)||dt<0)return
      if(x0===undefined){x0=x;z0=z}
      accumulator+=Math.min(dt,.25)
      const n=Math.floor((accumulator+1e-9)/tick)
      if(!n)return
      const dx=(x-x0)/n,dz=(z-z0)/n
      for(let i=0;i<n;i++){
        impactBudget=Math.min(1.6,impactBudget+tick*6)
        guide(dx,dz)
        world.step()
      }
      accumulator-=n*tick;x0=x;z0=z
    },
    dispose(){
      if(freed)return
      freed=true;byName.clear();links.length=0
      world.free()
    },
  }
}
