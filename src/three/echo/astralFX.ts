import * as T from 'three'
import {arts,contactTick,type Invocation} from './astral.ts'
import type {Duel} from './combat.ts'

const {sin,cos,PI}=Math,turn=2*PI
const sat=(v:number)=>Math.max(0,Math.min(v,1))
const fade=(v:number,start:number,end:number)=>1-sat((v-start)/(end-start))
const lit=(color:number,k=1)=>new T.Color(color).multiplyScalar(k)
const ember=lit(0xff4010,1.95),gold=lit(arts.blade.color,2.6),sun=lit(0xffebad,4.2)
const ocean=lit(0x166eff,1.38),aqua=lit(arts.shift.color,2.1),star=lit(0xd0ffff,3.9)
const indigo=lit(0x5932db,1.32),lilac=lit(arts.focus.color,1.84),ice=lit(0xbaf4ff,2.4)

// Each frame is a pure sample of the duel's clock, including hit stop.
// One additive batch for every strip, inset and crystal. Only the soft
// hotspots need separate billboards. All shapes remain depth-tested.
function layer(scene:T.Scene,halo:T.Texture){
  const group=new T.Group()
  group.name='星術'
  scene.add(group)
  const geometry=new T.BufferGeometry()
  const buffer=(width:number)=>new T.BufferAttribute(new Float32Array(4096*width),width).setUsage(T.DynamicDrawUsage)
  const pos=buffer(3),color=buffer(4)
  const index=new T.BufferAttribute(new Uint16Array(16384),1).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',color)
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,forceSinglePass:true,fog:false
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=1
  group.add(mesh)
  const glints=Array.from({length:3},()=>{
    const p=new T.Sprite(new T.SpriteMaterial({
      map:halo,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false
    }))
    group.add(p)
    return p
  })
  let nv=0,ni=0,ng=0
  function glow(x:number,y:number,z:number,width:number,height:number,c:T.Color,alpha:number){
    if(alpha<=0)return
    const p=glints[ng++]
    p.visible=true
    p.material.color.copy(c)
    p.material.opacity=alpha
    p.position.set(x,y,z)
    p.scale.set(width,height,1)
  }
  function vertex(x:number,y:number,z:number,c:T.Color,alpha:number){
    pos.setXYZ(nv,x,y,z)
    color.setXYZW(nv,c.r,c.g,c.b,alpha)
    return nv++
  }
  function tri(a:number,b:number,c:number){
    index.array[ni++]=a
    index.array[ni++]=b
    index.array[ni++]=c
  }
  // A luminous centre line, soft fall-off at both edges. Sweeps grow
  // narrower toward the tail, with their two edges at different heights.
  function arc(start:number,length:number,r:number,y:number,width:number,c:T.Color,alpha:number,sweep=0){
    if(alpha<=.001||r<=0)return
    const steps=Math.max(6,Math.ceil(Math.abs(length)*13))
    for(let i=0;i<=steps;i++){
      const u=i/steps,a=start+u*length
      const taper=sweep?Math.sqrt(u)*sat((1-u)*16):1
      const h=y+sweep*(.24*sin(a*2)+.32*u)
      const x=sin(a),z=cos(a),w=width*taper
      const n=vertex((r-w)*x,h+sweep*w*.44,(r-w)*z,c,0)
      vertex(r*x,h,r*z,c,alpha*taper)
      vertex((r+w)*x,h-sweep*w*.44,(r+w)*z,c,0)
      if(i)for(let j=n;j<n+2;j++){
        tri(j-3,j-2,j)
        tri(j,j-2,j+1)
      }
    }
  }
  // Longitudinal bevels keep the blade ridge bright and the two sides
  // distinct even on devices without a bloom pass.
  function shard(x:number,y:number,z:number,dx:number,dy:number,dz:number,w:number,
    edge:T.Color,body:T.Color,alpha:number,shoulder=.62){
    if(alpha<=.001)return
    const q=Math.hypot(dx,dy),length=Math.hypot(q,dz)
    if(!length)return
    const ux=q?-dy/q:1,uy=q?dx/q:0
    const b=.55*w/length,bx=-dz*uy*b,by=dz*ux*b,bz=(dx*uy-dy*ux)*b
    const n=vertex(x,y,z,edge,alpha)
    vertex(x+dx,y+dy,z+dz,edge,.69*alpha)
    x+=dx*shoulder;y+=dy*shoulder;z+=dz*shoulder
    vertex(x+ux*w,y+uy*w,z,body,alpha*.33)
    vertex(x+bx,y+by,z+bz,edge,alpha*.66)
    vertex(x-ux*w,y-uy*w,z,body,alpha*.67)
    vertex(x-bx,y-by,z-bz,body,alpha*.46)
    for(let j=0;j<4;j++){
      const left=n+2+j,right=n+2+(j+1)%4
      tri(n,left,right)
      tri(n+1,right,left)
    }
  }
  function diamond(a:number,inner:number,outer:number,half:number,c:T.Color,alpha:number){
    const x=sin(a),z=cos(a),r=(inner+outer)*.5
    const n=vertex(inner*x,.064,inner*z,c,alpha)
    vertex(r*x+half*z,.065,r*z-half*x,c,alpha*.64)
    vertex(outer*x,.064,outer*z,c,alpha)
    vertex(r*x-half*z,.065,r*z+half*x,c,alpha*.64)
    tri(n,n+1,n+2)
    tri(n,n+2,n+3)
  }

  function flame(e:Invocation,still:boolean,low:boolean){
    const radius=arts.blade.radius,t=e.tick-contactTick
    const rise=sat((e.tick+1)/(contactTick+1)),fadeOut=fade(t,2,29)
    if(still){
      arc(0,turn,radius,.1,.106,gold,.51*fadeOut)
      arc(0,turn,radius-.29,.1,.04,ember,.46*fadeOut)
      if(fadeOut)for(let i=0;i<8;i++)diamond(i*turn/8,radius-.6,radius,.08,sun,.31*fadeOut)
      return
    }
    const radiusNow=.78+(radius-.78)*rise*rise
    const head=e.yaw+.42*t-.004*t*t
    const length=turn*(.33+.74*rise)
    const weight=(.28+.72*rise)*fadeOut
    arc(head-length,length,radiusNow-.23,.54,.52,ember,.6*weight,1)
    arc(head-length,length,radiusNow,.54,.145,gold,.96*weight,1)
    arc(head-length,length,radiusNow,.54,.046,sun,.93*weight,1)
    arc(head-4.6,4.6,radiusNow-.58,.58,.059,gold,.61*weight,-1)
    arc(head-3.1,3.1,radiusNow+.08,.4,.032,sun,.61*weight,1.12)
    glow(radiusNow*sin(head),.8,radiusNow*cos(head),2,1.66,gold,.76*weight)
    if(t<0)return
    arc(0,turn,radius,.084,.13,ember,.69*fade(t,3,20))
    arc(0,turn,radius,.09,.046,sun,.6*fade(t,0,11))
    // The leading edge sheds short tangent sparks with a ballistic fall.
    for(let i=0;i<(low?21:44);i++){
      const u=(t-i%7)/(22+i*13%32)
      if(u<0||u>=1)continue
      const a=e.yaw+i*2.4+u*1.3,r=radius-.17+.61*sin(i*79)+.35*u
      const y=.46+u*(3.1+1.45*cos(i*21))-3.35*u*u
      if(y<.06)continue
      const size=.033+.012*sin(i*33)
      shard(r*sin(a),y,r*cos(a),-.19*cos(a),.16*u-.12,.19*sin(a),size,
        i%4?gold:sun,ember,(1-u)*.86)
    }
  }

  function swords(e:Invocation,still:boolean,low:boolean){
    const r=arts.shift.radius,t=e.tick-contactTick
    const fadeOut=fade(t,26,48)
    arc(0,turn,r,.074,.047,aqua,.52*fadeOut)
    arc(0,turn,r-.17,.074,.021,star,.47*fadeOut)
    if(fadeOut)for(let i=0;i<6;i++)diamond(i*turn/6,r-.37,r+.1,.065,star,.4*fadeOut)
    for(let i=0;i<3;i++){
      const age=t-i*12
      if(age< -12||age>31)continue
      const side=i===0?-1:i===1?1:0
      const ax=.8*side,az=side?.34:-.63
      const lift=still?0:4.75*(1-sat(1+age/12)**2)
      const x=ax+side*lift*.22,y=.056+lift
      const strength=fade(age,4,31)*sat((age+13)/4)*(still?.32:.94)
      const dx=side*.42,h=i===2?2.64:2.11
      const hx=x+dx,hy=y+h
      // The bright fuller, blue bevels, two swept guard fins and pommel
      // share the same lean, including while the sword falls.
      shard(x,y,az,dx,h,0,.185,aqua,ocean,strength,.86)
      shard(x,y,az+.048,dx,h,0,.036,star,aqua,strength*.69,.71)
      for(const sign of [-1,1]){
        shard(hx,hy,az,.53*sign,-.22-.1*sign*side,0,.124,star,ocean,.89*strength,.58)
      }
      shard(hx,hy,az,.22*dx,.51,0,.058,aqua,ocean,.84*strength)
      shard(hx+.2*dx,hy+.42,az,.08*dx,.25,0,.112,star,aqua,.68*strength)
      if(still)continue
      if(age<0){
        glow(x,y,az,.76,3.2,aqua,strength*.58)
        shard(hx,hy,az,dx,2.52,0,.12,aqua,ocean,.24*strength,.05)
        continue
      }
      const hit=fade(age,0,10)
      glow(ax,.26,az,3.45,.91,aqua,hit)
      arc(0,turn,.43+(r-.43)*sat(age/10),.096,.142,aqua,.65*fade(age,3,13))
      for(let j=0;j<(low?5:9);j++){
        const a=j*2.4+i*1.3,m=age/(10+j%4*3)
        if(m>=1)continue
        const s=sin(a),c=cos(a)
        shard(ax+s*m,.13+2.35*m*(1-m),az+c*m,s*.25,.24,c*.25,.043,star,ocean,.88*(1-m))
      }
    }
  }

  function clock(e:Invocation,still:boolean,low:boolean){
    const r=arts.focus.radius,t=e.tick-contactTick
    const energy=(.36+.64*sat((e.tick+1)/contactTick))*fade(t,23,74)*(still?.56:1)
    if(!energy)return
    arc(0,turn,r,.063,.08,lilac,.71*energy)
    arc(0,turn,r-.17,.063,.033,ice,.8*energy)
    arc(0,turn,r-.66,.063,.029,lilac,.77*energy)
    const angle=still?0:-.018*e.tick
    for(let i=0;i<12;i++){
      const a=i*turn/12
      const major=i%3===0
      diamond(a,r-(major?1.1:.62),r-.04,major?.154:.085,major?ice:lilac,.8*energy)
      if(!still&&!low)for(let j=1;j<5;j++)diamond(a+j*turn/60,r-.41,r-.21,.034,lilac,.77*energy)
      arc(angle+a+.023,turn/12-.046,r-1.09,.069,.028,ice,.54*energy)
    }
    // Hands run backwards as the enemy clock slows.
    const hand=still?-.53:-.53-.102*t
    diamond(hand,.28,r-.65,.106,ice,.87*energy)
    diamond(hand/12+2,.29,r-1.62,.144,lilac,.87*energy)
    if(still)return
    const wave=.35+(r-.35)*sat((e.tick+1)/(contactTick+1))
    arc(0,turn,wave,.14,.38,lilac,.49*fade(t,0,17))
    arc(0,turn,wave,.17,.071,ice,.81*fade(t,0,10))
    glow(0,.85,0,2.2,3.4,lilac,energy*.32)
    // Two staggered rows of faceted ice split along the engraved hours.
    for(let i=0;i<(low?12:24);i++){
      const a=i*turn/12+(i>=12?.21:0)
      const u=t-(i>=12?2:0)-i%3
      if(u< -4||u>=39)continue
      const h=(i<12?1.07+.4*cos(4*a):.61)*sat((u+4)/6)*fade(u,7,39)
      const x=sin(a),z=cos(a),d=r-(i<12?.14:.48)
      shard(x*d,.044,z*d,x*h*.37,h,z*h*.37,.165*h,ice,indigo,.84*fade(u,12,39),.27)
    }
  }
  function upload(attribute:T.BufferAttribute,n:number){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,n*attribute.itemSize)
    attribute.needsUpdate=true
  }
  function draw(e:Invocation,reduced:boolean,low:boolean){
    group.position.set(e.x,0,e.z)
    nv=ni=ng=0
    if(e.style==='blade')flame(e,reduced,low)
    else if(e.style==='shift')swords(e,reduced,low)
    else clock(e,reduced,low)
    for(let i=ng;i<glints.length;i++)glints[i].visible=false
    group.visible=ni>0||ng>0
    geometry.setDrawRange(0,ni)
    if(ni){
      upload(pos,nv)
      upload(color,nv)
      upload(index,ni)
    }
  }
  return {group,draw}
}

export function astralFX(scene:T.Scene,halo:T.Texture){
  let fx:ReturnType<typeof layer>|undefined,previous:Invocation|undefined
  let tick=-1,still=false,low=false
  return (g:Duel,reduced:boolean)=>{
    const e=g.astral?.effect
    if(!e||g.exploring){
      if(fx)fx.group.visible=false
      previous=undefined
      return
    }
    const minimal=!!scene.userData.echoLowPower
    if(e===previous&&e.tick===tick&&still===reduced&&low===minimal)return
    fx??=layer(scene,halo)
    fx.draw(e,reduced,minimal)
    previous=e;tick=e.tick;still=reduced;low=minimal
  }
}
