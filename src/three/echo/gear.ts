import type {Action,Boost,Context,Feature,Panel,Row} from './expansion.ts'

export type GearItem={id:number;slot:number;rarity:number;affix:number;temper:number}
export type Gear={nextId:number;items:GearItem[];equipped:number[];dust:number}
export const slotNames=['護腕','胸甲','護符','脛甲'] as const
export const rarityNames=['普通','稀有','史詩','傳說'] as const
export const affixNames=['焰刃','堅壁','和弦','回春'] as const
export const materials=['黑鐵','月銀','星鋼','曙光']
export const sigilColors=[0xff6c29,0x55cbff,0xc087ff,0x5affb1]
export const equippedItems=(g:Gear)=>g.items.filter(i=>g.equipped[i.slot]===i.id)
export function fittingSet(rarity:number,affix?:number):GearItem[]{
  return slotNames.map((_,slot)=>({id:slot+1,slot,rarity,affix:affix??slot,temper:rarity}))
}
const capacity=24, dustLimit=999999999, pageSize=5
const salvage=[1,2,4,8]
const fresh=():Gear=>({nextId:1,items:[],equipped:[0,0,0,0],dust:0})

function check(ok:unknown):asserts ok{
  if(!ok)throw new Error('背包資料不完整，請檢查備份。')
}
const integer=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
function read(raw:unknown):Gear{
  const g=raw as Gear
  check(g&&typeof g==='object'&&!Array.isArray(g)&&Object.keys(g).length===4)
  check(integer(g.nextId)&&g.nextId>0&&integer(g.dust,dustLimit))
  check(Array.isArray(g.items)&&g.items.length<=capacity)
  const ids=new Map<number,number>()
  for(const item of g.items){
    check(item&&typeof item==='object'&&!Array.isArray(item)&&Object.keys(item).length===5)
    check(integer(item.id,g.nextId-1)&&item.id>0&&!ids.has(item.id))
    check(integer(item.slot,3)&&integer(item.rarity,3)&&integer(item.affix,3)&&integer(item.temper,3))
    ids.set(item.id,item.slot)
  }
  check(Array.isArray(g.equipped)&&g.equipped.length===4)
  for(const [slot,id] of g.equipped.entries())check(id===0||ids.get(id)===slot)
  return structuredClone(g)
}

export function itemName(item:GearItem){
  const {slot,rarity,temper,affix}=item
  return affixNames[affix]+'・'+materials[rarity]+slotNames[slot]+(temper?' +'+temper:'')
}
// Both slot and affix use the same stat order. Accumulate integer points
// before converting power/guard to the fractional units used by Duel.
function points(items:GearItem[]):Boost{
  const p=[0,0,0,0]
  for(const item of items){
    p[item.slot]+=1+item.rarity+item.temper
    p[item.affix]+=item.rarity>=2?2:1
  }
  return {power:p[0]/100,guard:p[1]/100,sync:p[2],heal:p[3]}
}
export function itemBoost(item:GearItem):Boost{return points([item])}
function boost(g:Gear){return points(equippedItems(g))}
export function describeBoost(b:Boost){
  return [b.power?'劍擊 +'+Math.round(b.power*100)+'%':'',b.guard?'減傷 +'+Math.round(b.guard*100)+'%':'',
    b.sync?'共鳴傷害 +'+b.sync:'',b.heal?'戰間回復 +'+b.heal:''].filter(Boolean).join('、')||'尚無裝備加成'
}

// Each run has its own stream. Neither a reload nor the contents of the bag
// can change a drop. A permutation prevents duplicate slots within one haul.
function roll(ctx:Context){
  const run=ctx.run!
  let seed=run.seed
  const next=(n:number)=>{
    seed=(seed+0x9e3779b9)>>>0
    let x=Math.imul(seed^(seed>>>16),0x21f0aaad)
    x=Math.imul(x^(x>>>15),0x735a2d97)
    return ((x^(x>>>15))>>>0)%n
  }
  const start=next(4),stride=next(2)?3:1
  const deep=run.deep||ctx.extra.trail==='spire'
  const count=Math.min(3,run.route.filter(room=>
    room==='chapel'||room==='skirmish'||room==='tower'||room==='elite').length)
  const haul:GearItem[]=[]
  for(let i=0;i<count+Number(run.step==='won');i++){
    const n=next(100)
    const tier=deep?(n<4?3:n<25?2:n<70?1:0):(n<1?3:n<10?2:n<40?1:0)
    const rarity=i<count?tier:Math.max(deep?2:1,tier)
    haul.push({id:0,slot:(start+i*stride)%4,rarity,affix:next(4),temper:0})
  }
  return haul.sort((a,b)=>b.rarity-a.rarity)
}
function settle(g:Gear,ctx:Context){
  if(!ctx.run||!['lost','retreat','won'].includes(ctx.run.step))return
  const haul=roll(ctx)
  if(!haul.length)return
  let kept=0
  const before=g.dust
  for(const item of haul){
    if(g.items.length<capacity&&g.nextId<Number.MAX_SAFE_INTEGER){
      item.id=g.nextId++
      g.items.push(item)
      kept++
    }else g.dust=Math.min(dustLimit,g.dust+salvage[item.rarity])
  }
  const summary=kept?'裝備 +'+kept+'（最高'+rarityNames[haul[0].rarity]+'）':''
  return summary+(kept<haul.length?'背包已滿，分解 '+(haul.length-kept)+' 件，星屑 +'+(g.dust-before):'')
}
function act(g:Gear,ctx:Context,command:string){
  if(ctx.run)throw new Error('請先結算遠征，再更換或分解裝備。')
  const match=/^(equip|remove|salvage):([1-9]\d*)$/.exec(command)
  const item=match&&g.items.find(i=>String(i.id)===match[2])
  if(!item||!match)throw new Error('找不到這件裝備。')
  const equipped=g.equipped[item.slot]===item.id
  if(match[1]==='equip'&&!equipped){
    g.equipped[item.slot]=item.id
    return '已裝備 '+itemName(item)
  }
  if(match[1]==='remove'&&equipped){
    g.equipped[item.slot]=0
    return '已卸下 '+itemName(item)
  }
  if(match[1]==='salvage'&&!equipped){
    const dust=salvage[item.rarity]
    if(g.dust+dust>dustLimit)throw new Error('星屑已滿，請先使用星屑。')
    g.items.splice(g.items.indexOf(item),1)
    g.dust+=dust
    return '已分解 '+itemName(item)+'，星屑 +'+dust
  }
  throw new Error('裝備狀態已變更，請重新選擇。')
}

