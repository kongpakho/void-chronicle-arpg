import * as T from 'three'
import {Duel} from '../../src/three/echo/combat.ts'
import {worldEffects} from '../../src/three/echo/worldEffects.ts'
import {Field} from '../../src/three/echo/field.ts'
import {courts} from '../../src/three/echo/courts.ts'

const samples=[
  ['命中','hit'],['強擊','hit',{empowered:true}],['格擋','block'],['完美格擋','counter'],['護盾破碎','shatter'],['連擊','blade',{combo:2}],
  ['閃避','dash'],['殘影','twin'],['換位','swap'],['回溯','rewind',{origin:{x:-1.5,z:0}}],['擊倒','drop'],['處決','execute'],
  ['炎輪','blade'],['星隕','shift'],['霜鐘','focus'],['回血','potion'],['復活','rebirth'],['庇護','shelter'],
  ['鎖月','quake',{},0],['逐光','quake',{},1],['織夢','quake',{},2],['寒鴉','quake',{},3],['蝕日','quake',{},4],['穿透','cast',{trace:{type:'line',reach:5},x:-2.5,angle:Math.PI/2}],
  ['震地','stomp',{},0],['雷擊','stomp',{},1],['凍土','stomp',{},2],['霜雨','stomp',{},3],['爆燃','stomp',{},4],['熱泉','stomp',{terrain:'vent'}],
  ['星門','gate'],['地霧','fog'],['寶箱','treasure'],['傳說裝備','legend'],['共鳴','solved'],['倒地','land']
]
const scene=new T.Scene(),camera=new T.PerspectiveCamera(41,1.68,.05,80)
const renderer=new T.WebGLRenderer({antialias:true})
renderer.setSize(336,200)
renderer.setClearColor(0x111d30)
const errors=[],status=document.querySelector('pre')
renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getProgramInfoLog(p)+gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))
const grid=new T.GridHelper(24,24,0x2b435d,0x1c304a)
scene.add(grid)
scene.userData.echoLowPower=location.search.includes('low')
const halo=new T.Texture(),fx=worldEffects(scene,halo)
await fx.prepare()
let peak=0
for(const [name,kind,props,boss] of samples){
  fx.reset()
  const g=new Duel(17)
  g.hero.x=g.hero.z=0
  g.enemies=[]
  g.mode='fight'
  if(boss!==undefined)g.eclipse={index:boss,zones:[]}
  if(kind==='gate'){g.wave=1;g.field=new Field('tower',1)}
  else if(kind==='legend')g.finery={legendary:[true]}
  else if(kind==='fog'||kind==='treasure'){
    g.field=new Field('chapel',1)
    if(kind==='treasure')g.field.chestPoint={x:0,z:0}
  }else if(!props&&['blade','shift','focus'].includes(kind)){
    g.astral={effect:{style:kind,x:0,z:0,tick:12}}
  }else g.events.push({x:0,z:0,angle:.3,value:3.1,kind,...props})
  const {x,z}=kind==='gate'?courts[1].pads[0]:kind==='fog'?{x:-3,z:-3.8}:{x:0,z:0}
  camera.position.set(x+2.4,3.6,z+5.8)
  camera.lookAt(x,.77,z)
  fx.step(g)
  const row=document.createElement('figure'),caption=document.createElement('figcaption'),img=new Image()
  caption.textContent=name;row.append(img,caption);document.querySelector('main').append(row)
  const instant=kind==='fog'||kind==='gate'?1.4:kind==='quake'?.27:.095
  for(const time of [0,instant,instant+.22]){
    g.time=time
    fx.draw(g,1/60,false)
    renderer.render(scene,camera)
    peak=Math.max(peak,renderer.info.render.calls)
    if(renderer.getContext().getError())errors.push(name)
    if(time===instant)img.src=renderer.domElement.toDataURL()
  }
}
fx.reset();grid.dispose();halo.dispose()
const {geometries,textures}=renderer.info.memory
if(geometries||textures)errors.push(JSON.stringify({geometries,textures}))
status.textContent=errors.length?errors.join(' '):samples.length+' 個場景　/　峰值 '+peak+' 次繪製　/　WebGL 通過'
renderer.dispose()
