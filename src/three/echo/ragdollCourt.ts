import type {World} from '@dimforge/rapier3d-compat'
import {originalBounds,type Court} from './courts.ts'
import {curb} from './fragments.ts'

// Standalone colliders are fixed. They belong to the ragdoll world only.
export function addRagdollCourt(R:typeof import('@dimforge/rapier3d-compat').default,world:World,court:Court|null):void{
  // Court dimensions constrain the actor's centre. The visible lip sits
  // another curb width out, measured perpendicular to each of the eight faces.
  const {x,z}=court??originalBounds
  const width=x+curb,depth=z+curb,thickness=1
  const box=(a:number,b:number,c:number)=>R.ColliderDesc.cuboid(a,b,c).setFriction(.48)
  world.createCollider(box(width+thickness,.5,depth+thickness).setTranslation(0,-.5,0).setFriction(.83))
  for(const sx of [-1,1]){
    world.createCollider(box(thickness,3,depth+thickness).setTranslation(sx*(width+thickness),2.5,0))
    world.createCollider(box(width+thickness,3,thickness).setTranslation(0,2.5,sx*(depth+thickness)))
    if(!court?.cut)continue
    // Local +Z faces out. Extend the ends behind both axial walls so there
    // are no gaps for small hand and foot colliders at the joins.
    const offset=(curb+thickness)*Math.SQRT1_2-court.cut/2
    for(const sz of [-1,1]){
      const halfYaw=Math.atan2(sx,sz)/2
      world.createCollider(box(court.cut*Math.SQRT1_2+thickness,3,thickness)
        .setRotation({x:0,y:Math.sin(halfYaw),z:0,w:Math.cos(halfYaw)})
        .setTranslation(sx*(x+offset),2.5,sz*(z+offset)))
    }
  }
  // Match the cover footprint and cap. Floor markings and vents stay passable.
  if(court)for(const b of court.blocks){
    world.createCollider(R.ColliderDesc.cylinder(.625,b.r).setTranslation(b.x,.625,b.z).setFriction(.48))
  }
}
