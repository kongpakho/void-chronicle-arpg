import * as T from 'three'
import {gold,obsidian,sat,tau,white,type Pose} from './techniqueShapes.ts'

const {sin,cos,PI}=Math
const spectrum=[new T.Color(0xff537d),new T.Color(0x8deeff),new T.Color(0xc683ff)]

function dawn({b,e,r,color,light,still,low,alpha,charge,t,pulse}:Pose){
  const a=e.spec.radius,span=still?2*a:(.16+1.84*charge)*a
  const radius=still?r*.87:r*(.48+.42*charge)
  b.arc(0,.95,0,radius,.29,color,alpha,-a,span,.57)
  b.arc(0,.95,0,radius,.048,light,alpha,-a,span,.57)
  if(t>=0||still)for(let i=-3;i<=3;i++){
    const angle=i*a/4,x=sin(angle),z=cos(angle)
    b.shard(x*r*.59,.53,z*r*.59,x*r*.4,.61,z*r*.4,.09+i%2*.035,gold,alpha)
  }
  if(!still&&!low)b.glow(sin(span-a)*radius,1+.57*sin(span-a),cos(span-a)*radius,1.28+pulse,color,.65*alpha)
}

function comet(p:Pose){
  const {b,light,color,alpha,still,head,length,r,pulse}=p
  const d=still?length:head
  for(let i=-1;i<=1;i++){
    const x=i*r*.65
    b.shard(x,.64,0,-x,.44,d,i?.089:.18,i?color:light,alpha,.72)
  }
  for(let i=0;i<4;i++){
    const a=i*PI/4,size=(i%2?.32:.67)*(1+pulse*.36)
    b.shard(-size*sin(a),1-size*cos(a),d,2*size*sin(a),2*size*cos(a),0,.071,light,alpha)
  }
  if(!still)b.glow(0,1,d,2.1,color,.92*alpha)
}

function doubleBow({b,tick,hits,r,length,still,low,alpha,color,light}:Pose){
  const n=low?9:18
  for(let j=0;j<2;j++){
    const age=tick-hits[j],side=j?1:-1
    if(!still&&(age< -9||age>=12))continue
    const front=length*(still?1:sat(1+age/9))
    const k=alpha*(still?1:1-sat(age/12))
    for(let i=0;i<=n;i++){
      const x=i*2/n-1,z=front*(1-.16*x*x),h=(1-x*x)*.27
      b.rib(i,x*r,1+x*side*.71,z,0,h,-h*.45,j?light:color,k)
    }
    const x=side*.44*r
    b.shard(-x,.65,0,2*x,.42,front,.093,j?color:gold,k)
  }
}

function swallow({b,layer,r,alpha,still,head,length,color,light}:Pose){
  const d=still?length:head
  for(let side=-1;side<=1;side+=2){
    const x=side*r*.89
    // A split tail marks the path, two banks of flight feathers turn out.
    b.shard(x,.16,0,-x,.79,d,.13,color,alpha,.66)
    for(let i=0;i<4;i++){
      const sweep=1-i*.15
      const z=d*(.98-.12*i),rise=.85*sweep
      b.shard(0,.8,z,x*sweep,rise,-z*.28,.138,i?color:light,alpha)
      if(!still&&i===0)layer.facet(0,.79,z,x*sweep,rise,-z*.28,.073*alpha,.05,color)
    }
  }
}

function moon({b,still,tick,r,alpha,hits,color,light}:Pose){
  const spin=still?0:tick*.155
  for(let i=0;i<hits.length;i++){
    const a=i*tau/3+spin,strength=still?1:.49+.51*(1-sat(Math.abs(tick-hits[i])/6))
    const d=r*(.67+.18*strength),x=sin(a)*d,z=cos(a)*d
    b.arc(x,.96,z,.52,.19,color,strength*alpha,a-1.89,3.78,.33)
    b.arc(x,.96,z,.61,.057,light,strength*alpha,a-1.73,3.46,.33)
    b.arc(0,.97,0,d,.12,color,alpha*.73,a-1.95,1.91,.29)
  }
}

