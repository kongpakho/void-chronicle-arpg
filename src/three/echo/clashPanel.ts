import type {Duel} from './combat'
import {arts} from './clashArts'
import './clashPanel.css'
import {baseURL} from './version'

const rooms=['鐵衛決鬥','槍弓合圍','鑄王試煉']
const runes=[
  'M24 4L28 12L26 29L24 34L22 29L20 12Z M24 9V27 M15 15L24 18L33 15 M10 29L16 34L11 37L19 42 M38 29L32 34L37 37L29 42 M6 22L15 26 M42 22L33 26',
  'M6 35L20 21L42 6L27 28Z M19 30L33 16 M13 20L28 35 M4 27L8 23 M13 40L24 39 M29 34L43 31 M7 16L19 14',
  'M37 9A18 18 0 1 0 42 25A15 15 0 0 1 15 19A16 16 0 0 1 37 9Z M31 11L33 18L40 21L33 23L31 30L29 23L22 21L29 18Z',
  'M19 7L6 12L9 29L21 41L17 27L24 24L17 19L23 14Z M28 7L42 12L39 29L28 40L25 30L33 26L25 20L31 14Z M3 31L5 34 M44 31L41 36',
  'M7 12L30 8L17 22L34 20L15 40L21 27L5 30L19 16Z M25 38L41 24 M35 34L41 30 M36 10L31 15',
  'M6 34L19 12L29 6L25 17L11 36Z M42 34L29 12L19 6L23 17L37 36Z M4 28L16 36 M44 28L32 36 M10 33L5 41 M38 33L43 41 M24 29L27 35L24 41L21 35Z',
]
const sequences={
  keyboard:['長按 L 蓄滿再放開','J → 輕按 L','J → J → 輕按 L','K → L','空白鍵翻滾','E 召喚殘響'],
  touch:['長按重擊蓄滿再放開','連斬 → 點重擊','連斬兩次 → 點重擊','格擋 → 重擊','翻滾','召喚殘響']
}

function rune(id:number){
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${runes[id]}"/></svg>`
}
function course(g:Duel){
  return `<ol class="clash-course" aria-label="試煉進度">${rooms.map((room,i)=>{
    const complete=i<g.wave||i===g.wave&&g.mode!=='lost'
    return `<li ${i===g.wave?'aria-current="step"':''} class="${complete?'cleared':''}">
      <b>${complete?'✓':i+1}</b>${room}</li>`
  }).join('')}</ol>`
}

function technique(id:number,index:number,touch:boolean){
  const {name,detail}=arts[id]
  const sequence=touch?sequences.touch:sequences.keyboard
  return `<button data-pick="${id}" aria-keyshortcuts="${index+1}" class="clash-art tone-${id%3}">
    <kbd>${index+1}</kbd><span class="clash-rune">${rune(id)}</span>
    <strong>${name}</strong><span class="clash-trigger">${sequence[id]}</span>
    <span class="clash-effect">${touch?detail.replace('接 L','接重擊'):detail}</span>
  </button>`
}

function lesson(g:Duel,touch:boolean){
  const heavy=touch?'點重擊':'按 L'
  if(!g.breaks)return '先用重擊削減架勢。敵人破勢時，貼近再'+heavy+'追斬。'
  if(!g.verdicts)return '你已打出破勢。趁對手還沒回穩，靠近'+heavy+'追斬，這一擊不用蓄力。'
  if(g.mode==='won'){
    const next=((g.techniques[0]??-1)+1)%3
    const trigger=(touch?sequences.touch:sequences.keyboard)[next]
    return '下局試試「'+arts[next].name+'」。'+trigger+'，'+['讓重劈的第二次爆炸命中敵人。','把敵人一路撞向牆邊。','等敵人靠近再橫掃，替自己回血。'][next]
  }
  if(!g.evades&&!g.counters)return '看準紅色預警快填滿的瞬間，'+(touch?'點格擋或翻滾':'按 K 格擋或按空白鍵翻滾')+'，再趁對手收招時反擊。'
  if(g.wave===1)return '橫移避開槍尖，接著用突刺貼近弓手。出招順序是 '+(touch?'連斬 → 重擊。':'J → L。')
  if(g.wave===2)return '鑄王第二階段衝鋒後會橫掃，第三階段還會震地。等整套招式收尾再蓄力。'
  return '鐵衛衝鋒後還會橫掃。先側移避開衝鋒，再格擋第二擊，趁機反擊。'
}

function result(g:Duel,touch:boolean){
  const won=g.mode==='won'
  const stats=[['破勢',g.breaks],['追斬',g.verdicts],['截擊',g.intercepts],['精閃',g.evades],['格擋',g.counters],['共鳴',g.syncs]]
  return `<h2 id="clash-heading">${won?'三戰告捷':rooms[g.wave]+'失利'}</h2>
    <dl class="clash-stats">${stats.map(([label,n])=>`<div><dt>${label}</dt><dd>${n}</dd></div>`).join('')}</dl>
    <p class="clash-lesson">${lesson(g,touch)}</p>`
}

export function clashPanel(host:HTMLElement,g:Duel){
  const touch=matchMedia('(pointer:coarse)').matches
  const choosing=g.mode==='choice'
  const known=g.techniques.map(id=>`<span class="tone-${id%3}">${rune(id)}${arts[id].name}</span>`).join('')
  host.innerHTML=`
    <section class="clash-panel" data-state="${g.mode}" aria-labelledby="clash-heading">
      <div class="clash-cap">破勢試煉</div>
      ${course(g)}
      ${choosing?`
        <h2 id="clash-heading">${g.wave===0?'選擇進攻招式':'選擇應變招式'}</h2>
        <p class="clash-next">習得一招，迎戰${rooms[g.wave+1]}</p>
        <div class="clash-offers">${g.choices.map((id,i)=>technique(id,i,touch)).join('')}</div>
      `:result(g,touch)}
      ${known?`<div class="clash-known">已習得 ${known}</div>`:''}
      ${choosing?'':`<div class="clash-commands">
        ${g.mode==='lost'?'<button data-do="retry">再挑戰本房</button>':''}
        <button data-do="reset">從頭挑戰</button><a href="${baseURL}">返回聖所</a>
      </div>`}
    </section>`
  host.scrollTop=0
  host.querySelector('button')?.focus({preventScroll:true})
}
