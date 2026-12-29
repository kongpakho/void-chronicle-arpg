import type {Run} from './adventure.ts'
import type {Context,Feature,Panel} from './expansion.ts'
import {emptyReward,grant} from './progression.ts'

// A save stores only the accepted slot on a particular board. Keep the rotation
// order and targets stable so resuming a run cannot change its objective.
export type Contracts={
  day:number
  swapped:boolean
  slot:number
  progress:number
  claimed:boolean
}
type Job={name:string;goal:string;target:number;count:(run:Run)=>number}
type Tier={name:string;gold:number;shards:number;jobs:Job[]}
const tiers:Tier[]=[
  {name:'巡查',gold:20,shards:1,jobs:[
    {name:'重開商路',goal:'擊倒 6 名敵人',target:6,count:r=>r.reward.kills},
    {name:'結伴而行',goal:'召出殘響 3 次',target:3,count:r=>r.echoes},
    {name:'尋回物資',goal:'打破箱桶，取得 1 個寶箱',target:1,count:r=>r.reward.chests},
  ]},
  {name:'技藝',gold:30,shards:1,jobs:[
    {name:'鐘聲相和',goal:'與殘響觸發 3 次共鳴',target:3,count:r=>r.reward.syncs},
    {name:'破招',goal:'成功完美格擋 2 次',target:2,count:r=>r.counters},
    {name:'交錯劍影',goal:'與殘響從兩側夾擊 1 次',target:1,count:r=>r.pincers},
    {name:'雙星裁決',goal:'以共鳴處決 1 名敵人',target:1,count:r=>r.executions},
  ]},
  {name:'遠行',gold:40,shards:2,jobs:[
    {name:'強敵來襲',goal:'在第二岔路擊敗精英 1 次',target:1,count:r=>r.reward.elites},
    {name:'星盤校準',goal:'在第二岔路解開雙星機關 1 次',target:1,count:r=>r.reward.puzzles},
    {name:'熔爐餘燼',goal:'通關任一地城 1 次',target:1,count:r=>r.reward.wins},
    {name:'迴廊守望',goal:'在第一岔路清剿巡邏隊 2 次',target:2,count:r=>Number(r.route.includes('skirmish'))},
    {name:'鐘樓巡禮',goal:'通過鐘樓 2 次',target:2,count:r=>Number(r.route.includes('tower'))},
  ]},
]

const dayMs=86_400_000
const dayOf=(ctx:Context)=>Math.floor((ctx.now+8*3_600_000)/dayMs)
const stamp=(day:number)=>new Date(day*dayMs).toISOString().split('T')[0]
const board=(day=-1):Contracts=>({day,swapped:false,slot:-1,progress:0,claimed:false})
function job(s:Contracts,slot=s.slot){
  const jobs=tiers[slot].jobs
  return jobs[(s.day+(s.swapped?2:0))%jobs.length]
}
const complete=(s:Contracts)=>s.slot>=0&&s.progress===job(s).target
const prize=(tier:Tier)=>tier.gold+' 金幣、'+tier.shards+' 星砂'
// An unfinished run retains its departure board across midnight. Earned
// rewards stay on the board until collected. A clock rewind never reopens it.
function current(s:Contracts,today:number,inRun=false){
  if(today<=s.day||(!s.claimed&&s.slot>=0&&(inRun||complete(s))))return {...s}
  return board(today)
}

function read(raw:unknown):Contracts{
  const s=raw as Contracts
  const keys=Object.keys(board())
  if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).length!==keys.length||
    !keys.every(k=>Object.hasOwn(s,k))||
    !Number.isSafeInteger(s.day)||s.day< -1||s.day>100_000_000||
    !Number.isInteger(s.slot)||s.slot< -1||s.slot>=tiers.length||
    typeof s.swapped!=='boolean'||typeof s.claimed!=='boolean'||
    !Number.isInteger(s.progress)||s.progress<0||
    (s.day===-1&&(s.swapped||s.slot!==-1))||
    (s.slot===-1?s.progress!==0:s.progress>job(s).target)||
    (s.claimed&&!complete(s)))throw new Error('懸賞榜存檔無效。')
  return {...s}
}

