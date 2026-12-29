import type {Action,Context,Feature,Panel,Row} from './expansion.ts'
import {
  affixNames,rarityNames,slotNames,itemName,itemBoost,describeBoost,
  type Gear,type GearItem,
} from './gear.ts'

// Equipment belongs to the backpack. Keep only workshop history here, so
// equipping or salvaging an item can never leave a second copy in the forge.
export type Craft={tempers:number;reforges:number}

const upgrades=[
  {gold:30,dust:1},
  {gold:70,dust:3},
  {gold:120,dust:6},
] as const
const reforge={gold:50,dust:2}
const pageSize=6
const equipment=(ctx:Context)=>ctx.extra.data.gear as Gear
const worn=(g:Gear,i:GearItem)=>g.equipped[i.slot]===i.id
const describe=(i:GearItem)=>describeBoost(itemBoost(i))
const price=(gold:number,dust:number)=>[
  gold>0?gold+' 金幣':'',dust>0?dust+' 星屑':'',
].filter(Boolean).join('、')
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0

function read(raw:unknown):Craft{
  const c=raw as Craft
  if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).length!==2||
    !Object.hasOwn(c,'tempers')||!Object.hasOwn(c,'reforges')||!count(c.tempers)||!count(c.reforges))
    throw new Error('星屑工坊紀錄損壞')
  return {tempers:c.tempers,reforges:c.reforges}
}

// Derive the preview, payment and mutation from the same offer. Include the
// pre-upgrade stats so an old confirmation cannot buy an unintended rank.
function offers(state:Craft,ctx:Context,i:GearItem){
  const g=equipment(ctx)
  function offer(next:GearItem,kind:keyof Craft,cost:{gold:number;dust:number}){
    const temper=kind==='tempers'
    const label=temper?'淬鍊至 +'+next.temper:'重鑄為「'+affixNames[next.affix]+'」'
    const fee=price(cost.gold,cost.dust)
    const short=price(cost.gold-ctx.profile.gold,cost.dust-g.dust)
    const unavailable=ctx.run?'遠征結束後可用':short?'尚缺 '+short:
      !count(state[kind]+1)?'紀錄已滿':''
    const command=[kind,i.id,i.temper,i.affix,next.affix,state[kind]].join(':')
    const action:Action={
      label:unavailable||label,command,disabled:!!unavailable,primary:temper,
      page:'item:'+i.id,
      confirm:'花費 '+fee+'，將「'+itemName(i)+'」'+label+'？新效果為 '+describe(next)+'。',
    }
    const row:Row={piece:next,title:label,detail:describe(next),tag:fee,actions:[action]}
    return {row,command,apply(){
      if(unavailable)throw new Error(unavailable)
      ctx.profile.gold-=cost.gold
      g.dust-=cost.dust
      i.temper=next.temper
      i.affix=next.affix
      state[kind]++
      return itemName(i)+'　'+describe(i)
    }}
  }
  const choices=[]
  if(i.temper<upgrades.length)
    choices.push(offer({...i,temper:i.temper+1},'tempers',upgrades[i.temper]))
  for(let affix=0;affix<affixNames.length;affix++)
    if(affix!==i.affix)choices.push(offer({...i,affix},'reforges',reforge))
  return choices
}

function panel(state:Craft,ctx:Context,page:string):Panel{
  const g=equipment(ctx)
  const funds=ctx.profile.gold+' 金幣 · '+g.dust+' 星屑'
  const items=[...g.items].sort((a,b)=>Number(worn(g,b))-Number(worn(g,a))||
    b.rarity-a.rarity||b.id-a.id)
  const index=items.findIndex(i=>page==='item:'+i.id)
  const list=(n:number)=>'list:'+n
  if(index>=0){
    const i=items[index]
    return {
      title:itemName(i),
      intro:funds+'。淬鍊提高部位屬性，最高 +3。重鑄替換詞綴並保留淬鍊等級。',
      rows:[
        {piece:i,title:'目前效果',detail:describe(i),tag:i.temper===upgrades.length?'淬鍊已滿':'淬鍊 +'+i.temper},
        ...offers(state,ctx,i).map(o=>o.row),
      ],
      actions:[{label:'返回裝備清單',page:list(Math.floor(index/pageSize))}],
    }
  }
  const pages=Math.ceil(items.length/pageSize)
  const requested=Number(page.split(':')[1])
  const current=page===list(requested)&&count(requested)&&requested<pages?requested:0
  const rows:Row[]=items.slice(current*pageSize,(current+1)*pageSize).map(i=>({
    piece:i,title:itemName(i),tag:(worn(g,i)?'穿戴中 · ':'')+rarityNames[i.rarity]+' '+slotNames[i.slot],
    detail:describe(i),actions:[{label:'選擇加工',page:'item:'+i.id}],
  }))
  if(!items.length)rows.push({title:'尚無裝備',detail:'遠征擊敗守軍並結算取得裝備，到背包分解多餘裝備可獲得星屑。'})
  const actions:Action[]=[]
  if(current>0)actions.push({label:'上一頁',page:list(current-1)})
  if(current+1<pages)actions.push({label:'下一頁',page:list(current+1)})
  return {
    title:'星屑工坊'+(pages>1?'　'+(current+1)+' / '+pages:''),
    intro:funds+'。分解裝備取得星屑。已淬鍊 '+state.tempers+' 次、重鑄 '+state.reforges+' 次。',
    rows,actions,
  }
}

export const craft:Feature<Craft>={
  id:'craft',title:'星屑工坊',summary:'以星屑淬鍊裝備，或指定新的詞綴。',
  fresh:()=>({tempers:0,reforges:0}),read,panel,
  act(state,ctx,command){
    const id=command.split(':')[1]
    const i=equipment(ctx).items.find(item=>String(item.id)===id)
    const order=i&&offers(state,ctx,i).find(o=>o.command===command)
    if(!order)throw new Error('裝備已變更，請重新選擇。')
    return order.apply()
  },
}
