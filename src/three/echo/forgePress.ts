import * as T from 'three'
import {basic,batch,box,mesh,PI,round,turn} from './art'

// The clutch engages both hammers together. The descending dies, pressure
// fronts, hot-metal surge and spark showers all use this same contact time.
export const strikeAt=.39
export function dieHeight(idle:number,age:number){
  if(age>=1.38)return idle
  if(age<.20)return T.MathUtils.lerp(idle,1.596,T.MathUtils.smoothstep(age,0,.20))
  if(age<strikeAt)return 1.596*(1-((age-.20)/(strikeAt-.20))**2)
  return idle*T.MathUtils.smoothstep(age,.58,1.38)
}

type Metals={iron:T.Material;brass:T.Material;copper:T.Material;light:T.Material}

// A thick fixed seat carries a toothed rotating bezel. Its inlaid arrows
// echo the eight-point seal on the hammer without putting a mark on the floor.
function pressureWheel(root:T.Group,frame:T.Group,m:Metals,heated:T.Material){
  const wheel=new T.Group()
  const y=3.59,z=-7.28
  wheel.name='Furnace escapement'
  wheel.position.set(0,y,z+.23)
  root.add(wheel)
  mesh(frame,new T.TorusGeometry(2.204,.202,8,56),m.iron,0,y,z)
  for(const r of [2.042,2.347]){
    mesh(frame,new T.RingGeometry(r-.033,r+.033,64),m.brass,0,y,z+.153)
  }
  for(let i=0;i<16;i++){
    const a=i*turn/16,x=Math.cos(a),h=Math.sin(a)
    const anchor=i%4===0
    // Cast blocks have a deep side wall, a bevelled flange and a rivet.
    box(frame,anchor?m.iron:m.copper,x*2.264,y+h*2.264,z+.093,
      anchor?.61:.354,anchor?.56:.31,anchor?.47:.292).rotation.z=a
    const face=z+(anchor?.327:.238)
    round(frame,m.brass,x*2.265,y+h*2.265,face,anchor?.161:.077,anchor?.184:.087,.072,8).rotation.x=PI/2
    if(anchor)round(frame,heated,x*2.265,y+h*2.265,face+.043,.094,.084,.03,8).rotation.x=PI/2
  }
  // The inner leaves overlap like the vanes of a casting ladle. Their bases
  // tuck behind the lip of the fixed seat.
  for(let i=0;i<8;i++){
    const a=i*turn/8
    const lip=i%2===0?1.43:1.63
    const contour=(r:number,t:number)=>new T.Vector2(r*Math.cos(t),r*Math.sin(t))
    const shape=new T.Shape([contour(2.065,-.37),contour(2.065,0),contour(2.065,.37),
      contour(1.846,.30),contour(1.789,.127),contour(lip,-.036),contour(1.846,-.145)])
    const casting=new T.ExtrudeGeometry(shape,{depth:.085,bevelEnabled:true,bevelSize:.018,bevelThickness:.014,bevelSegments:1})
    mesh(wheel,casting,m.copper,0,0,-.159).rotation.z=a
    const radius=(lip+1.92)/2
    box(wheel,heated,radius*Math.cos(a-.025),radius*Math.sin(a-.025),-.054,1.91-lip,.039,.013).rotation.z=a+.087
    mesh(wheel,new T.RingGeometry(1.903,1.935,9,1,a+.048,turn/8-.11),heated,0,0,-.048)
    for(const t of [-.2,.2]){
      round(wheel,m.copper,1.824*Math.cos(a+t),1.824*Math.sin(a+t),-.052,.051,.066,.063,8).rotation.x=PI/2
    }
  }
  batch(wheel)
  return wheel
}

// Molten iron is visible between the sliding sleeve and the collar. The
// vertical coordinate compresses near the spout so the streaks accelerate
// downwards. Both cylinders share one draw call and the existing rock map.
function pours(rock:T.Texture){
  return new T.ShaderMaterial({
    name:'Tapped iron',uniforms:{rock:{value:rock},clock:{value:0},heat:{value:0}},
    vertexShader:/* glsl */`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec2 v;
      uniform sampler2D rock;
      uniform float clock,heat;
      void main(){
        vec2 st=vec2(v.x*2.,1.-sqrt(max(0.,1.-v.y)));
        vec2 crust=texture2D(rock,st+vec2(.0,.36*clock)).rg-.5;
        float thread=texture2D(rock,st*vec2(3.,.48)+vec2(.042*crust.r,.45*clock)).g;
        float flux=smoothstep(.31,.78,thread+.31*crust.g+.083*heat);
        vec3 iron=mix(vec3(.56,.036,.004),vec3(2.36,.49,.025),flux);
        iron+=vec3(.83,.66,.23)*heat*smoothstep(.69,1.,flux);
        gl_FragColor=vec4(iron*(.44+.51*heat),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

export function forgePress(root:T.Group,frame:T.Group,m:Metals,rock:T.Texture){
  const heated=basic(0xff7027),flow=pours(rock)
  const wheel=pressureWheel(root,frame,m,heated)
  const valves=new T.Group()
  valves.name='Linked furnace pistons'
  root.add(valves)
  for(const side of [-1,1]){
    const x=3.507*side,z=-7.766
    // The retracting piece nests inside the larger, fixed upper cylinder.
    round(frame,m.iron,x,.54,z,.767,.73,1.39,16)
    round(frame,m.iron,x,4.965,z,.78,.802,3.49,16)
    round(frame,flow,x,2.197,z,.608,.549,2.124,20)
    round(valves,m.iron,x,2.345,z,.711,.686,2.07,16)
    for(const y of [1.327,1.637,2.65])round(valves,m.copper,x,y,z,.745,.743,.115,16)
    round(valves,heated,x,1.456,z,.709,.71,.043,16)
    for(const dx of [-.483,.483]){
      box(frame,m.iron,x+dx,2.163,z+.592,.176,2.087,.192)
      box(frame,m.brass,x+dx,2.163,z+.701,.05,2.014,.034)
    }
    for(const y of [.08,.45,1.06,3.32,3.67,4.21,5.82]){
      round(frame,m.copper,x,y,z,.853,.853,.206,14)
      round(frame,y===3.67?m.light:m.brass,x,y+.14,z,.84,.84,.058,14)
    }
  }
  batch(valves)
  let spin=0
  return (time:number,dt:number,heat:number,age:number,reset:boolean)=>{
    const peak=T.MathUtils.smoothstep(heat,.48,.95)
    const pulse=age<strikeAt?0:Math.max(0,1-(age-strikeAt)/.65)**2
    if(reset)spin=0
    // Stage II indexes the closing ring to the next notch. At III the drive
    // no longer latches, and the raised pistons expose both molten columns.
    spin=(spin+peak*dt*.44)%turn
    wheel.rotation.z=heat*.91+spin+.028*pulse
    valves.position.y=.064+heat*1.47+.054*Math.sin(time*2.32)-.36*pulse*heat
    heated.color.setRGB(.36+1.68*heat+pulse,.079+.57*peak+.34*pulse,.012+.123*peak)
    flow.uniforms.clock.value=time
    flow.uniforms.heat.value=heat+.28*pulse
    return pulse
  }
}
