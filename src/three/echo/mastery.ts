import type {Boost,Context,Feature,Panel,Row} from './expansion.ts'
import {pathInfo,type EchoStyle} from './sigils.ts'

// Permanent, cross-style passives. The index in this table is the save ID.
export type Mastery={xp:number;ranks:number[];usedFreeReset:boolean}
type Skill={name:string;gain:Boost}
type Branch={style:EchoStyle;skills:[Skill,Skill,Skill,Skill]}
// Use integer percentage points here and convert once at the Duel boundary.
const branches:Branch[]=[
  {style:'blade',skills:[
    {name:'淬鋒',gain:{power:2}},
    {name:'裂岩',gain:{power:2}},
    {name:'護劍',gain:{guard:1,heal:1}},
    {name:'劍鳴',gain:{power:2,sync:2}},
  ]},
  {style:'shift',skills:[
    {name:'雙聲',gain:{sync:2}},
    {name:'疊音',gain:{sync:2}},
    {name:'追影',gain:{power:1,heal:1}},
    {name:'星之和弦',gain:{sync:2,heal:2}},
  ]},
  {style:'focus',skills:[
    {name:'凝時',gain:{guard:2}},
    {name:'靜止之壁',gain:{guard:2}},
    {name:'逆流',gain:{heal:3}},
    {name:'歲月庇護',gain:{guard:2,heal:2}},
  ]},
]
const skills=branches.flatMap(b=>b.skills)
const limit=(i:number)=>i%4===3?1:2
const total=(ranks:number[])=>ranks.reduce((n,r)=>n+r,0)
const maxPoints=12
const threshold=(points:number)=>4*points*(points+5) // First level costs 24 XP, then +8 per level.
const maxXp=threshold(maxPoints)
export function points(s:Mastery){
  let n=0
  while(n<maxPoints&&s.xp>=threshold(n+1))n++
  return n
}
function blocked(ranks:number[],i:number){
  const slot=i%4,root=i-slot
  if(slot===0)return ''
  if(slot===3)return ranks[root+1]===2||ranks[root+2]===2?'':'先將一項分支升滿'
  if(ranks[root]<2)return '先將「'+skills[root].name+'」升滿'
  const other=root+3-slot
  return ranks[other]?'已選「'+skills[other].name+'」':''
}
function read(raw:unknown):Mastery{
  const s=raw as Mastery
  if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).length!==3||
    !['xp','ranks','usedFreeReset'].every(key=>Object.hasOwn(s,key))||
    !Number.isSafeInteger(s.xp)||s.xp<0||s.xp>maxXp||typeof s.usedFreeReset!=='boolean'||
    !Array.isArray(s.ranks)||s.ranks.length!==skills.length||
    !skills.every((_,i)=>Number.isInteger(s.ranks[i])&&s.ranks[i]>=0&&s.ranks[i]<=limit(i)&&
      (!s.ranks[i]||!blocked(s.ranks,i)))||
    total(s.ranks)>points(s)||(s.usedFreeReset&&points(s)===0))
    throw new Error('行者專精的經驗或技能分配不正確。')
  return {xp:s.xp,ranks:[...s.ranks],usedFreeReset:s.usedFreeReset}
}
function stats(s:Mastery){
  const result={power:0,guard:0,sync:0,heal:0}
  skills.forEach(({gain},i)=>{
    result.power+=(gain.power??0)*s.ranks[i]
    result.guard+=(gain.guard??0)*s.ranks[i]
    result.sync+=(gain.sync??0)*s.ranks[i]
    result.heal+=(gain.heal??0)*s.ranks[i]
  })
  return result
}
function describe(b:Boost){
  return [b.power&&'劍擊 +'+b.power+'%',b.guard&&'減傷 +'+b.guard+'%',
    b.sync&&'共鳴傷害 +'+b.sync,b.heal&&'選取星印時回復 +'+b.heal].filter(Boolean).join('、')
}
const resetFee=(s:Mastery)=>s.usedFreeReset?30:0
function act(s:Mastery,ctx:Context,command:string){
  if(ctx.run)throw new Error('請先結算遠征。')
  const spent=total(s.ranks)
  if(command==='reset'){
    const fee=resetFee(s)
    if(!spent||ctx.profile.gold<fee)throw new Error('尚未投入點數或金幣不足。')
    ctx.profile.gold-=fee
    s.ranks.fill(0)
    s.usedFreeReset=true
    return '已取回 '+spent+' 點專精。'
  }
  // Include the displayed rank so a duplicate click cannot spend a second point.
  const i=skills.findIndex((_,j)=>command==='learn:'+j+':'+s.ranks[j])
  if(i<0||s.ranks[i]>=limit(i)||blocked(s.ranks,i)||spent>=points(s))
    throw new Error('無法學習這項專精，請確認剩餘點數及前置技能。')
  s.ranks[i]++
  return skills[i].name+' 已升至 '+s.ranks[i]+' 級。'
}
function panel(s:Mastery,ctx:Context,page:string):Panel{
  const earned=points(s),spent=total(s.ranks),free=earned-spent
  const note='等級 '+(earned+1)+'　·　可用 '+free+' 點'+(ctx.run?'　·　遠征結算後可調整':'')
  const index=branches.findIndex(b=>page===b.style)
  if(index>=0){
    const branch=branches[index]
    return {
      title:pathInfo[branch.style].name+'專精',
      intro:note+'。先學滿基礎，再選一項分支升滿，即可學習奧義。所有流派共享加成。',
      rows:branch.skills.map(({name,gain},slot)=>{
        const i=index*4+slot,rank=s.ranks[i],max=limit(i),lock=blocked(s.ranks,i)
        const fork=slot===1||slot===2
        return {title:['基礎','分支甲','分支乙','奧義'][slot]+'　'+name,tag:rank+' / '+max,
          detail:(max===1?'':'每級')+describe(gain)+(lock?'。'+lock+'。':''),
          actions:rank===max||lock?[]:[{
            label:free?'投入 1 點':'尚無可用點數',page,command:'learn:'+i+':'+rank,
            disabled:!free||!!ctx.run,
            confirm:fork&&!rank?'選擇「'+name+'」會鎖定同系另一分支，重置後才能改選。確定學習嗎？':undefined,
          }]}
      }),
      actions:[{label:'專精總覽',page:''}],
    }
  }
  const base=threshold(earned),next=threshold(earned+1),fee=resetFee(s)
  const rows:Row[]=[{
    title:earned===maxPoints?'已達最高等級':'再獲得 '+(next-s.xp)+' 經驗可升級',
    tag:'累計 '+s.xp+' 經驗',
    detail:'每完成一站獲得 12 經驗，通關另加 30，深層乘 1.5。結算時每升一級獲得 1 點，最高 13 級。',
    progress:earned===maxPoints?[maxXp,maxXp]:[s.xp-base,next-base],
  },{
    title:'永久加成',detail:(describe(stats(s))||'尚未投入點數')+'。三系可混搭，切換流派仍然有效。',
  }]
  branches.forEach(({style,skills:group},i)=>{
    const start=i*4
    rows.push({title:pathInfo[style].name,tag:total(s.ranks.slice(start,start+4))+' / 5 點',
      detail:'基礎為'+describe(group[0].gain)+'。進階可選「'+describe(group[1].gain)+'」或「'+describe(group[2].gain)+'」。',
      actions:[{label:'查看'+pathInfo[style].name+'專精',page:style}]})
  })
  if(spent)rows.push({title:'重置三系',detail:fee?'持有 '+ctx.profile.gold+' 金幣。':'第一次重置免費，往後每次 30 金幣。',
    actions:[{label:fee?'花 30 金幣重置':'免費重置',command:'reset',disabled:!!ctx.run||ctx.profile.gold<fee,
      confirm:(fee?'花費 30 金幣':'使用唯一一次免費重置')+'，取回全部 '+spent+' 點並移除專精加成？'}]})
  return {title:'行者專精',intro:note,rows}
}
export const mastery:Feature<Mastery>={
  id:'mastery',title:'行者專精',summary:'累積遠征經驗，混搭劍聖、殘響與時空專精。',
  fresh:()=>({xp:0,ranks:skills.map(()=>0),usedFreeReset:false}),
  read,panel,act,
  boost(s){
    const b=stats(s)
    return {...b,power:b.power/100,guard:b.guard/100}
  },
  settle(s,ctx){
    const r=ctx.run
    if(!r||!['won','lost','retreat'].includes(r.step)||!r.route.length||s.xp===maxXp)return
    const xp=(r.route.length*12+(r.step==='won'?30:0))*(r.deep?1.5:1)
    const gain=Math.min(maxXp-s.xp,xp),before=points(s)
    s.xp+=gain
    const after=points(s)
    return '經驗 +'+gain+(after>before?'，升至 '+(after+1)+' 級，專精 +'+(after-before):'')
  },
}
