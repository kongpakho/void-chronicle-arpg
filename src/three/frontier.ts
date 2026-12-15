import {Batch,gold,gilt,ink,slate,tau} from './batch'
import {coffer,lantern,portal} from './citadel'
import type {Physics} from './fragments'
import type {Simulation} from './state'
import {mulberry32} from '../game/rng.js'

const palette=['','#b28cff','#76d8ff','#ff6b46','#51ffc8']
export function ruins(b:Batch,zone:number) {
  const rand=mulberry32(111+zone)
  const hue=palette[zone]
  for(let i=0;i<128;i++){
    const side=i%4, edge=rand()*112-6, d=rand()*8
    const x=side<2?(side===1?99+d:1-d):edge
    const z=side>=2?(side===3?95+d:5-d):edge
    const h=(side===3?.36:1)*(2+rand()*9)
    b.add('rock',i%2?slate:ink,x,.4,z,4+rand()*2,h*.65,4+rand()*2,rand()*.3,i)
    if(i%3===0) {
      b.add('gem',hue,x,h*.77,z,1.65,h,1.67,.16,i,.22)
      b.glow(hue,x,h*.9,z,9)
    }
    if(zone===4 && i%3===1){
      for(let j=0;j<3;j++) b.add('tip',j===0?'#16323e':'#20604a',x,h*.6+j*2,z,4-j,h,4-j)
    }
  }
  for(let i=0;i<12;i++){
    const x=i<6?2:98,z=12+i%6*15
    b.add('bevel',ink,x,3,z,2.35,6,2.35)
    b.add('drum',gold,x,5.8,z,2,.55,2)
    lantern(b,x,6,z,hue)
  }
  b.ring(gold,50,.08,50,32,false,true)
  b.ring(hue,50,.08,50,31,true,true)
}

