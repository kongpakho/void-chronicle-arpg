import {isWeapon,weaponIds,weapons,type WeaponId} from './weapons.ts'
import type {Action,Context,Feature,Panel,Row} from './expansion.ts'
import type {Arsenal} from './arsenal.ts'

export type TechniqueSpec={
  name:string;detail:string;color:number;cd:number;damage:number;reach:number;radius:number
  ticks:number;hits:readonly number[];threshold:number;bonus:number
  shape:'circle'|'line'|'dash'|'target'|'cone'
  effect:'none'|'heal'|'slow'|'ward'|'stun'
}
export type TechniqueSlot=0|1|2
export type Techniques={
  selected:Record<WeaponId,TechniqueSlot>
  ranks:Record<WeaponId,[number,number,number]>
}

// X occupies slots 0..2. Slot 3 is the weapon's fixed V finisher. Cooldown in
// seconds, hits at 60 Hz, damage per hit, lengths in metres (cone radius is
// the half-angle in radians). The empowered multiplier is 1 + bonus.
const schools:Record<WeaponId,readonly [TechniqueSpec,TechniqueSpec,TechniqueSpec,TechniqueSpec]>={
  sword:[
    {name:'曙光弧刃',detail:'扇形橫掃，震住前方衛兵。',shape:'cone',effect:'stun',color:0xffca57,
      cd:6,damage:64,reach:3.5,radius:1.45,ticks:24,hits:[9],threshold:2,bonus:.35},
    {name:'流星步',detail:'挺劍穿越敵陣，借星光護身。',shape:'dash',effect:'ward',color:0x78eeff,
      cd:8,damage:83,reach:4.8,radius:.92,ticks:27,hits:[11],threshold:3,bonus:.45},
    {name:'返照雙虹',detail:'沿劍鋒送出兩道遠距劍氣。',shape:'line',effect:'none',color:0xff9372,
      cd:9,damage:58,reach:7.2,radius:1.15,ticks:34,hits:[9,22],threshold:4,bonus:.55},
    {name:'日冕劍陣',detail:'展開環形光劍陣，三次掃過四周。',shape:'circle',effect:'heal',color:0xffe68d,
      cd:0,damage:83,reach:0,radius:5.6,ticks:49,hits:[12,24,36],threshold:0,bonus:0},
  ],
  twins:[
    {name:'燕返',detail:'低身掠過敵群，撕開一道血痕。',shape:'dash',effect:'heal',color:0xff6096,
      cd:6,damage:63,reach:3.9,radius:1.05,ticks:20,hits:[7],threshold:3,bonus:.4},
    {name:'月影輪',detail:'旋身連斬三次，掩護自己脫圍。',shape:'circle',effect:'ward',color:0xbb96ff,
      cd:8,damage:29,reach:0,radius:2.9,ticks:27,hits:[5,11,17],threshold:4,bonus:.45},
    {name:'紅蓮交鋒',detail:'貼身交錯五刀，集中火力追擊單側。',shape:'cone',effect:'none',color:0xff496c,
      cd:9,damage:26,reach:2.75,radius:1.02,ticks:34,hits:[4,9,14,19,24],threshold:5,bonus:.6},
    {name:'千刃夜行',detail:'在目標處召出八道幻刃，封鎖退路。',shape:'target',effect:'slow',color:0xf181ff,
      cd:0,damage:34,reach:7,radius:3.4,ticks:51,hits:[6,11,16,21,26,31,36,41],threshold:0,bonus:0},
  ],
  greatsword:[
    {name:'斷層重劈',detail:'劈出筆直裂隙，阻截遠處敵人。',shape:'line',effect:'stun',color:0xff9347,
      cd:7,damage:89,reach:6.4,radius:1.32,ticks:34,hits:[16],threshold:2,bonus:.4},
    {name:'落日斷岳',detail:'沉身蓄力，向前劈出大幅弧斬。',shape:'cone',effect:'none',color:0xff5540,
      cd:10,damage:149,reach:4.3,radius:1.27,ticks:45,hits:[23],threshold:3,bonus:.55},
    {name:'鐵壁迴震',detail:'架起護盾，震擊四周的敵人。',shape:'circle',effect:'ward',color:0xffdfa2,
      cd:8,damage:76,reach:0,radius:3.65,ticks:30,hits:[10],threshold:2,bonus:.35},
    {name:'熔獄火山',detail:'砸開地殼，兩波熔岩從腳下爆發。',shape:'circle',effect:'stun',color:0xff451e,
      cd:0,damage:154,reach:0,radius:6.2,ticks:57,hits:[22,39],threshold:0,bonus:0},
  ],
  spear:[
    {name:'穿雲三點',detail:'朝同一方向連刺三次，貫穿狹道。',shape:'line',effect:'none',color:0x51f8e3,
      cd:7,damage:30,reach:6.8,radius:.76,ticks:29,hits:[6,12,18],threshold:3,bonus:.45},
    {name:'雷騎衝陣',detail:'沿直線挺槍突進，震住路上的敵人。',shape:'dash',effect:'stun',color:0x71acff,
      cd:9,damage:98,reach:6.25,radius:1.1,ticks:30,hits:[13],threshold:4,bonus:.55},
    {name:'寒潮迴槍',detail:'反手掃出寒潮，拖慢敵方攻勢。',shape:'circle',effect:'slow',color:0x98eaff,
      cd:8,damage:75,reach:0,radius:3.9,ticks:27,hits:[11],threshold:2,bonus:.35},
    {name:'蒼龍破軍',detail:'喚出蒼龍，沿槍尖方向四度貫穿戰場。',shape:'line',effect:'ward',color:0x34ffd5,
      cd:0,damage:72,reach:10,radius:2,ticks:49,hits:[10,19,28,37],threshold:0,bonus:0},
  ],
  staff:[
    {name:'霜晶牢籠',detail:'在目標腳下升起冰晶，遲滯敵人。',shape:'target',effect:'slow',color:0x61daff,
      cd:8,damage:79,reach:8.5,radius:2.95,ticks:32,hits:[16],threshold:2,bonus:.35},
    {name:'虹光灼流',detail:'引導三束灼熱光線，掃穿一列敵人。',shape:'line',effect:'none',color:0xf587ff,
      cd:9,damage:36,reach:9.2,radius:1.28,ticks:39,hits:[10,19,28],threshold:3,bonus:.5},
    {name:'繁星祈願',detail:'以星光治癒自身，兩道光環擊中近敵。',shape:'circle',effect:'heal',color:0x80fbb4,
      cd:10,damage:47,reach:0,radius:4.15,ticks:36,hits:[9,23],threshold:3,bonus:.45},
    {name:'永夜奇點',detail:'在目標處撕開暗紫裂口，連續爆發五次。',shape:'target',effect:'stun',color:0xb275ff,
      cd:0,damage:54,reach:10,radius:4.2,ticks:58,hits:[13,21,29,37,45],threshold:0,bonus:0},
  ],
}
function byWeapon<T>(make:(id:WeaponId)=>T){
  return Object.fromEntries(weaponIds.map(id=>[id,make(id)])) as Record<WeaponId,T>
}
// Combat, animation and the HUD all sample these values during a cast.
// Calculate the rounded per-hit damage once, including the rank preview.
const tiers=byWeapon(id=>schools[id].map((base,slot)=>{
  Object.freeze(base.hits)
  return [100,115,130].map(percent=>Object.freeze({
    ...base,damage:slot===3?base.damage:Math.round(base.damage*percent/100),
  }))
}))
export function techniqueFor(id:WeaponId,slot:number,rank=1):TechniqueSpec{
  if(!isWeapon(id)||!Number.isInteger(slot)||slot<0||slot>3||!Number.isInteger(rank)||rank<1||rank>3)
    throw new Error('無法辨識技能或研習等級。')
  return tiers[id][slot][rank-1]
}

