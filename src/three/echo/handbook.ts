import type {Save} from './adventure'
import {context,feature} from './campaign'
import type {Action,Panel,Trail} from './expansion'
import {guide} from './guide'
import type {Gear} from './gear'
import './handbook.css'
import {gearExhibit,portrait} from './showcase'
import {renderWeaponPanel} from './weaponPanel'
import './weaponPanel.css'
import {iconPosition} from './skillDisplay'
import {weaponIds} from './weapons'
import {eclipseBosses} from './eclipse'
import type {Arsenal} from './arsenal'

type BookActions={
  close:()=>void
  gate:()=>void
  depart:(trail:Trail)=>void
  apply:(id:string,command:string,done:(notice:string)=>void)=>void
}
const leaves:Record<string,string>={
  guide:'M16 2L20 12L30 16L20 20L16 30L12 20L2 16L12 12Z M16 10V22 M10 16H22',
  story:'M7 23H25L23 18V13A7 7 0 0 0 9 13V18Z M13 26Q16 31 19 26 M14 5V3H18V5 M10 19H22',
  contracts:'M8 6H5V29H26V6H23 M11 4H20V9H11Z M10 14H21 M10 19H18 M10 24H15',
  gear:'M5 5L12 3Q16 12 20 3L27 5L24 14L26 24L16 29L6 24L8 14Z M11 14L16 18L21 14 M11 20L16 24L21 20',
  arsenal:'M10 18L22 5L29 3L27 10L14 22 M7 15L17 25 M11 21L5 27 M3 25L7 29 M15 17L25 7',
  techniques:'M16 2L20 12L30 16L20 20L16 30L12 20L2 16L12 12Z M16 9L20 16L16 23L12 16Z M5 4L9 8M27 4L23 8M5 28L9 24M27 28L23 24',
  evolution:'M3 11L10 4H22L29 11L16 29Z M3 11H29M10 4L9 11L16 29L23 11L22 4M9 11L16 4L23 11',
  eclipse:'M16 2V6M16 26V30M2 16H6M26 16H30M16 5A11 11 0 1 0 27 16A9 9 0 0 1 16 5Z M23 4L25 8L29 10L25 12L23 16L21 12L17 10L21 8Z',
  craft:'M3 11L17 3L21 10L7 18Z M12 16L20 29L25 26L17 13 M23 13L29 17 M22 7H29',
  mastery:'M16 3L28 24L4 24Z M16 3V16L4 24 M16 16L28 24 M12 28H20 M16 12L19 16L16 20L13 16Z',
  reef:'M2 17Q8 4 17 5T27 12Q23 9 19 14T25 22 M4 22Q9 19 14 22T27 22 M4 27Q9 24 14 27T27 27',
  spire:'M16 2L5 12H27Z M10 12L7 28H25L22 12 M6 19H26 M16 22V28 M16 13V17',
  bestiary:'M3 5L12 10H20L29 5L26 20L16 29L6 20Z M9 14L13 17 M23 14L19 17 M13 21H19L16 24Z',
  journal:'M5 3H22L27 8V29H5Z M9 22L14 16L18 19L24 12 M10 9H16 M9 25H23'
}
function element<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text?:string){
  const node=document.createElement(tag)
  node.className=cls
  if(text!==undefined)node.textContent=text
  return node
}
function button(text:string,click:()=>void,cls=''){
  const node=element('button',cls,text)
  node.type='button'
  node.onclick=e=>{e.stopPropagation();click()}
  return node
}

