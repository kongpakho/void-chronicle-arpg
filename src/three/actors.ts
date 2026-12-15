import {Batch, ink, gold, gilt, silver, slate, tau} from './batch'
import {getGearLook} from '../game/items.js'
import type {Actor, Simulation} from './state'

const cyan='#67faff'
const sides=[-1,1]

function knight(b:Batch,h:Actor,hero:boolean,guard:boolean,t:number,clothHue='',bladeHue=cyan) {
  const boss=h.kind==='boss', wing=boss && h.phase>1
  const bright=h.hitFlash>0, moving=h.animState==='move'
  const stride=moving?Math.sin(h.stridePhase):0
  const action=hero?h.actionTimer/h.actionDuration:h.attackAnim/h.attackDuration
  const swing=action>0?Math.sin(Math.min(action,1)*Math.PI):0
  const prep=(h.chargeRatio||0)||(h.windupTimer>0?1-h.windupTimer/h.windupDuration:0)
  const key=hero?cyan:h.frozenTimer>0?'#87e5ff':h.color
  const armor=bright?'#ffd9dd':hero?'#393075':boss?'#492947':slate
  const edge=bright?'#ffffff':hero?'#ada5ef':boss?gold:key
  const trim=hero||boss?gold:silver
  const lean=h.dashTimer>0?.76:h.stunTimer>0||h.brokenTimer>0?.49:.08
  const breathe=Math.sin(t*2.9)*.074
  const side=hero&&h.comboStep===1?-1:1
  for(const s of sides){
    b.joint(.71*s,2.71,0,0,1,()=>{
      b.add('box',ink,0,-.65,0,.91,1.68,1.03)
      b.joint(0,-1.35,0,0,1,()=>{
        b.add('bevel',armor,0,-.57,0,.66,1.43,.73)
        b.add('bevel',edge,0,-.09,0,.65,.44,.71)
        b.add('gem',trim,0,-.26,.62,.38,.76,.25)
        b.add('box',ink,0,-1.03,.28,1.13,.63,1.84)
      },Math.max(0,.9*stride*s))
    },.76*stride*s)
  }
  b.joint(0,2.75+breathe+Math.abs(stride)*.14,0,side*(swing*1.59-prep*.54),1,()=>{
    if(hero||boss){
      // Three segments per cape strip. The tips lag the shoulders when running.
      for (let i=-2;i<=2;i++) {
        const wave=(n:number)=>Math.sin(t*4+i*.47-n*.73)*.13+(moving?.38:.1)
        const cloth=hero?clothHue||(i%2?'#5432ac':'#7243bf'):'#7e163d'
        const drape=(n:number)=>{
          b.joint(0,n?-1.34:0,0,0,1,()=>{
            b.add('box',cloth,0,-.72,0,.81+n*.14,1.53,.18)
            if(n<2) drape(n+1)
            else b.add('gem',trim,0,-1.23,0,.58,.89,.18)
          },wave(n),i*.05)
        }
        b.joint(i*.58,2.86,-1.1,i*-.13,1,()=>drape(0),.22, i*.07)
      }
    }
    b.add('bevel',ink,0,.75,0,1.55,2.19,1.04)
    b.add('drum',trim,0,.37,0,1.44,.32,1.06)
    b.add('gem',armor,0,1.84,0,2.01,2.05,1.44)
    b.add('gem',edge,0,1.91,.56,1.86,1.47,.94)
    b.add('gem',ink,0,1.85,.89,1.51,1.36,.74)
    b.add('gem',key,0,2.12,1.53,.36,.77,.24,0,0,0,1)
    b.glow(key,0,2.12,1.66,2.46)
    for (const s of sides) {
      if(wing || h.bossId==='flagship') {
        b.joint(s*1.42,2.58,-1,s*(.33+.23*Math.sin(t*3.2)),wing?1:.62,()=>{
          for (let i=0;i<5;i++) {
            b.add('gem',i%2?armor:key,s*(2+i*.43),i*.9-1,-i*.19,3+i*.42,.65,.49,0,0,s*(i*.17-.46),i%2?0:1)
          }
        })
      }
      b.joint(s*1.74,2.38,0,s===1?-swing*1.76:0,1,()=>{
        b.add('bevel',armor,0,-.88,0,.63,1.89,.63)
        b.add('gem',trim,0,.12,0,1.19,.92,1.32)
        b.add('gem',armor,0,.36,0,1.18,.86,1.31)
        b.add('gem',edge,s*.51,.68,.34,.51,.94,.62,0,0,-s*.54)
        b.joint(0,-1.52,0,0,1,()=>{
          b.add('drum',trim,0,-.28,0,.71,.52,.66)
          b.add('rock',ink,0,-.95,0,.72,.83,.71)
          if(s===1) {
            b.joint(0,-1.03,0,.25,1,()=>{
              b.add('drum',ink,0,0,0,.2,2.83,.21)
              b.add('gem',trim,0,1.26,0,1.43,.32,.43)
              b.add('gem',key,0,1.34,.32,.34,.54,.27,0,0,0,1)
              if(h.bossId==='forgelord'){
                b.add('box',armor,0,3.9,0,2.4,3.1,2.4)
                for(const y of [2.62,4.22,5.15]) b.add('box',key,0,y,0,2.58,.24,2.58,0,0,0,1)
              } else if(h.kind==='archer'||h.kind==='sniper'||h.bossId==='arbiter'){
                b.add('gem',key,0,4.5,0,1.14,2.18,.67,0,t,0,1)
                b.ring(trim,0,4.5,0,1.62,false,false,0)
              } else {
                b.add('gem',edge,0,3.49,0,.64,3.13,.32)
                b.add('gem',hero?bladeHue:key,0,3.87,.17,.29,2.83,.27,0,0,0,1)
              }
            },guard?0:hero?1.21-swing*.98-prep*2:1.09-prep*1.9+swing*.9,guard?1.15:hero?-1.37:-.31)
          } else if(guard||h.kind==='guardian'){
            b.add('gem',trim,0,-.76,.81,1.83,2.48,.51)
            b.add('gem',ink,0,-.76,1,1.63,2.17,.55)
            b.add('gem',key,0,-.76,1.42,.59,1.44,.29,0,0,0,1)
          }
        },guard?-.85:-.46)
      },s===1?stride*-.34-swing*1.32-prep*1.76:guard?-1.24:stride*.54-.11,s*.28)
    }
    b.joint(0,3.93,0,-swing*side,1,()=>{
      b.add('rock',armor,0,.18,0,1.58,1.53,1.48)
      b.add('bevel',ink,0,-.28,.55,1.33,1.36,1.04)
      for (const s of sides){
        b.add('gem',trim,s*.92,.42,1,.34,1.37,.42,0,0,-s*.47)
        b.add('gem',key,s*.52,-.11,1.53,.65,.16,.22,0,0,s*.18,1)
        b.add('tip',trim,s*1.41,1.02,0,.43,boss?3.43:2.28,.52,0,0,-s*.65)
      }
      b.add('gem',trim,0,.82,1.19,.51,1.09,.5)
      b.add('gem',key,0,.87,1.57,.23,.55,.2,0,0,0,1)
      if(hero) for(let i=0;i<4;i++) b.add('gem',i%2?'#b580ff':'#763edf',.16*Math.sin(t*4+i),1.74-i*.26,-i*.81,.37,.81,1.16,.45)
      if(h.bossId==='devourer') for(let i=-2;i<=2;i++) b.add('tip',gilt,i*.39,-.85,1.46,.24,.92,.24,Math.PI)
    },-lean*.58)
  },lean+swing*.16-prep*.16)
}

