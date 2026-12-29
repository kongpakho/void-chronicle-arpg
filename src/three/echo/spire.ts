import {enemy,face,type Duel,type Species} from './combat.ts'
import type {Context,Feature} from './expansion.ts'
import {emptyReward,grant} from './progression.ts'

// The next floor is derived only from banked victories. No clock, random
// generator or extra room checkpoint is needed to rebuild a suspended fight.
export type Spire={
  cleared:number
  streak:number
  longest:number
  bestMs:number
  bestFloor:number
  sworn:number
  oath:boolean
}
const fresh=():Spire=>({cleared:0,streak:0,longest:0,bestMs:0,bestFloor:0,sworn:0,oath:false})
const fields=Object.keys(fresh()) as (keyof Spire)[]

function read(raw:unknown):Spire{
  const s=raw as Spire
  if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).length!==fields.length||
    !fields.every(k=>Object.hasOwn(s,k)&&(k==='oath'?typeof s[k]==='boolean':Number.isSafeInteger(s[k])&&s[k]>=0))||
    s.cleared>=Number.MAX_SAFE_INTEGER||s.streak>s.longest||s.longest>s.cleared||
    s.sworn>s.cleared||s.bestFloor>s.cleared||
    (s.cleared===0)!==(s.bestMs===0)||(s.cleared===0)!==(s.bestFloor===0)||(s.cleared===0)!==(s.longest===0))
    throw new Error('迴星塔的樓層或紀錄有誤。')
  return {...s}
}

const signs=[
  {name:'疾風',effect:'移速 +16%，生命 −8%',hp:.92,power:1,speed:1.16},
  {name:'玄鐵',effect:'生命 +16%，移速 −10%',hp:1.16,power:1,speed:.9},
  {name:'燃星',effect:'攻擊 +13%，生命 −10%',hp:.9,power:1.13,speed:1},
  {name:'流光',effect:'移速 +10%，攻擊 +6%',hp:1,power:1.06,speed:1.1},
  {name:'日蝕',effect:'生命與攻擊各 +8%，通關另有寶藏',hp:1.08,power:1.08,speed:1},
]
const rooms={
  chapel:'星梯前庭',skirmish:'逆行迴廊',tower:'觀星長廊',elite:'守門鐵衛',puzzle:'雙星機關',forge:'鑄王之巔'
}
export {rooms as spireRooms}

function floorInfo(s:Spire){
  const floor=s.cleared+1
  const sign=signs[s.cleared%signs.length]
  const eclipse=floor%5===0
  // Difficulty starts near deep dungeons. After 30 clears the cycle and
  // formations continue but enemy stats and payouts stop inflating.
  const tier=Math.min(s.cleared,30),ramp=tier/30
  const oath=s.oath?1.12:1
  return {
    floor,sign,eclipse,
    health:(1.46+.58*ramp)*sign.hp*oath,
    power:(1.28+.23*ramp)*sign.power*oath,
    speed:(1+.09*ramp)*sign.speed,
    wind:.91-.05*ramp,
    gold:55+tier*2+(eclipse?65:0)+(s.oath?40:0),
    shards:5+Math.floor(tier/10)+(eclipse?4:0)+(s.oath?3:0),
  }
}

// Reuse the route's safe spawn slots. Never ask one skeleton to represent
// two enemies, or place a second enemy beside the forge boss.
const patrols:Species[][]=[
  ['lancer','hound','oracle'],['warden','archer','hound'],
  ['lancer','oracle','archer'],['warden','hound','lancer']
]
const guards:Species[][]=[
  ['warden','archer','hound','lancer'],['lancer','oracle','hound','warden'],
  ['warden','archer','lancer','oracle']
]
function formation(g:Duel,floor:number){
  const room=g.field!.kind
  if(room==='forge'){
    g.enemies[0].moves=(floor-1)%3
    return
  }
  const kinds=room==='elite'?guards[(floor+1)%guards.length].filter(k=>k!=='warden'):
    room==='tower'?guards[floor%guards.length]:patrols[(floor+Number(room==='skirmish'))%patrols.length]
  g.enemies=g.enemies.map((slot,i)=>{
    if(slot.elite)return slot
    const kind=kinds[room==='elite'?i-1:i]
    const mirror=floor%2===0
    const x=mirror?-slot.x:slot.x
    // Reflect the outer guard across both axes to avoid the east portal.
    const z=mirror&&room==='elite'&&i===1?-slot.z:slot.z
    // Archers and oracles always give the player time to move off the spawn.
    const delay=kind==='archer'||kind==='oracle'?Math.max(1.35,slot.cooldown):slot.cooldown
    return enemy(kind,x,z,delay)
  })
}

