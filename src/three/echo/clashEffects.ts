import * as T from 'three'
import {chargedBlade} from './bladeTrail'
import {clashCut,contactTrace,crosscut,split} from './clashCut'
import type {Duel,Event} from './combat'

type Strip={obj:T.Mesh;pos:T.BufferAttribute;m:T.MeshBasicMaterial}
type Mark={ev:Event;age:number;life:number;start?:number;groundOnly?:boolean}
type Canvas=CanvasRenderingContext2D
const tau=Math.PI*2
const charged=(e:Event)=>e.kind==='charged'
const finish=(e:Event)=>e.art==='verdict'
const sweep=(e:Event)=>e.art==='smash'&&e.combo===1
const broken=(e:Event)=>e.kind==='rupture'
const heavy=(e:Event)=>e.kind==='hit'&&!e.blocked&&(e.art==='smash'||finish(e)||e.art==='rush')
const iron=(e:Event)=>broken(e)||e.kind==='wall'

// Position the scorch at the contact, before the target is knocked away.
// The same branches grow from the origin over several frames. A wall sends
// its fractures back into the play area along the reflected direction.
function fracture(c:Canvas,e:Event,u:number,low:boolean,reduced:boolean,warning:boolean){
  const p=e.contact??e,wall=e.kind==='wall'
  const size=wall?1.34:broken(e)?2.23:finish(e)?1.94:1.28+.6*(e.held??0)
  const growth=reduced?1:1-Math.max(0,.9-u*5)**3
  const strength=(warning?.47:1)*(1-u*u)
  c.save();c.translate(p.x,p.z);c.rotate(-e.angle+(wall?Math.PI:0))
  const branches=low?5:9
  c.beginPath()
  for(let i=0;i<branches;i++){
    const a=(i%2?1:-1)*i*(wall?.17:.28),r=size*growth*(1-i*.067)
    const x=Math.sin(a),z=Math.cos(a)
    c.moveTo(0,0)
    for(let j=1;j<=6;j++){
      const k=j*r/6,wobble=Math.sin(j*3.74+i*1.19)*r*.063
      const xx=x*k+z*wobble,zz=z*k-x*wobble
      c.lineTo(xx,zz)
      if(j===4&&!low){
        c.lineTo(xx+z*r*.23,zz-x*r*.16)
        c.moveTo(xx,zz)
      }
    }
  }
  c.globalAlpha=strength;c.strokeStyle='#241019';c.lineWidth=.081;c.stroke()
  c.globalAlpha=strength*(1-u);c.strokeStyle=finish(e)?'#9dcdff':'#ff964b';c.lineWidth=.038;c.stroke()
  if(!low){
    c.strokeStyle='#fff9c7';c.lineWidth=.013;c.stroke()
  }
  c.restore()
}

function drawCharge(c:Canvas,g:Duel,warning:boolean){
  const h=g.hero,q=h.held??0
  c.save();c.translate(h.x,h.z);c.rotate(-h.yaw)
  c.globalAlpha=warning?.54:.9
  for(let side=0;side<2;side++){
    c.beginPath();c.arc(0,0,.77,.16,Math.PI-.16)
    c.strokeStyle='#241327';c.lineWidth=.11;c.stroke()
    c.beginPath();c.arc(0,0,.77,.16,.16+q*(Math.PI-.32))
    c.strokeStyle=q===1?'#fff6c0':'#ffb640';c.lineWidth=.056;c.stroke()
    c.rotate(Math.PI)
  }
  c.restore()
}

// Reuse the real slash buffers. Each effect is anchored to the same event as
// the damage, rather than drawing a generic arc at maximum weapon reach.
function strike(strip:Strip,e:Event,u:number,s:number,warning:boolean){
  const {obj,pos,m}=strip
  const evade=e.kind==='evade',rush=e.art==='rush',wall=e.kind==='wall'
  const p=evade?e.origin??e:e.contact??e
  const height=e.contact?.y??1.08
  const x=Math.sin(e.angle),z=Math.cos(e.angle)
  const step=evade||rush&&!iron(e)
  const shade=evade?0x81fffc:e.ghost?0x62cbff:finish(e)?0xc2a4ff:wall?0xff8942:0xffb23a
  m.color.setHex(s>0||step?shade:0xfff9cc).multiplyScalar(step?1.76:2.76)
  m.opacity=(warning?.49:.94)*(1-u)**1.36
  obj.visible=true;obj.position.set(p.x,0,p.z)
  for(let i=0;i<=32;i++){
    const a=i/32,bow=Math.sin(a*Math.PI)
    let px:number,py:number,pz:number
    let tilt=step||wall?1:0
    if(evade){
      // Catch the departing shoulders and follow the actual dodge, including
      // short rolls against walls. The two filaments pinch off at the start.
      const slide=a+(1-a)*u*.36
      const spread=s*bow*(.34+.19*u)
      px=(e.x-p.x)*slide+z*spread
      pz=(e.z-p.z)*slide-x*spread
      py=.39+bow*(.54+.29*s)
    }else if(step){
      const tail=(1-a)*(-1.48+u)
      px=x*tail+z*s*bow*.124;pz=z*tail-x*s*bow*.124
      py=height+bow*.123*s
    }else if(wall){
      const lateral=(a-.5)*1.89
      px=z*lateral-x*(.09+u*.67)
      pz=-x*lateral-z*(.09+u*.67)
      py=height+s*bow*(.31+.57*u)
    }else if(sweep(e)){
      const lateral=(a-.5)*2.13,depth=.34*bow-.29
      px=z*lateral+x*depth;pz=-x*lateral+z*depth
      py=height+s*bow*(.063+.14*u)
      tilt=1
    }else{
      // Compact impact slashes split to either side of the contact. The
      // longer vertical stroke belongs to the heavy descending blade.
      const span=1.04
      const along=(a-.5)*2*span
      const lean=s>0?.52:-.23
      tilt=lean
      px=along*lean+s*u*.54
      py=Math.max(.035,height+along-.24*u)
      pz=.06+bow*.19-along*.34
    }
    const w=bow*(step?.041:.079)*(1-u*.53)
    pos.setXYZ(i*2,px+w,py-w*tilt,pz)
    pos.setXYZ(i*2+1,px-w,py+w*tilt,pz+.4*w)
  }
  pos.needsUpdate=true
}

