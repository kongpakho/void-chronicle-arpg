import * as T from 'three'
import {basic,batch,box,glow,mesh,metal,PI,round,turn,type Art} from './art'
import {arcade,orrery,standards} from './fieldRooms'
import {deepView} from './deepView'
import type {Duel,Point} from './combat'
import type {Field} from './field'
import {CourtScenery} from './courtScenery'

function contact(parent:T.Group,smoke:T.Texture){
  const shade=new T.MeshBasicMaterial({map:smoke,color:0x040310,transparent:true,depthWrite:false})
  const plane=mesh(parent,new T.PlaneGeometry(2,1.8),shade,0,.029)
  plane.rotation.x=-PI/2
  plane.renderOrder=1
}

function prototypes(art:Art,smoke:T.Texture){
  // Use the neutral grain from the combat material pack. A dungeon run never
  // has to wait for the town's wood textures or prop meshes.
  const plank=art.surface('steel',0xba6d36,.03,.92)
  const worn=art.surface('steel',0x92502a,.05,.89)
  const iron=art.surface('steel',0x3c4147,.69,.54)
  const brass=metal(0xe5ab5e,.44,.64)
  const crate=new T.Group(),barrel=new T.Group()
  crate.name='Braced crate';barrel.name='Oak barrel'
  for(let i=-1;i<=1;i++)box(crate,i?plank:worn,i*.258,.418,0,.247,.74,.74)
  for(const s of [-1,1]){
    for(const y of [.099,.732]){
      box(crate,iron,0,y,.384*s,.8,.098,.048)
      box(crate,iron,.384*s,y,0,.048,.098,.8)
      for(const x of [-.315,.315])box(crate,brass,x,y,.41*s,.051,.048,.018)
    }
    box(crate,plank,0,.42,.399*s,.87,.093,.054).rotation.z=-.68
    box(crate,plank,.4*s,.42,0,.05,.093,.87).rotation.x=-.68
    box(crate,iron,.322*s,.79,0,.067,.043,.808)
    box(crate,brass,0,.803,0,.8,.046,.068).rotation.y=s*PI/4
  }
  // Taper each stave into the hoops and leave a narrow recess between boards.
  round(barrel,iron,0,.48,0,.314,.314,.89)
  for(let i=0;i<14;i++){
    const theta=turn*i/14
    for(const s of [-1,1]){
      const profile=new T.CylinderGeometry(s>0?.33:.404,s>0?.404:.33,.435,2,1,false,theta,turn/14-.016)
      mesh(barrel,profile,i%2?plank:worn,0,.48+s*.216,0)
    }
  }
  for(const s of [-1,1]){
    round(barrel,iron,0,.48+s*.373,0,.368,.368,.095,24)
    round(barrel,brass,0,.48+s*.382,0,.371,.371,.023,24)
  }
  round(barrel,iron,0,.48,0,.413,.413,.096,24)
  round(barrel,worn,0,.925,0,.308,.308,.025)
  round(barrel,brass,.114,.942,0,.066,.066,.018,8)
  for(const prop of [crate,barrel]){
    batch(prop)
    contact(prop,smoke)
  }
  return {crate,barrel}
}

