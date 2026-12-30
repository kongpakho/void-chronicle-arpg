import {dist,face,STEP,rollSeconds,type Duel,type Frame,type Enemy,type Input,type Point} from './combat.ts'
import {blocked,travel} from './courts.ts'
import {sigil} from './sigils.ts'
import {weapons} from './weapons.ts'

const stepDown=(n:number)=>Math.max(0,n-STEP)
type Cut='quick'|'smash'|'rush'|'verdict'
const timing=[[5,18],[7,21],[11,31]]
const chargingTicks=29
const setPose=(h:Frame,pose:Frame['pose'],duration:number)=>{
  if(h.pose!==pose||duration!==0)h.age=0
  h.pose=pose;h.duration=duration;h.art=undefined;h.contactAt=undefined;h.held=undefined
  h.arc=h.range=h.empowered=undefined
}
export function translate(g:Duel,p:Point & {radius?:number},yaw:number,d:number){
  return travel(g.court,p,Math.sin(yaw)*d,Math.cos(yaw)*d,p.radius)
}
function target(g:Duel,k:Input,range:number){
  let best:Enemy|undefined,score=Infinity
  const moving=Math.hypot(k.x,k.z)>.1
  const facing=Math.atan2(k.x,k.z)
  for(const m of g.enemies){
    if(!m.hp)continue
    const d=dist(m,g.hero)
    if(d>range+m.radius||blocked(g.court,g.hero,m))continue
    const alignment=moving?Math.cos(facing-face(g.hero,m)):1
    // Explicit aim wins. With a stick held away, never flip the player 180°.
    if(!k.aim&&alignment<.42)continue
    const cost=k.aim?dist(k.aim,m):d+3*(1-alignment)-(m.broken?.46:0)
    if(cost<score){best=m;score=cost}
  }
  return best
}
export function openEnemy(g:Duel){
  let candidate:Enemy|undefined
  for(const m of g.enemies)if(m.hp&&m.broken&&dist(m,g.hero)<3.35+m.radius&&!blocked(g.court,g.hero,m)&&
    (!candidate||dist(m,g.hero)<dist(candidate,g.hero)))candidate=m
  return candidate
}

