import {gold,obsidian,sat,tau,white,type Pose} from './techniqueShapes.ts'

const {sin,cos,PI}=Math

function corona({b,layer,r,hits,tick,still,low,alpha,pulse,charge,color,light}:Pose){
  const n=low?6:12,turn=still?0:tick*.047
  // Three flights of swords descend in the order of the three sweeps.
  for(let i=0;i<n;i++){
    const a=i*tau/n+turn,age=tick-hits[i%hits.length]
    const drop=still?.5:sat(1+age/8)*(1-sat(age/11))
    const d=r*(.72+.16*drop),x=sin(a)*d,z=cos(a)*d
    const y=.1+(1-drop)*1.38,h=1.63*alpha*(still?1:charge)
    layer.facet(x,y+h,z,0,-h,0,.15*h,.09*h,color)
    b.shard(x,y,z,0,h,0,.13,light,alpha)
    b.shard(x,y+h*.94,z,0,h*.38,0,.075,gold,alpha)
    b.shard(x-.26*h*cos(a),y+h,z+.26*h*sin(a),.52*h*cos(a),0,-.52*h*sin(a),.076,gold,alpha)
    if(!still&&age>=0&&age<7)b.glow(x,y,z,1.86,color,alpha*(1-age/7))
  }
  b.arc(0,.18,0,r*.77,.12,color,.69*alpha)
  b.arc(0,1.12,0,r*(.41+.54*pulse),.26,light,.72*alpha,0,tau,.63)
}

function night({b,layer,r,hits,still,tick,color,light,alpha}:Pose){
  // The rings stay on the locked target, independent of the player's facing.
  for(let i=0;i<hits.length;i++){
    const age=tick-hits[i],a=i*tau*3/8
    if(!still&&age>8)continue
    const x=sin(a),z=cos(a)
    const k=still?0:sat(1+age/6)**2
    const d=r*(.93-k),y=.85+(1-k)*(.73+.66*sin(i*2.1)),h=1-sat(age/8)
    const strength=alpha*(still?1:.46+.54*sat(1+age/7))*h
    layer.facet(x*(d+1),y+.38,z*(d+1),-x,-.38,-z,.225*strength,.12*strength,color)
    b.shard(x*(d+1.28),y+.48,z*(d+1.28),-x*1.4,-.56,-z*1.4,.128,light,strength)
    if(k){
      b.shard(x*r,y+1.36,z*r,-x*r*1.6,-1.46,-z*r*1.6,.156,color,strength)
      b.glow(0,.78,0,1.76,light,strength)
    }
    b.arc(0,.17,0,r*.86,.125,color,strength,a-.4,.8,.094)
  }
}

function volcano({b,layer,r,tick,hits,alpha,low,still,charge,color,light}:Pose){
  const n=low?8:14
  for(let i=0;i<n;i++){
    const a=i*tau/n,x=sin(a),z=cos(a)
    const age=tick-hits[i%2]
    // Offsetting the second eruption by half a sector exposes the first
    // ring of cooling basalt instead of obscuring the entire encounter.
    const raise=still?.7:sat(1+age/7)*(1-.81*sat(age/16))
    const d=r*(i%2?.77:.47),h=(1.82+.65*cos(i*13))*raise*alpha
    const w=.58*raise*alpha
    layer.facet(x*d,.04,z*d,x*.52,h,z*.52,w,w,obsidian)
    b.shard(x*.52,.077,z*.52,x*(r-.62),0,z*(r-.62),.19,color,charge*alpha)
    b.shard(x*d,.09,z*d,x*.54,1.34*h,z*.54,w*.38,light,alpha)
    if(age<0||still||age>17)continue
    const u=age/17,travel=d+(r-d)*u,y=12*u*(1-u)
    b.shard(x*travel,.23+y,z*travel,x*.23,.69*(1-2*u),z*.23,.143,gold,(1-u)*alpha)
  }
  for(let i=0;i<hits.length;i++){
    const age=tick-hits[i]
    if(age>=0&&age<16&&!still){
      const k=1-age/16
      b.arc(0,.21,0,r*(1-.7*k),.36,color,k*alpha)
      b.glow(0,.55,0,4.21,color,k*alpha)
    }
  }
}

