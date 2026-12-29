import * as T from 'three'
import {mesh,PI,turn} from './art'
import type {Art} from './art'
import type {Frame} from './combat'

import {brocade} from './embroidery'
export {brocade}

// Simulate the woven sheet on a coarse lattice. Subdivide the folds for
// rendering only, keeping each costume and its torn edges in one draw.
const columns=7,rows=12,folds=5,segments=(columns-1)*folds
const width=(v:number)=>.47+v*(1.08-.15*v)
const pleats=Array.from({length:segments+1},(_,x)=>{
  const u=x/segments,angle=turn*(4.15*u+.075*Math.sin(u*13))
  const col=Math.min(columns-2,Math.floor(x/folds))
  return {col,blend:x/folds-col,sin:Math.sin(angle),cos:Math.cos(angle),
    hem:.037*Math.sin(u*33)+.029*Math.cos(u*13)+.09*Math.abs(u-.5)}
})

// Skin-space collision would require evaluating every skinned triangle.
// Use capsules along the posed skeleton, including both legs during a roll.
function contact(avatar:T.Object3D,from:string,to:string,radius:number){
  const a=avatar.getObjectByName(from)!,b=avatar.getObjectByName(to)!
  const start=new T.Vector3(),axis=new T.Vector3(),out=new T.Vector3()
  const bounds=new T.Box3()
  let inv=0
  function sample(){
    b.updateWorldMatrix(true,false)
    start.setFromMatrixPosition(a.matrixWorld)
    axis.setFromMatrixPosition(b.matrixWorld)
    bounds.makeEmpty().expandByPoint(start).expandByPoint(axis).expandByScalar(radius)
    axis.sub(start)
    inv=1/Math.max(.0001,axis.lengthSq())
  }
  function push(p:T.Vector3,back:T.Vector3){
    if(!bounds.containsPoint(p))return false
    out.subVectors(p,start)
    const along=T.MathUtils.clamp(out.dot(axis)*inv,0,1)
    out.addScaledVector(axis,-along)
    const d=out.lengthSq()
    if(d>=radius*radius-1e-10)return false
    if(d<1e-10)p.addScaledVector(back,radius)
    else p.addScaledVector(out,radius/Math.sqrt(d)-1)
    return true
  }
  return {sample,push}
}

