import * as T from 'three'
import {basic,batch,box,mesh,metal,PI,round,turn} from './art'
import {arc,jewel,sides} from './armour-parts'
import type {Court} from './courts'

// The inset clock occupies only the floor. All standing stone and metal
// goes outside the octagonal collision edge or inside an existing column.
export function eclipseCourt(parent:T.Group,c:Court){
  const root=new T.Group(),outer=new T.Group(),dial=new T.Group(),rim=new T.Group()
  root.name='Eclipse court'
  root.add(outer,dial,rim);parent.add(root)
  const iron=metal(0x28243b,.59,.49),gold=metal(0xad7940,.48,.7)
  const light=basic(0xffffff),etch=basic(0xffffff)
  const {x,z,cut}=c
  const outline=[[x-cut,z],[-x+cut,z],[-x,z-cut],[-x,-z+cut],
    [-x+cut,-z],[x-cut,-z],[x,-z+cut],[x,z-cut]]
  const path=new T.Shape(outline.map(([u,v])=>new T.Vector2(u,-v)))
  const glaze=new T.MeshBasicMaterial({transparent:true,opacity:.33,depthWrite:false})
  const inlay=mesh(root,new T.ShapeGeometry(path),glaze,0,.0285,0)
  inlay.rotation.x=-PI/2;inlay.renderOrder=-1
  for(let i=0;i<8;i++){
    const [a,b]=outline[i],[u,v]=outline[(i+1)%8]
    const w=Math.hypot(u-a,v-b)
    box(rim,etch,(a+u)/2,.035,(b+v)/2,w,.002,.046).rotation.y=-Math.atan2(v-b,u-a)
  }
  for(const s of sides)for(const j of sides){
    const px=s*(x-cut/2+.59),pz=j*(z-cut/2+.59)
    // Low plinths at the camera-facing edge preserve the player's silhouette.
    const h=j>0?.58:3.57
    round(outer,iron,px,h*.46,pz,.47,.72,h,6)
    for(const y of [.18,h*.72,h*.95])
      round(outer,gold,px,y,pz,.66,.63,.117,6)
    jewel(outer,light,px,h*1.18,pz,.31,h*.39,.31)
    if(j<0){
      for(const d of sides){
        const n=jewel(outer,iron,px+s*d*.62,h,pz-d*.51,.26,1.73,.26)
        n.rotation.z=-s*d*.23
      }
    }
  }
  for(const b of c.blocks){
    for(const y of [.065,.142])
      round(outer,light,b.x,y,b.z,b.r+.023,b.r+.023,.028,20)
  }
  // Raised eclipse gate and its split aureole on the far parapet.
  const gate=-z-.86
  round(outer,iron,0,3.21,gate,1.528,1.528,.226,48).rotation.x=PI/2
  arc(outer,light,0,3.21,gate+.12,1.557,.066)
  arc(outer,gold,0,3.21,gate+.1,1.86,.059)
  for(let i=0;i<16;i++){
    const a=turn*i/16
    jewel(outer,i%2?light:gold,2.04*Math.sin(a),3.21+2.04*Math.cos(a),gate,
      .116,i%2?.22:.464,.093).rotation.z=-a
  }
  const r=Math.min(x,z)*.593
  function band(group:T.Group,m:T.Material,r:number,w:number,start=0,angle=turn){
    const n=mesh(group,new T.RingGeometry(r,r+w,Math.max(5,Math.ceil(angle*16)),1,start,angle),m,0,.031,0)
    n.rotation.x=-PI/2
  }
  band(rim,gold,r,.052);band(rim,etch,r+.094,.025)
  band(rim,etch,r*.49,.034)
  for(let i=0;i<48;i++){
    const a=i*turn/48,long=i%4===0
    box(dial,long?etch:gold,r*.909*Math.sin(a),.032,r*.909*Math.cos(a),
      long?.061:.033,.002,long?.433:.18).rotation.y=a
  }
  for(let i=0;i<6;i++){
    band(dial,etch,r*.725,.038,i*PI/3+.1,.838)
    const a=i*PI/3
    jewel(dial,gold,.651*r*Math.sin(a),.032,.651*r*Math.cos(a),.125,.002,.41).rotation.y=a
  }
  for(const p of [outer,rim,dial])batch(p)
  const color=new T.Color(),hot=new T.Color(0xff6844)
  let lastTint=-1,lastPhase=0
  function draw(tint:number,phase:number,t:number,low:boolean,reduced:boolean,warning:boolean){
    root.visible=true
    if(tint!==lastTint||phase!==lastPhase){
      color.setHex(tint).lerp(hot,(phase-1)*.164)
      light.color.copy(color).multiplyScalar(1.75)
      glaze.color.copy(color).multiplyScalar(.093)
      iron.emissive.copy(color).multiplyScalar(.083)
      lastTint=tint;lastPhase=phase
    }
    etch.color.copy(color).multiplyScalar(warning?.11:.32)
    dial.visible=!low
    dial.rotation.y=reduced?0:-t*.038
  }
  return {draw,hide(){root.visible=false}}
}