const slots=[0,1,2] as const
const fees=[{gold:45,shards:1},{gold:100,shards:3}] as const
function fresh():Techniques{
  return {selected:byWeapon(()=>0),ranks:byWeapon(()=>[1,1,1])}
}
function exact(value:unknown,keys:readonly string[]){
  return value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))
}
function read(raw:unknown):Techniques{
  const s=raw as Techniques
  if(!exact(s,['selected','ranks'])||!exact(s.selected,weaponIds)||!exact(s.ranks,weaponIds))
    throw new Error('技能研習紀錄不完整。')
  const result=fresh()
  for(const id of weaponIds){
    const r=s.ranks[id]
    if(!slots.includes(s.selected[id])||!Array.isArray(r)||r.length!==3||
      !slots.every(i=>Number.isInteger(r[i])&&r[i]>=1&&r[i]<=3))
      throw new Error(weapons[id].name+'的招式或等級無效。')
    result.selected[id]=s.selected[id]
    result.ranks[id]=[r[0],r[1],r[2]]
  }
  return result
}
function act(s:Techniques,ctx:Context,command:string){
  if(ctx.run)throw new Error('請先結算遠征再調整技能。')
  const [,id,index]=command.split(':')
  const slot=slots.find(i=>String(i)===index)
  if(!isWeapon(id)||slot===undefined)throw new Error('沒有這個招式。')
  const name=schools[id][slot].name
  if(command==='select:'+id+':'+slot&&s.selected[id]!==slot){
    s.selected[id]=slot
    return weapons[id].name+'的 X 技能已改為「'+name+'」。'
  }
  const rank=s.ranks[id][slot],fee=fees[rank-1]
  if(!fee||command!=='learn:'+id+':'+slot+':'+rank)
    throw new Error('技能狀態已更新，請重新選擇。')
  const p=ctx.profile
  if(p.gold<fee.gold||p.shards<fee.shards)throw new Error('金幣或星砂不足。')
  p.gold-=fee.gold
  p.shards-=fee.shards
  s.ranks[id][slot]++
  return name+' 已升至 '+(rank+1)+' 級。'
}

