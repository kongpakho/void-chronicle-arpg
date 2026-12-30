// Deterministic 60 Hz combat. Poses and the exact impact frame share one clock.
import {connects,replayScale,shiftPulse,type Pulse} from './echoSkill.ts'
import {draft,isStyle,sigil,SYNC_TICKS,type EchoStyle} from './sigils.ts'
import type {Field} from './field.ts'
import {displacement,impactAt,lastPulse,swordForce,type Impact} from './impact.ts'
import {Locomotion} from './locomotion.ts'
import {advanceImpulse,clearImpulse,hitImpulse} from './impulse.ts'
import {fallen,stepTumble,tumbleHit,type Tumble} from './tumble.ts'
import {blocked,confine,courts,originalBounds,rayLimit,route,travel,slideContact} from './courts.ts'
import {arts,contactTick,castTicks,pulseTick,type Astral} from './astral.ts'
import {isWeapon,weapons,type WeaponId} from './weapons.ts'
import {advanceWeaponArt,interruptWeaponArt,resetWeaponArt,thrusting,weaponArtState,type WeaponArt} from './weaponArt.ts'
import {advanceTechnique,comboContact,createTechnique,dashingTechnique,interruptTechnique,techniqueReady,type Technique} from './techniqueCast.ts'
import {advanceEclipse,phaseEclipse,type EclipseFight} from './eclipseAI.ts'
export {isStyle,pathInfo,relics,SYNC_TICKS,type EchoStyle} from './sigils.ts'

export const HZ = 60
export const MEMORY = 4 * HZ
export const STEP = 1 / HZ
export const bounds = originalBounds
export const hpMax = 120
export const intermissionHeal = 35
export const DASH = .92, PARRY = 1.2
export const swingSeconds=[.42,.48,.67] as const
export const impactSeconds=[.17,.22,.28] as const
export const rollSeconds=.43, guardSeconds=.46, strikeSeconds=.48
export const SLASH_HALF_ARC = Math.acos(-.08)
export type Point = {x:number; z:number}
export type Input = Point & {attack:boolean; dash:boolean; parry:boolean; echo:boolean; swap:boolean
  heavy?:boolean; tap?:boolean; aim?:Point; astral?:boolean; weaponSkill?:boolean
  technique?:boolean;ultimate?:boolean;walk?:boolean}
export type BladeArt='quick'|'charge'|'smash'|'rush'|'verdict'
export const emptyInput = (): Input => ({x:0,z:0,attack:false,dash:false,parry:false,echo:false,swap:false})
export type Pose = 'idle' | 'run' | 'roll' | 'guard' | 'swing' | 'strike' | 'cast' | 'stagger'
export type Frame = Point & {
  pulse?:Pulse
  invocation?:EchoStyle
  weapon?:WeaponId;weaponSkill?:WeaponId
  technique?:number;chained?:boolean
  yaw:number; pose:Pose; age:number; duration:number; combo:number; hit:boolean; warp?:boolean
  art?:BladeArt;contactAt?:number;held?:number
  arc?:number;range?:number;empowered?:boolean
}
export const frame = (x:number,z:number,yaw=0):Frame => ({
  x,z,yaw,pose:'idle',age:0,duration:0,combo:0,hit:false
})
export type Species = 'warden' | 'hound' | 'archer' | 'lancer' | 'oracle' | 'astron'
const foes = {
  warden: {hp:165, speed:1.06, distance:2.4, wind:.95, power:19, radius:.65},
  hound:  {hp:45, speed:2.6, distance:1.65, wind:.52, power:9, radius:.38},
  archer: {hp:68, speed:1.18, distance:8.2, wind:1.15, power:12, radius:.4},
  lancer: {hp:110, speed:1.7, distance:3.15, wind:.79, power:15, radius:.48},
  oracle: {hp:88, speed:1, distance:8.2, wind:1.3, power:18, radius:.45},
  astron: {hp:940, speed:1.23, distance:3.7, wind:1.1, power:24, radius:1.05}
}
export type Spell = 'arc' | 'line' | 'circle' | 'arrow'
export type Warning = Point & {yaw:number; type:Spell; radius:number; reach:number; time:number; full:number}
type Strike = Point & {skill?:Pulse['key'];ghost:boolean; tick:number; bearing:number|null}
export function enemy(kind:Species,x:number,z:number,delay=.6) {
  const info = foes[kind]
  return {...frame(x,z), ...info, kind, max:info.hp, cooldown:delay, stun:0, flash:0, dead:0,
    elite:false,impactYaw:0,impactForce:0,moves:0, phase:1, warning:null as Warning|null, lastSlash:null as Strike|null, fracture:0, poise:0}
}
export type Enemy = ReturnType<typeof enemy> & {
  resolve?:number;resolveMax?:number;broken?:number;armored?:boolean
  impactWeapon?:WeaponId;impactSkill?:boolean;impactCombo?:number;impactBlocked?:boolean
  impactHeight?:number;impactX?:number;impactZ?:number;impactSerial?:number
  tumble?:Tumble
}
export const windScale=(m:Enemy)=>m.wind/foes[m.kind].wind
export function warningFor(m:Enemy,target:Point):Warning{
  const boss=m.kind==='astron'
  const type:Spell=m.kind==='archer'?'arrow':m.kind==='oracle'?'circle':m.kind==='lancer'?'line':
    boss?(['arc','circle','line'] as const)[m.moves%3]:'arc'
  const center=m.kind==='oracle'?target:m
  const radius=type==='arrow'?.35:type==='line'?(boss?1.27:.64):type==='circle'?(boss?3.95:1.56):m.distance+.22
  const wind=m.wind-(m.phase-1)*.14
  return {type,x:center.x,z:center.z,yaw:m.yaw,radius,reach:boss?9:type==='arrow'?16:4.5,time:wind,full:wind}
}
export type Cue = 'blade'|'blue'|'block'|'damage'|'counter'|'hit'|'drop'|'shatter'|'splash'|'cast'|'echo'|'quake'|'stomp'|'dash'
  |'sync'|'pincer'|'swap'|'execute'|'arrow'
  |'cleave'|'riposte'|'twin'|'slow'|'rewind'|'detonate'|'shelter'|'rebirth'
  |'break'|'chest'|'solved'|'potion'|'arrival'
  |'rupture'|'evade'|'wall'|'charged'|'windup'|'intercept'|'flashcut'
  |'weaponCut'|'bolt'|'land'|'echoSkill'
