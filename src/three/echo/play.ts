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
import './style.css'

export async function play(){
  layout()
  const mode=new URLSearchParams(location.search).get('mode')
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
  let game=mode==='clash'?new Clash():mode==='practice'?Duel.practice():new Duel(randomSeed())
  if(game.clash)document.title='破勢試煉　·　時之殘響'
  let paused=false,reading=false,tuning=false,bank=0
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
  function begin(){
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
    if(game.clash&&!paused&&game.mode!=='ready'&&game.mode!=='fight'){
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
    paused=reading=false
    hud.clear()
    sound.silence()
    world.reset()
    begin()
    sheet()
  }
  function settle(){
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
      const practice=action==='practice'||(action==='reset'&&game.wave===2&&!game.active.size)
      game=practice?Duel.practice(game.style):new Duel(randomSeed(),game.style)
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
    for(const e of game.events){
      world.cue(e)
      hud.cue(e)
      director.cue(e)
    }
    game.events.length=0
    if(game.mode!==old&&game.mode!=='fight'){
      settle()
      return true
    }
    return false
  }

  let last:number
  function loop(now:number){
    const dt=Math.min(.11,Math.max(0,(now-last)*.001))
    last=now
    if(hot()){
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
