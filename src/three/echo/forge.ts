import * as T from 'three'
import {Art,basic,batch,box,glow,mesh,metal,panel,PI,round,turn} from './art'
import {chain} from './clockwork'
import {forgeWorks} from './forgeWorks'
import {forgePress} from './forgePress'
import {CourtScenery} from './courtScenery'
import type {Court} from './courts'

// The furnace is behind the walkable floor. A pair of sliding refractory
// doors reveals the same moving bed of coals through a fixed iron grille.
function firebox(art:Art){
  const uniforms={t:{value:0},heat:{value:0},rock:{value:art.textures.rock.normalMap}}
  const flame=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D rock;
      uniform float t,heat;
      void main(){
        vec2 uv=v*vec2(1.02,.71);
        float field=texture2D(rock,uv+vec2(.03*t,-.13*t)).r-.5;
        float noise=texture2D(rock,uv*2.8+vec2(-.12*field,.35*field-.29*t)).g-.5;
        // Keep a dark rim where the lining meets the firebricks. The lower
        // bed burns orange before the upper jets open in the final phase.
        float rim=smoothstep(.0,.16,min(v.x,1.-v.x));
        float jets=smoothstep(.46,.98,heat)*smoothstep(.4,.83,v.y);
        float fire=clamp(.60+.21*heat-.81*v.y+field*.76+noise*.43+.37*jets,.0,1.);
        vec3 coal=vec3(.29,.012,.002);
        vec3 ember=vec3(2.75,.19,.007);
        vec3 blaze=vec3(5.4,2.25,.36);
        vec3 c=mix(coal,ember,smoothstep(.08,.39,fire));
        c=mix(c,blaze,smoothstep(.47,.91,fire));
        gl_FragColor=vec4(c*(.39+.48*rim),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  return {flame,uniforms}
}

export function forgeGate(scene:T.Scene,art:Art,halo:T.Texture){
  const shell=new T.Group(),frame=new T.Group(),layout=new CourtScenery()
  const root=layout.bay(shell,0,-1)
  scene.add(shell);root.add(frame)
  shell.name='Foundry gate';shell.visible=false
  const brick=art.surface('brick',0x844632,.18,.91,4,2)
  const iron=art.surface('steel',0x354153,.61,.68)
  const soot=art.surface('rock',0x463c46,.26,.87)
  const copper=art.surface('steel',0xbd6f40,.71,.67)
  const brass=metal(0xe5a259,.4,.74)
  const light=basic(0xff641c)
  const {flame,uniforms}=firebox(art)
  const machinery=forgeWorks(shell,art,halo,{soot,iron,copper,brass,light,flame},layout)
  const press=forgePress(root,frame,{iron,brass,copper,light},art.textures.rock.normalMap)
  const doors:T.Group[]=[],faces:T.Sprite[]=[]
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  box(frame,brick,0,3.2,-9.04,15.64,9,.57)
  box(frame,soot,0,10.55,-9.06,16.17,6,.53)
  for(const y of [6.52,7.11,7.66])box(frame,iron,0,y,-8.61,15.47,.17,.42)
  for(let i=-4;i<=4;i++){
    box(frame,soot,i*1.78,7.43,-8.33,.35,6.6,.43)
    box(frame,copper,i*1.78,6.63,-8.33,.6,.21,.68)
  }
  mesh(frame,new T.PlaneGeometry(4.26,5.7),flame,0,3.66,-8.65)
  for(let i=-6;i<=6;i++){
    box(frame,iron,i*.325,3.59,-8.516,.101,5.61,.126)
    if(i%2===0)box(frame,brass,i*.325,3.58,-8.446,.036,5.4,.02)
  }
  for(const y of [1.48,3.84,5.38])box(frame,copper,0,y,-8.4,4.43,.13,.128)
  box(frame,iron,0,1,-7.84,5.29,.18,.52)
  box(frame,light,0,1.094,-7.728,4.77,.022,.107)
  for(const side of [-1,1]){
    const leaf=new T.Group()
    leaf.position.set(0,1.07,-8.19);leaf.scale.x=side
    root.add(leaf);doors.push(leaf)
    box(leaf,iron,1.066,2.73,0,2.084,5.46,.2)
    for(let i=0;i<4;i++){
      const x=.27+i*.521
      box(leaf,i%2?iron:soot,x,2.59,.108,.483,5.16,.096)
    }
    for(const y of [.23,1.29,3.25,4.56]){
      box(leaf,copper,1.08,y,.204,2.11,.179,.121)
      for(const x of [.24,.66,1.53,1.92])round(leaf,brass,x,y,.274,.053,.062,.048,8).rotation.x=PI/2
    }
    box(leaf,brass,.129,2.74,.177,.106,5.47,.089)
    box(leaf,light,.064,2.74,.229,.027,5.47,.023)
    for(const [i,material] of [brass,soot,light,iron].entries()){
      const a=1.21-i*.213
      panel(leaf,material,[[.044,-a*1.19],[a,0],[.044,a*1.19]],.047,0,2.19,.274+i*.056)
    }
    batch(leaf)
    // Layered buttresses guide the sliding doors. The narrow flues on
    // either side feed the falls of molten metal at the arena perimeter.
    for(const x of [2.38,4.68,6.39]){
      const centre=x*side
      box(frame,soot,centre,3,-7.92,.71,7.28,.9)
      box(frame,iron,centre,3,-7.366,.47,7.2,.271)
      box(frame,light,centre,3.12,-7.203,.043,5.42,.031)
      for(const [y,h,w] of [[.28,.63,1.05],[.72,.166,.94],[1.02,.27,.84],[2.14,.12,.81],[4.86,.22,.96]]){
        box(frame,copper,centre,y,-7.846,w,h,1.269)
        box(frame,brass,centre,y+.5*h,-7.823,w+.03,.052,1.314)
      }
    }
    const x=3.507*side
    faces.push(glow(root,halo,x,1.79,-6.81,2.79,0xff590e,.49))
    const chute=side*5.49
    mesh(frame,new T.PlaneGeometry(1.13,4.67),flame,chute,3.11,-7.673)
    for(const y of [1.15,2.93,3.89])box(frame,soot,chute,y,-7.53,1.16,.21,.34)
    chain(frame,copper,new T.Vector3(side*2.36,1.93,-7.197),new T.Vector3(side*5.95,6.2,-6.913),.145)
    chain(frame,iron,new T.Vector3(side*4.61,.81,-7.01),new T.Vector3(side*4.61,6.5,-7.01),.124)
    // Heavy, blackened steel around each landing rather than hot red
    // spill covering the path where players read enemy telegraphs.
    const wing=layout.bay(shell,side)
    for(const z of [-1.23,2.09]){
      const sideX=side*7.44
      round(wing,iron,sideX,.287,z,.55,.391,.48,10)
      round(wing,brass,sideX,.517,z,.567,.551,.069,10)
      round(wing,light,sideX,.57,z,.466,.496,.056,10)
      for(let i=0;i<10;i++){
        const a=i*turn/10
        const tooth=mesh(wing,new T.OctahedronGeometry(.14),copper,sideX+.483*Math.sin(a),.67,z+.483*Math.cos(a))
        tooth.scale.y=2.14;tooth.rotation.y=a
      }
      faces.push(glow(wing,halo,sideX,.82,z,2.42,0xff510a,.58))
    }
    batch(wing)
  }
  batch(frame)
  const plume=glow(root,halo,0,1.96,-7.41,5.95,0xff480b,.5)
  const flood=new T.PointLight(0xff5710,12,7.92,1.73)
  root.add(flood);flood.position.set(0,2.29,-6.84)
  let opening=0,previous=0,age=Infinity
  return (phase:number,dt:number,t:number,court:Court|null=null)=>{
    shell.visible=phase>0
    if(!shell.visible&&!previous)return
    layout.fit(shell.visible?court:null)
    const target=phase<=1?0:phase===2?.82:1.97
    // Re-entering the room, cycling III → I or selecting a pose while the
    // studio is paused must not leave a pending slam or an old door position.
    const reset=!previous||phase<previous||(phase!==previous&&!dt)||still
    if(reset){age=Infinity;opening=target}
    else if(phase>previous)age=0
    previous=phase
    age+=dt
    opening=T.MathUtils.damp(opening,target,3.6,dt)
    const heat=opening/1.97,time=still?0:t
    const pulse=press(time,still?0:dt,heat,age,reset)
    machinery(time,heat,scene.userData.echoLowPower===true,age)
    doors[0].position.x=-opening
    doors[1].position.x=opening
    uniforms.t.value=time;uniforms.heat.value=heat+.27*pulse
    light.color.setRGB(2.03+heat,.28+.24*heat,.026)
    plume.material.opacity=.16+heat*.37+.19*pulse
    flood.intensity=15+heat*31+Math.sin(time*6)*2+12*pulse
    for(const [i,s] of faces.entries()){
      const valve=i%3===0
      s.material.opacity=(valve?.16+.36*heat:.43+.10*heat)+.055*Math.cos(time*5.15+i)+.18*pulse
    }
  }
}