function beast(b:Batch,m:Actor,t:number) {
  const hue=m.frozenTimer>0?'#a6f7ff':m.color
  const c=m.hitFlash>0?'#fff9d7':'#352240'
  const step=m.animState==='move'?Math.sin(m.stridePhase):0
  const charge=m.windupTimer>0, lunge=m.attackAnim>0?1.3*Math.sin(m.attackAnim/m.attackDuration*Math.PI):0
  const nest=m.kind==='spore_nest', turret=m.kind==='turret', hound=['hound','charger'].includes(m.kind)
  if(turret||nest){
    b.add('bevel',c,0,1,0,3.33,2,3.33)
    for(let i=0;i<7;i++) b.joint(0,1,0,i*tau/7,1,()=>{
      b.add('gem',i%2?hue:slate,0,1.47,2.36,.84,2.86,1,.43)
    })
    b.add('rock',hue,0,3.78,0,1.61,1.98,1.61,0,t,0,1)
    if(turret) b.add('drum',ink,0,4,1.7,.95,4.1,.94,1.57)
    b.glow(hue,0,4,0,9)
    return
  }
  const crawler=m.kind==='crawler', bomb=m.kind==='bomber'
  const pairs=crawler?3:hound?2:1
  const y=(hound?2.71:crawler?1.88:3.3)+.23*Math.abs(step)-(charge?.75:0)
  for(const s of sides) for(let j=0;j<pairs;j++){
    const z=(j-(pairs-1)*.5)*(crawler?1.45:3.3)
    const lift=step*(j%2?1:-1)*s
    b.joint(s*1.1,y-.5,z,0,1,()=>{
      b.add('gem',c,s*.71,0,0,1.51,.62,.69,0,0,s*.54)
      b.add('tip',hue,s*1.47,-.54,0,.51,2.56,.52,Math.PI,0,s*.41)
    },lift*.73)
  }
  b.joint(0,y,lunge,0,1,()=>{
    b.add('rock',c,0,0,0,2.01,bomb?2.4:1.43,hound?3.44:2.46)
    for(let i=-1;i<=1;i++) b.add('gem',hue,0,1,i*1.02,1.34,1.37,.86,-.6)
    b.add('rock',c,0,.36,hound?2.53:1.45,1.6,1.4,1.75)
    for(const s of sides) {
      b.add('gem',charge?gilt:hue,s*.71,.51,hound?3.91:2.89,.51,.3,.32,0,0,s*.39,1)
      b.add('tip',m.kind==='charger'?gold:hue,s*1.2,1.52,hound?2.57:1.26,.51,m.kind==='charger'?3.8:1.9,.64,.66,0,-s*.32)
    }
    if (bomb) b.glow('#ff6156',0,2.7,0,8+Math.sin(t*8)*2)
  })
}

