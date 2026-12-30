import type {Duel,Event,Point} from './combat.ts'
import {arts,pulseTick} from './astral.ts'
import type {Preset} from './worldPresets.ts'

export type Flare=Point&{
  id:Preset;y:number;yaw:number;size:number;start:number;life:number;priority:number
  reach:number;follow:boolean
}
const phases=['lava','gust','storm','rain','abyss'] as const
const impacts=['dust','bolt','frost','rain','fire'] as const
const byElement={blade:'flare',shift:'stars',focus:'frost'} as const

// Time and coordinates are copied at contact. Slow motion and hit stop use
// the simulator clock, independent of the number of renders per step.
export function worldEvents(){
  const live:Flare[]=[]
  let health:number|undefined
  function spawn(start:number,id:Preset,p:Point,size:number,life:number,priority:number,
    y=.06,yaw=0,reach=0,follow=false){
    // Cull repeated cues from the same contact without collapsing distinct
    // telegraphs such as the paired lines of the eclipse boss.
    if(!reach&&live.some(a=>a.id===id&&start-a.start<.085&&Math.hypot(a.x-p.x,a.z-p.z)<.6))return
    const f={id,x:p.x,z:p.z,y,yaw,size,start,life,priority,reach,follow}
    const index=live.findIndex(a=>a.priority<=priority)
    live.splice(index<0?live.length:index,0,f)
    if(live.length>8)live.pop()
  }
  function cue(g:Duel,e:Event){
    const {time:t}=g,contact=e.contact??e,height=e.contact?.y??1
    const boss=g.eclipse?.index
    const radius=Math.max(.1,e.value)
    switch(e.kind){
      case 'hit':
        if(e.blocked||e.weaponSkill)return
        spawn(t,e.empowered||e.held===1?'fire':'spark',contact,
          e.empowered||e.combo===2?.32:.23,.28,1,height,e.angle)
        break
      case 'blade':case 'weaponCut':case 'riposte':
        if(!e.ghost&&!g.astral?.effect&&e.weapon!=='spear'&&e.weapon!=='staff'&&
          (e.combo===2||e.empowered||e.kind==='riposte'))
          spawn(t,'slice',e.origin??e,.52,.3,2,.15,e.angle)
        break
      case 'echoSkill':{
        const size=Math.min(.95,Math.max(.36,radius*.26))
        if(e.origin&&(e.skillShape==='line'||e.skillShape==='dash'||e.skillShape==='cone')){
          const a=e.origin,b=e
          for(const u of [.15,.5,.85])spawn(t,'echo',{x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u},size,.32,2,.16,e.angle)
        }else spawn(t,'echo',e,size,.46,2,.12,e.angle)
        if(e.skillKey==='V')spawn(t,'runes',e,.84,.64,4)
        break
      }
      case 'blue':case 'twin':
        if(!g.astral?.effect)spawn(t,'echo',e,.46,.27,1,.14,e.angle)
        break
      case 'charged':spawn(t,'runes',g.hero,.4,.52,2,.06,0,0,true);break
      case 'block':spawn(t,'ward',contact,.39,.28,2,height,e.angle);break
      case 'shelter':spawn(t,'ward',g.hero,.73,.65,4,.95,e.angle,0,true);break
      case 'counter':case 'intercept':spawn(t,'parry',contact,.58,.35,4,height,e.angle);break
      case 'shatter':case 'rupture':spawn(t,'ice',contact,.47,.56,4,height);break
      case 'damage':spawn(t,'spark',e,.21,.22,1,.95,e.angle);break
      case 'dash':case 'break':spawn(t,'dodge',e,.44,.38,1);break
      case 'evade':case 'flashcut':spawn(t,'warp',e.origin??e,.25,.41,3,.32,e.angle);break
      case 'land':case 'wall':spawn(t,'dust',e,.42,.48,1);break
      case 'swap':case 'rewind':case 'echo':
        if(e.origin)spawn(t,'warp',e.origin,.28,.48,2,.22,e.angle)
        spawn(t,e.terrain==='gate'?'gate':'stars',e,.43,.63,3,.08,e.angle)
        break
      case 'slow':spawn(t,'frost',g.hero,.65,.74,2);break
      case 'cleave':case 'detonate':spawn(t,'flare',e,Math.min(.9,radius*.23),.55,2);break
      case 'sync':case 'pincer':case 'execute':
        spawn(t,e.kind==='execute'?'bolt':'stars',e,.62,.66,4);break
      case 'drop':
        spawn(t,e.foe==='astron'?'sun':'stars',e,e.foe==='astron'?.91:.65,.8,3);break
      case 'quake':spawn(t,phases[boss??4],e,boss===4||boss===undefined?.19:.62,1,5);break
      case 'stomp':
        spawn(t,e.terrain==='vent'?'steam':boss===undefined?'tide':impacts[boss],
          e,Math.min(.95,radius*(boss===4?.17:.26)),.54,4);break
      case 'cast':
        if(e.trace?.type==='line'){
          if(e.trace.reach>.1)spawn(t,'ray',e,Math.min(.49,radius*.42),.33,4,.42,e.angle,e.trace.reach)
        }else spawn(t,'slice',e,Math.min(.77,radius*.2),.29,2,.08,e.angle)
        break
      case 'arrow':spawn(t,'spark',e,.16,.21,1,1,e.angle);break
      case 'potion':spawn(t,'heal',g.hero,.59,.88,4,.06,0,0,true);break
      case 'rebirth':spawn(t,'revive',g.hero,.72,1.05,5,.06,0,0,true);break
      case 'solved':case 'chest':spawn(t,'stars',e,.68,1.1,4);break
    }
  }
  function trim(time:number){
    for(let i=live.length-1;i>=0;i--){
      const f=live[i]
      if(time<f.start||time-f.start>=f.life)live.splice(i,1)
    }
  }
  function step(g:Duel){
    trim(g.time)
    for(const e of g.events)cue(g,e)
    if(health!==undefined&&g.health>health&&!g.events.some(e=>e.kind==='potion'||e.kind==='rebirth'))
      spawn(g.time,'heal',g.hero,.5,.72,3,.06,0,0,true)
    health=g.health
    const a=g.astral?.effect
    if(a&&pulseTick(a.style,a.tick)){
      spawn(g.time,byElement[a.style],a,arts[a.style].radius*.21,.64,4)
      if(a.style==='shift')spawn(g.time,'bolt',a,.42,.32,3)
    }
    const skill=g.technique?.effect
    if(skill&&skill.tick===skill.spec.hits[0]){
      if(skill.spec.effect==='ward')spawn(g.time,'ward',g.hero,.48,.44,2,.89,skill.yaw,0,true)
      if(skill.spec.effect==='slow')spawn(g.time,'bind',skill.targets[0],.52,.54,2)
      if(skill.id==='greatsword'&&skill.ultimate)spawn(g.time,'lava',skill,.94,.62,3)
    }
  }
  function reset(){live.length=0;health=undefined}
  return {step,trim,reset,live}
}
