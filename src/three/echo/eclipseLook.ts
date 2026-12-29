import * as T from 'three'
import type {Duel,Species} from './combat'
import type {Court} from './courts'
import {eclipseBoss} from './eclipseBoss'
import {eclipseCourt} from './eclipseCourt'
import {eclipseZones} from './eclipseZones'

const tints=[0xbf79ff,0x68ffd8,0xffb63f,0x79caff,0xff5837]

// All effects belong to this scene or one of its reusable actor rigs. Avoid
// altering global fog, shadow settings or the ordinary enemies' materials.
export function eclipseLook(scene:T.Scene,obtain:(kind:Species)=>{root:T.Object3D}){
  const bosses=new Map<number,ReturnType<typeof eclipseBoss>>()
  const courts=new Map<Court,ReturnType<typeof eclipseCourt>>()
  let floor:ReturnType<typeof eclipseCourt>|undefined
  let outfit:ReturnType<typeof eclipseBoss>|undefined
  let marks:ReturnType<typeof eclipseZones>|undefined
  let layer:T.Group|undefined
  let fight:Duel['eclipse']
  function reset(){
    if(!fight)return
    floor?.hide();outfit?.hide();marks?.reset()
    if(layer)layer.visible=false
    fight=undefined
  }
  function draw(g:Duel,t:number,reduced:boolean,low=scene.userData.echoLowPower===true){
    const state=g.eclipse,c=g.court,m=g.enemies[0]
    if(!state||!c||!m){reset();return}
    const index=state.index,tint=tints[index]
    if(!layer){
      layer=new T.Group()
      layer.name='Eclipse'
      scene.add(layer)
      marks=eclipseZones(layer)
    }
    if(fight!==state){
      reset()
      fight=state
      layer.visible=true
      floor=courts.get(c)
      if(!floor){floor=eclipseCourt(layer,c);courts.set(c,floor)}
      outfit=bosses.get(index)
      if(!outfit){
        outfit=eclipseBoss(obtain(m.kind).root,index,tint)
        bosses.set(index,outfit)
      }
    }
    floor!.draw(tint,m.phase,t,low,reduced,!!m.warning||state.zones.length>0)
    outfit!.draw(m.phase,t,reduced)
    marks!.draw(state.zones,c,tint,index,g.time,low,reduced)
  }
  return {draw,reset}
}
