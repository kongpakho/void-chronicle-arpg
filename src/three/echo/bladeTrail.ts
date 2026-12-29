import * as T from 'three'
import type {Actor} from './knight'
import type {Event,Frame} from './combat'
import {weapons,type WeaponId} from './weapons.ts'

// Simulation emits contacts before the rigs update. Keep them only until
// this scene's next effects pass; a missed swing must never stick to a foe.
const impacts=new WeakMap<T.Scene,Event[]>()
const hilts=new WeakMap<T.Scene,{tip:T.Vector3;heel:T.Vector3}>()
export function noteBladeContact(scene:T.Scene,e:Event){
  if(!e.contact||!e.art||e.ghost)return
  const hits=impacts.get(scene)
  if(hits){if(hits.length<8)hits.push(e)}
  else impacts.set(scene,[e])
}
export function clearBladeContacts(scene:T.Scene){
  const hits=impacts.get(scene)
  if(hits)hits.length=0
  hilts.delete(scene)
}
export function chargedBlade(scene:T.Scene){return hilts.get(scene)}

// Interpolate between sampled poses without evaluating the character rig again.
function smooth(out:T.Vector3,a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,u:number){
  const v=u*u,w=u*v
  return out.copy(b).multiplyScalar(1-2.5*v+1.5*w)
    .addScaledVector(a,v-.5*(w+u)).addScaledVector(c,.5*u+2*v-1.5*w)
    .addScaledVector(d,.5*(w-v))
}

