import * as T from 'three'
import type {WeaponCast} from './weaponArt.ts'
import type {weaponMesh} from './weaponMesh.ts'
import {weapons,type WeaponId} from './weapons.ts'

const {PI,sin,cos}=Math
const turn=PI*2
const sat=(k:number)=>Math.min(1,Math.max(0,k))
const dim=(age:number,duration:number)=>1-sat(age/duration)
export const hot=new T.Color(0xfff3de).multiplyScalar(2.6)
const magma=new T.Color(0xff3714).multiplyScalar(1.7)
const hue=(id:WeaponId)=>new T.Color(weapons[id].color).multiplyScalar(1.68)
export const ink={sword:hue('sword'),twins:hue('twins'),greatsword:hue('greatsword'),spear:hue('spear'),staff:hue('staff')}
type Brush=ReturnType<typeof weaponMesh>

// Deterministic ballistic splinters. No particles are retained in the scene
// when the simulation interrupts a cast or skips an animation frame.
function spray(b:Brush,t:number,count:number,r:number,c:T.Color,seed:number){
  for(let i=0;i<count;i++){
    const u=t/(9+i%5*3)
    if(u<0||u>=1)continue
    const a=seed+2.4*i,x=sin(a),z=cos(a)
    const h=2.8+2*cos(i*37),d=r*(.09+.8*u)
    b.shard(d*x,.13+h*u*(1-u),d*z,.32*x,(1-2*u)*h*.07,.32*z,
      .035*(1-u),i%3?c:hot,.9*(1-u))
  }
}

function sword(b:Brush,e:WeaponCast,still:boolean,low:boolean){
  const spec=weapons.sword,r=spec.skillRadius
  const d=Math.hypot(e.targets[0].x-e.origin.x,e.targets[0].z-e.origin.z)
  const t=e.tick-spec.skillHits[0],pulse=dim(t,spec.skillTicks-spec.skillHits[0])
  const k=still?1:sat((t+6)/6)**2
  const strength=(still?.38:1)*pulse
  b.place(e.origin.x,e.origin.z,e.yaw)
  // The telegraph and the crescent end exactly at the obstruction.
  for(let side=-1;side<=1;side+=2){
    b.shard(side*r,.054,0,0,0,d,.044,ink.sword,.44*strength)
  }
  b.arc(0,.92,0,Math.min(1.24,d),.15,ink.sword,.65*strength,-1.32,2.64,.48)
  if(d<.05||t<-6)return
  const steps=low?12:24
  for(let j=0;j<(low||still?1:3);j++){
    const z=Math.max(0,d*k-j*.4)
    for(let i=0;i<=steps;i++){
      const x=i*2/steps-1,h=1-x*x
      const position=z-Math.min(z,1.18)*x*x
      const w=Math.min(.2,position,d-position+.015)*h
      b.rib(i,x*r,.96+x*.66,position,0,w*1.12,-w,j===0?hot:ink.sword,strength*h*(j?.54:1))
    }
  }
  if(t>=0){
    b.shard(0,1,0,0,0,d,.21,ink.sword,.93*strength)
    b.shard(0,1,0,0,0,d,.042,hot,.7*strength)
    if(!still)for(let i=-2;i<=2;i++){
      const len=Math.min(d,.8+.32*cos(i*4))*dim(t,12)
      b.shard(i*r*.38,1+i*.19,d,0,.03,-len,.06,ink.sword,strength)
    }
    if(!still)b.glow(0,.95,d,2.4,ink.sword,.9*dim(t,9))
  }
}

