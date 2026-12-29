// The hub and the save layer share these rules. Nothing in this module touches
// storage, the DOM or the combat clock.
export type Reward={
  gold:number; shards:number; kills:number; syncs:number; elites:number
  puzzles:number; chests:number; wins:number; deepWins:number
}
export type Profile=Reward & {
  version:1; potions:number; weapon:number; skin:number
  talents:number[]; claimed:string[]
}
export type Facility='forge'|'stars'|'merchant'|'quests'
export type Offer={
  id:string; name:string; detail:string; action:string; cost:string; disabled:string; progress:string
  branch?:string; rank?:number; max?:number; requires?:string; locked?:boolean; skin?:number
}

export const skinNames=['曙光','寒星','緋焰'] as const
const skinHints=['初始金色劍光','武器鍛造至 +2 解鎖青色劍光','通關深層地城解鎖緋紅劍光']
const weaponCosts=[[45,1],[85,3],[145,5],[205,7],[280,10]] as const
const potionLimit=9
type Bonus={power:number;guard:number;sync:number;heal:number}
type Star={
  branch:string; name:string; parent?:number; costs:readonly number[]
  stat:keyof Bonus; amount:number
}
// Index is stable in the save. A second-tier star only needs two ranks in
// the first, leaving the player a choice between depth and breadth.
const stars:Star[]=[
  {branch:'日輪',name:'劍鋒',costs:[1,2,3],stat:'power',amount:3},
  {branch:'日輪',name:'烈鳴',costs:[3,5,7],stat:'sync',amount:2,parent:0},
  {branch:'月冠',name:'銀甲',costs:[1,2,3],stat:'guard',amount:3},
  {branch:'月冠',name:'月泉',costs:[3,5,7],stat:'heal',amount:5,parent:2},
  {branch:'雙星',name:'和聲',costs:[1,2,3],stat:'sync',amount:3},
  {branch:'雙星',name:'星盾',costs:[3,5,7],stat:'guard',amount:2,parent:4},
]
const stats={power:'劍擊傷害',guard:'傷害減免',sync:'共鳴傷害',heal:'戰間回復'}
const prerequisite=2
const quests=[
  ['patrol','引路人 維恩','掃清入口','擊倒敵人','kills',3,30,1],
  ['treasure','商人 蘿雅','遺落的貨箱','開啟寶箱','chests',1,25,2],
  ['riddle','引路人 維恩','解開封印','破解謎題','puzzles',1,40,2],
  ['hunt','鐵匠 奧林','強敵試煉','擊倒精英','elites',1,45,2],
  ['duet','引路人 維恩','雙聲協奏','觸發共鳴','syncs',5,35,2],
  ['victory','鐵匠 奧林','鑄爐熄火','通關地城','wins',1,80,4],
  ['master','鐵匠 奧林','鍛造之道','武器鍛造等級','weapon',3,60,3],
  ['veteran','商人 蘿雅','重開商路','擊倒敵人','kills',50,110,5],
  ['depths','引路人 維恩','深層凱旋','通關深層地城','deepWins',1,150,7],
] as const

export function emptyReward():Reward{
  return {gold:0,shards:0,kills:0,syncs:0,elites:0,puzzles:0,chests:0,wins:0,deepWins:0}
}
export function freshProfile():Profile{
  return {...emptyReward(),version:1,gold:50,shards:1,potions:0,weapon:0,skin:0,
    talents:stars.map(()=>0),claimed:[]}
}
const counters=Object.keys(emptyReward()) as (keyof Reward)[]
const fields=Object.keys(freshProfile())
const amount=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
function unlocked(p:Profile,skin:number){
  return skin===0||skin===1&&p.weapon>=2||skin===2&&p.deepWins>0
}
function eligible(p:Profile,{parent}:Star){
  return parent===undefined||p.talents[parent]>=prerequisite
}

// Refuse incomplete, future or inconsistent saves. The caller decides how to
// recover; returning a new game here could overwrite the only good copy.
export function readProfile(raw:unknown):Profile{
  const p=(typeof raw==='string'?JSON.parse(raw):raw) as Profile
  if(!p||typeof p!=='object'||Array.isArray(p)||p.version!==1)
    throw new Error('無法辨識星界聖所存檔版本')
  if(Object.keys(p).length!==fields.length||!fields.every(key=>Object.hasOwn(p,key))||
    !counters.every(k=>amount(p[k]))||p.deepWins>p.wins||
    !amount(p.weapon,weaponCosts.length)||!amount(p.potions,potionLimit)||!unlocked(p,p.skin)||
    !Array.isArray(p.talents)||p.talents.length!==stars.length||
    !stars.every((s,i)=>amount(p.talents[i],s.costs.length)&&(!p.talents[i]||eligible(p,s)))||
    !Array.isArray(p.claimed)||p.claimed.length>quests.length||new Set(p.claimed).size!==p.claimed.length||
    !Array.from(p.claimed).every(id=>quests.some(([key,,,,stat,goal])=>key===id&&p[stat]>=goal)))
    throw new Error('星界聖所存檔資料不完整或不一致')
  return {...p,talents:[...p.talents],claimed:[...p.claimed]}
}
export function grant(p:Profile,reward:Reward){
  // Check the entire reward before incrementing even the first counter.
  if(!counters.every(k=>amount(reward[k])&&amount(p[k]+reward[k]))||reward.deepWins>reward.wins)
    throw new Error('無效的地城獎勵')
  for(const k of counters)p[k]+=reward[k]
}
export function bonuses(p:Profile):Bonus{
  const total={power:p.weapon*4,guard:0,sync:0,heal:0}
  stars.forEach((s,i)=>{total[s.stat]+=p.talents[i]*s.amount})
  return {...total,power:total.power/100,guard:total.guard/100}
}

