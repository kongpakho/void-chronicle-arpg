import {Duel,enemy,face,dist,danger,STEP,hpMax,type Frame,type Enemy,type Input,type Brand,type EchoStyle,type Point,type Warning} from './combat.ts'
import {contest} from './duelWindow.ts'
import {impactAt,type Impact} from './impact.ts'
import {advanceImpulse,clearImpulse,launchImpulse} from './impulse.ts'
import {fallen} from './tumble.ts'
import {Swordplay,openEnemy,translate} from './swordplay.ts'
import {clashAdvance} from './clashAI.ts'
import {sigil} from './sigils.ts'
import {weapons} from './weapons.ts'
import {comboContact} from './techniqueCast.ts'

function rival(kind:Enemy['kind'],x:number,z:number,delay:number,hp:number,guard:number):Enemy{
  return {...enemy(kind,x,z,delay),hp,max:hp,resolve:guard,resolveMax:guard,broken:0}
}
type Launch={angle:number;speed:number;art:Frame['art']}
// Twin knives hit more often and a staff can stay outside melee.
// The greatsword trades long commitments for much higher posture loss.
const quickPressure={
  sword:[8,10,16],twins:[5,6,9],staff:[5,7,10],spear:[8,11,18],greatsword:[22,27,43],
}
const saved=(g:Duel)=>({kills:g.kills,counters:g.counters,evades:g.evades,breaks:g.breaks,verdicts:g.verdicts,intercepts:g.intercepts,
  echoes:g.echoes,syncs:g.syncs,pincers:g.pincers,executions:g.executions,time:g.time,damageDealt:g.damageDealt})

