import * as T from 'three'
import {Art,basic,batch,box,glow,mesh,metal,paint,PI,round,turn} from './art'
import {mulberry32} from '../../game/rng.js'
import {puddles,cistern} from './puddles'
import {buildTowerFloor} from './towerFloor'
import {cathedral} from './cathedral'
import {CourtScenery} from './courtScenery'
import {courtApron} from './courtApron'
import type {Court} from './courts'

function dial(){
  return paint(2048,2048,c=>{
    c.translate(1024,1024)
    const ring=(x:number,y:number,r:number,w=2)=>{
      c.lineWidth=w;c.beginPath();c.arc(x,y,r,0,turn);c.stroke()
    }
    c.strokeStyle='#deaf71';c.fillStyle='#ffdc92'
    for(const r of [49,110,116,358,364,578,852,860,931,938])ring(0,0,r,r===931?6:2)
    for(let i=0;i<120;i++){
      c.rotate(turn/120)
      c.fillRect(-1,865,2,i%5?14:49)
      if(i%15)continue
      c.beginPath();c.moveTo(0,-817);c.lineTo(85,0);c.lineTo(0,817);c.lineTo(-85,0);c.closePath();c.stroke()
      ring(0,578,205);ring(0,578,41,4);ring(0,578,33)
      c.save();c.translate(0,578);c.rotate(PI/4);c.fillRect(-10,-10,20,20);c.restore()
      ring(0,899,18,4)
    }
    // Wear through the brass away from the engraving.
    const rand=mulberry32(214)
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<9300;i++){
      c.globalAlpha=rand()*.89;c.fillRect(rand()*2048-1024,rand()*2048-1024,rand()*17,rand()*17)
    }
  })
}
// The dark lead lines separate panes, leaving real gaps in the light on the floor.
function tracery(){
  return paint(1024,1024,c=>{
    const rand=mulberry32(493)
    c.translate(512,512)
    c.shadowColor='#b3dcff'
    c.shadowBlur=5
    function glass(x:number,y:number,r:number){
      c.beginPath()
      c.arc(x,y,r,0,turn)
      c.fill()
    }
    for(let i=0;i<12;i++){
      c.rotate(turn/12)
      const pane=c.createLinearGradient(0,113,0,294)
      pane.addColorStop(0,'#ffca71')
      pane.addColorStop(.26,'#e3f6ff')
      pane.addColorStop(.69,i%3===0?'#a799fe':'#57ceff')
      pane.addColorStop(1,'#2361d4')
      c.fillStyle=pane
      c.globalAlpha=.8+.2*rand()
      // Broken panes throw asymmetrical shadows through the aperture.
      if(i!==2&&i!==7){
        c.beginPath()
        c.moveTo(0,113)
        c.bezierCurveTo(-61,209,-74,266,0,293)
        c.bezierCurveTo(74,266,61,209,0,113)
        c.fill()
        c.lineWidth=5;c.strokeStyle='#e7a755';c.stroke()
        c.beginPath();c.moveTo(-41,210);c.lineTo(41,210)
        c.moveTo(0,133);c.lineTo(0,283)
        c.strokeStyle='#133050';c.lineWidth=4;c.stroke()
      }
      c.fillStyle=i%2?'#5098d0':'#df9659'
      glass(0,355,48)
      c.fillStyle='#192755';glass(0,355,31)
      c.fillStyle='#c1eaff'
      for(const dx of [-11,11])for(const dy of [-11,11])glass(dx,355+dy,10)
      if(i===6||i===7)continue
      c.beginPath()
      c.moveTo(-18,415)
      c.lineTo(0,473)
      c.lineTo(19,415)
      c.fill()
      c.save()
      c.rotate(PI/12)
      c.fillStyle=i%2?'#5278f3':'#bd94ff'
      c.beginPath()
      c.moveTo(0,204)
      c.lineTo(-30,328)
      c.lineTo(0,391)
      c.lineTo(30,328)
      c.fill()
      c.fillStyle=i%2?'#5e9fe5':'#969ad8';glass(0,433,33)
      c.fillStyle='#f1c777';glass(0,433,15)
      c.strokeStyle='#173460';c.lineWidth=5
      c.beginPath();c.moveTo(-29,433);c.lineTo(29,433)
      c.moveTo(0,270);c.lineTo(0,462);c.stroke()
      c.restore()
    }
    c.fillStyle='#ffdd95';glass(0,0,33)
    c.fillStyle='#9eefff'
    for(let i=0;i<8;i++){
      c.rotate(PI/4)
      glass(0,69,22)
    }
    c.strokeStyle='#bedaf3'
    c.lineWidth=6
    for(const r of [104,115,302,407,478,496]){
      c.beginPath()
      c.arc(0,0,r,0,turn)
      c.stroke()
    }
    for(let i=0;i<96;i++){
      c.rotate(turn/96)
      c.fillStyle=i%2?'#d19052':'#6dbfff'
      c.fillRect(-4,479,8,16)
    }
    c.globalCompositeOperation='destination-out'
    c.shadowBlur=0
    for(let i=0;i<3300;i++){
      c.globalAlpha=.18+rand()*.35
      c.fillRect(rand()*1024-512,rand()*1024-512,rand()*14,rand()*10)
    }
  })
}
function ground(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,d:number,angle=0){
  const plane=mesh(p,new T.PlaneGeometry(w,d),m,x,y,z)
  plane.rotation.order='YXZ';plane.rotation.set(-PI/2,angle,0)
  return plane
}
function projection(t:T.Texture,color:number,opacity:number){
  return new T.MeshBasicMaterial({color,map:t,transparent:true,blending:T.AdditiveBlending,opacity,depthWrite:false})
}

