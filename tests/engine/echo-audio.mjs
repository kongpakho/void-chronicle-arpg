import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {BattleAudio} from '../../src/three/echo/audio.ts'
import {cuts} from '../../src/three/echo/battleMix.ts'
import {Duel,enemy,frame,emptyInput,STEP} from '../../src/three/echo/combat.ts'
import {Clash} from '../../src/three/echo/clash.ts'

// Model the graph and its scheduling, not the audio device or its DSP.
const bytes=await readFile(new URL('../../public/echo/arsenal.mp3',import.meta.url))
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const cue=(kind,extra={})=>({kind,x:0,z:0,angle:0,value:0,...extra})
function parameter(){
  return {
    value:0,points:[],
    setValueAtTime(v,t){this.points.push([v,t])},
    linearRampToValueAtTime(v,t){this.points.push([v,t])},
    cancelScheduledValues(){this.points=[]},
    setTargetAtTime(v){this.value=v},
  }
}
function node(fields={}){
  return {...fields,connect(next){return this.next=next},disconnect(){this.disconnected=true}}
}
let ctx
class Device{
  currentTime=0
  state='running'
  sampleRate=48000
  destination={}
  sources=[]
  get live(){return this.sources.filter(s=>!s.disconnected)}
  constructor(){ctx=this}
  createGain(){return node({gain:parameter()})}
  createStereoPanner(){return node({pan:parameter()})}
  createBiquadFilter(){return node({frequency:parameter(),Q:parameter()})}
  createWaveShaper(){return this.peaks=node()}
  createDynamicsCompressor(){return node({threshold:{},knee:{},ratio:{},attack:{},release:{}})}
  async decodeAudioData(data){
    assert.deepEqual(Buffer.from(data),bytes)
    return {duration:6}
  }
  createBufferSource(){
    const source=node({playbackRate:parameter(),stop(){this.stopped=true}})
    source.start=(start,offset,span)=>{
      const level=source.next.gain?source.next:source.next.next
      this.sources.push(Object.assign(source,{start,offset,span,rate:source.playbackRate.value,
        envelope:level.gain.points,pan:level.next.pan.value}))
    }
    return source
  }
}

