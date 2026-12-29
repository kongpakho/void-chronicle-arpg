import type {Duel,Enemy} from './combat'
import {arts} from './clashArts'
import './clashHUD.css'

export const clashRooms=['鐵衛決鬥','槍弓合圍','鑄王試煉']
export const heavyButton=`<button id="heavy" hidden aria-label="重擊" aria-keyshortcuts="L" title="按住蓄力，放開重擊">
  <span><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2L22 8L19 21H13L10 8Z M16 7V18 M8 18L11 22H21L24 18 M16 22V29 M13 29H19 M2 10L6 12L5 15L9 16 M30 10L26 12L27 15L23 16"/></svg><i></i><em></em></span>
  <small><kbd>L</kbd><b>重擊</b></small>
</button>`

export function techniqueList(g:Duel,touch:boolean,details=false){
  return g.techniques.map(id=>{
    const {name,detail}=arts[id]
    return `<span class="imprint technique"><b>${name}</b>${details?(touch?detail.replace('接 L','接重擊'):detail):''}</span>`
  }).join('')
}

export function clashLesson(touch:boolean){
  return touch?`
    <p><b>截擊</b>近身金芒合攏時點連斬，迎擊近戰招式。截擊或精準閃避後再點連斬，發動迴光斬。</p>
    <p><b>連招</b>連斬一刀後輕點重擊可突刺，兩刀後輕點重擊可橫掃。</p>
    <p><b>破勢</b>長按重擊蓄力，放開削減敵人的金色架勢條。破勢後貼近，再點重擊追斬。</p>`:`
    <p><b>截擊</b>近身金芒合攏時點按 J，截斷直線或橫掃。截擊或精準閃避後再按 J，發動迴光斬。</p>
    <p><b>連招</b>按 J 接 L 突刺，按兩次 J 再接 L 橫掃。接招時輕按 L 即可。</p>
    <p><b>破勢</b>按住 L 或滑鼠中鍵蓄力，放開削減敵人的金色架勢條。破勢後貼近，再按 L 追斬。</p>`
}
export function finishHint(touch:boolean,g:Duel){
  const charging=g.hero.art==='charge'
  return '破勢　·　'+(charging?'放開':touch?'點':'按')+(touch?'重擊':' L ')+'追斬'
}
export const showFollowup=(g:Duel)=>g.mode==='fight'&&g.punish&&g.hero.art!=='verdict'
export const resolveLabel=(m:Enemy)=>'架勢 '+Math.ceil(m.resolve??0)+' / '+(m.resolveMax??0)

function write(el:HTMLElement,text:string){
  if(el.textContent!==text)el.textContent=text
}

function posture(host:HTMLElement,boss=false){
  const track=document.createElement('div')
  track.className='clash-posture'
  track.setAttribute('role','meter')
  track.setAttribute('aria-label',boss?'首領架勢':'敵人架勢')
  track.setAttribute('aria-valuemin','0')
  const fill=document.createElement('i'),label=document.createElement('b')
  track.append(fill,label)
  if(boss)host.after(track)
  else host.append(track)
  let value=-1,max=-1,open=false
  return (m?:Enemy)=>{
    if(!m?.hp||!m.resolveMax||m.resolve==null){
      if(!track.hidden)track.hidden=true
      return
    }
    if(track.hidden)track.hidden=false
    const broken=(m.broken??0)>0
    if(value===m.resolve&&max===m.resolveMax&&open===broken)return
    value=m.resolve;max=m.resolveMax;open=broken
    fill.style.transform='scaleX('+Math.min(1,Math.max(0,value/max))+')'
    track.classList.toggle('ruptured',open)
    track.setAttribute('aria-valuemax',String(max))
    track.setAttribute('aria-valuenow',String(value))
    track.setAttribute('aria-valuetext',open?'破勢':resolveLabel(m))
    if(!boss)write(label,open?'破勢':resolveLabel(m))
  }
}