const unlocked=(_:Spire,ctx:Context)=>ctx.profile.deepWins>0
const reward=(f:ReturnType<typeof floorInfo>)=>f.gold+' 金幣、'+f.shards+' 星砂'

export const spire:Feature<Spire>={
  id:'spire',title:'迴星塔',summary:'每趟遠征攀登一層，每五層挑戰日蝕。',fresh,read,unlocked,
  panel(s,ctx){
    if(!unlocked(s,ctx))return {
      title:'迴星塔',intro:'深層的爐火熄滅後，星梯才會浮現。',
      rows:[{title:'通關燼星地城並領獎',tag:'尚未開啟',
        detail:'先在星門擊敗常層鑄王，再進入深層。登塔後每層都有不同的敵陣與星象。'}]
    }
    const f=floorInfo(s),busy=!!ctx.run
    return {
      title:'迴星塔　'+f.floor+'F',
      intro:busy?'請先到星門續玩或完成結算。':'走完五站並領獎即可升一層。戰敗或撤離會中斷連勝，可從本層重新出發。',
      rows:[
        {title:f.sign.name,tag:f.eclipse?'日蝕寶藏':'距日蝕 '+(5-f.floor%5)+' 層',
          detail:'本層敵人'+f.sign.effect+'。通關保底掉落史詩或傳說裝備，額外獲得 '+reward(f)+'。'},
        {title:'隕星誓約',tag:s.oath?'已立誓':'自選挑戰',
          detail:'本次登塔的敵人生命與攻擊再提高 12%。通關加發 40 金幣、3 星砂，已立誓時上方顯示總額。',
          actions:[{label:s.oath?'解除誓約':'立下誓約',command:s.oath?'release':'swear',disabled:busy}]},
        {title:'已通過 '+s.cleared+' 層',tag:'誓約通關 '+s.sworn+' 次',
          detail:'連勝 '+s.streak+' 層，最高 '+s.longest+' 層。'+
            (s.bestFloor?'最快紀錄 '+s.bestFloor+'F · '+(s.bestMs/1000).toFixed(2)+' 秒。':'通關後會記錄最快用時。')},
      ],
      actions:[{label:'挑戰 '+f.floor+'F'+(s.oath?' · 隕星誓約':''),start:'spire',disabled:busy,primary:true}]
    }
  },
  act(s,ctx,command){
    if(ctx.run||!unlocked(s,ctx)||command!==(s.oath?'release':'swear'))
      throw new Error('現在無法更改隕星誓約。')
    s.oath=!s.oath
    return s.oath?'已立誓，下一趟登塔結算後解除。':'已解除隕星誓約。'
  },
  enter(s,ctx){
    if(ctx.extra.trail==='spire'&&(!unlocked(s,ctx)||!ctx.run||ctx.run.deep))
      throw new Error('尚無法進入迴星塔。')
  },
  roomName(_,ctx){
    const step=ctx.run?.step
    return step&&Object.hasOwn(rooms,step)?rooms[step as keyof typeof rooms]:'迴星塔'
  },
  setup(s,ctx,g){
    if(ctx.extra.trail!=='spire'||!g.field)return
    const f=floorInfo(s)
    g.expeditionName='迴星塔　·　'+f.floor+'F'
    if(g.field.kind==='puzzle')return
    g.battleHint=f.sign.name+'　'+f.sign.effect+(s.oath?'　·　隕星誓約':'')
    formation(g,f.floor)
    for(const m of g.enemies){
      m.hp=m.max=Math.round(m.max*f.health)
      m.power=Math.round(m.power*f.power)
      m.speed*=f.speed
      m.wind*=f.wind
      m.yaw=face(m,g.hero)
    }
  },
  settle(s,ctx){
    if(ctx.extra.trail!=='spire'||!ctx.run)return
    const r=ctx.run
    if(r.step==='lost'||r.step==='retreat'){
      s.streak=0
      s.oath=false
      return '迴星塔保留在 '+(s.cleared+1)+'F。'
    }
    if(r.step!=='won')return
    const f=floorInfo(s)
    grant(ctx.profile,{...emptyReward(),gold:f.gold,shards:f.shards})
    s.cleared=f.floor
    s.streak++
    s.longest=Math.max(s.streak,s.longest)
    const ms=Math.max(1,Math.round(r.seconds*1000))
    if(!s.bestMs||ms<s.bestMs){s.bestMs=ms;s.bestFloor=f.floor}
    if(s.oath)s.sworn++
    s.oath=false
    return '迴星塔 '+f.floor+'F 通關，額外取得 '+reward(f)+'。'
  }
}