// Include the day and rotation in every command. A menu left open overnight
// must never sign the replacement job that happens to occupy the same slot.
const ticket=(s:Contracts)=>s.day+'-'+Number(s.swapped)
export function bountyGoal(state:Contracts,ctx:Context){
  const s=current(state,dayOf(ctx),!!ctx.run)
  if(s.slot<0)return '出發前可以到懸賞榜接一張委託。每天可換榜一次。'
  if(s.claimed)return '今日懸賞已完成。午夜換榜後可以接取新委託。'
  const task=job(s)
  return complete(s)?'「'+task.name+'」已達標，回懸賞榜領取報酬。':task.name+'　·　'+task.goal+'（'+s.progress+'／'+task.target+'）'
}
function panel(state:Contracts,ctx:Context):Panel{
  const today=dayOf(ctx)
  const s=current(state,today,!!ctx.run)
  const frozen=s.day>today
  const locked=!!ctx.run||frozen
  const title='懸賞榜 · '+stamp(s.day)
  const intro=frozen?'裝置時間早於存檔日期。請校正時間再接取或領賞。':
    s.day<today&&complete(s)?'上次的報酬已保留。領取後可接今日懸賞。':
    s.day<today?'跨日遠征仍計入這張懸賞。結算時若未達標，將換成今日新榜。':
    s.claimed?'今日已領賞。每日 00:00（UTC+8）換榜。':
    ctx.run?'遠征結算後可接取或領賞。至少通過一間，撤離或落敗也計入進度。':
    s.slot>=0?'至少通過一間，結算時累積進度。每日 00:00（UTC+8）換榜，已達標的報酬保留。':
    '每日 00:00（UTC+8）換榜。三選一，接取後當天不能更換。'
  if(s.slot>=0){
    const task=job(s),tier=tiers[s.slot]
    return {title,intro,rows:[{
      title:task.name,detail:task.goal+'。報酬 '+prize(tier),
      tag:s.claimed?'已領賞':complete(s)?'可領賞':'進行中',
      progress:[s.progress,task.target],
      actions:complete(s)&&!s.claimed?[{
        label:'領取報酬',command:'claim-'+ticket(s),disabled:locked,primary:true,
      }]:[],
    }]}
  }
  return {
    title,intro,
    rows:tiers.map((tier,i)=>{
      const task=job(s,i)
      return {
        title:task.name,tag:tier.name,detail:task.goal+'。報酬 '+prize(tier),
        actions:[{label:'接取',command:'sign-'+ticket(s)+'-'+i,disabled:locked,
          confirm:'接取「'+task.name+'」？今天只能接一張懸賞。'}],
      }
    }),
    actions:[{label:s.swapped?'今日已換榜':'免費換榜一次',command:'swap-'+ticket(s),
      disabled:locked||s.swapped,confirm:'換掉三張懸賞？今天無法換回原榜。'}],
  }
}

function act(state:Contracts,ctx:Context,command:string){
  const today=dayOf(ctx)
  if(ctx.run)throw new Error('請先結算遠征。')
  if(today<state.day)throw new Error('請先校正裝置時間。')
  const s=current(state,today)
  if(s.slot<0){
    if(!s.swapped&&command==='swap-'+ticket(s)){
      Object.assign(state,s,{swapped:true})
      return '已換上三張新懸賞。'
    }
    const slot=tiers.findIndex((_,i)=>command==='sign-'+ticket(s)+'-'+i)
    if(slot>=0){
      Object.assign(state,s,{slot})
      return '已接取「'+job(s,slot).name+'」。遠征結算時累積進度。'
    }
  }else if(complete(s)&&!s.claimed&&command==='claim-'+ticket(s)){
    const tier=tiers[s.slot]
    grant(ctx.profile,{...emptyReward(),gold:tier.gold,shards:tier.shards})
    Object.assign(state,s.day<today?board(today):{...s,claimed:true})
    return '已領取 '+prize(tier)+'。'
  }
  throw new Error('這張懸賞已變更或尚未達標，請重新查看懸賞榜。')
}

export const contracts:Feature<Contracts>={
  id:'contracts',title:'懸賞榜',summary:'每天選一張懸賞，遠征達標後領取金幣與星砂。',
  fresh:()=>board(),read,panel,act,
  enter(s,ctx){Object.assign(s,current(s,dayOf(ctx)))},
  settle(s,ctx){
    const r=ctx.run,today=dayOf(ctx)
    if(!r||!['won','lost','retreat'].includes(r.step)||today<s.day)return
    if(s.slot>=0&&!complete(s)&&r.route.length>0){
      const task=job(s)
      s.progress=Math.min(task.target,s.progress+task.count(r))
      if(complete(s))return '懸賞「'+task.name+'」已達標，可回城領賞。'
    }
    if(s.day<today&&s.slot>=0&&!complete(s)){
      Object.assign(s,board(today))
      return '上期懸賞未達標，今日新榜已開放。'
    }
    Object.assign(s,current(s,today))
  },
}
