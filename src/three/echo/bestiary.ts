import type {Species} from './combat.ts'
import type {Feature,Panel} from './expansion.ts'
import {emptyReward,grant} from './progression.ts'

// Two encounters use an existing rig but deserve their own field notes.
type Foe=Species|'elite'|'tide'
const notes:Record<Foe,[name:string,location:string,tactic:string]>={
  warden:['盾衛','溺鐘地城的淹水禮拜堂','正面斬擊容易被盾擋下，繞背再出劍。破勢戰鬥中可引他衝向石柱，側滾讓他撞暈。'],
  hound:['骨犬','溺鐘地城的淹水禮拜堂','骨犬跑得快，揮爪前的預警很短。先後退把牠引離守軍，再回身格擋。'],
  archer:['弓手','溺鐘地城的淹水禮拜堂','石柱能攔下箭矢。等箭撞上柱子，趁弓手再度拉弓前貼近。'],
  lancer:['長槍兵','第一道岔路的沉沒迴廊','槍尖鎖定直線時，往側面翻滾。直往後退仍會留在槍線上。'],
  oracle:['術士','溺鐘地城的失落鐘樓','術士起手時，咒圈就鎖定你當時的位置。看見腳下紅圈就移開，再趁空檔近身。'],
  elite:['精英盾衛','第二道岔路的精英討伐','先清掉兩側護衛，記下四秒劍影。重演正面斬擊時從背後出劍，夾擊破甲。'],
  astron:['深淵鑄王','溺鐘地城的深淵鑄爐','換階段時離開腳下的熔印，爆發無法格擋。踩亮噴口後把鑄王引進去。'],
  tide:['霜潮領主','霜潮遺跡的最後一戰','回潮會鎖定你或殘響，原地爆發兩次。引領主進圈後翻滾撤離，等第二擊再回身。'],
}
const foes=Object.keys(notes) as Foe[]
const marks=['未遭遇','已目擊','已擊倒'] as const
export type Bestiary={
  encounters:Record<Foe,0|1|2>
  best:{counters:number;pincers:number;executions:number;breaks:number}
  claimed:string[]
}
const defeated=(s:Bestiary)=>foes.filter(k=>s.encounters[k]===2).length
const awards=[
  ['scout','初次巡獵','擊倒 3 種敵人',defeated,3,15,1],
  ['guard','滴水不漏','單房完美格擋 2 次',s=>s.best.counters,2,20,1],
  ['flank','雙影合圍','單房與殘響夾擊 1 次',s=>s.best.pincers,1,20,1],
  ['finish','最後一劍','單房以共鳴處決 1 名敵人',s=>s.best.executions,1,20,1],
  ['break','碎鐵','單房破勢 2 次，需開啟破勢戰鬥',s=>s.best.breaks,2,25,1],
  ['atlas','末頁落款','擊倒圖鑑中的全部敵人',defeated,foes.length,50,3],
] satisfies [id:string,name:string,goal:string,score:(s:Bestiary)=>number,target:number,gold:number,shards:number][]

