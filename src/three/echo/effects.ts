import * as T from 'three'
import {basic,box,mesh,PI,turn} from './art'
import {drawRecording} from './recording'
import {pathMarks,resonanceMark,shockwave} from './pathMarks'
import {contactSparks} from './contactSparks'
import {weapons} from './weapons'
import {lastPulse} from './impact'
import {fallTilt,type Tumble} from './tumble'
import {guardArc,linkedCut} from './strikeRibbons'
import {chargedBlade,clearBladeContacts,noteBladeContact} from './bladeTrail'
import {clashEffects} from './clashEffects'
import {crosscut} from './clashCut'
import {curb,wallNormal} from './fragments'
import {STEP,type Duel,type Event,type Point,type Warning} from './combat'
import type {Court} from './courts'

// Work in world units for the whole paint pass. Clip after the full clear,
// so a change of arena can't leave stale marks around a column or a corner.
function clipFloor(c:CanvasRenderingContext2D,court:Court){
  const x=court.x+curb,z=court.z+curb
  const cut=court.cut?court.cut+curb*(2-Math.SQRT2):0
  c.save()
  c.beginPath()
  c.moveTo(-x+cut,-z);c.lineTo(x-cut,-z)
  c.lineTo(x,-z+cut);c.lineTo(x,z-cut)
  c.lineTo(x-cut,z);c.lineTo(-x+cut,z)
  c.lineTo(-x,z-cut);c.lineTo(-x,-z+cut)
  c.closePath()
  for(const b of court.blocks){
    c.moveTo(b.x+b.r,b.z)
    c.arc(b.x,b.z,b.r,0,turn)
  }
  c.clip('evenodd')
}

// The hit test also checks line of sight for circles and wide swings. The
// rays tangent to each column bound its safe shadow. Clip them separately
// so overlapping shadows can't reveal a second patch of red.
function clipCover(c:CanvasRenderingContext2D,w:Warning,court:Court){
  const span=(w.type==='arrow'||w.type==='line'?Math.hypot(w.reach,w.radius):w.radius)+.1
  for(const b of court.blocks){
    const x=b.x-w.x,z=b.z-w.z,d=Math.hypot(x,z)
    const tangent=Math.sqrt(Math.max(0,d*d-b.r*b.r))
    if(tangent>=span||!d)continue
    const a=Math.atan2(z,x),half=Math.asin(Math.min(1,b.r/d))
    c.beginPath()
    c.rect(-span,-span,span*2,span*2)
    c.moveTo(Math.cos(a-half)*tangent,Math.sin(a-half)*tangent)
    c.arc(0,0,span,a-half,a+half)
    c.lineTo(Math.cos(a+half)*tangent,Math.sin(a+half)*tangent)
    c.closePath()
    c.clip('evenodd')
  }
}

