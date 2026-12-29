import * as T from 'three'
import {basic,batch,glow,mesh,PI,turn,type Art} from './art'
import {cover,fittings,inlay,mount,perimeter,type Fittings} from './courtProps'
import type {Court} from './courts'
import type {Duel} from './combat'

type Pad=Court['pads'][number]

// Build the engraving in unit-radius coordinates. Height stays independent
// of the trigger size: all walkable inlays fit below the warning plane at .038.
function disc(pad:Pad){
  const p=new T.Group()
  p.position.set(pad.x,0,pad.z)
  p.scale.set(pad.r,1,pad.r)
  return p
}
function band(p:T.Group,mat:T.Material,inner:number,outer:number,y:number,start=0,arc=turn){
  const g=new T.RingGeometry(inner,outer,Math.ceil(64*arc/turn),1,start,arc)
  const rim=mesh(p,g,mat,0,y,0)
  rim.rotation.x=-PI/2
  return rim
}
function tick(p:T.Group,mat:T.Material,a:number,r:number,w:number,d:number,y:number){
  inlay(p,mat,Math.sin(a)*r,y,Math.cos(a)*r,w,d,a)
}

function gates(c:Court,m:Fittings,halo:T.Texture){
  const root=new T.Group(),base=new T.Group()
  root.name='Paired transit dials'
  const glass=basic(0x0b3659),ice=basic(0x52dfff),white=basic(0xb9faff)
  const dials=c.pads.map((pad,i)=>{
    const destination=c.pads[1-i]
    const p=disc(pad)
    p.rotation.y=Math.atan2(destination.x-pad.x,destination.z-pad.z)
    band(p,m.iron,0,1,.0314)
    band(p,m.brass,.728,.925,.032)
    band(p,glass,0,.692,.032)
    band(p,ice,.945,1,.033)
    band(p,ice,.638,.671,.033)
    for(let j=0;j<24;j++){
      const a=turn*j/24
      tick(p,j%3?m.iron:white,a,.825,j%3?.034:.084,j%3?.095:.179,.034)
    }
    // The arrow on each plate points across the arena at the other plate.
    for(const z of [-.19,.135])for(const s of [-1,1]){
      inlay(p,white,s*.175,.034,z,.455,.097,s*.64)
    }
    mount(base,p)
    const spin=disc(pad)
    for(let j=0;j<3;j++){
      const angle=j*turn/3
      band(spin,white,.932,1,.036,angle,.38)
      band(spin,white,.545,.578,.036,angle+.28,.56)
    }
    batch(spin)
    root.add(spin)
    const current=glow(root,halo,pad.x,.127,pad.z,2.35*pad.r,0x389dff,.28)
    return {spin,current}
  })
  batch(base)
  root.add(base)
  function draw(g:Duel,t:number,low:boolean,still:boolean){
    for(let i=0;i<dials.length;i++){
      const {spin,current}=dials[i],pad=c.pads[i]
      const near=Math.hypot(g.hero.x-pad.x,g.hero.z-pad.z)<=pad.r
      spin.rotation.y=(i?1:-1)*t*1.22
      current.material.opacity=near?.49:low||still?.23:.25+.06*Math.sin(t*3.5-i*PI)
    }
  }
  return {root,draw}
}

// One shared spray of elongated molten droplets and billowing steam for all
// the valves. The combat clock drives the blast even during a hit stop.
function eruption(root:T.Group,halo:T.Texture,limit:number){
  const spray=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.79,
  }),limit*22)
  const steam=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:halo,transparent:true,depthWrite:false,color:0xf9d9b9,opacity:.42,
  }),limit*5)
  for(const cloud of [spray,steam]){
    cloud.frustumCulled=false
    cloud.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(cloud)
  }
  const pose=new T.Object3D(),color=new T.Color()
  let drops=0,puffs=0
  function add(p:Pad,u:number,low:boolean,still:boolean){
    const jets=still?3:low?5:8
    const strength=1-u*u
    for(let i=0;i<(still?jets:low?10:22);i++){
      const a=2.4*i+p.x,x=Math.sin(a),z=Math.cos(a)
      const jet=i<jets
      const reach=(jet?.23:.19+u*(.44+.09*(i%3)))*p.r
      const height=jet?(still?.28:(.41+.13*(i%4))*strength):
        Math.max(0,.2+u*(3.1+.58*(i%5))-3.57*u*u)
      const r=(jet?.093:.048)*strength
      pose.position.set(p.x+x*reach,height+.08,p.z+z*reach)
      pose.rotation.set(z*.22,a,-x*.22)
      pose.scale.set(r,jet?height:.104*strength,r)
      pose.updateMatrix()
      spray.setMatrixAt(drops,pose.matrix)
      color.setHex(i%3?0xff5911:0xffdb67).multiplyScalar(jet?2.36:1.72)
      spray.setColorAt(drops++,color)
    }
    if(still)return
    pose.rotation.set(-.67,0,0)
    for(let i=0;i<(low?2:5);i++){
      const a=i*2.4,r=(.31+.46*u)*p.r
      pose.position.set(p.x+Math.sin(a)*r,.25+u*(1.1+.19*i),p.z+Math.cos(a)*r)
      pose.scale.setScalar((1.48+u)*strength)
      pose.updateMatrix()
      steam.setMatrixAt(puffs++,pose.matrix)
    }
  }
  function flush(){
    spray.visible=drops>0;steam.visible=puffs>0
    spray.count=drops;steam.count=puffs
    if(drops)spray.instanceMatrix.needsUpdate=spray.instanceColor!.needsUpdate=true
    if(puffs)steam.instanceMatrix.needsUpdate=true
    drops=puffs=0
  }
  return {add,flush}
}

