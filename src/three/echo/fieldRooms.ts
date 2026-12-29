import * as T from 'three'
import {basic,batch,box,glow,mesh,metal,panel,PI,round,turn,type Art} from './art'
import type {Field} from './field'
import {CourtScenery} from './courtScenery'

// Put the masonry beyond the rear edge of the playable floor. The chapel's
// stairs are still visible through the three open bays.
export function arcade(art:Art,smoke:T.Texture,layout=new CourtScenery()){
  const shell=new T.Group(),root=layout.bay(shell,0,-1)
  shell.name='Lunar arcade'
  const stone=art.surface('stone',0x96afc8,.2,.74)
  const edge=art.surface('steel',0xe5af6d,.72,.47)
  const dark=art.surface('brick',0x415674,.2,.86)
  const pearl=basic(0x7afaff)
  pearl.color.multiplyScalar(2)
  for(const x of [-6,-2,2,6]){
    round(root,stone,x,.64,-6.1,.19,.29,1.55,10)
    for(const y of [.21,.41,1.16,1.4]){
      round(root,dark,x,y,-6.1,.37,.41,.16,8)
      round(root,edge,x,y+.096,-6.1,.39,.39,.035,8)
    }
    mesh(root,new T.OctahedronGeometry(.14),pearl,x,1.18,-5.68).scale.y=1.65
  }
  for(const x of [-4,0,4]){
    for(let i=0;i<15;i++){
      const a=i*PI/15+.003,b=(i+1)*PI/15-.003,r=i===7?1.57:1.71
      const block=new T.Shape()
      block.absarc(0,0,1.99,a,b,false)
      block.absarc(0,0,r,b,a,true)
      block.closePath()
      // Flatten the vault above the spring line to fit the high combat camera.
      mesh(root,new T.ExtrudeGeometry(block,{depth:.5,curveSegments:2,bevelEnabled:false}),
        i===7?edge:stone,x,1.43,-6.36).scale.y=.6
    }
    for(const r of [1.73,1.94]){
      mesh(root,new T.TorusGeometry(r,.028,5,40,PI),edge,x,1.43,-5.85).scale.y=.6
    }
    mesh(root,new T.TorusGeometry(1.66,.018,5,40,PI),pearl,x,1.43,-5.93).scale.y=.6
    if(!x)continue
    const h=1.31
    round(root,edge,x,2.16,-6,.02,.02,.5,6)
    mesh(root,new T.TorusGeometry(.62,.03,6,36),edge,x,h,-6)
    mesh(root,new T.TorusGeometry(.5,.095,6,32,PI*1.25),edge,x,h,-6).rotation.z=.875*PI
    mesh(root,new T.OctahedronGeometry(.164),pearl,x,h,-6).scale.y=1.8
    glow(root,smoke,x,h,-5.88,2.8,0x32dbfc,.71)
  }
  // Repeated pools of light keep the aisle legible when the vault is offscreen.
  const water=new T.MeshBasicMaterial({color:0x58faff,transparent:true,opacity:.33,
    blending:T.AdditiveBlending,depthWrite:false})
  function fountain(root:T.Group,x:number,z:number){
    round(root,dark,x,.39,z,.23,.41,.91,8)
    for(const y of [.09,.69,.88])round(root,edge,x,y,z,.42,.39,.078,8)
    round(root,stone,x,.96,z,.47,.32,.14,8)
    round(root,pearl,x,1.04,z,.348,.32,.03,12)
    mesh(root,new T.OctahedronGeometry(.17),pearl,x,1.38,z).scale.y=1.74
    glow(root,smoke,x,1.23,z,3.44,0x2acfff,.82)
    for(const r of [.63,.84,1.3,1.41]){
      const start=x<0?-.48*PI:.52*PI
      mesh(root,new T.RingGeometry(r-.021,r,32,1,start,.96*PI),water,x,.028,z).rotation.x=-PI/2
    }
  }
  for(const side of [-1,1]){
    const wing=layout.bay(shell,side)
    for(const z of [-1.92,2.21])fountain(wing,side*7.02,z)
    batch(wing)
  }
  batch(root)
  return shell
}