export function handbook(host:HTMLElement,save:Save,actions:BookActions,initial='guide'){
  const book=element('section','field-book')
  book.setAttribute('aria-label','行者手冊')
  const top=element('div','fb-top')
  const name=element('div','fb-name','行者手冊')
  const funds=element('span','fb-money')
  const close=button('返回聖所',actions.close,'fb-close')
  top.append(name,funds,close)
  const rail=element('div','fb-rail')
  rail.setAttribute('role','navigation')
  rail.setAttribute('aria-label','手冊章節')
  const leaf=element('div','fb-leaf')
  const status=element('div','fb-status')
  status.role='status'
  book.append(top,rail,leaf,status)
  host.replaceChildren(book)
  let id=initial,page='',ask:Action|undefined,exhibit:import('./gear').GearItem|undefined
  const nav=new Map<string,HTMLButtonElement>()
  for(const [key,d] of Object.entries(leaves)){
    const label=key==='guide'?'出發準備':feature(key).title
    const btn=button(label,()=>show(key,''))
    btn.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+d+'"/></svg>')
    if(['gear','reef','bestiary'].includes(key))btn.className='fb-group'
    rail.append(btn);nav.set(key,btn)
  }
  function back(){
    if(exhibit){exhibit=undefined;render();return}
    if(ask){ask=undefined;render();return}
    if(page){show(id,'');return}
    actions.close()
  }
  function show(key:string,next:string,notice=''){
    const keep=key===id&&page===next
    const scroll=leaf.scrollTop
    const prior=document.activeElement?.textContent
    id=key;page=next;ask=undefined;exhibit=undefined
    status.textContent=notice
    render()
    if(keep&&notice){
      leaf.scrollTop=scroll
      const same=Array.from(leaf.querySelectorAll<HTMLButtonElement>('button:enabled')).find(b=>b.textContent===prior)
      same?.focus({preventScroll:true})
    }
  }
  function activate(a:Action){
    if(a.disabled||save.run&&(a.start||a.command))return
    if(a.confirm&&ask!==a){
      ask=a;status.textContent='';render();return
    }
    if(a.start){actions.depart(a.start);return}
    if(a.page==='@gate'){actions.gate();return}
    if(a.page?.startsWith('@')){show(a.page.slice(1),'');return}
    const done=(notice='')=>show(id,a.page??page,notice)
    if(a.command)actions.apply(id,a.command,done)
    else done()
  }
  function buttons(list:Action[]){
    const box=element('div','fb-actions')
    for(const a of list){
      const btn=button(a.label,()=>activate(a),a.primary?'fb-primary':'')
      btn.disabled=!!(a.disabled||save.run&&(a.start||a.command))
      box.append(btn)
    }
    return box
  }
  function render(){
    const ctx=context(save)
    const gold=ctx.profile.gold.toLocaleString('zh-TW'),dust=(ctx.extra.data.gear as Gear).dust
    funds.textContent=gold+' 金幣　'+ctx.profile.shards+' 星砂　'+dust+' 星屑'
    for(const [key,btn] of nav)btn.setAttribute('aria-current',String(id===key))
    const tab=nav.get(id)!
    if(tab.offsetLeft+tab.offsetWidth>rail.scrollLeft+rail.clientWidth||tab.offsetLeft<rail.scrollLeft)
      rail.scrollLeft=tab.offsetLeft-16
    if(tab.offsetTop<rail.scrollTop||tab.offsetTop+tab.offsetHeight>rail.scrollTop+rail.clientHeight)
      rail.scrollTop=tab.offsetTop-16
    leaf.replaceChildren();leaf.scrollTop=0
    if(exhibit){
      gearExhibit(leaf,exhibit,back)
      return
    }
    if(ask){
      const a=ask
      const cancel=button('取消',back)
      const group=element('div','fb-actions')
      group.append(cancel,button('確認'+a.label,()=>activate(a),'fb-primary'))
      leaf.append(element('h2','','確認操作'),element('p','fb-intro',a.confirm),group)
      cancel.focus({preventScroll:true})
      return
    }
    const panel:Panel=id==='guide'?guide(save,page):feature(id).panel(ctx.extra.data[id],ctx,page)
    const heading=element('h2','',panel.title)
    heading.tabIndex=-1
    leaf.append(heading)
    if(panel.intro)leaf.append(element('p','fb-intro',panel.intro))
    if(save.run&&id!=='guide')leaf.append(element('p','fb-lock','遠征期間僅供查看，結算後可操作。'))
    if(id==='arsenal'){
      renderWeaponPanel(leaf,panel,activate)
      heading.focus({preventScroll:true})
      return
    }
    const list=buttons(panel.actions??[])
    const currentWeapon=(ctx.extra.data.arsenal as Arsenal).equipped
    const tryLink=(text:string,query:string)=>{
      const link=element('a','fb-try',text+' ↗')
      link.href='?v=11&'+query
      link.target='_blank';link.rel='noopener'
      return link
    }
    if(id==='eclipse'&&page){
      const i=eclipseBosses.findIndex(b=>b.room===page)
      if(i>=0)list.append(tryLink('單獨練習','mode=practice&weapon='+currentWeapon+'&boss='+(i+1)))
    }
    if(id==='evolution'&&(!page||page==='skins'))list.append(tryLink('幻化試穿','view=models&model=hero&set=3&weapon='+currentWeapon+'&skin=2'))
    if(id==='gear'&&!page)list.prepend(button('裝備圖錄與試穿',()=>{
      exhibit={id:0,slot:1,rarity:3,temper:0,affix:0};render()
    },'fb-primary'))
    if(list.childElementCount)leaf.append(list)
    for(const row of panel.rows){
      const item=element('div','fb-row')
      const sprite=row.art??row.move
      if(sprite!==undefined&&!row.piece){
        const icon=element('i',row.art!==undefined?'fb-rune fb-evolution':'fb-rune fb-move')
        icon.setAttribute('aria-hidden','true')
        icon.style.backgroundPosition=iconPosition(sprite,row.art!==undefined?4:5)
        item.classList.add('has-rune')
        item.append(icon)
      }
      if(row.piece){
        const piece=row.piece
        const art=portrait(piece)
        art.onclick=()=>{exhibit=piece;render()}
        item.classList.add('has-gear')
        item.prepend(art)
      }
      const copy=element('div','fb-copy')
      const title=element('h3','',row.title)
      if(row.tag)title.append(element('span','fb-tag',row.tag))
      copy.append(title)
      if(row.detail)copy.append(element('p','',row.detail))
      if(row.progress){
        const bar=element('progress','')
        bar.setAttribute('aria-label',row.title)
        bar.max=Math.max(1,row.progress[1]);bar.value=row.progress[0]
        copy.append(bar)
      }
      item.append(copy)
      const actionsForRow=buttons(row.actions??[])
      if(row.move!==undefined){
        const weapon=weaponIds[Math.floor(row.move/4)]
        actionsForRow.append(tryLink('試招','mode=practice&weapon='+weapon+'&skill='+(row.move%4===3?1:row.move%4+1)))
      }
      if(id==='evolution'&&page.startsWith('skin:')&&row.art!==undefined){
        actionsForRow.append(tryLink('預覽','view=models&model=hero&set=3&weapon='+page.slice(5)+'&skin='+(row.art-8)))
      }
      if(actionsForRow.childElementCount)item.append(actionsForRow)
      leaf.append(item)
    }
    heading.focus({preventScroll:true})
  }
  book.onclick=e=>e.stopPropagation()
  book.onkeydown=e=>{
    if(e.key==='Escape')return
    e.stopPropagation()
    if(e.key!=='Tab')return
    const focusable=Array.from(book.querySelectorAll<HTMLElement>('button:enabled,a[href]'))
    const index=focusable.indexOf(document.activeElement as HTMLElement)
    if(index<0||index===(e.shiftKey?0:focusable.length-1)){
      e.preventDefault()
      const target=index<0?(e.shiftKey?nav.get(id):leaf.querySelector<HTMLButtonElement>('button:enabled')):
        focusable[e.shiftKey?focusable.length-1:0]
      ;(target??close).focus()
    }
  }
  render()
  return back
}
