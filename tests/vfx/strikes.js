import * as T from 'three'
import {actor} from '../../src/three/echo/knight.ts'
import {Art} from '../../src/three/echo/art.ts'
import {frame,STEP} from '../../src/three/echo/combat.ts'
import {weapons,weaponIds} from '../../src/three/echo/weapons.ts'
import {loadMocap} from '../../src/three/echo/mocapMotion.ts'
import {strikePack} from '../../src/three/echo/strikePack.js'

const $=s=>document.querySelector(s),host=$('main'),scrub=$('input')
const art=new Art()
const [,capture]=await Promise.all([art.load(()=>{}),loadMocap('/echo/mocap.json')])
art.mocap=capture
if(!strikePack){$('#source').value='base';$('#source').disabled=true}
art.strikes=strikePack
const halo=new T.Texture(),renderer=new T.WebGLRenderer({antialias:true})
const rigs={open:actor(art,halo,'hero'),base:actor(Object.assign(new Art(),art,{strikes:undefined}),halo,'hero')}
let rig=rigs[$('#source').value]
const canvas=renderer.domElement
host.append(canvas)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.01,40)
scene.environment=art.env
scene.environmentIntensity=.53
scene.background=new T.Color(0x101e30)
scene.add(new T.HemisphereLight(0xfff5ec,0x7788bb,1.45),rig.root,new T.GridHelper(22,22,0x384962,0x20344a))
const key=new T.DirectionalLight(0xffe7bc,2.7)
key.position.set(-4,7,3)
scene.add(key)
for(const id of weaponIds)$('#weapon').add(new Option(weapons[id].name,id))
let yaw=-.8,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
let bank=0,clock=0,index=-1,frames=[],idle
function render(){
  camera.position.set(Math.sin(yaw)*9,3.85,Math.cos(yaw)*9)
  camera.lookAt(0,1.4,.25)
  renderer.render(scene,camera)
}
new ResizeObserver(()=>{
  const w=host.clientWidth,h=host.clientHeight
  renderer.setSize(w,h,false)
  camera.right=Math.max(3.6,2.45*w/h);camera.left=-camera.right
  camera.top=camera.right*h/w;camera.bottom=-camera.top
  camera.updateProjectionMatrix()
  render()
}).observe(host)
function seek(n){
  if(n<=index){
    // Replay from a settled idle for identical mixer and grip history when scrubbing.
    clock+=1
    for(let i=0;i<18;i++)rig.update({...idle,age:i*STEP},clock+=STEP,STEP)
    index=-1
  }
  while(index<n)rig.update(frames[++index],clock+=STEP,STEP)
  const f=frames[n]
  scrub.value=n
  $('output').textContent=weapons[f.weapon].name+'　·　'+(f.pose==='idle'?'收招':'第 '+(f.combo+1)+' 刀')+
    (f.hit?'　命中':'')+'\n'+(n+1)+' / '+frames.length+' 格'
  render()
}
function reset(){
  const weapon=$('#weapon').value
  rig.setWeapon(weapon)
  idle={...frame(0,0),weapon}
  frames=[]
  for(const [combo,m] of weapons[weapon].combo.slice(0,Number($('#length').value)).entries()){
    for(let i=0;i<m.ticks;i++)frames.push({...idle,pose:'swing',art:'quick',combo,
      age:i*STEP,duration:m.ticks*STEP,contactAt:m.hit*STEP,hit:i===m.hit})
  }
  for(let i=0;i<21;i++)frames.push({...idle,age:i*STEP})
  scrub.max=frames.length-1
  index=0
  seek(0)
}
function play(on){playing=on;bank=0;$('#play').textContent=playing?'暫停':'播放'}
$('#play').onclick=()=>play(!playing)
$('#weapon').onchange=$('#length').onchange=reset
$('#source').onchange=()=>{
  const n=index
  scene.remove(rig.root)
  rig=rigs[$('#source').value]
  scene.add(rig.root)
  reset()
  seek(n)
}
$('#prev').onclick=()=>{play(false);seek(Math.max(0,index-1))}
$('#next').onclick=()=>{play(false);seek((index+1)%frames.length)}
scrub.oninput=()=>{play(false);seek(Number(scrub.value))}
canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){yaw-=e.movementX*.012;render()}}
reset();play(playing)
let last=performance.now()
renderer.setAnimationLoop(time=>{
  const delta=Math.min(.1,(time-last)/1000)
  last=time
  if(!playing)return
  bank+=delta*Number($('#rate').value)
  const steps=Math.floor(bank/STEP)
  if(steps>0){bank-=steps*STEP;seek((index+steps)%frames.length)}
})
