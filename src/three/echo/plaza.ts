import * as T from 'three'
import {type Art,basic,batch,box,glow,mesh,metal,orb,paint,PI,round,turn} from './art'
import {puddles} from './puddles'
import {mulberry32} from '../../game/rng.js'
import type {Frame,Point} from './combat'

export function townPalette(art:Art){
  const marble=art.surface('marble',0xb3adbb,.072,.72)
  const limestone=art.surface('brick',0xc9baaf,.025,.91)
  const wood=art.surface('wood',0xba7954,.04,.96)
  const oak=art.surface('wood',0xf6c18d,.025,.89)
  const iron=art.surface('steel',0x615970,.56,.69)
  const brass=metal(0xf4bd6e,.36,.66)
  brass.normalMap=art.textures.steel.normalMap
  brass.normalScale.setScalar(.23)
  const bronze=metal(0xa05e32,.48,.52)
  const indigo=art.surface('cloth',0x492667,.036,.93)
  const red=art.surface('cloth',0x852943,.023,.91)
  const amber=basic(0xffad4a),light=basic(0xffe5a4),star=basic(0x9bffff)
  amber.color.multiplyScalar(2.3);light.color.multiplyScalar(3.4);star.color.multiplyScalar(1.78)
  return {marble,limestone,wood,oak,iron,brass,bronze,indigo,red,amber,light,star}
}
export type TownPalette=ReturnType<typeof townPalette>

// Two different alloys either side of each ridge catch the light at dusk.
// The whole wind rose sits below the thin sheet of rainwater.
function compass(parent:T.Group,m:TownPalette){
  const ring=(x:number,z:number,r:number,w:number,material:T.Material=m.brass,y=.009)=>{
    const obj=mesh(parent,new T.RingGeometry(r-w,r,Math.max(16,Math.ceil(58*r))),material,x,y,z)
    obj.rotation.x=-PI/2
  }
  for(const r of [2.99,2.93,2.68,1.89,.67,.61,.273]){
    const w=r===2.93||r===.67?.046:.019
    ring(0,0,r+.026,w+.057,m.iron,.006)
    ring(0,0,r,w)
  }
  for(let i=0;i<96;i++){
    const a=i*turn/96,x=Math.sin(a),z=Math.cos(a)
    const long=i%4===0
    box(parent,long?m.brass:m.bronze,2.79*x,.012,2.79*z,long?.032:.015,.005,long?.163:.077).rotation.y=a
    if(i%12)continue
    const len=i%24===0?2.4:1.28
    for(const side of [-1,1]){
      const tri=new T.Shape()
      tri.moveTo(0,0)
      tri.lineTo(.24*side,-.398)
      tri.lineTo(0,-len)
      tri.closePath()
      const spike=mesh(parent,new T.ShapeGeometry(tri),side<0?m.brass:m.bronze,0,len>2?.016:.013,0)
      spike.rotation.set(-PI/2,a,0,'YXZ')
    }
    const u=Math.sin(a+.385),v=Math.cos(a+.385)
    ring(u*1.89,v*1.89,.133,.029,m.brass,.014)
    ring(u*1.89,v*1.89,.082,.082,m.bronze,.015)
    box(parent,m.brass,1.89*u,.017,1.89*v,.087,.003,.087).rotation.y=a+PI/4
  }
  ring(0,0,.191,.191,m.iron,.017)
  ring(0,0,.139,.139,m.brass,.019)
  // Off-centre planetary orbits connect the five destinations to the rose.
  for(const [x,z,r] of [[-3.37,1.05,2.15],[3.6,.25,2.17],[-.24,-3.27,1.72]]){
    ring(x,z,r,.018,m.bronze,.007)
    ring(x,z,r+.045,.012,m.brass,.008)
  }
}

