import * as T from 'three'
import {Art,halo} from '../src/three/echo/art.ts'
import {loadMocap} from '../src/three/echo/mocapMotion.ts'
import {strikePack} from '../src/three/echo/strikePack.js'
import {STEP,emptyInput} from '../src/three/echo/combat.ts'
import {drawRecording} from '../src/three/echo/recording.ts'
import {atmosphere} from '../src/three/echo/atmosphere.ts'
import {BattleAudio} from '../src/three/echo/audio.ts'
import {encounter,choreography,at} from './encounter.mjs'
import {abbey} from './abbey.js'
import {belfry} from './belfry.js'
import {loadActions} from './actions.mjs'
import {cast} from './cast.js'
import {vestments} from './vestments.js'
import {effects} from './effects.js'

const $=s=>document.querySelector(s),query=new URLSearchParams(location.search)
const mode=['play','studio','empty'].includes(query.get('mode'))?query.get('mode'):'demo'
const studio=mode==='studio',empty=mode==='empty',play=mode==='play'
const capture=query.has('capture'),cfg={gold:'#ffb054',cyan:'#62ffed',trail:1,sparks:1,rings:true,reduce:matchMedia('(prefers-reduced-motion:reduce)').matches}
const sound=new BattleAudio()
sound.on=false
const defaults={...cfg},held=new Set(),press=new Set()
let paused=query.has('pause')||capture,low=query.has('low'),clean=query.has('clean')||capture
let g,n,frame,clock,carry=0,notice='',until=0,angle=0,zoom=1
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:capture})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.12,85),art=new Art(),shine=halo()
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04
const canvas=renderer.domElement;$('main').append(canvas)
const [,motion]=await Promise.all([art.load(v=>$('#loader small').textContent='鐘樓載入中　'+Math.round(v*100)+'%'),loadMocap('./echo/mocap.json')])
art.strikes=strikePack;art.mocap=motion
canvas.dataset.strikes=strikePack?'opengame':'procedural'
const original=query.has('original')
const composed=empty&&!original&&!query.has('front')
const legacy=empty||original||query.has('oldCast')
const [weather,sets,actions]=await Promise.all([
  original?belfry(scene,art,shine):abbey(scene,art,shine,camera),
  legacy?null:vestments(),
  legacy||query.has('oldMotion')?null:loadActions()
])
const rigs=cast(scene,art,shine,sets,actions)
const portrait=mode==='demo'?query.get('portrait'):null
const modelsOnly=mode==='demo'&&query.has('models')
const fxRoot=portrait||modelsOnly?new T.Group():scene
if(fxRoot!==scene)scene.add(fxRoot)
if(modelsOnly)fxRoot.visible=false
const fx=effects(fxRoot,shine,rigs,cfg)
const display=atmosphere(renderer,scene,camera,weather.volume)
function size(){
  camera.aspect=capture?16/9:innerWidth/innerHeight;camera.updateProjectionMatrix()
  renderer.setPixelRatio(capture?1:Math.min(low?1:1.5,devicePixelRatio))
  renderer.setSize(capture?1280:innerWidth,capture?720:innerHeight,false)
  scene.userData.echoLowPower=low||display.reduced
  canvas.dataset.quality=scene.userData.echoLowPower?'direct':'full'
  $('#quality').textContent=low?'流暢':'細緻'
}
size();window.addEventListener('resize',size)
const labels={pincer:'時間夾擊',sync:'殘響共鳴',execute:'時間處決',counter:'完美格擋',evade:'精準閃避',rupture:'破　勢',echo:'四秒重演'}
let hold=null
const preview=document.createElement('canvas')
preview.width=preview.height=1024
const ink=preview.getContext('2d'),map=new T.CanvasTexture(preview)
map.colorSpace=T.SRGBColorSpace
const path=new T.Mesh(new T.PlaneGeometry(24,24),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
path.rotation.x=-Math.PI/2;path.position.y=.12;path.visible=false;path.renderOrder=6;scene.add(path)
function showPreview(now){
  path.visible=true
  const frame=Math.floor((now-hold-165)*.06)%240
  ink.clearRect(0,0,1024,1024)
  ink.save();ink.translate(512,512);ink.scale(1024/24,1024/24)
  drawRecording(ink,g,now/1000,frame)
  ink.restore();map.needsUpdate=true
  draw()
  $('#cue').textContent='殘響預覽　'+(frame/60).toFixed(1)+' s　·　放開 E 重演'
}
const clips=[[0,87],[212,316],[306,418],[671,764]]
const bounds=()=>studio?clips[+$('#clip').value]:[0,1799]
function input(){
  const k=emptyInput(),down=s=>held.has(s)||press.has(s)
  k.x=+down('KeyD')-down('KeyA');k.z=+down('KeyS')-down('KeyW')
  k.attack=down('KeyJ');k.tap=press.has('KeyJ');k.heavy=down('KeyL')
  for(const [key,name] of Object.entries({Space:'dash',KeyK:'parry',KeyE:'echo',KeyF:'swap',KeyC:'weaponSkill',KeyX:'technique',KeyV:'ultimate',KeyR:'astral'}))k[name]=press.has(key)
  press.clear();return k
}
function init(){
  hold=null;path.visible=false;press.clear();held.clear()
  g=encounter();frame=n=0;notice='';until=0;clock=0;carry=0
  fx.reset()
  for(const rig of [rigs.hero,rigs.boss,rigs.echo])rig.resetPhysics()
  rigs.update(g,0,STEP,empty)
  if(studio)advance(bounds()[0],true)
}
function advance(to,quiet=false){
  while(n<to){
    g.events.length=0
    const k=play?input():choreography(g,n)
    g.step(k)
    if(!quiet&&!paused&&sound.on)sound.playFrame(g.events,g.hero.x)
    clock+=STEP;n++
    for(const e of g.events){
      if(labels[e.kind]){notice=labels[e.kind];until=clock+.61}
      if(e.kind==='damage')rigs.hero.react('damage',e.angle,e.value)
      if(e.kind==='sync'||e.kind==='pincer')rigs.hero.react('sync')
    }
    rigs.update(g,clock,STEP,false)
    fx.draw(g,STEP)
  }
}
function seek(f){
  const tick=studio?f:at(f)
  if(tick<n||f===0)init()
  frame=f
  if(!empty)advance(tick,tick-n>10)
}
const ease=x=>T.MathUtils.smoothstep(x,0,1)
function draw(){
  const h=g.hero,m=g.enemies[0],demo=mode==='demo',t=frame/60
  const intro=demo&&!cfg.reduce?1-ease(t/3.4):0
  const close=demo&&!cfg.reduce?ease((t-27.5)/2.5):0
  const center=new T.Vector3(0,.72,0)
  if(!empty){
    center.x=(h.x+m.x)*.31;center.z=(h.z+m.z)*.31
    if(g.echo){
      const w=ease(Math.min(g.echoTime,240-g.echoTime)/24)
      center.lerp(new T.Vector3((h.x+m.x+g.echo.x)*.23,0,(h.z+m.z+g.echo.z)*.23),w)
    }
  }
  if(studio)center.x+=1.78
  center.y=composed ? .12 : 1.16
  center.lerp(new T.Vector3(-5.42,1.91,-6.4),intro)
  const pitch=(composed ? .712 : .66)-intro*.36-close*.29+(studio?.045:0)
  const camAngle=angle-(composed ? .411 : 0)-intro*.21-close*.4+(demo&&!cfg.reduce?.14*Math.sin(Math.max(0,t-3.4)*.53):0)
  const far=Math.max(16.85,Math.hypot(h.x-m.x,h.z-m.z)*1.22+5)
  const d=(composed?17.07:empty?18.4:far-intro*7.8-close*7.3)*zoom*Math.max(1,1.47/camera.aspect)
  camera.position.set(center.x+d*Math.cos(pitch)*Math.sin(camAngle),center.y+d*Math.sin(pitch),center.z+d*Math.cos(pitch)*Math.cos(camAngle))
  if(demo&&query.get('view')==='flank'){
    const bearing=angle+.113
    const radius=7.44*zoom*Math.max(1,1.55/camera.aspect)
    center.set((h.x+m.x)*.19,1.45,(h.z+m.z)*.19)
    camera.position.set(center.x+radius*Math.sin(bearing),center.y+radius*.674,center.z+radius*Math.cos(bearing))
  }
  let restore
  if(demo&&['hero','echo','boss'].includes(portrait)&&rigs[portrait].root.visible){
    restore=rigs.isolate(portrait)
    fxRoot.visible=false
    const target=rigs[portrait].root
    const bladeStudy=portrait==='hero'&&query.get('view')==='blade'
    const footwork=portrait==='hero'&&query.get('view')==='footwork'
    const bearing=footwork?angle-2.15:target.rotation.y+angle+(bladeStudy?-1.06:query.has('back')?2.55:portrait==='hero'?.14:.27)
    const radius=(footwork?5.9:bladeStudy?6.15:portrait==='boss'?7.3:4.48)*zoom*Math.max(1,1.45/camera.aspect)
    center.copy(target.position);center.y+=bladeStudy?1.84:portrait==='boss'?1.78:1.04
    if(footwork)center.set(1.31,1.73,-.97)
    camera.position.copy(center).add(new T.Vector3(Math.sin(bearing),.23,Math.cos(bearing)).multiplyScalar(radius))
  }
  camera.lookAt(center)
  weather(demo&&frame<204?t:clock+(demo?3.4:0),g.echo?1-g.echoTime/240:g.history.length/240,low,cfg.reduce)
  fx.camera(camera,portrait||modelsOnly||empty)
  display.render(0)
  fx.finish()
  if(restore){restore();fxRoot.visible=!modelsOnly}
  if(clean)return
  $('header .bar i').style.transform='scaleX('+m.hp/m.max+')'
  $('.posture i').style.transform='scaleX('+m.resolve/m.resolveMax+')'
  $('#life i').style.transform='scaleX('+g.health/120+')'
  $('#life span').textContent=g.health+' / 120'
  $('#cue').textContent=until>clock?notice:''
  $('#message').textContent=empty?'':!m.hp?'鐘聲已歇':!g.health?'按 T 再戰':''
  if(play){
    const keys=[['J','連斬'],['L','蓄力'],['K','格擋'],['␣','翻滾'],[g.echo?'F':'E',g.echo?(g.canSkill?'斷空':'重演中'):g.hasEcho?'就緒':(4-g.history.length/60).toFixed(1)+'s'],['C','裂空斬',g.weaponArt.cooldown],['X','弧刃',g.technique.cooldown],['R','炎輪',g.astral.cooldown],['V',g.technique.energy+'%']]
    const html=keys.map(([k,s,cd])=>'<div class="'+(k==='E'&&g.hasEcho||k==='V'&&g.technique.energy===100?'ready':'')+'"><b>'+k+'</b>'+(cd?(cd/60).toFixed(1)+'s':s)+'</div>').join('')
    if($('#keys').innerHTML!==html)$('#keys').innerHTML=html
  }else{
    $('#seek').value=studio?n:frame
    $('output').textContent=studio?'第 '+n+' 格':t.toFixed(1)+' / 30.0 s'
  }
}
function pause(on){paused=on;if(on){sound.silence();hold=null;path.visible=false;press.clear();held.clear()}$('#pause').textContent=on?'繼續':'暫停'}
function ui(){
  document.body.className=mode+(clean?' clean':'')
  $('aside').hidden=!studio
  $('#tips').textContent=(play?'WASD 移動　·　先 C 再繞背，按住 E 預覽，放開接 X':studio?'拖動旋轉　·　滾輪縮放　·　左右鍵逐格':'第四聲鐘響　·　雨夜鐘樓　·　'+(empty?'拖動旋轉':'30 秒實機演武'))+'　·　H 隱藏介面'
  const [start,end]=bounds();$('#seek').min=start;$('#seek').max=end
  for(const b of document.querySelectorAll('[data-mode]')){
    b.classList.toggle('on',b.dataset.mode===mode)
    b.onclick=()=>{
      const q=new URLSearchParams({mode:b.dataset.mode})
      if(low)q.set('low','')
      for(const [key,val] of Object.entries(cfg))if(val!==defaults[key])q.set(key,String(val))
      location.search=q.toString()
    }
  }
  pause(paused)
}
function reset(){init();frame=bounds()[0];angle=0;zoom=1;pause(false);draw()}
$('#audio').onclick=()=>{sound.toggle();$('#audio').textContent=sound.on?'靜音':'音效'}
$('#pause').onclick=()=>pause(!paused);$('#reset').onclick=reset
$('#quality').onclick=()=>{low=!low;size();draw()}
$('#clip').onchange=()=>{ui();reset()}
function jump(value){pause(true);seek(T.MathUtils.clamp(value,...bounds()));draw()}
$('#seek').oninput=e=>jump(+e.target.value)
$('#prev').onclick=()=>jump(frame-1);$('#next').onclick=()=>jump(frame+1)
for(const id in cfg){
  const el=$('#'+id)
  if(query.has(id)){
    if(el.type==='checkbox')cfg[id]=query.get(id)==='true'
    else{el.value=query.get(id);cfg[id]=el.type==='range'?+el.value:el.value}
  }
  if(el.type==='checkbox')el.checked=cfg[id]
  el.oninput=()=>{cfg[id]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value
    if(studio&&paused){const f=frame;init();seek(f);draw()}}
}
$('#defaults').onclick=()=>{for(const [id,val] of Object.entries(defaults)){const el=$('#'+id);if(el.type==='checkbox')el.checked=val;else el.value=val}
  Object.assign(cfg,defaults);reset()}
$('#save').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(cfg,null,2)],{type:'application/json'}))
  a.download='fourth-bell.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
