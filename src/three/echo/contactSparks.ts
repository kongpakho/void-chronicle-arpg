import * as T from 'three'
import {mulberry32} from '../../game/rng.js'
import type {Cue,Event} from './combat'

// A block, its chip damage and the hit number describe a single contact.
// Keep both colours when the two blades actually meet opposite sides.
const priority:Partial<Record<Cue,number>>={
  hit:1,block:2,shatter:3,counter:4,sync:5,pincer:6,execute:7
}
const hot=new T.Color(0xffad4a).multiplyScalar(3.4)
const cold=new T.Color(0x54cfff).multiplyScalar(3.2)
const steel=new T.Color(0xb3d5ff).multiplyScalar(2.34)
const white=new T.Color(0xffedd2).multiplyScalar(4.4)
const random=mulberry32(9405)
const grains=Array.from({length:36},(_,i)=>({
  angle:i*2.39996,speed:1.43+random()*4.71,lift:random()*5.4-1.62,
  drag:2+random()*4,length:.016+random()**2*.048,
  width:.009+random()*.01,life:.17+random()*.289
}))

export function contactSparks(scene:T.Scene){
  const capacity=216
  const geometry=new T.BufferGeometry()
  const attribute=(n:number)=>new T.BufferAttribute(new Float32Array(n*capacity*4),n).setUsage(T.DynamicDrawUsage)
  const points=attribute(3),tones=attribute(4),indices=[]
  for(let i=0;i<capacity*4;i+=4)indices.push(i,i+1,i+2,i+1,i+3,i+2)
  geometry.setIndex(indices)
  geometry.setDrawRange(0,0)
  geometry.setAttribute('position',points);geometry.setAttribute('color',tones)
  const spray=new T.Mesh(geometry,new T.MeshBasicMaterial({
    transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,
    depthWrite:false,vertexColors:true,forceSinglePass:true,fog:false
  }))
  spray.name='Steel contacts'
  spray.renderOrder=6;spray.frustumCulled=false;spray.visible=false
  scene.add(spray)
  const slots=Array.from({length:8},()=>({ev:null as Event|null,rank:0,age:0,seed:0}))
  let current=0,limit=0,serial=0
  function reset(){
    for(const slot of slots)slot.ev=null
    geometry.setDrawRange(0,0)
    spray.visible=false;serial=0
  }
  function add(e:Event){
    const rank=priority[e.kind]
    if(!rank)return false
    let free=slots[0]
    for(const slot of slots){
      if(!slot.ev){free=slot;continue}
      const p=slot.ev
      if(slot.age===0&&((e.contact&&p.contact===e.contact)||
        (p.x===e.x&&p.z===e.z&&p.ghost===e.ghost&&p.combo===e.combo))){
        if(rank>slot.rank){slot.ev=e;slot.rank=rank}
        return true
      }
      if(free.ev&&slot.rank-slot.age*18<free.rank-free.age*18)free=slot
    }
    if(free.ev&&rank<free.rank-free.age*18)return true
    free.ev=e;free.rank=rank;free.age=0;free.seed=++serial*2.4
    return true
  }

  // Each small kite has a white-hot point and a vanishing, tapered tail.
  // The cross product faces it toward the arena camera while retaining
  // its actual depth, so the streaks can pass behind armour and weapons.
  function streak(x:number,y:number,z:number,dx:number,dy:number,dz:number,w:number,c:T.Color,a:number){
    if(current>=limit||a<=0)return
    const side=dy*.76-dz*.65
    const k=w/(Math.sqrt(side*side+dx*dx)+.00001),u=side*k,v=-dx*k
    const i=current++*4
    points.setXYZ(i,x-dx,y-dy,z-dz)
    points.setXYZ(i+1,x+u,y+v*.76,z-v*.65)
    points.setXYZ(i+2,x-u,y-v*.76,z+v*.65)
    points.setXYZ(i+3,x+dx*.14,y+dy*.14,z+dz*.14)
    tones.setXYZW(i,c.r,c.g,c.b,0)
    tones.setXYZW(i+1,c.r,c.g,c.b,a);tones.setXYZW(i+2,c.r,c.g,c.b,a)
    tones.setXYZW(i+3,white.r,white.g,white.b,a)
  }
  function draw(dt:number,reduced:boolean,low:boolean){
    if(reduced){if(spray.visible||slots.some(slot=>slot.ev))reset();return}
    current=0;limit=low?108:capacity
    for(const slot of slots){
      const e=slot.ev
      if(!e)continue
      const age=slot.age
      slot.age+=dt
      if(slot.age>.47)slot.ev=null
      const p=e.contact??e
      const x=p.x,z=p.z+.035,y=(e.contact?.y??(e.foe==='hound'?.51:1.14))+.04
      const guard=e.kind==='counter',block=e.kind==='block'||e.blocked
      const strength=e.force??(guard?.85:.39)
      const source=block?steel:guard||e.ghost?cold:hot
      const pair=slot.rank>=5
      const peak=1-age/(.089+strength*.11)
      const size=(.53+.84*strength)*(block?.73:1)
      if(peak>0){
        const tilt=guard?0:block?.82:e.combo===2?1.26:e.combo===1?-.44:.39
        for(let i=0;i<10;i++){
          const a=tilt+i*Math.PI/5
          const r=size*peak*(i%5===0?.64:i%5===2?.38:.21)
          const dy=Math.sin(a)*r
          streak(x,y,z,Math.cos(a)*r,dy*.76,-dy*.65,.066*peak*size,
            i%5===0?white:source,peak*.77)
        }
      }
      const count=Math.min(grains.length,Math.ceil((block?10:13+strength*20)*(low?.56:1)))
      for(let i=0;i<count&&current<limit;i++){
        const g=grains[i],life=g.life*(block?.68:1)
        if(age>=life)continue
        const a=e.angle+g.angle+slot.seed
        const speed=g.speed*size
        const side=e.combo===1?-.29:e.combo===0?.25:0
        const vx=(Math.sin(a)+Math.cos(e.angle)*side)*speed
        const vz=(Math.cos(a)-Math.sin(e.angle)*side)*speed
        const vy=(g.lift+(guard?1.27:0))*size
        const time=age+.026,drag=Math.exp(-g.drag*time),distance=(1-drag)/g.drag
        const h=y+vy*distance-6.9*time*time
        if(h<.04)continue
        const fade=1-(age/life)**1.45,tail=g.length*(.64+.61*fade)
        const tint=pair&&i%2?(e.ghost?hot:cold):i%7===0?white:source
        streak(x+vx*distance,h,z+vz*distance,vx*drag*tail,(vy*drag-13.8*time)*tail,
          vz*drag*tail,g.width*(.47+fade*.68),tint,fade)
      }
    }
    spray.visible=current>0
    geometry.setDrawRange(0,current*6)
    if(current){
      for(const attribute of [points,tones]){
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0,current*4*attribute.itemSize)
        attribute.needsUpdate=true
      }
    }
  }
  return {add,draw,reset}
}
