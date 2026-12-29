import type {Action,Context,Feature,Panel} from './expansion.ts'
import type {Arsenal} from './arsenal.ts'
import type {EvolutionLook} from './evolutionLook.ts'
import {affixNames,equippedItems,itemName,slotNames,type Gear,type GearItem} from './gear.ts'
import {isWeapon,weaponIds,weapons,type WeaponId} from './weapons.ts'

export const gemNames=['火榴石','海藍石','紫晶','翠玉'] as const
export const skinNames=['原貌','熾金','霜月','紫曜'] as const
const skinFees=[[0,0],[35,1],[55,2],[80,3]] as const
const gemPrice=25
const slots=[0,1,2,3]
const stats=['攻擊','減傷','共鳴傷害','戰間回復']
const legends=[
  ['先鋒','開戰時首記普攻直接施展強化第三擊。'],
  ['晨盾','首次受傷後若仍存活，回復 8 點生命。'],
  ['凝時','首次召出殘響時，敵人速度減半 1.5 秒。'],
  ['飛踏','首次翻滾立刻重置翻滾冷卻。'],
]
// Sockets belong to body slots. Swapping or salvaging a piece can neither
// copy nor destroy its gem. Empty slots reserve their gem without a buff.
export type Evolution={
  owned:number[]
  gems:number[]
  unlocked:boolean[]
  skins:Record<WeaponId,number>
}
const fresh=():Evolution=>({
  owned:[1,0,0,0],gems:[-1,-1,-1,-1],unlocked:[true,false,false,false],
  skins:{sword:0,twins:0,greatsword:0,spear:0,staff:0},
})
const available=(s:Evolution,id:number)=>s.owned[id]-s.gems.filter(g=>g===id).length
const index=(n:number)=>Number.isInteger(n)&&n>=0&&n<4
function check(ok:unknown):asserts ok{
  if(!ok)throw new Error('裝備進化紀錄不完整，請檢查備份。')
}
function read(raw:unknown):Evolution{
  const s=raw as Evolution
  check(s&&typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).length===4&&
    ['owned','gems','unlocked','skins'].every(k=>Object.hasOwn(s,k)))
  for(const a of [s.owned,s.gems,s.unlocked])check(Array.isArray(a)&&a.length===4)
  for(const i of slots){
    check(Number.isInteger(s.owned[i])&&s.owned[i]>=0&&s.owned[i]<=4&&available(s,i)>=0)
    check(s.gems[i]===-1||index(s.gems[i]))
    check(typeof s.unlocked[i]==='boolean')
  }
  check(s.owned[0]>=1&&s.unlocked[0])
  check(s.skins&&typeof s.skins==='object'&&!Array.isArray(s.skins)&&Object.keys(s.skins).length===weaponIds.length)
  for(const id of weaponIds)check(Object.hasOwn(s.skins,id)&&index(s.skins[id])&&s.unlocked[s.skins[id]])
  return structuredClone(s)
}
export function checkEvolution(data:Record<string,unknown>){
  const {levels}=data.arsenal as Arsenal
  const {skins}=data.evolution as Evolution
  for(const id of weaponIds)check(levels[id]>=0||skins[id]===0)
}

function equipped(data:Record<string,unknown>){
  return equippedItems(data.gear as Gear)
}
function counts(worn:GearItem[]){
  return slots.map(id=>worn.filter(i=>i.affix===id).length)
}
function bonuses(s:Evolution,worn:GearItem[]){
  const sets=counts(worn).map(n=>n===4?6:n>=2?3:0)
  const gems=[0,0,0,0]
  for(const i of worn)if(s.gems[i.slot]>=0)gems[s.gems[i.slot]]+=2
  const [power,guard,sync,heal]=sets.map((value,i)=>value+gems[i])
  return {sets,gems,total:{power:power/100,guard:guard/100,sync,heal}}
}

