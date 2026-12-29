import {dist,emptyInput,HZ,MEMORY,pathInfo,type Duel,type EchoStyle,type Point} from './combat'
import {blocked,confine,route} from './courts.ts'
import {weapons} from './weapons.ts'
import {techniqueReady} from './techniqueCast.ts'
import {techniqueFor} from './techniques.ts'

interface Hooks {
  duel(): Duel
  hot(): boolean
  enabled(): boolean
  leave(): void
  pick(x:number,y:number): Point|null
  zoom(delta:number): void
  pause(): void
  equip(style:EchoStyle): void
  choose(id:number): void
  reroll(): void
  wake(): void
  tip(label:string): void
}
const styles:readonly EchoStyle[]=['blade','shift','focus']
const bindings:Record<string,string>={
  KeyJ:'attack',KeyK:'parry',Space:'dash',KeyE:'echo',KeyF:'swap'
}
const holdMs=165
const ui=(id:string)=>document.getElementById(id)!
type Source=string|number

// A press can start and end between two combat ticks. Keep that edge for
// one tick, but discard it on cancellation without cancelling other fingers.
function trigger(){
  const down=new Set<Source>(),fresh=new Set<Source>()
  return {
    press(source:Source){if(!down.has(source)){down.add(source);fresh.add(source)}},
    release(source:Source,cancelled:boolean){
      if(!down.delete(source))return false
      if(cancelled)fresh.delete(source)
      return true
    },
    has(source:Source){return down.has(source)||fresh.has(source)},
    get active(){return !!(down.size||fresh.size)},
    get tap(){return !!fresh.size},
    consume(){fresh.clear()},
    clear(){down.clear();fresh.clear()}
  }
}

