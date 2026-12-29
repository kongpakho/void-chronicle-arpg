import * as T from 'three'
import {mulberry32} from '../../game/rng.js'
import {bounds,type Event,type Point} from './combat.ts'
import type {Court} from './courts.ts'

const limit=40, gravity=15, surface=.024
const tau=Math.PI*2
export const curb=.55

// A broken plate with uneven cuts, a raised face and a narrow polished lip.
// The visible facets and ground contacts share the same vertices.
function plate(){
  const shape=[[-.61,-.29],[-.16,-.56],[.58,-.12],[.39,.36],[-.29,.57]]
  const rim=shape.map(([x,z])=>new T.Vector3(x,.013,z))
  const top=rim.map(v=>new T.Vector3(v.x*.82,.13+v.x*.05,v.z*.82))
  const base=rim.map(v=>new T.Vector3(v.x*.91,-.14,v.z*.91))
  const crown=new T.Vector3(.13,.21,-.06),bottom=new T.Vector3(0,-.14,0)
  const points:number[]=[],colors:number[]=[]
  function face(a:T.Vector3,b:T.Vector3,c:T.Vector3,tone:number){
    for(const v of [a,b,c]){
      points.push(v.x,v.y,v.z)
      colors.push(tone,tone,tone)
    }
  }
  for(let i=0;i<rim.length;i++){
    const j=(i+1)%rim.length
    face(crown,top[j],top[i],i%2?.63:.48)
    face(top[i],top[j],rim[i],1)
    face(top[j],rim[j],rim[i],.91)
    face(rim[i],rim[j],base[i],.37)
    face(rim[j],base[j],base[i],.31)
    face(bottom,base[i],base[j],.45)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return {geometry,hull:[...rim,...top,...base,crown,bottom]}
}

// Larger bursts take precedence if a single impact also breaks armor or kills.
const bursts={block:2,hit:2,drop:4,counter:5,shatter:7,pincer:7,execute:9,quake:12,wall:7,rupture:13}
type Burst=Event & {kind:keyof typeof bursts}
function isBurst(e:Event):e is Burst{
  if(e.kind==='hit')return !e.blocked&&(e.art==='verdict'||e.art==='smash'||e.foe==='astron'&&(e.force??0)>=.72)
  return Object.hasOwn(bursts,e.kind)&&(e.kind!=='pincer'||!!e.brokeArmor)
}
const nearby=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)<.4
const iron=[0x8ba1bd,0xd7ad6f,0x596b8e,0xe2c491]
const frost=[0xbdeeff,0x7ca4cb,0xebdaaa]
const forge=[0xf3893e,0x604853,0xe8b567,0xac542f]
const soot=new T.Color(0x473444)

// On an oblique collision the incoming slash and the wall normal differ.
// Resolve both components at corners to keep the debris in the arena.
export function wallNormal(e:Event){
  // The fracture arcs and the scatter fan both face *into* the wall,
  // while the simulation gives the normal pointing back into play.
  if(e.normal)return Math.atan2(-e.normal.x,-e.normal.z)
  const x=Math.abs(e.x)>=bounds.x-.001?Math.sign(e.x):0
  const z=Math.abs(e.z)>=bounds.z-.001?Math.sign(e.z):0
  return x||z?Math.atan2(x,z):e.angle
}

function shard(){
  return {
    pos:new T.Vector3(), speed:new T.Vector3(), size:new T.Vector3(),
    axis:new T.Vector3(), rotation:new T.Quaternion(), rest:new T.Quaternion(),
    tint:new T.Color(), hot:false, spin:0, age:0, life:0, landed:false,
  }
}

type Chip=ReturnType<typeof shard>
function repel(p:Chip,nx:number,nz:number,depth:number){
  p.pos.x+=nx*depth
  p.pos.z+=nz*depth
  const incoming=p.speed.x*nx+p.speed.z*nz
  if(incoming>=0)return
  // Only damp the normal component. A glancing hit skims along the wall.
  p.speed.x-=1.42*incoming*nx
  p.speed.z-=1.42*incoming*nz
}

