import * as T from 'three'
import {Art,basic,batch,box,glow,mesh,PI,round,turn} from './art'
import {casting} from './bell'
import {chain,circle,foundry,mechanism,type Foundry} from './clockwork'
import {skyline} from './skyline'
import type {Event} from './combat'
import type {Court} from './courts'
import {CourtScenery} from './courtScenery'

// The dial surrounds the opening behind the bell. Both hands are driven by
// one simulated clock and keep their relative speed through every impulse.
function dial(parent:T.Group,m:Foundry){
  const face=new T.Group()
  face.position.set(0,.88,-11.57)
  face.rotation.x=-.18
  parent.add(face)
  circle(face,m.iron,4.88,.266,0)
  for(const r of [4.64,4.8,5.1,4.33,3.81])circle(face,m.gold,r,.049,.18,96)
  circle(face,m.light,4.56,.029,.209,96)
  circle(face,m.copper,3.72,.105,.13)
  for(let i=0;i<60;i++){
    const a=i*turn/60,s=Math.sin(a),c=Math.cos(a)
    const hour=i%5===0
    box(face,hour?m.light:m.gold,s*4.1,c*4.1,.19,hour?.094:.04,hour?.61:.28,.075).rotation.z=-a
    if(hour){
      const stud=mesh(face,new T.OctahedronGeometry(.179),m.gold,s*3.71,c*3.71,.22)
      stud.rotation.z=-a;stud.scale.y=1.83
    }
  }
  batch(face)
  function hand(length:number){
    const hand=new T.Group();face.add(hand)
    box(hand,m.copper,0,length*.38,0,.16,length*1.17,.068)
    box(hand,m.light,0,length*.4,.046,.037,length*.94,.034)
    const tip=mesh(hand,new T.OctahedronGeometry(.22),m.gold,0,length*.86,.05);tip.scale.y=2.49
    batch(hand)
    return hand
  }
  const minute=hand(4),hour=hand(3.46)
  return (t:number)=>{
    minute.rotation.z=-t*.14-1.05
    hour.rotation.z=-t*.14/12+1.19
  }
}

function lamps(shell:T.Group,m:Foundry,halo:T.Texture,layout:CourtScenery){
  const lantern=basic(0xffc066)
  lantern.color.multiplyScalar(2.43)
  const flames:T.Sprite[]=[]
  for(const s of [-1,1]){
    const parent=layout.bay(shell,s),pillars=new T.Group()
    parent.add(pillars)
    const x=7.43*s,z=-5.19
    round(pillars,m.iron,x,-2.26,z,.3,.54,6.86,8)
    for(const [y,r,h] of [[.04,.49,.19],[.237,.399,.105],[.786,.334,.09],[1.07,.406,.192],[1.25,.379,.078],[2.08,.42,.124]]){
      round(pillars,m.copper,x,y,z,r*.98,r,h,8)
      round(pillars,m.gold,x,y+h*.51,z,r,r,.028,8)
    }
    round(pillars,lantern,x,1.67,z,.245,.214,.762,8)
    round(pillars,m.verdigris,x,2.41,z,.047,.483,.579,8)
    round(pillars,m.gold,x,2.78,z,.012,.113,.472,8)
    for(let j=0;j<8;j++){
      const a=turn*j/8
      box(pillars,m.iron,x+.273*Math.sin(a),1.66,z+.273*Math.cos(a),.042,.85,.05)
      const finial=mesh(pillars,new T.OctahedronGeometry(.081),m.gold,x+.39*Math.sin(a),2.108,z+.39*Math.cos(a))
      finial.scale.y=2.92
    }
    for(const y of [1.44,1.88])round(pillars,m.gold,x,y,z,.294,.294,.034,8)
    flames.push(glow(parent,halo,x,1.68,z+.31,4.13,0xff8f38,.58))
    glow(parent,halo,x,1.68,z+.381,1.58,0xffcb83,.73)
    const V=T.Vector3
    chain(pillars,m.copper,new V(x,1.12,z),new V(s*9.89,6.5,-4.54),.101)
    chain(pillars,m.copper,new V(x,.92,z),new V(s*7.59,.342,-2.49),.083)
    round(pillars,m.iron,s*7.59,-.522,-2.49,.126,.166,2,8)
    round(pillars,m.gold,s*7.59,.47,-2.49,.176,.16,.1,8)
    // The support acts as a bridge bearing for the side transfer wheels.
    box(pillars,m.verdigris,s*8.62,-1.72,-2.13,4.41,.47,.66)
    box(pillars,m.gold,s*8.62,-1.72,-1.81,4.41,.069,.05)
    box(pillars,m.iron,s*9.13,-3.27,-2.13,.28,4,.41).rotation.z=-s*.56
    round(pillars,m.copper,s*9.67,-.54,-2.13,.146,.21,.19,8)
    round(pillars,m.light,s*9.67,-.445,-2.13,.104,.14,.036,8)
    const rim=glow(parent,halo,s*8.36,-1.84,-2.71,8.97,0x87bbdc,.31)
    rim.scale.y=3.85
    batch(pillars,true)
  }
  return (time:number)=>{
    for(let i=0;i<flames.length;i++)flames[i].material.opacity=.59+.044*Math.sin(time*5+i)
  }
}

