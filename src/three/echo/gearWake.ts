import * as T from 'three'
import type {Frame} from './combat.ts'
import type {Actor} from './knight.ts'
import type {EvolutionLook} from './evolutionLook.ts'
import {sigilColors,type GearItem} from './gear.ts'

const palette=sigilColors.map(rgb=>new T.Color(rgb).multiplyScalar(1.85))
const gold=new T.Color(0xffcc65).multiplyScalar(2.75)
const count=36
const particle=()=>({
  position:new T.Vector3(),velocity:new T.Vector3(),axis:new T.Vector3(),
  age:0,life:0,tint:palette[0],gilt:false,ground:false,length:0,gravity:0,
})

// A soft lens and two cut facets per mark. The facets sample only the white
// centre of the halo so glints stay sharp without another material or pass.
function batch(scene:T.Scene,halo:T.Texture){
  const capacity=count*12
  const buffer=(size:number)=>new T.BufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage)
  const position=buffer(3),color=buffer(4)
  const uv=new T.BufferAttribute(new Float32Array(capacity*2),2)
  const indices:number[]=[]
  for(let i=0;i<capacity;i+=4){
    indices.push(i,i+1,i+2,i,i+2,i+3)
    if(i%12===0)uv.setXY(i,0,0).setXY(i+1,1,0).setXY(i+2,1,1).setXY(i+3,0,1)
    else for(let j=i;j<i+4;j++)uv.setXY(j,.5,.5)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',position).setAttribute('color',color).setAttribute('uv',uv)
  shape.setIndex(indices)
  shape.setDrawRange(0,0)
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({
    map:halo,vertexColors:true,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,
    depthWrite:false,forceSinglePass:true,fog:false,
  }))
  mesh.name='Sigil wake'
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=4
  scene.add(mesh)
  let n=0
  function vertex(p:T.Vector3,v:T.Vector3,k:number,c:T.Color,a:number){
    position.setXYZ(n,p.x+v.x*k,p.y+v.y*k,p.z+v.z*k)
    color.setXYZW(n++,c.r,c.g,c.b,a)
  }
  function facet(p:T.Vector3,u:T.Vector3,v:T.Vector3,x:number,y:number,tint:T.Color,alpha:number){
    vertex(p,u,x,tint,alpha);vertex(p,v,y,tint,alpha)
    vertex(p,u,-x,tint,alpha);vertex(p,v,-y,tint,alpha)
  }
  function flush(){
    shape.setDrawRange(0,n/4*6)
    mesh.visible=!!n
    if(n)position.needsUpdate=color.needsUpdate=true
    n=0
  }
  return {facet,flush}
}

