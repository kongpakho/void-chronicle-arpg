import {STEP,type Enemy,type Frame} from './combat'
import {clipsFor,previewPose,type Clip} from './motion'
import {ui} from './hud'

// Time controls belong to the inspector only. Pausing the clip still allows
// orbiting, zooming and examining a sweep from any angle.
export function playback(){
  const panel=ui('playback'),list=ui('animations')
  const pause=ui('freeze'),slow=ui('slow')
  let clip:Clip='idle',seconds=0,paused=false,once=false,rate=1,advance=false
  function refresh(){
    list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pose===clip)))
    pause.textContent=paused?'播放':'暫停'
    pause.setAttribute('aria-pressed',String(paused))
    slow.textContent=rate===1?'1×':'½×'
    slow.setAttribute('aria-pressed',String(rate!==1))
  }
  function start(next:Clip,single=false){
    seconds=0;once=single;clip=next;paused=advance=false
    refresh()
  }
  function select(show:boolean,m?:Enemy){
    panel.hidden=!show
    list.innerHTML=clipsFor(m).map(([id,title])=>`<button data-pose="${id}">${title}</button>`).join('')
    start('idle')
  }
  list.onclick=e=>{
    const value=(e.target as HTMLElement).closest('button')?.dataset.pose
    if(value)start(value as Clip)
  }
  pause.onclick=()=>{paused=!paused;refresh()}
  slow.onclick=()=>{rate=rate===1?.5:1;refresh()}
  ui('stepFrame').onclick=()=>{paused=advance=true;refresh()}
  function tick(elapsed:number,f:Frame,m?:Enemy){
    if(panel.hidden)return elapsed
    const dt=advance?STEP:paused?0:elapsed*rate
    advance=false;seconds+=dt
    if(previewPose(f,m,clip,seconds,once)){
      seconds=f.age;clip='idle';once=false;refresh()
    }
    return dt
  }
  return {
    select,tick,attack:()=>start('attack',true),
    get paused(){return paused},
    get attacking(){return clip==='attack'}
  }
}
