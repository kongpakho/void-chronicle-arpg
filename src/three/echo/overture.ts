import {ease,type Direction} from './direction'
import type {Duel} from './combat'
import './overture.css'

export function overture(root:HTMLElement,d:Direction){
  const layer=document.createElement('section')
  layer.id='overture'
  layer.hidden=true
  layer.innerHTML=`<div class="act"><small></small><strong></strong><span></span></div>
    <button type="button">跳過　›</button>`
  root.insertBefore(layer,document.getElementById('cover'))
  const act=layer.querySelector<HTMLElement>('.act')!,name=act.querySelector('strong')!
  const sub=act.querySelector('small')!,note=act.querySelector('span')!
  const brand=document.createElement('div')
  brand.className='brand-alert'
  brand.role='status'
  brand.hidden=true
  brand.innerHTML='<i></i><b>熔印</b>　離開紅圈或翻滾'
  const markName=brand.querySelector('b')!
  root.querySelector('#boss')!.append(brand)
  const skip=layer.querySelector('button')!
  skip.onclick=()=>{d.skip();clear()}
  const coarse=matchMedia('(pointer:coarse)')
  function clear(){
    layer.hidden=brand.hidden=true
    delete layer.dataset.beat
    root.classList.remove('cine')
  }
  function draw(g:Duel,preview:boolean){
    if(preview||g.wave!==2||d.beat==='play'&&!g.brand){if(!layer.hidden||!brand.hidden)clear();return}
    const arrival=d.beat==='arrival',ending=d.finishing
    layer.hidden=false
    root.classList.toggle('cine',arrival||ending)
    if(layer.dataset.beat!==d.beat||layer.dataset.phase!==String(d.phase)){
      layer.dataset.phase=String(d.phase)
      layer.dataset.beat=d.beat
      skip.hidden=!arrival
      act.hidden=!arrival&&!ending
      sub.textContent=d.beat==='execute'?'T E M P O R A L　 /　E C H O':g.expeditionName||(arrival?'A S T R O N　 /　熔爐之主':'A S T R O N')
      name.textContent=arrival?g.bossName||'深淵鑄王':d.beat==='execute'?'雙星處決':(g.bossName||'鑄王')+'殞落'
      markName.textContent=g.sealName
      note.textContent=arrival?(coarse.matches?'拖曳移動即可開戰':'移動或出劍即可開戰'):''
    }
    brand.hidden=!g.brand
    if(g.brand)brand.style.setProperty('--fill',String(1-g.brand.time/g.brand.full))
    const u=d.fraction
    const opacity=arrival?ease(0,.14,u)*(1-ease(.64,.95,u)):ease(.13,.31,u)
    if(!act.hidden)act.style.opacity=String(opacity)
    if(arrival||ending)layer.style.setProperty('--matte',String(arrival?1-ease(.67,1,u):ease(.03,.2,u)))
  }
  return {draw,clear}
}
