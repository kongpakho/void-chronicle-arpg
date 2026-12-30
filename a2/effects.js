import {stroke} from './stroke.mjs'
import {contacts,paired} from './contact.mjs'
import * as T from 'three'
import {mesh,glow,turn} from '../src/three/echo/art.ts'
import {weaponFX} from '../src/three/echo/weaponFX.ts'
import {techniqueFX} from '../src/three/echo/techniqueFX.ts'
import {astralFX} from '../src/three/echo/astralFX.ts'
const v=()=>new T.Vector3()
const additive={blending:T.AdditiveBlending,depthWrite:false,transparent:true,side:T.DoubleSide}
function blade(scene,ghost=false){
  const samples=[],geo=new T.PlaneGeometry(1,1,13,1)
  const ribbon=mesh(scene,geo,new T.ShaderMaterial({...additive,
    uniforms:{tint:{value:new T.Color()},strength:{value:1}},
    vertexShader:`varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 q; uniform vec3 tint;uniform float strength;
      void main(){
        float edge=exp(-abs(q.y-.94)*73.);
        float wake=pow(q.y,6.)*(.41+.19*sin(80.*q.y+q.x*12.));
        gl_FragColor=vec4(tint*(wake+edge*2.4)+vec3(edge*.9),pow(1.-q.x,1.4)*strength);
      }`}))
  ribbon.frustumCulled=false;ribbon.renderOrder=5
  return (rig,f,color,s)=>{
    if(!f||f.warp)samples.length=0
    const phase=f&&stroke(f,ghost)
    const on=f&&phase.weight>.04&&phase.drive+phase.follow>.02
    if(on){
      const tip=v(),heel=v();rig.blade(tip,heel)
      if(samples.length&&samples[0][0].distanceToSquared(tip)>4)samples.length=0
      if(!samples.length||samples[0][0].distanceToSquared(tip)>.0001)samples.unshift([tip,heel.lerp(tip,.42)])
      if(samples.length>9)samples.pop()
    }else samples.splice(-2)
    ribbon.visible=samples.length>1&&s>0
    if(!ribbon.visible)return
    const pos=geo.attributes.position
    for(let i=0;i<14;i++)for(let j=0;j<2;j++){
      const p=samples[Math.min(i,samples.length-1)][j]
      pos.setXYZ(i+j*14,p.x,p.y,p.z)
    }
    pos.needsUpdate=true
    ribbon.material.uniforms.tint.value.set(color)
    ribbon.material.uniforms.strength.value=s*.82
  }
}
function warning(scene){
  let mark=null,prev
  return w=>{
    if(mark&&w!==prev){
      mark.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
      scene.remove(mark);mark=null
    }
    if(!w)return
    if(!mark){
      mark=new T.Group();scene.add(mark);prev=w
      const a=w.type==='circle'?Math.PI:Math.acos(.24),r=w.radius
      const path=new T.Shape()
      if(w.type==='line'){
        path.moveTo(-r,0);path.lineTo(r,0);path.lineTo(r,-w.reach);path.lineTo(-r,-w.reach)
      }else{
        if(w.type!=='circle')path.moveTo(0,0)
        path.absarc(0,0,r,-Math.PI/2-a,-Math.PI/2+a,false)
      }
      path.closePath()
      const fill=mesh(mark,new T.ShapeGeometry(path,56),new T.MeshBasicMaterial({transparent:true,color:0xea361a,depthWrite:false,side:T.DoubleSide}))
      fill.rotation.x=-Math.PI/2;fill.renderOrder=3
      const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(path.getPoints(64)),new T.LineBasicMaterial({color:0xff6742,transparent:true}))
      line.rotation.x=-Math.PI/2;line.renderOrder=4;mark.add(line)
      mark.position.set(w.x,.097,w.z);mark.rotation.y=w.yaw
    }
    mark.children[0].material.opacity=.14+.3*(1-w.time/w.full)
  }
}
export function effects(scene,halo,cast,cfg){
  const physical=blade(scene),memory=blade(scene,true),warn=warning(scene)
  const skills=new T.Group();skills.userData=scene.userData;scene.add(skills)
  const c=weaponFX(skills,halo),x=techniqueFX(skills,halo),r=astralFX(skills,halo)
  const light=new T.PointLight(0xffca7f,0,4.8)
  scene.add(light)
  const bursts=Array.from({length:9},(_,j)=>{
    const group=new T.Group();scene.add(group);group.visible=false
    const shine=glow(group,halo,0,0,0,2,0xffffff)
    const ring=mesh(group,new T.RingGeometry(.982,1,72),new T.MeshBasicMaterial(additive))
    ring.rotation.x=-Math.PI/2
    const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(72*6),3)
    geo.setAttribute('position',pos)
    const rays=new T.LineSegments(geo,new T.LineBasicMaterial({...additive}))
    rays.frustumCulled=false;group.add(rays)
    // A small, depth-tested star at the leading edge of the contact.
    const glints=[.46,2.05].map(angle=>{
      const star=glow(group,halo,0,0,0,1,0xffedc3,1)
      star.material.rotation=angle
      star.renderOrder=7
      return star
    })
    return {group,shine,ring,geo,pos,rays,j,glints}
  })
  const cuts=Array.from({length:6},()=>{
    const points=Array.from({length:32},()=>v())
    const line=new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial(additive))
    line.frustumCulled=false;scene.add(line);line.visible=false;return line
  })
  let idx=0,num=0
  function arc(p,end,color){
    if(!p)return
    for(let i=0;i<3;i++){
      const line=cuts[num++%cuts.length]
      line.visible=true;line.userData.age=0;line.material.color.set(color).multiplyScalar(2)
      const a=line.geometry.attributes.position
      for(let j=0;j<32;j++){
        const u=j/31,h=Math.sin(u*Math.PI)*(.24+i*.042)
        a.setXYZ(j,p.x+(end.x-p.x)*u+(end.z-p.z)*h,1.18+(end.y-1.18)*u+h,p.z+(end.z-p.z)*u-(end.x-p.x)*h)
      }
      a.needsUpdate=true
    }
  }
  const focus=v(),projected=v(),tip=v(),heel=v(),span=v()
  const water=Array.from({length:7},()=>{
    const group=new T.Group();scene.add(group);group.visible=false
    const rings=[0,1].map(()=>mesh(group,new T.RingGeometry(.986,1,56),
      new T.MeshBasicMaterial({...additive,color:0xc9e1ee})))
    for(const ring of rings)ring.rotation.x=-Math.PI/2
    const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(44*6),3)
    geo.setAttribute('position',pos)
    const spray=new T.LineSegments(geo,new T.LineBasicMaterial({...additive,color:0xe5edf3}))
    spray.frustumCulled=false;group.add(spray)
    return {group,rings,spray,pos,geo}
  })
  let wet=0,pulse=0,cold=false,age=0,previous='',echoAir=false
  function splash(p,size,ghost=false){
    if(cfg.reduce)return
    const item=water[wet++%water.length]
    item.group.position.set(p.x,.058,p.z);item.group.visible=true
    item.age=0;item.size=size
    item.spray.material.color.setHex(ghost?0x78ffdd:0xe4ecf0)
  }
  function rain(dt){
    for(const item of water){
      const {group,rings,spray,pos,geo,size}=item
      if(!group.visible)continue
      const t=item.age+=dt
      if(t>.55||cfg.reduce){group.visible=false;continue}
      for(let i=0;i<2;i++){
        const u=Math.max(0,t-.071*i)
        rings[i].visible=cfg.rings&&u>0
        rings[i].scale.setScalar(size*(.11+1.14*Math.sqrt(u)))
        rings[i].material.opacity=.37*(1-u/.55)**2
      }
      const n=scene.userData.echoLowPower?16:44
      geo.setDrawRange(0,n*2)
      spray.material.opacity=Math.max(0,1-t*2.1)
      for(let i=0;i<n;i++){
        const a=i*2.39996,velocity=1.2+i*17%31/16
        for(let j=0;j<2;j++){
          const u=Math.max(0,t-j*.015),h=u*(.77+i*19%27/12)-6.8*u*u
          const r=size*(.12+velocity*u)
          pos.setXYZ(2*i+j,Math.cos(a)*r,Math.max(0,h)*size,Math.sin(a)*r)
        }
      }
      pos.needsUpdate=true
    }
  }
  function nearest(rig,point){
    rig.blade(tip,heel)
    span.subVectors(tip,heel)
    const u=T.MathUtils.clamp(v().subVectors(point,heel).dot(span)/Math.max(.001,span.lengthSq()),.19,1)
    return tip.copy(heel).addScaledVector(span,u)
  }
  function cue(e){
    const pair=paired(e)
    if(!pair&&!['hit','damage','cast','stomp','rupture','counter','echoSkill','evade','drop'].includes(e.kind))return
    const p=e.contact??e,at=v().set(p.x,p.y??(e.kind==='damage'?1.04:.26),p.z)
    const cyan=e.ghost||e.kind==='echoSkill'||e.kind==='evade'
    if((pair||e.kind==='hit')&&e.contact&&(!e.ghost||cast.echo.root.visible)){
      const rig=e.ghost?cast.echo:cast.hero
      nearest(rig,at)
      if(at.distanceToSquared(tip)<1.35)at.lerp(tip,.78)
    }
    let joined=false
    if(e.kind==='pincer'&&cast.echo.root.visible){
      const a=v(),b=v()
      cast.hero.blade(a,heel);cast.echo.blade(b,heel)
      if(a.distanceToSquared(b)<.64&&a.distanceToSquared(at)<2.25){
        at.copy(a).lerp(b,.45)
        joined=true
      }
    }
    if(pair){
      if(e.origin)arc(e.origin,at,e.ghost?cfg.cyan:cfg.gold)
      if(e.partner&&cast.echo.root.visible){
        const other=e.ghost?cast.hero:cast.echo
        const point=joined?at:nearest(other,v().set(e.x,1.92,e.z)).clone()
        if(Math.hypot(point.x-e.x,point.z-e.z)<1.35){
          arc(e.partner,point,e.ghost?cfg.gold:cfg.cyan)
          if(!joined)burst(point,!cyan,1.08,e.angle+Math.PI,true)
        }
      }
    }
    const b=burst(at,cyan,pair?1.32:e.kind==='drop'||e.kind==='damage'?1.12:e.kind==='hit'?.81:.64,e.angle||0,pair)
    const color=cyan?cfg.cyan:cfg.gold
    const strength=pair?1:e.kind==='counter'||e.kind==='damage'?.78:e.kind==='hit'?.44:0
    if(strength>0&&strength>=pulse){
      focus.copy(at);age=0;pulse=strength;cold=!!cyan
      light.position.copy(at);light.color.set(color);light.intensity=cfg.reduce?0:4.4*b.strength
    }
  }
  function burst(point,cyan,strength,angle,pair){
    const b=bursts[idx++%bursts.length]
    b.age=0;b.group.visible=true;b.group.position.copy(point)
    b.strength=strength;b.angle=angle;b.pair=pair
    const color=cyan?cfg.cyan:cfg.gold
    b.shine.material.color.set(color).lerp(new T.Color(0xffffff),.45)
    for(const g of b.glints)g.material.color.copy(b.shine.material.color).multiplyScalar(3.6)
    b.rays.material.color.set(color).multiplyScalar(3.7)
    b.ring.material.color.set(color);b.ring.position.y=.081-point.y
    return b
  }
  const muted=new Map()
  function finish(){
    for(const [m,opacity] of muted)m.opacity=opacity
    muted.clear()
  }
  function camera(cam,hidden){
    const state=scene.userData
    state.clashPulse=0
    if(hidden)return
    // Fade overlapping glyphs on the actual hit. Keep the red danger zone intact.
    const fade=1-(cfg.reduce?.32:.98)*Math.min(1,pulse*1.63)
    if(fade<.998)skills.traverseVisible(o=>{
      const m=o.material
      if(!m?.transparent||muted.has(m))return
      muted.set(m,m.opacity);m.opacity*=fade
    })
    if(cfg.reduce||pulse<.006)return
    const kick=pulse*Math.sin(71*age)
    cam.translateX(kick*(cold?-.032:.032))
    cam.translateY(-kick*.024)
    cam.translateZ(-pulse*.103)
    cam.updateMatrixWorld()
    projected.copy(focus).project(cam)
    state.clashPulse=pulse*.53
    state.clashU=.5+projected.x*.5;state.clashV=.5+projected.y*.5;state.clashCold=cold
  }
  function draw(g,dt){
    age+=dt;pulse*=Math.exp(-dt*16)
    const boss=g.enemies[0]
    const slam=boss.pose==='strike'&&previous==='guard'
    if(slam){
      cast.boss.hammerHead(tip)
      splash(tip,1.48)
      burst(v().set(tip.x,.12,tip.z),false,1.14,boss.yaw,true)
      if(!g.events.some(e=>e.kind==='damage')){
        focus.copy(tip);focus.y=.19;pulse=.61;age=0;cold=false
      }
    }
    previous=boss.pose
    const air=g.echo&&cast.airborne()
    if(air&&!echoAir)splash(g.echo,.61,true)
    if(echoAir&&!air&&g.echo&&!g.echo.warp)splash(g.echo,.76,true)
    echoAir=!!air
    for(const e of g.events)c.cue(e)
    for(const e of contacts(g.events)){
      cue(e)
      if(paired(e)){
        splash(g.hero,.74)
        if(g.echo&&!air)splash(g.echo,.65,true)
      }else if(e.kind==='evade'||e.kind==='land')splash(e,.71)
    }
    rain(dt)
    physical(cast.hero,g.hero,cfg.gold,cfg.reduce?0:cfg.trail)
    memory(cast.echo,g.echo,cfg.cyan,cfg.reduce?0:cfg.trail)
    warn(g.enemies[0].warning)
    c.draw(g,dt,cfg.reduce,false,cast.hero);x.draw(g,cfg.reduce)
    r(g,cfg.reduce)
    light.intensity*=Math.exp(-dt*13)
    for(const line of cuts)if(line.visible){
      line.userData.age+=dt
      line.visible=line.userData.age<.19
      line.material.opacity=(1-line.userData.age/.19)*.59*(cfg.reduce?.35:cfg.trail)
    }
    for(const b of bursts)if(b.group.visible){
      const t=b.age+=dt,u=t/.54
      if(u>=1){b.group.visible=false;continue}
      b.shine.material.opacity=Math.exp(-t*13)*(cfg.reduce?.29:1)
      b.shine.scale.setScalar((.61+.72*Math.exp(-t*31))*b.strength)
      for(const star of b.glints){
        star.visible=!cfg.reduce&&t<.17
        star.scale.set(b.strength*(1.94-4*t),.089,1)
        star.material.opacity=Math.exp(-t*25)
      }
      b.ring.visible=cfg.rings&&!cfg.reduce
      b.ring.scale.setScalar(Math.sqrt(u)*1.63*b.strength)
      b.ring.material.opacity=(1-u)**2*.37
      const N=cfg.reduce?0:Math.min(72,Math.floor((b.pair?52:29)*cfg.sparks))
      b.geo.setDrawRange(0,N*2)
      b.rays.material.opacity=(1-u)**1.3
      for(let i=0;i<N;i++){
        const a=b.angle+Math.sin(i*2.39996+b.j)*1.5+(i%4===0?Math.PI:0),d=(.28+(i*13%31)/31)*b.strength
        for(let j=0;j<2;j++){
          const s=Math.max(0,t-j*.031),k=d*(1-Math.exp(-9*s))*1.36
          b.pos.setXYZ(i*2+j,Math.sin(a)*k,Math.max(.1-b.group.position.y,s*(i%11-5)-7*s*s),Math.cos(a)*k)
        }
      }
      b.pos.needsUpdate=true
    }
  }
  function reset(){
    finish();previous='';echoAir=false;age=pulse=wet=0
    for(const b of water)b.group.visible=false
    c.reset();x.reset();r({astral:null},false);warn(null)
    physical(null,null);memory(null,null);light.intensity=0;num=idx=0
    for(const b of bursts)b.group.visible=false
    for(const l of cuts)l.visible=false
  }
  return {draw,reset,camera,finish}
}