// Two fine threads inside a translucent blade, a white-hot edge at the tip
// and a very short outer halo. The whole sweep stays in one draw call.
const columns=[.18,.51,.668,.689,.711,.778,.8,.821,.912,.966,.986,1,1.021,1.064]
const opacity=[0,.034,.064,.28,.078,.11,.34,.11,.16,.45,.92,.71,.23,0]
const duration=[.158,.183,.224]
export function bladeTrail(scene:T.Scene,echo:boolean|'twin'){
  const count=32,maxSubsteps=4
  const motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  const rows=Array.from({length:count},()=>({tip:new T.Vector3(),heel:new T.Vector3(),age:0}))
  const path=new T.BufferGeometry()
  const maxRows=(count-1)*maxSubsteps+1
  const attribute=(size:number)=>new T.BufferAttribute(new Float32Array(maxRows*columns.length*size),size).setUsage(T.DynamicDrawUsage)
  const positions=attribute(3),colours=attribute(4)
  path.setAttribute('position',positions)
  path.setAttribute('color',colours)
  const n=columns.length,indices:number[]=[]
  for(let i=n;i<n*maxRows;i++){
    if(i%n)indices.push(i-n-1,i-1,i,i-n-1,i,i-n)
  }
  path.setIndex(indices)
  const material=new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,
    depthWrite:false,forceSinglePass:true,fog:false
  })
  const ribbon=new T.Mesh(path,material)
  ribbon.name=echo==='twin'?'Jade blade':echo?'Echo blade':'Solar blade'
  ribbon.frustumCulled=false;ribbon.visible=false;ribbon.renderOrder=5
  scene.add(ribbon)
  const edge=new T.Color(echo==='twin'?0xc1ffca:echo?0xb7f6ff:0xffe7ae).multiplyScalar(3.3)
  const body=new T.Color(echo==='twin'?0x22ffab:echo?0x16b9ff:0xff8a24).multiplyScalar(1.82)
  const filament=body.clone().lerp(edge,.29)
  const shades=columns.map((_,i)=>i===10||i===11?edge:i===3||i===6?filament:body)
  // The fresh edge is almost white. As the stroke cools the two narrow
  // interior threads change from gold to blue instead of whitening the floor.
  const steel=new T.Color(0xfff9e5).multiplyScalar(4.9)
  const sun=new T.Color(0xffb54b).multiplyScalar(2.83)
  const frost=new T.Color(0x36dbff).multiplyScalar(2.62)
  const strand=new T.Color(),core=new T.Color(),after=new T.Color()
  const point=new T.Vector3(),up=new T.Vector3(0,1,0)
  const heel=new T.Vector3(),tip=new T.Vector3(),stopPoint=new T.Vector3()
  const charging={tip:new T.Vector3(),heel:new T.Vector3()}
  let lastArt:Frame['art'],stopped=false,empowered=false
  let metal:WeaponId|undefined
  let size=0,start=0,age=-1,combo=-1,x=0,z=0
  const sample=(i:number)=>rows[(start+T.MathUtils.clamp(i,0,size-1))%count]
  function clear(){
    size=0;start=0;age=-1;combo=-1;stopped=false;lastArt=undefined;empowered=false
    ribbon.visible=false;path.setDrawRange(0,0)
  }
  function draw(actor:Pick<Actor,'blade'>,f:Frame,dt:number,turn=0){
    if(!actor.blade||f.warp){clear();return}
    if(f.art==='charge'){
      clear()
      if(!echo){
        actor.blade(charging.tip,charging.heel)
        hilts.set(scene,charging)
      }
      return
    }
    const reduced=!!motion?.matches
    if(!echo&&f.weapon!==metal){
      metal=f.weapon
      clear()
      const tone=metal&&metal!=='sword'?weapons[metal].color:0
      body.setHex(tone||0xff8a24).multiplyScalar(1.82)
      sun.setHex(tone||0xffb54b).multiplyScalar(tone?2.03:2.83)
      edge.setHex(tone||0xffe7ae)
      if(tone)edge.lerp(new T.Color(0xffffff),.56)
      edge.multiplyScalar(3.3)
      filament.copy(body).lerp(edge,.29)
    }
    const startAt=f.art==='smash'?(f.contactAt??0)*.31:f.art?0:.04
    const swing=f.pose==='swing'&&f.age>=startAt&&f.age<f.duration*.91
    // Even the root moves more than 1.6 m between thrust samples at 15 Hz.
    // A teleport, however, must break the light at any frame rate.
    const travel=f.art==='rush'?(f.empowered?5.05:4.2):f.art==='verdict'?2.6:1.6
    if((size&&Math.hypot(x-f.x,z-f.z)>travel)||(swing&&(combo!==f.combo||f.age<age||lastArt!==f.art)))clear()
    x=f.x;z=f.z
    if(!size&&!swing)return
    const stroke=swing?f.combo:combo
    const art=swing?f.art:lastArt
    const heavy=art==='smash'||art==='verdict'
    const seconds=art==='rush'?.112:art==='quick'?.11+.013*stroke:heavy?.212:duration[stroke]??duration[0]
    const life=seconds*(reduced?.64:1)
    // Preserve the edge on a held contact frame. A paused studio frame must
    // still rotate as a unit when the user changes the viewing angle.
    const held=swing&&f.hit&&age===f.age
    if((held||dt===0)&&!turn&&age===f.age&&swing)return
    // In the viewer, turning a frozen pose must turn its trail with it.
    for(let i=0;i<size;i++){
      const row=rows[(start+i)%count]
      if(!held)row.age+=dt*(stopped?1.79:1)
      if(turn){
        row.tip.applyAxisAngle(up,turn)
        row.heel.applyAxisAngle(up,turn)
      }
    }
    while(size&&rows[start].age>=life){start=(start+1)%count;size--}
    if(swing&&!stopped&&age!==f.age){
      if(size===count){start=(start+1)%count;size--}
      const next=(start+size)%count,row=rows[next]
      actor.blade(row.tip,row.heel)
      empowered=!!f.empowered
      if(!echo&&art){
        // Cut the light at the first struck plate. Never pull a straight
        // blade sideways toward a secondary target caught by the wide arc.
        const contacts=impacts.get(scene)
        let distance=Infinity
        if(contacts)for(const e of contacts){
          if(e.art!==art||!e.contact)continue
          empowered=empowered||!!e.empowered
          const c=e.contact
          point.set(c.x,c.y,c.z)
          tip.subVectors(row.tip,row.heel)
          heel.subVectors(point,row.heel)
          const fraction=T.MathUtils.clamp(heel.dot(tip)/Math.max(.0001,tip.lengthSq()),0,1)
          const error=tip.multiplyScalar(fraction).distanceToSquared(heel)
          const score=error*4+fraction
          if(score>=distance)continue
          distance=score
          // A tall boss's chest can be above a low sweep. End the trail at
          // the projected contact depth rather than pulling its tip skyward.
          if(error<.59)stopPoint.copy(point)
          else stopPoint.lerpVectors(row.heel,row.tip,Math.max(.14,fraction))
        }
        if(distance<Infinity){row.tip.copy(stopPoint);stopped=true}
      }
      row.age=0;size++;age=f.age;combo=f.combo;lastArt=art
    }
    ribbon.visible=size>=2
    if(!ribbon.visible)return
    // Preserve every sampled wrist position. Only shed interpolated rows
    // when over budget so the last vertex still lands on the struck plate.
    const light=!!scene.userData.echoLowPower||reduced
    const substeps=light?(dt>.034?1:2):dt>.034?2:maxSubsteps
    const steps=(size-1)*substeps
    const strength=heavy?1.18+.22*(f.held??0):stroke===2?1.19:1
    const etched=!echo&&!!art
    const brightness=(reduced?.58:1)*(echo==='twin'?.72:echo?.87:etched?1.22:1.08)*strength
    for(let i=0;i<=steps;i++){
      const segment=Math.floor(i/substeps),u=(i%substeps)/substeps
      const b=sample(segment),c=sample(segment+1)
      if(!u){
        heel.copy(b.heel);tip.copy(b.tip)
      }else{
        const a=sample(segment-1),d=sample(segment+2)
        smooth(heel,a.heel,b.heel,c.heel,d.heel,u)
        smooth(tip,a.tip,b.tip,c.tip,d.tip,u)
      }
      const elapsed=T.MathUtils.lerp(b.age,c.age,u)
      const fade=(1-elapsed/life)**(etched?.95:1.17)
      const taper=brightness*fade*Math.min(1,i/substeps)
      const wave=light?0:Math.sin(elapsed*93+stroke)*.012*(1-fade)
      const width=(art==='rush'?.33:heavy?1.08:art==='quick'?.68:stroke===0?.71:stroke===1?.88:1)*(.22+.78*fade)
      if(etched){
        const cool=empowered?1:T.MathUtils.smoothstep(1-fade,.12,.72)
        strand.copy(sun).lerp(frost,cool)
        core.copy(steel).lerp(frost,cool*(empowered?.23:.69))
        after.copy(frost).lerp(strand,.32*fade)
      }
      for(let j=0;j<n;j++){
        const k=i*n+j
        const colour=!etched?shades[j]:j===10||j===11?core:j===3||j===12?after:strand
        const thread=j>=2&&j<=7?(j<5?wave:-wave):0
        point.lerpVectors(heel,tip,1-(1-columns[j])*width+thread)
        positions.setXYZ(k,point.x,point.y,point.z)
        const density=etched&&j<9?(j===3||j===6?1.16:.54):1
        colours.setXYZW(k,colour.r,colour.g,colour.b,Math.min(1,opacity[j]*taper*density))
      }
    }
    path.setDrawRange(0,steps*(n-1)*6)
    // A held or low-rate swing uses only a small prefix of the pool.
    for(const attr of [positions,colours]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,(steps+1)*n*attr.itemSize)
      attr.needsUpdate=true
    }
  }
  return {draw,clear}
}
