import * as T from 'three'
import {type Art,basic,batch,box,glow,mesh,metal,paint,PI,round,tube,turn} from './art'
import {mulberry32} from '../../game/rng.js'
import {CourtScenery} from './courtScenery'

// Tall leaded lancets have a different pattern and aspect ratio to a rose.
function leaded(){
  return paint(144,768,c=>{
    const rand=mulberry32(732)
    c.fillStyle='#131e38';c.fillRect(0,0,144,768)
    for(let j=-1;j<15;j++){
      for(let i=0;i<3;i++){
        c.fillStyle=['#4794be','#365392','#95c7e2','#a8b2e6','#6992cf'][Math.floor(rand()*5)]
        const x=i*66+(j%2?6:39),y=j*57
        c.beginPath();c.moveTo(x,y-54);c.lineTo(x+31,y);c.lineTo(x,y+54);c.lineTo(x-31,y);c.fill()
        c.fillStyle='#ce9b56'
        c.fillRect(x-3.5,y-8,7,16)
      }
    }
    for(const x of [15,128]){
      c.fillStyle='#f5c486';c.fillRect(x,0,4,768)
    }
  })
}

// The chancel recedes past three tiers of stonework. Only the piers nearest
// the arena cast shadows. Fine distant masonry can be dropped independently.
export function cathedral(apse:T.Group,art:Art,halo:T.Texture,rose:T.Texture,layout=new CourtScenery()){
  const close=new T.Group(),aisle=new T.Group(),far=new T.Group()
  close.name='Cluster piers'
  aisle.name='Vaulted aisles'
  far.name='Upper gallery'
  apse.add(close,aisle,far)
  const mobile=matchMedia('(pointer: coarse)').matches
  const rand=mulberry32(680)
  const stone=art.surface('stone',0xa4b5cc,.094,.74)
  const shadow=art.surface('brick',0x5f6d88,.125,.91)
  const marble=art.surface('rock',0x739dcb,.094,.86)
  const gilding=metal(0xc19a5a,.41,.64)
  const enamel=metal(0x215578,.41,.34)
  enamel.emissive.setHex(0x06395f)
  const waterlight=basic(0x87d4ff)
  const panes=new T.MeshBasicMaterial({map:leaded()})
  const glass=new T.MeshBasicMaterial({map:rose,color:0xffffff,transparent:true,depthWrite:false})
  glass.color.multiplyScalar(1.51)
  const V=T.Vector2
  const fixtures:T.LOD[]=[]
  // A pair of the detailed gate and candlestick models together contains
  // 160k triangles. At arena distance use silhouettes of the same scale.
  function fixture(id:'large_iron_gate'|'brass_candleholders',x:number,y:number,z:number){
    const gate=id==='large_iron_gate',lod=new T.LOD()
    lod.position.set(x,y,z);apse.add(lod)
    const simple=new T.Group()
    if(gate){
      for(let i=-6;i<=6;i++){
        const h=3.83-.025*i*i
        box(simple,shadow,i*.231,h*.5,0,.039,h,.046)
        const tip=mesh(simple,new T.OctahedronGeometry(.071),gilding,i*.231,h,0)
        tip.scale.y=1.87
      }
      for(const h of [.35,1.71,2.69])box(simple,shadow,0,h,0,2.87,.074,.062)
    }else{
      round(simple,gilding,0,.388,0,.038,.057,.77,8)
      round(simple,gilding,0,.05,0,.12,.195,.127,8)
      box(simple,gilding,0,.626,0,.416,.036,.041)
      for(let i=-1;i<=1;i++){
        const height=i===0?.852:.729
        round(simple,gilding,i*.192,height,0,.044,.047,.216,8)
        round(simple,waterlight,i*.192,height+.148,0,.004,.029,.087,6)
      }
    }
    batch(simple)
    if(mobile){lod.add(simple);return}
    const detailed=art.prop(lod,id,0,0,0,gate?4.12:1.01)
    detailed.visible=false
    lod.addLevel(detailed,0)
    lod.addLevel(simple,gate?10:11.6,.08)
    fixtures.push(lod)
  }

  // Build a cut-stone profile, preserving the physical scale of the map as
  // the radius changes. One lathe replaces a stack of intersecting drums.
  function mould(g:T.Group,m:T.Material,x:number,y:number,z:number,section:number[][],facets=12){
    const geo=new T.LatheGeometry(section.map(([r,h])=>new V(r,h)),facets,PI/facets)
    const {uv,position}=geo.attributes
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,uv.getX(i)*turn*section[0][0]*.65+x*.5,(y+position.getY(i))*.65)
    }
    mesh(g,geo,m,x,y,z)
  }
  const base=[[1,-.21],[1,.09],[.86,.188],[.86,.25],[.746,.27],[.743,.488],[.83,.565],[.83,.638],[.718,.716],[.718,.83],[.643,.89]]
  const cap=[[.51,0],[.534,.13],[.629,.15],[.653,.219],[.597,.267],[.762,.54],[.83,.578],[.83,.69],[.742,.731],[.86,.8],[.86,.91],[.48,.941]]
  function pier(close:T.Group,x:number,z:number,spring:number,broken=false){
    mould(close,stone,x,0,z,base,8)
    round(close,stone,x,.874,z,.648,.65,.038,8).rotation.y=PI/8
    const top=broken?spring:spring-.89
    mould(close,marble,x,0,z,[[.57,.859],[.475,top]],12)
    const flutes=mobile?6:8
    for(let j=0;j<flutes;j++){
      const a=j*turn/flutes,s=Math.sin(a),c=Math.cos(a)
      const xx=x+s*.472,zz=z+c*.472
      const end=top+(broken?.39*rand()-.195:0)
      const r=j%2===0?.139:.097
      mould(close,j%2?marble:stone,xx,0,zz,
        [[r*1.37,.812],[r*1.37,.95],[r,1.053],[r,end]],8)
      if(broken){
        const chunk=mesh(close,new T.DodecahedronGeometry(.176),marble,xx,end,zz)
        chunk.scale.y=.61+rand()*.52;chunk.rotation.set(rand(),a,rand())
        continue
      }
      // Stiff-leaf capital. The leaves lean out from the clustered shafts.
      const leaf=mesh(close,new T.OctahedronGeometry(.139),stone,x+s*.67,top+.367,z+c*.67)
      leaf.scale.set(.94,2.03,.77);leaf.rotation.order='YXZ';leaf.rotation.set(.41,a,0)
      round(close,gilding,xx,1.079,zz,r*1.03,r*1.12,.057,8)
      const jewel=mesh(close,new T.OctahedronGeometry(.081),enamel,x+s*.636,1.568,z+c*.636)
      jewel.rotation.y=a;jewel.scale.set(.8,1.87,.7)
    }
    if(broken)round(close,marble,x,top-.029,z,.505,.517,.077,12)
    else{
      mould(close,stone,x,top,z,cap,8)
      mould(close,gilding,x,top,z,[[.804,.57],[.856,.615],[.856,.655]],8)
      mould(close,marble,x,1.247,z,[[.589,0],[.657,.037],[.657,.131],[.61,.19]],12)
      round(close,gilding,x,1.329,z,.677,.677,.046,12).rotation.y=PI/12
      for(const h of [2.35,3.42])if(h<top){
        mould(close,stone,x,h,z,[[.535,0],[.63,.041],[.63,.117],[.55,.154]],12)
      }
    }
    round(close,gilding,x,.563,z,.843,.837,.041,8).rotation.y=PI/8
  }

  // Two circular arcs meet at a pointed crown. Each wedge is cut along
  // radial joints so the spring line stays vertical above the capital.
  function arch(g:T.Group,x:number,z:number,span:number,y:number,rise:number,width:number,side=false,detail=false){
    const radius=(span*span+rise*rise)/(2*span)
    const angle=Math.acos(1-span/radius)
    const point=(s:number,a:number,r:number,depth=0)=>{
      const offset=s*(span-radius+r*Math.cos(a))
      return [x+(side?depth:offset),y+r*Math.sin(a),z+(side?offset:depth)]
    }
    const n=detail?8:5
    for(const s of [-1,1]){
      for(let j=0;j<n;j++){
        const geo=new T.BoxGeometry(1,1,1)
        const {position,uv}=geo.attributes
        for(let i=0;i<position.count;i++){
          const u=position.getX(i),v=position.getY(i)
          const a=angle*(j+.5+v*.973)/n
          const r=radius+s*u*width
          const [xx,yy,zz]=point(s,a,r,position.getZ(i)*width*1.071*(side?-1:1))
          position.setXYZ(i,xx,yy,zz)
          uv.setXY(i,uv.getX(i)*width*.75+j*.19,uv.getY(i)*.48+j*.22)
        }
        geo.computeVertexNormals()
        mesh(g,geo,detail&&j%3===1?marble:stone)
      }
      const curve=(r:number,depth:number)=>Array.from({length:6},(_,i)=>point(s,i*angle/5,r,depth))
      tube(g,marble,curve(radius-width*.52,0),width*.205,9)
      if(detail){
        tube(g,stone,curve(radius+width*.28,width*.546),width*.159,12)
        tube(g,gilding,curve(radius-width*.29,width*.546),width*.051,12)
      }
    }
    const key=mesh(g,new T.OctahedronGeometry(width*.67),detail?gilding:stone,x,y+rise,z)
    key.scale.set(1,1.69,1)
  }

  function oculus(x:number,y:number,z:number,r:number){
    // The glass and mouldings have separate depths so the rim reads in profile.
    mesh(aisle,new T.CircleGeometry(r,64),enamel,x,y,z-.03)
    mesh(aisle,new T.PlaneGeometry(r*2,r*2),glass,x,y,z)
    for(const [i,a] of [1.069,.986,.948,.607,.225].entries()){
      mesh(aisle,new T.TorusGeometry(r*a,r*[.086,.029,.014,.012,.019][i],6,56),
        i%2?gilding:stone,x,y,z+.046)
    }
    for(let i=0;i<12;i++){
      const a=i*turn/12
      const dx=Math.sin(a),dy=Math.cos(a)
      const inset=mesh(aisle,new T.OctahedronGeometry(.078*r),gilding,x+r*1.059*dx,y+r*1.059*dy,z+r*.104)
      inset.rotation.z=-a;inset.scale.set(.74,1.69,.84)
      mesh(aisle,new T.TorusGeometry(.097*r,.012*r,4,14),gilding,x+dx*.693*r,y+dy*.693*r,z+.024)
    }
    glow(apse,halo,x,y,z+.09,r*3.11,0x7db7ff,.34)
  }
  function lancet(g:T.Group,x:number,y:number,z:number,h:number,angle=0){
    const path=new T.Shape()
    path.moveTo(-.42,0);path.lineTo(-.42,h*.72)
    path.quadraticCurveTo(-.39,h*.89,0,h)
    path.quadraticCurveTo(.39,h*.89,.42,h*.72)
    path.lineTo(.42,0)
    const geo=new T.ShapeGeometry(path,5)
    const {uv,position}=geo.attributes
    for(let j=0;j<uv.count;j++)uv.setXY(j,position.getX(j)+.5,position.getY(j)/h)
    mesh(g,geo,panes,x,y,z).rotation.y=angle
    box(g,waterlight,x,y+h*.32,z,.046,h*.64,.071).rotation.y=angle
    for(const dy of [.16,.51,.68])box(g,gilding,x,y+dy*h,z,.87,.054,.08).rotation.y=angle
  }

  const bays=[-7.2,-3.55,.35,4.3,8.1]
  const batches=[close,aisle,far]
  const pillars=new Set([close])
  function sideGallery(s:number){
    // Cancel the apse's rearward travel for the two longitudinal galleries.
    const close=layout.bay(apse,s,1),aisle=layout.bay(apse,s,1),far=layout.bay(upper,s,1)
    batches.push(close,aisle,far)
    pillars.add(close)
    for(const [i,z] of bays.entries()){
      const broken=i>2||(i===2&&s===1)
      const x=s*7.8
      pier(close,x,z,broken?1.65+rand()*.84:5.14,broken)
      if(i<2 && !(i===1&&s===1)){
        arch(aisle,x,(z+bays[i+1])*.5,(bays[i+1]-z)*.5,5.14,2.78,.47,true)
      }
      // Two rows behind the broken near arcade conceal the old stage edge.
      const rear=s*12.89
      round(aisle,marble,rear,2.1,z,.419,.681,8.97,10)
      for(const y of [.24,2.18,5.28])round(aisle,stone,rear,y,z,.694,.737,.25,8)
      if(i<4){
        const middle=(z+bays[i+1])*.5
        arch(aisle,rear,middle,(bays[i+1]-z)*.5,5.32,2.34,.51,true)
        for(const sign of [-1,1])lancet(aisle,17.83*s,1.42,middle+sign*.57,4.7,-s*PI/2)
      }
      if(!mobile){
        box(far,marble,s*17.75,4.36,z,.69,15,.63)
        for(const off of [-.23,.23]){
          tube(far,stone,[[x+off,5.07,z],[s*8.27+off,6.68,z],[s*9.28,7.83,z],
            [s*10.38,8.45,z],[s*11.42,7.85,z],[rear,5.12,z]],.13,13)
        }
      }
    }
    box(aisle,shadow,18.35*s,3.42,-.62,.92,15,35)
    box(aisle,shadow,s*14.76,-1.79,-1.5,6.71,2.84,26)
    // A stair on the intact side and a half-submerged collapsed flight opposite.
    for(let j=0;j<(s<0?18:7);j++){
      const h=s<0?.137*j:-.17*j
      const block=box(aisle,stone,s*(7.32+j*.294),h-.11,-1.63,.328,.264,2.75)
      if(s>0)block.rotation.x=(rand()-.5)*.26
      if(j%3===0){
        for(const z of [-3.046,-.215])round(aisle,marble,s*(7.4+j*.294),h-.196,z,.206,.276,.946,8)
      }
    }
    box(aisle,shadow,s*14.37,.78,-1.63,4.22,3.12,3.01)
    for(let j=0;j<7;j++){
      const z=1.74+j*.665
      const ruin=box(aisle,stone,s*(9.47+rand()*.52),-.7-rand()*.73,z,.69,.71,1.23)
      ruin.rotation.set(rand()*.56,rand(),rand()*.98)
    }

  }
  const upper=far
  for(const s of [-1,1]){
    sideGallery(s)
    for(const x of [2.39,5.94])pier(close,s*x,-7.5,4.62)
    arch(aisle,4.165*s,-7.5,1.782,4.62,2.49,.42,false,true)
    // Recessed chapel behind each statue. Its grille sits on the distant
    // landing, leaving the central rose fully visible from the arena.
    fixture('large_iron_gate',s*4.26,1.22,-11.45)
    fixture('brass_candleholders',s*5.62,.1,-5.76)
    for(let j=-1;j<=1;j++)lancet(aisle,s*4.26+j*1.02,1.23,-12.83,j===0?5.28:4.72)
    box(aisle,shadow,s*4.27,3.48,-13.31,3.89,13.62,.86)
    box(aisle,marble,s*4.14,.333,-9.72,3.52,1.31,3.46)
    for(let j=0;j<4;j++){
      const z=-8.18-j*.327
      box(aisle,stone,s*4.19,.657+j*.15,z,3.49,.239,.35)
    }
    for(const dx of [2.71,6.71,10.71,14.71]){
      round(aisle,marble,s*dx,3.55,-13.79,.59,.743,15.76,10)
      if(!mobile){
        arch(far,s*(dx+2),-13.8,2.01,5.79,3.63,.57)
        for(const y of [2.51,5.79,9.97])round(far,stone,s*dx,y,-13.79,.87,.87,.341,10)
      }
    }
    if(!mobile){
      for(const z of [-7.49,-3.55]){
        // Crossed vaults meet above and behind the actors, never across
        // the front sightline even at the steepest combat camera tilt.
        const path=[[s*7.8,5.03,z],[s*7.35,7.24,z-.42],[s*5.94,9.31,z-1.33],
          [s*2.87,11.13,z-2.18],[0,12.44,z-2.51]]
        tube(far,marble,path,.317,15)
        tube(far,stone,path.map(([x,y,zz])=>[x,y-.21,zz+.261]),.136,14)
      }
      for(let j=0;j<7;j++){
        const x=s*(2.7+j*2.3)
        lancet(far,x,5.13,-17.09,6.71)
        round(far,marble,x+s*1.085,6.98,-17.3,.24,.43,14,8)
      }
    }
  }
  arch(aisle,0,-7.49,2.38,4.62,3.45,.496,false,true)
  arch(aisle,0,-13.63,2.83,5.57,3.35,.57,false,true)
  for(let j=0;j<9;j++)box(aisle,stone,0,.747+.083*j,-9.13-j*.39,4.76,.243,.419)
  box(aisle,shadow,0,3.37,-14.81,5.56,13.67,.79)
  oculus(0,4.144,-14.18,2.49)
  box(aisle,shadow,0,4.28,-17.93,36,23,1.47)
  if(!mobile){
    for(const y of [8.91,9.27,10.14])box(far,stone,0,y,-13.54,34.71,.235,.719)
    for(let j=-8;j<=8;j++){
      round(far,stone,j*1.97,9.6,-13.6,.12,.176,1.11,8)
    }
  }
  for(const g of batches){
    for(const obj of g.children){
      if(!(obj instanceof T.Mesh)||!(obj.geometry instanceof T.BoxGeometry))continue
      const {position,normal,uv}=obj.geometry.attributes
      const scale=obj.material===shadow?.336:.595
      for(let i=0;i<uv.count;i++){
        const x=position.getX(i)+obj.position.x,y=position.getY(i)+obj.position.y,z=position.getZ(i)+obj.position.z
        uv.setXY(i,scale*(normal.getX(i)?z:x),scale*(normal.getY(i)?-z:y))
      }
    }
    batch(g,pillars.has(g))
  }
  return (simple:boolean)=>{
    if(far.visible===!simple)return
    far.visible=!simple
    for(const lod of fixtures){
      lod.autoUpdate=!simple
      if(simple){
        lod.levels[0].object.visible=false
        lod.levels[1].object.visible=true
      }
    }
  }
}
