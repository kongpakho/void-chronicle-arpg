import {dist,enemy,face,type Brand,type Duel,type Enemy} from './combat.ts'
import type {FieldKind} from './field.ts'
import type {Context,Feature} from './expansion.ts'

export type Reef={wins:number;best:number}
const name='霜潮遺跡'
const rooms:Record<FieldKind,string>={
  chapel:'霜蝕長廊',skirmish:'冰棘哨港',tower:'沉鐘礁庭',
  elite:'守潮壁壘',puzzle:'雙月鏡池',forge:'霜潮領主'
}
export {rooms as reefRooms}
const hints:Partial<Record<FieldKind,string>>={
  chapel:'擊倒精英術士可止潮。把敵人引入冰圈，再翻滾離開。',
  skirmish:'精英弓手會喚潮。靠石柱擋箭，利用冰圈反擊。',
  tower:'先擊倒精英術士，或在他身旁放出殘響引潮。',
  elite:'引槍兵突入冰圈。浪退時趁他凍結反擊。',
  forge:'回潮會在同一處爆發兩次。誘敵入圈後撤離。'
}

// The tide caller is always first. Each living enemy needs its own rig.
function formation(room:Exclude<FieldKind,'puzzle'>):Enemy[]{
  switch(room){
    case 'chapel':return [enemy('oracle',1.6,-4.1,1.9),enemy('lancer',-.9,-1.5,.7),enemy('hound',3.5,.4,1.1)]
    case 'skirmish':return [enemy('archer',4.1,-4.4,1.7),enemy('warden',.4,-.95,.72),enemy('hound',-4.1,.28,1.4)]
    case 'tower':return [enemy('oracle',-6.9,-4.12,1.8),enemy('warden',-.46,-.24),enemy('archer',6.6,-3.7,2.6),
      enemy('hound',-4.07,.4,1.25)]
    case 'elite':return [enemy('lancer',1.1,-2.6,.9),enemy('oracle',6.9,-4.1,2),enemy('hound',-4.2,.6,1.2)]
    case 'forge':return [enemy('astron',.6,-1.82,1.15)]
  }
}

type Tide=Brand & {repeat:boolean}
// Transient room state only. Resume reconstructs the opening, including its
// first telegraph. Renderer and combat share one target and one enemy clock.
const tides=new WeakMap<Duel,Tide>()
export const tideFor=(g:Duel):Readonly<Tide>|undefined=>tides.get(g)

function callTides(g:Duel,caller:Enemy,boss:boolean){
  let delay=boss?2.35:1.85
  g.onEnemyTick=dt=>{
    // A phase break has its own red mark and always interrupts this cycle.
    if(!caller.hp||!g.health||g.brand){
      tides.delete(g)
      delay=1.6
      return
    }
    const tide=tides.get(g)
    if(!tide){
      delay-=dt
      if(delay>1e-9)return
      const {x,z}=g.echo??g.hero
      const full=boss?1.62:1.85
      tides.set(g,{x,z,full,time:full,radius:boss?2.25:1.93,repeat:false})
      return
    }
    tide.time-=dt
    if(tide.time>1e-9)return
    tides.delete(g)
    g.emit('stomp',tide,0,tide.radius,caller.kind)
    if(dist(g.hero,tide)<=tide.radius)g.incoming(caller,tide)
    if(!g.health)return
    for(const foe of g.enemies){
      if(!foe.hp||dist(foe,tide)>tide.radius)continue
      foe.warning=null
      foe.stun=Math.max(foe.stun,1.05)
      foe.fracture=Math.max(foe.fracture,1.32)
      foe.armored=false
      g.wound(foe,boss?62:32,face(tide,foe))
    }
    if(boss&&!tide.repeat&&caller.hp&&!g.brand){
      // The second pulse widens but never retargets a retreating player.
      tides.set(g,{x:tide.x,z:tide.z,radius:2.78,full:1.3,time:1.3,repeat:true})
    }
    delay=boss?4.55-caller.phase*.48:4.3
  }
}
function setup(g:Duel,room:FieldKind){
  g.expeditionName=name
  if(room==='puzzle')return
  g.battleHint=hints[room]
  const party=formation(room)
  const caller=party[0]
  const boss=room==='forge'
  if(boss){
    g.bossName=rooms.forge
    g.sealName='潮印'
    Object.assign(caller,{hp:1190,max:1190,moves:2,power:27,speed:1.48,wind:1.05})
  }else{
    caller.elite=true
    const champion=room==='elite'
    caller.hp=caller.max=champion?320:room==='tower'?169:121
    caller.power+=champion?7:4
    caller.speed*=champion?1.22:1.12
    if(champion)caller.distance=3.7
  }
  for(const foe of party)foe.yaw=face(foe,g.hero)
  g.enemies=party
  callTides(g,caller,boss)
}
const open=(ctx:Context)=>ctx.profile.wins>0
const clock=(s:number)=>Math.floor(s/60)+' 分 '+String(s%60).padStart(2,'0')+' 秒'

