// Encode the clean, fixed-step A2 canvas render with its own in-game cue bank.
// Input is a concatenation of the 900 JPEGs from renderBell(0,2,...,1798).
import {execFileSync} from 'node:child_process'
import {mkdirSync} from 'node:fs'
import {at,encounter,choreography} from '../a2/encounter.mjs'
import {mixEvent,cuts} from '../src/three/echo/battleMix.ts'
import assert from 'node:assert/strict'
const src=process.argv[2]
assert(src,'node scripts/a2-film.mjs path-to-frames.mjpg')
const hz=48000
const raw=execFileSync('ffmpeg',['-loglevel','error','-i','public/echo/arsenal.mp3','-ac','1','-ar',String(hz),'-f','f32le','pipe:1'],{maxBuffer:8<<20})
const samples=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
const audio=new Float32Array(hz*30*2)
let seed=258
function noise(){seed=seed*16807%2147483647;return seed/2147483647-.5}
// High-frequency patter, distant gusts and sparse drips along the stone.
let mist=0,previous=0
for(let i=0;i<hz*30;i++){
  const v=noise()
  mist=.992*mist+.008*v
  const air=(v-previous)*.006+mist*.16
  previous=v
  for(let c=0;c<2;c++)audio[i*2+c]=air+.01*noise()
}
for(let i=0;i<8200;i++){
  const from=Math.floor((audio.length/2-950)*(.5+noise())),c=i%2
  for(let n=0;n<950;n++)audio[(from+n)*2+c]+=.04*noise()*Math.exp(-n/115)
}
const g=encounter()
let n=0,t=0
function layer(id,gain,rate,delay=0,lp=0,x=0){
  const [s,d]=cuts[id],len=Math.floor(hz*d/rate),offset=Math.round(hz*(t+delay))
  const pan=Math.max(-.75,Math.min(.75,x*.12))
  let sample=0
  for(let k=0;k<len&&k+offset<30*hz;k++){
    const pos=s*hz+k*rate,j=Math.floor(pos),f=pos-j
    const next=(samples[j]||0)*(1-f)+(samples[j+1]||0)*f
    sample+=(next-sample)*(lp?1-Math.exp(-Math.PI*2*lp/hz):1)
    const y=sample*gain*Math.min(1,k/90,(len-k)/(len*.38))
    const i=2*(k+offset);audio[i]+=y*(1-pan);audio[i+1]+=y*(1+pan)
  }
}
for(let f=0;f<1800;f++){
  t=f/60
  while(n<at(f)){
    g.events.length=0;g.step(choreography(g,n++))
    for(const e of g.events)mixEvent(e,(id,gain,rate,delay,lp,x)=>layer(id,gain,rate,delay,lp,x??e.x))
  }
}
assert(g.pincers>0&&g.enemies[0].hp===0)
for(let i=0;i<audio.length;i++)audio[i]=Math.tanh(audio[i]*1.62)*Math.min(1,i/24000,(audio.length-i)/63000)*.91
mkdirSync('outputs/a2',{recursive:true})
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','mjpeg','-framerate','30','-i',src,
  '-f','f32le','-ar',String(hz),'-ac','2','-i','pipe:0','-c:v','libx264','-preset','fast','-crf','21','-pix_fmt','yuv420p',
  '-c:a','aac','-b:a','192k','-movflags','+faststart','-t','30','outputs/a2/Fourth-Bell.mp4'],{input:Buffer.from(audio.buffer)})
console.log('Fourth-Bell.mp4',g.syncs,'syncs',g.pincers,'pincers')
