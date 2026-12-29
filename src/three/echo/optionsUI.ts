import {defaults,type Options} from './preferences'
import './options.css'
import {edition} from './version'

export function showOptions(host:HTMLElement,o:Options,apply:()=>boolean,close:()=>void){
  const panel=document.createElement('article')
  panel.id='echo-options'
  panel.innerHTML=`<small>VOID CHRONICLE II　/　${edition}</small><h2>畫面與音效</h2>
    <fieldset><legend>畫質</legend>
      <div role="group" aria-label="畫質">
        <button data-quality="auto">自動</button><button data-quality="full">細緻</button>
        <button data-quality="balanced">均衡</button><button data-quality="fast">流暢</button>
      </div>
      <p id="quality-note"></p>
    </fieldset>
    <label>鏡頭震動<input type="range" id="shake" min="0" max="100"><output for="shake"></output></label>
    <label>首領特寫<input type="checkbox" id="cinematic"></label>
    <label>音效音量<input type="range" id="volume" min="0" max="100"><output for="volume"></output></label>
    <label>靜音<input type="checkbox" id="muted"></label>
    <p class="motion-note">系統已開啟減少動態效果，暫停特寫和震動。</p>
    <p id="options-warning" role="status" hidden>此裝置無法儲存偏好，設定只在本次有效。</p>
    <button id="options-close">完成</button>
    <button class="plain" id="options-default">還原預設</button>`
  host.replaceChildren(panel)
  host.scrollTop=0
  const input=(name:keyof Options)=>panel.querySelector<HTMLInputElement>('#'+name)!
  const choices=panel.querySelectorAll<HTMLButtonElement>('button[data-quality]')
  const note=panel.querySelector<HTMLElement>('#quality-note')!
  const warning=panel.querySelector<HTMLElement>('#options-warning')!
  const done=panel.querySelector<HTMLButtonElement>('#options-close')!
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const help={
    auto:'依目前幀率調整解析度、陰影與反射。',
    full:'優先保持解析度。觸控裝置仍會簡化後製。',
    balanced:'略降解析度，減少陰影和反射的更新次數。',
    fast:'降低解析度，簡化粒子並關閉即時倒影。'
  }
  function draw(){
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.quality===o.quality)))
    note.textContent=help[o.quality]
    for(const name of ['shake','volume'] as const){
      const slider=input(name)
      slider.value=String(Math.round(o[name]*100))
      slider.nextElementSibling!.textContent=slider.value+'%'
    }
    input('cinematic').checked=o.cinematic
    input('muted').checked=o.muted
    input('cinematic').disabled=input('shake').disabled=reduce.matches
  }
  function update(){
    warning.hidden=apply()
    draw()
  }
  choices.forEach(b=>b.onclick=()=>{o.quality=b.dataset.quality as Options['quality'];update()})
  for(const name of ['volume','shake'] as const)input(name).oninput=()=>{
    o[name]=input(name).valueAsNumber/100
    if(name==='volume'&&o.volume>0)o.muted=false
    update()
  }
  for(const name of ['muted','cinematic'] as const)input(name).onchange=()=>{
    o[name]=input(name).checked
    if(name==='muted'&&!o.muted&&!o.volume)o.volume=defaults().volume
    update()
  }
  panel.querySelector<HTMLButtonElement>('#options-default')!.onclick=()=>{
    Object.assign(o,defaults());update()
  }
  function exit(){
    window.removeEventListener('keydown',key,true)
    reduce.removeEventListener('change',draw)
    close()
  }
  function key(e:KeyboardEvent){
    if(e.code==='Escape'){
      e.preventDefault()
      e.stopPropagation()
      if(!e.repeat)exit()
    }
  }
  panel.onclick=e=>e.stopPropagation()
  window.addEventListener('keydown',key,true)
  reduce.addEventListener('change',draw)
  done.onclick=exit
  draw()
  done.focus({preventScroll:true})
}