// Paint onto the fabric's UVs so the thread follows every pleat and broken hem.
function brocade(){
  return paint(320,1120,c=>{
    const fray=mulberry32(930)
    const dye=c.createLinearGradient(0,0,0,1120)
    dye.addColorStop(0,'#21162e')
    dye.addColorStop(.51,'#4c2868')
    dye.addColorStop(1,'#271d34')
    c.fillStyle=dye
    c.fillRect(0,0,320,1120)
    c.translate(160,535)
    c.strokeStyle='#dcaf66'
    c.lineWidth=4
    c.strokeRect(-142,-512,284,1003)
    c.lineWidth=2
    c.strokeRect(-134,-505,268,987)
    for(const r of [38,87,98]){
      c.beginPath()
      c.arc(0,0,r,.22,turn-.22)
      c.lineWidth=r===87?6:3
      c.stroke()
    }
    for(let i=0;i<8;i++){
      const length=i%2?72:i%4?122:191
      c.fillStyle=i%2?'#ac7445':'#ebc687'
      c.beginPath()
      c.moveTo(0,1)
      c.lineTo(-14,23)
      c.lineTo(0,length)
      c.lineTo(14,23)
      c.fill()
      c.rotate(PI/4)
    }
    for(let j=0;j<46;j++){
      c.fillStyle='#cb9565'
      for(const x of [-129,121])c.fillRect(x,j*20-478,8,3)
    }
    c.fillStyle='#17152a'
    for(let i=0;i<3500;i++){
      c.globalAlpha=.12+fray()*.42
      c.fillRect(fray()*320-160,fray()*1120-535,fray()*5,fray()*22)
    }
  })
}

