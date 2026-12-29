import * as T from 'three'
import {mulberry32} from '../../game/rng.js'
import {batch,box,mesh,paint,PI,turn,type Art} from './art'
import {starGate} from './starGate'
import {cloudCitadels} from './cloudCitadels'

// Horizontal, tileable banks. Light comes from the top left of each lobe.
// Bake both the relief and the soft edges once, then drift the UVs at altitude.
function cloudBank(){
  const random=mulberry32(3393)
  const w=1024,h=256
  const texture=paint(w,h,c=>{
    const density=new Float32Array(w*h)
    for(let scale=128;scale>=2;scale/=2){
      const nx=w/scale,ny=h/scale
      const grid=Float32Array.from({length:nx*(ny+1)},()=>random()-.5)
      const gain=.72*(scale/128)**.68
      for(let y=0;y<h;y++){
        const row=Math.floor(y/scale)*nx,v=T.MathUtils.smootherstep(y%scale,0,scale)
        for(let x=0;x<w;x++){
          const lo=row+Math.floor(x/scale),hi=row+(Math.floor(x/scale)+1)%nx
          const u=T.MathUtils.smootherstep(x%scale,0,scale)
          const top=T.MathUtils.lerp(grid[lo],grid[hi],u)
          const bottom=T.MathUtils.lerp(grid[lo+nx],grid[hi+nx],u)
          density[y*w+x]+=gain*T.MathUtils.lerp(top,bottom,v)
        }
      }
    }
    const image=c.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,alt=y/h
      const cloud=density[i]+(alt-.44)*1.48
      const edge=density[i]-density[Math.max(0,y-7)*w+(x+w-4)%w]
      const sun=T.MathUtils.clamp(.88-cloud*.93+edge*1.85,.02,1.05)
      const mist=T.MathUtils.smoothstep(cloud,-.12,.17)
      image.data[i*4]=111+sun*129
      image.data[i*4+1]=104+sun*108
      image.data[i*4+2]=163+sun*81
      image.data[i*4+3]=255*mist*T.MathUtils.smoothstep(alt,0,.14)
    }
    c.putImageData(image,0,0)
  })
  texture.wrapS=T.RepeatWrapping
  return texture
}

// The camera looks down at the plaza, so the horizon is below world Y zero.
// Paint the high wisps, daylight and stars at the back of the valley.
function dusk(scene:T.Scene,clouds:T.Texture){
  const random=mulberry32(1920)
  const map=paint(2560,1024,c=>{
    const sky=c.createLinearGradient(0,199,0,555)
    sky.addColorStop(0,'#0f143d');sky.addColorStop(.22,'#343573')
    sky.addColorStop(.43,'#695698');sky.addColorStop(.63,'#c78da9')
    sky.addColorStop(.74,'#fbaf84');sky.addColorStop(1,'#716899')
    c.fillStyle=sky;c.fillRect(0,0,2560,1024)
    function light(x:number,y:number,r:number,color:string){
      const glow=c.createRadialGradient(x,y,0,x,y,r)
      glow.addColorStop(0,color);glow.addColorStop(1,color+'00')
      c.fillStyle=glow;c.fillRect(x-r,y-r,r*2,r*2)
    }
    for(let i=0;i<4100;i++){
      const x=random()*2560,y=117+random()*250
      const size=.6+random()**7*1.85
      c.globalAlpha=(.34+random()*.66)*T.MathUtils.smoothstep(382-y,0,90)
      c.fillStyle=i%4?'#e5ecff':'#ffcba8';c.fillRect(x,y,size,size)
      if(size>2.22){
        c.fillRect(x-2.9,y+.7,8,.7);c.fillRect(x+.7,y-3.4,.7,9)
        light(x,y,7,'#bacaff')
      }
    }
    c.globalAlpha=1
    // A luminous crescent with open sky on its dark side.
    c.save();c.translate(1440,311);c.rotate(.93)
    c.globalCompositeOperation='screen'
    light(7,1,65,'#565284');light(12,1,23,'#b6a6fc')
    c.beginPath();c.arc(0,0,21,-PI/2,PI/2)
    c.bezierCurveTo(14.7,12.7,14.7,-12.7,0,-21)
    c.fillStyle='#fffaff';c.fill();c.restore()
    // The sun should still be visible between the market and the bridge.
    light(1099,402,328,'#df8275');light(1099,402,119,'#ffb867')
    // Feather the bottom of the strips as well as the cloud tops. A straight
    // crop of the opaque underside used to draw a hard line across the sky.
    const strip=document.createElement('canvas')
    strip.width=1024;strip.height=256
    const ctx=strip.getContext('2d')!
    ctx.drawImage(clouds.image,0,0)
    ctx.globalCompositeOperation='destination-in'
    const fade=ctx.createLinearGradient(0,0,0,256)
    fade.addColorStop(0,'white');fade.addColorStop(.56,'white');fade.addColorStop(1,'#fff0')
    ctx.fillStyle=fade;ctx.fillRect(0,0,1024,256)
    for(const [y,size,alpha,width] of [[297,91,.28,717],[327,86,.41,650],[366,150,.8,410],[407,123,.72,734]]){
      c.globalAlpha=alpha
      for(let j=-1;j*width<2560;j++)c.drawImage(strip,(j+size/155)*width,y,width,size)
    }
    c.globalAlpha=1;c.globalCompositeOperation='screen'
    light(1099,402,57,'#ffd583')
    c.fillStyle='#ffffda';c.beginPath();c.arc(1099,402,9,0,turn);c.fill()
    c.translate(1099,402);c.scale(1,.055);light(0,0,128,'#ffe5a6')
  })
  const material=new T.MeshBasicMaterial({map,fog:false,depthWrite:false,toneMapped:false})
  const dome=mesh(scene,new T.PlaneGeometry(256,102.4),material,0,-20,-101)
  dome.renderOrder=-10
}

