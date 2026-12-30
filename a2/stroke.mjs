import {bladeClip,bladeFrame,sampleKeys} from './sample.mjs'

export function smooth(x,a,b){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

export function stroke(f,echo=false){
  const cast=f.pose==='cast'
  const clip=bladeClip(f,echo)
  if(!clip||!f.duration||f.pose==='guard'||f.art==='charge')
    return {weight:0,drive:0,wind:0,follow:0,arc:0,cast:false,heavy:false}
  const tick=bladeFrame(f,clip)
  const key=sampleKeys(clip.rows,tick)
  // Leave a short dark gap as the sword reverses between corona strikes.
  const hit=cast&&f.technique===3&&!f.invocation ?
    (tick<18?12:tick<30?24:36) : clip.contact
  const end=Math.min(clip.end,hit+6)
  const wind=Math.sin(Math.PI*smooth(tick,hit-6,hit))
  const drive=smooth(tick,Math.max(0,hit-5),hit)*(1-smooth(tick,hit,end))
  const follow=smooth(tick,hit,hit+2)*(1-smooth(tick,hit+2,end))
  const heavy=f.combo===2&&!cast||f.art==='smash'
  return {weight:key[1]/100,wind,drive,arc:key[9]*Math.PI/180,follow,heavy,cast}
}