function columns(hall:T.Group,art:Art,layout:CourtScenery){
  // Keep the apse separate from the aisle batch. The forge door sits at
  // the same landing, with its own back wall, lintel and buttresses.
  const p=layout.bay(hall,0,-1),front=layout.bay(hall,0,1)
  const apse=new T.Group()
  apse.name='Chapel apse'
  p.add(apse)
  const salt=mulberry32(839)
  const stone=art.surface('rock',0x7189a5,.17,.84)
  const slab=art.surface('stone',0xb5c1cf,.15,.85)
  const dark=art.surface('brick',0x4d617f,.1,.92)
  const bronze=art.surface('rust',0xbda175,.62,.55)
  const chain=metal(0x493c32,.53,.73)
  const fabric=art.textures.cloth
  const flags=new T.MeshStandardMaterial({map:brocade(),normalMap:fabric.normalMap,
    roughnessMap:fabric.roughnessMap,side:T.DoubleSide,metalness:.12,roughness:.93})
  const chipped=art.surface('rubble',0x768191,.09,.97)

  function banner(apse:T.Group,x:number,z:number,side:number,drop:number){
    const cloth=new T.PlaneGeometry(1.08,3.8,20,24), pos=cloth.attributes.position
    for(let k=0;k<pos.count;k++){
      const u=pos.getX(k),v=pos.getY(k)
      const tail=Math.max(0,1-v-.92)
      pos.setX(k,u+Math.sin(v*1.7)*.075*tail)
      pos.setZ(k,Math.sin(13*u+.51*v)*.087*Math.min(1,(1.9-v)*4)+tail*.09)
      if(v<-1.82)pos.setY(k,v+Math.abs(u)*.84+salt()*.39)
    }
    cloth.computeVertexNormals()
    const yaw=-side*.67
    mesh(apse,cloth,flags,x,drop,z).rotation.y=yaw
    const dx=Math.sin(yaw),dz=Math.cos(yaw)
    box(apse,bronze,x,drop+1.9,z,1.39,.061,.065).rotation.y=yaw
    for(const s of [-1,1]){
      mesh(apse,new T.OctahedronGeometry(.087),bronze,x+s*dz*.68,drop+1.9,z-s*dx*.68)
    }
  }

  const sides=[-1,1].map(s=>layout.bay(hall,s))
  const galleries=[-1,1].map(s=>layout.bay(apse,s,1))
  for(const [k,side] of [-1,1].entries()){
    const aisle=galleries[k]
    const x=7.8*side
    banner(aisle,x-side*.655,-3.1,side,2.38)
    if(side<0)banner(aisle,x-side*.692,.74,side,2.45)
    for(let j=0;j<29;j++){
      const u=j/28
      const link=mesh(aisle,new T.TorusGeometry(.073,.015,5,10),chain,
        side*(7.41-.16*Math.sin(PI*u)),1.44-.99*Math.sin(PI*u),.77+u*3.08)
      link.scale.y=1.52
      link.rotation.order='YXZ'
      link.rotation.set(0,PI*(j%2?.27:.622),1.57-.7*Math.cos(PI*u))
    }
    for(let i=0;i<6;i++)box(p,slab,side*4.95,-.13+i*.14,-6.55-i*.32,5.88,.32,.37)
    for(let i=0;i<8;i++){
      box(front,dark,side*(i+.5)*.95,-1.6,6.32,.93,3.2,.54)
      const y=salt()*.21
      box(front,stone,side*(i+.5)*.95,y,6.38,.925,.32,.62).rotation.z=(salt()-.5)*.15
    }
    for(let i=0;i<19;i++){
      const xx=side*(7.54+salt()*.18),zz=i*.69-6.2
      box(sides[k],slab,xx,-.315,zz,.43,.72+salt()*.145,.676).rotation.x=salt()*.12-.06
    }
  }
  // Segmented risers break up long strips of repeating marble.
  for(let i=0;i<6;i++){
    const y=.03+i*.17,z=-6.22-i*.29
    for(let j=-2;j<=2;j++){
      box(p,slab,j*.91,y+salt()*.02,z,.899,.23,.34)
      if(i%2===0)box(p,bronze,j*.91,y+.078,z+.17,.882,.022,.027)
    }
  }
  box(p,dark,0,.5,-8.25,4.6,.75,1.52)
  const moss=metal(0x3a4d2f,.96,0)
  for(let i=0;i<272;i++){
    const scale=.032+salt()**3*.22
    const x=(salt()<.5?-1:1)*(6.04+salt()*1.58)
    const z=salt()*11.9-6.2
    const k=x<0?0:1
    const o=mesh(sides[k],new T.DodecahedronGeometry(scale),i%4?chipped:stone,x,.018,z)
    o.rotation.set(salt(),salt(),salt())
    o.scale.set(1.44,.65,1)
    if(i%5===0){
      for(let j=0;j<4;j++){
        const sprig=mesh(galleries[k],new T.OctahedronGeometry(.12),moss,x+salt()*.23,.085,z+salt()*.35)
        sprig.scale.set(.4,.28,1.64)
        sprig.rotation.set(-.41,salt()*turn,.04)
      }
    }
  }
  // Project a common stone scale onto box faces before batching. In the
  // close-up camera a unit UV square stretched a whole course across a riser.
  const batches=[p,front,...sides,...galleries]
  for(const group of batches)for(const piece of group.children){
    if(!(piece instanceof T.Mesh)||!(piece.geometry instanceof T.BoxGeometry))continue
    if(piece.material!==slab&&piece.material!==dark&&piece.material!==stone)continue
    const {position,normal,uv}=piece.geometry.attributes
    const scale=piece.material===slab?.51:.28
    for(let i=0;i<position.count;i++){
      const x=position.getX(i)+piece.position.x,y=position.getY(i)+piece.position.y,z=position.getZ(i)+piece.position.z
      uv.setXY(i,scale*(normal.getX(i)!==0?z:x),scale*(normal.getY(i)!==0?-z:y))
    }
  }
  for(const group of batches)batch(group,true)
  return {apse,galleries}
}