// Buffered button edges and held attacks are deliberately separate. Releasing
// auto-attack must not trigger a new swing 150 ms later.
export class Swordplay{
  private wasHeavy=false
  private pending=0
  private jab=0
  private guard=0
  private dash=0
  private charge=0
  private locked?:Enemy
  private distance=0
  private branch=0
  private intent?:Point
  origin:Point={x:0,z:0}
  dodged=false
  hurt(h:Frame){
    // Stop an uncommitted attack. A new press can still buffer during recoil.
    this.pending=this.jab=this.charge=0;this.intent=undefined
    setPose(h,'stagger',.15)
  }
  cancel(h:Frame){
    this.pending=this.jab=this.guard=this.dash=this.charge=0
    this.wasHeavy=false;this.intent=undefined
    if(h.art==='charge')setPose(h,'idle',0)
  }
  private start(g:Duel,k:Input,art:Cut,combo:number,held:number,aim?:Enemy,empowered=false){
    const h=g.hero
    if(this.intent&&!k.aim)k={...k,aim:this.intent}
    this.intent=undefined
    const move=art==='quick'&&h.weapon&&h.weapon!=='sword'?weapons[h.weapon].combo[combo]:undefined
    const [contact,duration]=move?[move.hit,move.ticks]:art==='quick'?timing[combo]:art==='rush'?[6,22]:
      art==='verdict'?[8,35]:combo===1?[10,28]:[10,33]
    const reach=move?move.reach+(g.active.has(sigil.beam)?.8:0):0
    const range=move?reach+move.lunge:art==='rush'?(g.techniques.includes(1)?5.2:4.15):art==='verdict'?3.5:3.06
    this.locked=aim??target(g,k,range)
    if(this.locked)h.yaw=face(h,this.locked)
    else if(k.aim)h.yaw=face(h,k.aim)
    else if(Math.hypot(k.x,k.z)>.1)h.yaw=Math.atan2(k.x,k.z)
    setPose(h,'swing',duration*STEP)
    h.combo=combo;h.art=art;h.held=held;h.contactAt=contact*STEP
    if(move){h.range=reach;h.arc=move.arc/2}
    h.empowered=empowered
    this.distance=move?move.lunge:art==='rush'?range-1.16:art==='verdict'?2.45:art==='smash'?.92:[.48,.53,.74][combo]
    if(!this.locked&&art==='quick')this.distance=Math.min(this.distance,.17)
    this.jab=this.charge=this.pending=0
    if(art!=='quick')g.chain=g.nextCombo=0
    if(art==='verdict')g.invulnerable=Math.max(g.invulnerable,.39)
    g.events.push({kind:'windup',x:h.x,z:h.z,angle:h.yaw,value:0,combo,art,held,empowered})
  }
  step(g:Duel,k:Input,cross?:Enemy){
    const h=g.hero
    h.hit=false;h.warp=false;h.age+=STEP
    g.invulnerable=stepDown(g.invulnerable);g.parryCD=stepDown(g.parryCD)
    g.dashCD=stepDown(g.dashCD);g.chain=stepDown(g.chain)
    const run=Math.hypot(k.x,k.z)>.1,yaw=Math.atan2(k.x,k.z)
    const heavy=!!k.heavy
    if(heavy&&!this.wasHeavy||k.tap)this.intent=k.aim
    if(!this.jab&&!this.pending&&!heavy&&!k.tap&&h.art!=='charge')this.intent=undefined
    if(heavy&&!this.wasHeavy)this.pending=15
    this.wasHeavy=heavy
    // A fresh press can reserve one follow-up, never shorten the current
    // cut. Include the tick on which recovery ends. Holding adds no queue.
    if(k.tap)this.jab=h.art==='quick'?Math.max(1,Math.round((h.duration-h.age)/STEP)+1):10
    if(k.parry)this.guard=6
    if(k.dash)this.dash=6
    if(h.duration&&h.age>=h.duration-1e-8)setPose(h,'idle',0)
    const free=h.pose!=='roll'||h.age>.29
    if(free&&((this.dash&&!g.dashCD)||(this.guard&&!g.parryCD))){
      const dodge=this.dash&&!g.dashCD
      this.jab=this.pending=this.guard=this.dash=this.charge=g.chain=g.nextCombo=0
      if(dodge){
        this.origin={x:h.x,z:h.z};this.dodged=false
        g.invulnerable=Math.max(.29,g.invulnerable);g.dashCD=g.dashLimit
        if(run)h.yaw=yaw
        setPose(h,'roll',rollSeconds);g.emit('dash',h,h.yaw)
      }else{
        g.parryCD=g.parryLimit
        const m=target(g,k,4.3)
        if(m)h.yaw=face(h,m)
        setPose(h,'guard',g.active.has(sigil.resolve)?.46:.38)
      }
    }
    if(cross&&!this.dash&&!this.guard&&h.pose!=='roll'&&h.pose!=='guard'){
      // Wind up faster if the input fell on the final frames of a swing.
      this.start(g,k,'quick',0,0,cross)
      h.contactAt=Math.max(0,Math.min(5,Math.ceil(cross.warning!.time/STEP-1e-7)-1))*STEP
      if(!h.contactAt)h.age=h.contactAt=STEP
      this.distance=.97
    }else if(h.art==='charge'){
      this.charge++
      h.held=Math.min(1,this.charge/chargingTicks)
      const m=target(g,k,3.1)
      if(m)h.yaw=face(h,m)
      else if(run)h.yaw=yaw
      if(this.charge===chargingTicks)g.events.push({kind:'charged',x:h.x,z:h.z,angle:h.yaw,value:1,art:'charge',held:1})
      if(!heavy){
        const tap=this.charge<12
        const punish=openEnemy(g)
        if(punish)this.start(g,k,'verdict',2,1,punish)
        else if(tap&&this.branch===1)this.start(g,k,'rush',0,0)
        else this.start(g,k,'smash',tap&&this.branch===2?1:2,h.held)
      }else if(run)translate(g,h,yaw,1.67*STEP)
    }else{
      const landed=h.art==='quick'&&h.age>=(h.contactAt??0)+.049
      const follow=h.pose==='roll'&&h.age>.20
      const canAct=!h.duration||follow||(h.pose==='guard'&&g.riposte)
      const punish=this.pending?openEnemy(g):undefined
      if(this.jab&&g.flashTime>0&&(canAct||landed||h.pose==='roll'&&h.age>=.10)){
        this.start(g,k,'rush',0,0,target(g,k,5.9),true)
        h.contactAt=7*STEP
        this.distance=4.85
        g.flashTime=0;g.riposte=false;g.invulnerable=Math.max(g.invulnerable,.26)
      }else if(this.pending&&(canAct||landed||(punish&&h.pose==='swing'&&h.age>(h.contactAt??0)+.04))){
        if(punish)this.start(g,k,'verdict',2,1,punish)
        else{
          this.branch=g.chain?g.nextCombo:0
          setPose(h,'swing',0);h.age=0;h.art='charge';h.held=0;h.combo=2
          this.charge=this.jab=this.pending=0
        }
      }else if((this.jab||k.attack)&&canAct){
        if(follow&&this.jab&&!g.riposte)this.start(g,k,'rush',0,0)
        else this.start(g,k,'quick',g.riposte?2:g.chain?g.nextCombo:0,0)
      }
    }
    if(h.pose==='roll')translate(g,h,h.yaw,STEP*11.2*(1-.73*h.age/h.duration))
    else if(h.pose==='swing'&&h.art!=='charge'){
      const hit=h.contactAt!
      if(h.age<hit-1e-9){
        const portion=STEP/hit
        const stride=this.distance*portion*(.54+.92*(h.age+STEP*.5)/hit)
        const limit=this.locked?Math.max(0,dist(h,this.locked)-this.locked.radius-.58):stride
        translate(g,h,h.yaw,Math.min(limit,stride))
      }else if(h.age-STEP<hit-1e-9){
        h.hit=true
        if(h.art==='quick'){g.chain=.75;g.nextCombo=(h.combo+1)%3}
      }else if(run)translate(g,h,yaw,STEP*(h.age>hit+.09?3.45:1.2))
    }else if(!h.duration&&h.art!=='charge'&&g.weaponId){
      g.steer(k,run,5.65*(g.active.has(sigil.chase)?1.3:1))
    }else if(!h.duration&&h.art!=='charge'){
      setPose(h,run?'run':'idle',0)
      if(run){
        h.yaw=yaw;translate(g,h,yaw,STEP*5.65*(g.active.has(sigil.chase)?1.3:1))
        if(Math.floor(h.age*5)!==Math.floor((h.age-STEP)*5))g.emit('splash',h)
      }
    }
    this.jab=Math.max(0,this.jab-1)
    if(!heavy)this.pending=Math.max(0,this.pending-1)
    this.guard=Math.max(0,this.guard-1);this.dash=Math.max(0,this.dash-1)
  }
}
