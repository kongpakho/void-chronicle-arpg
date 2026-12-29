import type {Actor} from './knight'
import {freshProfile,offers,skinNames} from './progression'

// Read the forge's rank limit, never its unlocks or the player's save.
const maximum=offers(freshProfile(),'forge').find(item=>item.id==='forge:upgrade')?.max??0

export function studioOutfit(host:HTMLElement,hero:()=>Pick<Actor,'setSkin'>){
  let skin=0,level=0
  host.innerHTML=`
    ${skinNames.map((name,i)=>`<button data-skin="${i}" aria-label="${name}" title="${name}"><i aria-hidden="true"></i><span>${name}</span></button>`).join('')}
    <div role="group" aria-label="武器強化預覽">
      <button id="weaponDown" aria-label="降低強化等級">−</button>
      <output id="weaponLevel" aria-label="強化等級"></output>
      <button id="weaponUp" aria-label="提高強化等級">＋</button>
    </div>`
  const skins=host.querySelectorAll<HTMLButtonElement>('[data-skin]')
  const down=host.querySelector<HTMLButtonElement>('#weaponDown')!
  const up=host.querySelector<HTMLButtonElement>('#weaponUp')!
  const rank=host.querySelector<HTMLOutputElement>('#weaponLevel')!
  function refresh(){
    skins.forEach((button,i)=>button.setAttribute('aria-pressed',String(skin===i)))
    rank.value='+'+level
    down.disabled=level===0
    up.disabled=level===maximum
  }
  function change(id:number,next:number){
    if(host.hidden||next<0||next>maximum||(skin===id&&level===next))return
    skin=id;level=next
    hero().setSkin?.(skin,level)
    refresh()
  }
  skins.forEach((button,i)=>button.onclick=()=>change(i,level))
  down.onclick=()=>change(skin,level-1)
  up.onclick=()=>change(skin,level+1)
  // Keep Space available for an attack after a tap or mouse click.
  host.onclick=e=>{if(e.detail)(e.target as Element).closest('button')?.blur()}
  refresh()
  return {
    select(model:string){host.hidden=model!=='hero'&&model!=='twin'},
    get stamp(){return skin+'/'+level},
  }
}