// Bake large-scale contact darkening in floor space. This also gives touch
// devices readable column bases when depth-based shading is turned off.
function footing(scene:T.Object3D){
  const contact=paint(1024,896,c=>{
    c.translate(512,448)
    c.scale(64,64)
    function shadow(x:number,z:number,w:number,h:number,strength:number){
      c.save()
      c.translate(x,z)
      c.scale(w,h)
      const falloff=c.createRadialGradient(0,0,.1,0,0,1)
      falloff.addColorStop(0,'rgba(3,10,22,'+strength+')')
      falloff.addColorStop(1,'rgba(3,10,22,0)')
      c.fillStyle=falloff
      c.fillRect(-1,-1,2,2)
      c.restore()
    }
    for(const side of [-1,1]){
      shadow(7.65*side,0,3.22,14,.51)
      shadow(4.1*side,-6.67,3.76,1.94,.57)
      for(const z of [-7.2,-3.55,.35,4.3])shadow(7.8*side,z,2.8,2.4,1)
      for(const z of [-3.55,.35,4.3])shadow(6.89*side,z+.28,1.21,.65,.68)
    }
    shadow(0,-6.46,6.3,1.2,.78)
    shadow(0,6.31,11.2,1,.61)
  })
  const mat=new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false})
  const shade=ground(scene,mat,0,.007,0,16,14)
  shade.renderOrder=-2
  return shade
}

// A window casts bright panes separated by dark lead. Reusing the glass
// texture itself would also project its gilded bars as lines of light.
function windowPool(){
  return paint(768,1024,c=>{
    const rand=mulberry32(804)
    c.translate(384,253)
    const falloff=c.createLinearGradient(0,136,0,764)
    falloff.addColorStop(0,'#ecf5ff')
    falloff.addColorStop(.49,'rgba(192,218,255,.55)')
    falloff.addColorStop(1,'rgba(160,210,255,0)')
    c.fillStyle=falloff
    for(let i=-4;i<=4;i++){
      const x=i*55,y=216-i*i*8
      const width=i%2?39:44
      c.globalAlpha=.71+.26*rand()
      c.beginPath()
      c.moveTo(x-width/2,y)
      c.lineTo(x+width/2,y)
      c.lineTo(x*1.36+width*.69,769)
      c.lineTo(x*1.36-width*.69,769)
      c.fill()
    }
    c.globalCompositeOperation='destination-out'
    c.globalAlpha=1
    c.fillStyle='#000'
    c.beginPath();c.arc(0,0,239,0,turn);c.fill()
    c.fillRect(-350,322,700,12)
    c.fillRect(-350,518,700,18)
    c.globalCompositeOperation='source-over'
    c.fillStyle='#edf6ff'
    c.shadowBlur=9;c.shadowColor='#e3f1ff'
    for(let i=0;i<12;i++){
      c.rotate(PI/6)
      c.globalAlpha=.66+rand()*.28
      c.beginPath();c.moveTo(0,41)
      c.bezierCurveTo(-10,74,-71,167,0,195)
      c.bezierCurveTo(71,167,10,74,0,41)
      c.fill()
      c.beginPath();c.arc(0,214,12,0,turn);c.fill()
    }
    c.beginPath();c.arc(0,0,28,0,turn);c.fill()
    c.shadowBlur=0
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<2540;i++){
      c.globalAlpha=rand()*.64
      c.fillRect(rand()*610-305,rand()*1024-253,rand()*19,rand()*5)
    }
  })
}

