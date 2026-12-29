import {Duel,enemy,face,hpMax,intermissionHeal,isStyle,relics,type EchoStyle} from './combat.ts'
import {Field,type FieldKind} from './field.ts'
import {courts} from './courts.ts'
import {bonuses,emptyReward,freshProfile,grant,readProfile,type Profile,type Reward} from './progression.ts'
import {draft,sigil} from './sigils.ts'
import {armCampaign,campaignDuel} from './clash.ts'
import {boosts,canEnter,cleared,enter,freshExtra,prepare,readExtra,settle} from './campaign.ts'
import type {Extra,Trail} from './expansion.ts'

export type Step=FieldKind|'choice1'|'choice2'|'fork1'|'fork2'|'event'|'won'|'lost'|'retreat'
export type Run={
  seed:number;deep:boolean;step:Step;route:string[];hp:number;potion:boolean
  active:number[];choices:number[];redrawn:boolean;reward:Reward
  seconds:number;counters:number;pincers:number;executions:number;echoes:number
}
export type Save={profile:Profile;style:EchoStyle;run:Run|null;extra?:Extra}
export const freshSave=():Save=>({profile:freshProfile(),style:'shift',run:null})
export const freshV11=():Save=>({...freshSave(),extra:freshExtra()})
export const rooms={
  chapel:'淹水禮拜堂',skirmish:'沉沒迴廊',event:'神秘事件',tower:'失落鐘樓',
  elite:'精英討伐',puzzle:'雙星機關',forge:'深淵鑄爐',choice1:'第一枚星印',choice2:'第二枚星印',
  fork1:'迴廊岔路',fork2:'鐘樓岔路',won:'鑄王已倒下',lost:'星火熄滅',retreat:'撤回聖所',
} as const
export const isEnd=(step:Step)=>step==='won'||step==='lost'||step==='retreat'
export const isRoom=(step:Step):step is FieldKind=>
  step==='chapel'||step==='tower'||step==='skirmish'||step==='elite'||step==='puzzle'||step==='forge'

function check(condition:unknown):asserts condition{
  if(!condition)throw new Error('地城進度不一致，無法執行這個操作。')
}
function runOf(s:Save){
  check(s.run)
  return s.run
}
export function begin(s:Save,deep:boolean,seed:number,trail:Trail='standard',now=Date.now()){
  check(!s.run&&(!deep||s.profile.wins>0&&trail==='standard')&&canEnter(s,trail))
  const potion=s.profile.potions>0
  if(potion)s.profile.potions--
  s.run={seed:seed>>>0,deep,step:'chapel',route:[],hp:hpMax,potion,active:[],choices:[],redrawn:false,
    reward:emptyReward(),seconds:0,counters:0,pincers:0,executions:0,echoes:0}
  if(s.extra)enter(s,trail,now)
}