function lotus({b,still,tick,r,hits,color,light,alpha}:Pose){
  for(let i=0;i<hits.length;i++){
    const u=tick-hits[i],side=i%2?-1:1
    if(!still&&(u< -4||u>10))continue
    const x=r*.66,z=r*(.46+i*.074)
    const k=alpha*(still?.88:sat(1+u/5)*(1-sat(u/11)))
    b.shard(-side*x,.23,z-.31,side*2*x,1.65,.31,.12,light,k)
    const a=(i-2)*.38
    b.shard(0,.14,r*.32,sin(a)*r*.74,1.2+.9*cos(a*3),cos(a)*r*.5,.33,color,k)
  }
}

function fault({b,layer,t,length,r,low,alpha,still,color,light}:Pose){
  const n=low?5:9,span=length/n
  let x=0
  for(let i=0;i<n;i++){
    const next=sin(i*43)*r*.43,z=i*span
    const h=(.85+.44*cos(i*5))*(still?1:sat((t+4-4*i/n)/5))*alpha
    b.shard(x,.079,z,next-x,0,span,.16,color,.95*alpha)
    b.shard(x,.083,z,next-x,0,span,.034,light,alpha)
    layer.facet(next,.02,z,next*.45,h,span*.44,h*.23,h*.16,obsidian)
    b.shard(next,.05,z,next*.45,h*1.13,span*.44,.12*h,color,alpha)
    x=next
  }
}

function sunset({b,alpha,r,e,t,color,light,still,low,pulse}:Pose){
  const k=still?1:sat(1+t/15),steps=low?16:32
  const z=r*.64,rad=r*.34
  for(let j=0;j<=steps;j++){
    const a=j/steps*PI,x=cos(a),y=sin(a)
    b.rib(j,x*rad,.12+(1-k)*1.34+y*rad,z,x*.31,y*.31,0,color,alpha)
  }
  b.shard(0,.09,z,0,rad*2.17,0,.17,light,alpha)
  if(t>=0||still){
    const a=e.spec.radius
    b.arc(0,.41,0,r*.92,.4,color,alpha,-a,2*a,.25)
    for(let j=-4;j<=4;j++){
      const angle=j*a/5,x=sin(angle),z=cos(angle)
      b.shard(x*.3,.11,z*.3,x*(r-.4),.27,z*(r-.4),.11,gold,alpha)
    }
  }
  if(!still)b.glow(0,.15+(1-k)*1.34,z,2.5+pulse,color,(.44+.5*pulse)*alpha)
}

function iron({b,layer,alpha,charge,t,still,color,light,r}:Pose){
  const k=still?1:charge
  const dist=1.3+(r-1.57)*(still?0:sat(t/8))
  for(let i=0;i<8;i++){
    const a=i*tau/8,x=sin(a)*dist,z=cos(a)*dist
    const h=k*alpha*(i%2?1.3:1.74)
    layer.facet(x,.12,z,.11*x,h,.11*z,.36*h,.17*h,color)
    b.shard(x,.12,z,.11*x,h,.11*z,.066,light,alpha)
  }
  b.arc(0,1.13*k,0,dist*1.055,.075,light,alpha*.7)
  b.arc(0,.22,0,dist,.118,color,alpha)
}

function piercing({b,tick,r,length,alpha,still,color,light,hits}:Pose){
  for(let i=0;i<hits.length;i++){
    const age=tick-hits[i],x=(i-1)*r*.67
    if(!still&&(age< -6||age>=11))continue
    const d=length*(still?1:sat(1+age/6))
    const k=alpha*(still?1:1-sat(age/11))
    b.shard(0,1,0,x,i*.19-.19,d,.107,color,k,.76)
    const tip=Math.min(d,1.1)
    b.shard(x,.81+i*.19,d-tip,0,0,tip,.164,light,k,.19)
  }
}

