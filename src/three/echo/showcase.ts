import {materials,rarityNames,affixNames,slotNames,itemName,itemBoost,describeBoost,sigilColors,type GearItem} from './gear'
import './showcase.css'

const rarity=['#c6c3ba','#81c9ff','#cb91ff','#ffcb6b']
function paint(el:HTMLElement,p:GearItem){
  el.style.setProperty('--print','url("'+new URL('echo/gear.png',document.baseURI).href+'")')
  el.style.setProperty('--col',p.rarity*100/3+'%')
  el.style.setProperty('--row',p.slot*100/3+'%')
  el.style.setProperty('--metal',rarity[p.rarity])
  el.style.setProperty('--stone','#'+sigilColors[p.affix].toString(16).padStart(6,'0'))
}
export function portrait(p:GearItem){
  const b=document.createElement('button')
  b.className='gear-print'
  b.type='button'
  paint(b,p)
  const label=p.id?itemName(p):materials[p.rarity]+slotNames[p.slot]
  b.setAttribute('aria-label','檢視'+label)
  b.title=label
  if(p.id)b.innerHTML='<i></i>'+(p.temper?'<span>+'+p.temper+'</span>':'')
  return b
}
export function gearExhibit(leaf:HTMLElement,initial:GearItem,back:()=>void){
  const pane=document.createElement('div')
  pane.className='exhibit'
  pane.innerHTML=`<div class="ex-top"><h2 tabindex="-1">裝備圖錄</h2><button type="button">‹　返回清單</button></div>
  <div class="ex-item" aria-live="polite"><div class="ex-image"></div><div class="ex-caption">
    <b></b><h3></h3><p></p><a target="_blank" rel="noopener">全套試穿 ↗</a></div></div>
  <div class="ex-set"><div class="ex-index"></div><p>選擇圖像查看部位與材質。試穿會開啟獨立的模型檢視，不消耗道具。</p></div>`
  leaf.append(pane)
  pane.querySelector('button')!.onclick=back
  const index=pane.querySelector<HTMLElement>('.ex-index')!
  const art=pane.querySelector<HTMLElement>('.ex-item')!
  const cells:HTMLButtonElement[]=[]
  function select(p:GearItem){
    paint(art,p)
    cells.forEach((cell,i)=>cell.setAttribute('aria-pressed',String(i===p.slot*4+p.rarity)))
    art.querySelector('b')!.textContent=rarityNames[p.rarity]+'　/　'+slotNames[p.slot]+(p.id?'　·　'+affixNames[p.affix]:'　·　樣式預覽')
    art.querySelector('h3')!.textContent=p.id?itemName(p):materials[p.rarity]+slotNames[p.slot]
    art.querySelector('p')!.textContent=p.id?describeBoost(itemBoost(p)):'基礎屬性　'+['劍擊','減傷','共鳴傷害','戰間回復'][p.slot]+' +'+(p.rarity+1)+(p.slot<2?'%':'')
    art.querySelector('a')!.href='?v=11&view=models&model=hero&set='+p.rarity+(p.id?'&affix='+p.affix:'')
  }
  for(const slot of [0,1,2,3])for(const rank of [0,1,2,3]){
    const p=slot===initial.slot&&rank===initial.rarity?initial:{id:0,slot,rarity:rank,temper:0,affix:slot}
    const b=portrait(p)
    b.onclick=()=>select(p)
    cells.push(b);index.append(b)
  }
  select(initial)
  pane.querySelector('h2')!.focus({preventScroll:true})
}
