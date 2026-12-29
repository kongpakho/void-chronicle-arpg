// Use the real glTF, leg chains, pose mixer and model scale without WebGL.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {frame,STEP} from '../../src/three/echo/combat.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,ctx)
}})
const {Art}=await import('../../src/three/echo/art.ts')
const {actor}=await import('../../src/three/echo/knight.ts')
const {soleHeight}=await import('../../src/three/echo/gait.ts')
hook.deregister()
const noop=()=>{},gradient=()=>({addColorStop:noop})
const canvas=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>canvas})}
const art=new Art(),texture=new T.Texture()
const bytes=await readFile(new URL('../../public/echo/knight.glb',import.meta.url))
art.models.knight=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
for(const id of ['steel','cloth','rock','leather','rust','stone'])art.textures[id]={map:texture,normalMap:texture,roughnessMap:texture}

const hero=actor(art,texture,'hero'),echo=actor(art,texture,'echo')
const feet=model=>['ball_l','ball_r'].map(n=>model.root.getObjectByName(n))
const boots=feet(hero),ghost=feet(echo)
const scale=hero.root.children[0].scale.y
const points=joints=>joints.map(j=>j.getWorldPosition(new T.Vector3()))
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function same(a,b,label){
  for(let k=0;k<2;k++)assert.ok(a[k].distanceTo(b[k])<1e-5,label)
}
function travel(mode,t){
  let yaw=0,speed=5.05
  if(mode==='turn'||mode==='stop'){
    const u=mode==='stop'?Math.min(t,1.2):t
    yaw=Math.max(0,u-.6)*2.9
    if(mode==='stop'&&t>1.2)speed=0
  }else if(mode==='pivot'||mode==='guard'){
    yaw=Math.max(0,Math.min(.68,t-.72))*3.3
    speed=0
  }else if(mode==='strafe')yaw=Math.sin((t-.6)*4)*1.03
  else if(mode==='accelerate')speed=3+Math.sin(t*4.5)*2
  const direction=mode==='strafe'?Math.cos((t-.6)*2.8)*1.3:yaw
  return {yaw,dx:Math.sin(direction)*speed,dz:Math.cos(direction)*speed,
    pose:speed?'run':mode==='guard'?'guard':'idle'}
}

let time=0,total=0,worst=0,minGround=Infinity,maxGround=-Infinity
for(const hz of [60,15])for(const mode of ['turn','strafe','accelerate','stop','pivot','guard']){
  const dt=1/hz,f=frame(0,0)
  let drift=0,count=0,previous,toes,steps=0
  time+=1
  for(let i=0;i<=3*hz;i++){
    const t=i*dt,v=travel(mode,t)
    f.age=f.pose===v.pose&&i?f.age+dt:0
    f.pose=v.pose;f.x+=v.dx*dt;f.z+=v.dz*dt;f.yaw=v.yaw
    f.duration=mode==='guard'?.46:0
    time+=dt
    hero.update(f,time,dt)
    echo.update(f,time,dt)
    const p=points(boots),tips=boots.map(j=>j.localToWorld(new T.Vector3(0,.115,-.05)))
    same(p,points(ghost),'independent replay on '+mode)
    if(i%7===0){
      hero.update(f,time,0)
      same(p,points(boots),'paused '+mode)
    }
    if(t>=(mode==='stop'?1.21:.68)){
      for(let k=0;k<2;k++){
        const y=soleHeight(boots[k])
        assert.ok(y>-.004,'sole penetration during '+mode)
        if(previous[k].y<.08&&p[k].y>.08)steps++
        if(Math.max(p[k].y,previous[k].y)>.0551*scale)continue
        const slip=gap(p[k],previous[k])/dt
        drift+=slip;count++
        worst=Math.max(worst,slip)
        assert.ok(gap(tips[k],toes[k])<.002,'rotating toe during '+mode)
        minGround=Math.min(minGround,y);maxGround=Math.max(maxGround,y)
      }
    }
    previous=p;toes=tips
  }
  total+=count
  assert.ok(count>=6&&drift/count<.01,mode+' at '+hz+'Hz, '+count+' contacts, '+drift/count+' m/s')
  if(mode==='pivot'||mode==='guard')assert.ok(steps>=2,'pivot must lift and replant both feet')
}
assert.ok(minGround>=0&&maxGround<.007,'grounded sole heights '+minGround+' to '+maxGround)

// A standing start transfers weight to the forward boot before the
// trailing leg lifts. Inspect the first ten rendered frames of the launch.
{
  time+=1
  const f=frame(0,0)
  for(let i=0;i<40;i++)hero.update({...f,age:i*STEP},time+=STEP,STEP)
  const anchor=points(boots)[0]
  for(let i=0;i<10;i++){
    f.z+=5.05*STEP
    const start={...f,pose:'run',age:i*STEP}
    hero.update(start,time+=STEP,STEP)
    const p=points(boots)
    hero.update(start,time,0)
    same(p,points(boots),'pausing on the first step')
    assert.ok(gap(p[0],anchor)<.003&&soleHeight(boots[0])<.007,'launch slid or lifted the supporting boot')
    if(i===6)assert.ok(p[1].y>.22,'trailing boot never lifted')
  }
}

// An interrupted track may resume on a different leg, in a new location.
// Warm one actor only. After a roll and warp it must match a clean replay.
const f={...frame(0,0),pose:'run'}
for(let i=0;i<33;i++){
  f.age=i*STEP;f.x+=.068
  hero.update(f,time+=STEP,STEP)
}
const roll={...f,pose:'roll',duration:.42}
for(let i=0;i<=24;i++){
  roll.age=i*STEP
  hero.update(roll,time+=STEP,STEP)
}
for(let i=0;i<35;i++){
  const snap=Object.freeze({...f,age:i*STEP,x:14,z:-6+i*.082,yaw:0,warp:i===0})
  time+=STEP
  hero.update(snap,time,STEP)
  echo.update(snap,time,STEP)
  same(points(boots),points(ghost),'stale contact after warp')
}
console.log('Footing at 60/15 Hz, '+total+' contact pairs, peak drift '+worst.toExponential(2)+
  ' m/s, sole clearance '+(minGround*1e3).toFixed(2)+'–'+(maxGround*1e3).toFixed(2)+' mm')
