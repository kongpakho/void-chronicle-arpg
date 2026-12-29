import {applyAction,offers,type Offer,type Profile} from './progression'
import './facilities.css'

const halls={
  smith:['forge','鐵匠鋪','鐵匠　奧林','鍛造提升武器威力，換上喜愛的劍色不會改變強度。'],
  shop:['merchant','星市','商人　蘿雅','從地城帶回的金幣和星砂，可在這裡互換。'],
  stars:['stars','星盤','星盤天賦','沿著星軌點亮天賦。每條支線都能獨立升級。'],
  quests:['quests','委託','引路人　維恩','完成委託後，回到這裡領取獎勵。']
} as const
type Hall=keyof typeof halls
const marks={
  gold:'M16 3a13 13 0 1 1-.01 0M16 7a9 9 0 1 1-.01 0M16 10l4 6-4 6-4-6Z',
  dust:'M16 2L23 15L16 30L9 15Z M16 2V30 M9 15H23 M4 5V11 M1 8H7 M27 20V26 M24 23H30',
  potion:'M11 4H21V8H11Z M13 8V12a9 9 0 1 0 6 0V8 M8 20Q12 17 16 20T24 20 M13 24L15 26',
  smith:'M3 15H28L25 20H20Q17 24 24 28H10Q17 22 12 20H9Z M10 5L15 2L20 9L15 12Z M18 8L27 2',
  shop:'M16 3V26 M7 29H25L16 25Z M4 10Q7 6 16 8T28 6 M7 9L2 19Q7 25 12 19Z M25 8L20 18Q25 24 30 18Z M2 19H12 M20 18H30',
  stars:'M16 3a13 13 0 1 1-.01 0 M16 1V6 M1 16H6 M26 16H31 M16 26V31 M16 6L19 13L26 16L19 19L16 26L13 19L6 16L13 13Z',
  quests:'M4 7Q5 3 9 5L16 8L23 5Q27 3 28 7V26Q23 23 16 28Q9 23 4 26Z M16 8V28 M8 12L12 13 M8 17L12 18 M20 13L24 12 M20 18L24 17',
  sword:'M16 2L20 9L18 22H14L12 9Z M16 7V19 M7 19L11 22H21L25 19 M16 22V28 M14 29H18'
}
function mark(icon:keyof typeof marks){
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${marks[icon]}"/></svg>`
}

// The forge illustration follows the equipped finish. The same orbital frame
// surrounds the wares at the market, without loading a second 3D scene.
function emblem(icon:'sword'|'gold'|'dust'|'potion',skin=0){
  return `<div class="hall-emblem" data-icon="${icon}" data-skin="${skin}" aria-hidden="true">
    <svg viewBox="0 0 140 140">
      <circle cx="70" cy="70" r="56" stroke-dasharray="67 9 3 9"/>
      <circle cx="70" cy="70" r="51" stroke-dasharray="1 5"/>
      <ellipse cx="70" cy="70" rx="66" ry="28" transform="rotate(-32 70 70)"/>
      <path d="M70 6l4 8-4 8-4-8Z M70 118l4 8-4 8-4-8Z M6 70h17 M117 70h17"/>
    </svg>
    ${icon==='sword'?`<svg viewBox="0 0 140 140" class="hall-blade">
      <path fill="#162740" d="M70 5L79 28L75 92H65L61 28Z"/>
      <path fill="currentColor" fill-opacity=".45" d="M70 5L61 28L65 92L70 82Z"/>
      <path d="M70 5V82 M65 72L70 81L75 72 M67 29L70 19L73 29L70 33Z"/>
      <path fill="#352736" stroke="#ecc37b" d="M44 83Q70 100 96 83L89 95L74 98V120L70 128L66 120V98L51 95Z"/>
      <path stroke="#ecc37b" d="M66 105L74 101 M66 111L74 107 M66 117L74 113"/>
      <path fill="currentColor" d="M70 84L76 94L70 102L64 94Z M70 119L74 125L70 131L66 125Z"/>
    </svg>`:mark(icon)}
  </div>`
}

function wallet(p:Profile){
  return `<span>${mark('gold')}金幣 <b>${p.gold}</b></span>
    <span>${mark('dust')}星砂 <b>${p.shards}</b></span>
    <span>${mark('potion')}星藥 <b>${p.potions}</b></span>`
}

function card(o:Offer,kind:Hall,art=''){
  const quest=kind==='quests'
  const rank=o.rank??0
  const status=o.max?quest
    ?`<progress max="${o.max}" value="${rank}" aria-label="${o.name}進度"></progress>`
    :`<span class="hall-ranks" aria-hidden="true">${Array.from({length:o.max},(_,i)=>`<i class="${i<rank?'lit':''}"></i>`).join('')}</span>`:''
  const action=(quest||o.skin!==undefined)&&o.disabled?o.disabled:o.action
  const disabled=o.disabled&&o.disabled!==action
  return `<div class="hall-item ${o.locked?'locked':''}" tabindex="-1" data-skin="${o.skin??''}">
    ${art}
    <div class="hall-info">
      ${quest&&o.branch?`<span class="hall-issuer">${mark('quests')}${o.branch}</span>`:''}
      <div class="hall-title"><h3>${o.skin!==undefined?mark('sword'):''}${o.name}</h3>${quest?'':status}</div>
      <p>${o.detail}</p>
      ${o.progress&&!quest&&o.skin===undefined?`<div class="hall-progress">${o.progress}</div>`:''}
      ${quest?status:''}
      <div class="hall-deal">
        ${o.cost?`<span>${o.cost}</span>`:''}
        <button data-offer="${o.id}" aria-label="${action}・${o.name}" ${o.disabled?'disabled':''}>${action}</button>
      </div>
      ${disabled?`<div class="hall-reason">${o.disabled}</div>`:''}
    </div>
  </div>`
}