// Call after posing the hero. Toe bones and weapon sockets are sampled in
// world space, so sparks stay where the steel moved even when the hero turns.
export function gearWake(scene:T.Scene,halo:T.Texture){
  const {facet,flush}=batch(scene,halo)
  const pool=Array.from({length:count},particle)
  const up=new T.Vector3(0,1,0),side=new T.Vector3(),normal=new T.Vector3()
  const root=new T.Vector3(),last=new T.Vector3(),delta=new T.Vector3(),at=new T.Vector3()
  const tip=new T.Vector3(),heel=new T.Vector3(),blade=new T.Vector3(),previous=new T.Vector3(),edge=new T.Vector3()
  const toes=['ball_l','ball_r'].map(name=>({name,joint:undefined as T.Object3D|undefined,down:false}))
  const slots:Array<GearItem|undefined>=[]
  let owner:T.Group|undefined,signature=0,ready=false,cursor=0,live=0,serial=0
  let stride=0,foot=1,stroke=false,age=0,combo=0,art:Frame['art'],carry=0
  let look:EvolutionLook|undefined,casting=false,hueKey=0
  function reset(){
    if(live)for(const p of pool)p.life=0
    ready=stroke=casting=false
    live=stride=carry=0
    for(const toe of toes)toe.down=false
    flush()
  }
  function setFinery(next:EvolutionLook){
    let key=(next.set*5+(next.setAffix??-1)+1)*2+Number(!!next.low)
    for(let i=0;i<4;i++)key=key*10+((next.gems[i]??-1)+1)*2+Number(!!next.legendary[i])
    if(key!==hueKey)reset()
    hueKey=key
    look=next
  }
  function birth(item:GearItem,ground:boolean,axis:T.Vector3){
    const p=pool[cursor]
    cursor=(cursor+1)%count
    if(!p.life)live++
    const stone=look?.gems[item.slot]??-1
    const resonance=look?.setAffix===item.affix?look.set:0
    const quality=item.rarity+item.temper+resonance*.5+Number(stone>=0)
    p.position.copy(at)
    p.age=0;p.ground=ground
    p.tint=palette[stone]??palette[item.affix]
    p.gilt=item.rarity>=2||item.temper>=2||resonance>=2
    p.life=(ground?.31:.18)+quality*.017
    p.length=(ground?.22:.074)*(1+.07*quality)
    p.axis.copy(axis)
    if(!ground){
      // Seed with a golden-angle sequence, never the expedition's game RNG.
      const phase=++serial*2.399963
      p.velocity.copy(axis).multiplyScalar(.48+.34*Math.sin(phase))
      p.velocity.x+=.43*Math.cos(phase)
      p.velocity.y+=.49+.5*Math.cos(phase*2)
      p.velocity.z+=.43*Math.sin(phase)
      p.gravity=(stone>=0?stone:item.affix)===3?-.45:3.2
    }
    return p
  }
  function plant(boot:GearItem,accent:GearItem){
    at.y=root.y+.047
    birth(boot,true,delta)
    birth(accent,false,edge.copy(delta).negate())
    stride=0
  }
  function draw(){
    if(!live){flush();return}
    for(const p of pool){
      if(!p.life)continue
      const fraction=p.age/p.life
      const fade=(1-fraction)**1.45,span=p.length*(1-.46*fraction)
      const u=p.axis,c=p.tint
      side.crossVectors(u,up)
      if(side.lengthSq()<.001)side.set(1,0,0)
      else side.normalize()
      // The boot's facets lie on the floor. A flying glint has two
      // perpendicular facets so even a vertical sword cut reads edge-on.
      if(p.ground)normal.copy(side)
      else normal.crossVectors(u,side)
      facet(p.position,u,side,span*2.35,span*1.7,c,.52*fade)
      facet(p.position,u,side,span,span*.14,c,fade)
      facet(p.position,normal,u,span*(p.gilt?.59:.31),span*.1,p.gilt?gold:c,fade*.92)
    }
    flush()
  }
  function render(actor:Actor,f:Frame,items:GearItem[],dt:number,reduced:boolean){
    if(reduced||look?.low||!items.length||!actor.root.visible||f.warp||!Number.isFinite(dt)||dt<0||dt>.2){
      reset();return
    }
    slots.fill(undefined)
    let key=0
    for(const i of items){
      slots[i.slot]=i
      key+=(1+i.affix+4*i.temper+16*i.rarity)*65**i.slot
    }
    if(owner!==actor.root){
      owner=actor.root
      for(const toe of toes)toe.joint=owner.getObjectByName(toe.name)
      reset()
    }
    actor.root.getWorldPosition(root)
    if(signature!==key||root.distanceToSquared(last)>2.56)reset()
    signature=key
    if(!ready){last.copy(root);ready=true}
    if(!dt)return
    if(live)for(const p of pool){
      if(!p.life)continue
      p.age+=dt
      if(p.age>=p.life){p.life=0;live--;continue}
      if(!p.ground){
        p.position.addScaledVector(p.velocity,dt)
        p.velocity.y-=dt*p.gravity
      }
    }
    delta.subVectors(root,last).y=0
    last.copy(root)
    const step=delta.length()
    const boot=slots[3]??slots[1]??slots[2]??items[0]
    const cuff=slots[0]??slots[2]??slots[1]??items[0]
    // A single rising constellation on cast. Keep the effect above the floor
    // so it cannot be mistaken for a damage telegraph or a puzzle plate.
    if(f.pose==='cast'&&!casting&&look&&look.set>=2){
      const points=look.set===4?12:6
      for(let i=0;i<points;i++){
        const angle=2*Math.PI*i/points+f.yaw
        normal.set(Math.cos(angle),.54,Math.sin(angle)).normalize()
        at.copy(root).addScaledVector(normal,.39)
        at.y+=.63+.11*(i%2)
        const spark=birth(slots[i%4]??cuff,false,normal)
        spark.velocity.copy(normal).multiplyScalar(.42);spark.velocity.y=1.1
        spark.tint=palette[look.setAffix??-1]??spark.tint
        spark.gilt=true;spark.life=.42
      }
    }
    casting=f.pose==='cast'
    if((f.pose==='run'||f.pose==='roll')&&step>.0001){
      delta.normalize()
      stride+=step
      if(f.pose==='run'&&toes[0].joint&&toes[1].joint){
        for(const toe of toes){
          toe.joint!.getWorldPosition(at)
          const down=at.y-root.y<(toe.down?.132:.093)
          if(down&&!toe.down&&stride>.16)plant(boot,slots[1]??boot)
          toe.down=down
        }
      }else if(stride>.74){
        // During rolls the boots leave the floor. Follow the skid instead.
        foot=-foot
        at.copy(root).addScaledVector(side.crossVectors(delta,up),.11*foot)
        plant(boot,slots[1]??boot)
      }
    }else if(f.pose!=='run'&&f.pose!=='roll'){
      stride=0;toes[0].down=toes[1].down=false
    }
    // Leave the full ribbon to bladeTrail. Only shed small flecks outside
    // the leading edge, by distance, never on a held contact or a new combo.
    if(actor.blade&&f.pose==='swing'&&f.art!=='charge'&&f.age<f.duration*.91){
      actor.blade(tip,heel)
      blade.subVectors(tip,heel).normalize()
      tip.addScaledVector(blade,.087)
      const arc=edge.subVectors(tip,previous).length()
      if(stroke&&combo===f.combo&&art===f.art&&age<f.age&&arc>.0001&&arc<2.15){
        edge.normalize()
        const spacing=.34-.018*(cuff.temper+cuff.rarity)
        for(let d=spacing-carry;d<=arc;d+=spacing){
          at.copy(previous).addScaledVector(edge,d)
          birth(serial%3===2&&slots[2]?slots[2]:cuff,false,blade)
        }
        carry=(carry+arc)%spacing
      }else if(f.age!==age||!stroke)carry=0
      previous.copy(tip);age=f.age;combo=f.combo;art=f.art;stroke=true
    }else stroke=false
    draw()
  }
  return Object.assign(render,{setFinery})
}
