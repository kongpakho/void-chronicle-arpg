import * as T from 'three'
import type {Event} from './combat'

// All positions are offsets from the event's X/Z. Use the same 33 x 2
// strip as the other spell effects so no new meshes are needed.
export function linkedCut(pos:T.BufferAttribute,e:Event,f:number,s:number){
  const point=e.contact
  const cx=(point?.x??e.x)-e.x,cz=(point?.z??e.z)-e.z
  const height=point?.y??(e.foe==='astron'?2.1:1.08)
  const from=s>0?e.origin:e.partner
  const dx=(from?.x??e.x)-e.x-cx,dz=(from?.z??e.z)-e.z-cz
  for(let i=0;i<=32;i++){
    const u=i/32,bell=Math.sin(u*Math.PI)
    if(e.kind==='sync'){
      // Two filaments curl from the fighters to the actual impact point.
      const a=(1-u)*(.94-.72*f),rise=bell*s*.32
      const x=cx+dx*a+dz*rise*.4,z=cz+dz*a-dx*rise*.4
      const y=height+(1.26-height)*a+rise
      const w=.057*bell*(1-f)
      pos.setXYZ(i*2,x,y+w,z)
      pos.setXYZ(i*2+1,x,y-w,z+w)
    }else if(e.kind==='pincer'){
      // Cross the blades just above the broken plate.
      const span=(u*2-1)*(.87+f*.72),w=.079*bell*(1-f)
      const x=cx+span,y=height+s*span*.65,z=cz-s*span*.58
      pos.setXYZ(i*2,x,y+w,z)
      pos.setXYZ(i*2+1,x,y-w,z+w)
    }else if(e.foe==='astron'){
      // The final camera swings low. Carry two curved cuts across the *front*
      // of the cuirass as the boss falls, even for a killing blow from behind.
      const travel=2*u-1
      const x=cx*.21+travel*(1.46+f*.82)
      const y=height+.2-.99*f*f+s*travel*(1.26+.42*f)+.24*bell
      const z=.3+bell*.99+.13*s*travel
      const w=(.033+.038*bell)*Math.sqrt(bell)*(1-.54*f)
      pos.setXYZ(i*2,x-w*s,y+w,z)
      pos.setXYZ(i*2+1,x+w*s,y-w,z)
    }else{
      // A two-colour spear of light falls and splits on execution.
      const x=cx+s*(.037+bell**2*(.073+.51*f))
      const y=Math.max(.12,height-.87)+(1-u)*(2.51+.54*height)-.65*f
      const z=cz+.16-.28*u,w=(.012+.081*bell)*(1-f)
      pos.setXYZ(i*2,x-w,y,z)
      pos.setXYZ(i*2+1,x+w,y,z)
    }
  }
  pos.needsUpdate=true
}

export function guardArc(pos:T.BufferAttribute,e:Event,f:number){
  const point=e.contact
  const cx=(point?.x??e.x)-e.x,cz=(point?.z??e.z)-e.z
  const counter=e.kind==='counter'
  const height=point?.y??1.1,side=Math.cos(e.angle),forward=Math.sin(e.angle)
  for(let i=0;i<=32;i++){
    const u=i/32,a=(u-.5)*(counter?4.9:2.44)+f*.51
    const w=Math.sin(u*Math.PI)*(1-f)*(counter?.088:.05)
    for(let j=0;j<2;j++){
      const r=(counter?.81:.49)*(.46+.54*f)+j*w,x=Math.sin(a)*r
      const y=height+Math.cos(a)*r
      pos.setXYZ(i*2+j,cx+x*side+forward*.075,y,cz-x*forward+side*.075)
    }
  }
  pos.needsUpdate=true
}
