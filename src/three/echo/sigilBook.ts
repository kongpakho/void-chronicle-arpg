import type {Duel} from './combat'
import {pathInfo,relics,type EchoStyle} from './sigils'
import './sigilBook.css'

type School=EchoStyle|'common'
const filters=['all','blade','shift','focus','common'] as const
type Filter=typeof filters[number]
const label=(f:Filter)=>f==='all'?'全部':f==='common'?'通用':pathInfo[f].name

const glyphs:Record<Filter,string>={
  all:'M16 2L19 13L30 16L19 19L16 30L13 19L2 16L13 13Z M8 8L11 11 M24 8L21 11 M8 24L11 21 M24 24L21 21',
  blade:'M16 2L20 9L18 21H14L12 9Z M16 8V18 M8 18L10 21H22L24 18 M16 21V26 M16 26L18 28L16 30L14 28Z',
  shift:'M18 5L8 16L18 27 M24 5L14 16L24 27 M13 4L3 16L13 28 M20 16H30',
  focus:'M8 5H24 M8 27H24 M10 5C10 14 22 18 22 27 M22 5C22 14 10 18 10 27 M13 10H19 M16 20V23',
  common:'M16 3L25 16L16 29L7 16Z M16 11L19 16L16 21L13 16Z M2 16H7 M25 16H30'
}
export function sigilIcon(school:Filter){
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${glyphs[school]}"/></svg>`
}

export function showSigilBook(g:Duel,close:()=>void){
  const cover=document.getElementById('cover')!
  // Keep the original IDs for ownership checks, even in the sorted view.
  const entries=relics.map(([name,effect,school],id)=>({name,effect,school,owned:g.active.has(id)}))
  const rank=(school:School)=>school===g.style?0:filters.indexOf(school)
  entries.sort((a,b)=>Number(b.owned)-Number(a.owned)||rank(a.school)-rank(b.school))

  cover.innerHTML=`
    <section class="sigil-book" aria-labelledby="sigil-title">
      <div class="sigil-heading">
        ${sigilIcon('all')}<h2 id="sigil-title">星印圖鑑</h2>
        <span>本局持有 ${g.active.size} 枚</span>
        <button class="sigil-back">‹　返回</button>
      </div>
      <div class="sigil-filters" role="group" aria-label="篩選星印">
        ${filters.map(f=>`<button data-school="${f}" aria-pressed="${f==='all'}">${sigilIcon(f)}${label(f)}</button>`).join('')}
      </div>
      <div class="sigil-pages" tabindex="0" role="region" aria-label="星印清單"></div>
    </section>`
  cover.scrollTop=0
  const book=cover.querySelector<HTMLElement>('.sigil-book')!
  const back=book.querySelector<HTMLButtonElement>('.sigil-back')!
  const buttons=book.querySelectorAll<HTMLButtonElement>('.sigil-filters button')
  const pages=book.querySelector<HTMLElement>('.sigil-pages')!

  function select(filter:Filter){
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.school===filter)))
    const visible=entries.filter(e=>filter==='all'||filter===e.school)
    const school=filter==='all'?g.style:filter
    const info=school==='common'?null:pathInfo[school]
    pages.innerHTML=`
      <div class="sigil-description" data-school="${school}">
        <div role="status">
          <strong>${info?`${school===g.style?'本局流派　':''}${info.name}　·　${info.skill}`:'通用星印'}</strong>
          <span>${label(filter)} ${visible.length} 枚</span>
        </div>
        <p>${info?info.detail:'每次三選一都有一枚通用星印，另外兩枚分別來自目前流派與其他流派。'}</p>
        <p>所有星印都能跨流派使用，本局結束後清除。</p>
      </div>
      <ul>${visible.map(e=>`
        <li data-school="${e.school}" class="${e.owned?'owned':''}">
          <div>${sigilIcon(e.school)}<strong>${e.name}</strong><span>${label(e.school)}</span>
            ${e.owned?'<b>已持有</b>':''}</div>
          <p>${e.effect}</p>
        </li>`).join('')}
      </ul>`
    pages.scrollTop=0
  }

  // Keep keyboard navigation inside the open dialog. Escape belongs to play().
  book.onkeydown=e=>{
    if(e.key!=='Tab')return
    if(e.shiftKey&&e.target===back){e.preventDefault();pages.focus()}
    if(!e.shiftKey&&e.target===pages){e.preventDefault();back.focus()}
  }
  back.onclick=e=>{e.stopPropagation();close()}
  buttons.forEach((button,i)=>{
    button.onclick=e=>{e.stopPropagation();select(filters[i])}
    button.onkeydown=e=>{
      const delta=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0
      if(!delta)return
      e.preventDefault()
      const next=(i+delta+buttons.length)%buttons.length
      buttons[next].focus()
      select(filters[next])
    }
  })
  select('all')
  back.focus({preventScroll:true})
}