function twins(b:Brush,e:WeaponCast,still:boolean,low:boolean){
  const spec=weapons.twins,r=spec.skillRadius
  b.place(e.x,e.z,e.yaw)
  const last=spec.skillHits[spec.skillHits.length-1]
  b.arc(0,.054,0,r,.065,ink.twins,.42*dim(e.tick-last,spec.skillTicks-last))
  if(still){
    for(let sign=-1;sign<=1;sign+=2)b.arc(0,1,0,r*.79,.12,ink.twins,.4,-1.5,3,sign*.56)
    return
  }
  for(let i=0;i<spec.skillHits.length;i++){
    const t=e.tick-spec.skillHits[i]
    if(t< -4||t>=12)continue
    const dir=i%2?-1:1,k=sat((t+4)/6)
    const a=i*2.4+dir*(k-.7)*2.92
    const strength=dim(t,12)*(.18+.82*k)
    const dist=r*(.75+.23*k),sweep=dir*(1.3+2*k)
    const height=.97+dir*.14,tilt=dir*.48
    b.arc(0,height,0,dist,.31,ink.twins,strength,a-sweep,sweep,tilt)
    b.arc(0,height,0,dist,.052,hot,.82*strength,a-sweep,sweep,tilt)
    // A bright opposing blade appears half a turn behind each leading edge.
    if(!low)b.arc(0,height,0,dist*.71,.14,ink.twins,.7*strength,a+PI-sweep,sweep,-tilt)
    const x=sin(a),z=cos(a)
    b.shard(-x*dist,height-tilt*x,-z*dist,z*.68,dir*.65,-x*.68,.086,hot,.8*strength)
    b.shard(x*1.2,height,1.2*z,x*(dist-1.2),tilt*x,z*(dist-1.2),.14,hot,strength)
    b.glow(x*dist,height+tilt*x,z*dist,1.05,ink.twins,strength)
  }
}

function greatsword(b:Brush,e:WeaponCast,still:boolean,low:boolean){
  const spec=weapons.greatsword,t=e.tick-spec.skillHits[0],r=spec.skillRadius
  const k=dim(t,spec.skillTicks-spec.skillHits[0])*(still?.45:1)
  b.place(e.x,e.z,e.yaw)
  b.arc(0,.06,0,r,.081,ink.greatsword,.52*k)
  if(t<0){
    const rise=sat((e.tick+1)/spec.skillHits[0])
    b.arc(0,.062,0,still?1.2:r*(1-.86*rise),.18,magma,.62*k)
    if(!still){
      const h=.6+1.95*rise
      b.shard(0,h,.64,0,1.54,0,.16,ink.greatsword,.93*rise)
      b.glow(0,h+1.24,.64,2.3,ink.greatsword,.6*rise)
    }
    return
  }
  const count=low?7:11,reach=still?1:.45+.55*sat(t/5)
  for(let i=0;i<count;i++){
    const a=i*turn/count
    let x=.2*sin(a),z=.2*cos(a)
    for(let j=1;j<=4;j++){
      const angle=a+.13*sin(i*9+j*23)
      const d=r*reach*j/4
      const dx=d*sin(angle)-x,dz=d*cos(angle)-z
      b.shard(x,.064,z,dx,0,dz,.28-j*.035,magma,.96*k)
      b.shard(x,.075,z,dx,0,dz,.085-j*.01,hot,.87*k)
      x+=dx;z+=dz
    }
    if(!still){
      const h=(1.24+.66*sin(i*5))*sat((t+1)/5)*dim(t-3,14)
      b.shard(x*.68,.07,z*.68,x*.13,h,z*.13,.21*h,ink.greatsword,.93*k,.24)
      b.shard(x*.89,.05,z*.89,0,.56*h,0,.12*h,magma,.82*k,.22)
    }
  }
  if(!still){
    b.glow(0,.65,0,4.2,magma,.83*dim(t,10))
    b.arc(0,.085,0,r*sat((t+1)/8),.29,ink.greatsword,dim(t,13))
    spray(b,t,low?7:21,r,ink.greatsword,1.9)
  }
}

