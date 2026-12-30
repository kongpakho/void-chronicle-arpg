import * as T from 'three'
import {mesh,PI,turn} from './art'
import type {Art} from './art'
import type {Frame} from './combat'

import {brocade} from './embroidery'
export {brocade}

// Closed-form damped oscillator. Carry speed through take-off and braking,
// including the first few frames after the movement clip returns to idle.
function spring(rate:number,drag:number){
  let value=0,speed=0
  return (goal:number,dt:number,reset:boolean)=>{
    if(reset){speed=0;return value=goal}
    if(dt<=0)return value
    const offset=value-goal,decay=Math.exp(-drag*dt)
    const c=Math.cos(rate*dt),s=Math.sin(rate*dt)/rate
    value=goal+decay*(offset*c+(speed+drag*offset)*s)
    speed=decay*(speed*c-(drag*speed+(rate*rate+drag*drag)*offset)*s)
    return value
  }
}

// Stitches on either side of a vertex define its two tangents. The cloth
// uses open edges. A lock of hair wraps around itself, never into its neighbour.
// Build this stencil once instead of traversing every triangle every frame.
function fabricNormals(g:T.BufferGeometry,cols:number,height:number,wrap=false){
  const p=g.attributes.position as T.BufferAttribute
  const n=(g.attributes.normal as T.BufferAttribute|undefined)??
    new T.BufferAttribute(new Float32Array(p.count*3),3)
  g.setAttribute('normal',n.setUsage(T.DynamicDrawUsage))
  const around=new Uint16Array(p.count*4)
  for(let i=0;i<p.count;i++){
    const u=i%cols,v=Math.floor(i/cols)%height
    const left=u?i-1:wrap?i+cols-1:i,right=u<cols-1?i+1:wrap?i-cols+1:i
    around[4*i]=left*3;around[4*i+1]=right*3
    // Mantle and plume grids have opposite winding.
    around[4*i+(wrap?2:3)]=(v?i-cols:i)*3
    around[4*i+(wrap?3:2)]=(v<height-1?i+cols:i)*3
  }
  const points=p.array,normals=n.array
  return ()=>{
    for(let i=0,j=0;i<around.length;i+=4,j+=3){
      const a=around[i],b=around[i+1],c=around[i+2],d=around[i+3]
      const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2]
      const u=points[d]-points[c],v=points[d+1]-points[c+1],w=points[d+2]-points[c+2]
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
      const k=1/Math.sqrt(Math.max(1e-22,nx*nx+ny*ny+nz*nz))
      normals[j]=nx*k;normals[j+1]=ny*k;normals[j+2]=nz*k
    }
    n.needsUpdate=true
  }
}

// Fabric trails the direction of the swing. Reference the actual contact
// window rather than waiting for a single hit tick that can be skipped at 15 Hz.
function swing(f?:Frame){
  if(!f||f.art==='charge'||f.duration<=0||
    f.pose!=='swing'&&f.pose!=='cast'&&f.pose!=='strike')return 0
  const u=f.age/f.duration
  const peak=T.MathUtils.clamp((f.contactAt??.42*f.duration)/f.duration,.18,.72)
  const turn=T.MathUtils.smoothstep(u,0,peak)*(1-T.MathUtils.smoothstep(u,peak,1))
  const scale=f.art==='smash'||f.weapon==='greatsword'?1.18:
    f.art==='rush'||f.weapon==='spear'?.37:f.weapon==='staff'?.51:f.weapon==='twins'?.76:1
  return (f.combo===1?-1:1)*turn*scale
}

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
  function push(p:T.Vector3,back:T.Vector3,velocity?:T.Vector3){
    if(!bounds.containsPoint(p))return false
    out.subVectors(p,start)
    const along=T.MathUtils.clamp(out.dot(axis)*inv,0,1)
    out.addScaledVector(axis,-along)
    const d=out.lengthSq()
    if(d>=radius*radius-1e-10)return false
    if(d<1e-10)p.addScaledVector(back,radius)
    else{
      p.addScaledVector(out,radius/Math.sqrt(d)-1)
      // Clip inward velocity only. A fold can still slide over a hip or
      // knee, and will not keep springing through the same plate next tick.
      if(velocity)velocity.addScaledVector(out,-Math.min(0,velocity.dot(out))/d)
    }
    return true
  }
  return {sample,push}
}