function rebound(p:Chip,court:Court){
  // Enclose the tumbling plate, including the lip, in a horizontal disc.
  const radius=p.size.z*.72
  const margin=curb-radius,x=court.x+margin,z=court.z+margin
  if(Math.abs(p.pos.x)>x)repel(p,-Math.sign(p.pos.x),0,Math.abs(p.pos.x)-x)
  if(Math.abs(p.pos.z)>z)repel(p,0,-Math.sign(p.pos.z),Math.abs(p.pos.z)-z)
  if(court.cut){
    const depth=(Math.abs(p.pos.x)+Math.abs(p.pos.z)-court.x-court.z+court.cut)*Math.SQRT1_2-margin
    if(depth>0)repel(p,-Math.sign(p.pos.x)*Math.SQRT1_2,-Math.sign(p.pos.z)*Math.SQRT1_2,depth)
  }
  for(const b of court.blocks){
    const dx=p.pos.x-b.x,dz=p.pos.z-b.z,r=b.r+radius
    const d2=dx*dx+dz*dz
    if(d2>=r*r)continue
    const d=Math.sqrt(d2)
    repel(p,d?dx/d:1,d?dz/d:0,r-d)
  }
}

export function fragments(scene:T.Scene){
  const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  const {geometry,hull}=plate()
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.66,roughness:.39})
  const chips=new T.InstancedMesh(geometry,material,limit)
  chips.name='Shattered plate'
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  chips.frustumCulled=false
  chips.receiveShadow=true
  chips.count=0
  chips.visible=false
  scene.add(chips)

  const pool=Array.from({length:limit},shard)
  const pending:Burst[]=[], recent:(Point & {age:number})[]=[]
  const matrix=new T.Matrix4(), scale=new T.Vector3(), color=new T.Color()
  const delta=new T.Quaternion(), up=new T.Vector3(0,1,0)
  let random=mulberry32(721), count=0

  function reset(){
    count=chips.count=pending.length=recent.length=0
    chips.visible=false
    random=mulberry32(721)
  }
  function add(e:Event){
    if(!isBurst(e)||reduced?.matches)return
    const i=pending.findIndex(other=>nearby(other,e))
    if(i>=0){
      if(bursts[e.kind]>bursts[pending[i].kind])pending[i]=e
    }else if(pending.length<8&&(e.kind==='wall'||e.kind==='rupture'||!recent.some(other=>nearby(other,e))))pending.push(e)
  }
  function scatter(e:Burst){
    const parry=e.kind==='counter'||e.kind==='block',forgeHit=e.kind==='quake'||(e.foe==='astron'&&!parry)
    const center=e.contact??e,height=e.contact?.y??(forgeHit?1.94:parry?.85:e.foe==='hound'?.48:1.02)
    const palette=forgeHit?forge:parry||e.ghost?frost:iron
    const crack=e.kind==='rupture',wall=e.kind==='wall'
    const heavy=e.art==='verdict'||e.art==='smash'
    const power=e.kind==='quake'?1.32:crack?1.37:wall?1.17:.64+.47*(e.force??.56)
    const pieces=e.kind==='hit'&&heavy?5:bursts[e.kind]
    const n=Math.ceil(pieces*(scene.userData.echoLowPower?.57:1))
    // Send paired hits to either side of the swords so the duel stays readable.
    const lateral=e.kind==='pincer'||e.kind==='execute'||e.kind==='shatter'||heavy
    const heading=wall?wallNormal(e):crack?e.angle:e.origin?Math.atan2(e.x-e.origin.x,e.z-e.origin.z):e.angle
    const fan=wall&&!e.normal&&Math.abs(e.x)>=bounds.x-.001&&Math.abs(e.z)>=bounds.z-.001?1.48:2.38
    recent.push({x:e.x,z:e.z,age:0})
    for(let i=0;i<n&&count<limit;i++){
      const p=pool[count++]
      // A wall kicks pieces back into the room. Split armour fans forward
      // and sideways from the struck surface, leaving the attacker readable.
      const angle=wall?heading+Math.PI+(random()-.5)*fan:
        crack?heading+(i%2?1:-1)*(.34+random()*1.22):
        lateral?heading+(i%2?1:-1)*(.88+random()*1.14):tau*(i+random()*.7)/n
      const x=Math.sin(angle),z=Math.cos(angle),offset=e.contact?.064:forgeHit?.69:parry?.48:.32
      const speed=(1.54+random()*1.54)*power
      p.pos.set(center.x+x*offset,height+offset*(random()-.5),center.z+z*offset)
      p.speed.set(x*speed,(1.16+random()*1.64)*power,z*speed)
      const size=(.096+random()*.105)*(crack&&i%4===0?1.84:forgeHit?1.18:parry?.61:power)
      p.size.set(size*(.58+random()*.43),size*(.46+random()*.42),size)
      p.axis.set(x,random()-.5,z).normalize()
      p.spin=(6+random()*10)*(i%2?-1:1)
      p.rest.setFromAxisAngle(up,random()*tau)
      p.rotation.setFromAxisAngle(p.axis,random()*tau)
      p.tint.setHex(palette[i%palette.length])
      p.hot=forgeHit
      p.age=0
      p.life=(forgeHit?1.43:1.05)+random()*.27
      p.landed=false
    }
  }

  function integrate(p:Chip,dt:number,court:Court|null){
    if(!p.landed){
      p.pos.addScaledVector(p.speed,dt)
      p.pos.y-=gravity*dt*dt*.5
      p.speed.y-=gravity*dt
      p.rotation.premultiply(delta.setFromAxisAngle(p.axis,p.spin*dt))
      if(court)rebound(p,court)
      else{
        if(Math.abs(p.pos.x)>6.9){p.pos.x=Math.sign(p.pos.x)*6.9;p.speed.x*=-.42}
        if(Math.abs(p.pos.z)>5.9){p.pos.z=Math.sign(p.pos.z)*5.9;p.speed.z*=-.42}
      }
    }else{
      p.rotation.slerp(p.rest,1-Math.exp(-24*dt))
    }
    matrix.compose(p.pos,p.rotation,scale)
    const m=matrix.elements
    // Project the asymmetric plate onto world Y. The contact height follows
    // its rotation and final shrink instead of floating above the stone.
    let support=0
    for(const v of hull)support=Math.max(support,-m[1]*v.x-m[5]*v.y-m[9]*v.z)
    if(p.landed||p.pos.y<=surface+support){
      p.pos.y=m[13]=surface+support
      if(!p.landed&&p.speed.y<0){
        p.speed.y*=-.33
        p.speed.x*=.64
        p.speed.z*=.64
        p.spin*=.59
        p.landed=p.speed.y<.95
      }
    }
  }
  function draw(dt:number,court:Court|null=null){
    if(!count&&!pending.length&&!recent.length)return
    if(reduced?.matches||dt>2||!Number.isFinite(dt)){reset();return}
    dt=Math.max(0,dt)
    for(const e of pending)scatter(e)
    pending.length=0
    for(let i=recent.length-1;i>=0;i--){
      if((recent[i].age+=dt)>.12)recent.splice(i,1)
    }
    const steps=Math.max(1,Math.ceil(dt*90))
    for(let i=0;i<count;){
      const p=pool[i]
      p.age+=dt
      if(p.age>=p.life){
        pool[i]=pool[--count]
        pool[count]=p
        continue
      }
      scale.copy(p.size).multiplyScalar(T.MathUtils.smoothstep(p.life-p.age,0,.28))
      for(let j=0;j<steps;j++)integrate(p,dt/steps,court)
      chips.setMatrixAt(i,matrix)
      color.copy(p.tint)
      if(p.hot)color.lerp(soot,T.MathUtils.smoothstep(p.age,.32,p.life)*.85)
      chips.setColorAt(i,color)
      i++
    }
    chips.count=count
    chips.visible=count>0
    chips.instanceMatrix.needsUpdate=true
    if(chips.instanceColor)chips.instanceColor.needsUpdate=true
  }
  return {add,draw,reset}
}
