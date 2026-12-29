import {danger,dist,face,type Duel,type Enemy,type Point,type Warning} from './combat.ts'
import {blocked,rayLimit,route,travel} from './courts.ts'

export type EclipseFight={
  index:number;title:string;hint:string;label:string
  zones:Warning[]
  // Only the first boss actually travels along his warning line.
  rush?:{remaining:number;yaw:number;post:boolean}
}

const tick=(time:number,dt:number)=>time<=dt+1e-9?0:time-dt
function circle(p:Point,radius:number,full:number):Warning{
  return {x:p.x,z:p.z,type:'circle',time:full,full,radius,reach:0,yaw:0}
}
function lane(g:Duel,p:Point,yaw:number,range:number,radius:number,full:number):Warning{
  return {x:p.x,z:p.z,type:'line',time:full,full,radius,yaw,reach:rayLimit(g.court,p,yaw,range)}
}
const hit=(g:Duel,w:Warning)=>danger(w,g.hero)&&!blocked(g.court,w,g.hero)
function mark(state:EclipseFight,w:Warning){
  if(state.zones.length<5)state.zones.push(w)
}

// Locked ground marks keep running through stagger, but a phase change or
// kill always cancels them. Only these marks bypass guard. Every direct
// attack (including the archer's real projectile) is eligible for a parry.
export function tickEclipse(g:Duel,dt:number){
  const a=g.eclipse,m=g.enemies[0]
  if(!a)return
  if(!m?.hp||!g.health){a.zones.length=0;a.rush=undefined;return}
  if(m.stun>0)a.rush=undefined
  for(let i=a.zones.length-1;i>=0;i--){
    const w=a.zones[i]
    w.time=tick(w.time,dt)
    if(w.time)continue
    a.zones.splice(i,1)
    g.emit(w.type==='line'?'cast':'stomp',w,w.yaw,w.radius,m.kind)
    if(hit(g,w))g.incoming(m,w)
    if(!g.health){a.zones.length=0;return}
  }
}

export function phaseEclipse(g:Duel,m:Enemy){
  const a=g.eclipse!
  const phase=m.hp<=m.max*.33?3:m.hp<=m.max*.68?2:1
  if(phase<=m.phase)return
  m.phase=phase
  m.moves=0;m.stun=.49;m.cooldown=.24;m.poise=2.15
  m.warning=null;m.armored=false;m.broken=0;m.resolve=m.resolveMax
  a.zones.length=0;a.rush=undefined
  g.arrows.length=0
  a.label=phase===2?'月蝕初虧':'月蝕食甚'
  // A phase change leaves a fresh, visible lock at the player's location.
  // Step out before it detonates. The final eclipse also seals the boss's feet.
  mark(a,circle(g.hero,phase===2?1.7:2.08,1.13))
  if(phase===3)mark(a,circle(m,2.12,1.75))
  g.emit('quake',m,0,phase,m.kind)
}

