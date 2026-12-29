import {hpMax} from './combat.ts'
import {isStyle,pathInfo,type EchoStyle} from './sigils.ts'
import type {FieldKind} from './field.ts'
import type {Context,Extra,Feature,Panel,Row} from './expansion.ts'

// Keep the room results in the same transaction as the expedition checkpoint.
// Stopping mid-fight leaves no sample. Discarding a checkpoint cannot add stats.
const limit=20
const destinations={standard:'溺鐘地城',deep:'燼星地城',reef:'霜潮遺跡',spire:'迴星塔',eclipse:'蝕月地城'}
const modes={classic:'經典',break:'破勢'}
const outcomes={won:'通關',lost:'戰敗',retreat:'撤離'}
const rooms={
  chapel:[1,'首戰'],skirmish:[2,'巡邏戰'],tower:[3,'遭遇戰'],
  elite:[4,'精英戰'],puzzle:[4,'雙星機關'],forge:[5,'首領戰'],
} as const
const metrics=['kills','counters','echoes','syncs','pincers','executions','breaks','verdicts','evades','intercepts'] as const
type Metric=typeof metrics[number]
type Sample=Record<Metric,number>&{kind:FieldKind;style:EchoStyle;hp:number;ms:number}
type Track={seed:number;floor:number;samples:Sample[]}
type Entry={
  at:number;target:keyof typeof destinations;floor:number;mode:Extra['combat']
  outcome:keyof typeof outcomes;samples:Sample[]
}
export type Journal={current:Track|null;recent:Entry[]}

function check(value:unknown):asserts value{
  if(!value)throw new Error('遠征戰誌資料有誤，請檢查存檔。')
}
function shape(value:unknown,keys:string[]){
  check(value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k)))
}
function count(n:number,max=Number.MAX_SAFE_INTEGER){
  return Number.isSafeInteger(n)&&n>=0&&n<=max
}
function samples(list:Sample[]){
  check(Array.isArray(list)&&list.length<=5)
  let last=0
  for(const item of list){
    shape(item,['kind','style','hp','ms',...metrics])
    check(typeof item.kind==='string'&&Object.hasOwn(rooms,item.kind)&&isStyle(item.style))
    const station=rooms[item.kind][0]
    // A v10 import may begin part way through a run. The second station can
    // also be an event, which has no simulation clock or combat statistics.
    check(!last||station===last+1||last===1&&station===3)
    check(count(item.hp,hpMax)&&count(item.ms)&&metrics.every(k=>count(item[k])))
    check(item.hp>0||item===list.at(-1))
    last=station
  }
}
function read(raw:unknown):Journal{
  const s=raw as Journal
  shape(s,['current','recent'])
  if(s.current!==null){
    shape(s.current,['seed','floor','samples'])
    check(count(s.current.seed,0xffffffff)&&count(s.current.floor))
    samples(s.current.samples)
  }
  check(Array.isArray(s.recent)&&s.recent.length<=limit)
  for(const e of s.recent){
    shape(e,['at','target','floor','mode','outcome','samples'])
    check(count(e.at,8.63e15)&&count(e.floor)&&(e.floor>0)===(e.target==='spire'))
    check(typeof e.target==='string'&&Object.hasOwn(destinations,e.target)&&
      typeof e.mode==='string'&&Object.hasOwn(modes,e.mode)&&
      typeof e.outcome==='string'&&Object.hasOwn(outcomes,e.outcome))
    samples(e.samples)
    const last=e.samples.at(-1)
    check(last&&(last.hp===0)===(e.outcome==='lost'))
    check((last.kind==='forge'&&last.hp>0)===(e.outcome==='won'))
    if(e.mode==='classic')check(e.samples.every(r=>!r.breaks&&!r.verdicts&&!r.evades&&!r.intercepts))
  }
  return structuredClone(s)
}

