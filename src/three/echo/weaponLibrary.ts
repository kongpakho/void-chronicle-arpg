import * as T from 'three'
import type {Duel} from './combat.ts'
import {weapons,type WeaponId} from './weapons.ts'
import type {WeaponCast} from './weaponArt.ts'
import type {TechniqueCast} from './techniqueCast.ts'

// Keep upstream shaders out of the title, v10 and low-power bundles. The
// existing brush owns warnings, silhouettes and contact cues on every preset.
type Effect={
  group:T.Group
  setCameraPosition?:(eye:T.Vector3)=>void
  dispose:()=>void
}&({seek:(time:number)=>void}|{reset:()=>void;update:(dt:number)=>void})
const factories:Record<WeaponId,()=>Promise<Effect>>={
  sword:async()=> (await import('../../../vendor/00gamedevs/effects/area/grand-flying-slash.js')).default({
    colorPrimary:'#ffcf52',colorMid:'#ff7628',colorDeep:'#9b3410',colorAccent:'#fff0ac',
    slashHeight:.2,slashPitchDeg:0,autoImpact:false,flightMode:'linear',intensity:.9
  }),
  twins:async()=>{
    const {ThousandSlashesVFX}=await import('../../../vendor/00gamedevs/effects/area/thousand-slashes.js')
    // Limit the random blade lengths so ink strokes stay near the hero.
    const storm=new ThousandSlashesVFX({density:.65,thickness:1,sizeVariance:.08,slashSpeed:.65})
    storm.setBaseColor('#ff459b')
    return {group:storm.group,seek:t=>storm.setTime(t),dispose:()=>storm.dispose(),
      setCameraPosition:eye=>storm.setCameraPosition(eye)}
  },
  greatsword:async()=> (await import('../../../vendor/00gamedevs/effects/explosions/shockwave.js')).default({
    color:'#ffad67'
  }),
  spear:async()=> (await import('../../../vendor/00gamedevs/effects/projectiles/spiral-gale.js')).default({
    color:'#59ffdc',density:1
  }),
  staff:async()=> (await import('../../../vendor/00gamedevs/effects/area/meteor-strike.js')).default()
}

type Cast=WeaponCast|TechniqueCast
function sample(root:T.Group,e:Cast){
  const spec='spec' in e?e.spec:undefined
  const base=weapons[e.id],hits=spec?.hits??base.skillHits
  const last=hits[hits.length-1],end=spec?.ticks??base.skillTicks
  const radius=spec?.radius??base.skillRadius
  let index=0
  while(index+1<hits.length&&e.tick>=hits[index+1])index++
  const age=e.tick-hits[index],remaining=(hits[index+1]??end)-hits[index]
  const target=e.targets[0]
  const distance=Math.hypot(target.x-e.origin.x,target.z-e.origin.z)
  const anchor=spec?.shape==='target'?target:e
  root.position.set(anchor.x,.06,anchor.z)
  root.rotation.y=e.yaw
  // Only reuse a library effect on techniques with matching footprints.
  switch(e.id){
    case 'sword':{
      if((spec&&spec.shape!=='line')||distance<.35)return
      // Remap the source's 9.2 unit flight and 4.15 unit blade to the
      // clipped corridor. The leading edge arrives at the damage tick.
      const hit=age<=3?hits[index]:hits[index+1]??last
      const delta=hit-e.tick
      if(delta>9||delta< -6)return
      root.position.set(e.origin.x,.92,e.origin.z)
      root.scale.set(radius/4.15,.32,distance/13.35)
      // Hold the crest through the first few frames of hit stop.
      return delta>=0?.8-.71*delta/9:.8+.42*(delta/7)**2
    }
    case 'twins':
      if((spec&&spec.shape!=='target'&&spec.shape!=='circle')||age< -2)return
      root.position.y=.35
      root.scale.setScalar(radius/7.6)
      return 2.5*(e.tick-hits[0]+3)/(end-hits[0]+3)
    case 'greatsword':
      if((spec&&spec.shape!=='circle')||age<0)return
      root.scale.setScalar(radius/3.8)
      return .08+2.4*age/remaining
    case 'spear':{
      if((spec&&spec.shape!=='line'&&spec.shape!=='dash')||distance<.3)return
      const dash=!spec||spec.shape==='dash'
      const reach=dash?Math.min(distance,Math.hypot(e.x-e.origin.x,e.z-e.origin.z)):
        distance*Math.min(1,e.tick/hits[0])
      if(reach<.2)return
      root.rotation.y=e.yaw-Math.PI/2
      root.position.set(e.origin.x+Math.sin(e.yaw)*reach,.98,e.origin.z+Math.cos(e.yaw)*reach)
      const fade=1-(Math.max(0,age)/remaining)**2
      root.scale.set(Math.min(reach/3,1.7)*fade,radius*1.18*fade,radius*1.18*fade)
      return .18+e.tick*.052
    }
    case 'staff':
      // The native projectile already follows the cast target. Start the
      // imported crater after its own projectile disappears at 1.015 s.
      if(spec||age<0||age>=12)return
      root.position.set(e.targets[index].x,.04,e.targets[index].z)
      root.scale.setScalar(radius/24)
      return 1.02+3.78*(age/12)**1.5
  }
}

export function weaponLibrary(scene:T.Scene){
  const root=new T.Group(),eye=new T.Vector3()
  root.name='武技特效'
  root.visible=false
  let current:WeaponId|undefined,fx:Effect|undefined,loading:Promise<void>|undefined
  let generation=0,previous:Cast|undefined,tick=-1,time=0
  function reset(){
    generation++
    current=loading=previous=undefined
    root.visible=false
    root.removeFromParent()
    root.clear()
    fx?.dispose()
    fx=undefined
  }
  function prepare(id:WeaponId){
    if(current===id)return loading
    reset()
    current=id
    const token=generation
    loading=factories[id]().then(effect=>{
      if(token!==generation){effect.dispose();return}
      fx=effect
      root.add(effect.group)
      scene.add(root)
    }).catch(error=>console.warn('Weapon VFX unavailable',id,error))
    return loading
  }
  function draw(g:Duel,camera:T.Camera,disabled:boolean){
    const id=g.weaponId
    if(!id||disabled||g.exploring||scene.userData.echoLowPower){
      root.visible=false
      previous=undefined
      return
    }
    if(id!==current)void prepare(id)
    const e=g.technique?.effect??g.weaponArt?.effect
    if(!fx||!e||e.id!==id){root.visible=false;previous=undefined;return}
    if(e===previous&&tick===e.tick)return
    const seconds=sample(root,e)
    const restart=e!==previous
    previous=e;tick=e.tick
    root.visible=seconds!==undefined
    if(seconds===undefined)return
    if(fx.setCameraPosition){
      fx.setCameraPosition(camera.getWorldPosition(eye))
    }
    if('seek' in fx)fx.seek(seconds)
    else{
      if(restart||seconds<time){fx.reset();time=0}
      fx.update(seconds-time)
      time=seconds
    }
  }
  return {prepare,draw,reset}
}