export type DrapeContacts={
  defer(draw:()=>void):void
  push(p:T.Vector3,back:T.Vector3,speed:T.Vector3|undefined,depth:number):void
}
export function mantle(avatar:T.Object3D,art:Art,tone:number,size:number,inertia=0,contacts?:DrapeContacts) {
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
  const normals=fabricNormals(g,segments+1,rows)
  const makePoints=()=>Array.from({length:columns*rows},()=>new T.Vector3())
  const nodes=makePoints(),velocity=makePoints(),targets=makePoints()
  const pin=new T.Vector3(),back=new T.Vector3(),right=new T.Vector3(),shift=new T.Vector3()
  const previousPin=new T.Vector3(),point=new T.Vector3(),gap=new T.Vector3()
  const inverse=new T.Matrix4()
  const body=contact(avatar,'pelvis','spine_03',.237*size)
  const legs=['_l','_r'].flatMap(s=>[
    contact(avatar,'thigh'+s,'calf'+s,.156*size),contact(avatar,'calf'+s,'foot'+s,.128*size)
  ])
  let forwardSpeed=0,sideSpeed=0,brake=0,crosswind=0
  let shoulder=0
  const waves=Array.from({length:rows},()=>({spin:0,rise:0}))
  const surface=contacts?Array.from({length:pos.count},()=>new T.Vector3()):null
  const rest=1.43*size/(rows-1)
  const billow=spring(6.3,8.4),curl=spring(10.6,8.7),slash=spring(17,12)
  let lastYaw=0,lastX=0,lastZ=0,lastTime=-1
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
      const carry=angle*(1-lag*(.52+.13*inertia)/(contacts?1+Math.abs(angle):1))
      const c=Math.cos(carry),s=Math.sin(carry)
      for(let col=0;col<columns;col++){
        const i=row*columns+col,p=nodes[i].sub(previousPin),v=velocity[i]
        p.set(p.x*c+p.z*s,p.y,p.z*c-p.x*s).add(pin).addScaledVector(shift,-(.34+.28*inertia)*lag)
        v.set(v.x*c+v.z*s,v.y,v.z*c-v.x*s)
      }
    }
  }
  function simulate(dt:number,final:boolean) {
    const drag=Math.exp(-dt*(7.4-inertia*.8))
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
          body.push(p,back,velocity[i])
          if(finish)for(let j=0;j<legs.length;j++)legs[j].push(p,back,velocity[i])
          if(finish)contacts?.push(p,back,velocity[i],depth)
          if(p.y<.066){p.y=.066;velocity[i].y=Math.max(0,velocity[i].y)}
        }
      }
    }
  }
  return (f:Frame,t:number,dt:number,reset:boolean,yaw:number,run:number,turnLag:number)=>{
    body.sample()
    pin.set(0,.167,-.184).applyMatrix4(spine.matrixWorld)
    const angle=Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw))
    const leap=reset||!!f.warp||lastTime<0||t<lastTime||dt>.24||
      previousPin.distanceToSquared(pin)>size*size*1.69
    const dx=f.x-lastX,dz=f.z-lastZ
    lastX=f.x;lastZ=f.z;lastTime=t
    lastYaw=yaw
    if(!leap&&(dt>0||angle||!previousPin.equals(pin)))transport(angle,dt===0)
    previousPin.copy(pin)
    // The studio can orbit a paused pose. Keep the uploaded vertices and
    // carry the simulated world state along so resuming has no false gust.
    if(!leap&&dt===0)return
    inverse.copy(avatar.matrixWorld).invert()
    for(let j=0;j<legs.length;j++)legs[j].sample()
    back.set(-Math.sin(yaw),0,-Math.cos(yaw))
    right.set(-back.z,0,back.x)
    // Root velocity in the shoulder frame contributes to a sidestep even
    // when the feet are planted for a cast. A paused orbit has no velocity.
    const slip=leap||!dt?0:T.MathUtils.clamp((dx*right.x+dz*right.z)/(size*dt*5),-1,1)
    // In the shoulder frame a stop carries the hem forwards. A lateral
    // acceleration bends it the other way. Never carry momentum through a warp.
    if(inertia){
      if(leap){forwardSpeed=sideSpeed=brake=crosswind=0}
      else if(dt>0){
        const rate=1/(dt*size)
        const along=-(shift.x*back.x+shift.z*back.z)*rate
        const lateral=(shift.x*right.x+shift.z*right.z)*rate
        const fade=Math.exp(-dt*9)
        brake=T.MathUtils.clamp(brake*fade+(along-forwardSpeed)*.084,-.45,.52)
        crosswind=T.MathUtils.clamp(crosswind*fade+(sideSpeed-lateral)*.086,-.44,.44)
        forwardSpeed=along;sideSpeed=lateral
      }
    }
    // Track the shoulder line relative to the root. Pass its impulse down
    // the rows so the edge continues travelling after the torso brakes.
    if(contacts){
      gap.set(1,0,0).transformDirection(spine.matrixWorld)
      const twist=Math.atan2(gap.dot(back),gap.dot(right))
      const rate=leap||!dt?0:1/dt
      const spin=Math.atan2(Math.sin(twist-shoulder),Math.cos(twist-shoulder))
      shoulder=twist
      const mix=1-Math.exp(-dt*(25+14*inertia))
      let target=T.MathUtils.clamp((spin-angle)*rate*.108,-1,1)
      let rise=T.MathUtils.clamp(-shift.y*rate/(size*3.6),-1,1)
      for(const w of waves){
        w.spin=leap?0:w.spin+(target-w.spin)*mix
        w.rise=leap?0:w.rise+(rise-w.rise)*mix
        target=w.spin;rise=w.rise
      }
    }
    const cut=swing(f),speed=f.pose==='roll'?1:Math.max(run*.94,Math.abs(cut)*.57)
    // On a committed lunge the outer panel catches air before contact.
    // Let the lattice carry that impulse through the recovery.
    const launch=contacts&&f.duration>0&&f.art!=='charge'&&
      (f.pose==='cast'||f.pose==='swing'||f.pose==='strike')?
      1-T.MathUtils.smoothstep(f.age/f.duration,.24,.71):0
    // The lighter echo already gets lift from its airborne pose.
    const flare=launch*(f.pose==='cast'?1:.52)*(inertia>1?.39:inertia)
    const lift=billow(speed+flare*.54,dt,leap)
    const bend=curl(leap?0:turnLag*.78-slip*.39,dt,leap)
    const pull=slash(cut,dt,leap)
    for(let y=0;y<rows;y++){
      const v=y/(rows-1),wind=Math.sin(t*2.9-4.8*v)+.44*Math.sin(t*5.13-6.1*v)
      const trail=waves[y].spin*inertia
      const float=waves[y].rise*.34+.42*Math.abs(trail)
      const sway=(.49*trail-.34-(f.combo===1?-1:1)*flare*.52+.17*wind+bend+.34*pull+inertia*crosswind)*v*v
      // The shoulder end leads the hem on acceleration. The outer edge of
      // a turn tents up while the inside edge hangs back towards the knee.
      const sail=T.MathUtils.lerp(speed+flare*.74,lift,.3+.7*v)
      const twist=T.MathUtils.clamp(bend+.48*pull+.72*trail,-.66,.66)*v*v
      for(let x=0;x<columns;x++){
        const i=y*columns+x,u=x/(columns-1)-.5
        const p=targets[i].copy(pin).addScaledVector(right,size*(u*width(v)+sway))
          .addScaledVector(back,size*(v*(.56+sail*.72+.09*v*wind+inertia*v*(brake+.16*sail))+.21*u*twist))
        p.y+=size*(v*(-1.22+(float+.55*flare)*v+.64*sail+inertia*v*(.28*Math.abs(brake)+.09*sail)+Math.sin(t*4+u*5-v*4)*v*.102)-.39*u*twist)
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
      const v=y/(rows-1),wave=v*(Math.sin(t*3.86-3.1*v)+.76*pull+.34*bend+.9*waves[y].spin)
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
          let moved=false
          for(let j=0;j<legs.length;j++)if(legs[j].push(point,back))moved=true
          if(!body.push(point,back)&&!moved)break
        }
        contacts?.push(point,back,undefined,v)
        point.y=Math.max(.039,point.y)
        const index=y*(segments+1)+x
        if(surface)surface[index].copy(point)
        else{
          point.applyMatrix4(inverse)
          pos.setXYZ(index,point.x,point.y,point.z)
        }
      }
    }
    if(surface&&contacts){
      // Neighbouring pleats can end up on opposite sides of a wrist.
      // Relax only overstretched edges, rechecking clearance after each move.
      const stride=segments+1
      for(let pass=0;pass<3;pass++){
        for(let i=stride;i<surface.length;i++){
          const j=pass===1?surface.length-1-i+stride:i
          const above=surface[j-stride],p=surface[j]
          const next=pass===1?j+1:j-1
          const side=surface[next]
          const across=pass===1?j%stride!==segments:j%stride!==0
          const limit=rest*(j<2*stride?2.25:1.56)
          if(p.distanceToSquared(above)<=limit*limit&&(!across||p.distanceToSquared(side)<rest*rest))continue
          point.copy(p)
          if(across&&p.distanceToSquared(side)>rest*rest)point.lerp(side,.46)
          point.sub(above).clampLength(0,limit).add(above)
          contacts.push(point,back,undefined,Math.floor(j/stride)/(rows-1))
          if(point.distanceToSquared(above)<p.distanceToSquared(above)||point.distanceToSquared(above)<limit*limit)p.copy(point)
        }
      }
      for(let i=0;i<surface.length;i++){
        point.copy(surface[i]).applyMatrix4(inverse)
        pos.setXYZ(i,point.x,point.y,point.z)
      }
    }
    pos.needsUpdate=true
    normals()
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
  const normals=fabricNormals(g,sides,length,true)
  const normal=new T.Vector3(),bend=new T.Vector3()
  const prev=new T.Vector3(),origin=new T.Vector3(),drift=new T.Vector3()
  const prevAxis=new T.Vector3(),axis=new T.Vector3()
  const toss=spring(13,9),trail=spring(11,9),float=spring(9,8)
  let last=-1
  return (t:number,lift:number,turnLag:number,rolling=false,reset=false,delta?:number,f?:Frame)=>{
    p.updateWorldMatrix(true,false)
    const m=p.matrixWorld.elements
    normal.set(m[1],m[5],m[9])
    const scale=Math.max(1e-6,normal.length()),dt=delta??t-last
    origin.setFromMatrixPosition(p.matrixWorld)
    drift.subVectors(prev,origin)
    const leap=reset||!!f?.warp||last<0||t<last||dt>.24||drift.lengthSq()>scale*scale
    axis.set(-m[8],-m[9],-m[10])
    // The socket can spin in place on a cut. Follow both its translation
    // and the previous direction of a point half way along the plume.
    drift.addScaledVector(prevAxis,.52).addScaledVector(axis,-.52)
    prev.copy(origin);prevAxis.copy(axis);last=t
    if(!leap&&dt<=0)return
    drift.multiplyScalar(leap||!dt?0:.019/(dt*scale*scale))
    const x=m[0]*drift.x+m[1]*drift.y+m[2]*drift.z
    const y=m[4]*drift.x+m[5]*drift.y+m[6]*drift.z
    const cut=swing(f)
    const lagX=toss(T.MathUtils.clamp(x+.47*turnLag+.21*cut,-.53,.53),dt,leap)
    const lagY=trail(T.MathUtils.clamp(y,-.19,.19),dt,leap)
    const breeze=float(lift+.27*Math.abs(cut),dt,leap)
    for(let k=0;k<locks;k++){
      const s=strands[k]
      for(let j=0;j<length;j++){
        const u=j/(length-1),wave=Math.sin(t*4.7-u*7+s.phase)
        const x=u*u*(-.23+lagX+.127*wave)+u*s.x
        const y=.208*Math.sin(PI*Math.min(1,1.56*u))+u*s.y+
          u*u*(.24*breeze+lagY-.257+.088*Math.sin(t*5.7-u*8+s.phase*.59))
        const z=-u*s.span*(.76+.24*u-.26*x*x)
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
        const px=x+offset*bend.x,py=y+offset*bend.y,pz=z+offset*bend.z
        // A rolling helmet can trap a lock against the floor. Slide the
        // loose points around its rear shell in the floor's tangent plane.
        // This preserves ground clearance and leaves the sewn root alone.
        const cy=py+.19,d2=px*px+cy*cy+pz*pz
        if(d2<.193*.193&&Math.floor(i/sides)%length>=2){
          const h=px*normal.x+cy*normal.y+pz*normal.z
          const k=Math.sqrt((.193*.193-h*h)/Math.max(1e-12,d2-h*h))-1
          pos.setXYZ(i,px+(px-normal.x*h)*k,py+(cy-normal.y*h)*k,pz+(pz-normal.z*h)*k)
        }else pos.setXYZ(i,px,py,pz)
      }
    }
    pos.needsUpdate=true
    normals()
  }
}