function track(ctx:Context):Track{
  // Capture the floor before the tower advances on settlement.
  const floor=ctx.extra.trail==='spire'?(ctx.extra.data.spire as {cleared:number}).cleared+1:0
  return {seed:ctx.run!.seed,floor,samples:[]}
}
function total(e:Entry,key:Metric|'ms'){return e.samples.reduce((n,r)=>n+r[key],0)}
function clock(ms:number){
  const tenths=Math.round(ms/100)
  return Math.floor(tenths/600)+' 分 '+(tenths%600/10).toFixed(1)+' 秒'
}
function title(e:Entry){return destinations[e.target]+(e.floor?' '+e.floor+' 層':'')+' · '+modes[e.mode]}
function date(e:Entry){
  const d=new Date(e.at+8*3600000)
  return d.getUTCMonth()+1+' 月 '+d.getUTCDate()+' 日'
}
function complete(e:Entry){return e.samples[0].kind==='chapel'}
function station(r:Sample){return '第 '+rooms[r.kind][0]+' 站 · '+rooms[r.kind][1]}
function outcome(e:Entry){
  return outcomes[e.outcome]+' · '+clock(total(e,'ms'))+(complete(e)?'':'（匯入後）')
}

function drill(e:Entry):Row{
  const last=e.samples.at(-1)!
  const focus=last.kind==='puzzle'?e.samples.at(-2):last
  let tip:string
  if(!focus)tip='先在一座星盤停留四秒，再移到另一座放出殘響，讓兩個身影同時踩住星盤。'
  else if(e.mode==='break'&&!focus.breaks)tip='等敵人收招時蓄力重擊。看架勢條歸零，先練成一次破勢。'
  else if(e.mode==='break'&&!focus.verdicts)tip='對手破勢後立刻靠近，輕按重擊接追斬，這一擊不用蓄力。'
  else if(!focus.counters&&!focus.evades&&focus.hp<hpMax)
    tip='下次先等第一個近身紅色預警快填滿，再按格擋。遇到地面爆發就翻滾離開。'
  else if(!focus.echoes)tip='先對同一個目標連斬，記滿四秒後放出殘響，再跟著分身一起出劍。'
  else if(!focus.syncs)tip='長按殘響預覽劍路，等敵人站上金色菱形再放開，跟著分身的第一劍攻擊。'
  else if(!focus.pincers)tip='分身開始重演時繞到敵人背後，從另一側同時命中，試著打出夾擊。'
  else tip='把殘響留到敵人殘血時，等分身接上劍擊再出手，練習以共鳴處決收尾。'
  return {title:'下次練習',tag:station(focus??last),detail:tip}
}

// Rank only completed victories with the same arena, difficulty, combat rules
// and two forks. Use earlier entries only, even when opening an old report.
function pace(e:Entry,older:Entry[]):Row{
  const title='同路線紀錄'
  if(!complete(e))return {title,detail:'這趟只記錄匯入之後的房間，不列入通關時間比較。'}
  if(e.outcome!=='won')return {title,detail:'戰敗與撤離保留逐站表現，不列入通關時間比較。'}
  const past=older.filter(x=>x.outcome==='won'&&x.target===e.target&&x.floor===e.floor&&x.mode===e.mode&&
    x.samples.length===e.samples.length&&x.samples.every((r,i)=>r.kind===e.samples[i].kind))
  const ms=total(e,'ms')
  if(!past.length)return {title,tag:clock(ms),detail:'戰誌中此路線的首次通關。用相同戰法和岔路再走一趟，就能比較時間。'}
  const diff=Math.round(ms/100)-Math.round(total(past[0],'ms')/100)
  const delta=diff===0?'與上次持平':'比上次'+(diff<0?'快 ':'慢 ')+(Math.abs(diff)/10).toFixed(1)+' 秒'
  const best=Math.min(ms,...past.map(x=>total(x,'ms')))
  return {title,tag:delta,detail:'截至這趟共 '+(past.length+1)+' 次通關，最快 '+clock(best)+'。'}
}

function report(state:Journal,index:number):Panel{
  const e=state.recent[index]
  const rows:Row[]=[
    drill(e),pace(e,state.recent.slice(index+1)),
    {title:'出劍與防守',tag:'擊敗 '+total(e,'kills')+' 名敵人',
      detail:'完美格擋 '+total(e,'counters')+' · 殘響 '+total(e,'echoes')+' · 共鳴 '+total(e,'syncs')+
        ' · 夾擊 '+total(e,'pincers')+' · 處決 '+total(e,'executions')},
  ]
  if(e.mode==='break')rows.push({title:'破勢戰法',detail:'破勢 '+total(e,'breaks')+' · 追斬 '+total(e,'verdicts')+
    ' · 精閃 '+total(e,'evades')+' · 截擊 '+total(e,'intercepts')})
  for(const r of e.samples){
    rows.push({title:station(r),tag:clock(r.ms),detail:pathInfo[r.style].name+' · 結束生命 '+r.hp+
      (r.kind==='puzzle'?' · 殘響 '+r.echoes:' · 格擋 '+r.counters+' · 共鳴 '+r.syncs+
        (e.mode==='break'?' · 破勢 '+r.breaks:''))})
  }
  return {title:title(e),intro:date(e)+' · '+outcome(e)+'。計時包含搜索與解謎，略過選單和事件。',rows,
    actions:[{label:'歷次遠征',page:'history'},{label:'戰誌首頁',page:''}]}
}