function dragon({b,layer,still,low,length,r,alpha,hits,tick,color,light}:Pose){
  const n=low?15:34
  // Each crossing reaches the clipped endpoint on its own attack tick.
  let i=0
  while(i+1<hits.length&&tick>hits[i])i++
  const start=i?hits[i-1]:0
  const u=still?1:sat((tick-start)/(hits[i]-start))
  const d=length*u
  const spin=still?0:tick*.23
  let x=0,y=1
  for(let j=0;j<=n;j++){
    const f=j/n,a=spin+f*8.4
    x=r*.47*sin(a)*f
    y=1.15+.54*cos(a)
    const w=.045+f*.33
    b.rib(j,x,y,d*f,w,.18,0,color,alpha)
    if(j%2===0&&d>.5){
      layer.facet(x,y,d*f,-.26*w,.93*w,-w*.88,w*.53,w*.35,color)
      b.shard(x,y,d*f,0,w*1.76,-w*.87,w*.24,light,alpha)
    }
  }
  const size=Math.min(1,d)*alpha
  layer.facet(x,y,d,0,.07,-1.22*size,.46*size,.33*size,color)
  for(let sign=-1;sign<=1;sign+=2){
    b.shard(x,y,d,sign*.48*size,.69*size,-1.36*size,.143*size,light,alpha)
    b.shard(x+sign*.26*size,y+.25*size,d-.38*size,sign*.11*size,.046,-.15*size,.107*size,gold,alpha)
    b.shard(x,y,d,sign*.74*size,-.43*size,-.66*size,.054*size,light,alpha)
  }
  if(!still){
    b.glow(x,y,d,2.35,color,.81*alpha)
    if(i>0)b.shard(0,.94,0,0,.22,length,.24,color,alpha*(1-u))
  }
}

function singularity({b,layer,r,alpha,pulse,tick,charge,still,low,color,light}:Pose){
  const h=1.59,k=still?.85:.24+.69*charge+.21*pulse
  layer.eclipse(h,k*alpha)
  // An accretion disc inclined across the dark core. Keep the bright rim
  // outside the solid geometry; let depth testing eclipse the far side.
  const n=low?26:50,turn=still?0:tick*.115
  for(let j=0;j<(low?2:4);j++){
    for(let i=0;i<=n;i++){
      const f=i/n,a=turn+f*tau+j*1.56
      const d=k*(1.09+.98*f+.12*j)
      const x=d*sin(a),z=d*cos(a),w=.084+.12*sin(PI*f)
      b.rib(i,x,h+.44*x,z,w*sin(a),w*.46,w*cos(a),j===0?light:color,alpha*sin(PI*f))
    }
  }
  const count=low?5:12
  for(let i=0;i<count;i++){
    const f=(i*.618+(still?0:tick/26))%1
    const a=i*2.4+turn+f*f*4,d=(1-f)*(r-k)+k
    const x=d*sin(a),z=d*cos(a),y=.31+f*1.1
    b.shard(x,y,z,.74*cos(a),-.16,-.74*sin(a),.11,light,alpha)
    layer.facet(x,y,z,.32*cos(a),.33,-.32*sin(a),.15*alpha,.12*alpha,color)
  }
  if(!still){
    b.shard(0,.1,0,0,3.67+1.35*pulse,0,.24*pulse,white,.64*alpha)
    b.arc(0,.1,0,r*(.23+.72*(1-pulse)),.22,color,pulse*alpha)
  }
}

export const techniqueUltimates={sword:corona,twins:night,greatsword:volcano,spear:dragon,staff:singularity}