// The ruined calendar is a real freestanding structure behind the viaduct.
// The disappearing lower arc is hidden by clouds and rock, not by the camera.
function brokenSun(scene:T.Scene){
  const ring=new T.Group()
  ring.position.set(-5.9,-11,-73);ring.rotation.y=.19
  scene.add(ring)
  const random=mulberry32(7421)
  const aged=new T.MeshBasicMaterial({color:0xc87c78,fog:false})
  const gold=new T.MeshBasicMaterial({color:0xffc278,fog:false})
  const rim=new T.MeshBasicMaterial({color:0xffedb4,fog:false})
  for(const [a,length] of [[-.61,.37],[-.22,.63],[.456,.51],[1.12,.49],[1.66,.08],[1.94,.77],[2.74,.62],[3.41,.29]]){
    const radius=11.6+random()*.34
    const lit=a>1
    const count=Math.ceil(length*17)
    mesh(ring,new T.RingGeometry(radius-.49,radius+.38,count,1,a,length),aged,0,0,-.89)
    mesh(ring,new T.RingGeometry(radius-.46,radius+.37,count,1,a,length),lit?gold:aged)
    for(const r of [radius-.53,radius+.46,radius+.73]){
      const hoop=mesh(ring,new T.TorusGeometry(r,.058,5,count,length),lit?rim:gold,0,0,.12)
      hoop.rotation.z=a
    }
    for(let i=0;i<count;i++){
      const u=a+(i+.5)*length/count,r=radius+.17
      box(ring,i%4?aged:rim,Math.cos(u)*r,Math.sin(u)*r,.22,.057,i%4?.77:1.72,.18).rotation.z=u-PI/2
      if(random()>.45){
        box(ring,lit?gold:aged,Math.cos(u)*(r-1.03),Math.sin(u)*(r-1.03),.05,.59,.24,.5).rotation.z=u-PI/2
      }
    }
  }
  for(const a of [.46,1.04,1.54,2.31,2.88]){
    const x=12.55*Math.cos(a),y=12.55*Math.sin(a)
    const tip=mesh(ring,new T.OctahedronGeometry(.45),gold,x,y,.2)
    tip.scale.y=a===1.04?10:6;tip.rotation.z=a-PI/2-.1
    const line=mesh(ring,new T.OctahedronGeometry(.12),rim,x,y,.66)
    line.scale.y=tip.scale.y*3.68;line.rotation.z=tip.rotation.z
  }
  batch(ring)
  // Bake the raking sunset into the distant gilt. The facets on the sunward
  // side stay warm and iridescent as the far edge fades into violet haze.
  for(const part of ring.children){
    if(!(part instanceof T.Mesh))continue
    const {position,normal}=part.geometry.attributes
    const colors=new T.BufferAttribute(new Float32Array(position.count*3),3)
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i)
      const shade=T.MathUtils.smoothstep(x-1.8*normal.getX(i),-9,9)
      const light=(.92-.21*normal.getY(i)-.25*normal.getX(i))*(1+.1*Math.sin(21*x+y))
      colors.setXYZ(i,light*(1.27-.8*shade),light*(1.05-.55*shade),light*(.92+.52*shade))
    }
    part.material.vertexColors=true
    part.geometry.setAttribute('color',colors)
  }
}

function mist(scene:T.Scene,bank:T.Texture){
  const layers=[
    [-67,-15.4,180,18,.97],[-40,-10.9,112,15,.85],
    [-24,-7.8,78,10,.91],[-13,-5.9,56,8,.91],
  ].map(([z,y,w,h,opacity],i)=>{
    const map=bank.clone()
    map.repeat.x=2.25+i*.21
    const material=new T.MeshBasicMaterial({map,fog:false,transparent:true,opacity,depthWrite:false})
    const veil=mesh(scene,new T.PlaneGeometry(w,h),material,0,y,z)
    veil.renderOrder=-8+i
    return map
  })
  return (t:number)=>{
    for(let i=0;i<layers.length;i++)layers[i].offset.x=i*.31+t*(.0016+i*.00058)
  }
}

export function sanctuarySky(scene:T.Scene,art:Art,smoke:T.Texture){
  scene.environment=art.dusk
  scene.environmentIntensity=.64
  scene.fog=new T.Fog(0xbaa5d6,17,91)
  scene.background=new T.Color(0x514c7c)
  const clouds=cloudBank()
  dusk(scene,clouds)
  brokenSun(scene)
  const drift=mist(scene,clouds)
  const falls=cloudCitadels(scene)
  const open=starGate(scene,art,smoke)
  const still=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
  return (t:number,_dt:number)=>{
    const time=still?0:t
    drift(time);falls(time);open(time)
  }
}
