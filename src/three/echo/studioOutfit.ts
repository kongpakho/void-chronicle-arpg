import type {Actor} from './knight'
import {freshProfile,offers,skinNames} from './progression.ts'
import {affixNames,fittingSet,materials,rarityNames,sigilColors} from './gear.ts'

// Read the forge's rank limit, never its unlocks or the player's save.
const maximum=offers(freshProfile(),'forge').find(item=>item.id==='forge:upgrade')?.max??0

type Hero=()=>Pick<Actor,'setSkin'|'setGear'>
type Fitting={host:HTMLElement;params:URLSearchParams;onChange:()=>void}

// A showcase link describes a temporary full set. Do not touch the backpack
// or even instantiate the hero when the viewer opens on scenery or a monster.
function fittingRoom({host,params,onChange}:Fitting,hero:Hero){
  const colors=['焰橙','冰藍','星紫','翠綠']
  const read=(raw:string|null,names:readonly string[])=>names.findIndex((_,i)=>String(i)===raw)
  let tier=read(params.get('set'),rarityNames)
  let glow=read(params.get('affix'),affixNames)
  let applied=false
  host.innerHTML=`
    <label>
      <b>試穿</b>
      <select id="fittingSet" aria-label="試穿裝備品質">
        <option value="-1">未裝備</option>
        ${rarityNames.map((name,i)=>`<option value="${i}">${name} · ${materials[i]}</option>`).join('')}
      </select>
    </label>
    <label>
      <i aria-hidden="true"></i>
      <select id="fittingGlow" aria-label="詞綴光色">
        <option value="-1">依部位配色</option>
        ${affixNames.map((name,i)=>`<option value="${i}">${name} · ${colors[i]}</option>`).join('')}
      </select>
    </label>`
  const set=host.querySelector<HTMLSelectElement>('#fittingSet')!
  const light=host.querySelector<HTMLSelectElement>('#fittingGlow')!
  function refresh(){
    set.value=String(tier)
    light.value=String(glow)
    light.disabled=tier<0
    host.style.setProperty('--gem',glow<0?'':('#'+sigilColors[glow].toString(16).padStart(6,'0')))
  }
  function wear(){
    hero().setGear?.(tier<0?[]:fittingSet(tier,glow<0?undefined:glow))
    applied=true
  }
  set.onchange=light.onchange=()=>{
    if(host.hidden)return
    tier=read(set.value,rarityNames)
    glow=tier<0?-1:read(light.value,affixNames)
    refresh()
    wear()
    if(tier<0)params.delete('set')
    else params.set('set',String(tier))
    if(glow<0)params.delete('affix')
    else params.set('affix',String(glow))
    onChange()
  }
  refresh()
  return {
    show(visible:boolean){
      host.hidden=!visible
      if(visible&&!applied&&tier>=0)wear()
    },
    get stamp(){return tier+'/'+glow}
  }
}

export function studioOutfit(host:HTMLElement,hero:Hero,preview?:Fitting){
  const fitting=preview&&fittingRoom(preview,hero)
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
    select(model:string){
      host.hidden=model!=='hero'&&model!=='twin'
      fitting?.show(!host.hidden)
    },
    get stamp(){return skin+'/'+level+(fitting?'/'+fitting.stamp:'')},
  }
}