// A checkpoint is always a fresh room or a pending decision. Avoid trying
// to serialize animation state, colliders or a partially played recording.
export function makeDuel(s:Save){
  const r=runOf(s),room=r.step
  check(isRoom(room))
  const breaking=s.extra?.combat==='break'&&room!=='puzzle'
  const g=breaking?campaignDuel(r.seed,s.style):new Duel(r.seed,s.style)
  g.wave=room==='forge'?2:room==='chapel'||room==='skirmish'?0:1
  g.active=new Set(r.active)
  g.encounter()
  g.health=r.hp;g.potion=r.potion;g.deep=r.deep;g.redrawn=r.redrawn
  g.skin=s.profile.skin;g.weapon=s.profile.weapon
  const b=bonuses(s.profile),extra=boosts(s)
  g.power=b.power+extra.power;g.guard=b.guard+extra.guard
  g.syncBonus=b.sync+extra.sync;g.recovery+=b.heal+extra.heal
  g.field=new Field(room,r.seed,courts[g.wave])
  // The ember gate changes each formation. Keep one actor of each kind
  // per room so a rig is never shared by two living enemies.
  if(room==='chapel'&&r.deep){
    g.enemies=[enemy('warden',-.45,-.28),enemy('hound',-4.1,.15,.86),enemy('oracle',3.4,-3.45,1.7)]
  }else if(room==='skirmish'&&r.deep){
    g.enemies=[enemy('warden',1.6,-.9),enemy('archer',-3.25,-6.1,1.5),enemy('hound',-3.7,.22,1)]
  }else if(room==='skirmish'){
    g.enemies=[enemy('lancer',.6,-1),enemy('archer',-3.35,-5.95,1.6),enemy('hound',3.2,.2,1)]
  }else if(room==='tower'&&r.deep){
    g.enemies=[enemy('lancer',.86,-1),enemy('archer',-7.45,-4.55,1.42),enemy('hound',-4,.15,1),enemy('warden',3,-3.35)]
  }else if(room==='elite'){
    const champion=enemy('warden',0,-.7)
    champion.elite=true
    champion.hp=champion.max=310
    champion.power=24;champion.speed=1.5;champion.wind=.8
    g.enemies=r.deep?[champion,enemy('archer',7.45,-3.65,1.5),enemy('lancer',-3.6,-1.3,1.1)]:
      [champion,enemy('oracle',-7.65,-4.55,1.5),enemy('lancer',3.2,-1.6,1.1)]
  }else if(room==='puzzle'){
    g.enemies=[]
    if(r.deep){
      g.field.plates[0].z=-1.6
      g.field.plates[1].z=2.2
    }
  }else if(room==='forge'&&r.deep){
    g.enemies[0].moves=1 // Open with the circular slam instead of the sweep.
  }
  for(const m of g.enemies){
    m.yaw=face(m,g.hero)
    if(r.deep){
      m.hp=m.max=Math.round(m.hp*1.42)
      m.power=Math.round(m.power*1.28)
      m.wind*=.9
    }
  }
  if(s.extra)prepare(s,g)
  if(breaking)armCampaign(g)
  return g
}
export function finishRoom(s:Save,g:Duel){
  applyResult(s,g)
  if(s.extra)cleared(s,g)
}
function applyResult(s:Save,g:Duel){
  const r=runOf(s),room=r.step
  check(isRoom(room)&&g.field&&g.field.kind===room&&g.seed===r.seed)
  const choice=room==='chapel'||room==='tower'
  check(g.mode==='lost'||g.mode===(choice?'choice':'won'))
  const loot=r.reward
  r.hp=g.health;r.potion=g.potion;s.style=g.style
  r.seconds+=g.time;r.counters+=g.counters;r.pincers+=g.pincers
  r.executions+=g.executions;r.echoes+=g.echoes
  loot.kills+=g.kills;loot.syncs+=g.syncs
  loot.gold+=g.kills*(r.deep?8:5)
  if(g.field.chest){loot.chests++;loot.gold+=20;loot.shards++}
  if(g.mode==='lost'){r.step='lost';return}
  r.route.push(room)
  if(choice){
    r.step=room==='chapel'?'choice1':'choice2'
    r.choices=[...g.choices]
  }else if(room==='forge'){
    loot.wins=1;loot.deepWins=Number(r.deep)
    loot.gold+=r.deep?90:45;loot.shards+=r.deep?8:4
    r.step='won'
  }else{
    if(room==='elite'){loot.elites++;loot.gold+=25;loot.shards+=3}
    if(room==='puzzle'){loot.puzzles++;loot.shards+=3}
    if(room==='skirmish'){loot.gold+=10;loot.shards+=2}
    r.hp=Math.min(hpMax,r.hp+15)
    r.step=room==='skirmish'?'tower':'forge'
  }
}
export function recovery(s:Save){
  return intermissionHeal+bonuses(s.profile).heal+boosts(s).heal
}
function offer(s:Save,rejected:number[]=[]){
  const r=runOf(s)
  return draft({style:s.style,seed:r.seed,wave:r.step==='choice1'?0:1,active:new Set(r.active)},
    r.hp+recovery(s)<hpMax,rejected)
}
export function redraw(s:Save){
  const r=runOf(s)
  check((r.step==='choice1'||r.step==='choice2')&&!r.redrawn)
  r.choices=offer(s,r.choices);r.redrawn=true
}
export function chooseSigil(s:Save,id:number){
  const r=runOf(s)
  check((r.step==='choice1'||r.step==='choice2')&&r.choices.includes(id)&&!r.active.includes(id))
  r.active.push(id);r.choices=[]
  r.hp=id===sigil.vow?hpMax:Math.min(hpMax,r.hp+recovery(s))
  const first=r.step==='choice1'
  r.step=s.extra?.trail==='eclipse'?(first?'skirmish':'elite'):(first?'fork1':'fork2')
}
export function eventFor(r:Run){
  const table=[
    {title:'倒流泉',description:'石縫裡的水正往上流。把劍浸入泉眼，還是接住水中浮起的星砂？',choices:[
      {title:'汲取泉水',detail:'回復至滿血',heal:hpMax},
      {title:'濾出星砂',detail:'取得 3 星砂',shards:3},
    ]},
    {title:'星棺的呢喃',description:'棺蓋後傳出熟悉的聲音。那是四秒後的你，正警告你別碰封印。',choices:[
      {title:'繞過石棺',detail:'回復 20 點生命，取得 15 金幣',heal:20,gold:15},
      {title:'以血開棺',detail:'失去 24 點生命，取得 50 金幣與 4 星砂',heal:-24,gold:50,shards:4,disabled:r.hp<=24},
    ]},
    {title:'無燈商隊',description:'商隊在暗處等待鐘響。你可以替他們引路，也可以買下手上最後一盞燈。',choices:[
      {title:'護送商隊',detail:'取得 35 金幣',gold:35},
      {title:'買下星燈',detail:'支付本局 15 金幣，回復 45 點生命並取得 2 星砂',gold:-15,heal:45,shards:2,disabled:r.reward.gold<15},
    ]},
    {title:'折斷的時針',description:'一枚斷針插進齒輪。每當你觸碰它，迴廊就會短暫回到鐘樓尚未沉沒的時候。',choices:[
      {title:'熔解指針',detail:'取得 25 金幣與 2 星砂',gold:25,shards:2},
      {title:'重啟鐘盤',detail:r.redrawn?'回復 30 點生命並取回重抽機會':'回復 30 點生命並取得 1 星砂',heal:30,restore:true,shards:r.redrawn?0:1},
    ]},
  ]
  return table[r.seed%table.length]
}
export function decide(s:Save,index:number){
  const r=runOf(s)
  check(index===0||index===1)
  if(r.step==='fork1'){r.step=index===0?'skirmish':'event';return}
  if(r.step==='fork2'){r.step=index===0?'elite':'puzzle';return}
  check(r.step==='event')
  const c:{disabled?:boolean;gold?:number;shards?:number;heal?:number;restore?:boolean}=eventFor(r).choices[index]
  check(!c.disabled)
  r.reward.gold+=c.gold??0
  r.reward.shards+=c.shards??0
  r.hp=Math.min(hpMax,r.hp+(c.heal??0))
  if(c.restore)r.redrawn=false
  r.route.push('event');r.step='tower'
}
export function retreat(s:Save){
  const r=runOf(s)
  check(!isEnd(r.step));r.step='retreat';r.choices=[]
}
// In the search phase the fight is already won. Leaving via Pause has
// the same rewards as leaving via Q. A live fight still restarts at entry.
export function returnToTown(s:Save,g:Duel){
  const r=runOf(s)
  check(g.seed===r.seed&&g.field&&(g.field.kind===r.step||
    g.mode==='choice'&&(r.step==='choice1'||r.step==='choice2')))
  s.style=g.style
  if(g.exploring&&g.leaveRoom())finishRoom(s,g)
}
export function bank(s:Save,now=Date.now()){
  const r=runOf(s)
  check(isEnd(r.step))
  grant(s.profile,r.reward)
  if(r.potion)s.profile.potions++
  const messages=s.extra?settle(s,now):[]
  s.run=null
  return messages
}