function fresh():Bestiary{
  return {
    encounters:{warden:0,hound:0,archer:0,lancer:0,oracle:0,elite:0,astron:0,tide:0},
    best:{counters:0,pincers:0,executions:0,breaks:0},
    claimed:[],
  }
}
function exact(value:unknown,shape:object){
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===Object.keys(shape).length&&Object.keys(shape).every(k=>Object.hasOwn(value,k))
}
function read(raw:unknown):Bestiary{
  const s=raw as Bestiary,empty=fresh()
  if(!exact(s,empty)||!exact(s.encounters,empty.encounters)||!exact(s.best,empty.best)||
    !foes.every(k=>[0,1,2].includes(s.encounters[k]))||
    !Object.values(s.best).every(n=>Number.isSafeInteger(n)&&n>=0)||
    !defeated(s)&&Object.values(s.best).some(n=>n>0)||
    !Array.isArray(s.claimed)||s.claimed.length>awards.length||new Set(s.claimed).size!==s.claimed.length||
    !Array.from(s.claimed).every(id=>awards.some(([key,,,score,target])=>key===id&&score(s)>=target))){
    throw new Error('魔物圖鑑紀錄不一致')
  }
  return {encounters:{...s.encounters},best:{...s.best},claimed:[...s.claimed]}
}
const price=(gold:number,shards:number)=>gold+' 金幣 · '+shards+' 星砂'
function trophies(s:Bestiary,busy:boolean):Panel{
  return {
    title:'狩獵成就',
    intro:'單房紀錄只計入清場戰鬥。每項成就可在遠征結算後領取一次。',
    actions:[{label:'返回圖鑑',page:''}],
    rows:awards.map(([id,title,goal,score,target,gold,shards])=>{
      const value=score(s),earned=value>=target,claimed=s.claimed.includes(id)
      return {
        title,detail:goal+'　·　'+price(gold,shards),
        tag:claimed?'已領取':earned?(busy?'結算後可領':'可領取'):value+' / '+target,
        progress:[Math.min(value,target),target],
        actions:earned&&!claimed?[{label:'領取獎勵',command:'claim:'+id,page:'awards',disabled:busy,primary:true}]:[],
      }
    }),
  }
}

export const bestiary:Feature<Bestiary>={
  id:'bestiary',title:'魔物圖鑑',summary:'辨識敵招，查閱弱點與狩獵成就。',
  fresh,read,
  // Save entry is replayable. Only the committed room result may reveal
  // foes. Marks and personal bests are monotone, including on a replay.
  cleared(s,ctx,g){
    if(!ctx.run||!g.field||g.field.kind==='puzzle'||g.seed!==ctx.run.seed||
      (g.mode!=='lost'&&g.mode!=='won'&&g.mode!=='choice'))return
    for(const m of g.enemies){
      const id=m.kind==='warden'&&m.elite?'elite':m.kind==='astron'&&ctx.extra.trail==='reef'?'tide':m.kind
      if(m.hp===0)s.encounters[id]=2
      else if(!s.encounters[id])s.encounters[id]=1
    }
    if(g.mode==='lost'||!g.enemies.length||g.enemies.some(m=>m.hp>0))return
    for(const k of Object.keys(s.best) as (keyof Bestiary['best'])[])s.best[k]=Math.max(s.best[k],g[k])
  },
  panel(s,ctx,page){
    if(page==='awards')return trophies(s,!!ctx.run)
    const seen=foes.filter(k=>s.encounters[k]>0).length
    const pending=awards.filter(([id,,,score,target])=>score(s)>=target&&!s.claimed.includes(id)).length
    return {
      title:'魔物圖鑑',
      intro:'遭遇 '+seen+' / '+foes.length+'　·　擊倒 '+defeated(s)+' / '+foes.length+'　·　清場或戰敗後解鎖敵情。',
      actions:[{label:'狩獵成就'+(pending?' · '+pending+' 待領':''),page:'awards',primary:!!pending}],
      rows:foes.map((id,i)=>{
        const [name,place,tactic]=notes[id],mark=s.encounters[id]
        return {title:mark?name:'未識別敵人 '+(i+1),detail:mark?tactic:'線索　'+place,tag:marks[mark]}
      }),
    }
  },
  act(s,ctx,command){
    const award=awards.find(([id])=>command==='claim:'+id)
    if(!award||ctx.run)throw new Error('請先結束遠征，再領取有效成就。')
    const [id,name,,score,target,gold,shards]=award
    if(s.claimed.includes(id)||score(s)<target)throw new Error('這項成就目前無法領取。')
    grant(ctx.profile,{...emptyReward(),gold,shards})
    s.claimed.push(id)
    return name+'　獲得 '+price(gold,shards)
  },
}
