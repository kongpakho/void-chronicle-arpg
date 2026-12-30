import * as T from 'three'
import {frame,dist} from './combat'
import {actor} from './knight'
import {buildSanctuary} from './sanctuary'
import {sanctuarySky} from './sanctuarySky'
import {townsfolk} from './townsfolk'
import {emberDoor} from './emberDoor'
import {rainTracks} from './plaza'
import {townWalk} from './townWalk'
import {townLabels} from './townLabels'
import {skinNames,offers} from './progression'
import {rooms,type Save} from './adventure'
import type {createStage} from './stage'
import './town.css'
import {v11} from './version'
import {worldPool} from './worldPool'
import {weaponMesh} from './weaponMesh'
import {points,type Mastery} from './mastery'
import {expeditionName} from './campaign'
import {gearWake} from './gearWake'
import {equippedItems,type Gear,type GearItem} from './gear'
import type {Arsenal} from './arsenal'
import {evolutionLook} from './evolution'

const sites=[
  {id:'smith',name:'鐵匠鋪',x:-4.5,z:-2.5,h:2.9,icon:'M4 26L18 12M10 6L15 2L28 15L23 20ZM3 23L9 29L6 31L1 26Z'},
  {id:'shop',name:'星市',x:-5,z:2,h:2.5,icon:'M4 13L7 4H25L28 13M4 13Q8 20 12 13Q16 20 20 13Q24 20 28 13M7 17V28H25V17M13 28V20H19V28'},
  {id:'stars',name:'星盤',x:4.85,z:1.85,h:2.55,icon:'M16 1L19 13L31 16L19 19L16 31L13 19L1 16L13 13ZM12 5A11.7 11.7 0 0 0 5 12M20 5Q26 7 27 12M5 20Q6 25 12 27M20 27Q26 25 27 20'},
  {id:'quests',name:'委託',x:0,z:-4.8,h:2.7,icon:'M6 27V6Q6 3 9 3H27V22H9Q6 22 6 25T9 28H27M24 22V28M11 9H22M11 15H18'},
  {id:'gate',name:'星門',x:4.4,z:-3.3,h:1.29,icon:'M3 28H29M6 28V15Q6 6 16 2Q26 6 26 15V28M16 9L20 17L16 24L12 17Z'},
  {id:'ember',name:'燼星門',x:-2.25,z:-4.73,h:3.02,icon:'M16 2C15 12 4 13 5 21Q6 30 16 30T27 21Q28 14 21 10L20 16ZM16 18Q6 30 16 30T16 18Z'},
] as const
type Site=typeof sites[number]
export type Place=Site['id']|'menu'|'archive'|'book'
const icon=(d:string)=>'<svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+d+'"/></svg>'
const coarse=matchMedia('(pointer:coarse)')
const clamp=T.MathUtils.clamp
const coins=icon('M4 16A12 12 0 1 0 28 16A12 12 0 1 0 4 16 M16 8L21 16L16 24L11 16Z')
const dust=icon('M16 2L25 13L16 30L7 13ZM7 13H25M16 3V29')
const potion=icon('M11 4H21M13 5V12A9 9 0 1 0 19 12V5M8 19Q11 22 16 19T24 19')
export function createTown(stage:Awaited<ReturnType<typeof createStage>>,active:()=>boolean,open:(place:Place)=>void){
  const {viewport,art,smoke}=stage
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.08,140)
  const skyline=sanctuarySky(scene,art,smoke)
  const plaza=buildSanctuary(scene,art,smoke)
  const citizens=townsfolk(scene,art,smoke)
  const ember=emberDoor(scene,smoke)
  const body=actor(art,smoke,'hero')
  let kit:GearItem[]=[],wake:ReturnType<typeof gearWake>|undefined
  const shadow=new T.Mesh(new T.PlaneGeometry(2.1,1.6),new T.MeshBasicMaterial({
    map:smoke,color:0x11091b,transparent:true,opacity:.94,depthWrite:false
  }))
  shadow.rotation.x=-Math.PI/2
  scene.add(body.root,shadow)
  const hero=frame(0,2.1,Math.PI-.36)
  const ambience=v11?worldPool(scene,4):undefined
  const forge=sites.find(site=>site.id==='smith')!,gate=sites.find(site=>site.id==='gate')!
  let level:number|undefined,celebration=0,loot=0,tier=0
  let column:ReturnType<typeof weaponMesh>|undefined
  const rarityLight=[0,0x54caff,0xbb79ff,0xffbf47].map(c=>new T.Color(c).multiplyScalar(2))
  function reward(rarity:number){
    tier=rarity
    loot=rarity?1.65:0
  }
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  const walker=townWalk(hero),tracks=rainTracks(scene,hero,still)
  const aim=new T.Vector3(0,1.63,-1.26),p=new T.Vector3(),mouse=new T.Vector2()
  const ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0)
  const root=document.getElementById('root')!,arena=document.getElementById('arena')!
  const layer=document.createElement('div')
  layer.id='town'
  const links=sites.map(s=>'<button type="button" data-go="'+s.id+'">'+icon(s.icon)+'<span>'+s.name+'</span></button>')
  const book=v11?'<button id="book" title="行者手冊 (B)" aria-label="行者手冊">'+icon('M16 7Q10 3 2 5V26Q10 24 16 28Q22 24 30 26V5Q22 3 16 7V28M6 11L11 12M6 16L11 17M23 9L26 15L23 21L20 15Z')+'<span>行者手冊</span></button>':''
  layer.innerHTML='<div class="town-brand"><small>VOID CHRONICLE　/　'+(v11?'XI':'X')+'</small><h2>星界聖所</h2><span id="armory"></span></div>'+
    '<div class="town-funds"><div id="purse"></div><button id="archive" aria-label="管理存檔" title="管理存檔">'+icon('M5 4H23L27 8V27H5ZM11 4V13H21V4M10 27V18H22V27')+'</button>'+
    '<button id="menu" aria-label="聖所選單" title="聖所選單 (Esc)">'+icon('M5 8H27M5 16H27M5 24H27')+'</button></div>'+
    '<div id="places">'+links.join('')+'</div><div id="town-stick"><i></i></div>'+
    '<div id="shortcuts">'+book+links.slice(0,4).join('')+'</div><button id="nearby"></button>'+
    '<button id="depart" data-go="gate">'+icon(sites[4].icon)+'<span></span>　›</button>'
  root.insertBefore(layer,document.getElementById('cover'))
  const $=(id:string)=>document.getElementById(id)!
  const labels=townLabels(layer,sites,camera,hero)
  const stick=$('town-stick'),knob=stick.firstElementChild as HTMLElement
  const nearby=$('nearby') as HTMLButtonElement
  const keys=new Set<string>()
  let near:Site|undefined,clock=0,zoom=1,unlocked=false
  let drag:{id:number;x:number;y:number}|null=null,dx=0,dz=0
  function clear(){
    keys.clear();walker.stop();drag=null;dx=dz=0
    stick.hidden=true
  }
  function refresh(s:Save){
    const f=s.profile
    unlocked=f.wins>0
    body.setSkin?.(f.skin,f.weapon)
    $('purse').innerHTML=coins+f.gold+dust+f.shards+potion+f.potions
    $('purse').title=f.gold+' 金幣　'+f.shards+' 星砂　'+f.potions+' 星藥'
    $('purse').setAttribute('aria-label',$('purse').title)
    $('armory').textContent=skinNames[f.skin]+'　+'+f.weapon+'　·　鑄王討伐 '+f.wins
    $('depart').querySelector('span')!.textContent=s.run?'繼續 · '+rooms[s.run.step]:'進入地城'
    if(s.extra){
      const next=1+points(s.extra.data.mastery as Mastery)
      if(level!==undefined&&next>level)celebration=1.5
      level=next
      kit=equippedItems(s.extra.data.gear as Gear)
      body.setWeapon?.((s.extra.data.arsenal as Arsenal).equipped)
      body.setGear?.(kit)
      if(kit.length)wake??=gearWake(scene,smoke)
      const finery=evolutionLook(s.extra.data)
      finery.low=!!scene.userData.echoLowPower
      body.setFinery?.(finery)
      wake?.setFinery(finery)
      $('armory').textContent='Lv. '+(1+points(s.extra.data.mastery as Mastery))+'　·　'+skinNames[f.skin]+' +'+f.weapon+'　·　'+(s.extra.combat==='break'?'破勢':'經典')
      if(s.run&&s.extra.trail!=='standard')$('depart').querySelector('span')!.textContent='繼續 · '+expeditionName(s)
    }
    layer.classList.toggle('claimable',offers(f,'quests').some(q=>!q.disabled))
    labels.invalidate()
  }
  function enter(place:Place){
    if(!active()||place==='ember'&&!unlocked)return
    clear()
    open(place)
  }
  layer.onclick=e=>{
    const btn=(e.target as Element).closest('button')
    if(!btn)return
    if(btn.id==='nearby'){
      if(near)enter(near.id)
      return
    }
    const site=sites.find(s=>s.id===btn.dataset.go)
    if(site)enter(site.id)
    else if(btn.id==='menu'||btn.id==='archive'||btn.id==='book')enter(btn.id)
  }
  window.addEventListener('keydown',e=>{
    if(!active()||e.metaKey||e.altKey||e.ctrlKey||e.defaultPrevented)return
    if(e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    if(e.code==='KeyE'&&near){enter(near.id);return}
    if(e.code==='KeyM'||e.code==='Escape'){e.preventDefault();enter('menu');return}
    if(v11&&e.code==='KeyB'){e.preventDefault();enter('book');return}
    if(e.code==='Enter'&&!(e.target instanceof HTMLButtonElement)){enter(near?.id??'gate');return}
    if(/^[1-6]$/.test(e.key)){enter(sites[Number(e.key)-1].id);return}
    keys.add(e.code)
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',clear)
  function point(e:PointerEvent){
    ray.setFromCamera(mouse.set(2*e.clientX/viewport.width-1,1-2*e.clientY/viewport.height),camera)
    if(ray.ray.intersectPlane(floor,p))walker.target(p.x,p.z)
  }
  arena.addEventListener('pointerdown',e=>{
    if(!active()||e.button!==0||drag)return
    arena.setPointerCapture(e.pointerId)
    if(e.pointerType==='mouse'){point(e);return}
    walker.stop();drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    stick.hidden=false;stick.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)'
    knob.style.transform=''
  })
  arena.addEventListener('pointermove',e=>{
    if(!active()||!arena.hasPointerCapture(e.pointerId))return
    if(e.pointerType==='mouse'){point(e);return}
    if(drag?.id!==e.pointerId)return
    const x=e.clientX-drag.x,z=e.clientY-drag.y,d=Math.max(34,Math.hypot(x,z))
    dx=x/d;dz=z/d
    knob.style.transform='translate('+dx*30+'px,'+dz*30+'px)'
  })
  arena.addEventListener('pointerup',e=>{
    if(active()&&drag?.id===e.pointerId&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)point(e)
  })
  arena.addEventListener('lostpointercapture',e=>{
    if(e.pointerId===drag?.id){drag=null;dx=dz=0;stick.hidden=true}
  })
  arena.addEventListener('wheel',e=>{if(active())zoom=clamp(zoom+Math.sign(e.deltaY)*.065,.67,1.23)})
  const axis=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
  function move(dt:number){
    const x=axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft')+dx
    const z=axis('KeyS','ArrowDown')-axis('KeyW','ArrowUp')+dz
    const moved=walker.walk(x,z,dt)
    near=undefined
    let range=2.35
    for(let i=0;i<sites.length;i++){
      const site=sites[i]
      if(site.id==='ember'&&!unlocked)continue
      const gap=dist(hero,site)
      if(gap<range){near=site;range=gap}
    }
    return moved
  }
  let scale=1
  function draw(dt:number){
    clock+=dt
    const moved=active()?move(dt):0
    const {width:w,height:h}=viewport
    const ratio=w/Math.max(1,h)
    scale=still?zoom:T.MathUtils.damp(scale,zoom,11,dt)
    const d=scale*clamp(1.32/ratio,1,1.17)
    const follow=clamp(1.38-.6*ratio,.45,.93)
    const offset=3.36+(hero.z-2.1)*(hero.z>2.1?.12:.51)
    aim.x=T.MathUtils.damp(aim.x,hero.x*follow,9,dt)
    aim.y=h<=540?1.31:1.63
    aim.z=T.MathUtils.damp(aim.z,hero.z-offset*Math.min(1,d)**1.8,8,dt)
    // Keep the boots clear of the action rows at all zoom levels. Compute
    // the allowed camera lag from the projected bottom of the usable view.
    const rise=5.49*d,back=14.76*d,length=Math.hypot(rise,back)
    const reserved=h<=540?76:w<=660?185:w<=1030?154:111
    const bottom=(.5-Math.min(.36,reserved/h))*2*Math.tan(camera.fov*Math.PI/360)
    const limit=(bottom*(length*length+aim.y*rise)-aim.y*back)/(rise+bottom*back)
    aim.z=Math.max(aim.z,hero.z-limit)
    if(camera.aspect!==ratio){camera.aspect=ratio;camera.updateProjectionMatrix()}
    camera.position.set(aim.x,aim.y+rise,aim.z+back)
    camera.lookAt(aim);camera.updateMatrixWorld()
    body.update(hero,clock,dt)
    wake?.(body,hero,kit,dt,still)
    shadow.position.set(hero.x,.042,hero.z)
    tracks(walker.destination,moved,clock,dt)
    skyline(clock,dt);plaza(clock,dt);citizens(still?.61:clock,dt);ember(clock,unlocked)
    if(ambience){
      ambience.begin(still||scene.userData.echoLowPower?0:3)
      ambience.sample('smith','steam',forge,.46,0,.29,clock)
      ambience.sample('gate','gate',gate,.12,0,.43,clock)
      if(active()&&celebration>0){
        ambience.sample('level','stars',hero,.15,0,.64*Math.min(1,celebration*3),(1.5-celebration)*1.6)
        celebration-=dt
      }
      ambience.finish()
      if(column)column.root.visible=false
      if(active()&&loot>0){
        loot=Math.max(0,loot-dt)
        if(!still){
          const b=column??=weaponMesh(scene,smoke)
          b.root.name='遠征收穫'
          const color=rarityLight[tier],k=Math.min(1,loot*3)
          b.begin(!!scene.userData.echoLowPower)
          b.place(hero.x,hero.z)
          b.arc(0,.08,0,.9,.06,color,k)
          for(let i=0;i<6;i++){
            const a=i*Math.PI/3+loot
            b.shard(.86*Math.sin(a),.08,.86*Math.cos(a),0,1+tier*.6,0,.09,color,k,.14)
          }
          b.finish()
        }
      }
    }
    labels.draw(w,h,near,unlocked)
    const action=near?(coarse.matches?'輕觸　':'E　')+near.name:
      coarse.matches?'拖曳移動　·　點選設施':w<860?'WASD 移動　·　靠近按 E':v11?'WASD 移動　·　B 行者手冊　·　Esc 選單':'WASD 移動　·　靠近按 E　·　Esc 選單'
    if(action!==nearby.textContent){nearby.textContent=action;nearby.disabled=!near}
    stage.renderTown(scene,camera,dt)
  }
  clear()
  return {draw,refresh,clear,reward}
}
