import * as T from 'three'
import {basic,batch,box,mesh,metal,PI,round,turn,type Art} from './art'
import {curb} from './fragments'
import type {Court} from './courts'

export function fittings(art:Art,wave:number){
  const brass=art.surface('steel',wave===2?0xcc773a:0xe6b56d,.68,.48)
  const iron=art.surface('steel',wave===2?0x39323b:0x303e50,.54,.66)
  const face=wave===0?art.surface('stone',0xc2c4bf,.08,.81):
    wave===1?art.surface('steel',0x437577,.51,.69):art.surface('rock',0x544c52,.26,.78)
  const gilt=metal(0xf9d08b,.29,.71)
  const line=basic([0xdfc793,0x88cdda,0xff943d][wave])
  return {brass,iron,face,gilt,line}
}
export type Fittings=ReturnType<typeof fittings>

// A single upward-facing strip for engraving. A box here would spend ten
// additional triangles per tick on sides thinner than a millimetre.
export function inlay(p:T.Group,m:T.Material,x:number,y:number,z:number,w:number,d:number,yaw=0){
  mesh(p,new T.PlaneGeometry(w,d),m,x,y,z).rotation.set(-PI/2,yaw,0,'YXZ')
}

// Move a local assembly into a common material batch. Only use this for
// static pieces so the dozens of individual rivets cost no extra draws.
export function mount(target:T.Group,piece:T.Group){
  piece.updateMatrix()
  for(const child of [...piece.children]){
    child.applyMatrix4(piece.matrix)
    target.add(child)
  }
}

// Offset every face, including the 45-degree bevels, by the same distance.
function outline(c:Court,d:number){
  const x=c.x+d,z=c.z+d,k=c.cut+d*(2-Math.SQRT2)
  return [[-x+k,-z],[x-k,-z],[x,-z+k],[x,z-k],[x-k,z],[-x+k,z],[-x,z-k],[-x,-z+k]]
}

export function perimeter(c:Court,wave:number,m:Fittings){
  const group=new T.Group()
  group.name='Octagonal sill'
  function band(inner:number,outer:number,y:number,finish:T.Material){
    const front=outline(c,inner),back=outline(c,outer)
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      const geo=new T.PlaneGeometry()
      const {position,uv}=geo.attributes
      const run=Math.hypot(front[j][0]-front[i][0],front[j][1]-front[i][1])
      for(const [n,[x,z]] of [back[i],back[j],front[i],front[j]].entries()){
        position.setXYZ(n,x,y,z)
        uv.setXY(n,n%2*run*.63,n<2?0:.3)
      }
      geo.computeVertexNormals()
      mesh(group,geo,finish)
    }
  }
  // An uninterrupted inlaid line at the movement limit, followed by the
  // shoulder and a physical lip at the same offset used by chip collisions.
  band(-.053,curb+.145,.0314,m.iron)
  band(.078,curb-.047,.032,m.face)
  band(-.018,.024,.033,m.line)
  band(.103,.133,.034,m.brass)
  band(curb-.073,curb-.049,.034,m.gilt)
  const corners=outline(c,curb+.102),posts=outline(c,curb+.36)
  for(let i=0;i<8;i++){
    const [x,z]=corners[i],[xx,zz]=corners[(i+1)%8]
    const length=Math.hypot(xx-x,zz-z),yaw=Math.atan2(z-zz,xx-x)
    const row=new T.Group()
    row.position.set(x,0,z);row.rotation.y=yaw
    const count=Math.ceil(length/(wave===0?1.36:1.1)),w=length/count
    for(let n=0;n<count;n++){
      const u=w*(n+.5)
      const high=(z+zz>3?.114:.179)+(n%2)*.013
      box(row,wave===1?m.brass:m.face,u,high*.5-.025,0,w-.021,high+.05,.204)
      box(row,m.iron,u,high+.009,0,w-.048,.019,.159)
      // Inset ties, in the narrow strip below the y=.038 warning overlay.
      inlay(row,m.iron,n*w,.035,.313,.048,.32)
      if(wave===0){
        inlay(row,m.brass,u,.035,.32,.19,.19,PI/4)
        inlay(row,m.line,u,.036,.32,.077,.077,PI/4)
      }else if(wave===1){
        for(let k=-2;k<=2;k++){
          inlay(row,k?m.brass:m.gilt,u+k*w/5,.035,.371,k?.023:.075,k?.118:.235)
        }
        round(row,m.gilt,u,high+.023,0,.049,.058,.021,6)
      }else{
        for(const side of [-1,1]){
          inlay(row,m.brass,u+side*.19,.035,.304,.087,.267,side*.49)
        }
        box(row,m.line,u,high+.021,0,w*.41,.013,.059)
      }
    }
    mount(group,row)
    const [px,pz]=posts[i]
    const height=z>0?.151:.235
    round(group,m.iron,px,height*.45,pz,.31,.36,height*1.19,8)
    round(group,m.brass,px,height+.052,pz,.218,.306,.112,8)
    round(group,m.gilt,px,height+.115,pz,.183,.221,.043,wave===1?12:8)
    if(wave===0){
      mesh(group,new T.OctahedronGeometry(.134),m.line,px,height+.174,pz).scale.y=1.19
    }else{
      round(group,m.iron,px,height+.14,pz,.158,.166,.017,8)
      for(let j=0;j<6;j++){
        const a=j*turn/6
        box(group,m.line,px+.11*Math.sin(a),height+.154,pz+.11*Math.cos(a),.045,.017,.067).rotation.y=a
      }
    }
  }
  batch(group)
  return group
}