window.onkeydown=e=>{
  if(e.code!=='KeyH'&&(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement&&e.target.type==='color'))return
  if(e.code==='Space')e.preventDefault()
  if(e.repeat)return
  if(e.code==='Escape'&&hold!==null){hold=null;path.visible=false;return}
  if(play&&e.code==='KeyE'&&g.hasEcho&&!paused){hold=performance.now();return}
  if(e.code==='KeyH'){clean=!clean;ui();draw()}
  else if(e.code==='KeyP'||e.code==='Space'&&!play)pause(!paused)
  else if(e.code==='KeyT')reset()
  else if(e.code.startsWith('Arrow')&&!play&&!empty){e.preventDefault();jump(frame+(e.code==='ArrowRight'?1:-1))}
  else if(play&&!paused){press.add(e.code);held.add(e.code)}
}
window.onkeyup=e=>{
  held.delete(e.code)
  if(e.code==='KeyE'&&hold!==null){hold=null;path.visible=false;press.add('KeyE')}
}
window.onblur=()=>{held.clear();press.clear();if(play&&g.mode==='fight')pause(true)}
canvas.onpointerdown=e=>{if(!play)canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){angle+=e.movementX*.006;draw()}}
canvas.onwheel=e=>{zoom=T.MathUtils.clamp(zoom+e.deltaY*.00055,.68,1.29);draw()}
window.onresize=()=>{size();draw()}
ui();init();seek(Math.max(bounds()[0],Math.min(bounds()[1],Number(query.get('frame'))||0)));draw()
$('#loader').remove()
if(capture)window.renderBell=f=>{seek(f);draw();return canvas.toDataURL('image/jpeg',.94)}
let last=performance.now()
if(!capture)renderer.setAnimationLoop(now=>{
  const elapsed=Math.min(.15,(now-last)*.001);last=now
  if(paused)return
  if(hold!==null){if(now-hold>=165)showPreview(now);return}
  carry+=elapsed*60*(studio?+$('#rate').value:1)
  const steps=Math.floor(carry)
  if(!steps)return
  carry-=steps
  if(play){advance(n+steps);frame=n}
  else if(empty){clock+=steps*STEP;frame+=steps}
  else if(frame+steps>bounds()[1]){init();frame=bounds()[0]}
  else seek(frame+steps)
  draw()
})
