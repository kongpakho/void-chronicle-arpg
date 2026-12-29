import {contest,crossingTime} from './duelWindow'
import type {Duel,Point} from './combat'

export function crossCue(host:HTMLElement,project:(p:Point,y:number)=>number[]){
  const glint=document.createElement('div')
  glint.id='cross-glint'
  glint.hidden=true
  glint.setAttribute('aria-hidden','true')
  glint.innerHTML=`<svg viewBox="0 0 100 100">
    <path class="edge" d="M8 50L34 34L50 9L66 34L92 50L66 66L50 91L34 66Z"/>
    <path class="glow" d="M0 50L43 46L50 20L57 46L100 50L57 54L50 80L43 54Z"/>
    <path class="snap" d="M7 35L22 50L7 65M93 35L78 50L93 65"/>
  </svg>`
  host.append(glint)
  const attack=document.getElementById('attack')!
  function clear(){
    glint.hidden=true
    attack.classList.remove('crossing','flashcut')
  }
  function draw(g:Duel,preview:number){
    const m=preview<0?contest(g,.49):undefined
    const open=!!m&&m.warning!.time<=crossingTime
    const flash=g.flashTime>0&&!g.interlude&&preview<0
    attack.classList.toggle('crossing',open)
    attack.classList.toggle('flashcut',!open&&flash)
    glint.hidden=!m
    if(m){
      const [x,y]=project(m,m.kind==='astron'?2.65:1.58)
      const left=Math.min(1,Math.max(0,(m.warning!.time-crossingTime)/(.49-crossingTime)))
      glint.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
      glint.style.setProperty('--snap',String(1+left*1.32))
      glint.classList.toggle('live',open)
    }
    return open?'截擊':flash?'迴光':''
  }
  return {draw,clear}
}