function telegraph(c:CanvasRenderingContext2D,w:Warning,court:Court|null){
  c.save();c.translate(w.x,w.z)
  if(court?.blocks.length)clipCover(c,w,court)
  c.rotate(-w.yaw)
  const {radius:r,type,reach}=w
  const progress=1-w.time/w.full
  c.fillStyle='rgba(247,38,12,.25)'
  c.beginPath()
  if(type==='arrow'||type==='line')c.rect(-r,0,r*2,reach)
  else if(type==='circle')c.arc(0,0,r,0,turn)
  else {c.moveTo(0,0);c.arc(0,0,r,.24,PI-.24);c.closePath()}
  c.fill()
  c.lineWidth=.088;c.strokeStyle='#510618ce';c.stroke()
  c.strokeStyle=progress>.76?'#ffdaa0':'#ff6442'
  c.lineWidth=.046;c.stroke();c.clip()
  c.fillStyle='rgba(255,98,30,'+(.16+progress*.25)+')'
  c.beginPath()
  if(type==='arrow'||type==='line')c.rect(-r,0,r*2,progress*reach)
  else c.arc(0,0,progress*r,0,turn)
  c.fill()
  c.restore()
}
function ring(c:CanvasRenderingContext2D,p:Point,r:number,color:string,width:number){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(p.x,p.z,r,0,turn);c.stroke()
}
function shadow(c:CanvasRenderingContext2D,p:Point,r:number,t?:Tumble){
  c.save()
  c.translate(p.x,p.z)
  if(t&&(t.phase==='air'||t.phase==='down'||t.phase==='rise')){
    const tilt=fallTilt(t)
    c.globalAlpha*=1/(1+1.35*t.height)
    c.rotate(tilt*Math.atan2(Math.cos(t.angle),Math.sin(t.angle)))
    c.scale(1+.57*tilt+.16*t.height,1+.14*t.height)
  }
  c.scale(1,.72)
  const gradient=c.createRadialGradient(0,0,0,0,0,r)
  gradient.addColorStop(0,'rgba(2,4,9,.98)');gradient.addColorStop(.44,'rgba(1,2,5,.6)')
  gradient.addColorStop(1,'rgba(0,1,4,0)');c.fillStyle=gradient;c.fillRect(-r,-r,r*2,r*2)
  c.restore()
}
function tint(e:Event){
  switch(e.kind){
    case 'hit':return e.blocked?0xb3d5ff:e.ghost?0x43ceff:e.tint??(e.weapon?weapons[e.weapon].color:0xffb34a)
    case 'block':return 0xb3d5ff
    case 'wall':case 'rupture':return 0xff9027
    case 'evade':case 'flashcut':return 0x51ddff
    case 'intercept':return 0xffc85d
    case 'rewind':case 'slow':case 'detonate':return 0xc184ff
    case 'counter':case 'echo':case 'swap':case 'sync':return 0x65efff
    case 'damage':case 'cast':case 'quake':case 'stomp':return 0xff5320
    default:return 0xffce63
  }
}
const sword=(e:Event)=>e.kind==='blade'||e.kind==='blue'||e.kind==='riposte'||e.kind==='twin'
const guard=(e:Event)=>e.kind==='counter'||e.kind==='block'
const teleport=(e:Event)=>e.kind==='swap'||e.kind==='rewind'
const radial=(e:Event)=>e.kind==='cleave'||e.kind==='detonate'
const paired=(e:Event)=>e.kind==='sync'||e.kind==='pincer'||e.kind==='execute'

function exchange(c:CanvasRenderingContext2D,e:Event,f:number){
  const rewind=e.kind==='rewind'
  const radius=1.07*(.38+.62*Math.sin(f*PI*.5))
  c.save()
  c.globalAlpha=1-f
  const from=e.origin!
  ring(c,from,radius,rewind?'#ddaaff':'#baffff',.039)
  ring(c,e,radius,rewind?'#f2ddff':'#c9ffff',.039)
  for(const sign of [-1,1]){
    const dx=e.x-from.x,dz=e.z-from.z
    c.strokeStyle=rewind?'#e1aeff':sign<0?'#8bf8ff':'#ffdeb0';c.lineWidth=.066*(1-f)+.015
    c.beginPath();c.moveTo(from.x,from.z)
    c.quadraticCurveTo((e.x+from.x)*.5+sign*dz*.23,(e.z+from.z)*.5-sign*dx*.23,e.x,e.z)
    c.stroke()
  }
  c.restore()
}

type Burst={ev:Event;age:number;life:number}
const scatter=Array.from({length:62},(_,i)=>({
  angle:i*2.4,x:Math.sin(i*2.4),z:Math.cos(i*2.4),radius:Math.sin(i),rise:2+Math.cos(i*33)*2,
}))
export const cleaveSeconds=.36
// Opposed sword sweeps skim the cleave radius. On a detonation the clock
// splits into two rising helices in the opposite direction.
function sweep(pos:T.BufferAttribute,e:Event,f:number,half:number){
  const gold=e.kind==='cleave'
  const r=e.value*(gold?.97:.92-.26*f)
  const yaw=half*PI+e.angle+(gold?-turn*T.MathUtils.smoothstep(f,0,1):1.5*PI*f)
  for(let i=0;i<=32;i++){
    const u=i/32,a=yaw+(gold?-.83:1.16)*PI*u
    const w=gold?.21*Math.sin(u*PI)**1.4*(1-f):(.02+.18*Math.sin(u*PI))*(1-f)
    const x=Math.sin(a),z=Math.cos(a)
    const y=gold?.85+z*.29:.16+f*(1.1+1.95*u)+u*.54
    pos.setXYZ(2*i,x*r,y,z*r)
    pos.setXYZ(2*i+1,x*(r-w),y+(gold?.4:1.3)*w,z*(r-w))
  }
  pos.needsUpdate=true
}

