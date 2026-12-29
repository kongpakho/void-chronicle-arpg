import * as T from 'three'
import {ease,type Direction} from './direction'
import type {Duel} from './combat'
import type {Actor} from './knight'

// Choose the side of the orbit once, while the hammer is still held.
// Re-evaluating during the fall makes the camera flip when it hits the floor.
function closingAngle(g:Duel,d:Direction,head:T.Vector3){
  const boss=g.enemies[0],x=head.x-boss.x,z=head.z-boss.z
  const ideal=(Math.sign(Math.sin(d.bearing))||1)*.29
  let best=0,score=-Infinity
  for(let i=-10;i<=10;i++){
    const yaw=i*.098,dx=Math.sin(yaw),dz=Math.cos(yaw)
    // Leave room for a small arc. Never pass through a wall or piston.
    if(Math.abs(boss.x+dx*10.1)>(g.court?.x??6.65))continue
    const forward=x*dx+z*dz
    const clearance=forward<0?1:Math.min(1,Math.abs(x*dz-z*dx)/2.4)
    const angle=1.35*Math.cos(yaw-boss.yaw)-Math.abs(yaw-ideal)
    const value=clearance*7+angle
    if(value>score){best=yaw;score=value}
  }
  return best
}

// A single ground decal defines the exact danger radius. Its edge stays
// fixed while the fill catches up, including under time dilation.
export function forgeShot(scene:T.Scene){
  const material=new T.ShaderMaterial({
    uniforms:{count:{value:0},flash:{value:0}},
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:`
      varying vec2 v;
      void main(){
        v=2.*uv-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform float count,flash;
      float stripe(float x,float w){return 1.-smoothstep(w,w+.011,abs(x));}
      void main(){
        float r=length(v);
        if(r>1.)discard;
        float a=atan(v.y,v.x);
        float rim=stripe(r-.973,.021)+.68*stripe(r-.9,.005);
        float teeth=step(.73,cos(a*24.))*smoothstep(.787,.86,r)*step(r,.925);
        float crest=stripe(r-count,.013);
        float fill=1.-smoothstep(count-.025,count+.02,r);
        float runes=stripe(r-.67-.112*cos(a*6.),.009);
        float flare=(rim+teeth+crest+.48*runes);
        vec3 base=mix(vec3(.46,.003,.009),vec3(1.,.073,.002),fill);
        vec3 c=base+vec3(1.,.64,.21)*(flare+flash);
        gl_FragColor=vec4(c,min(1.,.36+.19*fill+flare+.5*flash));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mark=new T.Mesh(new T.PlaneGeometry(2,2),material)
  mark.rotation.x=-Math.PI/2;mark.visible=false;mark.renderOrder=8
  scene.add(mark)
  const point=new T.Vector3(),eye=new T.Vector3(),hammer=new T.Vector3()
  let angle=0,cut=false
  function draw(g:Duel,d:Direction,camera:T.PerspectiveCamera,aim:T.Vector3,preview:boolean,rig?:Actor){
    const b=g.brand
    mark.visible=!!b
    if(b){
      mark.position.set(b.x,.084,b.z);mark.scale.setScalar(b.radius)
      material.uniforms.count.value=1-b.time/b.full
      material.uniforms.flash.value=ease(.27,0,b.time)
    }
    if(!d.finishing)cut=false
    if(!d.enabled||g.wave!==2||preview||d.beat==='play')return 0
    const boss=g.enemies[0],u=d.fraction
    const portrait=camera.aspect<1.05
    let blend=0
    if(d.beat==='arrival'){
      // Start at hammer height on the face side and rise to the combat view.
      const orbit=-1.07+.82*ease(0,1,u)
      const radius=(portrait?11.1:7.25)+1.7*u
      point.set(boss.x,2.32+.32*ease(.06,.63,u),boss.z)
      eye.set(boss.x+Math.sin(orbit)*radius,1.66+2.7*u,boss.z+Math.cos(orbit)*radius)
      blend=1-ease(.54,1,u)
    }else if(d.beat==='phase'){
      // Keep the hero and the locked ground mark both in frame.
      const weight=portrait?.14:.36
      point.copy(aim).lerp(eye.set(boss.x,2.1,boss.z),weight)
      eye.copy(camera.position)
      eye.y+=1.55;eye.z+=.72;eye.x+=(d.phase===2?1:-1)*.68
      blend=ease(0,.19,u)*(1-ease(.23,.93,u))
    }else{
      point.set(d.center.x,1.94-1.32*ease(.26,.94,u),d.center.z)
      point.x+=(g.hero.x-d.center.x)*.17;point.z+=(g.hero.z-d.center.z)*.17
      if(!cut||u===0){
        angle=rig?.hammerHead?closingAngle(g,d,rig.hammerHead(hammer)):0
        cut=true
      }
      const depth=portrait?10.1:7.7
      const yaw=angle+(angle<0?-1:1)*.19*ease(.05,.71,u)
      const halfWidth=g.court?.x??6.66
      const x=T.MathUtils.clamp(point.x+Math.sin(yaw)*depth,-halfWidth,halfWidth)
      const z=Math.sqrt(Math.max(1,depth**2-(x-point.x)**2))
      eye.set(x,3.34+2.4*u,point.z+z)
      blend=ease(0,.115,u)*(1-ease(.68,1,u))
    }
    eye.z=Math.min(eye.z,g.court?g.court.z+10:13)
    camera.position.lerp(eye,blend)
    point.lerpVectors(aim,point,blend)
    camera.lookAt(point)
    return d.beat==='phase'||blend<=0?0:camera.position.distanceTo(point)/Math.max(.06,blend)
  }
  return {draw}
}
