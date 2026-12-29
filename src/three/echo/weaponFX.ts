import * as T from 'three'
import type {Duel,Event} from './combat.ts'
import type {Actor} from './knight.ts'
import type {WeaponCast} from './weaponArt.ts'
import {weaponMesh} from './weaponMesh.ts'
import {skillFX,ink,hot} from './weaponSkillFX.ts'
import {weapons} from './weapons.ts'

const ghost=new T.Color(0x6bdfff).multiplyScalar(1.58)
type Brush=ReturnType<typeof weaponMesh>
type Contact={cue?:Event;start:number;tip:T.Vector3}
const {sin,cos,PI}=Math

// Staff hits are instantaneous, not projectiles. Bind the first frame to
// the crystal centre, then keep that world-space point as the beam fades.
function bolt(b:Brush,e:Event,tip:T.Vector3,age:number,alpha:number,still:boolean,low:boolean){
  const dx=e.x-tip.x,dz=e.z-tip.z,len=Math.hypot(dx,dz),dy=1-tip.y
  const col=e.ghost?ghost:ink.staff
  const scale=e.combo===2?1.3:1
  b.place(tip.x,tip.z,Math.atan2(dx,dz))
  b.shard(0,tip.y,0,0,dy,len,.17*scale,col,.82*alpha)
  b.shard(0,tip.y,0,0,dy,len,.044*scale,hot,alpha)
  if(still)return
  b.glow(0,tip.y,0,1.32*scale,col,.72*alpha)
  b.glow(0,1,len,1.55*scale,col,.85*alpha)
  if(low||len<.5)return
  // Two crossing streams of light end on the exact impact coordinates.
  for(let side=-1;side<=1;side+=2){
    for(let i=0;i<=18;i++){
      const u=i/18,a=PI*3*u-.31*age,r=side*.16*scale*sin(PI*u)
      b.rib(i,r*cos(a),tip.y+dy*u+r*sin(a),u*len,.053,.042*side,0,col,.8*alpha)
    }
  }
}

function cut(b:Brush,e:Event,age:number,alpha:number,still:boolean,low:boolean){
  const id=e.weapon,from=e.origin
  if(!id||!from||id==='staff'||id==='sword'||e.value<=.05)return
  const col=e.ghost?ghost:ink[id]
  const combo=e.combo??0,dir=combo===1?-1:1
  const reach=e.value
  b.place(from.x,from.z,e.angle)
  if(id==='spear'){
    b.shard(0,1,0,0,.08,reach,.089,col,alpha)
    const len=Math.min(reach,1.34)
    b.shard(0,1,reach-len,0,.08,len,.07,hot,.8*alpha)
    if(!still)for(let side=-1;side<=1;side+=2){
      b.shard(.19*side,1,reach-len,-.19*side,.08,len,.066,col,.84*alpha)
    }
    return
  }
  const angle=weapons[id].combo[combo].arc
  const sweep=still?0:age*.036*dir
  if(id==='twins'){
    for(let side=-1;side<=1;side+=2){
      b.arc(0,.96,0,reach*(side===dir?.96:.84),.122,col,alpha,
        -.48*angle+sweep*side,angle,side*.45)
    }
  }else{
    const a=-angle*.5+sweep
    b.arc(0,.9,0,reach*.89,.36,col,.9*alpha,a,angle,dir*.53)
    b.arc(0,.9,0,reach*.89,.043,hot,.68*alpha,a,angle,dir*.53)
    if(!still&&!low&&combo===2)b.arc(0,.1,0,reach*.84,.077,col,.72*alpha,a,angle)
  }
}

export function weaponFX(scene:T.Scene,halo:T.Texture){
  let batch:Brush|undefined
  const heel=new T.Vector3()
  // A fan of bolts can hit several targets, including on the same tick as
  // an echo. Bound both memory and draw work even under overlapping replays.
  const pool:Contact[]=Array.from({length:8},()=>({start:-1,tip:new T.Vector3()}))
  let next=0,live=false,dirty=false,disposed=false
  let previous:WeaponCast|null|undefined,tick=-1,frame=-1,low=false,still=false
  function cue(e:Event){
    if(disposed||!e.origin||(e.kind!=='bolt'&&e.kind!=='weaponCut'))return
    const p=pool[next]
    p.cue=e;p.start=-1
    next=(next+1)%pool.length
    dirty=live=true
  }
  function reset(){
    if(batch)batch.root.visible=false
    for(const p of pool)p.cue=undefined
    previous=undefined;tick=frame=-1;next=0;live=dirty=false
  }
  function draw(g:Duel,_dt:number,reduced:boolean,preview=false,hero?:Pick<Actor,'blade'>){
    if(disposed)return
    const art=g.weaponArt?.effect
    if(g.exploring||!art&&!live){
      if(live||previous)reset()
      return
    }
    if(preview){
      if(batch)batch.root.visible=false
      dirty=true
      return
    }
    // Sample the simulation instead of wall time so hit stop and slow motion
    // freeze both procedural effects and contacts with their source pose.
    const now=Math.round(g.time*60),minimal=!!scene.userData.echoLowPower
    if(!dirty&&previous===art&&tick===(art?.tick??-1)&&(!live||frame===now)&&
      minimal===low&&still===reduced)return
    previous=art;tick=art?.tick??-1;frame=now;low=minimal;still=reduced
    const b=batch??=weaponMesh(scene,halo)
    b.begin(low)
    if(art)skillFX(b,art,still,low)
    live=dirty=false
    for(const p of pool){
      const e=p.cue
      if(!e)continue
      if(p.start<0){
        p.start=now
        if(e.kind==='bolt'){
          if(!e.ghost&&hero?.blade){
            hero.blade(p.tip,heel)
            p.tip.lerp(heel,.53)
          }else p.tip.set(e.origin!.x,1.36,e.origin!.z)
        }
      }
      const age=now-p.start,duration=e.kind==='bolt'?13:e.weapon==='greatsword'?15:9
      if(age<0||age>=duration){p.cue=undefined;continue}
      live=true
      const alpha=(1-age/duration)**1.32*(e.ghost?.65:1)*(still?.46:1)
      if(e.kind==='bolt')bolt(b,e,p.tip,age,alpha,still,low)
      else cut(b,e,age,alpha,still,low)
    }
    b.finish()
  }
  function dispose(){
    reset();batch?.dispose();batch=undefined;disposed=true
  }
  return {cue,draw,reset,dispose}
}