export function effects(scene:T.Scene){
  const motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=896
  // The entire overlay is read back for a texture upload on every combat tick.
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  ctx.setTransform(64,0,0,64,512,448)
  const map=new T.CanvasTexture(canvas)
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({map,depthWrite:false,transparent:true})
  const guide=mesh(scene,new T.PlaneGeometry(16,14),mat,0,.038,0)
  guide.rotation.x=-PI/2;guide.renderOrder=2
  const contacts=contactSparks(scene)
  const clash=clashEffects(scene)
  const bolt=box(scene,basic(0xff9a51),0,0,0,.053,.054,.76)
  const flash=new T.PointLight(0xffca60,0,5,1.4);scene.add(flash)
  const stars=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,
    blending:T.AdditiveBlending,depthWrite:false}),270)
  stars.frustumCulled=false;scene.add(stars)
  const spark=new T.Object3D(),color=new T.Color()
  const trails=Array.from({length:8},()=>{
    const path=new T.BufferGeometry()
    const pos=new T.BufferAttribute(new Float32Array(33*2*3),3).setUsage(T.DynamicDrawUsage)
    const faces=[]
    for(let i=0;i<64;i+=2)faces.push(i,i+1,i+2,i+1,i+3,i+2)
    path.setIndex(faces); path.setAttribute('position',pos)
    const m=new T.MeshBasicMaterial({side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false,transparent:true,forceSinglePass:true})
    const obj=mesh(scene,path,m);obj.frustumCulled=false
    return {obj,pos,m}
  })
  const bursts:Burst[]=[]
  let lastTick=-1,lastCursor=-1,lastPaint=-1
  let court:Court|null=null,width=16,depth=14
  function reset(){
    bursts.length=0;contacts.reset();clash.reset();clearBladeContacts(scene)
    for(const strip of trails)strip.obj.visible=false
    stars.count=0;flash.intensity=0;lastTick=lastPaint=lastCursor=-1
  }
  function add(ev:Event){
    // The wrist-driven ribbon already draws a miss. Only an actual impact
    // should light the armour or cast sparks, including on the third swing.
    if(sword(ev)||ev.kind==='bolt'||ev.kind==='weaponCut')return
    if(ev.kind==='wall')ev={...ev,angle:wallNormal(ev)}
    const impact=ev.kind==='rupture'||ev.kind==='wall'
    const covered=(impact||ev.kind==='hit'||guard(ev)||ev.kind==='shatter')&&clash.crossed(ev)
    // A blocked counter also emits chip damage at shield height. Keep its
    // ribbon attached to the visible cut, even when that damage lands later.
    if(!covered&&(crosscut(ev)||ev.kind==='hit'||ev.kind==='block'))noteBladeContact(scene,ev)
    const contact=!motion?.matches&&!covered&&contacts.add(impact?{...ev,kind:'shatter'}:ev)
    const custom=clash.add(ev)
    if(covered)return
    if(!custom&&ev.kind!=='hit'&&ev.kind!=='shatter'){
      const finale=ev.foe==='astron'&&(ev.kind==='execute'||ev.kind==='drop')
      const life=finale?1.55:guard(ev)?.37:ev.kind==='cleave'?cleaveSeconds:ev.kind==='execute'?.76:
        ev.kind==='sync'?.34:ev.kind==='pincer'?.48:ev.kind==='quake'?1:.57
      // A crowd of fading secondary spells must not starve a new execution
      // or parry of its two strips. Keep only a bounded set of active cues.
      if(bursts.length>=36)bursts.pop()
      bursts.unshift({ev,age:0,life})
    }
    if(motion?.matches)return
    const power=ev.kind==='intercept'?38:ev.kind==='flashcut'?32:
      ev.kind==='quake'?85:ev.kind==='execute'?47:ev.kind==='rupture'?48:ev.kind==='wall'?31:
      ev.kind==='evade'?12:radial(ev)?39:
      contact?6+(ev.force??.62)*23:teleport(ev)||ev.kind==='slow'?18:0
    // Repeated pulses illuminate the impact point, not the whole arena.
    const light=ev.kind==='hit'&&ev.weaponSkill?
      power*(!lastPulse(ev)?.29:ev.technique===3?.94:ev.chained?.82:.66):power
    if(!light||light<=flash.intensity)return
    flash.color.setHex(tint(ev));flash.intensity=light
    const p=ev.contact
    flash.position.set(p?.x??ev.x,(p?.y??1.09)+.19,(p?.z??ev.z)+.15)
  }
  function draw(game:Duel,dt:number,t:number,preview=-1){
    if(court!==game.court){
      court=game.court
      // Keep one resident texture, including on low power. The inverse
      // canvas and plane scales keep the ink aligned to the actors at any
      // distance. Leave a transparent texel beyond the rim for filtering.
      width=court?2*(court.x+curb+.04):16
      depth=court?2*(court.z+curb+.04):14
      guide.scale.set(width/16,depth/14,1)
      ctx.setTransform(canvas.width/width,0,0,canvas.height/depth,canvas.width/2,canvas.height/2)
      lastTick=-1
    }
    // The ready screen has fixed contact points and no active warnings.
    if(game.mode==='ready'&&lastTick===game.time)return
    // Always draw a new combat tick or seek position. Between simulation
    // updates only the animated ground marks need refreshing, at most 60 Hz.
    const reduced=!!motion?.matches,low=!!scene.userData.echoLowPower
    const stalled=dt>.034
    const budget=low?(stalled?48:108):stalled?128:270
    const warning=!!game.brand||game.enemies.some(e=>e.hp&&e.warning)
    const accent=warning?.62:1
    contacts.draw(dt,reduced,low||!!game.brand)
    const repaint=lastTick!==game.time||lastCursor!==preview||t-lastPaint>=STEP-.0005
    if(repaint){
      lastTick=game.time;lastCursor=preview;lastPaint=t
      ctx.clearRect(-width/2,-depth/2,width,depth)
      if(court)clipFloor(ctx,court)
      shadow(ctx,game.hero,.78)
      for(const e of game.enemies)if(e.hp)shadow(ctx,e,e.radius*1.67,e.tumble)
      pathMarks(ctx,game,reduced,preview)
      for(const e of game.enemies){
        if(!e.hp)continue
        if(e.stun>0)ring(ctx,e,e.radius+.04,'#8dfbff',.035)
      }
      if(game.hero.pose==='guard')ring(ctx,game.hero,.84,'#fff4c2',.046)
      drawRecording(ctx,game,t,preview)
    }
    bolt.visible=!!game.arrows.length
    if(bolt.visible){
      const a=game.arrows[0];bolt.position.set(a.x,.95,a.z);bolt.rotation.y=a.yaw
    }
    let index=0,trailIndex=0
    flash.intensity=reduced?0:flash.intensity*Math.exp(-dt*11)
    if(game.clash){
      const charge=chargedBlade(scene)
      if(charge&&!reduced&&game.hero.art==='charge'){
        const amount=game.hero.held??0
        const light=2+amount*8
        if(light>=flash.intensity){
          flash.position.lerpVectors(charge.heel,charge.tip,.48)
          flash.color.setHex(amount===1?0xffefac:0xff982d)
          flash.intensity=light
        }
      }
      const used=clash.draw(game,dt,t,repaint?ctx:null,trails,stars,reduced,low||stalled,warning)
      index=used.index;trailIndex=used.trailIndex
    }
    clearBladeContacts(scene)
    for(const b of bursts){
      const e=b.ev,f=b.age/b.life
      b.age+=dt
      if(e.kind==='land'){
        // Keep chips close to the floor. Never cover a new warning with a
        // second, competing telegraph, even when several enemies land at once.
        if(reduced)continue
        const power=e.force??.7
        if(repaint&&!warning){
          ctx.globalAlpha=.45*(1-f)**2
          ring(ctx,e,.22+power*f*(2-f)*1.26,'#d2e9ea',.022+.035*(1-f))
          ctx.globalAlpha=1
        }
        const n=stalled?3:low||warning?6:13
        color.setHex(game.wave===2?0xe8b580:0xc6deed)
        for(let i=0;i<n&&index<budget;i++){
          const p=scatter[i],a=f*(1.36+.32*p.radius)
          if(a>=1)continue
          const d=.31+a*(.72+.16*p.rise)*power
          const w=(1-a)*(.021+.007*p.radius)
          spark.position.set(e.x+p.x*d,.03+a*(1-a)*power*(.29+.23*p.rise),e.z+p.z*d)
          spark.rotation.set(a*5,p.angle,i+a)
          spark.scale.set(w*1.7,w,w)
          spark.updateMatrix();stars.setMatrixAt(index,spark.matrix);stars.setColorAt(index++,color)
        }
        continue
      }
      const area=radial(e),rewind=e.kind==='rewind'
      const link=paired(e),swapping=teleport(e),finale=e.kind==='execute'&&e.foe==='astron'
      color.setHex(tint(e))
      if(link||swapping){
        if(repaint){
          if(link)resonanceMark(ctx,e,f,reduced)
          else exchange(ctx,e,f)
        }
        for(const s of [-1,1]){
          if(reduced||trailIndex>=trails.length)break
          const {obj,pos,m}=trails[trailIndex++]
          const blue=link?!!e.ghost===(s>0):s<0
          const strand=rewind?(s<0?0xe6caff:0x9e55ff):blue?0x5defff:0xffbe55
          m.color.setHex(strand).multiplyScalar(2.37)
          m.opacity=finale?.89*(1-T.MathUtils.smoothstep(f,.34,.88)):accent*(1-f)*(1-f)
          obj.visible=true;obj.position.set(e.x,0,e.z)
          if(link){linkedCut(pos,e,f,s);continue}
          for(let i=0;i<=32;i++){
            const u=i/32,swell=Math.sin(u*PI)
            const w=(.025+.15*swell)*(1-f)
            const a=turn*(u+(rewind?-f:f)),offset=Math.cos(a)*.38*s*swell
            const x=(e.origin!.x-e.x)*u+Math.cos(e.angle)*offset
            const z=(e.origin!.z-e.z)*u-Math.sin(e.angle)*offset
            const y=.67+(.47+s*.38*Math.sin(a))*swell
            pos.setXYZ(i*2,x,y,z);pos.setXYZ(i*2+1,x,y+w,z)
          }
          pos.needsUpdate=true
        }
      }
      if(area){
        if(repaint&&!game.brand)shockwave(ctx,e,f,reduced)
        for(let half=0;half<2&&!reduced&&trailIndex<trails.length;half++){
          const {obj,pos,m}=trails[trailIndex++]
          obj.visible=true;obj.position.set(e.x,0,e.z)
          m.color.copy(color).multiplyScalar(2.24);m.opacity=.79*accent*(1-f)
          sweep(pos,e,f,half)
        }
      }
      if(guard(e)&&!reduced&&trailIndex<trails.length){
        const {obj,pos,m}=trails[trailIndex++]
        m.color.copy(color).multiplyScalar(2.31);m.opacity=.86*accent*(1-f)
        obj.visible=true;obj.position.set(e.x,0,e.z)
        guardArc(pos,e,f)
      }
      if(repaint&&e.kind==='quake'){
        ctx.globalAlpha=(1-f)*(game.brand?.21:.81)
        const r=(1-(1-f)**3)*7.8
        ring(ctx,e,r,'#ff7c2b',.14*(1-f)+.03)
        ring(ctx,e,r*.92,'#ffe1a1',.036)
        ctx.globalAlpha=1
      }else if(repaint&&['splash','echo','dash','stomp','counter','drop'].includes(e.kind)){
        ctx.globalAlpha=(1-f)*.74
        ring(ctx,e,(e.kind==='stomp'?e.value:1.06)*f+.09,e.kind==='stomp'?'#ffaf54':'#b3ecff',.029)
        ctx.globalAlpha=1
      }
      if(!reduced&&finale){
        // The gold and echo sides shear apart during the 1.7 s close-up.
        // Keep the spindles away from the face and fade before the camera exits.
        const count=stalled?14:low?21:42
        for(let i=0;i<count&&index<budget;i++){
          const s=i%2?1:-1,u=(i*.618034)%1
          const age=(f-u*.34)*1.65
          if(age<0||age>=1)continue
          const dx=2*((i*.37131)%1)-1
          const dy=s*dx
          const x=dx*(1.39+1.22*age)+Math.sin(i*3.6)*age*.91
          const y=(e.contact?.y??2.26)+.33+dy*1.31+.94*age-2.83*age*age
          if(y<.06)continue
          const z=.36+Math.cos(dx*1.38)*1.02+Math.sin(i)*age*.8
          spark.position.set(e.x+x,y,e.z+z)
          spark.rotation.set(.17*i,i,-s*.83+2.1*age)
          const w=(1-age)*(.009+.012*u)
          spark.scale.set(w,w*(3+3.9*u),w)
          color.setHex(i%5===4?0xfff4cf:s<0?0x4bdcff:0xffaa36).multiplyScalar(2.74)
          spark.updateMatrix();stars.setMatrixAt(index,spark.matrix);stars.setColorAt(index++,color)
        }
      }else if(!reduced&&e.kind==='slow'){
        // Twelve clock indices turn backwards around the caster.
        color.multiplyScalar(2.1)
        for(let i=0;i<12&&index<budget;i++){
          const a=i*turn/12-f*PI*.57,r=.91+f*(2-f)
          spark.position.set(e.x+Math.sin(a)*r,.32+f,e.z+Math.cos(a)*r)
          spark.rotation.set(PI*.32,a,0,'YXZ')
          spark.scale.set(.041*(1-f),(i%3?.15:.26)*(1-f),.041*(1-f))
          spark.updateMatrix();stars.setMatrixAt(index,spark.matrix);stars.setColorAt(index++,color)
        }
      }else if(!reduced&&e.kind!=='splash'&&!link&&!guard(e)){
        let count=e.kind==='quake'?62:area?32:e.kind==='drop'?9:16
        if(low||warning)count=Math.ceil(count/2)
        for(let i=0;i<count&&index<budget;i++){
          // Retain the original angles when temporarily shedding particles.
          if(stalled&&(swapping?i%4>=2:i%2))continue
          const p=scatter[i],a=area?turn*i/count:p.angle
          const d=area?e.value*(.44+.48*f+.1*p.radius):(e.kind==='quake'?4:1.78)*f*(1.35+p.radius)*.62
          const y=.81+f*p.rise-3.4*f*f
          const at=swapping&&i%2?e.origin!:e
          spark.position.set(at.x+(area?Math.sin(a):p.x)*d,y,at.z+(area?Math.cos(a):p.z)*d)
          spark.rotation.set(f,a,-i*f,'YXZ')
          spark.scale.set(.021*(1-f),.093*(1-f),.021*(1-f))
          spark.updateMatrix();stars.setMatrixAt(index,spark.matrix);stars.setColorAt(index++,color)
        }
      }
    }
    for(let i=trailIndex;i<trails.length;i++)trails[i].obj.visible=false
    stars.count=index
    if(index){
      // Only dirty the live prefix. Quiet frames do not upload a full pool.
      for(const attr of [stars.instanceMatrix,stars.instanceColor]){
        if(!attr)continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,index*attr.itemSize)
        attr.needsUpdate=true
      }
    }
    for(let i=bursts.length-1;i>=0;i--)if(bursts[i].age>=bursts[i].life)bursts.splice(i,1)
    if(repaint){
      // The danger fill and its dark rim stay above every friendly glyph.
      if(warning)for(const e of game.enemies)if(e.hp&&e.warning)telegraph(ctx,e.warning,court)
      if(court)ctx.restore()
      map.needsUpdate=true
    }
  }
  return {add,draw,reset}
}
