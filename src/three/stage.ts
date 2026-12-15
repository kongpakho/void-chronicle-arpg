import * as T from 'three'
import {actors} from './actors'
import {Batch, gilt} from './batch'
import {animateCitadel,buildCitadel} from './citadel'
import {fractureWorld,type Physics} from './fragments'
import {Encounter,ruins} from './frontier'
import {Overlay} from './overlay'
import {pavement} from './pavement'
import type {Simulation} from './state'
import {gamepadBridge} from '../game/gamepad.js'
import {mulberry32} from '../game/rng.js'

interface Hooks {
  paused():boolean
  sync():void
  panel(id:string):void
  fail(err:unknown):void
}
const clamp=T.MathUtils.clamp
export function mount(host:HTMLDivElement,e:Simulation,hooks:Hooks){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-50,50,40,-40,.1,330)
  const labels=document.createElement('canvas')
  host.replaceChildren(renderer.domElement,labels)
  const overlay=new Overlay(labels)
  const lights=new T.HemisphereLight(0xcfdfff,0x9982e8,1.68)
  const key=new T.DirectionalLight(0xffecd3,2.28)
  key.position.set(12,80,79)
  key.target.position.set(50,0,50)
  Object.assign(key.shadow.camera,{left:-61,right:61,bottom:-61,top:61,near:1,far:210})
  key.shadow.mapSize.set(1024,1024)
  key.shadow.bias=-.00052
  key.shadow.normalBias=.103
  key.castShadow=true
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const rim=new T.DirectionalLight(0x9e81ff,2.1)
  rim.position.set(1,1,-2)
  const light=(color:number,power:number,x:number,y:number,z:number)=>{
    const l=new T.PointLight(color,power,29,1.68)
    l.position.set(x,y,z)
    scene.add(l)
    return l
  }
  const torch=light(0x77deff,60,0,0,0)
  const lamps=[light(0x6ae8ff,230,50,7,31),light(0xff7337,240,25,5,51),light(0xb25bff,210,76,6,48)]
  scene.add(lights,key,key.target,rim)
  const city=new Batch(scene),dynamic=new Batch(scene,true),border=new Batch(scene)
  buildCitadel(city)
  city.flush()
  const marble=pavement()
  const ground=new T.Mesh(new T.CircleGeometry(42.8,96),new T.MeshStandardMaterial({map:marble,roughness:.78}))
  ground.rotation.x=-Math.PI/2
  ground.position.set(50,.01,52)
  ground.receiveShadow=true
  const atlas=new T.TextureLoader().load('./textures/frontiers.webp')
  atlas.colorSpace=T.SRGBColorSpace
  atlas.repeat.set(.498,.496)
  atlas.anisotropy=4
  const field=new T.Mesh(new T.PlaneGeometry(104,98),new T.MeshStandardMaterial({map:atlas,roughness:1,color:0xb5bfd1}))
  field.rotation.x=-Math.PI/2
  field.position.set(50,0,50)
  field.receiveShadow=true
  // Draw the exact damaging shapes under the actors, projected onto the floor.
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=800
  const brush=canvas.getContext('2d')!
  const map=new T.CanvasTexture(canvas)
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  map.colorSpace=T.SRGBColorSpace
  const warnings=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false
  }))
  warnings.position.set(50,.19,50)
  warnings.rotation.x=-Math.PI/2
  warnings.renderOrder=2
  scene.add(field,ground,warnings)
  const rand=mulberry32(371)
  const stars=Array.from({length:150},()=>[rand()*150-25,rand()*32,rand()*130-20,rand()])
  let frame=0,disposed=false,physics:Physics|undefined,encounter=new Encounter()
  let w=0,h=0,zoom=1,targetZoom=1,hover='',last='',cx=50,cz=42
  const resize=()=>{
    w=Math.max(1,host.clientWidth)
    h=Math.max(1,host.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(2950000/(w*h))))
    renderer.setSize(w,h,false)
    const ratio=Math.min(2,devicePixelRatio)
    labels.width=w*ratio
    labels.height=h*ratio
    labels.getContext('2d')!.scale(ratio,ratio)
  }
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  resize()
  let time=0,previous=performance.now(),acc=0
  function draw(dt:number) {
    const hub=e.scene==='hub',theme=e.zoneThemeIndex||1,hero=e.hero
    const state=[e.scene,e.stageModeId,theme,e.stageModeId==='expedition'?e.wave:0].join('/')
    const changed=last!==state
    if(changed) {
      last=state
      city.group.visible=ground.visible=hub
      border.group.visible=field.visible=!hub
      lamps.forEach(l=>l.visible=hub)
      hover=''
      encounter=new Encounter()
      physics?.reset()
      if(!hub) {
        atlas.offset.set(theme===2||theme===3?.501:.001,theme===3||theme===4?.002:.502)
        border.clear()
        ruins(border,theme)
        border.flush()
      }
    }
    const aspect=w/h,narrow=aspect<1
    const angle=hub?(narrow?.9:.604):.94
    const ease=changed?1:1-Math.exp(-dt*7.8)
    const punch=e.settings.cinematic && !hub ? .14*e._cameraZoomPulse : 0
    zoom+=(targetZoom+punch-zoom)*ease
    const view=(hub?Math.max(68,(narrow?76:91)/aspect):Math.max(66,Math.min(106,75/aspect)))/zoom
    const follow=hub?.18+Math.max(0,zoom-1):1
    const px=hub?50+(hero.x-50)*follow:clamp(hero.x,Math.min(50,view*aspect*.34),Math.max(50,100-view*aspect*.34))
    const pz=hub?43+(hero.y-56)*follow:clamp(hero.y-3,25,75)
    cx+=(px-cx)*ease
    cz+=(pz-cz)*ease
    const x=cx+Math.sin(time*120)*e.screenShake*.51, z=cz+Math.cos(time*96)*e.screenShake*.43
    camera.left=-view*aspect/2
    camera.right=-camera.left
    camera.top=view/2
    camera.bottom=-camera.top
    camera.position.set(x,125*Math.sin(angle),z+125*Math.cos(angle))
    camera.lookAt(x,0,z)
    camera.updateProjectionMatrix()
    overlay.projection(w,h,x,z,h/view,angle)
    torch.position.set(hero.x,6,hero.y+3)
    lamps[1].intensity=220+Math.sin(time*14)*21
    warnings.visible=!hub && !!(e.zones.length || e.hazards.length || e.telegraphs.length)
    if(warnings.visible) {
      overlay.paintGround(brush,e)
      map.needsUpdate=true
    }
    dynamic.clear()
    if(hub) animateCitadel(dynamic,time)
    else encounter.update(dynamic,e,time,physics)
    actors(dynamic,e,time)
    physics?.update(dynamic,dt)
    if(e.moveMarker) dynamic.ring(gilt,e.moveMarker.x,.24,e.moveMarker.y,1.71+.5*Math.sin(time*6),true)
    if(e.settings.effects) for(const [x,y,z,r] of stars) {
      const s=.034+r*.09
      dynamic.add('gem',r>.4?gilt:'#98cdff',x+Math.sin(time+r*41), (y+time*(1+r))%32,z,s,s*1.73,s,0,0,0,1)
    }
    dynamic.flush()
    renderer.render(scene,camera)
    overlay.draw(e,hover)
  }
  function tick(ts:number){
    if(disposed) return
    try {
      const dt=clamp((ts-previous)*.001,0,.1)
      previous=ts
      const menu=hooks.paused()
      gamepadBridge.poll(e,{paused:menu||e.waveState==='draft'})
      const pause=document.hidden||(menu&&e.scene==='combat'&&!e._autoActive())
      if(!pause) {
        time+=dt
        acc+=dt
        while(acc>=1/60){
          e.update(1/60)
          acc-=1/60
        }
      }
      if(!document.hidden) draw(pause?0:dt)
      frame=requestAnimationFrame(tick)
    }catch(err){hooks.fail(err)}
  }
  const events=new AbortController()
  const pointer=(evt:PointerEvent)=>{
    if(hooks.paused()) return
    const rect=host.getBoundingClientRect()
    const {x,y,station}=overlay.pointer(evt.clientX-rect.left,evt.clientY-rect.top,e.scene==='hub')
    hover=station
    if(evt.type==='pointerdown' && evt.button===0) {
      const result=e.handleArenaClick(x,y)
      if(typeof result==='string'&&result.startsWith('station:')) hooks.panel(result.slice(8))
      hooks.sync()
    }else{
      e.setPointerWorld(x,y)
      host.style.cursor=station||e.hitTestArena(x,y)?'pointer':e.scene==='hub'?'default':'crosshair'
    }
  }
  host.addEventListener('pointermove',pointer,{signal:events.signal})
  host.addEventListener('pointerdown',pointer,{signal:events.signal})
  host.addEventListener('wheel',ev=>{
    if(ev.ctrlKey || hooks.paused()) return
    ev.preventDefault()
    targetZoom=clamp(targetZoom*Math.exp(-ev.deltaY*.001),.81,1.57)
  },{passive:false,signal:events.signal})
  renderer.domElement.addEventListener('webglcontextlost',hooks.fail,{signal:events.signal})
  frame=requestAnimationFrame(tick)
  fractureWorld().then(p=>{if(disposed) p.free(); else physics=p}).catch(err=>console.warn('Debris unavailable',err))
  return ()=>{
    disposed=true
    cancelAnimationFrame(frame)
    events.abort()
    observer.disconnect()
    physics?.free()
    for(const mesh of [ground,field,warnings]){
      mesh.material.map?.dispose()
      mesh.material.dispose()
      mesh.geometry.dispose()
    }
    city.dispose()
    border.dispose()
    dynamic.dispose()
    key.shadow.dispose()
    renderer.dispose()
    host.replaceChildren()
  }
}