export function mantle(avatar:T.Object3D,art:Art,tone:number,size:number) {
  const spine=avatar.getObjectByName('spine_03')!
  const g=new T.PlaneGeometry(1,1,segments,rows-1)
  const cloth=new T.MeshStandardMaterial({map:brocade(tone),side:T.DoubleSide,
    normalMap:art.textures.cloth.normalMap,roughnessMap:art.textures.cloth.roughnessMap,
    roughness:.93,metalness:.07,alphaTest:.35})
  cloth.normalScale.set(.56,.56)
  const cloak=mesh(avatar,g,cloth)
  cloak.name='Star mantle'
  cloak.castShadow=cloak.receiveShadow=true
  cloak.frustumCulled=false
  const pos=g.attributes.position as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  ;(g.attributes.normal as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
  const makePoints=()=>Array.from({length:columns*rows},()=>new T.Vector3())
  const nodes=makePoints(),velocity=makePoints(),targets=makePoints()
  const pin=new T.Vector3(),back=new T.Vector3(),right=new T.Vector3(),shift=new T.Vector3()
  const previousPin=new T.Vector3(),point=new T.Vector3(),gap=new T.Vector3()
  const inverse=new T.Matrix4()
  const body=contact(avatar,'pelvis','spine_03',.228*size)
  const legs=['_l','_r'].flatMap(s=>[
    contact(avatar,'thigh'+s,'calf'+s,.15*size),contact(avatar,'calf'+s,'foot'+s,.124*size)
  ])
  const rest=1.43*size/(rows-1)
  let lift=0,lastYaw=0
  function constrain(i:number,j:number,len:number){
    gap.subVectors(nodes[j],nodes[i])
    const d=gap.length()
    if(d<1e-5)return
    const delta=(d-len)/d
    if(i<columns)nodes[j].addScaledVector(gap,-delta)
    else {
      nodes[i].addScaledVector(gap,delta*.5)
      nodes[j].addScaledVector(gap,-delta*.5)
    }
  }
  // Carry most of a fast pivot around the shoulders. A bounded fraction of
  // the translation and turn trails towards the hem instead of crossing the
  // actor or collapsing the two corners together on a 180 degree reversal.
  function transport(angle:number,paused:boolean){
    shift.subVectors(pin,previousPin).clampLength(0,.45*size)
    for(let row=1;row<rows;row++){
      const lag=paused?0:row/(rows-1)
      const carry=angle*(1-lag*.52)
      const c=Math.cos(carry),s=Math.sin(carry)
      for(let col=0;col<columns;col++){
        const i=row*columns+col,p=nodes[i].sub(previousPin),v=velocity[i]
        p.set(p.x*c+p.z*s,p.y,p.z*c-p.x*s).add(pin).addScaledVector(shift,-.34*lag)
        v.set(v.x*c+v.z*s,v.y,v.z*c-v.x*s)
      }
    }
  }
  function simulate(dt:number,final:boolean) {
    const drag=Math.exp(-dt*7.4)
    for(let i=columns;i<nodes.length;i++){
      const v=velocity[i],p=nodes[i]
      const depth=Math.floor(i/columns)/(rows-1)
      v.multiplyScalar(drag).addScaledVector(gap.subVectors(targets[i],p),dt*(168-119*depth))
      v.y-=size*5.3*dt
      v.clampLength(0,5*size)
      p.addScaledVector(v,dt)
    }
    // Sweep up and down so a single edge at the collar cannot absorb the
    // strain of an entire row. Limit residual stretch on the final pass.
    for(let pass=0;pass<3;pass++){
      const finish=final&&pass===2
      for(let row=1;row<rows;row++){
        const y=pass===1?rows-row:row,depth=y/(rows-1)
        const across=width(depth)*size/(columns-1)
        for(let x=0;x<columns;x++){
          const i=y*columns+x,p=nodes[i]
          if(x)constrain(i-1,i,across)
          constrain(i-columns,i,rest)
          if(finish){
            const above=nodes[i-columns]
            gap.subVectors(p,above)
            if(gap.lengthSq()>rest*rest*1.44)p.copy(above).add(gap.setLength(rest*1.2))
          }
          const clearance=size*depth*.39
          const distance=gap.subVectors(p,pin).dot(back)
          if(distance<clearance)p.addScaledVector(back,clearance-distance)
          body.push(p,back)
          if(finish)for(const leg of legs)leg.push(p,back)
          if(p.y<.066){p.y=.066;velocity[i].y=Math.max(0,velocity[i].y)}
        }
      }
    }
  }
  return (f:Frame,t:number,dt:number,reset:boolean,yaw:number,run:number,turnLag:number)=>{
    body.sample()
    inverse.copy(avatar.matrixWorld).invert()
    pin.set(0,.167,-.184).applyMatrix4(spine.matrixWorld)
    const angle=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw))
    lastYaw=yaw
    const leap=reset||previousPin.distanceToSquared(pin)>size*size*1.69
    if(!leap)transport(angle,dt===0)
    previousPin.copy(pin)
    // The studio can orbit a paused pose. Keep the uploaded vertices and
    // carry the simulated world state along so resuming has no false gust.
    if(!leap&&dt===0)return
    for(const leg of legs)leg.sample()
    back.set(-Math.sin(yaw),0,-Math.cos(yaw))
    right.set(-back.z,0,back.x)
    const cut=f.pose==='swing'?Math.sin(PI*Math.min(1,f.age/Math.max(.01,f.duration))):0
    const speed=f.pose==='roll'?1:Math.max(run*.91,cut*(f.combo===2?.73:.47))
    lift=leap?speed:T.MathUtils.damp(lift,speed,7,dt)
    for(let y=0;y<rows;y++){
      const v=y/(rows-1),wind=Math.sin(t*2.9-4.8*v)+.44*Math.sin(t*5.13-6.1*v)
      const sway=(-.51+.22*wind+.61*turnLag)*v*v
      for(let x=0;x<columns;x++){
        const i=y*columns+x,u=x/(columns-1)-.5
        const p=targets[i].copy(pin).addScaledVector(right,size*(u*width(v)+sway))
          .addScaledVector(back,size*v*(.56+lift*.72+.1*v*wind))
        p.y+=size*v*(-1.22+.64*lift+Math.sin(t*4+u*5-v*4)*v*.123)
        if(y<3){
          point.set(u*.47,.167,-.184).applyMatrix4(spine.matrixWorld)
          p.addScaledVector(point.sub(pin).addScaledVector(right,-size*u*.47),1-y/3)
        }
        p.y=Math.max(.045,p.y)
        if(leap||!y){nodes[i].copy(p);velocity[i].set(0,0,0)}
      }
    }
    const steps=Math.max(1,Math.min(5,Math.ceil(dt*75)))
    const delta=Math.min(dt,.08)/steps
    for(let i=0;i<steps;i++)simulate(delta,i===steps-1)
    for(let y=0;y<rows;y++){
      const v=y/(rows-1),wave=v*Math.sin(t*3.86-3.1*v)
      const c=Math.cos(wave),s=Math.sin(wave)
      for(let x=0;x<=segments;x++){
        const a=pleats[x],i=y*columns+a.col
        const fold=(a.cos*c-a.sin*s+.22*a.cos*a.sin)*(.014+.049*v)
        point.lerpVectors(nodes[i],nodes[i+1],a.blend).addScaledVector(back,fold*size)
        point.y+=size*(fold*(.25+.8*lift)+(y===rows-1?a.hem+.064:0))
        // A bent knee can fit between two simulation nodes. Project the
        // actual pleats too, after adding the raised ribs and irregular hem.
        // Repeat only at overlapping hip and torso contacts.
        for(let pass=0;pass<3;pass++){
          for(const leg of legs)leg.push(point,back)
          if(!body.push(point,back))break
        }
        point.y=Math.max(.039,point.y)
        point.applyMatrix4(inverse)
        pos.setXYZ(y*(segments+1)+x,point.x,point.y,point.z)
      }
    }
    pos.needsUpdate=true
    g.computeVertexNormals()
  }
}

