import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import {courts,originalBounds} from '../../src/three/echo/courts.ts'
import {curb} from '../../src/three/echo/fragments.ts'
import {addRagdollCourt} from '../../src/three/echo/ragdollCourt.ts'

await R.init()
const radius=.035
let probes=0,deepest=0

// Hit a wall or pillar with a small limb capsule. With the production time
// step its free-flight distance per step exceeds the entire capsule diameter.
function shoot(world,x,z,nx,nz,clearance){
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(x-.48*nx,.4,z-.48*nz).setLinvel(10*nx,0,10*nz)
    .setCcdEnabled(true).setSoftCcdPrediction(.1))
  world.createCollider(R.ColliderDesc.capsule(.08,radius),body)
  let closest=Infinity
  for(let i=0;i<24;i++){
    world.step()
    const p=body.translation()
    closest=Math.min(closest,clearance(p.x,p.z))
  }
  assert.ok(Math.abs(closest-radius)<.005,`surface at (${x},${z}), closest distance ${closest}`)
  deepest=Math.max(deepest,radius-closest)
  probes++
  world.removeRigidBody(body)
}

function drop(world,x,z,level){
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(x,2.1,z).setLinvel(0,-5,0).setCcdEnabled(true).setSoftCcdPrediction(.1))
  world.createCollider(R.ColliderDesc.ball(radius),body)
  for(let i=0;i<120;i++){
    world.step()
    assert.ok(body.translation().y>=level+radius-.005,'sank through floor or cover')
  }
  assert.ok(Math.abs(body.translation().y-level-radius)<.003,'did not settle at the surface')
  world.removeRigidBody(body)
}

for(const court of [null,...courts,{x:4,z:3,cut:0,blocks:[],pads:[]}]){
  const world=new R.World({x:0,y:0,z:0})
  try{
    world.timestep=1/120
    world.numSolverIterations=8
    world.numInternalPgsIterations=2
    world.maxCcdSubsteps=2
    const before=structuredClone(court)
    addRagdollCourt(R,world,court)
    assert.equal(world.bodies.len(),0)
    assert.equal(world.colliders.len(),5+(court?.cut?4:0)+(court?.blocks.length??0))
    assert.deepEqual(court,before)
    const {x,z}=court??originalBounds
    const cut=court?.cut??0
    const wall=(px,pz)=>Math.min(x+curb-Math.abs(px),z+curb-Math.abs(pz),
      cut?curb+(x+z-cut-Math.abs(px)-Math.abs(pz))*Math.SQRT1_2:Infinity)
    for(const sx of [-1,1]){
      shoot(world,sx*(x+curb),0,sx,0,wall)
      shoot(world,0,sx*(z+curb),0,sx,wall)
      for(const sz of [-1,1]){
        // The diagonal midpoint (or a rectangular corner) and both joins.
        const d=cut?curb*Math.SQRT1_2-cut/2:curb
        shoot(world,sx*(x+d),sz*(z+d),sx*Math.SQRT1_2,sz*Math.SQRT1_2,wall)
        if(!cut)continue
        const e=curb*(Math.SQRT2-1)-cut,a=Math.cos(Math.PI/8),b=Math.sin(Math.PI/8)
        shoot(world,sx*(x+curb),sz*(z+e),sx*a,sz*b,wall)
        shoot(world,sx*(x+e),sz*(z+curb),sx*b,sz*a,wall)
      }
    }
    for(const p of court?.blocks??[]){
      const pillar=(px,pz)=>Math.hypot(px-p.x,pz-p.z)-p.r
      shoot(world,p.x-p.r,p.z,1,0,pillar)
      shoot(world,p.x,p.z+p.r,0,-1,pillar)
    }
    world.gravity={x:0,y:-9.81,z:0}
    drop(world,0,0,0)
    for(const p of court?.pads??[])drop(world,p.x,p.z,0)
    for(const p of court?.blocks??[])drop(world,p.x,p.z,1.25)
  }finally{
    world.free()
  }
}
console.log(`Rapier court: ${probes} impacts at 10 m/s, max penetration ${(deepest*1000).toFixed(2)} mm`)