function treasure(smoke:T.Texture){
  const root=new T.Group()
  root.name='Hidden coffer'
  const brass=metal(0xf9be59,.31,.72),blue=metal(0x182c52,.39,.55)
  const star=basic(0xffde73)
  star.color.multiplyScalar(2.8)
  box(root,blue,0,.253,0,1.03,.45,.622)
  box(root,star,0,.481,0,.955,.027,.54)
  for(const y of [.073,.428])box(root,brass,0,y,0,1.063,.074,.665)
  for(const x of [-.381,.381])box(root,brass,x,.246,0,.077,.39,.672)
  box(root,brass,0,.388,.349,.179,.19,.069).rotation.z=PI/4
  box(root,star,0,.39,.395,.091,.091,.024).rotation.z=PI/4
  batch(root)
  contact(root,smoke)
  const lid=new T.Group()
  root.add(lid)
  lid.position.set(0,.48,-.318)
  for(const x of [0,-.381,.381]){
    const r=x?.338:.319
    const arch=new T.CylinderGeometry(r,r,x?.074:1.04,14,1,false,0,PI)
    mesh(lid,arch,x?brass:blue,x,0,.318).rotation.z=PI/2
  }
  box(lid,brass,0,0,.318,1.03,.034,.656)
  batch(lid)
  const token=new T.Group()
  root.add(token)
  mesh(token,new T.OctahedronGeometry(.145),star).scale.y=2.04
  mesh(token,new T.TorusGeometry(.23,.016,5,20),star).rotation.x=-.48
  batch(token)
  glow(token,smoke,0,0,0,1.69,0xffbd34,.98)
  const gleam=glow(root,smoke,0,.72,.035,2.75,0xffb32f,.5)
  const outline=mesh(root,new T.RingGeometry(.717,.746,40),star,0,.032)
  outline.rotation.x=-PI/2
  let age=0,opened=0
  function reset(){age=opened=0;root.visible=false}
  function draw(field:Field,hero:Point,t:number,dt:number,still:boolean){
    // A slash in pickup range can both reveal and collect the chest between
    // renders. Its stable position still lets the lid and reward animate.
    const p=field.chestPoint
    if(!p||opened>=1.18){root.visible=false;return}
    age+=dt
    if(field.chest)opened+=dt
    root.visible=true
    root.position.set(p.x,0,p.z)
    const appear=still?1:T.MathUtils.smoothstep(age,0,.17)
    const leave=T.MathUtils.smoothstep(opened,.88,1.18)
    root.scale.setScalar(appear*(1-leave))
    lid.rotation.x=-1.96*(still?Number(field.chest):T.MathUtils.smoothstep(opened,0,.33))
    const fly=still?0:T.MathUtils.smoothstep(opened,.19,.86)
    token.visible=!still||!field.chest
    token.position.set((hero.x-p.x)*fly,1.23+.076*Math.sin(3.7*t)+.72*Math.sin(PI*fly),(hero.z-p.z)*fly)
    token.rotation.y=t*2.2
    token.scale.setScalar(1-T.MathUtils.smoothstep(fly,.7,1))
    gleam.material.opacity=field.chest?.96*(1-fly):.52+.13*Math.cos(4*t)
    outline.visible=!field.chest
  }
  return {root,draw,reset}
}

function breakables(art:Art,smoke:T.Texture){
  const root=new T.Group(),models=prototypes(art,smoke)
  const chest=treasure(smoke)
  root.name='Salvage'
  root.add(chest.root)
  const props:{body:T.Group;burst:T.Sprite;age:number}[]=[]
  const count=10
  const pieces=new T.InstancedMesh(new T.BoxGeometry(),metal(0xc0824a,.74,.19),4*count)
  pieces.instanceMatrix.setUsage(T.DynamicDrawUsage)
  pieces.frustumCulled=false
  const pose=new T.Object3D()
  root.add(pieces)
  function enter(field:Field){
    chest.reset()
    for(const [i,p] of field.containers.entries()){
      if(!props[i]){
        const body=models[p.kind].clone()
        const burst=glow(root,smoke,0,.48,0,1.9,0xffb95a)
        root.add(body)
        props.push({body,burst,age:0})
      }
      const item=props[i]
      item.body.position.set(p.x,0,p.z)
      item.body.rotation.y=.37+i*.63
      item.body.scale.setScalar(p.radius/.48)
      item.body.visible=true
      item.burst.position.set(p.x,.48,p.z)
      item.burst.visible=false
      item.age=0
    }
  }
  function draw(field:Field,hero:Point,t:number,dt:number,still:boolean,low:boolean){
    let n=0
    for(let i=0;i<field.containers.length;i++){
      const box=field.containers[i],item=props[i]
      if(!box.broken)continue
      item.body.visible=false
      const age=item.age+=dt
      item.burst.visible=age<.24
      item.burst.material.opacity=.93*(1-Math.min(1,age/.24))
      if(still||age>1.12)continue
      const size=1-T.MathUtils.smoothstep(age,.65,1.12)
      for(let j=0;j<(low?5:count);j++){
        // Ballistic motion with a damped first bounce. Evaluate by age so
        // long frames don't launch fragments back up through the scene.
        const angle=2.4*j+i,up=1.22+(j%4)*.68
        const land=(up+Math.sqrt(up*up+11.2))/14,after=age-land
        const y=age<land?.4+up*age-7*age*age:Math.max(0,after*((14*land-up)*.29-7*after))
        const travel=.1+(1.51+.38*(j%3))*(Math.min(age,land)+.21*Math.max(0,after))
        const tumble=Math.min(age,land)*(1-T.MathUtils.smoothstep(after,-.06,.19))
        pose.position.set(box.x+travel*Math.sin(angle),.044+y,box.z+travel*Math.cos(angle))
        pose.rotation.set(8*tumble,angle+3*Math.min(age,land+.15),6*tumble)
        pose.scale.set((.13+.059*(j%5))*size,.055*size,.092*size)
        pose.updateMatrix()
        pieces.setMatrixAt(n++,pose.matrix)
      }
    }
    pieces.count=n;pieces.visible=n>0
    if(n)pieces.instanceMatrix.needsUpdate=true
    chest.draw(field,hero,t,dt,still)
  }
  return {root,enter,draw}
}