// Bunched horsehair with a few flyaway strands. Each lock has its own
// taper, torsion and lag, but the whole plume shares one dynamic mesh.
export function plume(head:T.Object3D,crimson:boolean) {
  const locks=13,sides=5,length=15
  const g=new T.BufferGeometry(),indices:number[]=[],colors:number[]=[]
  const pos=new T.BufferAttribute(new Float32Array(locks*length*sides*3),3).setUsage(T.DynamicDrawUsage)
  const base=new T.Color(crimson?0x4e101b:0x2b0f47)
  const tip=new T.Color(crimson?0xee5866:0xbb83ef)
  const offsets=new Float32Array(pos.count*2),tint=new T.Color()
  const strands=Array.from({length:locks},(_,k)=>{
    const angle=k*2.4,fine=k>=9
    const spread=fine?.157:.069
    const span=(.86+.15*Math.sin(angle*2)+(fine?.12:0))*(crimson?.8:1.13)
    for(let j=0;j<length;j++){
      const u=j/(length-1)
      const width=(fine?.007:.031)*(1-u)*(.56+1.09*Math.sin(u*PI))+.001
      for(let i=0;i<sides;i++){
        const a=(k*length+j)*sides+i, b=(k*length+j)*sides+(i+1)%sides
        if(j!==length-1)indices.push(a,b,a+sides,b,b+sides,a+sides)
        const turnAngle=turn*i/sides+angle+u*1.2
        offsets[a*2]=width*Math.cos(turnAngle)
        offsets[a*2+1]=width*Math.sin(turnAngle)*.84
        const shine=.14*Math.sin(turnAngle)+.065*Math.sin(angle)
        tint.lerpColors(base,tip,T.MathUtils.clamp(.12+.46*u+shine+(fine?.26:0),0,1))
        colors.push(tint.r,tint.g,tint.b)
      }
    }
    return {span,x:Math.cos(angle)*spread,y:Math.sin(angle)*spread,phase:k*.38}
  })
  g.setAttribute('position',pos);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices)
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.63})
  const p=mesh(head,g,mat,0,.29,0)
  p.name='Horsehair'
  p.frustumCulled=false
  const normal=new T.Vector3(),bend=new T.Vector3()
  const prev=new T.Vector3(),origin=new T.Vector3(),drift=new T.Vector3()
  let last=-1,lagX=0,lagY=0
  return (t:number,lift:number,turnLag:number,rolling=false)=>{
    p.updateWorldMatrix(true,false)
    const m=p.matrixWorld.elements
    normal.set(m[1],m[5],m[9])
    const scale=normal.length(),dt=t-last
    origin.setFromMatrixPosition(p.matrixWorld)
    drift.subVectors(prev,origin)
    // Trail the socket in helmet space. Ignore teleports and never divide
    // by a paused model viewer's zero delta.
    if(last<0||dt<0||dt>.24||drift.lengthSq()>scale*scale){
      lagX=lagY=0
    }else if(dt>0){
      drift.multiplyScalar(.018/(dt*scale*scale))
      const x=m[0]*drift.x+m[1]*drift.y+m[2]*drift.z
      const y=m[4]*drift.x+m[5]*drift.y+m[6]*drift.z
      lagX=T.MathUtils.damp(lagX,T.MathUtils.clamp(x,-.19,.19),11,dt)
      lagY=T.MathUtils.damp(lagY,T.MathUtils.clamp(y,-.16,.16),12,dt)
    }
    prev.copy(origin);last=t
    for(let k=0;k<locks;k++){
      const s=strands[k]
      for(let j=0;j<length;j++){
        const u=j/(length-1),wave=Math.sin(t*4.7-u*7+s.phase)
        const x=u*u*(-.31+.47*turnLag+lagX+.137*wave)+u*s.x
        const y=.208*Math.sin(PI*Math.min(1,1.56*u))+u*s.y+
          u*u*(.166*lift+lagY-.256+.097*Math.sin(t*5.7-u*8+s.phase*.59))
        const z=-u*s.span*(.76+.24*u)
        for(let i=0;i<sides;i++){
          const index=(k*length+j)*sides+i
          pos.setXYZ(index,x+offsets[index*2],y+offsets[index*2+1],z)
        }
      }
    }
    if(rolling||origin.y<1.64*scale){
      // Lay the loose ends along the ground. A soft contact band prevents
      // popping at the transition between the roll and recovery clips.
      normal.divideScalar(scale)
      bend.set(0,-.66,-.79).projectOnPlane(normal).add(normal)
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
        const height=x*m[1]+y*m[5]+z*m[9]+m[13]
        if(height>=.08)continue
        const offset=(height<-.04?.02-height:(.08-height)**2/.24)/scale
        pos.setXYZ(i,x+offset*bend.x,y+offset*bend.y,z+offset*bend.z)
      }
    }
    pos.needsUpdate=true
    g.computeVertexNormals()
  }
}