const originalFetch=globalThis.fetch
globalThis.fetch=async path=>{
  assert.equal(path,'./echo/arsenal.mp3')
  return {ok:true,arrayBuffer:async()=>Uint8Array.from(bytes).buffer}
}
globalThis.window={AudioContext:Device}
try{
  const audio=new BattleAudio()
  audio.setVolume(.58)
  audio.play(cue('arrival'))
  assert.equal(ctx,undefined)
  audio.wake()
  await flush()
  assert.equal(ctx.live.length,3)
  assert.equal(ctx.peaks.next.gain.value,.58)
  assert(ctx.peaks.curve.every(v=>Math.abs(v)<1))
  const take=(...events)=>{
    audio.silence()
    assert.equal(ctx.live.length,0)
    events.forEach(ev=>audio.play(ev,1))
    return ctx.live
  }

  // Exercise the actual sword events, including the paired shield+chip event.
  const g=new Duel()
  g.enemies=[]
  const swings=[0,1,2].map(combo=>{
    g.slash({...frame(1,0),combo},false)
    return take(g.events.pop())
  })
  assert.deepEqual(swings.map(s=>s.length),[1,2,3])
  assert(swings[0][0].rate>swings[1][0].rate&&swings[1][0].rate>swings[2][0].rate)
  assert(swings[2].some(s=>s.next.type==='lowpass'))
  g.enemies=[enemy('warden',0,0)]
  g.slash(frame(0,1,Math.PI),false)
  assert.deepEqual(g.events.map(e=>e.kind),['blade','block','hit'])
  assert.equal(take(...g.events).length,2)
  assert.equal(take(cue('counter'),cue('hit')).length,3)

  const weak=take(cue('hit',{force:.1}))[0]
  const strong=take(cue('hit',{force:1,x:-5,contact:{x:3,z:1,y:1}}))[0]
  assert(strong.envelope[1][0]>weak.envelope[1][0]&&strong.rate<weak.rate)
  assert(strong.pan>0)
  const chorus=[cue('twin',{x:8}),cue('blue',{x:-9}),cue('blade',{x:1})]
  for(const order of [chorus,[...chorus].reverse()]){
    const blades=take(...order).filter(s=>s.offset===cuts.blade[0]).sort((a,b)=>a.start-b.start)
    assert.deepEqual(blades.map(s=>Math.sign(s.pan)),[0,-1,1])
    assert(blades.every(s=>Math.abs(s.pan)<=.86))
  }
  assert.equal(take(cue('drop',{foe:'hound'})).length,0)
  assert.equal(take(cue('drop',{foe:'astron'})).length,3)
  assert.equal(take(cue('quake',{value:2})).length,2)
  assert.equal(take(cue('quake',{value:3})).length,4)

  // In the stance trial the blade marker alone never confirms a hit.
  const offsets=voices=>voices.map(v=>v.offset)
  const sampleNames=(...names)=>names.map(name=>cuts[name][0])
  for(const art of ['quick','rush','smash','verdict']){
    const cut={art,combo:2,held:1,force:1}
    const miss=take(cue('windup',cut),cue('blade',cut))
    assert.deepEqual(offsets(miss),sampleNames('air','sweep'))
    assert(miss.every(s=>s.next.type==='highpass'))
    const contact=take(cue('hit',cut))
    assert.deepEqual(offsets(contact).slice(0,2),sampleNames('bite','body'))
    assert.equal(contact[0].start,ctx.currentTime)
    assert(contact[0].envelope[1][1]-contact[0].start<.002)
    assert(contact[1].next.type==='lowpass')
    const blocked={...cut,blocked:true}
    const shield=art==='smash'?sampleNames('rim','thump','shard'):sampleNames('rim','shard')
    assert.deepEqual(offsets(take(cue('block',blocked),cue('hit',blocked))),shield)
  }
  const smash=held=>take(cue('hit',{art:'smash',held,force:1}))
  const tap=smash(0),full=smash(1)
  assert.deepEqual(offsets(full),sampleNames('bite','body','weight'))
  assert(full[2].rate<tap[2].rate&&full[2].envelope[1][0]>tap[2].envelope[1][0])
  assert.equal(smash(8)[2].rate,full[2].rate)
  const finish=take(cue('hit',{art:'verdict'}))
  assert.deepEqual(offsets(finish),sampleNames('bite','body','weight','steel'))
  assert(finish[2].start>full[2].start&&finish[3].start>finish[2].start)
  assert.deepEqual(offsets(take(cue('charged'))),sampleNames('glint','bite'))
  assert.deepEqual(offsets(take(cue('evade'),cue('slow'))),sampleNames('sweep','shift'))
  assert.deepEqual(offsets(take(cue('riposte',{art:'quick'}))),sampleNames('sweep'))
  const fracture=take(cue('rupture'),cue('rupture'))
  assert.deepEqual(offsets(fracture),sampleNames('shard','bite','steel'))
  assert(fracture[0].start>=ctx.currentTime+.02)
  const wall=take(cue('wall',{x:-4}))
  assert.deepEqual(offsets(wall),sampleNames('weight','rubble','rubble'))
  assert(wall.every(s=>s.pan<0&&s.next.type==='lowpass'))
  assert(wall[2].envelope[1][0]<wall[1].envelope[1][0])
  // Extra damage from spells can coincide with a sword strike. A group
  // hit may not trigger the heavy stack once per foe.
  const crush=cue('hit',{art:'smash',held:1})
  assert.deepEqual(offsets(take(cue('hit'),crush,crush)),sampleNames('impact','bite','body','weight'))
  assert.deepEqual(offsets(take(cue('hit',{art:'quick',ghost:true}))),sampleNames('impact'))

  // A special contact owns this tick's blade, hit and fracture sounds.
  // The world, HUD and replay still need the original immutable events.
  const frameMix=(...events)=>{
    audio.silence()
    audio.playFrame(Object.freeze(events.map(e=>Object.freeze(e))),1)
    return ctx.live
  }
  const lock=cue('intercept',{art:'quick',x:1})
  const flash=cue('flashcut',{art:'rush',empowered:true,x:1,angle:Math.PI/2})
  const lockSounds=sampleNames('cross','brace','recoil')
  const flashSounds=sampleNames('frost','bite','pierce','sweep')
  const blades=frameMix(lock)
  assert.deepEqual(offsets(blades),lockSounds)
  assert.equal(blades[0].next.type,'highpass')
  assert.equal(blades[1].next.type,'lowpass')
  const release=Math.max(...blades.slice(0,2).map(s=>s.envelope.at(-1)[1]))
  assert(blades[2].start-release>=.025,'leave space before the metal rebound')
  const slash=frameMix(flash)
  assert.deepEqual(offsets(slash),flashSounds)
  assert.deepEqual(slash.map(s=>Math.sign(s.pan)),[-1,0,0,1])
  assert(slash.at(-1).start-slash[0].start<.06)
  for(const [special,expected] of [[lock,lockSounds],[flash,flashSounds]]){
    const row=[cue('windup'),cue(special===lock?'riposte':'blade',{art:special.art}),
      cue('hit',{art:special.art}),special,cue('rupture'),cue('rupture')]
    for(const order of [row,[...row].reverse()]){
      assert.deepEqual(offsets(frameMix(...order)),[...expected,cuts.shard[0]])
    }
  }
  assert.deepEqual(offsets(frameMix(lock,flash,lock)),lockSounds)
  assert.deepEqual(offsets(frameMix(flash,cue('hit',{ghost:true}))),[...flashSounds,cuts.impact[0]])
  assert.deepEqual(offsets(frameMix(flash,cue('block'),cue('hit',{blocked:true}))),sampleNames('frost','rim','shard'))
  assert.deepEqual(offsets(frameMix(cue('blade',{art:'rush',empowered:true}))),sampleNames('sweep'))
  assert.deepEqual(offsets(frameMix(crush)),offsets(full))

  // Time one tap or roll against the first incoming strike. Only a
  // confirmed countercut can play the cold pass, even with an early tap.
  for(const dodge of [false,true]){
    audio.silence()
    const run=new Clash()
    let responded=false,followed=false,heardLock=false,heardFlash=false
    for(let i=0;i<180&&!heardFlash;i++){
      const k=emptyInput(),wind=run.enemies[0].warning
      if(i===0)k.x=1
      if(!responded&&wind&&wind.time<.085){
        k.dash=dodge;k.tap=!dodge
        responded=true
      }else if(!followed&&run.flashTime>0&&run.flashTime<.69){
        k.tap=true;followed=true
      }
      run.step(k)
      ctx.currentTime+=STEP
      const first=ctx.sources.length
      audio.playFrame(run.events,run.hero.x)
      const sounds=offsets(ctx.sources.slice(first))
      if(run.events.some(e=>e.kind==='intercept')){
        assert(sounds.includes(cuts.cross[0])&&!sounds.includes(cuts.body[0]))
        heardLock=true
      }
      if(run.events.some(e=>e.kind==='flashcut')){
        assert(sounds.includes(cuts.frost[0])&&!sounds.includes(cuts.body[0]))
        assert.equal(sounds.includes(cuts.pierce[0]),!run.events.some(e=>e.kind==='block'))
        heardFlash=true
      }
      run.events.length=0
    }
    assert.equal(heardLock,!dodge)
    assert(heardFlash)
  }

  // Hold until the ready cue, release into the opening shield, then chase.
  // Route the real event order through the mixer without clearing its gates.
  audio.silence()
  const duel=new Clash(),heard=[]
  let charged=false
  for(let i=0;i<150&&!duel.verdicts;i++){
    ctx.currentTime+=STEP
    duel.step({...emptyInput(),heavy:!charged||duel.punish})
    for(const event of duel.events){
      const first=ctx.sources.length
      audio.play(event,duel.hero.x)
      const sounds=offsets(ctx.sources.slice(first))
      if(event.kind==='charged'){charged=true;assert(sounds.includes(cuts.glint[0]))}
      if(event.kind==='block')assert(sounds.includes(cuts.thump[0]))
      if(event.kind==='hit'&&event.blocked)assert.equal(sounds.length,0)
      if(event.kind==='hit'&&event.art==='verdict')assert(sounds.includes(cuts.weight[0]))
      if(sounds.length)heard.push(event.kind)
    }
    duel.events.length=0
  }
  assert.equal(duel.verdicts,1)
  for(const kind of ['charged','windup','blade','block','rupture','hit'])assert(heard.includes(kind),kind)

  take(...Array(100).fill(cue('hit')))
  assert.equal(ctx.live.length,1)
  ctx.currentTime+=.08
  audio.play(cue('hit'))
  assert.equal(ctx.live.length,2)
  for(let i=0;i<30;i++){
    ctx.currentTime+=.08
    for(const kind of ['blade','blue','twin','sync','shatter'])audio.play(cue(kind,{combo:2}))
    assert(ctx.live.length<=20)
  }
  const crowded=ctx.sources.length
  audio.play(crush)
  assert.equal(ctx.sources.length,crowded+3,'heavy contact must cut through a crowded mix')
  assert.equal(ctx.live.length,20)
  const total=ctx.sources.length
  audio.play(cue('drop',{foe:'astron'}))
  assert.equal(ctx.live.length,20)
  assert.equal(ctx.sources.length,total+3,'boss collapse takes priority over repeated slashes')
  ctx.live[0].onended()
  assert.equal(ctx.live.length,19)
  for(const s of ctx.sources){
    assert(s.offset>=0&&s.span>0&&s.offset+s.span<=s.buffer.duration)
    assert.equal(s.envelope[0][0],0)
    assert.equal(s.envelope.at(-1)[0],0)
    assert(Math.abs(s.envelope.at(-1)[1]-s.start-s.span/s.rate)<1e-8)
  }
  audio.toggle()
  assert(!audio.on&&ctx.live.length===0)
  assert(ctx.sources.every(s=>s.disconnected&&s.next.disconnected))
  audio.play(cue('blade'))
  assert.equal(ctx.live.length,0)
  audio.toggle()
  assert(audio.on&&ctx.live.length===1)
  audio.setVolume(-1)
  audio.play(cue('blade'))
  assert(audio.on&&ctx.live.length===0)
  audio.setVolume(2)
  assert.equal(ctx.peaks.next.gain.value,1)
  audio.play(cue('blade'))
  assert.equal(ctx.live.length,1)
  const old=ctx
  old.state='closed'
  audio.play(cue('arrival'))
  audio.wake()
  await flush()
  assert.equal(old.live.length,0)
  assert.equal(ctx.live.length,3)
  audio.silence()

  const late=new BattleAudio()
  late.wake()
  late.play(cue('arrival'))
  late.silence()
  await flush()
  assert.equal(ctx.live.length,0,'a paused introduction must not play after decoding')
  const skipped=new BattleAudio()
  skipped.play(cue('arrival'))
  skipped.endIntro()
  skipped.wake()
  await flush()
  assert.equal(ctx.live.length,0,'an expired introduction must not play over the first attack')
  window.AudioContext=class{constructor(){throw new Error('no device')}}
  const blocked=new BattleAudio()
  blocked.wake()
  blocked.play(cue('arrival'))
  window.AudioContext=class extends Device{
    state='suspended'
    async resume(){throw new Error('permission denied')}
    async decodeAudioData(){throw new Error('bad device')}
  }
  blocked.wake()
  await flush()
  assert.equal(ctx.live.length,0)
  blocked.silence()
}finally{
  globalThis.fetch=originalFetch
  delete globalThis.window
}
console.log('Echo audio: intercept and flashcut frames, trial whiff, break, chase, wall, sword layers, shield, panning, boss events, envelopes, voice cap, mute and device failure passed')