export function evolutionLook(data:Record<string,unknown>,weapon?:WeaponId):EvolutionLook{
  const s=data.evolution as Evolution
  const worn=equipped(data)
  const match=counts(worn),top=Math.max(...match)
  return {
    skin:s.skins[weapon??(data.arsenal as Arsenal).equipped],
    gems:slots.map(i=>worn.some(p=>p.slot===i)?s.gems[i]:-1),
    legendary:slots.map(i=>worn.some(p=>p.slot===i&&p.rarity===3)),
    set:top===4?4:top>=2?2:0,setAffix:top>=2?match.indexOf(top):undefined,
  }
}
export function previewEvolution(skin:number,gem?:number):EvolutionLook{
  const single=gem!==undefined&&index(gem)
  return {skin:index(skin)?skin:0,gems:slots.map(i=>single?gem:i),legendary:slots.map(()=>true),
    set:single?4:0,setAffix:single?gem:undefined}
}

function act(s:Evolution,ctx:Context,command:string){
  if(ctx.run)throw new Error('請先結算遠征。')
  const p=ctx.profile,armory=ctx.extra.data.arsenal as Arsenal
  for(const i of slots){
    if(command==='buy:'+i+':'+s.owned[i]&&s.owned[i]<4){
      if(p.gold<gemPrice)throw new Error('金幣不足。')
      p.gold-=gemPrice;s.owned[i]++
      return '已購入'+gemNames[i]+'。'
    }
    if(i&&!s.unlocked[i]&&command==='unlock:'+i){
      const [gold,shards]=skinFees[i]
      if(p.gold<gold||p.shards<shards)throw new Error('金幣或星砂不足。')
      p.gold-=gold;p.shards-=shards;s.unlocked[i]=true
      return '已解鎖「'+skinNames[i]+'」，所有武器都可使用。'
    }
    for(const gem of [-1,...slots]){
      if(command!=='socket:'+i+':'+gem+':'+s.gems[i]||s.gems[i]===gem)continue
      if(gem>=0&&(!equipped(ctx.extra.data).some(item=>item.slot===i)||available(s,gem)<1))
        throw new Error('請先穿戴裝備，並確認有可用寶石。')
      s.gems[i]=gem
      return slotNames[i]+(gem<0?'的寶石已拆回庫存。':'已鑲嵌'+gemNames[gem]+'。')
    }
    for(const id of weaponIds)if(command==='wear:'+id+':'+i&&s.unlocked[i]&&armory.levels[id]>=0&&s.skins[id]!==i){
      s.skins[id]=i
      return weapons[id].name+'已切換為'+skinNames[i]+'。'
    }
  }
  throw new Error('裝備狀態已變更，請重新選擇。')
}

const amount=(i:number,n:number)=>n+(i<2?'%':'')
const gain=(i:number,n:number)=>stats[i]+' +'+amount(i,n)
const home:Action={label:'進化總覽',page:''}
const gear:Action={label:'裝備背包',page:'@gear'}
const details:Action={label:'數值明細',page:'stats'}
const pageAction=(label:string,page:string):Action=>({label,page,primary:true})

