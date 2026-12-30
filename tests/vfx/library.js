import * as T from 'three'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {effects,categories,loadEffect} from '../../vendor/00gamedevs/index.js'

const $=s=>document.querySelector(s),stage=$('section'),status=$('#state')
const renderer=new T.WebGLRenderer({antialias:true})
stage.append(renderer.domElement)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.05,150)
scene.background=new T.Color(0x091526)
scene.add(new T.GridHelper(50,50,0x335371,0x142a40),new T.HemisphereLight(0xffedca,0x487bb2,2))
const subject=new T.Mesh(new T.IcosahedronGeometry(1.2,1),new T.MeshStandardMaterial({color:0xd3b479}))
subject.position.y=1.25
scene.add(subject)
const blade=new T.Mesh(new T.BoxGeometry(.14,3.6,.1).translate(0,1.8,0),
  new T.MeshBasicMaterial({color:0xffdda4}))
blade.position.y=.65
blade.visible=false
scene.add(blade)
const audit=new URLSearchParams(location.search).has('audit')
const errors=[]
let current,serial=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
function fail(error){
  errors.push(String(error))
  status.textContent='預覽失敗　'+error
}
renderer.debug.onShaderError=(gl,p,v,f)=>fail(gl.getProgramInfoLog(p)+gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))
function resize(){
  const w=audit?256:stage.clientWidth,h=audit?160:stage.clientHeight
  renderer.setSize(w,h,false)
  current?.composer?.setSize(w,h)
  camera.aspect=w/h;camera.updateProjectionMatrix()
}
new ResizeObserver(resize).observe(stage)
resize()
function release(){
  if(!current)return
  const {fx,composer}=current
  if(current.item.runtimeModule==='legacy')fx.group?.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
  fx.group?.removeFromParent()
  if(composer){
    for(const pass of composer.passes)if(pass!==fx)pass.dispose()
    composer.dispose()
  }
  fx.dispose()
  current=null
  renderer.setRenderTarget(null)
}
function restart(){
  if(!current)return
  const {fx,composer}=current
  fx.reset()
  if(composer)fx.trigger(new T.Vector2(.5,.5))
  current.age=0
}
function draw(dt){
  const {fx,item,composer}=current
  if(current.age>6||fx.finished||composer&&current.age>.95)restart()
  current.age+=dt
  const distance=Number($('input[type=range]').value)
  camera.position.set(.44*distance,.43*distance,.81*distance)
  camera.lookAt(0,1,0);camera.updateMatrixWorld()
  if(blade.visible){
    blade.rotation.set(.55,0,Math.sin(current.age*3.6)*1.46)
    blade.updateMatrixWorld()
  }
  if(dt)fx.update(dt)
  if(composer)composer.render(dt)
  else if(item.requiredRenderHook)fx.render(renderer,scene,camera)
  else renderer.render(scene,camera)
}
async function show(item){
  const token=++serial
  release()
  $('h2').textContent=item.name.zh
  $('#info').textContent=item.name.en+'　·　'+item.id
  status.textContent='載入中'
  for(const el of document.querySelectorAll('nav button'))el.classList.toggle('active',el.id===item.id)
  const mod=await loadEffect(item.id)
  if(serial!==token)return
  const fx=mod.default()
  current={fx,item,age:0}
  subject.visible=!fx.group
  blade.visible=item.hasAttachWeapon
  if(blade.visible)fx.attachWeapon(blade,{base:[0,0,0],tip:[0,3.6,0]})
  if(fx.group){
    scene.add(fx.group)
    if(item.id==='interactive-ground-fog')fx.prepare(renderer)
    // r180 carries the last explicit shader precision into later materials.
    // Keep a mediump effect from changing unrelated highp shader pairs.
    fx.group.traverse(node=>{
      if(node.material?.isShaderMaterial&&node.material.precision===null)
        node.material.precision=renderer.capabilities.precision
    })
    if(item.category==='beam')fx.setEndpoints?.(new T.Vector3(-4,1,0),new T.Vector3(4,1,0))
  }else{
    const composer=current.composer=new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene,camera))
    fx.setSubjects(scene,camera,[subject])
    composer.addPass(fx)
    composer.addPass(new OutputPass())
    fx.trigger(new T.Vector2(.5,.5))
  }
  status.textContent='編號 '+item.catalogNumber+'　·　共 '+effects.length+' 款'
  if(paused&&!audit)draw(.15)
}
function list(){
  const term=$('input').value.trim().toLowerCase()
  const buttons=effects.filter(e=>(!$('select').value||$('select').value===e.category)&&
    [e.id,e.name.zh,e.name.en,String(e.catalogNumber).padStart(3,'0')].join(' ').toLowerCase().includes(term)).map(item=>{
    const button=document.createElement('button')
    button.id=item.id
    button.textContent=String(item.catalogNumber).padStart(3,'0')+'　'+item.name.zh
    button.classList.toggle('active',current?.item===item)
    button.onclick=()=>show(item).catch(fail)
    return button
  })
  $('nav').replaceChildren(...buttons)
  if(!buttons.length)$('nav').textContent='沒有符合的特效'
}
if(audit){
  const results=[]
  for(const item of effects){
    const before=errors.length
    try{
      await show(item)
      draw(.05);draw(.24);draw(.45)
      const code=renderer.getContext().getError()
      if(code)fail('WebGL '+code)
    }catch(e){fail(e)}
    finally{try{release()}catch(e){fail(e)}}
    results.push({id:item.id,errors:errors.slice(before)})
  }
  window.auditResults=results
  status.textContent='完成 '+results.length+'　失敗 '+results.filter(r=>r.errors.length).length
}else{
  for(const cat of categories)$('select').add(new Option(cat.name,cat.id))
  $('select').onchange=$('input').oninput=list
  list()
  const sync=()=>$('#play').textContent=paused?'播放':'暫停'
  sync()
  $('#play').onclick=()=>{paused=!paused;sync()}
  $('#reset').onclick=()=>{restart();if(paused&&current)draw(.15)}
  $('input[type=range]').oninput=()=>{if(current&&paused)draw(0)}
  let last=performance.now()
  renderer.setAnimationLoop(now=>{
    const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now
    if(current&&!paused)try{draw(dt)}catch(e){fail(e);release()}
  })
  show(effects.find(e=>e.id==='grand-flying-slash')).catch(fail)
}