function talentTree(list:Offer[]){
  const branches=[...new Set(list.map(o=>o.branch))]
  return `<div class="hall-tree">${branches.map(branch=>`
    <div class="hall-path">
      <div class="hall-branch">${mark('stars')}${branch}</div>
      ${list.filter(o=>o.branch===branch).map(o=>{
        const parent=list.find(other=>other.id===o.requires)
        const link=parent?`<div class="hall-link ${o.locked?'locked':''}"><span>前置　${parent.name}</span></div>`:''
        return link+card(o,'stars')
      }).join('')}
    </div>`).join('')}
  </div>`
}

function content(kind:Hall,list:Offer[],p:Profile){
  if(kind==='stars')return talentTree(list)
  if(kind==='smith'){
    const upgrade=list.find(o=>o.skin===undefined)!
    return `<div class="hall-upgrade">${card(upgrade,kind,emblem('sword',p.skin))}</div>
      <div class="hall-subtitle">武器外觀</div>
      <div class="hall-cards">${list.filter(o=>o.skin!==undefined).map(o=>card(o,kind)).join('')}</div>`
  }
  return `<div class="hall-cards">${list.map(o=>{
    const icon=o.id==='merchant:potion'?'potion':o.id==='merchant:dust'?'dust':'gold'
    return card(o,kind,kind==='shop'?emblem(icon):'')
  }).join('')}</div>`
}

export function showFacility(host:HTMLElement,kind:Hall,profile:Profile,commit:(change:(p:Profile)=>void)=>boolean,close:()=>void,away=false){
  const [place,title,npc,hint]=halls[kind]
  host.innerHTML=`
    <section class="hall" data-hall="${kind}" aria-labelledby="hall-title">
      <div class="hall-top">
        ${mark(kind)}
        <div><span>${npc}</span><h2 id="hall-title">${title}</h2></div>
        <div class="hall-wallet"></div>
        <button class="hall-back">‹　返回</button>
      </div>
      <div class="hall-pages" tabindex="0" role="region" aria-label="${title}"></div>
      <div class="hall-note" role="status">${hint}</div>
    </section>`
  host.scrollTop=0
  const panel=host.querySelector<HTMLElement>('.hall')!
  const pages=panel.querySelector<HTMLElement>('.hall-pages')!
  const purse=panel.querySelector<HTMLElement>('.hall-wallet')!
  const note=panel.querySelector<HTMLElement>('.hall-note')!
  const back=panel.querySelector<HTMLButtonElement>('.hall-back')!
  let list:Offer[]

  function draw(focusId?:string){
    const scroll=pages.scrollTop
    list=offers(profile,place)
    purse.innerHTML=wallet(profile)
    pages.innerHTML=content(kind,list,profile)
    if(away){
      note.textContent='遠征中僅供查看。請先在星門繼續或撤離結算。'
      pages.querySelectorAll<HTMLButtonElement>('button').forEach(button=>{button.disabled=true})
    }
    pages.scrollTop=scroll
    if(focusId){
      // A claimed reward or an exhausted upgrade disables its button.
      // Keep the keyboard at the same card without moving the scroll area.
      const button=pages.querySelector<HTMLButtonElement>(`[data-offer="${focusId}"]`)
      const target=button?.disabled?button.closest<HTMLElement>('.hall-item'):button
      ;(target??pages).focus({preventScroll:true})
    }
  }
  pages.onclick=e=>{
    const button=(e.target as Element).closest<HTMLButtonElement>('[data-offer]')
    if(!button)return
    e.stopPropagation()
    const offer=list.find(o=>o.id===button.dataset.offer)
    if(!offer||offer.disabled)return
    let applied=false
    const saved=commit(p=>{applied=applyAction(p,offer.id)})
    if(!saved||!applied){
      note.textContent=saved?'條件已改變，請重新選擇。':'未能儲存，這次操作沒有生效。'
      note.dataset.state='error'
    }else{
      note.textContent=`${offer.action}完成　·　${offer.name}`
      note.dataset.state='ok'
    }
    draw(offer.id)
  }
  back.onclick=e=>{e.stopPropagation();close()}
  panel.onkeydown=e=>{
    if(e.key!=='Tab')return
    const targets=pages.querySelectorAll<HTMLElement>('button:enabled,.hall-item:focus')
    const last=targets[targets.length-1]??pages
    if(e.shiftKey&&e.target===back){e.preventDefault();last.focus()}
    if(!e.shiftKey&&e.target===last){e.preventDefault();back.focus()}
  }
  draw()
  back.focus({preventScroll:true})
}