export function controls(h:Hooks){
  const keys=new Set<string>(),fingers=new Map<number,HTMLElement>()
  const light=trigger(),heavy=trigger()
  const astralEdges=new Set<Source>()
  const weaponEdges=new Set<Source>()
  const techniqueEdges=new Map<Source,'technique'|'ultimate'>()
  const arena=ui('arena'),pad=ui('pad')
  const drag={x:0,y:0},touch={x:0,z:0}
  let stick:number|null=null,destination:Point|null=null
  let mouse:{id:number;action:'attack'|'heavy'|'move'}|null=null
  let aim:Point|undefined,releaseAim:Point|undefined
  let input=emptyInput()
  let hold:{source:Source;at:number}|null=null

  function resetPad(){
    touch.x=touch.z=0;stick=null
    pad.classList.remove('active')
    pad.firstElementChild!.removeAttribute('style')
  }
  function cancelCharge(){
    heavy.clear();releaseAim=undefined
    ui('heavy')?.classList.remove('held')
    const g=h.duel()
    if(g.clash)g.cancelCharge()
  }
  function clear(){
    astralEdges.clear()
    weaponEdges.clear()
    techniqueEdges.clear()
    if(h.duel().technique)h.duel().cancelTechnique()
    const art=h.duel().weaponArt
    if(art)art.pending=0
    const runes=h.duel().astral
    if(runes)runes.pending=0
    hold=mouse=destination=null;aim=undefined
    keys.clear();light.clear();cancelCharge();resetPad()
    input=emptyInput()
    for(const el of fingers.values())el.classList.remove('held')
    fingers.clear()
  }
  function cancel(){
    if(!hold)return false
    hold=null;ui('echo').classList.remove('held')
    return true
  }
  function press(name:string,source:Source){
    if(!h.hot())return
    const g=h.duel()
    if(g.clash&&hold)return
    if(name==='echo'){
      if(hold||input.echo||g.interlude)return
      if(g.hasEcho){
        if(g.clash){
          cancelCharge();light.release('mouse',true);light.consume()
          mouse=destination=null;aim=undefined
          input.dash=input.parry=input.swap=false
        }
        hold={source,at:performance.now()}
      }
      else if(g.canSkill)h.tip('按 F 發動'+pathInfo[g.style].skill)
      else if(g.echo)h.tip('本次已發動'+pathInfo[g.style].skill)
      else if(g.mode==='fight')h.tip('記憶未滿四秒')
    }else if(name==='swap'){
      if(g.canSkill){input.swap=true;destination=null}
      else if(g.mode==='fight'&&!g.interlude){
        h.tip((g.echo?'本次已發動':'重演時按 F 發動')+pathInfo[g.style].skill)
      }
    }else if((name==='technique'||name==='ultimate')&&g.technique&&!g.exploring&&!g.interlude){
      const s=g.technique,ultimate=name==='ultimate'
      if(s.effect||g.weaponArt?.effect||g.astral?.effect){h.tip('收招後可施放');return}
      if(ultimate&&s.energy<100){h.tip('終極技能量 '+s.energy+' / 100　·　攻擊命中或格擋蓄能');return}
      if(!ultimate&&s.cooldown){h.tip('技能冷卻　'+Math.ceil(s.cooldown/HZ)+' 秒');return}
      if(!techniqueReady(g,ultimate)){
        const spec=techniqueFor(s.id,ultimate?3:s.slot)
        if(spec.shape==='target')h.tip(spec.name+'需要 '+spec.reach+' 公尺內可見的敵人')
        return
      }
      techniqueEdges.set(source,name);destination=null
    }else if(name==='weapon-skill'&&g.weaponArt&&!g.exploring&&!g.interlude){
      if(g.technique?.effect){h.tip('收招後可施放武技');return}
      if(g.weaponArt.cooldown)h.tip('武技冷卻　'+Math.ceil(g.weaponArt.cooldown/HZ)+' 秒')
      else if(g.astral?.effect)h.tip('星技結束後可施放武技')
      else{weaponEdges.add(source);destination=null}
    }else if(name==='astral'&&g.astral&&!g.exploring&&!g.interlude){
      if(g.technique?.effect){h.tip('收招後可施放星技');return}
      if(g.weaponArt?.effect){h.tip('武技結束後可施放星技');return}
      if(!g.astral.cooldown){astralEdges.add(source);destination=null}
      else h.tip('星技冷卻　'+Math.ceil(g.astral.cooldown/HZ)+' 秒')
    }else if(name==='attack')light.press(source)
    else if(name==='heavy'&&g.clash)heavy.press(source)
    else if(name==='dash')input.dash=true
    else if(name==='parry')input.parry=true
  }
  function release(source:Source,cancelled=false){
    if(cancelled){astralEdges.delete(source);weaponEdges.delete(source);techniqueEdges.delete(source)}
    light.release(source,cancelled)
    if(heavy.release(source,cancelled)&&cancelled&&!heavy.active)cancelCharge()
    if(hold?.source!==source)return
    if(cancelled){cancel();return}
    input.echo=h.hot()&&h.duel().hasEcho
    hold=null
  }
  window.addEventListener('keydown',e=>{
    if(!h.enabled()||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if((e.target as Element|null)?.tagName==='SELECT')return
    if(e.code==='Escape'){
      e.preventDefault()
      if(!e.repeat&&!cancel())h.pause()
      return
    }
    const g=h.duel()
    const slot=/^[123]$/.test(e.key)?Number(e.key)-1:-1
    if(g.mode==='choice'){
      if(e.repeat)return
      if(slot>=0){e.preventDefault();h.choose(g.choices[slot])}
      else if(e.code==='KeyR'&&g.canReroll)h.reroll()
      return
    }
    if(!h.hot())return
    if(e.code==='KeyQ'&&!e.repeat&&g.exploring){cancel();h.leave();return}
    // Space on a focused UI button keeps its native keyboard activation.
    if(e.code==='Space'&&e.target instanceof Element&&e.target.closest('button'))return
    const action=g.technique&&e.code==='KeyX'?'technique':g.technique&&e.code==='KeyV'?'ultimate':
      g.weaponArt&&e.code==='KeyC'?'weapon-skill':g.astral&&e.code==='KeyR'?'astral':
      g.clash&&e.code==='KeyL'?'heavy':bindings[e.code]
    if(action||e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    if(g.mode==='ready'&&slot>=0){h.wake();h.equip(styles[slot]);return}
    h.wake();keys.add(e.code)
    if(action)press(action,e.code)
  })
  window.addEventListener('keyup',e=>{keys.delete(e.code); release(e.code)})
  // Touch activation is granted on release. Trying to resume Web Audio on
  // the first touchstart can leave a new device silent for the whole fight.
  window.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'||navigator.userActivation?.hasBeenActive)h.wake()
  },{capture:true})
  window.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')h.wake()},{capture:true})
  for(const id of ['attack','heavy','parry','dash','echo','astral','weapon-skill','technique','ultimate']){
    const el=ui(id)
    if(!el)continue
    const action=()=>id==='echo'&&h.duel().canSkill?'swap':id
    el.onpointerdown=e=>{
      if(e.button!==0||!h.hot()||(id==='heavy'&&!h.duel().clash)||(h.duel().clash&&hold))return
      e.preventDefault()
      el.setPointerCapture(e.pointerId);el.classList.add('held')
      fingers.set(e.pointerId,el)
      press(action(),e.pointerId)
    }
    // Normal pointerup is followed by lostpointercapture. Only the first
    // terminal event may release or cancel the gesture.
    const finish=(e:PointerEvent,cancelled:boolean)=>{
      if(fingers.get(e.pointerId)!==el)return
      fingers.delete(e.pointerId)
      release(e.pointerId,cancelled)
      if(!Array.from(fingers.values()).includes(el))el.classList.remove('held')
    }
    function outside(e:PointerEvent){
      if((id!=='attack'&&id!=='heavy')||!h.duel().clash||fingers.get(e.pointerId)!==el)return false
      const r=el.getBoundingClientRect(),margin=e.pointerType==='mouse'?0:18
      return e.clientX<r.left-margin||e.clientX>r.right+margin||e.clientY<r.top-margin||e.clientY>r.bottom+margin
    }
    el.onpointerup=e=>finish(e,outside(e))
    el.onpointercancel=el.onlostpointercapture=e=>finish(e,true)
    el.oncontextmenu=e=>e.preventDefault()
    if(id==='echo')el.onpointermove=e=>{
      if(hold?.source===e.pointerId&&e.clientY<el.getBoundingClientRect().top-32&&cancel()){
        h.tip('已取消預覽')
      }
    }
    if(id==='attack'||id==='heavy')el.onpointermove=e=>{if(outside(e))finish(e,true)}
    // Enter / assistive activation has no pointer phase.
    el.onclick=e=>{
      if(e.detail===0){h.wake();press(action(),'activate');release('activate')}
    }
  }
  function target(x:number,y:number){
    const p=h.pick(x,y)
    if(p)confine(h.duel().court,p)
    return p
  }
  function overArena(e:PointerEvent){
    return arena.contains(document.elementFromPoint(e.clientX,e.clientY))
  }
  function releaseMouse(cancelled:boolean){
    if(!mouse)return
    if(cancelled)destination=null
    // The heavy attack selects its victim on release, not on keydown.
    if(mouse.action==='heavy'&&!cancelled)releaseAim=aim
    release('mouse',cancelled)
    mouse=null
  }
  arena.oncontextmenu=e=>e.preventDefault()
  arena.onauxclick=e=>{if(e.button===1&&h.duel().clash)e.preventDefault()}
  arena.onwheel=e=>{if(h.hot())h.zoom(Math.sign(e.deltaY)*.062)}
  arena.onpointerdown=e=>{
    if(!h.hot())return
    if(e.button===2){if(!cancel())press('dash',e.pointerId);return}
    const g=h.duel(),middle=g.clash&&e.pointerType==='mouse'&&e.button===1
    if((e.button!==0&&!middle)||stick!==null||(g.clash&&hold))return
    arena.setPointerCapture(e.pointerId)
    if(e.pointerType==='mouse'){
      const p=h.pick(e.clientX,e.clientY)
      // Decide visibility before pushing a click on a column to its rim.
      // The corrected destination can land right beside a different foe.
      const covered=p&&blocked(g.court,g.hero,p)
      if(p)confine(g.court,p)
      // A near target on the far side of a pillar is a walk command.
      // Check both the cursor and the rival so aiming at its edge cannot
      // accidentally start an attack through solid cover.
      const close=p&&!covered&&g.enemies.some(m=>
        m.hp&&dist(m,p)<1.3&&!blocked(g.court,g.hero,m)&&
        (g.clash?dist(g.hero,m)<g.reach+m.radius+.8:dist(g.hero,p)<g.reach+.9))
      if(g.clash){
        // After clearing the room, a nearby barrel/crate can be slashed by
        // clicking it. A distant or occluded click remains a walk command.
        const box=g.exploring&&p&&!covered&&g.field?.containers.find(c=>
          !c.broken&&dist(c,p)<c.radius+.45&&dist(g.hero,c)<=g.reach+c.radius-.1&&!blocked(g.court,g.hero,c))
        // Lock the down gesture. A slight move while aiming should not
        // turn into a walk order, or a ground drag into a new attack.
        e.preventDefault()
        const action=middle?'heavy':close||box?'attack':'move'
        mouse={id:e.pointerId,action}
        destination=action==='move'?p:null
        if(action!=='move'){
          aim=box||(close?p:undefined)
          press(action,'mouse')
        }
      }else{
        destination=close?null:p
        if(close){press('attack','mouse');release('mouse')}
      }
    }else{
      stick=e.pointerId;drag.x=e.clientX;drag.y=e.clientY
      pad.classList.add('active')
      pad.style.transform='translate('+drag.x+'px,'+drag.y+'px)'
    }
  }
  arena.onpointermove=e=>{
    if(!arena.hasPointerCapture(e.pointerId)||!h.hot())return
    if(e.pointerType==='mouse'){
      if(h.duel().clash){
        if(mouse?.id!==e.pointerId)return
        if(!overArena(e)){releaseMouse(true);return}
        // Chorded mouse buttons send pointermove, not a second pointerdown.
        if(e.button===2&&(e.buttons&2))press('dash',e.pointerId)
        if(!(e.buttons&(mouse.action==='heavy'?4:1))){releaseMouse(false);return}
        if(mouse.action!=='move')return
      }
      destination=target(e.clientX,e.clientY);return
    }
    if(e.pointerId!==stick)return
    const dx=e.clientX-drag.x,dz=e.clientY-drag.y
    const strength=Math.max(34,Math.hypot(dx,dz))
    touch.x=dx/strength;touch.z=dz/strength
    pad.firstElementChild!.setAttribute('style','transform:translate('+touch.x*34+'px,'+touch.z*34+'px)')
  }
  arena.onpointerup=e=>{
    if(mouse?.id===e.pointerId){releaseMouse(!h.hot()||!overArena(e));return}
    // A tap on a plate is also a movement command. The player still has
    // to record a visit and trigger the replay on the opposite plate.
    if(e.pointerId!==stick)return
    if(h.hot()&&h.duel().field?.kind==='puzzle'&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9){
      destination=target(e.clientX,e.clientY)
    }
    resetPad()
  }
  arena.onpointercancel=arena.onlostpointercapture=e=>{
    if(e.pointerId===mouse?.id)releaseMouse(true)
    if(e.pointerId===stick)resetPad()
  }
  function step(){
    const key=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
    const g=h.duel()
    input.x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+touch.x
    input.z=key('KeyS','ArrowDown')-key('KeyW','ArrowUp')+touch.z
    if(g.weaponId)input.walk=keys.has('ShiftLeft')||keys.has('ShiftRight')||
      (stick!==null&&Math.hypot(input.x,input.z)<.58)
    else delete input.walk
    if(input.x||input.z)destination=null
    if(destination){
      // Preserve the final click through every turn. Re-evaluate the next
      // leg from the actual hero position after rolls and knockback.
      const next=route(g.court,g.hero,destination)
      const d=dist(next,g.hero)
      if(dist(destination,g.hero)<.15||d<1e-7)destination=null
      else{input.x=(next.x-g.hero.x)/d;input.z=(next.z-g.hero.z)/d}
    }
    input.attack=light.active
    if(g.clash){
      input.tap=light.tap
      input.heavy=heavy.active
      input.aim=light.has('mouse')||heavy.has('mouse')?aim:input.heavy?undefined:releaseAim
      if(input.aim&&blocked(g.court,g.hero,input.aim))input.aim=undefined
      if(!heavy.has('mouse'))releaseAim=undefined
    }
    if(techniqueEdges.size){
      for(const action of techniqueEdges.values())input[action]=true
      techniqueEdges.clear()
    }
    if(weaponEdges.size){
      const target=g.astralTarget
      if(g.weaponId==='staff'&&(!target||dist(g.hero,target)>weapons.staff.skillReach))
        h.tip('隕石風暴需要 '+weapons.staff.skillReach+' 公尺內可見的敵人')
      else input.weaponSkill=true
      weaponEdges.clear()
    }
    if(astralEdges.size){
      if(g.style==='shift'&&!g.astralTarget)h.tip('星隕需要視線，先繞過掩體')
      else input.astral=true
      astralEdges.clear()
    }
    g.step(input)
    light.consume();heavy.consume()
    // During a cast, hold the F edge until the first actionable frame.
    // Clear it on a lost echo, interruption or pause just like other inputs.
    input.swap=!!(input.swap&&g.canSkill&&g.hero.pose==='cast')
    input.echo=input.parry=input.dash=false
    if(input.astral)input.astral=false
    if(input.weaponSkill)input.weaponSkill=false
    if(input.technique)input.technique=false
    if(input.ultimate)input.ultimate=false
  }
  return {
    clear,step,cancel,
    get holding(){return !!hold},
    previewIndex(now:number){
      if(!hold||now-hold.at<holdMs)return -1
      return Math.floor((now-hold.at-holdMs)*HZ/1000)%MEMORY
    }
  }
}