// The rear standards carry the same angular motif as the elite floor marker.
export function standards(art:Art,smoke:T.Texture,layout=new CourtScenery()){
  const shell=new T.Group(),root=layout.bay(shell,0,-1)
  shell.name='Copper guard'
  const copper=art.surface('steel',0xd07b40,.62,.51)
  const gold=metal(0xf7c979,.38,.61)
  const velvet=art.surface('cloth',0xa10e20,.07,.95)
  velvet.side=T.DoubleSide
  const ember=basic(0xffaa32)
  ember.color.multiplyScalar(1.65)
  for(const side of [-1,1]){
    const x=4.65*side
    box(root,copper,x,4.55,-6.22,3.1,.1,.12)
    for(const s of [-1,1]){
      mesh(root,new T.OctahedronGeometry(.145),gold,x+s*1.51,4.55,-6.22).scale.x=1.54
      box(root,copper,x+s*1.04,4.93,-6.22,.058,.91,.06)
    }
    // Fold both the cloth and its stitched border along the same ridges.
    for(const offset of [0,-1.03,1.03]){
      const geo=new T.PlaneGeometry(offset?.055:2.32,3.84,offset?2:32,16)
      const p=geo.attributes.position
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)+offset,v=p.getY(i)
        const y=v+Math.max(0,-v-.87)*.65*Math.abs(u)
        p.setXYZ(i,u,y,.08*Math.sin(u*10+.29*y)+(offset?.025:0))
      }
      geo.computeVertexNormals()
      mesh(root,geo,offset?gold:velvet,x,2.58,-6.13)
    }
    mesh(root,new T.TorusGeometry(.61,.037,5,32),gold,x,2.73,-5.98)
    panel(root,gold,[[0,1.24],[.16,.31],[.8,.05],[.16,-.09],[0,-1.25],[-.16,-.09],[-.8,.05],[-.16,.31]],.04,x,2.66,-5.98)
    mesh(root,new T.OctahedronGeometry(.18),ember,x,2.77,-5.88).scale.y=1.71
    glow(root,smoke,x,2.77,-5.76,1.67,0xff6235,.59)
    // Engraving sits below the warning plane at y=.038.
    const inlay=layout.bay(shell,side)
    for(const dz of [-.23,.23])box(inlay,copper,5.84*side+dz,.022,0,.039,.006,10.8)
    for(let i=-5;i<=5;i++){
      box(inlay,gold,5.84*side,.022,i,.23,.008,.23).rotation.y=PI/4
      box(inlay,ember,5.84*side,.028,i,.12,.004,.12).rotation.y=PI/4
    }
    batch(inlay)
  }
  batch(root)
  return shell
}

function pressurePlate(root:T.Group,brass:T.Material,iron:T.Material,smoke:T.Texture){
  const pad=new T.Group()
  root.add(pad)
  const light=basic(0xffffff)
  round(pad,brass,0,.025,0,1.04,1.08,.065,40)
  round(pad,iron,0,.061,0,.978,.992,.032,40)
  for(const r of [.68,.92,1.016]){
    mesh(pad,new T.RingGeometry(r-.023,r,64),r===.68?brass:light,0,.084).rotation.x=-PI/2
  }
  for(let i=0;i<24;i++){
    const a=i*turn/24,x=Math.sin(a),z=Math.cos(a)
    box(pad,i%3?brass:light,.798*x,.083,.798*z,i%3?.024:.075,.013,i%3?.089:.175).rotation.y=a
    if(i%3)continue
    const ray=mesh(pad,new T.OctahedronGeometry(.083),light,.34*x,.095,.34*z)
    ray.scale.set(1,.24,i%6?2.05:3.65)
    ray.rotation.y=a
  }
  round(pad,light,0,.091,0,.17,.19,.021,8)
  batch(pad)
  const flare=glow(pad,smoke,0,.17,0,2.65,0xb597ff,.28)
  const fill=basic(0xffea92)
  const ring=mesh(pad,new T.RingGeometry(1.09,1.156,72,1,PI/2),fill,0,.052)
  ring.rotation.x=-PI/2
  return (p:Field['plates'][number],progress:number,solved:boolean)=>{
    pad.position.set(p.x,0,p.z)
    pad.scale.setScalar(p.radius)
    const active=p.hero||p.echo||solved
    const color=solved?0x7dffb3:p.hero?0xffc556:p.echo?0x42faff:0xb4a2ff
    light.color.setHex(color).multiplyScalar(active?2:1)
    flare.material.color.setHex(color)
    flare.material.opacity=active?.74:.18
    fill.color.setHex(progress?0xffea92:0x66faff)
    ring.geometry.setDrawRange(0,6*Math.round((progress||p.standing/240)*72))
  }
}