function warn(g:Duel,m:Enemy){
  const a=g.eclipse!,h=g.hero,p=m.phase,odd=m.moves++%2===1
  const yaw=m.yaw=face(m,h),wind=m.wind-(p-1)*.08
  let w:Warning
  switch(a.index){
    case 0:{
      a.label=odd?'重枷迴旋':'鎖月衝鋒'
      w=odd?circle(m,3.1,wind):lane(g,m,yaw,6.5,1.06,wind)
      if(p>=2)mark(a,circle(h,1.54,wind+.84))
      if(p===3)mark(a,circle(m,2.55,wind+1.29))
      break
    }
    case 1:{
      a.label=odd?'星弧橫掃':'逐光回槍'
      w=odd?{...circle(m,3.48,wind),type:'arc',yaw}:lane(g,m,yaw,7,.84,wind)
      if(!odd||p>=2)mark(a,lane(g,m,yaw,7,.72,wind+.93))
      if(p===3)for(const side of [-1,1])mark(a,lane(g,m,yaw+side*.61,7,.58,wind+1.37))
      break
    }
    case 2:{
      a.label=odd?'回溯之鐘':'夢境疊印'
      w=circle(h,1.67,wind)
      // Rewind to the hero's footprint one second before this cast. A
      // freshly started room has no history, so use its first available frame.
      const old=g.history[Math.max(0,g.history.length-60)]??h
      mark(a,circle(old,1.58,wind+.77))
      if(p>=2)mark(a,circle(g.echo??m,2.2,wind+1.22))
      if(p===3)mark(a,circle(h,2.06,wind+1.61))
      break
    }
    case 3:{
      a.label=odd?'寒鴉圍獵':'裂羽穿心'
      w={...lane(g,m,yaw,17,.46,wind),type:'arrow'}
      if(odd||p>=2)for(const side of [-1,1])mark(a,lane(g,m,yaw+side*.34,15,.53,wind+.53))
      if(p===3)mark(a,circle(h,1.94,wind+1.25))
      break
    }
    default:{
      a.label=odd?'日冕隕落':'十字黯蝕'
      w=odd?lane(g,m,yaw,9,1.27,wind):circle(m,3.95,wind)
      if(!odd||p===3){
        // Both lines cross the initial target, not wherever the hero ends up.
        const c=g.court!,diagonal=c.x+c.z-c.cut
        const x=Math.min(c.x,diagonal-Math.abs(h.z)),z=Math.min(c.z,diagonal-Math.abs(h.x))
        mark(a,lane(g,{x:-x,z:h.z},Math.PI/2,x*2,.82,wind+.74))
        mark(a,lane(g,{x:h.x,z:-z},0,z*2,.82,wind+.74))
      }
      if(odd||p>=2){
        for(let k=0;k<3;k++){
          const b=yaw+k*Math.PI*2/3
          mark(a,circle({x:h.x+1.58*Math.sin(b),z:h.z+1.58*Math.cos(b)},1.71,wind+.85+k*.31))
        }
      }
    }
  }
  m.warning=w;m.age=0;m.duration=w.full
  m.pose=m.kind==='archer'||m.kind==='oracle'?'cast':'guard'
  m.poise=Math.max(m.poise,w.full)
}

function impact(g:Duel,m:Enemy,w:Warning){
  const a=g.eclipse!
  m.warning=null;m.pose='strike';m.age=0;m.duration=.42
  m.cooldown=1.39-.16*(m.phase-1)
  if(w.type==='arrow'){
    g.arrows.push({x:w.x,z:w.z,yaw:w.yaw,remaining:w.reach,owner:m})
    g.emit('arrow',w,w.yaw,w.reach,m.kind)
    return
  }
  g.emit(w.type==='circle'?'stomp':'cast',w,w.yaw,w.radius,m.kind)
  if(hit(g,w))g.incoming(m)
  if(a.index===0&&w.type==='line'&&m.hp&&!m.stun){
    const stop=rayLimit(g.court,m,w.yaw,6.5,m.radius)
    a.rush={remaining:stop,yaw:w.yaw,post:stop<6.5}
  }
}

export function advanceEclipse(g:Duel,m:Enemy,dt:number){
  const a=g.eclipse!
  if(m.warning){
    const w=m.warning
    w.time=tick(w.time,dt)
    if(!w.time)impact(g,m,w)
    return
  }
  if(a.rush){
    const r=a.rush,step=Math.min(r.remaining,dt*18)
    const normal=travel(g.court,m,step*Math.sin(r.yaw),step*Math.cos(r.yaw),m.radius)
    r.remaining-=step
    if(normal||r.remaining<1e-6){
      if(normal||r.post){
        m.stun=1.37;m.fracture=1.5;a.label='撞柱破綻'
        g.emit('wall',m,r.yaw,0,m.kind)
      }
      a.rush=undefined
    }
    return
  }
  m.cooldown=tick(m.cooldown,dt)
  if(m.pose==='strike'&&m.age<m.duration)return
  const h=g.hero,d=dist(m,h),around=blocked(g.court,m,h)
  const next=route(g.court,m,h,m.radius)
  const yaw=face(m,around?next:h)
  m.yaw=yaw
  const limit=a.index===0&&m.moves%2===1?3.1:a.index===1&&m.moves%2===1?3.48:m.distance
  if(!around&&!m.cooldown&&d<=limit){warn(g,m);return}
  const ranged=a.index===2||a.index===3
  const retreat=ranged&&!around&&d<2.5
  const sidestep=a.index===3&&!around&&d>=2.5&&d<limit*.74
  const walking=retreat||sidestep||around||d>limit*.74
  m.pose=walking?'run':'idle'
  if(!walking)return
  const angle=retreat?yaw+Math.PI:sidestep?yaw+(m.moves%2?1:-1)*Math.PI/2:face(m,next)
  const step=m.speed*dt*(retreat?.72:1)
  travel(g.court,m,step*Math.sin(angle),step*Math.cos(angle),m.radius)
}