// The common moveset inherits Duel's field, search, sigil and room lifecycle.
// Only the standalone trial below substitutes checkpoint and choice rules.
class BreakDuel extends Duel {
  override readonly clash=true
  private sword=new Swordplay()
  private flight=new Map<Enemy,Launch>()
  private clashWarning?:Warning
  private opening:Point={x:0,z:0}
  protected resetSword(){
    this.sword=new Swordplay();this.flight.clear()
    this.hero.art=this.hero.range=this.hero.arc=this.hero.held=this.hero.contactAt=this.hero.empowered=undefined
    this.flashTime=0;this.clashWarning=undefined
  }
  protected override get keepRecording(){return super.keepRecording||this.techniques.includes(5)}
  override get clashHint(){
    if(this.battleHint)return this.battleHint
    if(this.field&&this.wave!==2)return this.enemies.some(m=>m.kind==='warden')
      ?'引盾衛撞柱，趁硬直蓄力重擊':'突刺接近遠敵，蓄力擊破架勢'
    return ['金芒收束時點按連斬截擊，再按一次反攻','閃開槍線，突刺接近弓手','格擋、截擊或精閃破熔甲，收招時進攻'][this.wave]
  }
  override get punish():boolean{return !!openEnemy(this)}
  override get dashLimit(){return Math.min(super.dashLimit,.74)}
  override get parryLimit(){return Math.min(super.parryLimit,.83)}
  override cancelCharge(){this.sword.cancel(this.hero)}
  override control(keys:Input){
    this.flashTime=Math.max(0,this.flashTime-STEP)
    const block=keys.tap&&!keys.parry&&!keys.dash&&!keys.heavy?contest(this):undefined
    this.sword.step(this,keys,block)
    const h=this.hero
    if((h.age===0&&h.pose==='swing')||block){
      this.clashWarning=block&&h.art==='quick'?block.warning??undefined:undefined
      this.opening={x:h.x,z:h.z}
    }
    if(h.pose!=='swing')this.clashWarning=undefined
    if(h.pose==='roll'&&h.age===0){
      this.rollEffects()
      if(this.techniques.includes(4))this.arm(h,.52,2.7,44)
    }
  }
  protected override skillPressure(m:Enemy,yaw:number){this.strain(m,14,yaw)}
  private strain(m:Enemy,loss:number,angle:number){
    if(!m.hp||m.broken||!m.resolveMax)return
    m.resolve=Math.max(0,(m.resolve??m.resolveMax)-loss)
    if(m.resolve)return
    m.broken=m.kind==='astron'?1.23:1.45
    m.stun=m.broken;m.warning=null;m.fracture=m.broken;m.cooldown=.45
    m.armored=false
    this.breaks++
    this.flight.delete(m)
    clearImpulse(m)
    m.tumble=undefined
    this.events.push({kind:'rupture',foe:m.kind,x:m.x,z:m.z,angle,value:0,...impactAt(m,angle,1)})
  }
  override techniqueStun(m:Enemy){
    if(this.eclipse||m.kind==='astron')this.strain(m,18,face(this.hero,m))
    else super.techniqueStun(m)
  }
  private evade(m:Enemy,ground=false){
    if(this.sword.dodged||this.hero.pose!=='roll'||this.hero.age>.17)return
    this.sword.dodged=true;this.evades++
    this.dashCD=0;this.riposte=true;this.flashTime=.82
    const h=this.hero
    this.events.push({kind:'evade',x:h.x,z:h.z,origin:this.sword.origin,angle:h.yaw,value:0,force:.7})
    this.slow(this.techniques.includes(4)?2:.55)
    // Escaping a floor eruption earns the counter but does not deflect the hammer.
    if(!ground){
      m.armored=false;m.fracture=Math.max(m.fracture,.95)
      this.strain(m,30,face(h,m))
    }
  }
  override incoming(m:Enemy,b?:Brand){
    if(this.invulnerable>0){this.evade(m,!!b);return}
    const before=this.counters,hp=this.health
    super.incoming(m,b)
    if(this.counters>before){
      if(!this.brand)m.armored=false
      this.parryCD=.23
      if(!this.brand)this.strain(m,this.techniques.includes(3)?999:60,face(this.hero,m))
      if(this.hero.pose==='guard')this.hero.duration=.14
    }else if(this.health<hp){
      this.sword.hurt(this.hero)
      this.flashTime=0
      this.chain=this.nextCombo=0
    }
  }
  override slash(f:Frame,ghost:boolean,twin=false){
    const before=this.damageDealt
    const art=f.art??'quick',q=f.held??0,heavy=art==='smash',sweep=heavy&&f.combo===1
    const verdict=art==='verdict',rush=art==='rush',riposte=!ghost&&this.riposte&&art==='quick'&&f.combo===2
    const move=art==='quick'&&f.weapon&&f.weapon!=='sword'?weapons[f.weapon].combo[f.combo]:undefined
    const baseRange=this.clashWarning?2.93:move?move.reach:verdict?2.45:rush?2.32:sweep?2.72:heavy?2.42:2.1
    const range=ghost&&f.range?f.range:baseRange+(this.active.has(sigil.beam)?.8:0)
    const arc=ghost&&f.arc?f.arc:move?move.arc/2:rush?.63:sweep?(this.techniques.includes(2)?Math.PI:2.4):heavy?.91:verdict?1.18:1.44
    if(!ghost){f.range=range;f.arc=arc}
    const raw=move?move.damage:f.empowered?86:verdict?136:rush?44:sweep?58:heavy?48+q*36+(q===1?16:0):[17,21,31][f.combo]
    const force=(verdict||q===1||riposte||f.empowered?1:heavy?.84:rush?.72:[.39,.57,.81][f.combo])*(twin?.52:ghost?.73:1)
    const third=art==='quick'&&f.combo===2
    const damage=this.swordDamage(raw,third,ghost,twin,riposte?36:0)
    this.events.push({kind:ghost?(twin?'twin':'blue'):riposte?'riposte':'blade',art,held:q,
      x:f.x,z:f.z,angle:f.yaw,value:range,ghost,combo:f.combo,force,empowered:f.empowered})
    if(move)this.weaponTrace(f,ghost,range)
    if(!ghost&&heavy&&q===1&&this.techniques.includes(0)){
      this.arm({x:f.x+1.85*Math.sin(f.yaw),z:f.z+1.85*Math.cos(f.yaw)},.34,2.5,68)
    }
    this.field?.strike(f,range,arc,this.court)
    for(const m of this.enemies){
      if(!m.hp||!this.connects(f,m,range))continue
      const broken=!!m.broken
      const theta=face(f,m)
      const intercept=!ghost&&!!this.clashWarning&&m.warning===this.clashWarning
      if(intercept){
        this.intercepts++;this.invulnerable=.26;this.flashTime=.82
        m.armored=false;m.warning=null;m.stun=.58;m.cooldown=.42
      }
      if(intercept||f.empowered&&!ghost){
        this.events.push({kind:intercept?'intercept':'flashcut',x:m.x,z:m.z,angle:theta,value:0,origin:this.opening,
          foe:m.kind,...impactAt(m,theta,1,f)})
      }
      const guard=m.kind==='warden'&&!m.stun&&!fallen(m)&&Math.cos(face(m,f)-m.yaw)>.1&&!ghost
      const chase=verdict&&broken&&!ghost
      const wasSync=this.syncs
      const shell=m.kind==='astron'&&!!m.armored&&!m.fracture&&!broken
      const scale=verdict&&!chase?.52:1
      const phase=m.phase
      this.strike(m,f,ghost,intercept?damage+28:damage*scale,intercept?1:force)
      if(third&&!ghost&&this.active.has(sigil.harvest))this.heal(6)
      if(chase){
        this.verdicts++
        this.heal(8)
        m.broken=0;m.resolve=m.resolveMax;m.fracture=0
        m.stun=Math.min(m.stun,.35)
      }
      if(sweep&&!ghost&&this.techniques.includes(2))this.heal(8)
      if(rush&&!ghost&&this.techniques.includes(1))this.dashCD=0
      if(!m.hp||phase!==m.phase||this.brand)continue
      const quick=quickPressure[f.weapon??'sword']
      const loss=intercept?69:f.empowered?61:heavy?(sweep?48:q===1?102:37+q*35):rush?34:riposte?54:quick[f.combo]
      const pressure=(guard&&art==='quick'&&!riposte?.38:shell?.32:1)*(ghost?.43:1)
      if(!broken)this.strain(m,Math.round(loss*pressure)+(wasSync!==this.syncs?14:0),theta)
      if(m.broken||guard||this.eclipse||m.kind==='astron'||ghost)continue
      // A real interruption needs a recovery window. Light contacts flinch
      // unarmoured targets, but cannot lock a charging spear in place.
      const cleave=third&&f.weapon==='greatsword'
      const interrupt=heavy&&q===1||m.kind==='archer'&&(rush||heavy||cleave)
      if(!m.warning||interrupt){
        if(interrupt)m.warning=null
        const kinetic=this.weaponId&&(art==='quick'||heavy&&q===1)
        if(!kinetic&&!m.poise&&(interrupt||cleave||m.kind==='archer'||m.kind==='lancer'&&force>.75)){
          m.stun=Math.max(m.stun,heavy?.29:cleave?.24:.14);m.poise=.72
        }
        const speed=chase?15:heavy&&q===1?13:rush?10:heavy?7:force*1.55
        if(this.weaponId)launchImpulse(this,m,theta,speed,art)
        else this.flight.set(m,{angle:theta,speed,art})
      }
    }
    if(!ghost&&this.technique&&this.damageDealt>before)comboContact(this.technique,f)
  }
  protected override attackDamage(m:Enemy,points:number){
    // Armor absorbs weapon, replay and blast damage. A successful parry or
    // execution deals direct damage after the mitigation step.
    if(this.eclipse||m.kind!=='astron')return points
    if(this.brand)return points*.12
    return m.armored&&!m.fracture&&!m.stun?points*.36:points
  }
  protected override ventHit(m:Enemy,p:Point){
    const phase=m.phase
    super.ventHit(m,p)
    if(m.hp&&phase===m.phase)this.strain(m,120,face(p,m))
  }
  override wound(m:Enemy,points:number,yaw:number,impact?:Impact){
    const phase=m.phase
    super.wound(m,points,yaw,impact)
    if(!m.hp)this.flight.delete(m)
    if(phase!==m.phase){
      m.broken=m.fracture=0;m.resolve=m.resolveMax;m.armored=!this.eclipse
    }
  }
  private wallImpact(m:Enemy,launch:Launch,normal:Point){
    const damage=launch.art==='rush'&&this.techniques.includes(1)?67:24
    this.events.push({kind:'wall',x:m.x,z:m.z,angle:launch.angle,value:damage,foe:m.kind,normal})
    this.wound(m,damage,launch.angle)
    m.stun=this.weaponId?Math.max(m.stun,.46):.46;m.warning=null
  }
  override advance(m:Enemy,dt=STEP){
    if(m.broken){
      m.broken=Math.max(0,m.broken-dt)
      if(!m.broken)m.resolve=m.resolveMax
    }
    const launch=this.flight.get(m)
    if(this.weaponId){
      const wall=advanceImpulse(this,m,dt)
      if(wall)this.wallImpact(m,wall,wall.normal)
    }else if(launch){
      const wall=translate(this,m,launch.angle,launch.speed*dt)
      if(wall&&launch.speed>3&&m.hp)this.wallImpact(m,launch,wall)
      launch.speed*=Math.exp(-dt*8.2)
      if(wall||launch.speed<.32)this.flight.delete(m)
    }
    // A last-instant roll can clear the attack shape before its hit frame.
    const w=m.warning
    const narrowlyAvoided=w&&w.type!=='arrow'&&w.time<=dt+1e-9&&this.hero.pose==='roll'&&
      this.hero.age<=.17&&danger(w,this.sword.origin)
    super.advance(m,dt)
    if(narrowlyAvoided&&m.hp&&!m.warning&&m.pose==='strike')this.evade(m)
  }
  protected override advanceActive(m:Enemy,dt:number){
    // The trial has no hound or oracle. Keep their bite and targeted spell
    // instead of falling through to the hammer boss's attack sequence.
    if(m.kind==='hound'||m.kind==='oracle')super.advanceActive(m,dt)
    else clashAdvance(this,m,dt)
  }
  override step(keys:Input){
    const h=this.hero
    const mark=this.brand
    const at=this.stepNumber
    super.step(keys)
    if(at===this.stepNumber)return
    if(mark&&!this.brand&&this.enemies[0].hp&&h.pose==='roll'&&dist(this.sword.origin,mark)<=mark.radius)
      this.evade(this.enemies[0],true)
  }
}