// Crystals are scenery. Slashes break them and the second boss phase shatters any that remain.
export class Encounter {
  private shards = [[18,30],[76,24],[24,68],[83,65],[48,16],[55,82]]
  private previous = new Map<string,{x:number;y:number;color:string}>()
  private enraged = false
  update(b:Batch,e:Simulation,t:number,physics?:Physics) {
    const alive=new Map<string,{x:number;y:number;color:string}>()
    let rage=false
    for(const m of e.mobs) if(m.alive){
      alive.set(m.id,m)
      if(m.kind==='boss' && m.phase>1) rage=true
    }
    if(e.settings.effects) for(const [id,m] of this.previous) if(!alive.has(id)) physics?.burst(m.x,m.y,m.color,6)
    this.previous=alive
    const hue=palette[e.zoneThemeIndex]||'#bd95ff'
    this.shards=this.shards.filter(([x,z])=>{
      if((rage&&!this.enraged) || e.vfx.some(v=>['slash','nova','meteor','ultCircle'].includes(v.type)&&Math.hypot(x-v.x,z-v.y)<(v.radius||10))){
        if(e.settings.effects) physics?.burst(x,z,hue)
        return false
      }
      b.shade(x,z,6)
      b.add('rock',ink,x,.43,z,2.3,1.14,2.34)
      for(let i=-1;i<2;i++) b.add('gem',hue,x+i,1.8,z,.88,i===0?3.34:2,.98,0,0,-i*.57)
      b.glow(hue,x,2,z,7)
      return true
    })
    this.enraged=rage
    if(e.waveState==='passage') for(const g of e.routeChoices) portal(b,g.x,g.y,t,g.risk?'#ff786a':'#70ffcc',true)
    for(const h of e.hazards){
      if(h.kind==='pod'){
        b.add('bevel',ink,h.x,1.1,h.y,1.83,2.2,1.83)
        b.add('gem','#ffcf71',h.x,2.32,h.y,1.5,.63,1.5,0,t,0,1)
        b.glow('#ffb766',h.x,3,h.y,7)
      } else if(h.kind==='vent'){
        for(let i=0;i<6;i++){
          const a=i*tau/6
          b.add('rock',ink,h.x+Math.cos(a)*1.85,.5,h.y+Math.sin(a)*1.85,1.14,.81,1.14)
        }
        b.glow('#ff6124',h.x,1,h.y,8+Math.sin(7*t))
      }
    }
    for(const c of e.chests) {
      b.shade(c.x,c.y,7)
      coffer(b,c.x,.1,c.y,'#c55043')
      b.glow(gilt,c.x,2,c.y,9)
    }
    for(const s of e.shrines) {
      const tint=s.color||'#7efea8'
      b.add('bevel',gold,s.x,1,s.y,1.47,2,1.47)
      b.add('gem',tint,s.x,3.5+.4*Math.sin(t*3),s.y,1.35,2,1.35,0,t,0,1)
      b.glow(tint,s.x,4,s.y,9)
    }
    for(const d of e.lootDrops) {
      const c=d.color||gilt
      b.add('gem',c,d.x,1.8+.31*Math.sin(4*t),d.y,.78,1.31,.78,0,t,0,1)
      b.glow(c,d.x,2,d.y,6)
    }
    for(const a of [...e.sentinels,...e.decoys,...e.allies,...e.orbitBlades]) {
      if(!Number.isFinite(a.x+a.y)) continue
      b.add('gem','#74faff',a.x,3,a.y,.71,2.44,.75,.23,t,.48,1)
      b.ring(gilt,a.x,3,a.y,1.69,true,false,.68)
      b.glow('#6addff',a.x,3,a.y,6)
    }
    for(const p of e.projectiles){
      const s=Math.min(1.64,Math.max(.67,(p.size||2)*.48)), c=p.friendly?p.color||'#65ffff':'#ff5236'
      b.add('gem',c,p.x,2,p.y,s,s,s*1.7,0,Math.atan2(p.vx,p.vy),0,1)
      b.glow(c,p.x,2,p.y,8)
      b.ring(c,p.x,.22,p.y,s,true)
      p.trail?.slice(-7).forEach((q,i)=>b.add('gem',c,q.x,2,q.y,.1*i+.1,.1*i+.1,.1*i+.1,0,0,0,1))
    }
    for(const p of e.particles){
      const f=p.life/p.maxLife,s=p.size*f*.095
      b.add('gem',p.color,p.x,1+Math.sin(f*Math.PI)*3,p.y,s,s*1.61,s,0,0,t*6,1)
    }
    for(const v of e.vfx){
      if(!Number.isFinite(v.x+v.y)) continue
      const f=v.elapsed/(v.duration||.5), r=v.radius||6, c=v.color||'#71f8ff'
      if(v.type==='slash') {
        for(let i=0;i<21;i++){
          const a=(v.angle||0)+2.4*(f-.5)+(i-10)*.108
          const w=Math.max(.02,Math.sin(i*.15)*(1-f)*.78)
          b.add('gem',i%3?c:'#fffee4',v.x+Math.cos(a)*r*.81,2.4+1.5*Math.sin(a),v.y+Math.sin(a)*r*.81,w,w*1.34,r*.13,0,-a,0,1)
        }
      } else if(Number.isFinite(v.x2+v.y2)){
        const dx=v.x2-v.x,dz=v.y2-v.y
        b.add('box',c,v.x+dx*.5,2,v.y+dz*.5,1.3*(1-f),1.3*(1-f),Math.hypot(dx,dz),0,Math.atan2(dx,dz),0,1)
      } else {
        b.ring(c,v.x,.38,v.y,r*(.3+.7*f),true,f>.5)
        b.glow(c,v.x,1,v.y,r*(1-f)*2)
        if(['meteor','pillar','ultCircle','lightning'].includes(v.type)) b.add('gem',c,v.x,14,v.y,3*(1-f),19,3*(1-f),0,t,0,1)
      }
    }
  }
}
