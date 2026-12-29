import {danger,dist,face,strikeSeconds,windScale,type Duel,type Enemy,type Point,type Pose,type Spell,type Warning} from './combat.ts'
import {travel,route,blocked,rayLimit,type Court} from './courts.ts'

// Each beat writes a fresh, fixed warning. A charge can move the attacker
// down the marked lane, never the lane underneath a dodging player.
type Beat={type:Spell; wind:number; radius:number; reach?:number; stop?:number}
type Pattern={beats:Beat[]; rest:number}
const charge=(wind:number,radius:number,reach:number,stop:number):Beat=>({type:'line',wind,radius,reach,stop})
const sweep=(wind:number,radius:number):Beat=>({type:'arc',wind,radius})
const slam=(wind:number,radius:number):Beat=>({type:'circle',wind,radius})
const shield:Pattern={beats:[charge(.98,.84,5.2,1.12),sweep(.73,3.14)],rest:1.58}
const thrust=charge(.81,.58,5.46,1.68)
const spear:Pattern={beats:[thrust],rest:1.84}
const haft:Pattern={beats:[sweep(.74,3.46)],rest:1.86}
const lastStand:Pattern={beats:[thrust,sweep(.68,3.32)],rest:1.35}
// The shared projectile loop checks a center distance of .47 and draws one
// arrow at a time. Always fire along the original ray, even after knockback.
const volley:Pattern={beats:[{type:'arrow',wind:.94,radius:.47,reach:16}],rest:2.12}
const hammer:Pattern={beats:[sweep(1.04,4.16)],rest:1.25}
const pursuit:Pattern={beats:[charge(.98,1.08,7.31,1.79)],rest:1.17}
const double:Pattern={beats:[charge(.89,1.03,7.42,1.76),sweep(.71,4.11)],rest:1.38}
const triple:Pattern={beats:[charge(.8,.96,7.61,1.69),sweep(.63,3.92),slam(.83,3.47)],rest:1.6}
const stomp:Pattern={beats:[slam(.94,3.93)],rest:1.06}
const punish:Pattern={beats:[slam(.66,3.16)],rest:1.12}

// Each encounter creates new enemies. No timers or pending strikes carry
// over to a replacement with the same species, or to a separate Duel.
type Plan={
  phase:number; round:number; sequence?:Pattern; beat:number
  warning?:Warning; travel:number; rest:number
  post?:Point; replan:number
}
const plans=new WeakMap<Enemy,Plan>()
const tick=(n:number,dt:number)=>n<=dt+1e-10?0:n-dt
const clamp=(n:number,limit:number)=>Math.max(-limit,Math.min(limit,n))
function pose(m:Enemy,id:Pose,duration=0){
  if(m.pose===id&&!duration)return
  m.pose=id;m.age=0;m.duration=duration
}
function turn(m:Enemy,yaw:number,limit:number){
  const a=yaw-m.yaw
  m.yaw+=clamp(Math.atan2(Math.sin(a),Math.cos(a)),limit)
}
function walk(court:Court,m:Enemy,yaw:number,forward:number,side=0){
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  return travel(court,m,forward*sin+side*cos,forward*cos-side*sin,m.radius)
}

function select(g:Duel,m:Enemy,plan:Plan,d:number,ally?:Enemy):Pattern{
  if(m.kind==='warden')return shield
  if(m.kind==='archer')return volley
  if(m.kind==='lancer')return !ally?lastStand:plan.round%2&&d<3.2?haft:spear
  // Deep, reef and spire routes assign the opening move before battle.
  if(g.field&&m.phase===1&&!plan.round&&!plan.sequence){
    if(m.moves===1)return stomp
    if(m.moves===2)return pursuit
  }
  if(m.phase===1)return plan.round%2||d>4?pursuit:hammer
  // After the phase opener the king checks greedy third swings at close
  // range. A committed hammer blow still gives time to cancel into a roll.
  const h=g.hero
  const greedy=h.art==='quick'&&h.combo===2||h.art==='charge'&&(h.held??0)>.6
  if(plan.round&&d<2.65&&greedy)return punish
  if(plan.round%2&&d<=3.65)return stomp
  return m.phase===2?double:triple
}

