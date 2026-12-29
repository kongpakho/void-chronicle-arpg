// UI-free contract shared by the v11 expedition modules and their Node tests.
import type {Run} from './adventure.ts'
import type {Duel,EchoStyle} from './combat.ts'
import type {Profile} from './progression.ts'

export type Trail='standard'|'reef'|'spire'|'eclipse'
export type Extra={
  version:1|2
  combat:'classic'|'break'
  trail:Trail
  data:Record<string,unknown>
}
export type Context={
  profile:Profile
  style:EchoStyle
  run:Run|null
  extra:Extra
  now:number // UTC milliseconds, captured once per transaction
  capped?:(omit?:string)=>Required<Boost>
}
export type Action={
  label:string
  command?:string // persisted mutation via act(), disabled during a run
  page?:string // module-local navigation, also after a command
  start?:Trail // starts a new normal-difficulty expedition, no command
  disabled?:boolean
  confirm?:string
  primary?:boolean
}
export type Row={
  art?:number
  move?:number
  piece?:import('./gear.ts').GearItem
  title:string
  detail?:string
  tag?:string
  progress?:[number,number]
  actions?:Action[]
}
export type Panel={title:string;intro?:string;rows:Row[];actions?:Action[]}
// Units match Duel. Bonuses are summed centrally, then capped.
export type Boost={power?:number;guard?:number;sync?:number;heal?:number}
export interface Feature<T>{
  id:string
  title:string
  summary:string
  fresh():T
  read(raw:unknown):T // throw on malformed records, return isolated values
  panel(state:T,ctx:Context,page:string):Panel // initial page is ''
  act?(state:T,ctx:Context,command:string):string // mutate in place, reject invalid commands by throwing
  boost?(state:T,ctx:Context):Boost // stable during a run
  enter?(state:T,ctx:Context):void // begin, after creating run
  setup?(state:T,ctx:Context,g:Duel):void // after encounter, before campaign break-mode init
  cleared?(state:T,ctx:Context,g:Duel):void // after finishRoom, including loss
  settle?(state:T,ctx:Context):string|void // once after grant(), before clearing run, including retreat/loss
  unlocked?(state:T,ctx:Context):boolean
  roomName?(state:T,ctx:Context):string // current trail's battle room title
}