export function clashEffects(scene:T.Scene){
  const marks:Mark[]=[]
  const cuts=clashCut(scene)
  const spark=new T.Object3D(),color=new T.Color()
  function reset(){marks.length=0;cuts.flush()}
  function crossed(e:Event){
    return marks.some(({ev,start})=>start==null&&crosscut(ev)&&Math.hypot(e.x-ev.x,e.z-ev.z)<.25)
  }
  function add(e:Event){
    if(e.kind==='windup')return true
    const special=crosscut(e)
    if(!heavy(e)&&!iron(e)&&!charged(e)&&e.kind!=='evade'&&!special)return false
    // The contact and damage events follow the interception in the same
    // tick. Keep the fracture decal, but only one impact silhouette.
    const groundOnly=broken(e)&&crossed(e)
    if(heavy(e)&&crossed(e))return true
    const p=e.contact??e
    // The armour break replaces an ordinary slash on the same plate.
    if(heavy(e)||broken(e)){
      const i=marks.findIndex(m=>{
        const q=m.ev.contact??m.ev
        return m.age===0&&(heavy(m.ev)||broken(m.ev))&&Math.hypot(q.x-p.x,q.z-p.z)<.27
      })
      if(i>=0){
        if(!broken(e))return true
        marks.splice(i,1)
      }
    }
    const life=special?(e.kind==='flashcut'?.32:.38):
      charged(e)?.28:e.kind==='evade'?.34:broken(e)?.88:e.art==='rush'?.23:.67
    if(marks.length===8)marks.pop()
    marks.unshift({ev:e.kind==='evade'?{...e}:e,age:0,life,groundOnly})
    return true
  }
  function draw(g:Duel,dt:number,t:number,c:Canvas|null,strips:Strip[],stars:T.InstancedMesh,
    reduced:boolean,low:boolean,warning:boolean){
    let trailIndex=0,index=0
    const blade=chargedBlade(scene)
    if(g.hero.art==='charge'){
      if(c)drawCharge(c,g,warning)
      if(blade&&!reduced){
        const power=g.hero.held??0
        const n=low?7:16
        for(let i=0;i<n;i++){
          const phase=(i*.618+t*1.51)%1
          const angle=i*2.4+t*4,r=(1-phase)*(.18+.24*power)
          spark.position.lerpVectors(blade.heel,blade.tip,phase)
          spark.position.x+=Math.cos(angle)*r;spark.position.z+=Math.sin(angle)*r
          spark.rotation.set(0,angle,.17)
          const size=(.009+.017*power)*Math.sin(phase*Math.PI)
          spark.scale.set(size,size*3.2,size);spark.updateMatrix()
          color.setHex(power===1?0xfffaca:0xffac39).multiplyScalar(2.8)
          stars.setMatrixAt(index,spark.matrix);stars.setColorAt(index++,color)
        }
      }
    }
    let budget=low?1:3
    for(let i=0;i<marks.length;){
      const m=marks[i],e=m.ev,special=crosscut(e)
      m.start??=g.time
      const elapsed=Math.max(0,g.time-m.start)
      if(special)m.age=elapsed
      const f=Math.min(1,m.age/m.life)
      if((special||split(e))&&!m.groundOnly&&!reduced&&budget>0){
        const progress=special?f:elapsed/.285
        if(progress<1){
          cuts.draw(e,progress,low,warning)
          budget--
        }
      }
      if(c){
        if(special)contactTrace(c,e,f,warning)
        else if(charged(e)){
          c.save();c.globalAlpha=(1-f)*(warning?.46:.95)
          c.beginPath();c.arc(e.x,e.z,reduced?.96:.7+f*.67,0,tau)
          c.strokeStyle='#fff5ab';c.lineWidth=.066;c.stroke();c.restore()
        }else if(iron(e)||heavy(e)&&e.art!=='rush'&&!sweep(e))fracture(c,e,f,low,reduced,warning)
      }
      const life=e.kind==='evade'?.34:broken(e)?.36:.209
      if(!charged(e)&&!special&&!split(e)&&!m.groundOnly&&!reduced&&m.age<life){
        if(e.kind==='evade'&&g.hero.pose==='roll'&&!g.hero.warp){
          e.x=g.hero.x;e.z=g.hero.z
        }
        for(let s=1;s>=-1&&trailIndex<(low?2:4);s-=2){
          strike(strips[trailIndex++],e,m.age/life,s,warning)
        }
      }
      if(!special)m.age+=dt
      if(m.age>=m.life)marks.splice(i,1)
      else i++
    }
    cuts.flush()
    return {trailIndex,index}
  }
  return {draw,add,reset,crossed}
}
