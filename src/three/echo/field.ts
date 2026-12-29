import type {Frame,Point} from './combat.ts'
import {blocked,type Court} from './courts.ts'

export type FieldKind='chapel'|'skirmish'|'tower'|'elite'|'puzzle'|'forge'
type Container=Point&{kind:'crate'|'barrel';radius:number;broken:boolean}
type Plate=Point&{radius:number;hero:boolean;echo:boolean;standing:number}
type FieldEvent=Point&{kind:'break'|'chest'|'solved'}

const sites=[[-4.95,2.35],[-.5,-4.25],[4.8,-.5],[2.65,3.72]] as const
const aisles=[[-7.1,2.45],[-.5,-5.9],[6.68,-1.4],[2.65,4.5]] as const
const wings=[[-8.4,2.15],[-1.2,-4.75],[6.85,-2.08],[3.75,4.48]] as const
const offset={chapel:0,skirmish:1,tower:2,elite:3}
const recording=240,required=30 // Four seconds of history, half a second of overlap at 60 Hz.
const plate=(x:number):Plate=>({x,z:.65,radius:1.05,hero:false,echo:false,standing:0})
const near=(a:Point,b:Point,r:number)=>Math.hypot(a.x-b.x,a.z-b.z)<=r

export class Field {
  readonly kind:FieldKind
  readonly containers:Container[]=[]
  readonly plates:Plate[]=[]
  readonly events:FieldEvent[]=[]
  chestPoint:Point|null=null
  chest=false
  broken=0
  private hiding?:Container
  private overlap=0
  private recorded:Plate|null=null
  private remaining=0
  private replaying=false

  constructor(kind:FieldKind,seed:number,court?:Court|null){
    this.kind=kind
    if(kind==='forge')return
    if(kind==='puzzle'){
      this.plates=[plate(-2.7),plate(2.7)]
      return
    }
    const positions=!court?sites:court.pads.length?wings:aisles
    this.containers=positions.map(([x,z],i)=>({x,z,kind:i%2?'barrel':'crate',radius:.48,broken:false}))
    // Rotate the hiding place between rooms without consuming a combat or draft roll.
    const slot=Math.imul(seed,0x9e3779b9)>>>30
    this.hiding=this.containers[(slot+offset[kind])%sites.length]
  }

  get treasure(){return this.chest?null:this.chestPoint}
  searchHint(hero:Point){
    if(this.chest||!this.containers.length)return this.hint
    const distance=(p:Point)=>Math.hypot(p.x-hero.x,p.z-hero.z)
    let target:Point|null=this.treasure
    if(!target){
      for(const box of this.containers){
        if(!box.broken&&(!target||distance(box)<distance(target)))target=box
      }
    }
    if(!target)return this.hint
    const angle=Math.atan2(target.z-hero.z,target.x-hero.x)
    const dir=['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(angle*4/Math.PI)+8)%8]
    return this.treasure?dir+'　靠近寶箱取寶':dir+'　打破箱桶　'+this.broken+' / '+this.containers.length
  }
  get progress(){return this.overlap/required}
  get cleared(){return this.overlap===required}

  strike(f:Frame,reach:number,halfArc:number,court?:Court|null){
    if(this.broken===this.containers.length)return
    // Test the same facing cone and target radius as a sword strike on a foe.
    const x=Math.sin(f.yaw),z=Math.cos(f.yaw),limit=Math.cos(halfArc)-1e-10
    for(const item of this.containers){
      if(item.broken)continue
      const dx=item.x-f.x,dz=item.z-f.z,d=Math.hypot(dx,dz)
      if(d>reach+item.radius||dx*x+dz*z<d*limit||blocked(court,f,item))continue
      item.broken=true
      this.broken++
      this.events.push({kind:'break',x:item.x,z:item.z})
      if(item===this.hiding)this.chestPoint={x:item.x,z:item.z}
    }
  }

  tick(hero:Frame,echo:Frame|null,twin:Frame|null){
    if(this.kind!=='puzzle'){
      // Either timeline can uncover the chest. Only the player can collect it.
      const loot=this.treasure
      if(loot&&near(hero,loot,1.15)){
        this.chest=true
        this.events.push({kind:'chest',...loot})
      }
      return
    }
    this.replaying=!!(echo||twin)
    for(const p of this.plates){
      p.hero=near(hero,p,p.radius)
      p.echo=!!((echo&&near(echo,p,p.radius))||(twin&&near(twin,p,p.radius)))
    }
    if(this.cleared)return
    const [left,right]=this.plates
    if((left.hero&&right.echo)||(right.hero&&left.echo)){
      this.overlap++
      if(this.cleared)this.events.push({kind:'solved',x:0,z:left.z})
    }else this.overlap=0

    // These timers guide the player only. Any valid pair of recorded steps
    // can solve the room, including a shorter visit or a swapped recording.
    if(this.recorded&&(this.replaying||--this.remaining<required))this.recorded=null
    for(const p of this.plates){
      p.standing=p.hero&&!this.replaying?Math.min(recording,p.standing+1):0
      if(p.standing===recording){
        this.recorded=p
        this.remaining=recording
      }
    }
  }

  get hint(){
    if(this.kind==='forge')return ''
    if(this.kind!=='puzzle'){
      if(this.chest)return '已取得隱藏寶箱'
      return this.treasure?'靠近寶箱取寶':'斬破四周箱桶，尋找隱藏寶箱'
    }
    if(this.cleared)return '雙盤共鳴，機關開啟'
    if(this.overlap)return '保持分踩雙盤 0.5 秒'
    const [left,right]=this.plates
    if(left.echo||right.echo)return left.echo?'殘響在左盤，快到右盤':'殘響在右盤，快到左盤'
    if(this.replaying)return '站在另一個圓盤，等殘響踏上原盤'
    if(this.recorded){
      const other=this.recorded===left?right:left
      if(other.hero)return '點按殘響（E），讓分身踩住原盤'
      return other===right?'走到右盤，再按殘響（E）':'走到左盤，再按殘響（E）'
    }
    const held=left.standing||right.standing
    if(!held)return '先踏上左盤，站定 4 秒'
    return '留在'+(left.hero?'左':'右')+'盤記錄腳步　'+Math.ceil((recording-held)/60)+' 秒'
  }
}