function price(gold:number,shards:number){
  return [gold&&gold+' 金幣',shards&&shards+' 星砂'].filter(Boolean).join(' · ')
}
type Item=Omit<Offer,'disabled'|'cost'> & Partial<Pick<Offer,'disabled'|'cost'>>
type Action=Offer & {run:()=>void}

// Build presentation and mutation together so a stale click is checked against
// the current costs, prerequisites, inventory and claim status.
function actions(p:Profile,place:Facility):Action[]{
  function item(info:Item,run:()=>void,gold=0,shards=0):Action{
    const missing=price(Math.max(0,gold-p.gold),Math.max(0,shards-p.shards))
    return {...info,cost:info.cost??price(gold,shards),
      disabled:info.disabled||(missing?'尚欠 '+missing:''),
      run(){p.gold-=gold;p.shards-=shards;run()}}
  }
  if(place==='forge'){
    const rank=p.weapon, cost=weaponCosts[rank]
    const forge=item({id:'forge:upgrade',name:'星界大劍',rank,max:weaponCosts.length,
      detail:'每次鍛造使劍擊傷害提高 4%，目前提高 '+rank*4+'%。',
      action:'鍛造',progress:cost?'+'+rank+' → +'+(rank+1):'+'+rank,
      disabled:cost?'':'已達最高等級'},()=>p.weapon++,cost?.[0],cost?.[1])
    const skins=skinNames.map((name,skin)=>{
      const locked=!unlocked(p,skin), worn=skin===p.skin
      return item({id:'forge:skin:'+skin,name,skin,locked,detail:skinHints[skin],action:'換裝',
        progress:'武器外觀',disabled:worn?'使用中':locked?'尚未解鎖':''},()=>{p.skin=skin})
    })
    return [forge,...skins]
  }
  if(place==='stars')return stars.map((s,i)=>{
    const {name,branch,parent,stat,costs}=s, rank=p.talents[i], max=costs.length
    const locked=!eligible(p,s), unit=stat==='power'||stat==='guard'?'%':' 點'
    return item({id:'stars:'+i,name,branch,rank,max,locked,action:'升星',
      requires:parent===undefined?undefined:'stars:'+parent,
      detail:stats[stat]+'每級 +'+s.amount+unit+'，目前 +'+rank*s.amount+unit+'。',
      progress:rank+' / '+max+' 級',disabled:locked?'須先將'+stars[parent!].name+'升至 '+prerequisite+' 級':
        rank===max?'已達最高等級':''},()=>p.talents[i]++,0,costs[rank])
  })
  if(place==='merchant')return [
    item({id:'merchant:potion',name:'星藥',action:'購買',progress:p.potions+' / '+potionLimit+' 瓶',
      detail:'出發自動帶一瓶，瀕死時回復 45 點生命。',
      disabled:p.potions===potionLimit?'藥袋已滿':''},()=>p.potions++,30),
    item({id:'merchant:dust',name:'星砂',action:'兌換',progress:'取得 1 星砂',
      detail:'可用於鍛造武器與提升星盤天賦。',disabled:amount(p.shards+1)?'':'星砂已滿'},()=>p.shards++,60),
    item({id:'merchant:gold',name:'金幣',action:'兌換',progress:'取得 25 金幣',
      detail:'可用於鍛造武器與購買星藥。',disabled:amount(p.gold+25)?'':'金幣已滿'},()=>p.gold+=25,0,1),
  ]
  return quests.map(([key,branch,name,objective,stat,max,gold,shards])=>{
    const rank=Math.min(max,p[stat]), locked=rank<max, claimed=p.claimed.includes(key)
    const full=!amount(p.gold+gold)||!amount(p.shards+shards)
    return item({id:'quests:'+key,name,branch,rank,max,locked,
      detail:objective+'　'+rank+' / '+max,progress:rank+' / '+max,
      action:'領取',cost:'獎勵 '+price(gold,shards),
      disabled:claimed?'已領取':locked?'未完成':full?'貨幣已滿':''},()=>{
        p.claimed.push(key)
        p.gold+=gold
        p.shards+=shards
      })
  })
}
export function offers(p:Profile,place:Facility):Offer[]{
  return actions(p,place).map(({run,...info})=>info)
}
export function applyAction(p:Profile,id:string):boolean{
  const place=id.split(':',1)[0]
  if(place!=='forge'&&place!=='stars'&&place!=='merchant'&&place!=='quests')return false
  const action=actions(p,place).find(a=>a.id===id)
  if(!action||action.disabled)return false
  action.run()
  return true
}