export function actors(b:Batch,e:Simulation,t:number) {
  const h=e.hero, guard=e.duel.guard>0
  for(const m of e.mobs) {
    if (!m.alive) continue
    const boss=m.kind==='boss', soldier=['boss','guardian','warden','archer','sniper'].includes(m.kind)
    const facing=Math.atan2(h.x-m.x,h.y-m.y)
    b.shade(m.x,m.y,m.radius*3.1)
    if(m.id===e.targetId || m.windupTimer>0) b.ring(m.windupTimer>0?'#ff694d':gilt,m.x,.2,m.y,m.radius,true,true)
    b.joint(m.x,0,m.y,facing,m.radius/(soldier?3.86:4),()=>{
      if(soldier) knight(b,m,false,m.guardActive,t)
      else beast(b,m,t)
      if(m.wardShield>0 || m.frozenTimer>0) b.ring(cyan,0,2.3,0,4.2,true)
      if(boss && m.phase>1) b.glow(m.color,0,5,-2,19)
    })
  }
  const walking=Math.hypot(h.vx,h.vy)>.1
  const yaw=walking&&h.actionTimer<=0?Math.atan2(h.vx,h.vy):
    e.scene==='hub'&&!walking ? -.29 : Math.PI/2-h.aimAngle
  const gear=getGearLook(e.equipment)
  const blade:Record<string,string>={rare:cyan,epic:'#de95ff',legendary:'#ffcf66',mythic:'#ff466c'}
  const bladeHue=blade[e.equipment.weapon?.rarity]||gilt
  for(const p of e.afterimages) {
    b.glow(p.color,p.x,3,p.y,8*p.life/p.maxLife)
    b.add('gem',p.color,p.x,3,p.y,.36*p.life/p.maxLife,2.57,.34,0,0,.48,1)
  }
  b.shade(h.x,h.y,10)
  b.ring(guard?gilt:cyan,h.x,.24,h.y,3.48,true,true)
  b.joint(h.x,.2,h.y,h.whirlTimer>0?t*16:yaw,e.scene==='hub'?1.14:.97,()=>knight(b,h,true,guard,t,gear.setId?gear.color:'',bladeHue),0,h.isDead?1.47:0)
  if(guard||h.shield>0||e.duel.riposte>0||h.chargeRatio>0) {
    const hue=guard||e.duel.riposte>0?gilt:h.chargeColor||cyan
    b.ring(hue,h.x,3.68,h.y,4.61,true,false,.5+Math.sin(t*3)*.5)
    b.glow(hue,h.x,3,h.y,14)
  }
}