function lightning({b,tick,low,alpha,length,head,still,r,color,light}:Pose){
  const n=low?6:11,d=still?length:head
  const flicker=still?0:Math.floor(tick/4)
  for(let side=-1;side<=1;side+=2){
    let x=0,y=1
    for(let i=1;i<=n;i++){
      const w=sin(PI*i/n)
      const dx=side*w*(.57+.28*cos(i*17+flicker))*r,dy=1+.49*w*sin(i*11+flicker)
      b.shard(x,y,d*(i-1)/n,dx-x,dy-y,d/n,.082,light,alpha)
      x=dx;y=dy
    }
  }
  b.shard(0,1,0,0,0,d,.28,color,alpha,.79)
  if(!still)b.glow(0,1,d,1.93,color,alpha)
}

function tide({b,r,low,alpha,color,light,still,charge,tick}:Pose){
  const a=still?0:tick*.29,n=low?8:15
  for(let j=0;j<2;j++){
    b.arc(0,.82,0,r*(j?.68:.95),.27,color,alpha,a+j*PI,4.56,.55)
  }
  for(let i=0;i<n;i++){
    const angle=i*tau/n+a*.38,d=r*(still?.92:.37+.55*charge)
    const x=sin(angle),z=cos(angle)
    b.shard(x*d,.11,z*d,-z*.48,1+.51*sin(i*2.5),x*.48,.12,light,alpha*.83)
  }
}

function cage({b,layer,r,charge,t,alpha,still,low,color,light}:Pose){
  const n=low?6:9
  for(let i=0;i<n;i++){
    const a=i*tau/n,x=sin(a)*r*.86,z=cos(a)*r*.86
    const rise=still?1:.12*charge+.88*sat(1+(t-i%3)/7)
    const h=(2.28+.76*sin(i*19))*rise*alpha
    const w=.41*rise*alpha
    layer.facet(x,.02,z,-x*.24,h,-z*.24,w,w*.85,color)
    b.shard(x,.09,z,-x*.24,h,-z*.24,w*.57,light,alpha)
  }
  b.arc(0,.92*charge,0,r*.77,.083,light,alpha)
}

function prism({b,tick,length,alpha,hits,still,color,light,pulse}:Pose){
  for(let i=0;i<hits.length;i++){
    const t=tick-hits[i]
    if(!still&&(t< -9||t>=11))continue
    const k=alpha*(still?1:sat(1+t/10)*(1-sat(t/11)))
    const x=(i-1)*.58
    b.shard(x,1.58,0,-x,-.73,length,.4,spectrum[i],.97*k)
    b.shard(x,1.58,0,-x,-.73,length,.067,light,k)
  }
  b.arc(0,1.53,0,.73,.07,color,alpha)
  if(!still)b.glow(0,.85,length,2.7,color,pulse*alpha)
}

function prayer({b,r,alpha,hits,still,tick,color,light,low}:Pose){
  for(let j=0;j<2;j++){
    const k=still?.47+j*.43:sat((tick-hits[j]+9)/9)
    if(!still&&tick>hits[j]+12)continue
    b.arc(0,.14+j*.39,0,r*k,.16,color,alpha)
  }
  const n=low?6:11
  for(let i=0;i<n;i++){
    const u=still?.52:(tick/36+i*.618)%1,a=i*2.4+u
    const d=r*(.24+i%4*.17),x=sin(a)*d,z=cos(a)*d
    const h=2.75*u,k=alpha*sin(PI*u)
    b.shard(x,h-.33,z,0,.66,0,.085,light,k)
    b.shard(x-.22,h,z,.44,0,0,.055,color,k)
  }
}

export const techniqueMoves={
  sword:[dawn,comet,doubleBow],
  twins:[swallow,moon,lotus],
  greatsword:[fault,sunset,iron],
  spear:[piercing,lightning,tide],
  staff:[cage,prism,prayer],
}