function begin(g:Duel,m:Enemy,p:Plan,sequence:Pattern,d:number){
  if(m.kind==='astron')m.armored=true
  p.sequence=sequence
  const b=sequence.beats[p.beat]
  // A shield turned past on the initial rush cannot instantly swing 180°.
  // The king's third hit instead guards the blind side with a full circle.
  turn(m,face(m,g.hero),p.beat?(m.kind==='warden'?.63:1.36):Math.PI)
  const range=b.type==='line'?Math.min(b.reach!,d+.82):b.reach??b.radius
  const reach=b.reach?rayLimit(g.court!,m,m.yaw,range):range
  p.travel=b.stop?Math.max(0,d-b.stop):0
  // Let the attacker follow through if the player rolls away immediately
  // in front of a pillar. A stationary target still checks the charge.
  if(b.stop&&reach<range)p.travel=reach
  // Keep deep/variant wind-up modifiers without shrinking the last .24 s
  // that the charging AI needs for travel.
  const wind=g.field?Math.max(.4,b.wind*windScale(m)):b.wind
  p.warning=m.warning={
    type:b.type,x:m.x,z:m.z,yaw:m.yaw,radius:b.radius,reach,time:wind,full:wind
  }
  m.moves++
  pose(m,b.type==='arrow'?'cast':'guard',wind)
}

function resolve(g:Duel,m:Enemy,p:Plan,w:Warning,dt:number){
  w.time=tick(w.time,dt)
  const sequence=p.sequence!,stop=sequence.beats[p.beat].stop
  if(stop&&p.travel&&w.time<.24){
    // Accelerate over the last quarter second. Stop short of the player's
    // body rather than pushing them ahead of the painted danger zone.
    const sin=Math.sin(w.yaw),cos=Math.cos(w.yaw)
    const traveled=(m.x-w.x)*sin+(m.z-w.z)*cos
    let remaining=p.travel*(1-w.time/.24)**2-traveled
    const dx=g.hero.x-m.x,dz=g.hero.z-m.z
    const ahead=dx*sin+dz*cos
    if(g.hero.pose!=='roll'&&ahead>=0&&Math.abs(dx*cos-dz*sin)<m.radius+.39)
      remaining=Math.min(remaining,ahead-stop)
    if(remaining>0){
      const court=g.court!
      const limit=rayLimit(court,m,w.yaw,remaining,m.radius)
      // Sweep just through contact to get the surface normal from travel.
      // Unlike ordinary walking, a rush should not slide along the pillar.
      const normal=walk(court,m,w.yaw,Math.min(limit+.0001,remaining))
      if(normal&&limit<remaining){
        // The charge hits stone before the active frame. Cancel the entire
        // string, including a queued sweep, and leave the flank exposed.
        g.events.push({kind:'wall',x:m.x,z:m.z,angle:w.yaw,value:0,foe:m.kind,normal})
        p.warning=p.sequence=undefined
        p.beat=0;p.round++
        m.warning=null;m.stun=m.kind==='warden'?1.24:.89;m.cooldown=.43
        pose(m,'stagger')
        return
      }
    }
  }
  if(w.time>0)return
  const linked=++p.beat<sequence.beats.length
  p.warning=undefined;m.warning=null
  if(!linked){
    m.armored=false
    p.sequence=undefined;p.beat=0;p.round++
    // The shield stays committed to the old facing during this opening.
    p.rest=m.kind==='warden'?1.12:m.kind==='astron'?sequence.rest*.72:.53
  }
  m.cooldown=linked?.34:sequence.rest
  pose(m,'strike',linked?.34:strikeSeconds)
  if(w.type==='arrow'){
    g.emit('arrow',w,w.yaw,w.reach,m.kind)
    g.arrows.push({x:w.x,z:w.z,yaw:w.yaw,remaining:w.reach,owner:m})
  }else{
    g.emit(w.type==='circle'?'stomp':'cast',w,w.yaw,w.radius,m.kind)
    // incoming owns parries, full immunity and precise dodges. Never skip it
    // because the hero is rolling or guarding inside the telegraphed shape.
    if(danger(w,g.hero)&&!blocked(g.court!,w,g.hero))g.incoming(m)
  }
}

