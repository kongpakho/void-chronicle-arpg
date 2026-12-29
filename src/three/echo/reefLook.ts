import * as T from 'three'
import type {Duel} from './combat.ts'
import {originalBounds,type Court} from './courts.ts'
import {tideFor} from './reef.ts'

// All of the ice sits outside the walkable edge. Six columns per cluster are
// drawn together, without adding colliders, dynamic lights or shadow passes.
function spires(group:T.Group){
  const mesh=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshStandardMaterial({
    color:0xb7efff,emissive:0x074260,roughness:.27,metalness:.22,flatShading:true
  }),72)
  mesh.frustumCulled=false
  group.add(mesh)
  const transform=new T.Object3D()
  const tint=new T.Color()
  let last:Court|null|undefined
  return (court:Court|null)=>{
    if(court===last)return
    last=court
    const {x,z}=court??originalBounds
    const cut=court?.cut??0
    let i=0
    for(const side of [-1,1]){
      for(const ledge of [-1,-.2,.62]){
        for(const back of [false,true]){
          const cx=back?(x-cut)*side*Math.abs(ledge):side*(x+1.02)
          const cz=back?-(z+1.04):(z-cut)*ledge
          for(let j=0;j<6;j++){
            const size=1.35+.84*Math.sin(i*4.2)
            transform.position.set(cx+.5*Math.sin(i*4),.18,cz+.46*Math.cos(i*4))
            transform.scale.set(.21+size*.08,size,.39)
            transform.rotation.set(-.36+.2*Math.cos(i),i*.36,-.26*side+.23*Math.sin(i))
            transform.updateMatrix()
            mesh.setMatrixAt(i,transform.matrix)
            mesh.setColorAt(i,tint.setHex([0x7cd8ff,0x98ceff,0xacfcff,0x509fdd][i%4]))
            i++
          }
        }
      }
    }
    mesh.instanceMatrix.needsUpdate=true
    mesh.instanceColor!.needsUpdate=true
  }
}

function snow(group:T.Group){
  const coords=[]
  for(let i=0;i<310;i++)coords.push(Math.sin(i*14.37)*13,((i*157)%311)*.026,Math.cos(i*7.48)*10)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  const flakes=new T.Points(geo,new T.PointsMaterial({
    color:0xe2ffff,transparent:true,opacity:.68,size:.052,depthWrite:false,blending:T.AdditiveBlending
  }))
  group.add(flakes)
  return (t:number,low:boolean)=>{
    geo.setDrawRange(0,low?100:310)
    flakes.rotation.y=t*.043
    flakes.position.y=.51*Math.sin(t*.64)
  }
}

function warning(group:T.Group){
  const mark=new T.Group()
  group.add(mark)
  function band(inner:number,outer:number,sides:number,color:number,alpha:number){
    const m=new T.Mesh(new T.RingGeometry(inner,outer,sides),new T.MeshBasicMaterial({
      color,opacity:alpha,transparent:true,depthWrite:false,toneMapped:false
    }))
    m.rotation.x=-Math.PI/2
    m.renderOrder=3
    mark.add(m)
    return m
  }
  // The white rim always shows the final collision radius. A coloured front
  // reaches that rim on impact. A second, smaller hexagon means a return wave.
  band(.979,1,80,0xf1ffff,1)
  band(0,.978,80,0x0089c9,.28)
  const inside=band(0,.978,80,0xff513d,.32)
  const front=band(.955,.981,80,0xffbe65,1)
  band(.52,.544,6,0xb9faff,.98)
  const repeat=band(.39,.42,6,0xffab6a,1)
  return (g:Duel)=>{
    const tide=tideFor(g)
    mark.visible=!!tide
    if(!tide)return
    const progress=1-tide.time/tide.full
    mark.position.set(tide.x,.078,tide.z)
    mark.scale.setScalar(tide.radius)
    repeat.visible=tide.repeat
    inside.scale.setScalar(progress)
    front.scale.setScalar(progress)
  }
}

function createLook(scene:T.Scene){
  const group=new T.Group()
  group.name='霜潮遺跡'
  scene.add(group)
  const ice=spires(group),drift=snow(group),pulse=warning(group)
  const fog=scene.fog
  const previousFog=new T.Color()
  const lights=scene.children.filter((c):c is T.HemisphereLight|T.DirectionalLight=>
    c instanceof T.HemisphereLight||c instanceof T.DirectionalLight).map(light=>({
    light,original:new T.Color(),ice:new T.Color(light instanceof T.HemisphereLight?0x86f8ff:0x82d9ff)
  }))
  return {
    draw(g:Duel,t:number,reduced:boolean){
      group.visible=true
      if(fog){previousFog.copy(fog.color);fog.color.setHex(0x205576)}
      for(const {light,original,ice} of lights){
        original.copy(light.color)
        light.color.lerp(ice,.64)
      }
      ice(g.court)
      drift(reduced?0:t,!!scene.userData.echoLowPower)
      pulse(g)
    },
    restore(){
      group.visible=false
      if(fog)fog.color.copy(previousFog)
      for(const {light,original} of lights)light.color.copy(original)
    }
  }
}

export function reefLook(scene:T.Scene){
  let look:ReturnType<typeof createLook>|undefined,active=false
  function draw(g:Duel,t:number,reduced:boolean){
    active=g.expeditionName==='霜潮遺跡'
    if(!active)return
    look??=createLook(scene)
    look.draw(g,t,reduced)
  }
  draw.restore=()=>{
    if(active)look?.restore()
    active=false
  }
  return draw
}