const integer=(n:number,limit=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=limit
function validRoute(r:Run){
  const slots=[['chapel'],['skirmish','event'],['tower'],['elite','puzzle'],['forge']]
  const positions:Record<Step,number>={
    chapel:0,choice1:1,fork1:1,event:1,skirmish:1,tower:2,choice2:3,fork2:3,
    elite:3,puzzle:3,forge:4,won:5,lost:-1,retreat:-1,
  }
  check(Array.isArray(r.route)&&r.route.length<=5&&r.route.every((v,i)=>slots[i].includes(v)))
  check(positions[r.step]===r.route.length||positions[r.step]===-1&&r.route.length<5)
}
export function readSave(raw:unknown):Save{
  const s=raw as Save
  check(s&&typeof s==='object'&&isStyle(s.style)&&Object.hasOwn(s,'run'))
  const profile=readProfile(s.profile)
  const r=s.run
  const checked:Save={profile,style:s.style,run:r}
  if(Object.hasOwn(s,'extra')){
    checked.extra=readExtra(s.extra)
    if(checked.extra.trail!=='standard')check(r&&!r.deep&&canEnter(checked,checked.extra.trail))
  }
  if(r===null)return checked
  check(r&&typeof r==='object'&&typeof r.step==='string'&&Object.hasOwn(rooms,r.step))
  validRoute(r)
  if(checked.extra?.trail==='eclipse'){
    check(!['fork1','fork2','event','puzzle'].includes(r.step))
    check(!r.route.includes('event')&&!r.route.includes('puzzle'))
  }
  check(integer(r.seed,0xffffffff)&&typeof r.deep==='boolean'&&(!r.deep||profile.wins>0))
  check(typeof r.potion==='boolean'&&(!r.potion||profile.potions<9)&&typeof r.redrawn==='boolean')
  check(integer(r.hp,hpMax)&&(r.hp===0)===(r.step==='lost'))
  check(Number.isFinite(r.seconds)&&r.seconds>=0&&[r.counters,r.pincers,r.executions,r.echoes].every(n=>integer(n)))
  check(Array.isArray(r.active)&&r.active.length<=2&&Array.isArray(r.choices))
  const ids=[...r.active,...r.choices]
  check(ids.every(id=>integer(id,relics.length-1))&&new Set(ids).size===ids.length)
  if(r.step!=='retreat'){
    const count=r.route.length
    check(r.active.length===Number(count>=1&&r.step!=='choice1')+Number(count>=3&&r.step!=='choice2'))
  }
  if(r.step==='choice1'||r.step==='choice2'){
    const initial=offer(checked)
    const options=[initial]
    if(r.redrawn)options.push(offer(checked,initial))
    check(r.choices.length===3&&options.some(opt=>opt.every((n,i)=>n===r.choices[i])))
  }else check(!r.choices.length)
  check(r.reward&&Object.keys(r.reward).length===Object.keys(emptyReward()).length)
  grant({...profile},r.reward)
  check(r.reward.wins===Number(r.step==='won')&&r.reward.deepWins===Number(r.step==='won'&&r.deep))
  check(r.reward.puzzles===Number(r.route.includes('puzzle'))&&r.reward.elites===Number(r.route.includes('elite')))
  check(r.reward.chests<=4)
  return structuredClone(checked)
}
