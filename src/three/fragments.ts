import type Rapier from '@dimforge/rapier3d-compat'
import {Batch, tau} from './batch'
import {mulberry32} from '../game/rng.js'

// Simulate secondary motion independently so a slower GPU never alters damage or loot.
let modulePromise:Promise<typeof Rapier> | undefined
export async function fractureWorld() {
  const R = await (modulePromise ??= import('@dimforge/rapier3d-compat').then(async ({default:R})=>{
    await R.init()
    return R
  }))
  const rand=mulberry32(729)
  let world:Rapier.World
  const pieces:{body:Rapier.RigidBody;color:string;size:number;life:number}[]=[]
  function reset(){
    world?.free()
    world = new R.World({x:0,y:-57,z:0})
    world.createCollider(R.ColliderDesc.cuboid(65,.5,65).setTranslation(50,-.5,50))
    pieces.length=0
  }
  reset()
  return {
    reset,
    free:()=>world.free(),
    burst(x:number,z:number,color:string,n=9){
      for(let i=0;i<n && pieces.length<68;i++){
        const a=rand()*tau,size=.34+rand()*.64,v=5+rand()*14
        const body=world.createRigidBody(R.RigidBodyDesc.dynamic()
          .setTranslation(x+Math.cos(a)*2,2+rand()*4,z+Math.sin(a)*2)
          .setLinvel(v*Math.cos(a),7+rand()*15,v*Math.sin(a))
          .setAngvel({x:rand()*14,y:rand()*11,z:rand()*9}))
        world.createCollider(R.ColliderDesc.cuboid(size*.6,size*.8,size*.54).setRestitution(.41),body)
        pieces.push({body,color,size,life:1.5+rand()*.65})
      }
    },
    update(b:Batch,dt:number){
      if(!pieces.length) return
      if(dt>0) {
        const steps=Math.ceil(dt*60)
        world.timestep=dt/steps
        for(let i=0;i<steps;i++) world.step()
      }
      for(let i=pieces.length-1;i>=0;i--){
        const p=pieces[i],body=p.body
        p.life-=dt
        if(p.life<=0){ world.removeRigidBody(body); pieces.splice(i,1); continue }
        const pos=body.translation(),s=p.size*Math.min(1,p.life*3)
        const spin=body.rotation()
        const a=Math.atan2(2*(spin.w*spin.x+spin.y*spin.z),1-2*(spin.x**2+spin.y**2))
        b.add('gem',p.color,pos.x,pos.y,pos.z,s,s*1.6,s,a,spin.y*3,spin.z*3)
      }
    }
  }
}
export type Physics = Awaited<ReturnType<typeof fractureWorld>>
