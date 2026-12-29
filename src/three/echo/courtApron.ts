import * as T from 'three'
import {type Art,basic,batch,box,mesh,PI,round} from './art'
import type {Court} from './courts'

// The extra paving overhangs the flooded aisles or slag bath. Close the
// underside, then stack short courses of masonry across the four corners.
// The inner face always clears the playable chamfer by at least .7 metres.
export function courtApron(art:Art,c:Court,forge:boolean,halfX:number,halfZ:number){
  const apron=new T.Group()
  apron.name=forge?'Foundry spillway ledges':'Transept steps'
  const base=art.surface('brick',forge?0x422f33:0x3c516b,.22,.88)
  const stone=art.surface(forge?'rock':'stone',forge?0x73514a:0x8397ac,.21,.81)
  const band=art.surface('steel',forge?0xb86a43:0x72879a,.62,.58)
  const inset=basic(forge?0xff5609:0x41bde2)
  inset.color.multiplyScalar(forge?1.76:.93)
  const support=box(apron,base,0,-1.19,0,halfX*2-.03,2.36,halfZ*2-.03)
  const {uv,position,normal}=support.geometry.attributes
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(normal.getX(i)?position.getZ(i):position.getX(i))*.42,
      (normal.getY(i)?-position.getZ(i):position.getY(i))*.42)
  }
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const yaw=sx*sz*PI/4
    const rise=sz>0?.063:.137
    const rows=forge?7:4
    for(let j=0;j<rows;j++){
      const outward=.95+j*.506
      const width=(c.cut+2.84-outward*Math.SQRT2)*Math.SQRT2
      if(width<.38)break
      const a=c.x-c.cut*.5+outward*Math.SQRT1_2
      const b=c.z-c.cut*.5+outward*Math.SQRT1_2
      const y=.075+j*rise,n=Math.ceil(width/(forge?1.14:.83))
      const course=(m:T.Material,u:number,h:number,w:number,height:number,d:number)=>{
        const x=sx*(a+u*Math.SQRT1_2),z=sz*(b-u*Math.SQRT1_2)
        const brick=box(apron,m,x,h,z,w,height,d)
        brick.rotation.y=yaw
      }
      course(base,0,y*.5-.05,width,y+.07,.505)
      for(let i=0;i<n;i++){
        const u=((i+.5)/n-.5)*width
        course((i+j)%6?stone:band,u,y,width/n-.016,.082,.473)
        if(!j&&i%3===1){
          course(band,u,y+.048,.34,.025,.381)
          for(const k of [-.11,0,.11])course(inset,u+k,y+.063,.038,.014,.243)
        }
      }
    }
    // Anchor the exposed ends of the walkways. Keep the two camera-side
    // bearings low enough that they cannot rise in front of an actor.
    const x=sx*(halfX-.13),z=sz*(c.z-2.36),h=sz>0?.32:1.1
    round(apron,base,x,-1.72,z,.498,.719,3.68,8)
    round(apron,stone,x,h*.5,z,.309,.407,h,8)
    for(const y of [.18,h])round(apron,band,x,y,z,.371,.402,.094,8)
    round(apron,inset,x,h+.061,z,.273,.291,.036,8)
    mesh(apron,new T.OctahedronGeometry(.25),band,x,h+.159,z).scale.y=.71
  }
  batch(apron)
  return apron
}
