import * as T from 'three'
import {baseURL,edition,v11} from './version'
import {frame,enemy,type Point} from './combat'
import {layout,loading,loadError,ui} from './hud'
import {createStage} from './stage'
import {loadOptions} from './preferences'
import {bladeTrail} from './bladeTrail'
import {playback} from './playback'
import {studioOutfit} from './studioOutfit'
import {weapons,weaponIds,isWeapon,type WeaponId} from './weapons'
import {previewEvolution,skinNames as finishes,gemNames} from './evolution'
import './style.css'
import './studio.css'

const rooms=['淹水禮拜堂','鐘樓','深淵鑄爐']
const views=[
  ['hall','全景'],['hero','星界行者'],['echo','時間殘響'],['twin','雙重殘響'],['warden','盾衛'],
  ['hound','骨犬'],['archer','弓手'],['lancer','長槍兵'],['oracle','術士'],['astron','深淵鑄王']
] as const
const clamp=T.MathUtils.clamp

export async function studio(){
  layout()
  let stage:Awaited<ReturnType<typeof createStage>>
  try{stage=await createStage(ui('arena'),loading)}
  catch(e){console.error(e);loadError();return}
  document.title='時之殘響  ·  模型檢視  /  v'+edition
  stage.setQuality(loadOptions().quality)
  const {camera,scene,setStage,obtain,render}=stage
  const host=ui('arena'),root=ui('root')
  const bar=document.createElement('div')
  root.replaceChildren(host,ui('edge'),bar)
  root.className='studio'
  const controls=(labels:readonly string[])=>labels.map((name,i)=>`<button data-index="${i}">${name}</button>`).join('')
  bar.innerHTML=`
    <a class="back" href="${baseURL}">‹　返回星界聖所</a>
    <div id="locations">${controls(rooms)}</div>
    <div id="outfit" hidden role="group" aria-label="本體外觀預覽，不影響遊戲進度"></div>
    ${v11?'<div id="fitting" hidden role="group" aria-label="整套裝備試穿，不影響背包"></div>':''}
    <div id="tools">
      <button id="near" aria-label="放大">＋</button><button id="far" aria-label="縮小">−</button>
      <button id="resetView" aria-label="重設鏡頭" title="重設鏡頭">↺</button>
      <button id="hideUI" aria-label="隱藏介面，輕觸畫面還原" title="隱藏介面 (H)">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 9V4H9M15 4H21V9M21 15V20H15M9 20H3V15"/><circle cx="12" cy="12" r="4"/></svg>
      </button>
    </div>
    <div id="playback">
      <div id="animations" role="group" aria-label="循環動作"></div>
      <div id="transport">
        <button id="freeze" title="暫停或繼續 (P)">暫停</button>
        <button id="slow" title="切換半速播放" aria-label="半速播放">1×</button>
        <button id="stepFrame" title="逐格前進 (.)" aria-label="逐格前進">逐格</button>
      </div>
    </div>
    <div id="showcase">
      <div id="hint">拖曳旋轉　·　滾輪縮放　·　← → 切換模型</div>
      <div id="models">${controls(views.map(([,label])=>label))}</div>
    </div>
    <button id="motion" title="空白鍵"></button>`
  const url=new URL(location.href)
  let wave=clamp(Math.trunc(Number(url.searchParams.get('room'))||1)-1,0,2)
  let index=Math.max(0,views.findIndex(([key])=>key===url.searchParams.get('model')))
  let phase=1,time=0,spin=0,pitch=0,zoom=1,prevSpin=0
  let framing=1
  const controls3d=playback()
  const updateLink=()=>history.replaceState(null,'',url)
  const outfit=studioOutfit(ui('outfit'),()=>obtain('hero'),v11?{
    host:ui('fitting'),params:url.searchParams,onChange:updateLink
  }:undefined)
  const gold=bladeTrail(scene,false),blue=bladeTrail(scene,true)
  const requested=url.searchParams.get('weapon')
  let weapon:WeaponId=isWeapon(requested)?requested:'sword'
  const choice=(key:string,names:readonly string[])=>names.findIndex((_,i)=>url.searchParams.get(key)===String(i))
  let finish=Math.max(0,choice('skin',finishes)),gem=choice('gem',gemNames)
  let applied=''
  if(v11){
    const holder=document.createElement('label')
    const picker=document.createElement('select')
    picker.id='fittingWeapon'
    picker.setAttribute('aria-label','試用武器')
    for(const id of weaponIds)picker.add(new Option(weapons[id].name,id))
    picker.value=weapon
    picker.onchange=()=>{
      if(!isWeapon(picker.value))return
      const follow=Math.abs(spin-defaultSpin())<.001
      weapon=picker.value
      if(follow)spin=defaultSpin()
      url.searchParams.set('weapon',weapon)
      gold.clear();blue.clear();green?.clear()
      updateLink()
      picker.blur()
    }
    holder.append(picker)
    ui('fitting').prepend(holder)
    for(const [id,label,names] of [['skin','武器幻化',finishes],['gem','寶石預覽',gemNames]] as const){
      const group=document.createElement('label')
      const change=document.createElement('select')
      change.id='preview-'+id
      change.setAttribute('aria-label',label)
      if(id==='gem')change.add(new Option('無寶石','-1'))
      names.forEach((n,i)=>change.add(new Option(n,String(i))))
      change.value=String(id==='skin'?finish:gem)
      change.onchange=()=>{
        const value=Number(change.value)
        if(id==='skin')finish=value
        else gem=value
        if(value===-1)url.searchParams.delete(id)
        else url.searchParams.set(id,String(value))
        updateLink()
        change.blur()
      }
      group.append(change)
      if(id==='skin')holder.after(group)
      else ui('fitting').append(group)
    }
  }
  let pose=frame(0,0)
  let subject:ReturnType<typeof enemy>|undefined
  const key=()=>views[index][0]
  const defaultSpin=()=>key()==='twin'?.61:!v11?.18:
    weapon==='greatsword'||weapon==='staff'?-.48:weapon==='spear'?.42:.18
  const fill=new T.PointLight(0xffdfaf,0,7,1.34)
  const rim=new T.DirectionalLight(0xb9d8ff,1.15)
  rim.position.set(2,2,-3)
  const contact=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:stage.smoke,color:0x040612,transparent:true,depthWrite:false,opacity:.93
  }))
  contact.rotation.x=-Math.PI/2;contact.position.y=.039;contact.renderOrder=2
  scene.add(fill,contact,rim)
  const sideShadows=[contact.clone(),contact.clone()]
  scene.add(...sideShadows)
  let green:ReturnType<typeof bladeTrail>|undefined
  const sidePose=frame(0,0)
  const grouped=(id:string,selected:number)=>{
    ui(id).querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)))
  }
  const reset=()=>{
    zoom=1
    if(index===0)spin=0
    else if(!subject)spin=defaultSpin()
    else spin=key()==='hound'?.85:key()==='astron'?-.34:-.36
    pitch=index===0?[.75,.51,.64][wave]:key()==='twin'?.23:.168
  }
  function select(next:number,area:number){
    const switching=next!==index||!time
    index=(next+views.length)%views.length
    wave=area
    const role=key()
    if(switching){
      subject=role==='hall'||role==='hero'||role==='echo'||role==='twin'?undefined:enemy(role,0,0)
      reset()
      pose=subject??frame(0,0)
      pose.yaw=spin
      controls3d.select(!!index,subject)
      prevSpin=spin;framing=1;gold.clear();blue.clear();green?.clear()
    }else if(!index)reset()
    root.classList.toggle('trio',role==='twin')
    outfit.select(role)
    grouped('locations',wave);grouped('models',index)
    ui('motion').hidden=!index&&!wave
    ui('motion').textContent=!index?(wave===1?'鳴鐘':'開爐'):role==='astron'?'轉階 · '+['Ⅰ','Ⅱ','Ⅲ'][phase-1]:'出招'
    url.searchParams.set('model',role);url.searchParams.set('room',String(wave+1))
    updateLink()
  }
  function animate(){
    if(key()==='astron'||!index&&wave===2)phase=phase%3+1
    if(!index&&wave===1)stage.cue({kind:'counter',x:0,z:0,angle:0,value:0})
    if(!index)return
    if(key()==='astron')ui('motion').textContent='轉階 · '+['Ⅰ','Ⅱ','Ⅲ'][phase-1]
    controls3d.attack()
  }
  for(const id of ['locations','models']){
    ui(id).onclick=e=>{
      const which=(e.target as HTMLElement).closest('button')?.dataset.index
      if(which!==undefined)select(id==='models'?Number(which):index,id==='locations'?Number(which):wave)
    }
  }
  const magnify=(delta:number)=>{zoom=clamp(zoom+delta,index?.49:.77,1.32)}
  ui('motion').onclick=animate
  ui('near').onclick=()=>magnify(-.11)
  ui('far').onclick=()=>magnify(.11)
  ui('resetView').onclick=reset
  ui('hideUI').onclick=()=>{bar.hidden=true}
  host.onwheel=e=>{e.preventDefault();magnify(.063*Math.sign(e.deltaY))}
  host.oncontextmenu=e=>e.preventDefault()
  const pointers=new Map<number,Point>()
  let tap:Point|undefined
  const span=()=>{const [a,b]=Array.from(pointers.values());return Math.hypot(a.x-b.x,a.z-b.z)}
  host.onpointerdown=e=>{
    host.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,z:e.clientY})
    tap=pointers.size===1?{x:e.clientX,z:e.clientY}:undefined
  }
  host.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p)return
    const separation=pointers.size===2?span():0
    const dx=e.clientX-p.x,dy=e.clientY-p.z
    if(tap&&Math.hypot(tap.x-e.clientX,tap.z-e.clientY)>6)tap=undefined
    p.x=e.clientX;p.z=e.clientY
    if(separation){magnify((separation-span())*.004);return}
    spin+=dx*.011
    if(!index)spin=clamp(spin,-.58,.58)
    pitch=clamp(pitch+dy*.004,index?.04:.34,index?.88:1.32)
  }
  host.onpointerup=e=>{
    if(tap&&Math.hypot(tap.x-e.clientX,tap.z-e.clientY)<=6)bar.hidden=false
    tap=undefined;pointers.delete(e.pointerId)
  }
  host.onlostpointercapture=e=>{tap=undefined;pointers.delete(e.pointerId)}
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.target instanceof HTMLSelectElement)return
    if(e.code==='Space'&&e.target instanceof Element&&e.target.closest('#outfit'))return
    if(e.code==='ArrowRight'||e.code==='ArrowLeft')select(index+(e.code==='ArrowRight'?1:-1),wave)
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)animate()}
    if(e.code==='KeyH'&&!e.repeat)bar.hidden=!bar.hidden
    if(e.code==='KeyP'&&index&&!e.repeat)ui('freeze').click()
    if(e.code==='Period'&&index)ui('stepFrame').click()
    if(e.code==='Home')reset()
    if(/^[123]$/.test(e.key))select(index,Number(e.key)-1)
  })
  select(index,wave)
  if(matchMedia('(pointer:coarse)').matches)ui('hint').textContent='拖曳旋轉　·　雙指縮放'
  let last=performance.now()
  let frozen=''
  document.addEventListener('visibilitychange',()=>{frozen=''})
  host.addEventListener('webglcontextrestored',()=>{frozen=''},true)
  function draw(now:number){
    requestAnimationFrame(draw)
    const elapsed=clamp((now-last)*.001,0,.09)
    if(subject)subject.phase=subject.kind==='astron'?phase:1
    const dt=controls3d.tick(elapsed,pose,subject)
    last=now;time+=dt
    const light=wave===2?phase:0
    if(controls3d.paused){
      const stamp=[time,index,wave,phase,pitch,zoom,spin,outfit.stamp,weapon,finish,gem,stage.viewport.width,stage.viewport.height].join(',')
      if(frozen===stamp)return
      frozen=stamp
    }else frozen=''
    setStage(wave,light,time,dt,controls3d.paused?0:elapsed)
    rim.visible=contact.visible=!!index
    rim.color.setHex(wave===2?0xffb072:0xb9d8ff)
    const role=key()
    const trio=role==='twin'
    for(const shadow of sideShadows)shadow.visible=trio
    let height=wave===0?1.02:1.64,centre=0
    let distance=[15.3,16,17.2][wave]*clamp(1.34/camera.aspect,1,2.1)
    if(role!=='hall'){
      const boss=role==='astron',hound=role==='hound'
      const blade=role==='hero'||role==='echo'||trio
      const long=v11&&blade&&weapon!=='sword'&&weapon!=='twins'
      // Leave space for the sword point and hammerhead at full extension.
      // A tall viewport already adds this clearance when fitting the width.
      const space=controls3d.attacking?(boss?1.265:blade?1.29:1.08):1
      framing=T.MathUtils.damp(framing,space,16,dt)
      height=boss?2.41:hound?.52:role==='oracle'?1.48:role==='warden'?1.39:1.19
      height*=1-.32*(framing-1)
      distance=(boss?9.9:hound?2.69:role==='oracle'?6.26:role==='warden'?5.97:4.91)*
        clamp((boss||hound?1.19:blade?1.06:.96)/camera.aspect,framing,2.6)
      if(long){
        const staff=weapon==='staff',spear=weapon==='spear'
        height+=(spear?.14:staff?.46:.32)*Math.max(0,1-2*(framing-1))
        distance=Math.max(distance,(staff?6.4:6.15)*Math.max(1,(spear?1.3:1.02)/camera.aspect))
      }
      if(trio)distance=Math.max(6.24*framing,(11.2+3*(framing-1))/camera.aspect)
      // On a short portrait viewport, fit helmet and boots between the
      // playback and fitting controls. Manual zoom still takes precedence.
      const view=stage.viewport
      if(v11&&(role==='hero'||trio)&&view.width<=760&&view.height>=541){
        const usable=view.height-2*208
        distance=Math.max(distance,(long?1.72:1.3)/Math.tan(T.MathUtils.degToRad(camera.fov*.5))*view.height/usable)
      }
      if(blade||boss)centre=-height*.12
      if(long&&!trio&&weapon==='spear')centre=.24
      contact.scale.set(hound?2.5:boss?5.8:2.9,hound?3.6:boss?4.6:2.1,1)
      fill.color.setHex(role==='echo'?0x5bd8ff:boss?0xff8b48:0xffe8c6)
      fill.position.set(-height,height*1.68,height*1.08)
      fill.intensity=boss?12:hound?.76:3
      pose.yaw=spin
      if(subject&&boss&&phase>1&&pose.pose==='idle')subject.stun=.52
      const body=obtain(trio?'hero':role)
      if(v11&&blade){
        pose.weapon=weapon
        const stamp=[role,outfit.stamp,weapon,finish,gem,scene.userData.echoLowPower].join('/')
        if(applied!==stamp){
          applied=stamp
          const tier=choice('set',['0','1','2','3'])
          const affix=choice('affix',['0','1','2','3'])
          const look=previewEvolution(finish,affix<0?undefined:affix)
          look.low=!!scene.userData.echoLowPower
          look.legendary.fill(tier===3)
          look.gems.fill(tier<0?-1:gem)
          if(tier<0)look.set=0
          const jewel=ui('preview-gem') as HTMLSelectElement
          jewel.disabled=tier<0
          jewel.title=tier<0?'先選試穿裝備，再選寶石':'試穿時所有部位預覽同款寶石'
          body.setFinery?.(look)
          if(trio)for(const role of ['twin','echo'] as const)obtain(role).setFinery?.(look)
        }
      }
      body.update(pose,time,dt,subject)
      if(blade){
        const trail=role==='echo'?blue:gold
        const turn=body.root.rotation.y-prevSpin
        trail.draw(body,pose,dt,turn)
        if(trio){
          // Use the actual independent combat rigs, in a fixed formation so
          // that all three blades can be compared on a single paused frame.
          green??=bladeTrail(scene,'twin')
          for(const [i,side] of [-1,1].entries()){
            const copy=obtain(side<0?'twin':'echo')
            Object.assign(sidePose,pose)
            sidePose.x=side*2.05;sidePose.z=-1.27;sidePose.yaw=spin+side*.42
            copy.update(sidePose,time,dt)
            const ribbon=side<0?green:blue
            ribbon.draw(copy,sidePose,dt,turn)
            sideShadows[i].position.set(sidePose.x,.039,sidePose.z)
            sideShadows[i].scale.copy(contact.scale)
          }
        }
        prevSpin=body.root.rotation.y
      }
    }else fill.intensity=0
    const d=distance*zoom,a=index?0:spin
    camera.position.set(centre+Math.sin(a)*d*Math.cos(pitch),height+d*Math.sin(pitch),Math.cos(a)*d*Math.cos(pitch))
    camera.lookAt(centre,height,0)
    render(light,index?d:0)
  }
  requestAnimationFrame(draw)
}
