import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {PI,turn} from './art'
import type {Court} from './courts'

// Mirror each outcrop around the aisle. The broken suns hang on the far side
// of the fight, above the stone steps or between the bell and its standards.
const edges={
  chapel:[[7.18,-4.1,1.56],[7.19,-1.53,2.41],[7.27,2.13,2.02],[3.28,-6.14,1.03],[5.16,-6.26,1.48]],
  tower:[[7.22,-3.22,2.55],[7.25,.48,1.95],[7.07,3.31,1.54],[4.83,-6.12,2.08],[2.61,-6.22,1.4]],
  elite:[[7.19,-3.55,2.84],[7.27,-.39,3.11],[7.21,2.94,2.13],[5.99,-6.14,1.86],[2.59,-6.19,1.89]],
} as const
type Room=keyof typeof edges

// A fractured hexagonal prism. Two ragged faces share a bevel, but the upper
// half has slipped sideways and lifted, exposing the hot core along the cut.
function prism(){
  const vertices:number[]=[],colors:number[]=[]
  const gold=new T.Color(0xffac35).multiplyScalar(2.9)
  const ruby=[0x390d24,0xb51a32,0x6c1028,0xd53638,0x520d24,0x9b1d33].map(c=>new T.Color(c))
  function triangle(a:T.Vector3,b:T.Vector3,c:T.Vector3,tint:T.Color){
    for(const v of [a,b,c]){
      vertices.push(v.x,v.y,v.z)
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  function ring(y:number,r:number,cut=false,shift=0){
    return ruby.map((_,i)=>{
      const a=i*turn/6
      const lift=cut?.1*Math.sin(a)+.055*Math.cos(3*a):0
      return new T.Vector3(r*Math.sin(a)+shift,y+lift,r*Math.cos(a))
    })
  }
  function wall(a:T.Vector3[],b:T.Vector3[],offset:number){
    for(let i=0;i<6;i++){
      const j=(i+1)%6,face=offset<0?gold:ruby[(i+offset)%6]
      triangle(a[i],a[j],b[i],face)
      triangle(b[i],a[j],b[j],face)
    }
  }
  const foot=ring(0,.79),lower=ring(.43,1,true),lowerLip=ring(.444,1,true)
  const upper=ring(.51,.93,true,.13),upperLip=ring(.53,.93,true,.13),tip=ring(.79,.72,false,.18)
  wall(foot,lower,0)
  wall(lower,lowerLip,-1)
  wall(upper,upperLip,-1)
  wall(upperLip,tip,2)
  const point=new T.Vector3(.42,1,-.19),bottom=new T.Vector3(0,.444,0),top=new T.Vector3(.13,.51,0)
  for(let i=0;i<6;i++){
    const j=(i+1)%6
    triangle(point,tip[i],tip[j],ruby[(i+1)%6])
    triangle(bottom,lowerLip[i],lowerLip[j],gold)
    triangle(top,upper[j],upper[i],gold)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

function brokenSun(){
  const parts:T.BufferGeometry[]=[]
  for(let i=0;i<5;i++){
    const a=i*turn/5
    parts.push(new T.TorusGeometry(.94,.032,6,16,.99).rotateZ(a).toNonIndexed())
    parts.push(new T.TorusGeometry(.79,.014,5,12,.81).rotateZ(a+.4).toNonIndexed())
    parts.push(new T.OctahedronGeometry(.075).scale(.75,1.7,1).translate(0,.94,0).rotateZ(a))
  }
  for(let i=0;i<4;i++){
    parts.push(new T.OctahedronGeometry(.092).scale(1,i%2?1.82:3.34,1).translate(0,.235,0).rotateZ(i*PI/2))
  }
  const geometry=mergeGeometries(parts)
  for(const p of parts)p.dispose()
  return geometry
}

// Four instanced batches, shared by every deep room. There are no additional
// dynamic lights, shadow casters or textures to allocate when switching rooms.
export function deepView(smoke:T.Texture){
  const root=new T.Group()
  root.name='Cinder stars'
  const stone=new T.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.24,emissive:0x26030e})
  const fire=new T.MeshBasicMaterial({color:0xffb048})
  fire.color.multiplyScalar(2.7)
  const crystals=new T.InstancedMesh(prism(),stone,60)
  const suns=new T.InstancedMesh(brokenSun(),fire,2)
  const haze=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:smoke,color:0xff491c,transparent:true,depthWrite:false,opacity:.74,blending:T.AdditiveBlending,
  }),12)
  const ash=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  }),110)
  for(const body of [crystals,suns,haze,ash]){
    body.frustumCulled=false
    root.add(body)
  }
  suns.instanceMatrix.setUsage(T.DynamicDrawUsage)
  ash.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const pose=new T.Object3D(),color=new T.Color()
  for(let i=0;i<ash.count;i++)ash.setColorAt(i,color.setHex(i%4?0xff6921:0xffd562).multiplyScalar(2.65))
  const sources=Array.from({length:10},()=>new T.Vector3())
  function stamp(batch:T.InstancedMesh,index:number){
    pose.updateMatrix()
    batch.setMatrixAt(index,pose.matrix)
  }
  function cluster(kind:Room,court:Court|null){
    let n=0
    for(const side of [-1,1])for(const [x,v,h] of edges[kind]){
      const rear=v<-5
      const z=court&&rear?v-court.z+4.8:v
      const cx=side*(court&&!rear?x+court.x-5.85:x),high=h*(side<0?.93:1)
      sources[n].set(cx,.52*high,z)
      for(let j=0;j<6;j++){
        const a=2.4*j+n*.71,spread=j?.31:0,r=j?.123+.048*(j%2):.287
        pose.position.set(cx+spread*Math.sin(a),-.08,z+spread*Math.cos(a))
        pose.rotation.set(j?.22*Math.cos(a):.055*side,a,j?-.21*Math.sin(a):-.043*side,'ZXY')
        pose.scale.set(r,high*(j?.26+.12*(j%4):1),r*.86)
        stamp(crystals,n*6+j)
      }
      pose.position.set(cx,.47*high,z+.27)
      pose.rotation.set(kind==='chapel'?-.8:-.56,0,0)
      pose.scale.setScalar(1.31+high*.69)
      stamp(haze,n++)
    }
    crystals.instanceMatrix.needsUpdate=true
  }
  let previous:Room|undefined,clock=-1
  let lastCourt:Court|null=null
  function draw(kind:Room,t:number,low:boolean,court:Court|null=null){
    const count=low?40:110
    if(previous===kind&&lastCourt===court&&t===clock&&ash.count===count)return
    if(previous!==kind||lastCourt!==court){cluster(kind,court);previous=kind;lastCourt=court}
    clock=t
    const chapel=kind==='chapel',elite=kind==='elite'
    for(let i=0;i<2;i++){
      const side=i?1:-1
      const r=chapel?.57:elite?.86:.74
      pose.position.set(side*(chapel?3.3:elite?2.75:2.91),(chapel?1.61:elite?2.96:2.31)+.07*Math.sin(1.27*t+i),court?-court.z-1.23:-6.05)
      pose.rotation.set(chapel?-.76:-.54,-.16*side,.28*Math.sin(t*.47)+side*t*.17,'YXZ')
      pose.scale.setScalar(r)
      stamp(suns,i)
      pose.scale.setScalar(r*(4.1+.23*Math.cos(t*3.11+i)))
      stamp(haze,10+i)
    }
    suns.instanceMatrix.needsUpdate=haze.instanceMatrix.needsUpdate=true
    ash.count=count
    for(let i=0;i<count;i++){
      const p=sources[i%10],phase=i*2.399
      const u=(i*.618+t*(.21+.029*(i%6)))%1
      const curl=phase+u*4.6+.43*Math.sin(1.19*t+phase)
      const drift=.23+.31*u
      const size=(.011+(i%4)*.003)*Math.sin(PI*u)
      pose.position.set(p.x+drift*Math.cos(curl),p.y+u*(3.45-1.09*u),p.z+drift*Math.sin(curl))
      pose.rotation.set(.44*Math.cos(curl),phase+2*t,.47*Math.sin(curl))
      pose.scale.set(size,size*(1.7+.55*Math.cos(phase)),size*.7)
      stamp(ash,i)
    }
    ash.instanceMatrix.needsUpdate=true
  }
  return {root,draw}
}