function valves(c:Court,m:Fittings,halo:T.Texture){
  const root=new T.Group(),grates=new T.Group()
  root.name='Furnace relief valves'
  const grate=basic(0x190f12),amber=new T.Color(0xffd067)
  const spray=eruption(root,halo,c.pads.length)
  const valves=c.pads.map(pad=>{
    const p=disc(pad)
    const slots=basic(0xff8b27)
    band(p,m.iron,0,1,.0314)
    band(p,m.brass,.769,.939,.032)
    band(p,grate,.212,.734,.032)
    band(p,slots,.949,1,.033)
    band(p,slots,.368,.403,.033)
    band(p,slots,.637,.673,.033)
    band(p,m.brass,0,.245,.033)
    band(p,m.iron,0,.144,.034)
    for(let j=0;j<12;j++){
      const a=j*turn/12
      tick(p,m.iron,a,.477,.087,.511,.034)
      tick(p,m.gilt,a,.853,.074,.079,.034)
      if(j%2===0)tick(p,slots,a,.487,.055,.236,.035)
    }
    for(let j=0;j<3;j++)tick(p,slots,j*turn/3,.104,.054,.194,.035)
    mount(grates,p)
    const overlay=disc(pad),gauge=basic(0xffefaa)
    const meter=band(overlay,gauge,.787,.916,.036,PI/2)
    const warning=band(overlay,new T.MeshBasicMaterial({
      color:0xff5a0c,transparent:true,depthWrite:false,opacity:.24,
    }),0,.954,.0367)
    warning.renderOrder=1
    root.add(overlay)
    const light=glow(root,halo,pad.x,.226,pad.z,2.1*pad.r,0xff5b14,.22)
    return {slots,gauge,meter,warning,light}
  })
  batch(grates)
  root.add(grates)
  function draw(g:Duel,t:number,low:boolean,still:boolean){
    for(let i=0;i<valves.length;i++){
      const {warm,cool}=g.vents[i]
      const {slots,gauge,meter,warning,light}=valves[i]
      const active=warm>0,burst=cool>4-.36
      const progress=active?1-warm/1.15:1-cool/4
      const pulse=still||low?1:.89+.11*Math.sin(t*(active?14:3)+i*2)
      if(burst){
        spray.add(c.pads[i],(4-cool)/.36,low,still)
        slots.color.setHex(0xffb438).multiplyScalar(2.1)
      }else if(active){
        slots.color.setHex(0xff581a).lerp(amber,progress).multiplyScalar(1.35*pulse)
      }else slots.color.setHex(cool?0x525764:0xf18a31)
      light.material.opacity=burst?.81:active?(.37+.35*progress)*pulse:cool?0:.19*pulse
      light.visible=light.material.opacity>0
      warning.visible=active||burst
      warning.scale.setScalar(active?Math.sqrt(progress):1)
      meter.visible=active||cool>0
      meter.geometry.setDrawRange(0,6*Math.round(progress*64))
      gauge.color.setHex(active?0xffffcb:0x8c96a5)
    }
    spray.flush()
  }
  return {root,draw}
}

function assemble(c:Court,wave:number,art:Art,halo:T.Texture){
  const root=new T.Group(),m=fittings(art,wave)
  root.add(perimeter(c,wave,m))
  if(c.blocks.length)root.add(cover(c,wave,m,halo))
  const device=wave===1?gates(c,m,halo):wave===2?valves(c,m,halo):null
  if(device)root.add(device.root)
  return {root,device}
}

export function courtView(scene:T.Scene,art:Art,halo:T.Texture){
  // Duel.court selects one immutable court per wave. Preserve the pool when
  // moving into the puzzle room or practice mode, but hide it immediately.
  const rooms:ReturnType<typeof assemble>[]=[]
  const motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  let current:ReturnType<typeof assemble>|undefined
  function draw(g:Duel,t:number,_dt:number){
    const c=g.court
    const next=c?(rooms[g.wave]??=assemble(c,g.wave,art,halo)):undefined
    if(current!==next){
      if(current)current.root.visible=false
      current=next
      if(next){
        if(!next.root.parent)scene.add(next.root)
        next.root.visible=true
      }
    }
    const still=!!motion?.matches
    if(current?.device){
      current.device.root.visible=!g.eclipse
      if(!g.eclipse)current.device.draw(g,still?0:t,scene.userData.echoLowPower===true,still)
    }
  }
  return {draw}
}
