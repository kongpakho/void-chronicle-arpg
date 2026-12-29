import type {EchoStyle,Point} from './combat.ts'
import type {GearItem} from './gear.ts'

// Simulation uses integer frames. The renderer samples this same timeline,
// including hit stop, so each sword lands on its own damage frame.
export const arts={
  blade:{name:'炎輪',color:0xff9b38,cd:9,radius:3.75,damage:110,
    detail:'迴身橫斬，對周圍 3.75 公尺內的敵人造成 110 點基礎傷害。'},
  shift:{name:'星隕',color:0x64eaff,cd:11,radius:2.05,damage:48,
    detail:'在最近的可見敵人腳下連落三柄星劍，每劍造成 48 點範圍傷害。'},
  focus:{name:'霜鐘',color:0xbe9aff,cd:14,radius:4.2,damage:52,
    detail:'震擊周圍敵人，回復 12 點生命，讓敵方時間減慢一半，持續 2.5 秒。'}
} as const
export const contactTick=12
export const castTicks=26
export type Invocation=Point & {style:EchoStyle;tick:number;yaw:number;origin:Point}
export type Astral={cooldown:number;pending:number;effect:Invocation|null;equipment:GearItem[]}
export function astral(equipment:GearItem[]=[]):Astral{
  return {cooldown:0,pending:0,effect:null,equipment}
}
export function pulseTick(style:EchoStyle,n:number){
  return n===contactTick||style==='shift'&&(n===contactTick+12||n===contactTick+24)
}