const effectText={
  none:'',ward:'起手無敵 0.6 秒。',heal:'首段回復 8 點生命。',slow:'首段使敵方速度減半，持續 1.5 秒。',
  stun:'首次命中使一般敵人暈眩 0.45 秒。破勢模式下，首領扣 18 點架勢。',
}
function reachText(t:TechniqueSpec){
  if(t.shape==='target')return '鎖定 '+t.reach+' 公尺內可見目標，半徑 '+t.radius+' 公尺'
  if(t.shape==='circle')return '半徑 '+t.radius+' 公尺'
  return (t.shape==='dash'?'突進 ':t.shape==='line'?'直線 ':'扇形 ')+t.reach+' 公尺'
}
function damageText(spec:TechniqueSpec){
  return spec.damage+(spec.hits.length>1?' × '+spec.hits.length:'')
}
function panel(s:Techniques,ctx:Context,page:string):Panel{
  const arsenal=ctx.extra.data.arsenal as Arsenal|undefined
  const equipped=arsenal?.equipped??'sword'
  const id=isWeapon(page)?page:equipped
  const name=weapons[id].name
  const firstMove=weaponIds.indexOf(id)*4
  const active=id===equipped
  const choice=active?'當前武器':(arsenal?.levels[id]??-1)<0?'取得並裝備後生效':'裝備後生效'
  const rows:Row[]=slots.map(slot=>{
    const rank=s.ranks[id][slot],t=techniqueFor(id,slot,rank),selected=slot===s.selected[id]
    const actions:Action[]=[]
    if(!selected)actions.push({label:'裝備 '+t.name,command:'select:'+id+':'+slot,
      page:id,primary:true,disabled:!!ctx.run})
    const fee=fees[rank-1]
    let upgrade=''
    if(fee){
      const next=techniqueFor(id,slot,rank+1)
      const price=fee.gold+' 金幣、'+fee.shards+' 星砂'
      const short=ctx.profile.gold<fee.gold||ctx.profile.shards<fee.shards
      upgrade='升級後 '+damageText(next)+'，需 '+price+(short?'（不足）':'')+'。'
      actions.push({
        label:'升至 '+(rank+1)+' 級',command:'learn:'+id+':'+slot+':'+rank,page:id,
        disabled:!!ctx.run||short,
        confirm:'花費 '+price+' 研習'+name+'「'+t.name+'」？基礎傷害 '+damageText(t)+' → '+
          damageText(next)+'。'+(active?'':name+choice+'。'),
      })
    }
    return {move:firstMove+slot,title:t.name,tag:(selected?'X 已選 · ':'')+(fee?rank+' 級':'已滿級'),actions,
      detail:t.detail+effectText[t.effect]+reachText(t)+'，冷卻 '+t.cd+' 秒。基礎傷害 '+damageText(t)+
        '，'+t.threshold+' 連擊後施放增傷 '+Math.round(t.bonus*100)+'%。'+upgrade}
  })
  const ult=techniqueFor(id,3)
  rows.push({move:firstMove+3,title:ult.name,tag:'V 終極技',detail:ult.detail+effectText[ult.effect]+reachText(ult)+
    '，基礎傷害 '+damageText(ult)+'。消耗 100 能量，每間戰鬥房重新蓄能。'})
  rows.push({title:'如何累積能量',detail:'本體揮擊命中 +10，三連斬末擊再加 5。完美格擋 +12，X 首次命中 +8。分身與箱桶不計入。',
    actions:active?[]:[{label:'前往武器圖鑑',page:'@arsenal'}]})
  return {title:name+' · 技能研習',intro:choice+'。每把武器選一招 X。普攻命中後，1.2 秒內再次命中可延續連擊。按 X 消耗連擊，達標時整招增傷。',
    actions:weaponIds.map(weapon=>({label:weapons[weapon].name,page:weapon,primary:weapon===id})),rows}
}

export const techniques:Feature<Techniques>={
  id:'techniques',title:'技能研習',summary:'為每把武器選擇 X 招式，研習連擊強化，查看 V 終極技。',
  fresh,read,act,panel,
  setup(s,ctx,g){
    const id=g.weaponId
    if(!id||g.field?.kind==='puzzle'||ctx.run?.step==='puzzle')return
    const slot=s.selected[id]
    g.setTechnique(slot,s.ranks[id][slot])
  },
}
