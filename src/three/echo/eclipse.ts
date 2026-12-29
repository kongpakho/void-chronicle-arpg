import {Duel,enemy,face,type EchoStyle} from './combat.ts'
import {armCampaign,campaignDuel} from './clash.ts'
import {astral} from './astral.ts'
import {tickEclipse} from './eclipseAI.ts'
import type {Feature} from './expansion.ts'

export const eclipseBosses=[
  {title:'鎖月典獄長',kind:'warden',wave:0,room:'chapel',hp:1090,power:17,range:6.5,speed:1.64,wind:1.12,
    hint:'把衝鋒引向石柱，再橫向翻滾。撞暈後繞背破盾。',
    phases:['鎖月衝鋒穿過直線，近身時用重枷迴旋。','衝鋒後在你的舊位置留下月鎖。','起點再爆一次，避開兩端的印記。']},
  {title:'逐星槍騎',kind:'lancer',wave:0,room:'skirmish',hp:1290,power:18,range:6.7,speed:2.11,wind:.99,
    hint:'避開突刺後別急著回到原位，槍影會沿同一路徑再刺一次。',
    phases:['直刺後原路回槍，等槍影消失再靠近。','近身橫掃也會帶出回槍。','兩道側刺封住斜角，移到槍騎背後。']},
  {title:'逆鐘織夢者',kind:'oracle',wave:1,room:'tower',hp:1460,power:20,range:8.2,speed:1.38,wind:1.12,
    hint:'夢印會回到你一秒前的位置。保持移動，不要原路折返。',
    phases:['第一擊鎖定當前位置，第二擊追溯一秒前的腳步。','第三擊瞄準殘響，沒有殘響時守住自身。','最後一擊回到第一個夢印，沿弧線遠離。']},
  {title:'寒鴉獵后',kind:'archer',wave:1,room:'elite',hp:1640,power:21,range:8.7,speed:2.18,wind:.98,
    hint:'利用斷柱擋箭。避開兩翼羽刃，沿中線貼身反擊。',
    phases:['繞行射箭，隔次射擊帶出兩翼羽刃。','每一箭都會接續羽刃。','獵印會落在起射時的位置，逼近獵后避開印記。']},
  {title:'蝕日君王',kind:'astron',wave:2,room:'forge',hp:2480,power:25,range:3.95,speed:1.73,wind:1.15,
    hint:'沿斜線離開十字月痕，看到三枚隕星時別停步。',
    phases:['震地後降下十字月痕，直斬後降下三枚隕星。','每一擊都會引發隕星。','十字月痕與隕星同時出現，向斜角翻滾。']}
] as const

const title='蝕月地城'
const roomNames:Record<string,string>=Object.fromEntries(eclipseBosses.map(b=>[b.room,b.title]))
const bossAt=(index:number)=>{
  if(!Number.isInteger(index)||!eclipseBosses[index])throw new Error('首領編號不存在。')
  return eclipseBosses[index]
}

// Both modes construct the standard court first. A campaign keeps its field,
// active sigils, equipment and checkpoints; practice is fully isolated.
export function setupEclipse(g:Duel,index:number){
  const b=bossAt(index)
  if(g.wave!==b.wave||g.field&&g.field.kind!==b.room)throw new Error('蝕月首領與戰場不符。')
  const m=enemy(b.kind,.5,b.kind==='oracle'||b.kind==='archer'?-3.5:-1.6,.69)
  m.max=m.hp=b.hp;m.power=b.power;m.speed=b.speed;m.distance=b.range;m.wind=b.wind
  m.yaw=face(m,g.hero)
  g.enemies=[m]
  g.hero.yaw=face(g.hero,m)
  g.eclipse={index,title:b.title,hint:b.hint,label:'迎戰',zones:[]}
  g.expeditionName=title
  g.roomTitle=g.bossName=b.title
  g.battleHint=b.hint
  const previous=g.onEnemyTick
  g.onEnemyTick=dt=>{tickEclipse(g,dt);previous?.(dt)}
}
export function eclipsePractice(index:number,breaking=true,style:EchoStyle='blade'):Duel{
  const b=bossAt(index)
  const g=breaking?campaignDuel(0,style):new Duel(0,style)
  g.wave=b.wave
  g.encounter()
  setupEclipse(g,index)
  if(breaking)armCampaign(g)
  g.astral=astral()
  g.setWeapon('sword')
  return g
}