function spear(b:Brush,e:WeaponCast,still:boolean,low:boolean){
  const spec=weapons.spear,t=e.tick-spec.skillHits[0]
  const d=Math.hypot(e.targets[0].x-e.origin.x,e.targets[0].z-e.origin.z)
  const head=still?d:Math.min(d,Math.hypot(e.x-e.origin.x,e.z-e.origin.z))
  const strength=dim(t,spec.skillTicks-spec.skillHits[0])*(still?.38:1)
  b.place(e.origin.x,e.origin.z,e.yaw)
  for(let side=-1;side<=1;side+=2){
    b.shard(side*spec.skillRadius,.075,0,0,0,d,.068,ink.spear,.57*strength)
    if(head<.1)continue
    const steps=low?10:22
    for(let i=0;i<=steps;i++){
      const k=i/steps,angle=turn*k+(still?0:.25*t),r=side*.74*sin(PI*k)
      b.rib(i,r*sin(angle),1+r*.84*cos(angle),head*k,.108,.111*side,0,ink.spear,.84*strength)
    }
    const len=Math.min(1.35,head)
    b.shard(side*.46,.84,head-len,-side*.46,.23,len,.15,hot,.93*strength,.25)
  }
  b.shard(0,1.01,0,0,0,head,.19,ink.spear,strength)
  b.shard(0,1.05,0,0,0,head,.054,hot,strength)
  if(!still&&head>.4){
    // Two pressure rings normal to the dash, trailing the moving spearhead.
    const segments=low?12:24
    for(let j=0;j<(low?1:2);j++){
      const z=head*(.84-.36*j),ring=(.42+.23*j)*strength
      for(let i=0;i<=segments;i++){
        const a=turn*i/segments,x=sin(a),y=cos(a)
        b.rib(i,x*ring,1+y*ring,z,.04*x,.04*y,.06,ink.spear,strength*.76)
      }
    }
  }
  if(!still)b.glow(0,1,head,2.5,ink.spear,.68*strength)
}

function staff(b:Brush,e:WeaponCast,still:boolean,low:boolean){
  const spec=weapons.staff,r=spec.skillRadius
  // Flight ends on the exact simulation tick. The ballistic descent speeds
  // up near the ground; its tangent determines the direction of the wake.
  for(let i=0;i<spec.skillHits.length;i++){
    const t=e.tick-spec.skillHits[i],p=e.targets[i]
    if(t< -15||t>=12||i>0&&e.tick<=spec.skillHits[i-1])continue
    b.place(p.x,p.z,e.yaw+i*turn/3)
    const strength=dim(t,12)*(still?.47:1)
    if(t<=0){
      b.arc(0,.065,0,r,.088,ink.staff,.61*strength)
      const k=still?.5:sat(-t/15)
      b.arc(0,.068,0,.34+(r-.34)*k,.076,ink.staff,.8*strength)
      if(!still)for(let j=0;j<6;j++){
        const a=j*turn/6+k,d=.73*r
        const x=d*sin(a),z=d*cos(a)
        b.shard(x,.077,z,d*sin(a+turn/3)-x,0,d*cos(a+turn/3)-z,
          .044,ink.staff,.68*(1-k))
      }
      if(!low&&!still)for(let j=0;j<6;j++){
        const a=j*turn/6-k
        b.shard(r*sin(a),.072,r*cos(a),-.4*sin(a),0,-.4*cos(a),.108,hot,.48)
      }
    }
    if(still){
      if(t>0)b.arc(0,.076,0,r,.14,ink.staff,strength)
      continue
    }
    if(t>=-12&&t<0){
      const k=-t/12,y=.32+6.5*k-1.48*k*k,z=-2.18*k
      const slope=2.18/(6.5-2.96*k)
      b.meteor(0,y,z,t+i*11)
      b.glow(0,y,z,2.67,ink.staff,.75)
      for(let j=0;j<(low?3:7);j++){
        const a=j*2.4+i,h=1.92+.78*sin(j*13)
        b.shard(.28*sin(a),y,.28*cos(a)+z,.16*sin(a),h,-slope*h+.2*cos(a),
          .155,j%3?ink.staff:hot,.82,.15)
      }
    }
    if(t>=0){
      b.glow(0,.66,0,3.4,ink.staff,strength)
      b.arc(0,.083,0,r*sat((t+1)/6),.26,ink.staff,strength)
      b.shard(0,.05,0,0,1.82,0,.47,hot,dim(t,7),.25)
      spray(b,t,low?7:17,r,ink.staff,i)
    }
  }
}

const draws={sword,twins,greatsword,spear,staff}
export function skillFX(b:Brush,e:WeaponCast,still:boolean,low:boolean){
  draws[e.id](b,e,still,low)
}