function eliteMarker(){
  const ring=new T.Group(),gold=basic(0xffbb52)
  ring.name='Elite insignia'
  for(let i=0;i<4;i++){
    const a=i*PI/2
    mesh(ring,new T.RingGeometry(.934,1,12,1,a+.16,PI/2-.32),gold).rotation.x=-PI/2
    box(ring,gold,.99*Math.sin(a),0,.99*Math.cos(a),.184,.003,.184).rotation.y=a+PI/4
  }
  batch(ring)
  return ring
}

// Allocate a room only on its first visit. Re-entering the same room keeps
// its geometry and materials, but never its previous interaction state.
export function fieldView(scene:T.Scene,art:Art,smoke:T.Texture){
  const root=new T.Group()
  root.name='Dungeon field'
  root.visible=false
  scene.add(root)
  const motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  let current:Field|null=null
  let salvage:ReturnType<typeof breakables>|undefined
  let cloister:T.Group|undefined,flags:T.Group|undefined
  const arcadeBays=new CourtScenery(6,4.92),standardBays=new CourtScenery(7.55,5)
  let puzzle:ReturnType<typeof orrery>|undefined
  let cinders:ReturnType<typeof deepView>|undefined
  const markers:T.Group[]=[]
  function show(layer:T.Group){
    if(!layer.parent)root.add(layer)
    layer.visible=true
  }
  function reset(){
    current=null
    root.visible=false
    for(const child of root.children)child.visible=false
  }
  function enter(field:Field){
    reset()
    current=field
    root.visible=true
    if(field.containers.length){
      salvage??=breakables(art,smoke)
      salvage.enter(field)
      show(salvage.root)
    }
    if(field.kind==='skirmish')show(cloister??=arcade(art,smoke,arcadeBays))
    if(field.kind==='elite')show(flags??=standards(art,smoke,standardBays))
    if(field.kind==='puzzle'){
      puzzle??=orrery(art,smoke)
      show(puzzle.root)
    }
  }
  function draw(g:Duel,t:number,dt:number){
    const f=g.field
    if(!f){if(current)reset();return}
    if(f!==current)enter(f)
    if(f.kind==='skirmish')arcadeBays.fit(g.court)
    if(f.kind==='elite')standardBays.fit(g.court)
    const still=!!motion?.matches
    const clock=still?0:t
    if(g.deep&&(f.kind==='chapel'||f.kind==='tower'||f.kind==='elite')){
      cinders??=deepView(smoke)
      show(cinders.root)
      cinders.draw(f.kind,clock,scene.userData.echoLowPower,g.court)
    }else if(cinders)cinders.root.visible=false
    if(f.containers.length)salvage!.draw(f,g.hero,clock,dt,still,scene.userData.echoLowPower)
    if(f.kind==='puzzle')puzzle!.draw(f,clock)
    let used=0
    for(const enemy of g.enemies){
      if(!enemy.elite||!enemy.hp)continue
      const marker=markers[used++]??=eliteMarker()
      show(marker)
      marker.position.set(enemy.x,.032,enemy.z)
      marker.scale.setScalar(enemy.radius+.29)
      marker.rotation.y=clock*.54
    }
    for(;used<markers.length;used++)markers[used].visible=false
  }
  return {draw,reset}
}