function panel(s:Evolution,ctx:Context,page:string):Panel{
  const data=ctx.extra.data,arm=data.arsenal as Arsenal
  const worn=equipped(data),bySlot=slots.map(i=>worn.find(p=>p.slot===i))
  const {sets,gems}=bonuses(s,worn),match=counts(worn)
  const locked=!!ctx.run
  const {gold,shards}=ctx.profile
  if(page==='sets')return {
    title:'套裝共鳴',intro:'同詞綴穿滿兩件或四件即可生效，品質不限。四件取代兩件效果，兩組不同的兩件效果可並用。',
    actions:[home,gear,{label:'重鑄詞綴',page:'@craft'},details],
    rows:slots.map(i=>({
      art:4+i,title:affixNames[i],tag:match[i]+' / 4 件'+(sets[i]?'　'+gain(i,sets[i]):''),
      progress:[match[i],4],detail:'兩件 '+gain(i,3)+'　四件 '+gain(i,6)+'。已穿戴 '+
        (worn.filter(p=>p.affix===i).map(p=>slotNames[p.slot]).join('、')||'無'),
    })),
  }
  if(page==='gems')return {
    title:'寶石鑲嵌',intro:'每個部位可放一顆寶石。換裝會保留鑲嵌，未穿戴時暫停生效。替換或拆卸免費，原石退回庫存。',
    actions:[home,gear,details],
    rows:slots.map(i=>{
      const gem=s.gems[i],piece=bySlot[i]
      return {piece,art:!piece&&gem>=0?gem:undefined,title:slotNames[i],
        tag:gem<0?'空槽':gemNames[gem]+(piece?'　'+gain(gem,2):' · 暫停'),
        detail:piece?itemName(piece):'未穿戴。可先選購寶石。',
        actions:[pageAction(gem<0?'選擇寶石':'更換或拆卸','socket:'+i)]}
    }),
  }
  const socket=/^socket:([0-3])$/.exec(page)
  if(socket){
    const slot=Number(socket[1]),old=s.gems[slot]
    const actions:Action[]=[{label:'返回部位',page:'gems'},gear]
    if(old>=0)actions.push({label:'拆下'+gemNames[old],command:'socket:'+slot+':-1:'+old,disabled:locked})
    return {
      title:slotNames[slot]+' · '+(old<0?'空槽':gemNames[old]),actions,
      intro:(bySlot[slot]?'換石會退回原石。':'請先穿戴'+slotNames[slot]+'再鑲嵌。')+'每種最多持有四顆。',
      rows:slots.map(i=>{
        const free=available(s,i)
        const actions:Action[]=[]
        if(old!==i&&free&&bySlot[slot])actions.push({
          label:old<0?'鑲嵌':'替換',command:'socket:'+slot+':'+i+':'+old,disabled:locked,primary:true})
        if(s.owned[i]<4)actions.push({label:'購買 · '+gemPrice+' 金幣',command:'buy:'+i+':'+s.owned[i],
          disabled:locked||gold<gemPrice,confirm:'花費 '+gemPrice+' 金幣購買一顆'+gemNames[i]+'？'})
        return {title:gemNames[i],art:i,tag:old===i?'本槽使用中':gain(i,2),
          detail:gain(i,2)+'。持有 '+s.owned[i]+' 顆，可用 '+free+' 顆。',actions}
      }),
    }
  }
  if(page==='skins')return {
    title:'武器幻化',intro:'外觀解鎖後全武器共用，每把武器分開保存。只改變材質與光色，傷害、招式和攻擊範圍不變。',
    actions:[home,{label:'前往武器庫',page:'@arsenal'}],
    rows:weaponIds.map(id=>({
      art:8+s.skins[id],title:weapons[id].name,tag:arm.equipped===id?'已裝備':arm.levels[id]<0?'未持有':'已持有',
      detail:arm.levels[id]<0?'先從地城取得或到武器庫鍛造。':'目前外觀 · '+skinNames[s.skins[id]],
      actions:arm.levels[id]<0?[]:[pageAction('選擇外觀','skin:'+id)],
    })),
  }
  const id=page.slice(5)
  if(page.startsWith('skin:')&&isWeapon(id)&&arm.levels[id]>=0)return {
    title:weapons[id].name+' · 幻化',intro:'解鎖後可免費切換或還原。'+(arm.equipped!==id?'裝備這把武器後即可看到外觀。':'回到聖所即可看到變化。'),
    actions:[{label:'返回武器清單',page:'skins'},{label:'前往武器庫',page:'@arsenal'}],
    rows:slots.map(i=>{
      const [cost,ore]=skinFees[i],using=s.skins[id]===i
      const fee=cost+' 金幣、'+ore+' 星砂'
      return {art:8+i,title:skinNames[i],tag:using?'使用中':s.unlocked[i]?'已解鎖':fee,
        detail:['武器原有材質與光色。','暖金金屬與熔火光。','冷銀金屬與冰藍光。','深紫金屬與紫晶光。'][i],
        actions:using?[]:s.unlocked[i]?[{label:i?'套用':'還原',command:'wear:'+id+':'+i,primary:true,disabled:locked}]:
          [{label:'解鎖',command:'unlock:'+i,disabled:locked||gold<cost||shards<ore,
            confirm:'花費 '+fee+' 為所有武器解鎖「'+skinNames[i]+'」？'}]}
    }),
  }
  if(page==='legend')return {
    title:'傳說之力',intro:'穿戴傳說品質的裝備即可啟動，與詞綴無關。每間戰鬥房各觸發一次，解謎房除外。',
    actions:[home,gear],
    rows:slots.map(i=>({art:12+i,title:slotNames[i]+' · '+legends[i][0],
      tag:bySlot[i]?.rarity===3?'已啟動':'未啟動',detail:legends[i][1]})),
  }
  const capped=ctx.capped?.(),base=ctx.capped?.('evolution')
  const actual=slots.map((i)=>{
    const key=(['power','guard','sync','heal'] as const)[i]
    return capped&&base?Math.round((capped[key]-base[key])*(i<2?100:1)):sets[i]+gems[i]
  })
  if(page==='stats')return {
    title:'進化增益',intro:'實得值已扣除超過手冊上限的部分。鐵匠鋪與星盤的加成另外計算。',
    actions:[home,{label:'查看套裝',page:'sets'},{label:'調整寶石',page:'gems'}],
    rows:slots.map(i=>({
      art:i,title:stats[i],tag:'實得 +'+amount(i,actual[i]),
      detail:'套裝 +'+amount(i,sets[i])+'　寶石 +'+amount(i,gems[i])+'　手冊上限 '+amount(i,[30,25,30,30][i])+
        (actual[i]<sets[i]+gems[i]?'。已達上限，可改配其他屬性。':''),
    })),
  }
  const active=match.findIndex(n=>n>=2)
  return {
    title:'裝備進化',intro:'套裝與寶石實得　'+(slots.filter(i=>actual[i]).map(i=>gain(i,actual[i])).join('、')||'目前無額外加成'),
    actions:[details,gear,{label:'星屑工坊',page:'@craft'}],
    rows:[
      {art:4+Math.max(0,active),title:'套裝共鳴',tag:sets.filter(Boolean).length+' 組生效',
        detail:'同詞綴穿戴兩件或四件會額外強化對應屬性。',actions:[pageAction('查看套裝','sets')]},
      {art:s.gems.find(n=>n>=0)??0,title:'寶石鑲嵌',tag:s.gems.filter(n=>n>=0).length+' / 4 槽',
        detail:'初次贈送一顆火榴石。寶石可購買、替換或免費拆卸。',actions:[pageAction('鑲嵌寶石','gems')]},
      {art:8+s.skins[arm.equipped],title:'武器幻化',tag:weapons[arm.equipped].name+' · '+skinNames[s.skins[arm.equipped]],
        detail:'解鎖武器材質與光色，隨時還原。',actions:[pageAction('選擇外觀','skins')]},
      {art:12,title:'傳說之力',tag:worn.filter(i=>i.rarity===3).length+' / 4 件',
        detail:'每個部位都有專屬的戰鬥效果。',actions:[pageAction('查看傳說','legend')]},
    ],
  }
}

export const evolution:Feature<Evolution>={
  id:'evolution',title:'裝備進化',summary:'搭配同詞綴套裝、鑲嵌寶石、幻化武器，啟動傳說之力。',
  fresh,read,act,panel,
  boost:(s,ctx)=>bonuses(s,equipped(ctx.extra.data)).total,
  setup(_,ctx,g){
    if(g.field?.kind==='puzzle')return
    const legendary=equipped(ctx.extra.data).filter(i=>i.rarity===3).map(i=>i.slot)
    if(!legendary.length)return
    if(legendary.includes(0))g.riposte=true
    let shield=legendary.includes(1),time=legendary.includes(2),step=legendary.includes(3)
    if(!shield&&!time&&!step)return
    // Retain the reef's tide simulation. Every trigger is local to this room.
    const previous=g.onEnemyTick
    let hp=g.health
    g.onEnemyTick=dt=>{
      previous?.(dt)
      if(g.health<=0)return
      if(shield&&g.health<hp){shield=false;g.heal(8)}
      if(time&&g.echoes){time=false;g.slow(1.5)}
      if(step&&g.dashCD>0){step=false;g.dashCD=0}
      hp=g.health
    }
  },
}
