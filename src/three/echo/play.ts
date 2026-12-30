import {Duel,emptyInput,isStyle,STEP,type EchoStyle} from './combat'
import {createWorld} from './world'
import {createHUD,layout,loading,loadError,modal,ui} from './hud'
import {controls} from './controls'
import {BattleAudio} from './audio'
import {showSigilBook} from './sigilBook'
import {overture} from './overture'
import {defaults,loadOptions,saveOptions} from './preferences'
import {showOptions} from './optionsUI'
import {Clash} from './clash'
import {clashPanel} from './clashPanel'
import {astral} from './astral'
import {fittingSet} from './gear'
import {isWeapon,type WeaponId} from './weapons'
import {eclipsePractice,eclipseBosses} from './eclipse'
import {sparringPractice} from './sparring'
import {previewEvolution} from './evolution'
import {techniqueFor,type TechniqueSlot} from './techniques'
import {v11} from './version'
import './style.css'
import './saga.css'

export async function play(){
  layout()
  const params=new URLSearchParams(location.search),mode=params.get('mode')
  const chosen=params.get('weapon')
  let practiceWeapon:WeaponId=isWeapon(chosen)?chosen:'sword'
  const option=(name:string,max:number,initial:number)=>{
    const value=Number(params.get(name))
    return Number.isInteger(value)&&value>=1&&value<=max?value:initial
  }
  const drill=eclipseBosses.length+1
  let practiceBoss=v11?option('boss',drill,0):0
  if(practiceBoss===drill&&!isWeapon(chosen))practiceWeapon='greatsword'
  let practiceSlot=(option('skill',3,1)-1) as TechniqueSlot
  const practiceSkin=option('skin',3,0)
  const practiceDuel=(style:EchoStyle='shift')=>practiceBoss===drill?sparringPractice(style):practiceBoss?
    eclipsePractice(practiceBoss-1,false,style):Duel.practice(style)
  const campaign=mode!=='practice'&&mode!=='trial'&&mode!=='clash'
  let journey:ReturnType<typeof import('./journey').createJourney>|undefined
  const sound=new BattleAudio()
  let world:Awaited<ReturnType<typeof createWorld>>
  try{
    world=await createWorld(ui('arena'),n=>loading(campaign?.7*n:n))
  }catch(error){
    console.error(error)
    loadError()
    return
  }
  const randomSeed=()=>Math.floor(Math.random()*0x100000000)
  let game=mode==='clash'?new Clash():mode==='practice'?practiceDuel():new Duel(randomSeed())
  if(game.standaloneClash)document.title='破勢試煉　·　時之殘響'
  let paused=false,reading=false,tuning=false,bank=0
  // A short render-only tail lets the losing body reach the ground. No
  // extra combat ticks, drops, inputs or timer progress can occur here.
  let ending:{age:number;length:number;lost:boolean;angle:number}|undefined
  let lastBlow=0
  const hud=createHUD(world.project)
  const director=world.direction,film=overture(ui('root'),director)
  let introducing=false
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const prefs=loadOptions()
  function apply(){
    director.enabled=prefs.cinematic&&!reduced.matches
    if(!director.enabled)director.skip()
    world.stage.setQuality(prefs.quality)
    world.setShake(reduced.matches?0:prefs.shake)
    sound.setVolume(prefs.volume)
    const audible=!prefs.muted
    if(sound.on!==audible)sound.toggle()
    ui('audio').setAttribute('aria-pressed',String(sound.on&&prefs.volume>0))
  }
  apply()
  reduced.addEventListener('change',apply)
  function settings(close:()=>void){
    tuning=true
    showOptions(ui('cover'),prefs,()=>{apply();return saveOptions(prefs)},()=>{
      tuning=false
      close()
    })
  }
  const picker=ui('practice-weapon') as HTMLSelectElement
  const lesson=ui('practice-skill') as HTMLSelectElement
  const target=ui('practice-boss') as HTMLSelectElement
  function preparePractice(){
    game.setWeapon(practiceWeapon)
    game.setTechnique(practiceSlot,1)
    if(game.technique)game.technique.energy=100
    picker.value=practiceWeapon
    lesson.replaceChildren(...[0,1,2].map(i=>new Option(techniqueFor(practiceWeapon,i).name,String(i))))
    lesson.value=String(practiceSlot)
    target.value=String(practiceBoss)
  }
  function begin(){
    if(v11&&!campaign&&(game.sparring||game.eclipse||game.wave===2&&!game.clash&&!game.active.size)){
      game.outfit=fittingSet(3)
      game.astral=astral(game.outfit)
      game.finery=previewEvolution(practiceSkin)
      preparePractice()
    }
    film.clear()
    const entrance=director.start(game)
    introducing=!!entrance
    if(entrance)sound.play(entrance)
  }
  const enabled=()=>!tuning&&(!campaign||!!journey?.fighting)
  const hot=()=>enabled()&&!paused&&(game.mode==='ready'||game.mode==='fight')
  const input=controls({
    duel:()=>game,enabled,hot,pause,choose,equip,reroll,leave,tip:hud.tip,
    pick:world.pick,zoom:world.scale,wake:()=>sound.wake()
  })
  function sheet(){
    input.clear()
    bank=0
    if(paused)sound.silence()
    if(game.standaloneClash&&!paused&&game.mode!=='ready'&&game.mode!=='fight'){
      ui('cover').hidden=false
      document.querySelectorAll<HTMLElement>('#root > :not(#cover)').forEach(el=>{el.inert=true})
      clashPanel(ui('cover'),game)
    }else modal(game,paused)
  }
  function pause(){
    if(!enabled())return
    if(journey&&game.mode==='choice'){journey.suspend(game);return}
    if(reading){
      reading=false
      sheet()
      ui('cover').querySelector<HTMLButtonElement>('[data-do=codex]')?.focus()
      return
    }
    if(!hot()&&!paused)return
    director.skip()
    paused=!paused
    sheet()
  }
  function reset(){
    ending=undefined;lastBlow=0
    paused=reading=false
    hud.clear()
    sound.silence()
    world.reset()
    begin()
    sheet()
  }
  function settle(){
    ending=undefined
    world.stage.resetPhysics()
    input.clear()
    sound.silence()
    bank=0
    film.clear()
    director.reset()
    if(journey)journey.finish(game)
    else sheet()
  }
  function leave(){
    if(hot()&&game.leaveRoom())settle()
  }
  function choose(id:number){
    if(game.mode!=='choice'||!game.choices.includes(id))return
    if(journey){journey.choose(id);return}
    game.choose(id)
    reset()
  }
  function reroll(){
    if(journey&&game.canReroll){journey.reroll();return}
    if(game.reroll())sheet()
  }
  function equip(mode:EchoStyle){
    if(hot()&&game.equip(mode)){
      director.skip()
      hud.style(game)
      sound.play({kind:'echo',x:0,z:0,value:0,angle:0})
    }
  }
  picker.onchange=lesson.onchange=target.onchange=()=>{
    if(!hot()||campaign||game.mode!=='ready'||!game.weaponId||!isWeapon(picker.value))return
    practiceWeapon=picker.value
    practiceSlot=Number(lesson.value) as TechniqueSlot
    const change=practiceBoss!==Number(target.value)
    practiceBoss=Number(target.value)
    input.clear()
    if(change){
      game=practiceDuel(game.style)
      reset()
    }else preparePractice()
    if(mode==='practice'){
      const url=new URL(location.href)
      url.searchParams.set('weapon',practiceWeapon)
      url.searchParams.set('skill',String(practiceSlot+1))
      if(practiceBoss)url.searchParams.set('boss',String(practiceBoss))
      else url.searchParams.delete('boss')
      history.replaceState(null,'',url)
    }
    picker.blur();lesson.blur();target.blur()
  }
  ui('styles').onclick=e=>{
    const button=(e.target as Element).closest('button')
    if(!button||!isStyle(button.dataset.style))return
    if(e.detail)button.blur()
    equip(button.dataset.style)
  }
  ui('cover').onclick=e=>{
    if(!enabled())return
    const button=(e.target as HTMLElement).closest('button')
    if(!button)return
    const {pick,do:action}=button.dataset
    if(pick!=null){choose(Number(pick));return}
    if(action==='reroll'){reroll();return}
    if(action==='options'&&paused){
      settings(()=>{
        sheet()
        ui('cover').querySelector<HTMLButtonElement>('[data-do=options]')?.focus()
      })
      return
    }
    if(action==='codex'&&paused){
      reading=true
      showSigilBook(game,pause)
      return
    }
    if(action==='resume'){pause();return}
    if(game instanceof Clash){
      if(action==='retry'&&game.mode==='lost'){game.retry();reset()}
      if(action==='reset'){game=new Clash(game.style);reset()}
      return
    }
    if(journey){
      if(action==='suspend'&&(paused||game.mode==='choice'))journey.suspend(game)
      if(action==='retreat'&&paused)journey.retreat(game,sheet)
      return
    }
    if(action==='reset'||action==='practice'||action==='new'){
      const practice=action==='practice'||(action==='reset'&&(game.sparring||!!game.eclipse||game.wave===2&&!game.active.size))
      game=practice?practiceDuel(game.style):new Duel(randomSeed(),game.style)
      reset()
    }
  }
  ui('pause').onclick=pause
  ui('leave').onclick=leave
  ui('settings').onclick=()=>{
    if(!hot())return
    pause()
    settings(pause)
  }
  ui('audio').onclick=e=>{
    if(e.detail)ui('audio').blur()
    prefs.muted=sound.on&&prefs.volume>0
    if(!prefs.volume)prefs.volume=defaults().volume
    apply()
    saveOptions(prefs)
  }
  function blur(){
    if(hot()&&game.mode==='fight')pause()
    else input.clear()
  }
  window.addEventListener('blur',blur)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)blur()})

  function simulate(){
    const old=game.mode,ready=game.hasEcho
    if(director.finishing)game.step(emptyInput())
    else input.step()
    if(game.mode!=='ready')director.skip()
    if(!ready&&game.hasEcho&&game.echoes===0&&!game.interlude&&game.field?.kind!=='puzzle'){
      hud.tip(matchMedia('(pointer:coarse)').matches?'長按殘響預覽，放開施放':'按住 E 預覽，放開施放',1.9)
    }
    sound.playFrame(game.events,game.hero.x)
    world.observeEffects(game)
    for(const e of game.events){
      if(e.kind==='damage')lastBlow=e.angle
      world.cue(e)
      hud.cue(e)
      director.cue(e)
    }
    game.events.length=0
    if(game.mode!==old&&game.mode!=='fight'){
      const lost=game.mode==='lost'
      if(world.stage.art.rapier&&!reduced.matches&&(lost||game.sparring&&game.mode==='won')){
        input.clear();bank=0
        ending={age:0,length:lost?1.1:.45,lost,angle:lastBlow}
        world.draw(game,0,-1,lost?0:undefined,lastBlow)
        hud.draw(game,-1)
      }else settle()
      return true
    }
    return false
  }

  let last:number
  function loop(now:number){
    const dt=Math.min(.11,Math.max(0,(now-last)*.001))
    last=now
    if(ending){
      ending.age+=dt
      if(!ending.lost){
        for(const m of game.enemies)if(!m.hp)m.dead+=dt
      }
      world.draw(game,dt,-1,ending.lost?ending.age:undefined,ending.angle)
      if(ending.age>=ending.length||reduced.matches)settle()
    }else if(hot()){
      const preview=input.previewIndex(now)
      if(!input.holding){
        bank+=director.advance(dt,game.mode==='ready')
        while(bank>=STEP&&hot()&&director.freeze<=0){
          bank-=STEP
          if(simulate()){requestAnimationFrame(loop);return}
        }
      }
      world.draw(game,dt,preview)
      if(introducing&&director.beat!=='arrival'){
        sound.endIntro()
        introducing=false
      }
      hud.draw(game,preview)
      film.draw(game,preview>=0)
    }else journey?.draw(dt)
    requestAnimationFrame(loop)
  }
  window.addEventListener('pagehide',()=>world.stage.resetPhysics())
  if(campaign){
    try{
      const [{createJourney}]=await Promise.all([
        import('./journey'),world.stage.art.loadTown(n=>loading(.7+.3*n))
      ])
      journey=createJourney(world.stage,next=>{
        game=next
        reset()
      },settings)
      // Submit the first frame in the same turn as the town UI. Textures,
      // shadows and shader setup belong to loading, before controls appear.
      journey.draw(0)
    }catch(error){
      console.error(error)
      loadError()
      return
    }
  }else{
    begin()
    world.draw(game,STEP,-1)
    hud.draw(game,-1)
    sheet()
  }
  last=performance.now()
  requestAnimationFrame(loop)
}
