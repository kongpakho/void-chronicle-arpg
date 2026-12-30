import * as T from 'three'
import type {Duel,Point} from './combat.ts'
import {weaponMesh} from './weaponMesh.ts'
import {worldPool} from './worldPool.ts'
import {worldEvents,type Flare} from './worldEvents.ts'

const {sin,cos,PI}=Math
const tint=(hex:number)=>new T.Color(hex).multiplyScalar(1.65)
const gold=tint(0xffbf52),frost=tint(0x6bdcff),fire=tint(0xff542b),jade=tint(0x45fca1)
const violet=tint(0xbb78ff),ivory=tint(0xffedbf)
type Brush=ReturnType<typeof weaponMesh>

function beacon(b:Brush,p:Point,t:number,low:boolean){
  b.place(p.x,p.z)
  const h=2.2+.19*sin(3*t)
  b.shard(0,.15,0,0,h,0,.085,gold,.8,.13)
  b.shard(0,.15,0,0,h*.76,0,.024,ivory,.85,.13)
  for(let i=0;i<(low?3:6);i++){
    const a=t+i*2.4,u=(i*.31+t*.49)%1
    b.shard(.34*sin(a),.36+u*h,.34*cos(a),0,.17,0,.034,gold,sin(u*PI))
  }
}

// The direct preset skips the imported shaders. Keep both a rotating
// landmark at the linked pads and a few translucent wisps underfoot.
function lowScenery(b:Brush,g:Duel,t:number){
  if(g.wave===1&&g.court){
    for(const pad of g.court.pads){
      b.place(pad.x,pad.z)
      for(let i=0;i<3;i++){
        const a=t*1.6+i*2*PI/3
        b.arc(0,.12,0,pad.r*.72,.08,frost,.58,a,1.35)
        b.shard(sin(a)*.8,.14,cos(a)*.8,0,.64,0,.065,violet,.7)
      }
    }
  }else if(g.field){
    b.place(-3,-3.8)
    for(let i=0;i<5;i++){
      const r=i*1.83+t*.19
      b.shard(-2.2+sin(r),.11+.06*sin(2*r),cos(r),3.7,.02,.38,.31,frost,.088)
    }
  }
}

function stroke(b:Brush,f:Flare,p:Point,u:number,low:boolean){
  const {id,size,y}=f,k=1-u
  b.place(p.x,p.z,f.yaw)
  if(id==='ray'){
    // Keep the full line clipped at the same stop as its warning.
    for(const side of [-1,1]){
      b.shard(side*size,.23,0,0,0,f.reach,.075,fire,k)
      b.shard(0,.42,0,side*size,.22,f.reach,.065,ivory,k)
    }
    return
  }
  if(id==='parry'||id==='ward'){
    for(const side of [-1,1])
      b.arc(0,y,0,.42+size*.6,.084,frost,k,-1.34,2.68,side*.48)
    b.shard(0,y-.46,.45,0,1,0,.11,ivory,k)
    return
  }
  if(id==='slice'||id==='echo'){
    b.arc(0,.9,0,2.65*size,.13,id==='echo'?frost:gold,k,-1.9+u,2.24,.41)
    return
  }
  const healing=id==='revive'||id==='heal'
  const cold=id==='ice'||id==='frost'||id==='rain'||id==='tide'
  const magic=id==='stars'||id==='warp'||id==='bind'||id==='abyss'||id==='storm'
  const col=healing?jade:cold?frost:magic?violet:id==='spark'||id==='runes'?gold:fire
  const radius=size*(1+u*1.36)
  if(healing||magic||cold||id==='runes')
    b.arc(0,y+.03,0,radius,.056,col,k*.75)
  if(id==='bolt'){
    let x=0
    for(let j=0;j<5;j++){
      const next=.19*sin(j*13+f.x)
      b.shard(x,.06+j*.78,0,next-x,.78,0,.07,frost,k)
      x=next
    }
    return
  }
  if(id==='rain'){
    for(let j=0;j<(low?3:6);j++){
      const a=j*2.4,d=size*(.55+.24*j)
      const x=sin(a)*d,z=cos(a)*d,h=.12+Math.max(0,1+j*.12-u*3)*2.4
      b.shard(x,h,z,0,.96,0,.095,frost,k,.8)
      b.shard(x-.19,h+.8,z,.38,0,0,.044,ivory,k)
    }
    return
  }
  if(id==='stars'){
    for(let i=0;i<3;i++){
      const a=2*PI*i/3+u*3,r=size*(1-u*.85)
      b.shard(r*sin(a),y+u*1.9,r*cos(a),-.16*cos(a),-.58,.16*sin(a),.072,frost,k)
    }
  }
  if(low&&(id==='gust'||id==='storm'||id==='abyss'||id==='sun')){
    for(let j=0;j<4;j++)b.arc(0,.16+j*.43,0,.45+j*.19,.088,
      id==='sun'?fire:violet,k,j+u*7,3.92,.17)
  }
  if(id==='fire'||id==='flare'||id==='lava'||id==='dust')
    b.arc(0,.08,0,radius,.12,id==='dust'?gold:fire,k*.74)
  const n=low?4:8
  for(let i=0;i<n;i++){
    const a=i*2*PI/n+(magic?u*2:.34)
    const r=radius*(.72+.22*sin(i*71)),x=sin(a)*r,z=cos(a)*r
    const rise=healing||magic||id==='steam'||id==='gate'
    const h=rise?u*(1.3+.62*cos(i*41)):size*4*u*k*(.76+.54*sin(i*7))
    if(rise){
      b.shard(x,y+h,z,0,.21,0,.045,col,k)
      if(healing)b.shard(x-.082,y+h+.11,z,.164,0,0,.035,jade,k)
    }else{
      const d=id==='spark'?.76:.29
      b.shard(x,y+h,z,x*d,.07+h*.21,z*d,.04,i%3?col:ivory,k)
    }
  }
}