export function orrery(art:Art,smoke:T.Texture){
  const root=new T.Group()
  root.name='Twin meridians'
  const brass=art.surface('steel',0xe9b464,.69,.39)
  const iron=art.surface('steel',0x233455,.56,.6)
  const light=basic(0xa890ff)
  const center=new T.Group()
  root.add(center)
  center.position.set(0,2.18,-6.07)
  center.rotation.x=-.43
  for(const side of [-1,1]){
    const x=side*2.21
    round(root,iron,x,.81,-6.32,.105,.275,2.35,8)
    for(const y of [.06,1.86,2.05])round(root,brass,x,y,-6.32,.3,.36,.122,8)
    mesh(root,new T.OctahedronGeometry(.24),light,x,2.45,-6.32).scale.y=1.84
    glow(root,smoke,x,2.4,-6.06,2.09,0x9e6aff,.52)
  }
  batch(root)
  mesh(center,new T.TorusGeometry(1.92,.12,8,72),iron)
  for(const r of [1.81,2.03])mesh(center,new T.TorusGeometry(r,.033,6,72),brass)
  for(let i=0;i<48;i++){
    const a=i*turn/48
    box(center,i%4?brass:light,1.92*Math.sin(a),1.92*Math.cos(a),.119,.042,i%4?.097:.214,.021).rotation.z=-a
  }
  batch(center)
  const orbits=[1.61,1.29,.93].map((r,i)=>{
    const rotor=new T.Group()
    center.add(rotor)
    mesh(rotor,new T.TorusGeometry(r,.037,6,48),brass)
    mesh(rotor,new T.TorusGeometry(r-.072,.012,5,48),light)
    mesh(rotor,new T.IcosahedronGeometry(.13),i===1?brass:light,0,r)
    batch(rotor)
    return rotor
  })
  const core=mesh(center,new T.OctahedronGeometry(.353),light)
  core.scale.y=1.9
  const aura=glow(center,smoke,0,0,.35,4.67,0xbba4ff,.85)
  const left=pressurePlate(root,brass,iron,smoke),right=pressurePlate(root,brass,iron,smoke)
  const link=new T.Group()
  root.add(link)
  box(link,iron,0,.036,0,1,.034,.21)
  for(const z of [-.105,.105])box(link,brass,0,.048,z,1,.02,.025)
  const tracks=[-1,1].map(side=>{
    const bar=box(link,basic(0xfff295),0,.059,0,.5,.014,.066)
    bar.geometry.translate(-side*.25,0,0)
    bar.position.x=side*.5
    return bar
  })
  function draw(field:Field,t:number){
    const [a,b]=field.plates
    const f=field.progress,solved=field.cleared
    left(a,f,solved);right(b,f,solved)
    link.position.set((a.x+b.x)/2,0,(a.z+b.z)/2)
    link.scale.x=Math.hypot(b.x-a.x,b.z-a.z)-a.radius-b.radius
    link.rotation.y=Math.atan2(a.z-b.z,b.x-a.x)
    tracks[0].scale.x=tracks[1].scale.x=f
    tracks[0].visible=tracks[1].visible=f>0
    light.color.setHex(solved?0x81ffd2:0xb89dff).multiplyScalar(1.5+f)
    aura.material.color.copy(light.color)
    for(let i=0;i<orbits.length;i++){
      const a=(i+1)*1.13+t*(i%2?.38:-.32)
      orbits[i].rotation.set((1-f)*Math.sin(a),.54*(1-f)*Math.cos(a),a)
    }
    core.rotation.y=t*.65+f*PI
  }
  return {root,draw}
}
