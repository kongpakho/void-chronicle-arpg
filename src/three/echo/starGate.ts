import * as T from 'three'
import {mulberry32} from '../../game/rng.js'
import {basic,batch,box,glow,mesh,metal,paint,PI,round,turn,type Art} from './art'

// The bottom of the circular aperture opens into a walkable rectangular sill.
// UVs are planar, so the cascades stay vertical right through the curved edge.
function curtain(gate:T.Group){
  const random=mulberry32(3217)
  const map=paint(256,512,c=>{
    const base=c.createLinearGradient(0,0,256,0)
    base.addColorStop(0,'#6cb4ff');base.addColorStop(.37,'#1a3b85')
    base.addColorStop(.59,'#1d3077');base.addColorStop(1,'#5d9bff')
    c.fillStyle=base;c.fillRect(0,0,256,512)
    for(let i=0;i<170;i++){
      const x=random()*256,y=random()*512,w=random()**3*3+.41,h=random()*330+35
      c.globalAlpha=random()*.58
      for(const top of [y,y-512]){
        const tail=c.createLinearGradient(0,top,0,top+h)
        tail.addColorStop(0,'#a0ecff00');tail.addColorStop(.83,'#78bdff')
        tail.addColorStop(1,'#cdf9ff00')
        c.fillStyle=tail;c.fillRect(x,top,w,h)
      }
    }
    for(let i=0;i<260;i++){
      c.globalAlpha=.75;c.fillStyle='#c3ffff';c.fillRect(random()*256,random()*512,1,random()*4+.6)
    }
  })
  map.wrapT=T.RepeatWrapping
  const arc=new T.Shape()
  arc.absarc(0,2.7,2.18,-PI/3,4*PI/3,false)
  arc.lineTo(-1.09,0);arc.lineTo(1.09,0);arc.closePath()
  const aperture=new T.ShapeGeometry(arc,48)
  const {position,uv}=aperture.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/4.36+.5,position.getY(i)/4.88)
  const sheet=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.93,side:T.DoubleSide,forceSinglePass:true})
  const veil=mesh(gate,aperture,sheet,0,0,-.17)
  veil.renderOrder=-1
  return (t:number)=>{map.offset.y=t*.23}
}

function ring(p:T.Group,m:T.Material,r:number,w:number,z:number,arc=turn,start=0){
  const band=mesh(p,new T.TorusGeometry(r,w,7,Math.max(24,Math.ceil(arc*12)),arc),m,0,2.7,z)
  band.rotation.z=start
  return band
}