function comboGuide(touch:boolean){
  return touch?`
    <div><b>突刺</b>一刀接重擊　<b>橫掃</b>兩刀接重擊</div>
    <div>長按重擊蓄力，放開破勢　·　再點重擊追斬</div>`:`
    <div><b>突刺</b><kbd>J</kbd> → <kbd>L</kbd>　<b>橫掃</b><kbd>J</kbd> → <kbd>J</kbd> → <kbd>L</kbd></div>
    <div>按住 <kbd>L</kbd> 蓄力，放開破勢　·　再按 <kbd>L</kbd> 追斬</div>`
}

// Created only when a clash actually runs. Original encounters keep the
// original four controls, health bars and recording display.
export function createClashHUD(meters:HTMLElement[],touch:MediaQueryList){
  const root=document.getElementById('root')!
  const heavy=document.getElementById('heavy')!
  const key=heavy.querySelector('b')!,percent=heavy.querySelector('em')!
  const bossMeter=posture(document.getElementById('boss-meter')!,true)
  const foeMeters=meters.map(el=>posture(el))
  const prompt=document.getElementById('prompt')!
  const objective=document.createElement('strong'),guide=document.createElement('section')
  let coarse:boolean|undefined

  function draw(g:Duel,preview:number){
    const ready=g.mode==='ready'
    root.classList.toggle('clash-engaged',!ready&&g.wave!==2&&!g.eclipse&&!g.sparring)
    if(heavy.hidden){
      root.classList.add('clash-hud')
      heavy.hidden=false
      prompt.replaceChildren(objective,guide)
    }
    if(coarse!==touch.matches){
      coarse=touch.matches
      guide.innerHTML=comboGuide(coarse)
    }
    const charging=g.mode==='fight'&&g.hero.art==='charge'
    const held=charging?Math.max(0,Math.min(1,g.hero.held??0)):0
    const punish=showFollowup(g)
    const branch=g.chain>0&&g.nextCombo>0&&!charging&&!punish
    const label=charging?(held===1?'放開':'蓄力'):punish?'追斬':branch?(g.nextCombo===1?'突刺':'橫掃'):'重擊'
    if(key.textContent!==label){
      key.textContent=label
      heavy.setAttribute('aria-label',label)
    }
    heavy.classList.toggle('charging',charging)
    heavy.classList.toggle('full',held===1)
    heavy.classList.toggle('punish',punish&&!charging)
    heavy.classList.toggle('branch',branch)
    write(percent,charging?Math.floor(100*held)+'%':'')
    if(charging)heavy.style.setProperty('--left',String(1-held))
    else if(heavy.style.getPropertyValue('--left'))heavy.style.removeProperty('--left')

    prompt.hidden=!ready&&(!punish||!!g.echo||preview>=0)
    prompt.classList.toggle('punish',punish)
    guide.hidden=!ready
    const drill=g.sparring&&g.weaponId==='greatsword'
    write(objective,ready?drill?(coarse?'點大地崩裂擊飛槍兵，觀察落地與起身。':'按 C 擊飛槍兵，或按住 L 蓄滿後放開。'):g.eclipse?.hint||g.clashHint:finishHint(coarse,g))
    const primary=g.wave===2||g.eclipse||g.sparring
    bossMeter(primary?g.enemies[0]:undefined)
    foeMeters.forEach((show,index)=>show(primary?undefined:g.enemies[index]))
  }

  function clear(){
    root.classList.remove('clash-hud')
    root.classList.remove('clash-engaged')
    heavy.hidden=true
    heavy.classList.remove('charging','full','punish','branch','held')
    heavy.style.removeProperty('--left')
    heavy.setAttribute('aria-label','重擊')
    write(key,'重擊');write(percent,'')
    prompt.replaceChildren()
    prompt.classList.remove('punish')
    prompt.hidden=true
    bossMeter()
    foeMeters.forEach(show=>show())
  }
  return {draw,clear}
}