function structure(parent:T.Group,m:Foundry,halo:T.Texture,layout:CourtScenery){
  const frame=new T.Group();parent.add(frame)
  const V=T.Vector3
  for(const side of [-1,1]){
    const x=side*2.58
    box(frame,m.iron,x,-1.76,-8.54,.45,15,.58)
    box(frame,m.copper,x,-1.76,-8.23,.09,15,.07)
    for(const height of [-.26,.34,3.92,4.45,5.34]){
      box(frame,m.gold,x,height,-8.54,.612,.113,.731)
    }
    box(frame,m.iron,side*3.327,1.1,-8.56,.32,6.53,.36).rotation.z=side*.263
    box(frame,m.iron,side*6.98,-4,-7.29,.46,19,.5).rotation.z=-side*.09
    round(frame,m.copper,x,4.25,-8.52,.289,.289,1.12,12).rotation.x=PI/2
    chain(frame,m.copper,new V(side*2.58,.24,-8.29),new V(side*8.65,4.98,-7.58))
    const rig=layout.bay(parent,side,1)
    chain(rig,m.iron,new V(side*7.38,5.2,-6.1),new V(side*7.38,-7,-6.1),.133)
    chain(rig,m.copper,new V(side*7.91,-.12,-4.8),new V(side*7.91,-6,.62),.104)
    chain(rig,m.iron,new V(side*8.67,6.46,1.14),new V(side*8.67,-5,.62),.112)
    batch(rig,true)
    // A layer of cool haze behind the gears separates their dark spokes
    // from the distant viaduct without tinting the playable deck.
    const mist=glow(parent,halo,side*5.9,.34,-10.99,17.4,0xa4bfdf,.29)
    mist.scale.y=5.94
    glow(parent,halo,x,.36,-8.17,2.36,0xffb455,.35)
  }
  box(frame,m.iron,0,4.25,-8.52,5,.24,.32)
  box(frame,m.copper,0,5.49,-8.52,6.4,.21,.61)
  batch(frame,true)
}

export function belfry(scene:T.Scene,art:Art,halo:T.Texture){
  const root=new T.Group()
  root.name='Belfry'
  scene.add(root);root.visible=false
  const m=foundry(art)
  m.light.emissiveIntensity=.69
  const layout=new CourtScenery(6.05,5.35)
  const rear=layout.bay(root,0,-1)
  const bell=casting(rear,art,m,halo)
  const train=new T.Group()
  rear.add(train)
  const rotate=mechanism(train,m,layout),hands=dial(rear,m)
  const shadows:T.Mesh[]=[]
  train.traverse(n=>{if(n instanceof T.Mesh&&n.castShadow)shadows.push(n)})
  structure(rear,m,halo,layout)
  const wind=skyline(root,halo,layout),flicker=lamps(root,m,halo,layout)
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  let time=0,spin=0,skyTime=-1,simple=false
  function cue(e:Event){
    if(!root.visible)return
    const impulse=e.kind==='counter'||e.kind==='execute'?.74:e.kind==='pincer'||e.kind==='shatter'?.49:
      e.kind==='sync'||e.kind==='echo'?.32:0
    if(impulse){bell.impulse(impulse);spin=Math.max(spin,impulse*4)}
  }
  function draw(show:boolean,dt:number,court:Court|null=null){
    if(show&&!root.visible)skyTime=-1
    root.visible=show
    if(!show)return
    if(layout.fit(court))skyTime=-1
    const low=scene.userData.echoLowPower===true
    if(low!==simple){
      // The bell, pillars, deck and actors keep their shadows on both paths.
      // Omit only the secondary gear trains in the direct path's shadow pass.
      simple=low
      for(const part of shadows)part.castShadow=!simple
    }
    spin*=Math.exp(-2.4*dt)
    if(!still)time+=dt*(1+spin)
    rotate(time);hands(time);flicker(time)
    if(time-skyTime>=(simple?1/20:1/45)){
      wind(time)
      skyTime=time
    }
    bell.tick(dt,time)
  }
  return {draw,cue}
}