// Droplets fall into the threshold while sparks rise in front of the wheels.
// A single dynamic buffer keeps the parallax separate from the painted veil.
function sparks(parent:T.Group,smoke:T.Texture){
  const pos=new T.BufferAttribute(new Float32Array(92*3),3).setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',pos)
  const motes=new T.Points(geometry,new T.PointsMaterial({map:smoke,color:0x7dfbff,size:.17,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  motes.material.color.multiplyScalar(2.3)
  motes.frustumCulled=false;parent.add(motes)
  return (t:number)=>{
    for(let i=0;i<pos.count;i++){
      const u=(i*.618034+t*(.11+.037*Math.sin(i*4.1)))%1
      const radius=.92+Math.sin(PI*u)*.83
      pos.setXYZ(i,radius*Math.sin(i*83.2+.62*t),.1+u*4.55,.26+.48*Math.cos(8*i+u*3))
    }
    pos.needsUpdate=true
  }
}

export function starGate(scene:T.Scene,art:Art,smoke:T.Texture){
  const root=new T.Group()
  root.name='Gate of the lodestar'
  root.position.set(4.4,0,-3.3);root.rotation.y=-.168
  scene.add(root)
  const stone=art.surface('marble',0xf0d7ba,.08,.77)
  const gold=metal(0xffbf69,.32,.69),bronze=metal(0xa76639,.48,.57)
  gold.normalMap=art.textures.steel.normalMap;gold.normalScale.setScalar(.21)
  const iron=art.surface('steel',0x4e4059,.46,.69)
  const light=basic(0xffd78b),star=basic(0x76fcff),blue=basic(0x00bede)
  light.color.multiplyScalar(2.12);star.color.multiplyScalar(3.68)
  const frame=new T.Group()
  root.add(frame)
  // The rises support the pillars only. The centre path stays flush with
  // the plaza all the way through the star gate.
  for(const s of [-1,1]){
    const x=s*2.62
    round(frame,bronze,s*1.15,.48,0,.123,.185,.96,8)
    round(frame,gold,s*1.15,.137,0,.27,.338,.265,8)
    round(frame,gold,s*1.15,.83,0,.181,.174,.12,8)
    for(let j=0;j<5;j++){
      const w=1.84-j*.13,d=3.38-j*.38
      const z=-1.29+d*.5
      box(frame,stone,x*.925,j*.113+.053,z,w,.112,d)
      box(frame,bronze,x*.925,j*.113+.102,z+d*.5,w,.022,.034)
    }
    round(frame,stone,x,2.25,0,.318,.464,3.51,10)
    for(const [y,r,h] of [[.66,.57,.24],[.89,.51,.18],[1.28,.49,.12],[2.63,.418,.166],[3.85,.46,.28],[4.08,.51,.21]]){
      round(frame,stone,x,y,0,r*.92,r,h,10)
      round(frame,gold,x,y+h*.46,0,r,r,.038,10)
    }
    for(let i=0;i<8;i++){
      const a=turn*i/8,u=Math.sin(a),v=Math.cos(a)
      round(frame,i%2?stone:bronze,x+u*.386,2.47,v*.386,.044,.091,2.65,6)
      round(frame,gold,x+u*.345,4.52,v*.345,.007,.089,.931,6)
    }
    round(frame,iron,x,4.77,0,.019,.364,1.24,8)
    round(frame,gold,x,5.36,0,.008,.088,.94,6)
    const post=s*2.29
    round(frame,iron,post,.89,1.01,.19,.302,1.38,8)
    for(const y of [.45,1.47,1.69])round(frame,gold,post,y,1.01,.34,.28,.103,8)
    round(frame,bronze,post,1.64,1.01,.38,.218,.2,8)
    round(frame,light,post,1.97,1.01,.137,.19,.53,8)
    for(let j=0;j<6;j++){
      const a=j*turn/6
      round(frame,bronze,post+.193*Math.sin(a),1.98,1.01+.193*Math.cos(a),.013,.035,.65,5)
    }
    round(frame,iron,post,2.39,1.01,.006,.305,.32,8)
    round(frame,gold,post,2.56,1.01,.006,.055,.46,6)
    glow(root,smoke,post,1.99,1.23,2.1,0xff9737,.82)
    // Short gnomons taper toward the moving globe without crossing the path.
    round(frame,gold,s*1.56,2.7,.15,.011,.062,1.5,7).rotation.z=s*PI/2
    round(frame,bronze,s*2.29,2.7,.013,.167,.244,.67,9).rotation.x=PI/2
    mesh(frame,new T.OctahedronGeometry(.132),light,s*2.29,2.7,.403)
  }
  for(const [r,w,z,material] of [
    [2.265,.155,0,bronze],[2.41,.049,.099,gold],[2.31,.045,.145,gold],
    [2.14,.031,.082,gold],[2.185,.021,.118,light],
  ] as const)ring(frame,material,r,w,z,5*PI/3,-PI/3)
  for(let i=0;i<=80;i++){
    const a=i*PI/48-PI/3,x=Math.cos(a),y=Math.sin(a)
    box(frame,i%5?gold:light,x*2.255,2.7+y*2.255,.16,.025,i%5?.069:.172,.028).rotation.z=a-PI/2
    if(i%10===0){
      const jewel=mesh(frame,new T.OctahedronGeometry(.105),gold,x*2.412,2.7+y*2.412,.158)
      jewel.scale.y=2.61;jewel.rotation.z=a-PI/2
    }
  }
  round(frame,iron,0,5.19,0,.14,.24,.35,10)
  round(frame,gold,0,5.58,0,.008,.141,.61,8)
  mesh(frame,new T.OctahedronGeometry(.17),star,0,5.18,.17)
  batch(frame,true)

  const cascade=curtain(root)
  const stardust=sparks(root,smoke)
  const orbits=[1.89,1.52,.84].map((r,i)=>{
    const pivot=new T.Group(),wheel=new T.Group()
    pivot.position.set(0,2.7,.13);root.add(pivot)
    wheel.position.y=-2.7;pivot.add(wheel)
    ring(wheel,gold,r,i===2?.033:.023,0)
    ring(wheel,bronze,r-.064,.014,0)
    for(let j=0;j<24;j++){
      const a=j*turn/24
      const bead=mesh(wheel,new T.OctahedronGeometry(j%6?.032:.096),j%6?gold:light,
        r*Math.sin(a),2.7+r*Math.cos(a),0)
      bead.scale.y=j%6?1.35:1.86;bead.rotation.z=-a
    }
    batch(wheel)
    return pivot
  })
  const core=new T.Group()
  root.add(core)
  const crystal=mesh(core,new T.OctahedronGeometry(.29),blue)
  crystal.scale.y=1.48
  for(let i=0;i<4;i++){
    const a=i*PI/2
    const tip=mesh(core,new T.OctahedronGeometry(.102),star,.311*Math.sin(a),.311*Math.cos(a),.14)
    tip.rotation.z=-a;tip.scale.y=i%2?2.06:3.17
  }
  mesh(core,new T.OctahedronGeometry(.128),star,0,0,.284)
  batch(core)
  glow(core,smoke,0,0,.32,2.7,0x00eaff,.92)
  const pool=glow(root,smoke,0,.23,.23,3.2,0x59cfff,.94)
  pool.scale.y=.78
  const lamp=new T.PointLight(0x48dfff,6.6,5)
  lamp.position.set(0,1.61,.42);root.add(lamp)
  return (t:number)=>{
    cascade(t);stardust(t)
    orbits[0].rotation.set(.48*Math.sin(t*.38),.69*Math.cos(t*.34),t*.23)
    orbits[1].rotation.set(-.74+.3*Math.cos(t*.51),.73*Math.sin(t*.48),-.4*t,'ZXY')
    orbits[2].rotation.set(.22,.31*Math.sin(t*.72),t*.57)
    core.position.set(0,2.7+.068*Math.sin(t*1.8),.27)
    core.rotation.y=.22*Math.sin(t*1.86)
    lamp.intensity=6.6+1.4*Math.sin(t*2.03)
  }
}