function moonbeams(scene:T.Object3D){
  const shaft=paint(512,128,c=>{
    const g=c.createLinearGradient(0,0,512,0)
    const stops=[[0,0],[.1,.12],[.15,.45],[.168,.24],[.2,.07],[.26,.51],[.27,.06],[.3,.15],
      [.44,.39],[.53,.81],[.56,.9],[.59,.14],[.75,.49],[.78,.09],[.8,.61],[.94,.08],[1,0]]
    for(const [k,a] of stops)g.addColorStop(k,'rgba(229,242,255,'+a+')')
    c.fillStyle=g
    c.fillRect(0,0,512,128)
    c.globalCompositeOperation='destination-in'
    const fade=c.createLinearGradient(0,0,0,128)
    fade.addColorStop(0,'transparent')
    fade.addColorStop(.44,'rgba(255,255,255,.64)')
    fade.addColorStop(.77,'#fff')
    fade.addColorStop(.94,'rgba(255,255,255,.36)')
    fade.addColorStop(1,'transparent')
    c.fillStyle=fade
    c.fillRect(0,0,512,128)
  })
  const mist=projection(shaft,0xd4e6ff,.14)
  const beams=new T.Group()
  beams.name='Clerestory light'
  scene.add(beams)
  // Stagger the endpoints along the projected window. A shallow fan keeps
  // several beams visible even under the steep overhead combat camera.
  for(const [x,z,w] of [[.68,.26,3.28],[2.42,-1.67,2.91],[2.65,.62,.87],[-5.97,-1.87,1.54]]){
    const geo=new T.PlaneGeometry(1,1)
    const pos=geo.attributes.position
    for(let i=0;i<4;i++){
      const high=pos.getY(i)+.5
      const across=pos.getX(i)*w*(1-high*.55)
      pos.setXYZ(i,x+across+high*4.33,.022+high*4.51,z+across*.39-high*5.26)
    }
    geo.computeVertexNormals()
    mesh(beams,geo,mist)
  }
  batch(beams)
  return (forge:boolean,simple:boolean)=>{
    beams.scale.x=forge?-1:1
    beams.position.z=forge?-1.4:0
    mist.opacity=(forge?.121:.116)*(simple?.66:1)
    mist.color.setHex(forge?0xc5d6ff:0xd4e6ff)
  }
}