export function worldEffects(scene:T.Scene,halo:T.Texture){
  const events=worldEvents(),pool=worldPool(scene)
  let batch:Brush|undefined,clock=0,tail=0
  function reset(){
    events.reset();pool.reset()
    clock=tail=0
    batch?.dispose();batch=undefined
  }
  function draw(g:Duel,dt:number,hidden:boolean){
    const low=!!scene.userData.echoLowPower
    const ending=g.mode==='lost'||g.mode==='won'
    if(ending)tail+=dt
    else tail=0
    const time=g.time+tail
    events.trim(time)
    if(hidden){
      if(batch)batch.root.visible=false
      pool.begin(0);pool.finish()
      return
    }
    clock=g.mode==='ready'?clock+dt:time
    const treasure=g.field?.treasure,hero=g.hero
    const danger=!!g.eclipse?.zones.length||g.enemies.some(m=>m.warning)
    const casting=!!g.weaponArt?.effect||!!g.technique?.effect
    const max=low?0:danger||casting?1:3
    pool.begin(max)
    if(!batch){
      batch=weaponMesh(scene,halo)
      batch.root.name='戰場光跡'
    }
    const b=batch
    b.begin(low)
    for(let i=0;i<Math.min(events.live.length,low?4:8);i++){
      const f=events.live[i],u=(time-f.start)/f.life
      const p=f.follow?hero:f
      stroke(b,f,p,u,low)
      // Never stretch a beam's endpoint as it fades.
      const scale=f.size*(f.reach?1:Math.min(1,(1-u)*4))
      const duration=f.id==='parry'?.48:f.id==='slice'||f.id==='echo'?.82:1.72
      pool.sample(f,f.id,p,f.y,f.yaw,scale,.085+u*duration,f.reach)
    }
    for(let i=0;i<Math.min(6,g.arrows.length);i++){
      const a=g.arrows[i]
      b.place(a.x,a.z,a.yaw)
      b.shard(0,.95,0,0,0,-1.12,.066,fire,.84)
      b.shard(0,.95,0,0,0,-.64,.032,ivory,.91)
    }
    if(treasure)beacon(b,treasure,time,low)
    if(!danger&&!casting&&!ending){
      if(g.finery?.legendary.some(Boolean)||g.outfit.some(item=>item.rarity===3)){
        b.place(hero.x,hero.z)
        for(let i=0;i<3;i++){
          const a=i*2*PI/3+clock*1.36
          b.arc(0,.093,0,.66,.039,gold,.45,a,.74)
          b.shard(.66*sin(a),.1,.66*cos(a),0,.15,0,.04,gold,.64)
        }
      }
      if(low&&!g.eclipse)lowScenery(b,g,clock)
      else if(!g.eclipse&&g.wave===1&&g.court){
        for(const pad of g.court.pads)pool.sample(pad,'gate',pad,.04,0,.33,clock)
      }else if(g.field&&!g.eclipse){
        pool.sample('fog','mist',{x:-3,z:-3.8},.035,0,.75,clock)
      }
    }
    pool.finish()
    b.finish()
  }
  return {step:events.step,draw,reset,prepare:pool.prepare}
}
