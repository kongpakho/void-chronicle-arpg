import * as T from 'three'
import type {Warning} from './combat'
import {blocked,type Court} from './courts'
import {basic,mesh,turn} from './art'

// Extra strikes share one shader. The primary enemy telegraph remains on the
// existing effects canvas. World-space distances keep line widths consistent
// for a long lane and a short circle, and avoid a second canvas upload.
const vertexShader=`
varying vec2 floorPoint;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  floorPoint=world.xz;
  gl_Position=projectionMatrix*viewMatrix*world;
}`
const fragmentShader=`
varying vec2 floorPoint;
uniform vec3 extent,coverA,coverB,tint;
uniform vec2 origin,axis;
uniform float reach,radius,charge,burst,divisions;
uniform bool lane;
bool behind(vec3 column,vec2 dir,float dist){
  if(column.z<=0.)return false;
  vec2 delta=column.xy-origin;
  float along=dot(delta,dir);
  float side=delta.x*dir.y-delta.y*dir.x;
  float q=column.z*column.z-side*side;
  return along>0.000001 && q>0.000001 && along-sqrt(max(q,0.))<dist-0.000001;
}
void main(){
  vec2 where=abs(floorPoint);
  if(where.x>extent.x||where.y>extent.y||where.x+where.y>extent.z)discard;
  vec2 d=floorPoint-origin;
  float dist=length(d);
  vec2 dir=d/max(.000001,dist);
  if(behind(coverA,dir,dist)||behind(coverB,dir,dist))discard;
  float x=abs(dot(d,vec2(axis.y,-axis.x))),z=dot(d,axis);
  float edge=lane?min(radius-x,min(reach-z,z+.15)):radius-dist;
  if(edge<0.)discard;
  float progress=lane?(z+.15)/(reach+.15):dist/radius;
  float pattern=lane?fract((z-x*.56)*1.47):fract(atan(d.y,d.x+.000001)*.159155*divisions);
  float mark=1.-smoothstep(.035,.083,abs(progress-charge));
  float ticks=step(.87,pattern)*step(.61,progress);
  float glow=max(mark,ticks*.73);
  vec3 warm=mix(vec3(1.,.105,.034),vec3(1.,.78,.41),smoothstep(.72,1.,charge));
  vec3 color=mix(vec3(.69,.034,.022),warm,glow);
  float alpha=.22+.22*step(progress,charge)+glow*.36;
  if(edge<.107){color=vec3(.11,.002,.013);alpha=.92;}
  if(edge<.058){color=warm;alpha=1.;}
  if(burst>=0.){
    color=mix(vec3(1.),tint,min(1.,burst*3.));
    alpha=(1.-burst)*(.55+.37*glow);
  }
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}`

function decal(parent:T.Group){
  const u={
    origin:{value:new T.Vector2()},axis:{value:new T.Vector2()},tint:{value:new T.Color()},
    extent:{value:new T.Vector3()},coverA:{value:new T.Vector3()},coverB:{value:new T.Vector3()},
    lane:{value:false},reach:{value:0},radius:{value:0},charge:{value:0},burst:{value:-1},divisions:{value:8},
  }
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,vertexShader,fragmentShader})
  const n=mesh(parent,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),mat,0,.039,0)
  n.renderOrder=2;n.visible=false
  function place(w:Warning,c:Court,tint:number,index:number){
    const lane=w.type==='line',s=Math.sin(w.yaw),a=Math.cos(w.yaw)
    const offset=lane?(w.reach-.15)*.5:0
    n.position.set(w.x+s*offset,.039,w.z+a*offset)
    n.scale.set(w.radius*2,1,lane?w.reach+.15:w.radius*2)
    n.rotation.y=w.yaw
    u.extent.value.set(c.x,c.z,c.x+c.z-c.cut)
    const [first,second]=c.blocks
    u.coverA.value.set(first?.x??0,first?.z??0,first?.r??0)
    u.coverB.value.set(second?.x??0,second?.z??0,second?.r??0)
    u.origin.value.set(w.x,w.z)
    u.axis.value.set(s,a)
    u.lane.value=lane;u.reach.value=w.reach;u.radius.value=w.radius
    u.tint.value.setHex(tint)
    u.divisions.value=[6,4,12,8,16][index]
    n.visible=true
  }
  return {place,hide(){n.visible=false},update(charge:number,burst:number){
    u.charge.value=charge;u.burst.value=burst
  }}
}

type Stamp={mark:ReturnType<typeof decal>;zone?:Warning;impact:number}
export function eclipseZones(parent:T.Group){
  const pool:Stamp[]=[]
  const flare=basic(0xffffff)
  const shards=new T.InstancedMesh(new T.OctahedronGeometry(1),flare,80)
  shards.frustumCulled=false;shards.visible=false
  parent.add(shards)
  const transform=new T.Object3D()
  function burst(w:Warning,c:Court,u:number,index:number){
    const lane=w.type==='line'
    for(let i=0;i<8&&shards.count<80;i++){
      const a=lane?w.yaw:i*turn/8
      const d=lane?w.reach*(i+.5)/8:w.radius*(.42+.39*u)
      const x=w.x+d*Math.sin(a),z=w.z+d*Math.cos(a)
      if(Math.abs(x)>c.x||Math.abs(z)>c.z||Math.abs(x)+Math.abs(z)>c.x+c.z-c.cut||blocked(c,w,{x,z}))continue
      const h=(.31+.13*(i%3))*Math.sin(Math.PI*u)
      transform.position.set(x,h,z)
      transform.scale.set(.072*(1-u),h,.072*(1-u))
      transform.rotation.set(.17+.09*index,a,0,'YXZ')
      transform.updateMatrix()
      shards.setMatrixAt(shards.count++,transform.matrix)
    }
  }
  function clear(sl:Stamp){
    sl.mark.hide();sl.zone=undefined;sl.impact=-1
  }
  function draw(zones:Warning[],c:Court,tint:number,index:number,t:number,low:boolean,still:boolean){
    shards.count=0
    for(const sl of pool){
      const w=sl.zone
      if(!w||zones.includes(w))continue
      // Cancelled phases and interrupted casts remove their marks before
      // time reaches zero. Only a resolved impact should emit a burst.
      if(w.time>0||still){clear(sl);continue}
      if(sl.impact<0)sl.impact=t
      const u=(t-sl.impact)/.29
      if(u>=1){clear(sl);continue}
      sl.mark.update(1,u)
      if(!low)burst(w,c,u,index)
    }
    for(const w of zones){
      let sl=pool.find(s=>s.zone===w)
      if(!sl){
        sl=pool.find(s=>!s.zone)
        if(!sl&&pool.length>=10)sl=pool.find(s=>s.impact>=0)
        if(!sl){sl={mark:decal(parent),impact:-1};pool.push(sl)}
        sl.zone=w;sl.impact=-1
        sl.mark.place(w,c,tint,index)
      }
      sl.mark.update(1-w.time/w.full,-1)
    }
    shards.visible=shards.count>0
    if(shards.visible){flare.color.setHex(tint);shards.instanceMatrix.needsUpdate=true}
  }
  return {draw,reset(){pool.forEach(clear);shards.visible=false}}
}
