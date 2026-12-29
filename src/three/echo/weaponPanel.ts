import type {Arsenal} from './arsenal.ts'
import type {Action,Context,Panel,Row} from './expansion.ts'
import {isWeapon,weaponIds,weapons,type WeaponId} from './weapons.ts'

type Price={gold:number;shards:number}
type WeaponRow=Row&{weapon:WeaponId;level:number;worn:boolean;cost?:string}

// The book owns all mutations and confirmations. Browsing an unowned weapon
// changes only the page, so the active loadout is never affected by a preview.
export function weaponPanel(state:Arsenal,ctx:Context,page:string,prices:readonly Price[]):Panel{
  const selected=isWeapon(page)?page:state.equipped
  const rows=weaponIds.map((weapon):WeaponRow=>{
    const spec=weapons[weapon],level=state.levels[weapon],worn=state.equipped===weapon
    const actions:Action[]=[]
    const owned=level>=0
    if(owned&&!worn)actions.push({
      label:'裝備'+spec.name,primary:true,page:weapon,command:'equip:'+weapon,disabled:!!ctx.run
    })
    const price=prices[level+1]
    let cost:string|undefined
    if(price){
      const {gold,shards}=price
      const enough=ctx.profile.gold>=gold&&ctx.profile.shards>=shards
      cost=gold+' 金幣 · '+shards+' 星砂'+(enough?'':'（不足）')
      const target=spec.name+(owned?' +'+(level+1):'')
      actions.push({
        label:owned?'強化至 +'+(level+1):'鍛造'+spec.name,
        command:'forge:'+weapon+':'+level,page:weapon,primary:!owned||worn,
        disabled:!!ctx.run||!enough,
        confirm:'花費 '+gold+' 金幣與 '+shards+' 星砂'+(owned?'強化為':'鍛造')+'「'+target+'」？'+
          (owned?'裝備時攻擊加成提升至 '+(level+1)*2+'%。':'鍛造後可在武器圖鑑裝備。')
      })
    }
    return {weapon,level,worn,cost,title:spec.name,tag:worn?'已裝備':owned?'已持有':'未取得',
      detail:spec.skill+' · '+spec.detail,actions}
  })
  return {title:'武器圖鑑',rows,actions:weaponIds.map(id=>({label:weapons[id].name,page:id,primary:selected===id}))}
}

function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text?:string){
  const node=document.createElement(tag)
  node.className=cls
  if(text!==undefined)node.textContent=text
  return node
}
function illustration(id:WeaponId){
  const art=el('span','wp-art'),index=weaponIds.indexOf(id)
  art.setAttribute('aria-hidden','true')
  art.style.backgroundImage='url("./echo/weapons.png")'
  art.style.backgroundPosition=(index%3)*50+'% '+Math.floor(index/3)*100+'%'
  return art
}
function preview(label:string,query:string){
  const link=el('a','wp-link',label)
  link.target='_blank'
  link.rel='noopener noreferrer'
  link.href='?v=11&'+query
  const arrow=el('span','','↗')
  arrow.setAttribute('aria-hidden','true')
  link.append(arrow)
  return link
}
function metric(label:string,value:string){
  const cell=el('div','')
  cell.append(el('dt','',label),el('dd','',value))
  return cell
}

export function renderWeaponPanel(leaf:HTMLElement,panel:Panel,activate:(a:Action)=>void){
  const rows=panel.rows as WeaponRow[],choices=panel.actions??[]
  const current=rows.find(row=>choices.some(a=>a.primary&&a.page===row.weapon))??rows[0]
  if(!current||!isWeapon(current.weapon))return
  const {weapon,level}=current,spec=weapons[weapon]
  const root=el('section','wp'),rail=el('div','wp-rack')
  root.style.setProperty('--wp-color','#'+spec.color.toString(16).padStart(6,'0'))
  rail.setAttribute('role','group')
  rail.setAttribute('aria-label','切換武器')
  for(const [i,row] of rows.entries()){
    const a=choices.find(action=>action.page===row.weapon)
    if(!a||!isWeapon(row.weapon))continue
    const btn=el('button','wp-slot')
    btn.type='button'
    btn.setAttribute('aria-label',row.title+'，'+row.tag+(row.level>0?'，強化 '+row.level+' 級':''))
    btn.setAttribute('aria-pressed',String(current===row))
    const caption=el('span','wp-caption')
    caption.append(el('strong','',row.title),el('small','',row.level>0?row.tag+' +'+row.level:row.tag))
    btn.append(illustration(row.weapon),caption)
    btn.onclick=()=>activate(a)
    btn.onkeydown=e=>{
      if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
      e.preventDefault()
      const index=(i+(e.key==='ArrowLeft'?-1:1)+rows.length)%rows.length
      const next=choices.find(action=>action.page===rows[index].weapon)
      if(next){
        activate(next)
        leaf.querySelector<HTMLButtonElement>('.wp-slot[aria-pressed="true"]')?.focus()
      }
    }
    rail.append(btn)
  }

  const exhibit=el('div','wp-exhibit'),picture=el('div','wp-picture'),links=el('div','wp-links')
  links.append(preview('3D 試穿','view=models&model=hero&weapon='+weapon),
    preview('實戰試用','mode=practice&weapon='+weapon))
  picture.append(illustration(weapon),links)
  const info=el('div','wp-info'),title=el('div','wp-title')
  title.append(el('h3','',spec.name+(level>0?' +'+level:'')),
    el('span','wp-owned',current.tag+(level>0?' · 攻擊 +'+level*2+'%':'')))
  const stats=el('dl','wp-stats')
  stats.append(metric('三段基礎傷害',spec.combo.map(strike=>strike.damage).join(' › ')),
    metric('攻擊距離',spec.reach+' m'),metric('武技冷卻',spec.cd+' 秒'))
  const skill=el('div','wp-skill')
  skill.append(el('kbd','','C'),el('strong','',spec.skill),
    el('span','',spec.skillDamage+' 傷害'+(spec.skillHits.length>1?' × '+spec.skillHits.length:'')))
  const footer=el('div','wp-forge')
  const text=current.cost?(level<0?'鍛造費用　':'強化費用　')+current.cost:'已達最高強化等級'
  footer.append(el('p','wp-price',text))
  const controls=el('div','fb-actions')
  for(const a of current.actions??[]){
    const btn=el('button',a.primary?'fb-primary':'',a.label)
    btn.type='button'
    btn.disabled=!!a.disabled
    btn.onclick=()=>activate(a)
    controls.append(btn)
  }
  if(controls.childElementCount)footer.append(controls)
  info.append(title,stats,skill,el('p','wp-detail',spec.detail),footer)
  exhibit.append(picture,info)
  const collected=rows.filter(r=>r.level>=0).length
  const note=el('div','wp-source')
  note.append(el('strong','', '收藏 '+collected+' / '+rows.length),
    el('p','',collected===rows.length?'武器已收齊。每次強化使該武器的攻擊加成提高 2%，最多強化 3 次。':
      '清完禮拜堂有機會獲得新武器，通過失落鐘樓後結算必得一把未持有的武器。'))
  root.append(rail,exhibit,note)
  leaf.append(root)
}
