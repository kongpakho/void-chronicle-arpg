import {hero,echo,boss} from './keyframes.mjs'

// Shape-preserving cubic interpolation. A held value or reversal is a stop.
// Uneven frame spacing must not make the wrist overshoot a planted key.
function tangent(a,b,c,k){
  const l=(b[k]-a[k])/(b[0]-a[0]),r=(c[k]-b[k])/(c[0]-b[0])
  if(l*r<=0)return 0
  const p=2*c[0]-b[0]-a[0],q=b[0]+c[0]-2*a[0]
  return (p+q)/(p/l+q/r)
}
export function sampleKeys(rows,time,out=[]){
  const last=rows.length-1
  let i=0
  while(i<last-1&&rows[i+1][0]<time)i++
  const a=rows[i],b=rows[i+1],span=b[0]-a[0]
  const u=Math.max(0,Math.min(1,(time-a[0])/span))
  const s=u*u*(3-2*u)
  out[0]=a[0]+span*u
  for(let k=1;k<a.length;k++){
    const enter=i?tangent(rows[i-1],a,b,k):0
    const leave=i+1<last?tangent(a,b,rows[i+2],k):0
    out[k]=a[k]+(b[k]-a[k])*s+span*u*(1-u)*((1-u)*enter-u*leave)
  }
  return out
}

export function bladeClip(f,ghost=false){
  const bank=ghost?echo:hero
  if(f.pose==='guard')return bank.guard
  if(f.pose==='cast'){
    if(f.invocation)return bank.wheel
    if(f.technique===3)return bank.corona
    return f.technique===0?bank.dawn:bank.cleave
  }
  if(f.pose!=='swing')return null
  if(f.art==='charge')return bank.charge
  if(f.art==='rush'&&f.empowered)return bank.flashcut
  if(f.art==='quick'&&f.combo===0&&f.contactAt!=null&&f.contactAt<5/60)return bank.intercept
  if(f.art==='smash')return f.combo===1?bank.backswing:bank.smash
  if(f.art==='verdict'||f.art==='rush')return bank[f.art]
  return f.combo===0?bank.cut:f.combo===1?bank.return:bank.finish
}

// Fast parries, shortened charges and the second heavy branch all keep
// the authored contact key, even when the controller retimes the stroke.
export function bladeFrame(f,clip){
  if(f.art==='charge')return Math.min(1,f.held??0)*clip.end
  if(!f.duration)return 0
  if(f.pose==='guard')return f.age/f.duration*clip.end
  const hit=f.contactAt??clip.contact/60
  if(f.age<hit)return f.age/hit*clip.contact
  return clip.contact+(f.age-hit)/Math.max(.00001,f.duration-hit)*(clip.end-clip.contact)
}
export function hammerClip(w){
  if(w.type==='arc')return w.full>.85?boss.sweep:boss.hook
  if(w.type==='line')return boss.pursuit
  return w.full<.75?boss.punish:w.full<.9?boss.finale:boss.quake
}
export function hammerFrame(f,w,clip){
  return w?(1-w.time/w.full)*clip.contact:
    clip.contact+f.age/Math.max(.001,f.duration)*(clip.end-clip.contact)
}