export function campaignDuel(seed:number,style:EchoStyle):Duel{
  return new BreakDuel(seed,style)
}

// The route decides the formation and stats. Apply posture only after that
// decision, without changing the room's seed, enemy HP, gear or hero state.
export function armCampaign(g:Duel){
  if(!(g instanceof BreakDuel)||!g.eclipse&&!g.field||g.field?.kind==='puzzle')return
  const posture={warden:100,lancer:88,archer:58,hound:38,oracle:56,astron:178}
  for(const m of g.enemies){
    m.resolve=m.resolveMax=posture[m.kind]+(m.elite?30:0)
    m.broken=0
    if(m.kind==='astron'&&!g.eclipse)m.armored=true
  }
}

// Three replayable fights with a local technique draft and room retry.
export class Clash extends BreakDuel {
  private entry=saved(this)
  constructor(style:EchoStyle='blade'){
    super(0,style)
    this.room()
  }
  private room(){
    super.encounter()
    this.resetSword()
    this.hero.x=this.wave===0?-.74:0
    if(this.wave===0)this.hero.z=1.86
    this.enemies=this.wave===0?[rival('warden',.74,.18,.4,365,100)]:
      this.wave===1?[rival('lancer',-.9,-.52,.35,270,88),rival('archer',6.85,-3.65,1.38,155,58)]:
      [rival('astron',.55,-1.5,.53,1250,178)]
    if(this.wave===2){this.enemies[0].armored=true;this.enemies[0].power=33}
    this.hero.yaw=face(this.hero,this.enemies[0])
    for(const m of this.enemies)m.yaw=face(m,this.hero)
    this.health=hpMax
    this.weapon=this.wave*2
    this.entry=saved(this)
  }
  retry(){
    if(this.mode!=='lost')return
    Object.assign(this,this.entry)
    this.stepNumber=Math.round(this.time/STEP)
    this.room()
  }
  protected override clearedRoom(){
    this.mode=this.wave===2?'won':'choice'
    this.choices=this.wave===0?[0,1,2]:this.wave===1?[3,4,5]:[]
  }
  override get canReroll(){return false}
  override choose(id:number){
    if(this.mode!=='choice'||!this.choices.includes(id))return
    this.techniques.push(id);this.wave++;this.room()
  }
}