function panel(state:Journal,_ctx:Context,page:string):Panel{
  const {recent,current}=state
  const index=/^run:\d+$/.test(page)?Number(page.slice(4)):-1
  if(recent[index])return report(state,index)
  if(page==='history')return {title:'歷次遠征',intro:'新到舊排列。日期依 UTC+8 顯示。',rows:recent.map((e,i)=>({
    title:title(e),tag:date(e),detail:outcome(e),actions:[{label:'查看逐站紀錄',page:'run:'+i}],
  })),actions:[{label:'戰誌首頁',page:''}]}
  const rows:Row[]=[]
  if(current)rows.push({title:'進行中',detail:'已記下 '+current.samples.length+' 站。結算後可查看逐站表現。'})
  const latest=recent[0]
  if(!latest){
    rows.push({title:'第一份戰報',detail:'從星門出發，結算後回來查看每站耗時、剩餘生命與下一項練習。未完成任何房間就撤離不會留下紀錄。'})
  }else{
    rows.push({title:title(latest),tag:'最近一趟',detail:outcome(latest),
      actions:[{label:'查看逐站紀錄',page:'run:0',primary:true}]},drill(latest),pace(latest,recent.slice(1)))
    for(const mode of ['classic','break'] as const){
      const runs=recent.filter(e=>e.mode===mode&&e.target===latest.target&&complete(e))
      if(!runs.length)continue
      const wins=runs.filter(e=>e.outcome==='won').length
      const losses=runs.filter(e=>e.outcome==='lost').length
      const floor=mode===latest.mode&&latest.floor?' · 最高挑戰 '+Math.max(...runs.map(e=>e.floor))+' 層':''
      rows.push({title:destinations[latest.target]+' · '+modes[mode],tag:runs.length+' 趟'+floor,
        detail:'通關 '+wins+' · 戰敗 '+losses+' · 撤離 '+(runs.length-wins-losses)})
    }
  }
  return {title:'遠征戰誌',intro:'保留最近 '+limit+' 趟結算。相同地城、層數、戰法與岔路才比較通關時間。',rows,
    actions:latest?[{label:'歷次遠征（'+recent.length+'）',page:'history'}]:[]}
}

export const journal:Feature<Journal>={
  id:'journal',title:'遠征戰誌',summary:'回看逐站戰績，找出下一項練習。',
  fresh:()=>({current:null,recent:[]}),read,panel,
  enter(state,ctx){state.current=track(ctx)},
  cleared(state,ctx,g){
    if(!g.field||!ctx.run)return
    if(state.current?.seed!==ctx.run.seed)state.current=track(ctx)
    const list=state.current.samples
    const kind=g.field.kind
    if(list.some(r=>rooms[r.kind][0]===rooms[kind][0]))return
    list.push({kind,style:g.style,hp:g.health,ms:Math.round(g.time*1000),kills:g.kills,counters:g.counters,
      echoes:g.echoes,syncs:g.syncs,pincers:g.pincers,executions:g.executions,breaks:g.breaks,
      verdicts:g.verdicts,evades:g.evades,intercepts:g.intercepts})
  },
  settle(state,ctx){
    const run=ctx.run,record=state.current
    if(!run||!record||run.step!=='won'&&run.step!=='lost'&&run.step!=='retreat')return
    state.current=null
    if(record.seed!==run.seed||!record.samples.length)return
    state.recent.unshift({at:ctx.now,target:run.deep?'deep':ctx.extra.trail,floor:record.floor,
      mode:ctx.extra.combat,outcome:run.step,samples:record.samples})
    if(state.recent.length>limit)state.recent.pop()
  },
}
