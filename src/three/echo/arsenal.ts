import type {Context,Feature} from './expansion.ts'
import {isWeapon,weaponIds,weapons,type WeaponId} from './weapons.ts'
import {weaponPanel} from './weaponPanel.ts'

// These ranks belong to individual weapons. The original profile.weapon rank
// remains a separate, shared smithy bonus, also for imported characters.
export type Arsenal={
  equipped:WeaponId
  levels:Record<WeaponId,number> // -1 missing, 0 acquired, +1 through +3 forged
  dropSeeds:number[]
}
const prices=[
  {gold:40,shards:1},
  {gold:50,shards:1},
  {gold:90,shards:3},
  {gold:140,shards:5},
] as const
const fresh=():Arsenal=>({
  equipped:'sword',
  levels:{sword:0,twins:-1,greatsword:-1,spear:-1,staff:-1},
  dropSeeds:[],
})

function check(ok:unknown):asserts ok{
  if(!ok)throw new Error('武器庫資料無效，請檢查存檔。')
}
function read(raw:unknown):Arsenal{
  const s=raw as Arsenal
  check(s&&typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).length===3&&
    ['equipped','levels','dropSeeds'].every(k=>Object.hasOwn(s,k)))
  const {equipped,levels,dropSeeds}=s
  check(isWeapon(equipped)&&levels&&typeof levels==='object'&&!Array.isArray(levels)&&
    Object.keys(levels).length===weaponIds.length)
  for(const id of weaponIds)
    check(Object.hasOwn(levels,id)&&Number.isInteger(levels[id])&&levels[id]>=-1&&levels[id]<prices.length)
  check(levels.sword>=0&&levels[equipped]>=0)
  // A run can award a single new type. The ledger therefore never grows
  // beyond four entries, even after years of play.
  check(Array.isArray(dropSeeds)&&dropSeeds.length<=weaponIds.filter(id=>levels[id]>=0).length-1)
  for(const seed of dropSeeds)check(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff)
  check(new Set(dropSeeds).size===dropSeeds.length)
  return {equipped,levels:{...levels},dropSeeds:[...dropSeeds]}
}

function act(s:Arsenal,ctx:Context,command:string){
  if(ctx.run)throw new Error('請先結算遠征，再換裝或鍛造。')
  const id=command.split(':')[1]
  if(!isWeapon(id))throw new Error('找不到這把武器。')
  const level=s.levels[id],name=weapons[id].name
  if(command==='equip:'+id&&level>=0&&s.equipped!==id){
    s.equipped=id
    return '已裝備'+name+'。'
  }
  // Binding the old rank to the offer prevents double clicks and stale
  // confirmations from purchasing the following, more expensive rank.
  const fee=prices[level+1]
  if(!fee||command!=='forge:'+id+':'+level)throw new Error('武器狀態已變更，請重新選擇。')
  const p=ctx.profile
  if(p.gold<fee.gold||p.shards<fee.shards)throw new Error('金幣或星砂不足。')
  p.gold-=fee.gold
  p.shards-=fee.shards
  s.levels[id]++
  return level<0?'已打造'+name+'，可在武器庫裝備。':name+'已鍛造至 +'+s.levels[id]+'。'
}

function settle(s:Arsenal,ctx:Context){
  const r=ctx.run
  if(!r||!['retreat','lost','won'].includes(r.step)||!r.route.includes('chapel')||s.dropSeeds.includes(r.seed))return
  const missing=weaponIds.filter(id=>s.levels[id]<0)
  if(!missing.length)return
  // One deterministic roll per expedition, independent of the equipment
  // and sigil streams. Clearing the bell tower guarantees a missing type.
  const roll=Math.imul(r.seed^(r.seed>>>16),0x9e3779b1)>>>0
  if(!r.route.includes('tower')&&roll%3!==0)return
  const id=missing[Math.floor(roll/3)%missing.length]
  s.levels[id]=0
  s.dropSeeds.push(r.seed)
  return '拾獲'+weapons[id].name+'，可在武器庫裝備。'
}

export const arsenal:Feature<Arsenal>={
  id:'arsenal',title:'武器庫',summary:'更換武器、查看專屬招式，或消耗金幣與星砂鍛造。',
  fresh,read,act,settle,
  panel:(s,ctx,page)=>weaponPanel(s,ctx,page,prices),
  boost:s=>({power:s.levels[s.equipped]*.02}),
  setup(s,ctx,g){
    if(g.field?.kind!=='puzzle'&&ctx.run?.step!=='puzzle')g.setWeapon(s.equipped)
  },
}