export type Eclipse={wins:number;best:number;defeats:number[]}
const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0
const bestTime=(n:number)=>Math.floor(n/60)+' 分 '+String(n%60).padStart(2,'0')+' 秒'
export const eclipse:Feature<Eclipse>={
  id:'eclipse',title,summary:'五座蝕月祭壇，五場三階段首領戰。破解印記，擊退蝕日君王。',
  fresh:()=>({wins:0,best:0,defeats:eclipseBosses.map(()=>0)}),
  read(raw){
    const x=raw as Eclipse
    if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==3||
      !['wins','best','defeats'].every(key=>Object.hasOwn(x,key))||!valid(x.wins)||!valid(x.best)||
      !Array.isArray(x.defeats)||x.defeats.length!==5||x.wins!==x.defeats[4]||
      (x.wins===0)!==(x.best===0)||!eclipseBosses.every((_,i)=>valid(x.defeats[i])&&(!i||x.defeats[i]<=x.defeats[i-1])))
      throw new Error('蝕月地城討伐紀錄有誤。')
    return {wins:x.wins,best:x.best,defeats:[...x.defeats]}
  },
  panel(state,ctx,page){
    const i=eclipseBosses.findIndex(b=>b.room===page)
    if(i>=0){
      const b=eclipseBosses[i]
      return {title:b.title,intro:b.hint,
        rows:b.phases.map((detail,k)=>({title:['初戰','初虧','食甚'][k],detail,tag:['100%','68%','33%'][k]})),
        actions:[{label:'返回首領列表',page:''}]}
    }
    return {title,intro:'連戰五名首領。主攻可格擋，地面的延遲印記只能閃避。每名首領在生命降至 68% 和 33% 時改變招式。',
      rows:[...eclipseBosses.map((b,j)=>({title:(j+1)+'　'+b.title,tag:'討伐 '+state.defeats[j]+' 次',
        detail:b.hint,actions:[{label:'招式情報',page:b.room}]})),
        {title:'全境通關 '+state.wins+' 次',tag:state.best?'最快 '+bestTime(state.best):'首勝獎勵',
          detail:state.wins?'再次通關額外獲得 70 金幣與 4 星砂。':'首次通關額外獲得 140 金幣與 8 星砂。'}],
      actions:[{label:ctx.run?'請先結束遠征':'挑戰蝕月地城',start:'eclipse',primary:true,disabled:!!ctx.run}]}
  },
  unlocked:()=>true,
  roomName:(_,ctx)=>roomNames[ctx.run?.step??'']??title,
  setup(_,ctx,g){
    if(ctx.extra.trail!=='eclipse'||!g.field)return
    setupEclipse(g,eclipseBosses.findIndex(b=>b.room===g.field?.kind))
  },
  settle(state,ctx){
    const r=ctx.run
    if(ctx.extra.trail!=='eclipse'||!r)return
    if(r.route.length>5||!r.route.every((room,i)=>eclipseBosses[i].room===room)||
      (r.step==='won')!==(r.route.length===5))throw new Error('蝕月討伐順序有誤。')
    for(let i=0;i<r.route.length;i++)state.defeats[i]++
    if(r.step!=='won')return
    const scale=state.wins===0?2:1
    const seconds=Math.max(1,Math.ceil(r.seconds))
    state.wins++
    state.best=Math.min(state.best||seconds,seconds)
    ctx.profile.gold+=70*scale;ctx.profile.shards+=4*scale
    return (scale===2?'蝕月首勝':'蝕月凱旋')+'　+'+70*scale+' 金幣　+'+4*scale+' 星砂'
  }
}