// Liquid metal pours down the outer apse, leaving the central warning area clear.
function sluices(scene:T.Object3D,art:Art,halo:T.Texture,layout:CourtScenery){
  const group=new T.Group()
  const uniforms={
    clock:{value:0}, intensity:{value:0}, rock:{value:art.textures.rock.normalMap},
  }
  const material=new T.ShaderMaterial({
    name:'Molten spillways',transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms,
    vertexShader:`
      varying vec2 flow;
      void main(){
        flow=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 flow;
      uniform float clock, intensity;
      uniform sampler2D rock;
      void main(){
        float y=flow.y;
        vec2 striation=texture2D(rock,vec2(flow.x*.64,y*.29+clock*.21)).xy-.5;
        float edge=abs(flow.x-.5+striation.r*.26+sin(y*12.+clock*.9)*.024);
        float rim=1.-smoothstep(.1,.34,edge);
        float fall=smoothstep(.0,.11,y)*(1.-smoothstep(.68,.99,y));
        vec3 heat=mix(vec3(1.4,.11,.008),vec3(3.,.87,.11),clamp(rim+striation.g,0.,1.));
        gl_FragColor=vec4(heat,fall*intensity*(1.-smoothstep(.22,.48,edge)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const rear=layout.bay(group,0,-1)
  for(const side of [-1,1]){
    const outlet=layout.bay(group,side)
    for(const [x,z,h,w] of [[5.32,-6.53,4.2,.82],[5.72,-6.55,4.23,.29],[8.49,-.744,2.97,.56]]){
      const mount=x>8?outlet:rear
      mesh(mount,new T.PlaneGeometry(w,h),material,x*side,h*.5,z).rotation.x=-.29
      glow(mount,halo,x*side,.59,z+.45,w*3.98,0xff4009,.67)
    }
  }
  batch(rear)
  scene.add(group)
  return (time:number,phase:number)=>{
    group.visible=phase>=1
    uniforms.intensity.value=.43+phase*.157
    uniforms.clock.value=time
  }
}

export function buildChapel(scene:T.Scene,art:Art,halo:T.Texture){
  const background=new T.Color(0x071520)
  const fog=new T.FogExp2(0x122a42,.029)
  scene.background=background
  scene.environment=art.env
  scene.environmentIntensity=.76
  scene.fog=fog
  const sky=new T.HemisphereLight(0xc1dcff,0x4f4a6f,1.06)
  const moon=new T.DirectionalLight(0xd9eaff,2.86)
  moon.position.set(4,11,-6)
  const mobile=matchMedia('(pointer: coarse)').matches
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  moon.shadow.mapSize.setScalar(mobile?1024:1536)
  moon.castShadow=true
  Object.assign(moon.shadow.camera,{left:-10,right:10,bottom:-10,top:10,near:1,far:36})
  moon.shadow.bias=-.00024;moon.shadow.normalBias=.018
  const key=new T.DirectionalLight(0xffdbb2,1.32);key.position.set(-5,4,3)
  scene.add(sky,moon,key)
  // The forge reuses the nave. The open belfry replaces it entirely.
  const nave=new T.Group()
  nave.name='Chapel and forge'
  scene.add(nave)
  const hall=new T.Group();nave.add(hall)
  const layout=new CourtScenery()
  const {apse,galleries}=columns(hall,art,layout)
  const wet=art.surface('stone',0x748ba1,.18,.75,4,3.5)
  wet.normalScale.set(.55,.55)
  const heat=art.surface('rock',0x464f6a,.27,.75,4,3)
  heat.normalScale.set(.64,.64)
  const floor=ground(nave,wet,0,0,0,15.25,13.35)
  const aprons:T.Group[]=[]
  const water=puddles(scene,art,wet)
  const deck=buildTowerFloor(scene,art,halo)
  const contact=footing(nave)
  const shafts=moonbeams(nave)
  const pours=sluices(nave,art,halo,layout)
  floor.receiveShadow=true
  const pool=cistern(apse,art)
  const below:T.Sprite[]=[]
  for(const side of [-1,1]){
    for(const z of [-2,2.03,3.52]){
      below.push(glow(nave,halo,side*8.18,-.49,z,3.62,0x0dc0f2,.64))
    }
  }
  const rings=ground(nave,new T.MeshStandardMaterial({color:0xffda9a,metalness:.66,roughness:.43,
    transparent:true,map:dial(),depthWrite:false,opacity:.65}),0,.012,0,10.85,10.85,.23)
  rings.receiveShadow=true
  const rose=tracery()
  const panes=projection(windowPool(),0xdfeaff,.34)
  const light=ground(nave,panes,2.32,.016,-2.65,5.83,8.39,-.48)
  const gallery=cathedral(apse,art,halo,rose,layout)
  for(const [k,side] of [-1,1].entries()){
    art.prop(apse,'gothic_statue',side*4.15,.67,-7.32,3.67,-side*.54)
    art.prop(galleries[k],'lantern_chandelier_01',side*6.98,3.4,-4.87,1.41)
  }
  const gold=basic(0xffdd85),wax=metal(0xb98d5d,.87,.04)
  gold.color.multiplyScalar(3.14)
  const brass=metal(0xcf984a,.56,.61)
  const racks=[new T.Group(),layout.bay(apse,0,2),...galleries.map(()=>new T.Group())]
  apse.add(racks[0])
  galleries.forEach((group,i)=>group.add(racks[i+2]))
  const torches:T.PointLight[]=[]
  const flameLight=projection(halo,0xff9743,.65),warmStone=projection(halo,0xff963a,.29)
  const rand=mulberry32(29807)
  for(const [k,s] of [-1,1].entries()){
    for(const [x,z] of [[5.81,-5.97],[6.67,-3.01],[6.78,.2],[6.59,3.8],[5.67,5.98],[2.65,6.01]]){
      const candles=racks[z<-5?0:z>5?1:k+2]
      for(let i=0;i<9;i++){
        const xx=x*s+(rand()-.5)*.82, zz=z+(rand()-.5)*.74,h=.09+rand()*.39
        const radius=.034+rand()*.027
        round(candles,brass,xx,.028,zz,radius*1.56,radius*1.44,.047,8)
        round(candles,wax,xx,h/2,zz,radius*.89,radius,h,8)
        round(candles,gold,xx,h+.062,zz,.003,.034,.132,7).rotation.z=rand()*.26-.13
        // The glowing tip spans only a few pixels, even at the closest zoom.
        mesh(candles,new T.IcosahedronGeometry(.026),gold,xx,h+.022,zz).scale.y=1.31
      }
      mesh(candles,new T.PlaneGeometry(1.87,1.87),flameLight,x*s,.385,z).rotation.x=-.77
      ground(candles,warmStone,x*s,.024,z+.42,.96,2.84)
    }
    for(const z of [-4.62,3.3]){
      const torch=new T.PointLight(0xff8b39,24,7,1.64)
      torch.position.set(s*5.95,1.48,z)
      scene.add(torch);torches.push(torch)
    }
  }
  for(const rack of racks)batch(rack)
  const rifts=new T.Group()
  nave.add(rifts)
  // Branching fissures taper toward the fighting area, keeping warning zones legible.
  const fissures=paint(1536,1344,c=>{
    c.translate(768,672)
    const fracture=(x:number,y:number,a:number,len:number,w:number)=>{
      for(let j=0;j<len;j++){
        const b=a+rand()*1.37-.685,d=8+rand()*23
        const xx=x+Math.sin(b)*d,yy=y+Math.cos(b)*d
        const k=w*(1-j/len)
        c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy)
        c.lineWidth=k*1.8;c.lineCap='round';c.strokeStyle='#ff4208'
        c.shadowColor='#ff4304';c.shadowBlur=k*5;c.stroke()
        c.shadowBlur=0;c.lineWidth=k*.53;c.strokeStyle='#ffda64';c.stroke()
        if(w>3&&j%4===2)fracture(xx,yy,b+1.14,4+rand()*4,k*.27)
        x=xx;y=yy
      }
    }
    for(let i=0;i<28;i++){
      const a=turn*(i+rand()*.54)/28
      fracture(Math.sin(a)*850,Math.cos(a)*740,a+PI,16+rand()*14,5+rand()*8)
    }
  })
  const split=projection(fissures,0xffffff,1)
  ground(rifts,split,0,.023,0,15.21,13.28)
  const dust=new Float32Array(3*(mobile?180:440))
  for(let i=0;i<dust.length;i+=3){
    dust[i]=rand()*19-9.5;dust[i+1]=rand()*5;dust[i+2]=rand()*14-7
  }
  const dots=new T.BufferGeometry();dots.setAttribute('position',new T.BufferAttribute(dust,3))
  const ashes=new T.PointsMaterial({map:halo,color:0xffdb96,size:.061,depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  // The particles keep immutable origins. Send one wind vector to the GPU
  // instead of walking and reuploading all 440 positions every frame.
  const breeze=new T.Vector2()
  ashes.onBeforeCompile=shader=>{
    shader.uniforms.breeze={value:breeze}
    shader.vertexShader='uniform vec2 breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 speed=vec2(.68,1.)+fract(position.zx*vec2(3.1,2.4))*vec2(.88,.7);
      vec2 drift=position.xy+speed*breeze;
      transformed.xy=mod(drift+vec2(9.5,0.),vec2(19.,5.))-vec2(9.5,0.);
    `)
  }
  const airborne=new T.Points(dots,ashes)
  scene.add(airborne)
  let previous=-2,burst=0,simplified=false
  let last:Court|null=null
  return (dt:number,time:number,forge:boolean,phase=forge?1:0,tower=false,court:Court|null=null)=>{
    const state=tower?-1:forge?phase:0
    const simple=mobile||scene.userData.echoLowPower===true
    if(state!==previous||simple!==simplified||last!==court){
      last=court
      layout.fit(tower?null:court)
      const sx=1+2*layout.x/15.25,sz=1+2*layout.z/13.35
      floor.scale.set(sx,sz,1)
      const index=forge?1:0
      if(court&&!tower&&!aprons[index]){
        const apron=courtApron(art,court,forge,15.25*sx*.5,13.35*sz*.5)
        aprons[index]=apron
        hall.add(apron)
      }
      aprons.forEach((apron,i)=>apron.visible=!!court&&!tower&&index===i)
      contact.scale.copy(floor.scale)
      rifts.scale.set(sx,1,sz)
      airborne.scale.set(court?(court.x+2)/9.5:1,1,court?(court.z+1)/7:1)
      // These two materials have private texture transforms (AO shares ARM).
      // Anchor every map at the same centre texel through a change of room.
      for(const surface of [wet,heat]){
        const v=surface===wet?3.5:3
        for(const map of [surface.map,surface.roughnessMap,surface.normalMap]){
          map!.repeat.set(4*sx,v*sz)
          map!.offset.set(2*(1-sx),.5*v*(1-sz))
        }
      }
      burst=state>0&&state>previous&&!still?1:0
      previous=state
      simplified=simple
      nave.visible=!tower
      apse.visible=!forge&&!tower
      gallery(simple)
      shafts(forge,simple)
      panes.opacity=simple?.21:.3
      dots.setDrawRange(0,simple?128:dust.length/3)
      background.setHex(tower?0x172639:forge?0x1e1726:0x0c1724)
      fog.color.setHex(tower?0x4a607a:forge?0x392935:0x24364a)
      fog.density=tower?.024:forge?.03:.027
      scene.environmentIntensity=forge?.71:tower?.69:.68
      sky.color.setHex(tower?0xbfdbff:forge?0xc5d7ff:0xd3e1f5)
      sky.groundColor.setHex(tower?0x795844:forge?0x694449:0x51465b)
      sky.intensity=tower?1.04:forge?.98-phase*.026:.98
      moon.color.setHex(tower?0xb5d9ff:forge?0xb9d3ff:0xd0e7ff)
      moon.intensity=tower?3.26:forge?3.24:3.35
      if(tower)moon.position.set(5,10,-8)
      else moon.position.set(forge?-4.6:5.1,8.8,-8.4)
      const reach=court?Math.hypot(court.x,court.z)+1:10
      if(court)moon.position.multiplyScalar(1.62)
      Object.assign(moon.shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,far:court?53:36})
      moon.shadow.camera.updateProjectionMatrix()
      key.color.setHex(tower?0xffcf98:forge?0xffcd9a:0xffdbb3)
      key.intensity=tower?1.08:forge?1.22:1.21
      for(const l of torches){
        l.color.setHex(tower?0xffb970:0xff9549)
        l.position.x=Math.sign(l.position.x)*(court?court.x+.45:tower?6.7:5.95)
        l.position.y=tower?.83:1.48
        l.distance=court?9.3:7
      }
      rings.visible=!forge
      for(const spot of below){
        spot.material.color.setHex(forge?0xff4e09:0x109bc7)
        spot.position.x=Math.sign(spot.position.x)*(8.18+layout.x)
      }
      ashes.color.setHex(tower?0xb9e8ff:forge?0xff7025:0xffdb8b)
      ashes.size=tower?.076:forge?.067+phase*.019:.064
    }
    burst=Math.max(0,burst-dt*1.62)
    const pulse=burst*Math.sin(PI*burst)
    const clock=still?0:time
    pool(clock,layout.x)
    deck(clock,tower,court)
    rifts.visible=forge
    split.opacity=.45+phase*.096+.29*pulse+Math.cos(clock*4)*.035
    pours(clock,phase)
    water(time,!forge&&!tower,floor.scale.x,floor.scale.y)
    floor.material=forge?heat:wet
    light.visible=!forge
    for(let i=0;i<torches.length;i++){
      torches[i].intensity=tower?10.3+Math.sin(clock*1.6+i):(forge?22+phase*6+pulse*20:20)+1.64*Math.sin(clock*8+i)
    }
    if(!tower&&!forge)flameLight.opacity=.64+Math.sin(clock*6)*.044+Math.sin(clock*9.41)*.026
    if(!still){
      if(tower)breeze.x+=dt*(.76+.22*Math.sin(time*1.43))
      breeze.y+=dt*(tower?.069:forge?.54+.27*phase+pulse*2.71:.105)
    }
  }
}
