import * as T from 'three'
import {confine} from '../src/three/echo/courts.ts'

// An echo is a recording. It must not push enemies or write its avoidance
// offset back into the tape. Slide its displayed body around occupied space.
export function echoPlacement(){
  const last=new T.Vector2(),next=new T.Vector2(),best=new T.Vector2()
  let active=false,avoiding=false
  return (g,dt)=>{
    const b=g.echo,m=g.enemies[0],h=g.hero
    if(!b){active=false;return null}
    const reset=!active||b.warp||h.warp||!g.time
    const nearBoss=m.hp>0?1.32:0
    const valid=(x,z)=>Math.hypot(x-m.x,z-m.z)>=nearBoss-.0001&&Math.hypot(x-h.x,z-h.z)>=.81-.0001
    next.set(b.x,b.z)
    if(!reset&&avoiding&&dt>0){
      const d=last.distanceTo(next)
      if(d<2.4&&d>.16)next.lerp(last,Math.max(0,1-12*dt/d))
    }
    if(!valid(next.x,next.y)){
      let score=Infinity
      for(const p of [h,m]){
        const r=p===h?.81:nearBoss
        if(!r)continue
        const angle=Math.atan2(next.x-p.x,next.y-p.z)
        for(let i=0;i<48;i++){
          const a=angle+i*Math.PI/24,x=p.x+r*Math.sin(a),z=p.z+r*Math.cos(a)
          const cost=(x-b.x)**2+(z-b.z)**2+(reset?0:2.3*((x-last.x)**2+(z-last.y)**2))
          if(cost>=score||!valid(x,z)||confine(g.court,{x,z}))continue
          score=cost;best.set(x,z)
        }
      }
      if(score<Infinity)next.copy(best)
    }
    last.copy(next);active=true
    avoiding=next.x!==b.x||next.y!==b.z
    if(next.x===b.x&&next.y===b.z)return b
    return {...b,x:next.x,z:next.y}
  }
}

const vec=()=>new T.Vector3()
function capsule(a,b,radius,kind,offA=0,offB=0){
  const start=vec(),axis=vec(),delta=vec(),box=new T.Box3()
  let inverse=0
  function sample(){
    start.set(0,offA,0).applyMatrix4(a.matrixWorld)
    axis.set(0,offB,0).applyMatrix4(b.matrixWorld)
    box.makeEmpty().expandByPoint(start).expandByPoint(axis).expandByScalar(radius)
    axis.sub(start)
    inverse=1/Math.max(.000001,axis.lengthSq())
  }
  function push(p,back,speed,check=false){
    if(!box.containsPoint(p))return false
    delta.subVectors(p,start)
    delta.addScaledVector(axis,-T.MathUtils.clamp(delta.dot(axis)*inverse,0,1))
    const d=delta.lengthSq()
    if(d>=radius*radius-1e-9)return false
    if(check)return true
    const length=Math.sqrt(d)
    if(length<1e-6)delta.copy(back)
    else delta.multiplyScalar(1/length)
    p.addScaledVector(delta,radius-length+.0003)
    if(speed)speed.addScaledVector(delta,-Math.min(0,delta.dot(speed)))
    return true
  }
  return {sample,push,box,kind}
}

// Defer cloth until all three poses (including wrists and weapon clearance)
// are final. No actor can collide against last frame's opponent.
export function drapery(){
  const actors=[]
  function mount(avatar,weapon,role){
    const king=role==='astron',size=king?1.7775:1.13
    const bone=name=>avatar.getObjectByName(name)
    const volumes=[],near=[],bounds=new T.Box3(),busy=new T.Box3()
    const add=(a,b,r,kind)=>volumes.push(capsule(bone(a),bone(b),r*size,kind))
    add('pelvis','spine_03',king?.292:.255,'body')
    add('spine_03','neck_01',.21,'body')
    add('neck_01','Head',.188,'head')
    for(const side of ['_l','_r']){
      add('upperarm'+side,'lowerarm'+side,king?.169:.141,'arm')
      add('lowerarm'+side,'hand'+side,.112,'arm')
      add('thigh'+side,'calf'+side,.164,'leg')
      add('calf'+side,'foot'+side,.139,'leg')
    }
    volumes.push(capsule(weapon,weapon,size*(king?.081:.065),'steel',.16,king?1.18:1.69))
    if(king)volumes.push(capsule(weapon,weapon,.38*size,'steel',1,1.31))
    const seed=vec(),test=vec()
    const clear=c=>c.push(test,null,null,true)
    const actor={avatar,volumes,near,bounds,busy,size,draw:null}
    actors.push(actor)
    return {
      defer(draw){actor.draw=draw},
      push(p,back,speed,depth){
        if(!depth)return
        seed.copy(p)
        for(let k=0;k<6;k++){
          let moved=false
          for(const c of near)if(c.push(p,back,speed))moved=true
          if(!moved)return
          p.y=Math.max(p.y,.04)
        }
        // In a closed elbow or between two fighters the nearest normal
        // can bounce between surfaces. Look for a short exit around the seam.
        test.copy(p)
        if(!near.some(clear))return
        for(let i=1;i<=14;i++){
          const radius=i*size*.048
          for(let j=0;j<20;j++){
            const y=1-(j+.5)/10,r=Math.sqrt(1-y*y),a=j*2.39996
            test.set(r*Math.sin(a),y,r*Math.cos(a)).multiplyScalar(radius).add(seed)
            if(test.y>=.04&&!near.some(clear)){
              p.copy(test)
              speed?.multiplyScalar(.25)
              return
            }
          }
        }
      }
    }
  }
  function finish(){
    for(const a of actors){
      if(!a.draw)continue
      a.avatar.updateWorldMatrix(true,true)
      a.bounds.makeEmpty()
      for(const c of a.volumes){c.sample();a.bounds.union(c.box)}
      a.busy.setFromCenterAndSize(a.volumes[1].box.getCenter(vec()),vec().setScalar(a.size*3.6))
    }
    for(const a of actors){
      if(!a.draw)continue
      a.near.length=0
      for(const b of actors){
        if(!b.draw||!a.busy.intersectsBox(b.bounds))continue
        for(const c of b.volumes)if(a.busy.intersectsBox(c.box))a.near.push(c)
      }
    }
    for(const a of actors)if(a.draw){a.draw();a.draw=null}
  }
  return {mount,finish}
}