function brokenColumn(p:T.Group,m:Fittings,sign:number){
  const cut=(x:number,z:number)=>1.158+sign*.257*x-.16*z+.067*Math.sin(14*x+9*z)
  const column=new T.CylinderGeometry(.751,.796,1,20,2)
  const pos=column.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),u=pos.getY(i)+.5
    pos.setY(i,.159+(cut(x,z)-.159)*u)
  }
  column.computeVertexNormals()
  mesh(p,column,m.face)
  // Separate flutes and an uneven crown rather than a horizontal end cap.
  for(let j=0;j<10;j++){
    const a=turn*j/10,x=.72*Math.sin(a),z=.72*Math.cos(a)
    const h=cut(x,z)-.25
    round(p,m.face,x,h/2+.203,z,.104,.14,h,7)
    round(p,m.brass,x,.604,z,.123,.128,.038,8)
    if(j%2===0){
      const piece=mesh(p,new T.IcosahedronGeometry(.162),m.face,x*.7,cut(x*.7,z*.7),z*.7)
      piece.rotation.set(a,sign*.8,a*.36)
      piece.scale.set(1.37,.64,.98)
    }
  }
  round(p,m.brass,0,.559,0,.854,.871,.109,20)
  round(p,m.iron,0,.549,0,.867,.873,.057,20)
  for(let j=0;j<5;j++){
    const a=j*turn/5
    const seal=mesh(p,new T.OctahedronGeometry(.146),m.gilt,.866*Math.sin(a),.56,.866*Math.cos(a))
    seal.rotation.y=a;seal.scale.set(.83,1.57,.41)
  }
}

function clockDrum(p:T.Group,m:Fittings){
  round(p,m.iron,0,.582,0,.803,.851,.806,24)
  for(let i=0;i<10;i++){
    const a=i*turn/10,x=Math.sin(a),z=Math.cos(a)
    const shell=new T.CylinderGeometry(.899,.917,.553,4,1,true,a-.277,.554)
    mesh(p,shell,i%2?m.brass:m.face,0,.617)
    for(const y of [.413,.797]){
      round(p,m.gilt,.918*x,y,.918*z,.042,.053,.05,6).rotation.set(PI/2,a,0,'YXZ')
    }
  }
  for(const y of [.299,.919]){
    round(p,m.brass,0,y,0,.937,.962,.087,20)
    round(p,m.gilt,0,y+.036,0,.946,.953,.023,20)
  }
  round(p,m.iron,0,.994,0,.784,.841,.076,24)
  round(p,m.face,0,1.04,0,.681,.723,.037,24)
  for(let j=0;j<18;j++){
    const a=j*turn/18
    box(p,m.brass,.734*Math.sin(a),1.055,.734*Math.cos(a),.105,.089,.187).rotation.y=a
  }
  round(p,m.brass,0,1.079,0,.36,.388,.122,12)
  round(p,m.iron,0,1.156,0,.248,.273,.076,8)
  for(let i=0;i<6;i++){
    const a=turn*i/6
    box(p,m.line,.487*Math.sin(a),1.069,.487*Math.cos(a),.054,.016,.217).rotation.y=a
  }
  box(p,m.gilt,0,1.214,0,.321,.066,.074).rotation.y=.51
}

export function cover(c:Court,wave:number,m:Fittings,halo:T.Texture){
  const frames=new T.Group(),shade=new T.Group()
  frames.name=wave?'Clockwork cover':'Broken columns'
  const contact=new T.MeshBasicMaterial({color:0x030611,map:halo,transparent:true,depthWrite:false})
  for(const b of c.blocks){
    const p=new T.Group()
    p.position.set(b.x,0,b.z)
    p.scale.set(b.r,1,b.r)
    round(p,m.iron,0,.065,0,.964,1,.121,24)
    round(p,m.brass,0,.146,0,.956,.982,.046,16)
    round(p,m.face,0,.203,0,.854,.946,.096,16)
    if(wave===0)brokenColumn(p,m,Math.sign(b.x))
    else clockDrum(p,m)
    mount(frames,p)
    mesh(shade,new T.PlaneGeometry(4.4*b.r,4.4*b.r),contact,b.x,.033,b.z).rotation.x=-PI/2
  }
  batch(frames,true);batch(shade)
  frames.add(shade)
  return frames
}