export type Event = Point & Partial<Impact> & {
  skillKey?:Pulse['key'];skillShape?:Pulse['shape']
  trace?:{type:Spell;reach:number}
  invocation?:EchoStyle
  weapon?:WeaponId
  kind:Cue; angle:number; value:number; origin?:Point; partner?:Point; foe?:Species; brokeArmor?:boolean
  normal?:Point; terrain?:'gate'|'vent'
}
export type Arrow = Point & {yaw:number; remaining:number; owner:Enemy}
export type Brand = Point & {radius:number;time:number;full:number}
type Bomb = Point & {left:number; full:number; radius:number; damage:number}
export const dist = (a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
export const face = (a:Point,b:Point)=>Math.atan2(b.x-a.x,b.z-a.z)
export function hitsSlash(f:Frame,target:Point & {radius?:number},reach:number){
  const distance=dist(f,target)
  return distance<=(f.range??reach)+(target.radius??0) &&
    (distance===0 || Math.cos(face(f,target)-f.yaw)>=Math.cos(f.arc??SLASH_HALF_ARC)-1e-10)
}
export function executable(m:Enemy,normal=25,boss=12){
  return m.hp>0 && (m.kind==='astron' ? m.phase===3 && m.hp*100<=m.max*boss : m.hp*100<=m.max*normal)
}
const clamp = (n:number,max:number)=>Math.max(-max,Math.min(n,max))
const still={x:0,z:0}
// Discard rounding dust so a 0.2s immunity ends after 12 steps, not 13.
const tick = (value:number,dt=STEP)=>value<=dt+1e-10?0:value-dt
function pose(f:Frame,id:Pose,duration=0){
  if(f.pose===id && !duration)return
  if(f.weapon&&id!=='swing')f.range=f.arc=f.contactAt=undefined
  f.pose=id; f.age=0; f.duration=duration
}
export function danger(w:Warning,p:Point) {
  const dx=p.x-w.x,dz=p.z-w.z
  const forward=dx*Math.sin(w.yaw)+dz*Math.cos(w.yaw)
  if(w.type==='line'||w.type==='arrow')return forward>=-.15 && forward<=w.reach && Math.abs(dx*Math.cos(w.yaw)-dz*Math.sin(w.yaw))<=w.radius
  const r=Math.hypot(dx,dz)
  return r<=w.radius && (w.type==='circle'||forward>=r*.24)
}

export class Duel {
  readonly locomotion=new Locomotion()
  sparring=false
  outfit:import('./gear.ts').GearItem[]=[]
  finery?:import('./evolutionLook.ts').EvolutionLook
  eclipse?:EclipseFight
  technique?:Technique
  astral?:Astral
  weaponArt?:WeaponArt
  // "weapon" is the forge rank from the original save. The equipped weapon
  // itself lives on the pose, so each replay keeps its own reach and timing.
  get weaponId(){return this.hero.weapon}
  setWeapon(id:WeaponId){
    if(this.mode!=='ready'||!isWeapon(id))return
    if(this.technique&&this.technique.id!==id)this.technique=undefined
    this.hero.weapon=id
    this.hero.weaponSkill=undefined
    this.weaponArt=weaponArtState(id)
  }
  setTechnique(slot:0|1|2,rank:number){
    if(this.mode==='ready'&&this.weaponId)this.technique=createTechnique(this.weaponId,slot,rank)
  }
  cancelTechnique(){
    if(this.technique)this.technique.pending=0
  }
  readonly clash:boolean=false
  // Trial progression is separate from the combat rules shared with expeditions.
  get standaloneClash(){return this.clash&&!this.field&&!this.eclipse&&!this.sparring}
  roomTitle=''
  expeditionName?:string
  bossName?:string
  sealName='熔印'
  battleHint?:string
  onEnemyTick?:(delta:number)=>void
  techniques:number[]=[]
  breaks=0
  verdicts=0
  evades=0
  intercepts=0
  flashTime=0
  get clashHint(){return ''}
  get punish(){return false}
  cancelCharge(){}
  get astralTarget(){
    return this.enemies.filter(m=>m.hp>0&&!blocked(this.court,this.hero,m))
      .sort((a,b)=>dist(this.hero,a)-dist(this.hero,b))[0]
  }
  // Campaign rooms and permanent bonuses are opt-in. The arcade trial,
  // practice and studio keep the original neutral rules.
  field:Field|null=null
  get court(){return this.eclipse||this.clash||this.field&&this.field.kind!=='puzzle'?courts[this.wave]:null}
  vents=Array.from({length:courts[2].pads.length},()=>({warm:0,cool:0}))
  private crossed=false
  private move(p:Point & {radius?:number},yaw:number,speed:number){
    travel(this.court,p,Math.sin(yaw)*speed,Math.cos(yaw)*speed,p.radius)
  }
  // Both combat styles use the same free movement. Locked attacks, rolls,
  // casts and swaps move on their own authored trajectories instead.
  steer(input:Input,running:boolean,maxSpeed:number){
    const h=this.hero
    const s=this.locomotion.step(running?input:still,h.yaw,maxSpeed,!!input.walk)
    h.art=h.held=h.empowered=h.arc=h.range=h.contactAt=undefined
    pose(h,s.moving?'run':'idle')
    h.yaw=s.yaw
    if(!s.moving)return
    const x=h.x,z=h.z
    this.move(h,s.heading,s.distance)
    if(Math.hypot(h.x-x,h.z-z)<.0001){
      // Do not run in place or bank momentum against a column.
      pose(h,'idle');this.locomotion.reset()
    }else if(Math.floor(h.age*5)!==Math.floor((h.age-STEP)*5))this.emit('splash',h)
  }
  previewConnects(f:Frame,m:Enemy,reach=this.reach){
    return !!(f.hit&&this.connects(f,m,reach)||f.pulse&&connects(this,f.pulse,m))
  }
  connects(f:Frame,m:Enemy,reach=this.reach){
    return hitsSlash(f,m,reach)&&!blocked(this.court,f,m)
  }
  brand:Brand|null=null
  power=0
  guard=0
  syncBonus=0
  recovery=intermissionHeal
  potion=false
  deep=false
  skin=0
  weapon=0
  exploring=false
  mode:'ready'|'fight'|'choice'|'won'|'lost'='ready'
  hero=frame(-1.6,2.15,2.54)
  health=hpMax
  time=0
  protected stepNumber=0
  wave=0
  kills=0
  counters=0
  echoes=0
  syncs=0
  pincers=0
  executions=0
  damageDealt=0
  dashCD=0
  parryCD=0
  invulnerable=0
  chain=0
  nextCombo=0
  buffer=0
  enemies:Enemy[]=[]
  events:Event[]=[]
  arrows:Arrow[]=[]
  history:Frame[]=[]
  playback:Frame[]=[]
  echo:Frame|null=null
  echoTime=0
  twin:Frame|null=null
  private original:Frame[]=[]
  private skillUsed=false
  redrawn=false
  spent=new Set<number>()
  private rollingEdge=false
  riposte=false
  slowTicks=0
  bombs:Bomb[]=[]
  private equipped:EchoStyle
  active=new Set<number>()
  choices:number[]=[]
  interlude=0
  seed:number
  constructor(seed=0,style:EchoStyle='shift'){
    this.seed=seed
    this.equipped=isStyle(style)?style:'shift'
    this.encounter()
  }
  static practice(style:EchoStyle='shift'){
    const game=new Duel(0,style)
    game.wave=2
    game.encounter()
    return game
  }
  get dashLimit():number{return this.active.has(sigil.feather)?.52:DASH}
  get parryLimit():number{return this.active.has(sigil.watch)?.75:PARRY}
  get hasEcho(){return this.history.length>=MEMORY&&!this.echo}
  protected get keepRecording(){return this.active.has(sigil.reflux)}
  get style(){return this.equipped}
  get syncTicks(){return SYNC_TICKS[this.style]+(this.active.has(sigil.harmony)?15:0)}
  get executePercent(){return this.style==='blade'?35:25}
  get bossExecutePercent(){return this.style==='blade'?15:12}
  executable(m:Enemy){
    if(this.eclipse)return m.phase===3&&m.hp>0&&m.hp*100<=m.max*this.bossExecutePercent
    return executable(m,this.executePercent,this.bossExecutePercent)
  }
  get canSkill(){
    return this.mode==='fight' && !this.skillUsed && !!this.echo &&
      this.echoTime<this.playback.length && this.interlude===0
  }
  get canSwap(){return this.style==='shift'&&this.canSkill}
  get rewindPoint():Point|null{
    if(this.style!=='focus')return null
    // The destination stays pinned to the offered tape while live history rolls.
    if(this.canSkill)return this.playback[MEMORY/2]??null
    return this.hasEcho?this.history[MEMORY/2]:null
  }
  equip(style:EchoStyle){
    if(this.mode!=='ready'||!isStyle(style))return false
    this.equipped=style
    return true
  }
  get reach(){
    const id=this.weaponId
    const base=id&&id!=='sword'?weapons[id].combo[this.hero.combo].reach:2.2
    return base+(this.active.has(sigil.beam)?.8:0)
  }
  // Callers use the same frame coordinates, yaw, reach and arc as slash().
  // Reading the preview never advances the tape or mutates a stored pose.
  preview(){
    const path:readonly Frame[]=this.echo?this.playback:this.history
    return {path,start:this.echoTime,reach:this.reach,halfArc:SLASH_HALF_ARC}
  }
  encounter(){
    this.locomotion.reset()
    this.sparring=false
    if(this.eclipse){this.eclipse=undefined;this.onEnemyTick=undefined}
    if(this.technique){
      const {id,slot,rank}=this.technique
      interruptTechnique(this)
      this.technique=createTechnique(id,slot,rank)
    }
    if(this.astral){this.astral.effect=null;this.astral.cooldown=this.astral.pending=0}
    if(this.weaponArt){
      resetWeaponArt(this)
      this.hero.range=this.hero.arc=this.hero.contactAt=undefined
    }
    this.exploring=false
    this.crossed=false
    for(const v of this.vents)v.warm=v.cool=0
    this.brand=null
    Object.assign(this.hero,frame(-1.6,2.15,2.54))
    this.hero.invocation=undefined
    this.hero.warp=false
    this.skillUsed=this.rollingEdge=this.riposte=false
    this.spent.clear()
    if(this.active.has(sigil.vow))this.spent.add(sigil.vow)
    this.bombs=[];this.slowTicks=0;this.choices=[]
    this.twin=null;this.original=[]
    this.dashCD=this.parryCD=this.invulnerable=this.buffer=this.chain=this.nextCombo=this.interlude=0
    this.history=[]; this.echo=null; this.echoTime=0; this.playback=[]; this.arrows=[]
    this.events=[]
    this.enemies=this.wave===0?
      [enemy('warden',.1,-.55),enemy('hound',-3.8,-.65,.94),enemy('archer',3.65,-3.2,1.8)]:
      this.wave===1?
      [enemy('lancer',1.45,-1),enemy('oracle',-3.5,-3.45,1.45),enemy('hound',-4,.2,1),enemy('warden',3,-3.1)]:
      [enemy('astron',.65,-1.45,1.15)]
    for(const m of this.enemies)m.yaw=face(m,this.hero)
    this.mode='ready'
  }
  get canReroll(){return this.mode==='choice'&&!this.redrawn}
  private offer(rejected:readonly number[]=[]){
    return draft(this,this.health+this.recovery<hpMax,rejected)
  }
  reroll(){
    if(!this.canReroll)return false
    this.choices=this.offer(this.choices)
    this.redrawn=true
    return true
  }
  choose(id:number){
    if(this.mode!=='choice'||!this.choices.includes(id))return
    this.active.add(id)
    this.heal(id===sigil.vow?hpMax:this.recovery)
    this.wave++; this.encounter()
  }
  heal(points:number){this.health=Math.min(hpMax,this.health+points)}
  emit(kind:Cue,p:Point,angle=0,value=0,foe?:Species){
    const event:Event={kind,x:p.x,z:p.z,angle,value,foe}
    // The warning is removed on contact. Retain its actual clipped length
    // for the visual trace, never the mutable AI timer.
    if(kind==='cast'&&'type' in p&&'reach' in p){
      const warning=p as Warning
      event.trace={type:warning.type,reach:warning.reach}
    }
    this.events.push(event)
  }
  protected attackDamage(_m:Enemy,points:number){return points}
  private recordedPulse?:Pulse
  skillPulse(p:Pulse,onHit?:(m:Enemy,samePhase:boolean)=>void){
    // V only records its opening mark. Later pulses belong to the caster.
    if(p.key!=='V'||p.first)this.recordedPulse=shiftPulse(p,0,0)
    this.resolvePulse(p,this.hero,false,onHit)
  }
  private resolvePulse(p:Pulse,f:Frame,ghost:boolean,onHit?:(m:Enemy,samePhase:boolean)=>void){
    const round=p.shape==='circle'||p.shape==='target'
    const center=round?p.target:p.origin
    if(ghost)this.events.push({kind:'echoSkill',skillKey:p.key,skillShape:p.shape,ghost:true,angle:p.yaw,
      x:p.target.x,z:p.target.z,origin:p.origin,value:p.radius})
    const power=p.power*(ghost?replayScale[p.key]:1)
    for(const m of this.enemies){
      if(!connects(this,p,m))continue
      const yaw=p.key==='C'&&!round?p.yaw:face(center,m)
      const phase=m.phase,hp=m.hp,sync=this.syncs
      this.strike(m,{...f,...p.origin,yaw},ghost,power,ghost?.55:.88,p.key)
      if(this.syncs!==sync&&phase===m.phase)this.skillPressure(m,yaw)
      if(m.hp<hp)onHit?.(m,phase===m.phase)
    }
  }
  protected skillPressure(_m:Enemy,_yaw:number){}
  techniqueStun(m:Enemy){
    if(this.eclipse||m.kind==='astron')return
    m.warning=null;m.stun=Math.max(m.stun,.45)
  }
  wound(m:Enemy,points:number,yaw:number,impact?:Impact){
    if(m.hp<=0)return
    const hit=impact??impactAt(m,yaw,Math.min(.92,.18+points/105))
    points=Math.min(Math.round(points),m.hp)
    this.damageDealt+=points
    m.hp-=points; m.flash=.13
    m.impactYaw=yaw
    m.impactForce=hit.force
    m.impactWeapon=hit.weapon;m.impactSkill=!!hit.weaponSkill
    m.impactCombo=hit.combo;m.impactBlocked=hit.blocked
    if(this.weaponId){
      m.impactHeight=hit.contact.y
      m.impactX=hit.contact.x-m.x
      m.impactZ=hit.contact.z-m.z
      // A short flurry can refresh flash on consecutive ticks. Keep its
      // contacts distinct, without replaying one at every rendered frame.
      if(points>0&&!hit.blocked)m.impactSerial=(m.impactSerial??0)+1
    }
    this.events.push({kind:'hit',x:m.x,z:m.z,angle:yaw,value:points,foe:m.kind,...hit})
    if(!m.hp){
      clearImpulse(m)
      m.tumble=undefined
      this.kills++
      if(m.kind==='astron')this.brand=null
      m.warning=null; m.lastSlash=null
      this.events.push({kind:'drop',x:m.x,z:m.z,angle:yaw,value:0,foe:m.kind,...hit})
      if(this.active.has(sigil.ember))this.heal(12)
    }else if(this.eclipse){
      phaseEclipse(this,m)
    }else if(m.kind==='astron'){
      const next=m.hp<=m.max*.33?3:m.hp<=m.max*.68?2:1
      if(next>m.phase){
        m.phase=next
        m.stun=.85; m.warning=null; m.cooldown=.35
        m.poise=Math.max(m.poise,2.7)
        // Lock onto the position at the phase break. A second break
        // replaces the old mark instead of stacking two unavoidable hits.
        if(this.wave===2){
          const full=1.32
          this.brand={x:this.hero.x,z:this.hero.z,radius:next===2?1.72:2.12,time:full,full}
        }
        this.emit('quake',m,0,next,m.kind)
      }
    }else if(this.weaponId){
      if(hit.weapon&&points>0&&lastPulse(hit)){
        const heavy=hit.art==='smash'&&hit.held===1||
          hit.weaponSkill==='greatsword'&&hit.technique===undefined
        tumbleHit(this,m,yaw,{heavy,finish:!!hit.chained,ultimate:hit.technique===3,
          basic:!hit.weaponSkill&&(!hit.art||hit.art==='quick'),ghost:hit.ghost,blocked:hit.blocked})
      }
      hitImpulse(this,m,yaw,hit)
    }else if(!this.clash)this.move(m,yaw,displacement(m,hit))
  }
  protected strike(m:Enemy,f:Frame,ghost:boolean,damage:number,force:number,skill?:Pulse['key']){
    // Pair impacts per target, never casts. A miss or a hit on a different
    // enemy cannot consume this mark. A consumed strike cannot chain again.
    const previous=m.lastSlash
    const paired=previous && previous.ghost!==ghost &&
      this.stepNumber-previous.tick<=this.syncTicks ? previous : null
    // A replay can overlap an enemy's exact center. There is no flank in that case.
    const bearing=dist(m,f)>.001?face(m,f):null
    m.lastSlash=paired ? null : {x:f.x,z:f.z,ghost,bearing,tick:this.stepNumber,skill}
    // A V afterimage marks the enemy without causing damage or hit stop.
    if(ghost&&skill==='V'&&!paired)return
    // Count the approach at each impact. An enemy may move between the two.
    const pincer=paired && bearing!==null && paired.bearing!==null &&
      Math.cos(bearing-paired.bearing)<=-.5+1e-10
    const shield=m.kind==='warden'&&m.stun<=0&&!fallen(m)
    const frontal=bearing!==null && Math.cos(bearing-m.yaw)>.1
    const exposed=m.kind==='astron'&&m.phase>1&&m.stun>0&&(!this.clash||!this.brand)
    const sundering=f.combo===2&&this.active.has(sigil.sundering)
    const blocked=!skill&&shield&&frontal&&!ghost&&!pincer&&!sundering
    const impact=skill==='R'?impactAt(m,f.yaw,Math.min(.92,.18+damage/105),undefined,ghost):
      impactAt(m,f.yaw,blocked?.16:force,f,ghost,blocked)
    if(blocked){
      this.events.push({kind:'block',x:m.x,z:m.z,angle:m.yaw,value:0,foe:m.kind,...impact})
      damage*=.2
    }else if(!skill){
      if(shield&&(!this.clash||sundering&&!ghost)){
        m.stun=1.65
        m.warning=null
        impact.force=Math.max(.72,impact.force)
        if(!pincer)this.events.push({kind:'shatter',x:m.x,z:m.z,angle:f.yaw,value:0,foe:m.kind,...impact})
      }
      // The largest opening wins. A fractured core cannot stack multipliers.
      if(exposed)damage*=1.75
      else if(shield&&!frontal)damage*=1.5
      else if(m.fracture>0)damage*=1.2
    }
    if(paired){
      this.syncs++
      if(this.active.has(sigil.passage))this.dashCD=this.parryCD=0
      if(this.active.has(sigil.rupture))this.arm(m,.6,2.5,32)
      const brokeArmor=!!pincer&&m.poise===0
      if(pincer){
        this.pincers++
        if(this.active.has(sigil.cross))this.heal(20)
        // Repeated cross-cuts still deal their bonus, but don't chain stuns.
        if(brokeArmor){
          m.fracture=1.25
          m.poise=m.kind==='astron'?2.7:2
          m.stun=Math.max(m.stun,m.kind==='astron'?.54:.85)
          m.warning=null
        }
      }
      const finish=this.executable(m)
      if(finish)this.executions++
      impact.force=Math.max(impact.force,finish?1:pincer?.96:.73)
      damage=finish?m.hp:this.attackDamage(m,damage+(pincer?32:16)+this.syncBonus+(this.active.has(sigil.chord)?22:0))
      this.events.push({
        kind:finish?'execute':pincer?'pincer':'sync', x:m.x,z:m.z,foe:m.kind,
        angle:f.yaw,value:Math.min(m.hp,Math.round(damage)),brokeArmor,skillKey:skill??paired.skill,...impact,
        origin:{x:f.x,z:f.z},partner:{x:paired.x,z:paired.z}
      })
    }else damage=this.attackDamage(m,damage)
    this.wound(m,damage,f.yaw,impact)
  }
  // Apply gear and sigils once at blade contact, before resolving each target
  // (one swing can connect with several enemies or only break a container).
  protected swordDamage(base:number,third:boolean,ghost:boolean,twin:boolean,counter:number){
    let damage=third&&this.active.has(sigil.dawn)?base*2:base
    damage*=1+this.power
    if(this.active.has(sigil.lastHour)&&this.health<hpMax*.5)damage*=1.7
    if(this.active.has(sigil.zenith)&&this.health>=hpMax*.75)damage*=1.35
    if(ghost){
      damage*=this.active.has(sigil.binary)||this.techniques.includes(5)?1.5:.75
      if(twin)damage*=.5
      if(third&&this.active.has(sigil.crescendo))damage+=30
    }else{
      if(counter){damage+=counter;this.riposte=false}
      if(this.rollingEdge){damage+=24;this.rollingEdge=false}
    }
    return damage
  }
  // Emit from the same pose and line of sight as collision, including a
  // shifted echo. A staff shot fans out to its actual targets. On a miss it
  // stops at the first column rather than travelling through a wall.
  protected weaponTrace(f:Frame,ghost:boolean,range:number){
    const weapon=f.weapon
    if(!weapon||weapon==='sword')return
    const origin={x:f.x,z:f.z}
    if(weapon==='staff'){
      let hit=false
      for(const m of this.enemies){
        if(!m.hp||!this.connects(f,m,range))continue
        hit=true
        this.events.push({kind:'bolt',weapon,origin,ghost,combo:f.combo,x:m.x,z:m.z,angle:face(f,m),value:dist(f,m)})
      }
      if(hit)return
    }
    const value=rayLimit(this.court,f,f.yaw,range)
    this.events.push({kind:weapon==='staff'?'bolt':'weaponCut',weapon,origin,ghost,combo:f.combo,
      angle:f.yaw,value,x:f.x+Math.sin(f.yaw)*value,z:f.z+Math.cos(f.yaw)*value})
  }
  slash(f:Frame,ghost:boolean,twin=false){
    const before=this.damageDealt
    const third=f.combo===2
    const riposte=!ghost&&third&&this.riposte
    const move=f.weapon&&f.weapon!=='sword'?weapons[f.weapon].combo[f.combo]:undefined
    const range=move?f.range??move.reach+(this.active.has(sigil.beam)?.8:0):this.reach
    const arc=move?move.arc/2:SLASH_HALF_ARC
    if(move&&!ghost){f.range=range;f.arc=arc}
    const damage=this.swordDamage(move?.damage??(third?43:f.combo===1?27:24),third,ghost,twin,riposte?32:0)
    const force=swordForce(f.combo,ghost,twin,riposte)
    this.events.push({kind:ghost?(twin?'twin':'blue'):(riposte?'riposte':'blade'),x:f.x,z:f.z,
      angle:f.yaw,value:range,ghost,combo:f.combo,force})
    if(move)this.weaponTrace(f,ghost,range)
    this.field?.strike(f,range,arc,this.court)
    for(const m of this.enemies){
      if(!m.hp||!this.connects(f,m,range))continue
      this.strike(m,f,ghost,damage,force)
      if(!ghost&&third&&this.active.has(sigil.harvest))this.heal(6)
    }
    if(!ghost&&this.technique&&this.damageDealt>before)comboContact(this.technique,f)
  }
  slow(seconds:number){
    const ticks=Math.round(seconds*HZ)
    if(ticks<=this.slowTicks)return
    this.slowTicks=ticks
    this.emit('slow',this.hero,0,seconds)
  }
  protected arm(p:Point,seconds:number,radius:number,damage:number){
    const full=Math.round(seconds*HZ)
    this.bombs.push({x:p.x,z:p.z,full,left:full,radius,damage})
  }
  private pulse(p:Point,radius:number,damage:number,kind:'detonate'|'cleave'='detonate'){
    this.emit(kind,p,this.hero.yaw,radius)
    for(const m of this.enemies){
      if(m.hp>0&&dist(p,m)<=radius&&!blocked(this.court,p,m))this.wound(m,this.attackDamage(m,damage),face(p,m))
    }
  }
  private advanceBombs(){
    if(!this.bombs.length)return
    this.bombs=this.bombs.filter(b=>{
      if(--b.left>0)return true
      this.pulse(b,b.radius,b.damage)
      return false
    })
  }
  incoming(m:Enemy,eruption?:Brand){
    const h=this.hero
    if(this.invulnerable>0||this.health<=0||m.hp<=0)return
    if(!eruption&&h.pose==='guard'&&h.age<(this.active.has(sigil.resolve)?.42:.32)){
      this.counters++; this.invulnerable=.52
      if(this.technique)this.technique.energy=Math.min(100,this.technique.energy+12)
      m.stun=m.kind==='astron'?1:1.85; m.warning=null
      const angle=face(h,m)
      this.events.push({kind:'counter',x:h.x,z:h.z,angle,value:0,foe:m.kind,force:.92,
        contact:{x:h.x+.62*Math.sin(angle),y:1.22,z:h.z+.62*Math.cos(angle)}})
      this.wound(m,this.active.has(sigil.tempered)?92:52,angle,impactAt(m,angle,.92))
      if(this.style==='blade')this.riposte=true
      if(this.active.has(sigil.rebound))this.dashCD=0
      if(this.active.has(sigil.stillness))this.slow(1)
      if(this.active.has(sigil.mirror))this.heal(16)
      if(this.active.has(sigil.corona))for(const foe of this.enemies)if(dist(h,foe)<=3.8)this.wound(foe,60,face(h,foe))
      return
    }
    this.invulnerable=.57
    if(this.active.has(sigil.shelter)&&!this.spent.has(sigil.shelter)){
      this.spent.add(sigil.shelter)
      this.emit('shelter',h,h.yaw)
      return
    }
    const scale=(1-this.guard)*(this.active.has(sigil.night)?.7:1)*(this.echo&&this.active.has(sigil.eclipse)?.5:1)
    let damage=Math.min(this.health,Math.round(m.power*scale*(eruption?.67:1)))
    if(damage>=this.health&&this.active.has(sigil.rebirth)&&!this.spent.has(sigil.rebirth)){
      damage=this.health-1
      this.spent.add(sigil.rebirth)
      this.invulnerable=2
      this.emit('rebirth',h,h.yaw)
    }
    if(!damage)return
    this.health-=damage
    if(this.technique)interruptTechnique(this)
    if(this.weaponArt)interruptWeaponArt(this)
    const yaw=eruption&&dist(eruption,h)>.01?face(eruption,h):face(m,h)
    this.emit('damage',h,yaw,damage,m.kind)
    if(this.active.has(sigil.frost))this.slow(1.5)
    this.move(h,yaw,.22)
    if(this.health===0&&this.potion){
      this.potion=false
      this.heal(45)
      this.invulnerable=1.25
      this.emit('potion',h,0,45)
    }
    if(this.health===0)this.mode='lost'
  }
  protected rollEffects(){
    if(this.active.has(sigil.mine))this.arm(this.hero,.8,2,24)
    if(this.active.has(sigil.comet))this.rollingEdge=true
  }
  control(keys:Input){
    const h=this.hero
    h.hit=false;h.warp=false
    h.age+=STEP
    this.invulnerable=tick(this.invulnerable); this.dashCD=tick(this.dashCD)
    this.parryCD=tick(this.parryCD); this.chain=tick(this.chain); this.buffer=tick(this.buffer)
    const running=Math.hypot(keys.x,keys.z)>.06, yaw=Math.atan2(keys.x,keys.z)
    const nearest=this.enemies.filter(m=>m.hp>0&&!blocked(this.court,h,m)).sort((a,b)=>dist(h,a)-dist(h,b))[0]
    if(keys.attack)this.buffer=.16
    if(keys.dash&&!this.dashCD&&h.pose!=='roll'){
      this.dashCD=this.dashLimit; this.invulnerable=Math.max(.39,this.invulnerable); h.yaw=running?yaw:h.yaw
      this.rollEffects()
      pose(h,'roll',rollSeconds); this.emit('dash',h,h.yaw)
    }else if(keys.parry&&!this.parryCD&&h.pose!=='roll'){
      this.parryCD=this.parryLimit
      if(nearest)h.yaw=face(h,nearest)
      pose(h,'guard',guardSeconds)
    }
    const weapon=h.weapon&&h.weapon!=='sword'?weapons[h.weapon]:undefined
    if(h.duration&&h.age>=h.duration-(weapon?1e-9:0))pose(h,'idle')
    if(!h.duration&&this.buffer>0){
      h.combo=this.riposte?2:this.chain>0?this.nextCombo:0
      this.buffer=0
      this.nextCombo=(h.combo+1)%3; this.chain=1.01
      const move=weapon?.combo[h.combo]
      if(nearest&&dist(h,nearest)<(move?Math.max(4.1,this.reach+nearest.radius):4.1))h.yaw=face(h,nearest)
      else if(running)h.yaw=yaw
      pose(h,'swing',move?move.ticks*STEP:swingSeconds[h.combo])
      if(move){h.contactAt=move.hit*STEP;h.range=this.reach;h.arc=move.arc/2}
    }
    if(h.pose==='roll')this.move(h,h.yaw,STEP*10*(1-.72*h.age/h.duration))
    else if(h.pose==='swing'){
      const move=weapon?.combo[h.combo]
      const impact=move?move.hit*STEP-1e-9:impactSeconds[h.combo]
      if(h.age<impact&&nearest&&dist(h,nearest)>1.12)this.move(h,h.yaw,move?move.lunge/move.hit:STEP*1.7)
      if(h.age>=impact&&h.age-STEP<impact)h.hit=true
      if(running)this.move(h,yaw,STEP*1.25)
    }else if(h.pose!=='guard'&&this.weaponId){
      this.steer(keys,running,this.active.has(sigil.chase)?6.55:5.05)
    }else if(h.pose!=='guard'){
      pose(h,running?'run':'idle')
      if(running){
        h.yaw=yaw;this.move(h,yaw,STEP*(this.active.has(sigil.chase)?6.55:5.05))
        if(Math.floor(h.age*5)!==Math.floor((h.age-STEP)*5))this.emit('splash',h)
      }
    }
  }
  private useSkill(){
    if(!this.canSkill)return
    const h=this.hero
    if(this.style==='shift')this.swap()
    else if(this.style==='blade')this.pulse(h,3.5,70,'cleave')
    else{
      const destination=this.rewindPoint
      if(!destination)return
      const origin={x:h.x,z:h.z}
      this.arm(origin,.8,3,64)
      h.x=destination.x;h.z=destination.z;h.warp=true
      confine(this.court,h)
      this.events.push({kind:'rewind',x:h.x,z:h.z,origin,angle:face(origin,h),value:dist(origin,h)})
    }
    this.skillUsed=true
    if(this.active.has(sigil.aurora))this.heal(25)
    if(this.active.has(sigil.veil))this.invulnerable=Math.max(this.invulnerable,.65)
    if(this.active.has(sigil.aftershock))this.arm(h,1.2,3,52)
  }
  private swap(){
    const h=this.hero, partner=this.echo
    if(!partner||!this.canSwap)return
    const origin={x:h.x,z:h.z}
    const dx=h.x-partner.x,dz=h.z-partner.z
    // Exchange positions, not poses or timers. Continue the same recording
    // relative to the new origin. Use the original delta even after clipping a
    // frame against the wall so the remaining path doesn't drift.
    h.x=partner.x; h.z=partner.z; h.warp=true
    confine(this.court,h)
    // Keep the untouched recording for the second actor. Only the primary
    // playback receives new frames. History and its hit timestamps stay intact.
    this.original=this.playback.slice()
    for(let i=this.echoTime;i<this.playback.length;i++){
      const f=this.playback[i]
      const shifted={...f,x:f.x+dx,z:f.z+dz}
      if(i===this.echoTime)shifted.warp=true
      confine(this.court,shifted)
      if(f.pulse)shifted.pulse=shiftPulse(f.pulse,shifted.x-f.x,shifted.z-f.z)
      this.playback[i]=shifted
    }
    this.invulnerable=Math.max(this.invulnerable,.2)
    this.events.push({kind:'swap',x:h.x,z:h.z,origin,angle:face(origin,h),value:dist(origin,h)})
  }
  private remember(activate:boolean){
    if(activate&&this.hasEcho){
      this.playback=this.history.slice()
      this.skillUsed=false
      this.echoTime=0; this.echoes++
      this.emit('echo',this.playback[0])
      if(this.active.has(sigil.fountain))this.heal(18)
      if(this.active.has(sigil.wake))this.arm(this.playback[0],1,4,70)
      const duration=(this.style==='focus'?2:0)+(this.active.has(sigil.winter)?1.5:0)
      if(duration)this.slow(duration)
    }
    if(this.playback.length){
      this.twin=this.original[this.echoTime]??null
      const f=this.playback[this.echoTime++]
      this.echo=f
      if(f.hit)this.slash(f,true)
      // The extra F twin only repeats melee. It cannot duplicate area effects.
      if(f.pulse)this.resolvePulse(f.pulse,f,true)
      if(this.twin?.hit)this.slash(this.twin,true,true)
      if(this.echoTime>=this.playback.length){
        if(this.active.has(sigil.finale))this.pulse(f,3,54)
        if(!this.keepRecording)this.history=[]
      }
    }
    const sample={...this.hero}
    if(this.recordedPulse)sample.pulse=this.recordedPulse
    this.history.push(sample)
    if(this.history.length>MEMORY)this.history.shift()
  }
  warn(m:Enemy){
    m.warning=warningFor(m,this.hero)
    const w=m.warning
    if(w.type==='arrow'||w.type==='line')w.reach=rayLimit(this.court,w,w.yaw,w.reach)
    m.moves++
    pose(m,m.warning.type==='arrow'||m.kind==='oracle'?'cast':'guard',m.warning.full)
  }
  advance(m:Enemy,dt=STEP){
    if(m.hp<=0){m.dead+=STEP;return}
    if(this.weaponId&&!this.clash)advanceImpulse(this,m,dt)
    m.flash=tick(m.flash); m.age+=dt
    m.fracture=tick(m.fracture);m.poise=tick(m.poise)
    if(m.lastSlash && this.stepNumber-m.lastSlash.tick>this.syncTicks)m.lastSlash=null
    if(m.tumble){
      const falling=m.tumble.phase==='air'
      if(stepTumble(m,dt)){
        if(falling&&m.tumble.phase==='down'){
          this.events.push({kind:'land',x:m.x,z:m.z,angle:m.tumble.angle,foe:m.kind,
            value:0,force:Math.min(1,Math.sqrt(m.tumble.maxHeight/1.47)*(m.kind==='hound'?.66:1))})
        }
        return
      }
    }
    if(m.stun>0){m.stun=tick(m.stun,dt);pose(m,'stagger');return}
    if(this.eclipse){advanceEclipse(this,m,dt);return}
    this.advanceActive(m,dt)
  }
  protected advanceActive(m:Enemy,dt:number){
    m.cooldown=tick(m.cooldown,dt)
    const w=m.warning
    if(w){
      w.time=tick(w.time,dt)
      if(w.time>0)return
      m.warning=null
      m.cooldown=m.kind==='astron'?1.23-.24*m.phase:m.kind==='hound'?1.85:m.kind==='archer'?2.35:1.53
      pose(m,'strike',strikeSeconds)
      if(w.type==='arrow'){
        this.emit('arrow',w,w.yaw,w.reach,m.kind)
        this.arrows.push({x:w.x,z:w.z,yaw:w.yaw,remaining:w.reach,owner:m})
      }else{
        this.emit(w.type==='circle'?'stomp':'cast',w,w.yaw,w.radius,m.kind)
        if(danger(w,this.hero)&&!blocked(this.court,w,this.hero))this.incoming(m)
      }
      return
    }
    if(m.pose==='strike'&&m.age<m.duration)return
    const d=dist(m,this.hero),way=route(this.court,m,this.hero,m.radius)
    const around=blocked(this.court,m,this.hero)
    // Clear sight permits a thrust or a shot even when the attacker's body
    // must take a detour. Never aim at the detour waypoint.
    const a=face(m,around?way:this.hero)
    // A shield turns slowly enough to let the player roll past its flank.
    const turn=m.kind==='warden'?1.65:5
    m.yaw+=clamp(Math.atan2(Math.sin(a-m.yaw),Math.cos(a-m.yaw)),turn*dt)
    if(!around&&!m.cooldown&&d<m.distance&&Math.cos(a-m.yaw)>.91){this.warn(m);return}
    const ranged=m.kind==='archer'||m.kind==='oracle'
    const speed=around||d>m.distance*.73?m.speed:ranged&&d<3.25?-m.speed:0
    if(speed)this.move(m,speed>0?face(m,way):a,speed*dt)
    pose(m,speed?'run':'idle')
  }
  separate(){
    const alive=this.enemies.filter(e=>e.hp>0)
    const crossing=this.hero.pose==='roll'||this.weaponArt&&thrusting(this)||this.technique&&dashingTechnique(this)
    for(const [i,m] of alive.entries()){
      const separate=(other:Point,r:number)=>{
        const delta=r-dist(m,other)
        if(delta<=0)return
        const yaw=face(m,other)
        if(!m.warning)this.move(m,yaw,-delta*.5)
        if(other===this.hero||!(other as Enemy).warning)this.move(other,yaw,delta*(m.warning?1:.5))
      }
      if(!crossing){
        if(this.court?.slideContact)slideContact(this.court,this.hero,m,m.radius+.39,!!m.warning)
        else separate(this.hero,m.radius+.39)
      }
      for(let j=0;j<i;j++)separate(alive[j],alive[j].radius+m.radius)
    }
  }
  protected clearedRoom(){
    this.exploring=false
    if((this.eclipse||this.sparring)&&!this.field){this.mode='won';return}
    if(this.wave===2||this.field&&this.field.kind!=='chapel'&&this.field.kind!=='tower')this.mode='won'
    else{
      this.mode='choice'
      this.choices=this.offer()
    }
  }
  leaveRoom(){
    if(!this.exploring||this.mode!=='fight')return false
    this.clearedRoom()
    return true
  }
  private crossDeck(){
    const h=this.hero
    if(h.pose!=='roll'||!h.age)this.crossed=false
    if(this.eclipse||this.crossed||h.pose!=='roll'||this.wave!==1||!this.court)return
    const ends=this.court.pads
    for(let i=0;i<ends.length;i++){
      if(dist(h,ends[i])>ends[i].r)continue
      this.crossed=true
      const origin={x:h.x,z:h.z},exit=ends[1-i]
      h.x=exit.x;h.z=exit.z;h.warp=true
      this.events.push({kind:'swap',terrain:'gate',origin,x:h.x,z:h.z,angle:face(origin,h),value:dist(origin,h)})
      return
    }
  }
  protected ventHit(m:Enemy,p:Point){
    m.warning=null;m.armored=false
    m.stun=Math.max(m.stun,1.2)
    m.fracture=Math.max(m.fracture,1.35)
    this.wound(m,88,face(p,m))
  }
  private heatFloor(dt:number){
    const boss=this.enemies[0],court=this.court
    if(this.eclipse||this.wave!==2||!court||!boss?.hp||!this.health)return
    for(let i=0;i<court.pads.length;i++){
      const p=court.pads[i],v=this.vents[i]
      if(v.cool){v.cool=tick(v.cool,dt);continue}
      const heroOn=dist(p,this.hero)<=p.r,bossOn=dist(p,boss)<=p.r
      if(!v.warm){
        if(heroOn||bossOn)v.warm=1.15
        continue
      }
      v.warm=tick(v.warm,dt)
      if(v.warm)continue
      v.cool=4
      this.events.push({kind:'stomp',x:p.x,z:p.z,angle:0,value:p.r,terrain:'vent'})
      if(heroOn)this.incoming(boss,{x:p.x,z:p.z,radius:p.r,full:1.15,time:0})
      if(bossOn&&this.health)this.ventHit(boss,p)
      if(!this.health||!boss.hp)return
    }
  }
  // A short input buffer lets R follow a combo without eating a roll, parry
  // or charged hit. A casting frame never sets hit on the echo's sword tape.
  private invoke(keys:Input){
    const state=this.astral
    if(!state)return false
    const h=this.hero
    if(state.cooldown>0)state.cooldown--
    if(state.effect&&++state.effect.tick>=88)state.effect=null
    if(this.interlude||this.exploring)state.pending=0
    else if(keys.astral&&!state.cooldown)state.pending=32
    if(this.exploring){state.effect=null;return false}
    if(state.pending){
      state.pending--
      if(!keys.parry&&!keys.dash&&!keys.heavy&&!keys.swap&&
        (h.pose==='run'||h.pose==='idle'||h.pose==='swing'&&h.art!=='charge'&&h.age>(h.contactAt??impactSeconds[h.combo])+.045)){
        const nearest=this.astralTarget
        if(this.style==='shift'&&!nearest){state.pending=0;return false}
        const at=this.style==='shift'&&nearest?nearest:h
        if(nearest)h.yaw=face(h,nearest)
        state.effect={style:this.style,tick:0,x:at.x,z:at.z,yaw:h.yaw,origin:{x:h.x,z:h.z}}
        state.cooldown=arts[this.style].cd*HZ
        state.pending=this.buffer=this.chain=this.nextCombo=0
        this.cancelCharge()
        h.art=h.range=h.arc=h.held=h.empowered=h.contactAt=undefined
        pose(h,'cast',castTicks*STEP)
        h.invocation=this.style
        this.invulnerable=Math.max(this.invulnerable,.36)
        this.events.push({kind:'windup',invocation:this.style,x:h.x,z:h.z,angle:h.yaw,value:0})
      }
    }
    const e=state.effect
    if(!e)return false
    if(pulseTick(e.style,e.tick)){
      const {damage,radius}=arts[e.style]
      if(e.tick===contactTick){
        if(e.style==='focus'){this.slow(2.5);this.heal(12)}
        else this.emit(e.style==='blade'?'riposte':'blue',e,e.yaw)
      }
      this.skillPulse({key:'R',origin:e.origin,target:e,yaw:e.yaw,shape:'circle',
        radius,reach:0,power:damage*(1+this.power),first:e.tick===contactTick})
    }
    if(e.tick>=castTicks){
      if(h.pose==='cast')pose(h,'idle')
      h.invocation=undefined
      return false
    }
    h.age=e.tick*STEP;h.hit=false;h.warp=false
    this.invulnerable=tick(this.invulnerable)
    this.dashCD=tick(this.dashCD);this.parryCD=tick(this.parryCD)
    return true
  }
  step(keys:Input){
    if(this.mode==='ready'&&(keys.x||keys.z||keys.attack||keys.dash||keys.parry||(this.clash&&keys.heavy)||
      (keys.astral&&this.astral)||(keys.weaponSkill&&this.weaponArt)||
      (keys.technique&&techniqueReady(this))||(keys.ultimate&&techniqueReady(this,true))))this.mode='fight'
    if(this.mode!=='fight')return
    this.recordedPulse=undefined
    this.time=++this.stepNumber/HZ
    const mark=this.brand
    // Only pre-existing bombs count down. A bomb planted on this step has
    // its entire fuse left, including when the replay ends on the same tick.
    this.advanceBombs()
    // Resolve an F + J chord as one gesture. Prime the new swing before
    // control selects a clip, but move the hero before contact as usual.
    const usingTechnique=this.technique&&advanceTechnique(this,keys)
    const intent=this.technique?.pending&&(keys.weaponSkill||keys.astral)?{...keys,weaponSkill:false,astral:false}:keys
    const usingWeapon=!usingTechnique&&this.weaponArt&&advanceWeaponArt(this,intent,STEP)
    const casting=usingTechnique||usingWeapon||this.invoke(intent.weaponSkill&&this.weaponArt?.pending?{...intent,astral:false}:intent)
    if(!casting&&keys.swap&&this.canSkill&&this.active.has(sigil.falcon))this.riposte=true
    if(!casting)this.control(keys)
    this.crossDeck()
    if(keys.swap&&!casting)this.useSkill()
    if(this.weaponId&&(this.hero.warp||(this.hero.pose!=='run'&&this.hero.pose!=='idle')))this.locomotion.reset()
    this.separate()
    // Apply and record a swing at the identical world position, including any
    // movement, separation or time swap on the impact tick.
    if(this.hero.hit)this.slash(this.hero,false)
    this.remember(keys.echo)
    if(this.field){
      this.field.tick(this.hero,this.echo,this.twin)
      for(const e of this.field.events)this.emit(e.kind,e)
      this.field.events.length=0
    }
    // One enemy clock per tick so a mid-tick parry cannot depend on foe order.
    // The hero, replay, fuses and resonance windows stay on the 60 Hz clock.
    const enemyStep=this.slowTicks>0?STEP*.5:STEP
    if(this.slowTicks>0)this.slowTicks--
    this.heatFloor(enemyStep)
    for(const m of this.enemies)this.advance(m,enemyStep)
    this.onEnemyTick?.(enemyStep)
    if(mark&&mark===this.brand){
      mark.time=tick(mark.time,enemyStep)
      if(!mark.time){
        this.brand=null
        this.emit('stomp',mark,0,mark.radius,'astron')
        if(dist(mark,this.hero)<=mark.radius)this.incoming(this.enemies[0],mark)
      }
    }
    this.arrows=this.arrows.filter(a=>{
      if(rayLimit(this.court,a,a.yaw,enemyStep*7.9)<enemyStep*7.9)return false
      a.x+=Math.sin(a.yaw)*enemyStep*7.9; a.z+=Math.cos(a.yaw)*enemyStep*7.9; a.remaining-=enemyStep*7.9
      if(!a.owner.hp||a.remaining<=0)return false
      if(dist(a,this.hero)>.47)return true
      this.incoming(a.owner)
      return false
    })
    // A final replay strike and any incoming damage share the same tick.
    // Keep the echo alive for Eclipse through both enemy and projectile hits.
    if(this.echo&&this.echoTime===this.playback.length){
      this.playback=[];this.echo=null;this.echoTime=0
      this.original=[];this.twin=null
    }
    const cleared=this.field?.kind==='puzzle'?this.field.cleared:this.enemies.every(m=>!m.hp)
    if(this.health&&cleared&&!this.exploring){
      this.interlude+=STEP
      if(this.interlude>.82){
        // Leave the room open for optional exploration until the player
        // chooses to move on. No live enemy can attack during this time.
        if(this.field?.containers.length&&!this.field.chest)this.exploring=true
        else this.clearedRoom()
      }
    }
  }
}