export const reef:Feature<Reef>={
  id:'reef',title:name,summary:'借殘響引開冰潮，在沉沒的礁庭擊退霜潮領主。',
  fresh:()=>({wins:0,best:0}),
  read(raw){
    const v=raw as Reef
    if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||
      !Object.hasOwn(v,'wins')||!Object.hasOwn(v,'best')||
      !Number.isSafeInteger(v.wins)||v.wins<0||!Number.isSafeInteger(v.best)||v.best<0||
      (v.wins===0)!==(v.best===0))throw new Error('霜潮遺跡紀錄有誤')
    return {wins:v.wins,best:v.best}
  },
  panel(state,ctx){
    const unlocked=open(ctx)
    return {
      title:name,
      intro:unlocked?'星門另一端，海水在鐘聲響起的瞬間結成了冰。帶上殘響，讓領主嘗嘗自己的回潮。':
        '通關常層並領取戰利品後，星門將通往冰封的古城。',
      rows:[
        {title:'霜蝕長廊',tag:'第一站',detail:'腳下有金環的精英會喚出冰圈，優先鎖定你的殘響。圈內敵我都會受傷，敵人還會凍結。擊倒喚潮者就能止潮。'},
        {title:'沉鐘礁庭',tag:'第三站',detail:'去程可經冰棘哨港或調查異象。離開礁庭後，挑戰壁壘槍兵或解開鏡池的雙月機關。'},
        {title:rooms.forge,tag:'第五站',detail:'回潮在原地爆發兩次，第二圈更大。翻滾離開，等第二道浪退去再追擊。領主轉階時改用紅色潮印，無法格擋。'},
        {title:state.wins?'通關 '+state.wins+' 次':'首度征討',tag:state.best?'最快 '+clock(state.best):'首勝加成',
          detail:state.wins?'每次通關額外獲得 30 金幣與 2 星砂。':'首次通關額外獲得 60 金幣與 4 星砂，往後每次獲得 30 金幣與 2 星砂。'}
      ],
      actions:[{label:!unlocked?'通關常層後開啟':ctx.run?'請先結束當前遠征':'前往霜蝕長廊',
        start:'reef',disabled:!unlocked||!!ctx.run,primary:true}]
    }
  },
  unlocked:(_,ctx)=>open(ctx),
  roomName:(_,ctx)=>rooms[ctx.run?.step as FieldKind]??name,
  setup(_,ctx,g){
    if(ctx.extra.trail==='reef'&&g.field)setup(g,g.field.kind)
  },
  settle(state,ctx){
    const r=ctx.run
    if(ctx.extra.trail!=='reef'||r?.step!=='won')return
    const bonus=state.wins===0?2:1
    ++state.wins
    const time=Math.max(1,Math.ceil(r.seconds))
    state.best=Math.min(state.best||time,time)
    ctx.profile.gold+=30*bonus
    ctx.profile.shards+=2*bonus
    return (bonus===2?'霜潮首勝':'霜潮凱旋')+'　+'+30*bonus+' 金幣　+'+2*bonus+' 星砂'
  }
}