// Diffuse occlusion right under the counters, with amber light broken into
// thin dabs along the wet joints. The sharp reflections come from puddles.
function patina(){
  const rand=mulberry32(173)
  return paint(1280,1024,c=>{
    c.translate(640,512);c.scale(80,80)
    for(const [x,z,w,d] of [[-4.5,-2.5,.96,.55],[-5,2,.87,1.57],[4.85,1.85,1.29,1.13],
      [-.8,-5.7,1.32,.71],[-6.81,-3.58,2.12,2.02],[-6.99,1,1.52,7],[7.2,2,1.19,6]]){
      c.save();c.translate(x,z);c.scale(w,d)
      const s=c.createRadialGradient(0,0,0,0,0,1)
      s.addColorStop(0,'rgba(22,13,28,.85)');s.addColorStop(1,'rgba(19,14,36,0)')
      c.fillStyle=s;c.fillRect(-1,-1,2,2);c.restore()
    }
    // A broad pool of colour remains under the lanterns even on devices
    // where the dynamic mirror is switched off.
    for(const [x,z,s,tint] of [
      [-6.38,-3.38,1.22,'#ff9137'],[-4.47,-2.45,.58,'#ffae59'],[-4.85,1.05,.82,'#ffb252'],
      [4.32,-2.05,1.22,'#77ceff'],[6.42,2.58,.65,'#ffb252'],[1.06,-5.07,.8,'#ffd591'],
    ] as const){
      c.save();c.translate(x,z);c.scale(s,1.77*s)
      const g=c.createRadialGradient(0,.51,0,0,.51,1.37)
      g.addColorStop(0,tint+'64');g.addColorStop(.48,tint+'28');g.addColorStop(1,tint+'00')
      c.fillStyle=g;c.fillRect(-1.38,-.86,2.76,2.75);c.restore()
      c.fillStyle=tint
      for(let i=0;i<340;i++){
        const u=rand(),v=rand()-.5
        c.globalAlpha=rand()*(1-u)*.68
        c.fillRect(x+v*(.52+u)*s,z+u*3.77*s,.03+rand()*.176,.008+rand()*.022)
      }
      c.globalAlpha=1
    }
  })
}

export function buildPlaza(scene:T.Scene,art:Art,m:TownPalette){
  const floor=art.surface('cobble',0xbdb4c6,.115,.54,4.8,4.8)
  floor.normalScale.setScalar(.54)
  const plaza=mesh(scene,new T.PlaneGeometry(16,16),floor,0,0,1.35)
  plaza.rotation.x=-PI/2;plaza.receiveShadow=true
  const base=new T.Group()
  box(base,m.limestone,0,-1.6,1.35,16,3.16,16)
  const stain=mesh(scene,new T.PlaneGeometry(16,12.8),new T.MeshBasicMaterial({
    map:patina(),transparent:true,depthWrite:false
  }),0,.004,0)
  stain.rotation.x=-PI/2
  compass(base,m)
  for(let i=0;i<4;i++){
    const z=5.85+i*.48,y=.071+i*.128
    box(base,m.marble,0,y,z,15.8,.133,.49)
    box(base,m.bronze,0,y+.064,z-.217,15.8,.011,.017)
    for(let x=-7;x<8;x+=1.22)box(base,m.iron,x+i%2*.6,y+.067,z,.014,.006,.464)
  }
  batch(base);scene.add(base)
  return puddles(scene,art)
}

