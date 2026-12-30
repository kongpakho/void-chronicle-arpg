import {tau,type Pose} from './techniqueShapes.ts'

const {sin,cos}=Math

// Additional strokes share the original mesh upload. Each hit launches a
// fresh wave within the telegraph, including the clipped tip of a dash.
export function techniqueAccents(p:Pose){
  if(p.still)return
  const {b,e,r,shape,head,tick,age,index,alpha,color,light,charge}=p
  const lane=shape==='line'||shape==='dash'
  if(lane&&head<.1)return
  const sector=shape==='cone'
  const count=p.low?4:e.ultimate?16:e.chained?12:8
  const u=Math.min(1,Math.max(0,age)/10)
  const strength=alpha*(age<0?.42*charge:1-.68*u)
  for(let i=0;i<count;i++){
    const k=(i+.5)/count
    const a=sector?(k*2-1)*e.spec.radius:tau*k+tick*.035+index*.41
    const side=i%2?1:-1
    const d=r*(.48+.4*(age<0?1-charge:u))
    const x=lane?side*r*.72:d*sin(a),z=lane?k*head:d*cos(a)
    const h=.23+.34*(1+sin(i*8.3+index))
    switch(e.id){
      case 'sword':{
        // Sunburst blades gather at the edge, then turn point-out.
        const length=lane?Math.min(head/count,.72):.45
        const dx=lane?0:sin(a)*length,dz=lane?length:cos(a)*length
        b.shard(x-dx,.25,z-dz,dx,h*(1-u)+.12,dz,.09,color,strength,.25)
        b.shard(x-dx,.25,z-dz,dx*.6,h*.55*(1-u),dz*.6,.035,light,strength)
        break
      }
      case 'twins':{
        // Alternating hooked strokes cross at different heights.
        const turn=side*(.6+u),sweep=lane?Math.min(.4,head/count):.51
        for(let j=0;j<=6;j++){
          const v=j/6,f=sin(Math.PI*v),angle=a+turn*v
          const px=lane?x*(1-.7*v):d*sin(angle)
          const pz=lane?z+sweep*(v-.5):d*cos(angle)
          b.rib(j,px,h+.7+side*(v-.5),pz,.07*f,.14*f,0,color,f*strength)
        }
        break
      }
      case 'greatsword':{
        const height=h*(age<0?.3*charge:.18+4*u*(1-u))
        b.shard(x,.08,z,0,height,0,.15,color,strength,.18)
        b.shard(x,height+.09,z,.045*side,.13,0,.04,light,strength)
        break
      }
      case 'spear':{
        if(lane){
          const roll=k*tau*2-tick*.24
          const width=r*(.48+.26*side)
          b.shard(width*cos(roll),1+width*sin(roll),z-head/count*.5,
            0,0,head/count,.063,i%3?color:light,strength)
        }else{
          b.arc(0,.26+h*u,0,d,.08,color,strength,a,.36,.18*side)
        }
        break
      }
      case 'staff':{
        // Each point traces a four-ray star. The singularity pulls inward.
        const scale=e.ultimate?1-.76*u:1
        const y=.26+h*(1+u),w=.09+.085*h
        b.shard(x*scale,y-w*2,z*scale,0,w*4,0,w*.43,light,strength)
        b.shard(x*scale-w,y,z*scale,w*2,0,0,w*.32,color,strength)
        if(!lane)b.arc(0,.105,0,r*.91,.061,color,strength*.73,a,tau/count*.68)
        break
      }
    }
  }
}