function panel(g:Gear,ctx:Context,page:string):Panel{
  const intro='裝備 '+g.items.length+' / '+capacity+'　星屑 '+g.dust+
    (ctx.run?'　遠征途中僅供查看':g.items.length===capacity?'　背包已滿，新掉落會自動分解':'')
  const summary={label:'裝備總覽',page:''}
  if(page==='help')return {
    title:'拾取與分解',intro,actions:[summary],rows:[
      {title:'打通戰鬥房',detail:'每次遠征前 3 間清完的戰鬥房各掉落 1 件。結算時領取，戰敗或撤離仍保留。'},
      {title:'擊敗首領',detail:'額外掉落 1 件，至少為稀有。深層與高塔至少為史詩。同趟不會掉落重複部位。'},
      {title:'保留高品質裝備',detail:'每趟先收下品質較高的掉落，放不下的新裝備自動分解。已收進背包的裝備不會被取代。'},
      {title:'收集星屑',detail:'普通、稀有、史詩、傳說依序分解為 1、2、4、8 星屑。前往星屑工坊可淬鍊裝備或重鑄詞綴。'}
    ]
  }
  const match=/^(all|[0-3]):(\d+)$/.exec(page)
  if(!match){
    const rows=slotNames.map((name,slot):Row=>{
      const items=g.items.filter(i=>i.slot===slot)
      const worn=items.find(i=>i.id===g.equipped[slot])
      return {piece:worn,title:worn?itemName(worn):name+'　未裝備',tag:worn?rarityNames[worn.rarity]:name,
        detail:worn?describeBoost(itemBoost(worn)):items.length?'有裝備可穿戴':'遠征結算時取得',
        actions:items.length?[{label:'查看'+name+'（'+items.length+'）',page:slot+':0'}]:[]}
    })
    return {title:'裝備背包',intro:intro+'　'+describeBoost(boost(g)),rows,
      actions:[{label:'全部裝備',page:'all:0',disabled:!g.items.length},{label:'拾取與分解',page:'help'}]}
  }
  const key=match[1]
  const list=g.items.filter(i=>key==='all'||String(i.slot)===key).sort((a,b)=>
    Number(g.equipped[b.slot]===b.id)-Number(g.equipped[a.slot]===a.id)||
    b.rarity-a.rarity||b.temper-a.temper||b.id-a.id)
  const pages=Math.max(1,Math.ceil(list.length/pageSize)),index=Math.min(Number(match[2]),pages-1)
  const rows=list.slice(index*pageSize,(index+1)*pageSize).map((item):Row=>{
    const worn=g.equipped[item.slot]===item.id
    const actions:Action[]=[{label:worn?'卸下':'裝備',primary:!worn,disabled:!!ctx.run,
      command:(worn?'remove:':'equip:')+item.id,page}]
    if(!worn)actions.push({label:'分解 +'+salvage[item.rarity]+' 星屑',disabled:!!ctx.run,
      command:'salvage:'+item.id,page,confirm:'確定分解「'+itemName(item)+'」？'+
        (item.temper?'淬鍊等級將消失，已投入的材料不會退還。':'分解後無法復原。')})
    return {piece:item,title:itemName(item),tag:(worn?'穿戴中 · ':'')+rarityNames[item.rarity],
      detail:describeBoost(itemBoost(item)),actions}
  })
  if(!rows.length)rows.push({title:'目前沒有裝備',detail:'完成戰鬥房後回城結算，就能領取掉落。'})
  const actions:Action[]=[summary]
  if(index>0)actions.push({label:'上一頁',page:key+':'+(index-1)})
  if(index<pages-1)actions.push({label:'下一頁',page:key+':'+(index+1)})
  return {title:(key==='all'?'全部裝備':slotNames[Number(key)])+(pages>1?'　'+(index+1)+' / '+pages:''),
    intro,rows,actions}
}

export const gear:Feature<Gear>={
  id:'gear',title:'裝備背包',summary:'穿戴遠征戰利品，分解備用品取得星屑。',
  fresh,read,panel,act,settle,boost
}