// Footfalls and the click destination are a single transparent batch. Its
// instances are reused and disappear completely when the player stops.
export function rainTracks(scene:T.Scene,hero:Frame,still:boolean){
  const drops=Array.from({length:4},()=>({x:0,z:0,age:1}))
  const rings=new T.InstancedMesh(new T.RingGeometry(.94,1,36),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
  }),drops.length+2)
  rings.frustumCulled=false;rings.renderOrder=3
  rings.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(rings)
  const pin=new T.Object3D(),tint=new T.Color()
  pin.rotation.x=-PI/2
  let next=0,travel=0
  function ring(x:number,z:number,size:number,color:number,alpha:number){
    pin.position.set(x,.04,z);pin.scale.setScalar(size);pin.updateMatrix()
    rings.setMatrixAt(rings.count,pin.matrix)
    rings.setColorAt(rings.count++,tint.setHex(color).multiplyScalar(alpha))
  }
  return (goal:Point|null,moved:number,t:number,dt:number)=>{
    rings.count=0
    if(goal){
      ring(goal.x,goal.z,.11,0xffdf98,.94)
      ring(goal.x,goal.z,.29+(still?0:.027*Math.sin(7*t)),0xffe1a1,.79)
    }
    if(!still&&!scene.userData.echoLowPower){
      travel+=moved
      if(travel>=1.26){
        travel-=1.26
        const drop=drops[next],side=next%2?.13:-.13
        next=(next+1)%drops.length
        drop.x=hero.x+side*Math.cos(hero.yaw)
        drop.z=hero.z-side*Math.sin(hero.yaw)
        drop.age=0
      }
      for(let i=0;i<drops.length;i++){
        const d=drops[i]
        if(d.age>=1)continue
        d.age=Math.min(1,d.age+dt*1.48)
        ring(d.x,d.z,.11+.43*d.age,0xb7d6ff,.39*(1-d.age)**2)
      }
    }else for(let i=0;i<drops.length;i++)drops[i].age=1
    rings.visible=rings.count>0
    if(rings.visible){
      rings.instanceMatrix.needsUpdate=true
      rings.instanceColor!.needsUpdate=true
    }
  }
}

export function astrolabe(scene:T.Scene,m:TownPalette,halo:T.Texture){
  const plinth=new T.Group(),orbit=new T.Group()
  plinth.position.set(4.85,0,1.85)
  scene.add(plinth)
  for(const [r,y,h] of [[.86,.084,.164],[.69,.219,.112],[.583,.302,.082],[.42,.56,.46],[.54,.815,.082],[.66,.903,.114]]){
    round(plinth,m.marble,0,y,0,r*.928,r,h,10)
    round(plinth,m.brass,0,y+h*.37,0,r*.97,r*.975,.026,10)
  }
  for(let i=0;i<10;i++){
    const a=turn*i/10
    round(plinth,m.bronze,.411*Math.sin(a),.553,.411*Math.cos(a),.047,.054,.44,6)
    const marker=mesh(plinth,new T.OctahedronGeometry(.07),m.star,.557*Math.sin(a),.971,.557*Math.cos(a))
    marker.scale.y=.43
  }
  round(plinth,m.indigo,0,.959,0,.57,.57,.021,28)
  round(plinth,m.brass,0,1.13,0,.065,.21,.34,10)
  orbit.position.y=1.671
  for(const [i,r] of [.65,.543,.447].entries()){
    const hoop=mesh(orbit,new T.TorusGeometry(r,.022,6,56),m.brass)
    hoop.rotation.set(.38+i*.721,i*1.59,.57)
    for(let j=0;j<12;j++){
      const a=j*turn/12
      const pin=new T.Vector3(Math.sin(a)*r,Math.cos(a)*r,0).applyQuaternion(hoop.quaternion)
      const gem=mesh(orbit,new T.OctahedronGeometry(j%3?.043:.082),j%3?m.bronze:m.star)
      gem.position.copy(pin)
    }
  }
  const core=mesh(orbit,new T.OctahedronGeometry(.193),m.light)
  core.scale.y=1.47
  orb(orbit,m.star,0,0,0,.133)
  glow(orbit,halo,0,0,0,1.46,0x56d4ff,.83)
  batch(plinth,true);batch(orbit);plinth.add(orbit)
  return (t:number)=>{
    orbit.rotation.set(.18*Math.sin(t*.66),t*.44,.32)
    orbit.position.y=1.706+Math.sin(t*1.77)*.042
  }
}