// The lancer fixes the front while the archer moves to the opposite flank.
// The second weapon waits until the first has discharged and the shaft has
// passed the player, leaving room to answer one attack at a time.
function partnerBusy(g:Duel,ally:Enemy){
  if(ally.warning||ally.pose==='strike'&&ally.age<.26)return true
  return g.arrows.some(a=>a.owner===ally&&
    (g.hero.x-a.x)*Math.sin(a.yaw)+(g.hero.z-a.z)*Math.cos(a.yaw)>-.47)
}
// Pick an actual firing position, not an endless retreat vector. A short
// arc around the player avoids cutting through them to reach the other side.
function firingPost(court:Court,m:Enemy,h:Point,ally?:Enemy):Point{
  const current=face(h,m)
  const diff=ally?face(ally,h)-current:0
  const goal=current+clamp(Math.atan2(Math.sin(diff),Math.cos(diff)),.79)
  let best:Point=h,score=Infinity
  // A shorter radius lets the archer pass inside a parapet instead of
  // bouncing between two occluded points on the same fixed orbit.
  for(const r of [5.35,3.96])for(let i=0;i<16;i++){
    const a=goal+i*Math.PI/8
    const pt={x:h.x+r*Math.sin(a),z:h.z+r*Math.cos(a)}
    const dx=court.x-Math.abs(pt.x),dz=court.z-Math.abs(pt.z)
    if(dx<1.25||dz<1.25||dx+dz<court.cut+1.8)continue
    if(court.blocks.some(b=>dist(b,pt)<b.r+m.radius+.21)||blocked(court,pt,h,.14))continue
    const cost=.75*dist(m,pt)+20*(1-Math.cos(a-goal))+(5.35-r)+(blocked(court,m,pt,m.radius)?.8:0)
    if(cost<score){best=pt;score=cost}
  }
  return best
}
function approach(g:Duel,m:Enemy,p:Plan,d:number,yaw:number,dt:number,ally?:Enemy){
  const court=g.court!,boss=m.kind==='astron'
  const archer=m.kind==='archer'
  if(archer||blocked(court,m,g.hero,m.radius)){
    if(archer&&(!p.post||!p.replan)){
      p.post=firingPost(court,m,g.hero,ally)
      p.replan=.42
    }
    const target=p.post??g.hero
    if(dist(m,target)<.12){pose(m,'idle');return}
    const next=route(court,m,target,m.radius)
    walk(court,m,face(m,next),Math.min(dist(m,next),dt*m.speed*(archer?1.84:1.37)))
    pose(m,'run')
    return
  }
  const spacing=boss?2.45:m.kind==='warden'?3.16:2.72
  const forward=d>spacing+.2?1:d<spacing-.55?-.72:0
  const side=boss&&m.phase>1&&d<4.32?(m.moves%2?.58:-.58):0
  if(!forward&&!side){pose(m,'idle');return}
  const pace=m.speed*dt*1.29/Math.max(1,Math.hypot(forward,side))
  walk(court,m,yaw,forward*pace,side*pace)
  pose(m,'run')
}

// Duel.advance has already ticked life, animation age, stagger and marks.
// Only the isolated clash trial calls this instead of the ordinary AI.
export function clashAdvance(g:Duel,m:Enemy,dt:number):void{
  let p=plans.get(m)
  if(!p||p.phase!==m.phase){
    p={phase:m.phase,round:0,beat:0,travel:0,rest:0,replan:0}
    plans.set(m,p)
    m.warning=null
  }
  if(m.pose==='stagger'||p.warning&&p.warning!==m.warning||m.kind==='astron'&&g.brand){
    // A break can interrupt the wind-up OR the short gap between two hits.
    p.sequence=p.warning=undefined;p.beat=p.rest=0
    m.warning=null;m.cooldown=Math.max(m.cooldown,.32)
    pose(m,'idle')
    if(g.brand)return
  }
  if(p.warning){resolve(g,m,p,p.warning,dt);return}
  m.cooldown=tick(m.cooldown,dt)
  p.rest=tick(p.rest,dt)
  p.replan=tick(p.replan,dt)
  if(m.pose==='strike'&&m.age+1e-10<m.duration)return
  if(p.rest>0){pose(m,'idle');return}
  const d=dist(m,g.hero),yaw=face(m,g.hero)
  if(p.sequence){
    if(!m.cooldown)begin(g,m,p,p.sequence,d)
    return
  }
  const ally=m.kind==='archer'||m.kind==='lancer'?g.enemies.find(a=>a!==m&&a.hp>0):undefined
  turn(m,yaw,(m.kind==='warden'?1.71:m.kind==='astron'?3.23:5.7)*dt)
  const sequence=select(g,m,p,d,ally),first=sequence.beats[0]
  const range=first.type==='arrow'?9.2:first.reach??first.radius
  // Seeing past the edge of a post need not leave room for both shoulders.
  // Check the body path to the intended stop, not the entire weapon reach:
  // a player can still bait a collision by vacating the lane after lock-on.
  const run=first.stop?Math.max(0,d-first.stop):0
  if(!m.cooldown&&d<=range&&Math.cos(yaw-m.yaw)>.89&&!blocked(g.court,m,g.hero,m.kind==='archer'?.1:0)&&
    (!run||rayLimit(g.court,m,yaw,run,m.radius)>=run)&&
    (!ally||!partnerBusy(g,ally))&&(m.kind!=='archer'||!g.arrows.length)){
    begin(g,m,p,sequence,d)
  }else approach(g,m,p,d,yaw,dt,ally)
}
