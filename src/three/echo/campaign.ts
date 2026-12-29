import type {Save} from './adventure.ts'
import type {Duel} from './combat.ts'
import type {Context,Extra,Feature,Trail,Boost} from './expansion.ts'
import {techniques} from './techniques.ts'
import {evolution,checkEvolution,evolutionLook} from './evolution.ts'
import {eclipse} from './eclipse.ts'
import {gear,equippedItems,type Gear} from './gear.ts'
import {astral} from './astral.ts'
import {mastery} from './mastery.ts'
import {arsenal} from './arsenal.ts'
import {reef} from './reef.ts'
import {story} from './story.ts'
import {spire} from './spire.ts'
import {craft} from './craft.ts'
import {contracts} from './contracts.ts'
import {bestiary} from './bestiary.ts'
import {journal} from './journal.ts'

// Each record is validated by its owner before any command reaches the UI.
// All hooks run on the journey's working copy, with a single save per transaction.
export const features:readonly Feature<unknown>[]=[
  gear,mastery,reef,story,spire,craft,contracts,bestiary,journal,arsenal,
  techniques,eclipse,evolution
]
export function feature(id:string){
  const f=features.find(m=>m.id===id)
  if(!f)throw new Error('找不到這項聖所設施。')
  return f
}
export function freshExtra(combat:Extra['combat']='break'):Extra{
  return {version:2,combat,trail:'standard',data:Object.fromEntries(features.map(f=>[f.id,f.fresh()]))}
}
export function readExtra(raw:unknown):Extra{
  const x=raw as Extra
  if(!x||!(x.version===1||x.version===2)||Object.keys(x).length!==4||
    (x.combat!=='break'&&x.combat!=='classic')||!['standard','reef','spire','eclipse'].includes(x.trail)||
    (x.trail==='eclipse'&&x.version<2)||!x.data||typeof x.data!=='object'||Array.isArray(x.data))
    throw new Error('無法辨識行者手冊版本或進度。')
  // Accept only the two released v1 layouts. A missing record in v2
  // is a damaged save, never permission to silently reset progression.
  const legacy=x.version===1
  const expected=legacy?(Object.hasOwn(x.data,arsenal.id)?10:9):features.length
  if(Object.keys(x.data).length!==expected)throw new Error('行者手冊紀錄不完整。')
  const data:Extra['data']={}
  for(const f of features){
    if(legacy&&(f===techniques||f===evolution||f===eclipse||f===arsenal&&expected===9)){
      data[f.id]=f.fresh()
      continue
    }
    if(!Object.hasOwn(x.data,f.id))throw new Error('缺少'+f.title+'紀錄。')
    data[f.id]=f.read(x.data[f.id])
  }
  checkEvolution(data)
  return {version:2,combat:x.combat,trail:x.trail,data}
}
export function context(s:Save,now=Date.now()):Context{
  if(!s.extra)throw new Error('請從新版星界聖所進入。')
  const ctx:Context={extra:s.extra,profile:s.profile,style:s.style,run:s.run,now}
  ctx.capped=omit=>cappedBoosts(ctx,omit)
  return ctx
}
export function canEnter(s:Save,trail:Trail){
  if(trail==='standard')return true
  if(!s.extra)return false
  if(trail==='eclipse')return true
  if(!['reef','spire'].includes(trail))return false
  return !!feature(trail).unlocked?.(s.extra.data[trail],context(s))
}
export function expeditionName(s:Save){
  const trail=s.extra?.trail
  if(trail==='eclipse')return '蝕月地城'
  return trail==='reef'?'霜潮遺跡':trail==='spire'?'迴星塔':s.run?.deep?'燼星地城':'溺鐘地城'
}
export function roomTitle(s:Save){
  const trail=s.extra?.trail
  if(!trail||trail==='standard'||!s.run)return ''
  if(trail==='eclipse'&&s.run.step==='won')return '蝕日君王已殞落'
  if(s.run.step==='won')return trail==='reef'?'霜潮領主已殞落':'迴星塔通關'
  if(!['chapel','skirmish','tower','elite','puzzle','forge'].includes(s.run.step))return ''
  return feature(trail).roomName?.(s.extra!.data[trail],context(s))??''
}
export function command(s:Save,id:string,action:string,now=Date.now()){
  if(s.run)throw new Error('遠征結束後才能變更整備或領獎。')
  const ctx=context(s,now)
  if(id==='guide'&&(action==='break'||action==='classic')){
    ctx.extra.combat=action
    return action==='break'?'已切換至破勢戰鬥':'已切換至經典戰鬥'
  }
  const f=feature(id)
  if(!f.act)throw new Error('這個選項無法執行。')
  return f.act(ctx.extra.data[id],ctx,action)
}
export function boosts(s:Save){
  return s.extra?cappedBoosts(context(s)):{power:0,guard:0,sync:0,heal:0}
}
export function cappedBoosts(ctx:Context,omit?:string):Required<Boost>{
  const sum={power:0,guard:0,sync:0,heal:0}
  for(const f of features){
    if(f.id===omit)continue
    const b=f.boost?.(ctx.extra.data[f.id],ctx)
    if(b){
      sum.power+=b.power??0;sum.guard+=b.guard??0
      sum.sync+=b.sync??0;sum.heal+=b.heal??0
    }
  }
  return {power:Math.min(.30,sum.power),guard:Math.min(.25,sum.guard),
    sync:Math.min(30,sum.sync),heal:Math.min(30,sum.heal)}
}
export function enter(s:Save,trail:Trail,now:number){
  const ctx=context(s,now)
  ctx.extra.trail=trail
  for(const f of features)f.enter?.(ctx.extra.data[f.id],ctx)
}
export function prepare(s:Save,g:Duel){
  const ctx=context(s)
  g.outfit=equippedItems(ctx.extra.data.gear as Gear)
  if(g.field?.kind!=='puzzle')g.astral=astral(g.outfit)
  for(const f of features)f.setup?.(ctx.extra.data[f.id],ctx,g)
  g.finery=evolutionLook(ctx.extra.data,g.weaponId)
  g.roomTitle=roomTitle(s)
}
export function cleared(s:Save,g:Duel){
  const ctx=context(s)
  for(const f of features)f.cleared?.(ctx.extra.data[f.id],ctx,g)
}
export function settle(s:Save,now:number){
  const ctx=context(s,now),messages:string[]=[]
  for(const f of features){
    const message=f.settle?.(ctx.extra.data[f.id],ctx)
    if(message)messages.push(message)
  }
  ctx.extra.trail='standard'
  return messages
}
