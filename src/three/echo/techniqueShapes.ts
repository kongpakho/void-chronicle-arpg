import * as T from 'three'
import {weaponMesh} from './weaponMesh.ts'
import type {TechniqueCast} from './techniqueCast.ts'

// Depth-writing silhouettes are separate from the additive ribbons, so the
// far side of the accretion disc and the fire behind basalt are occluded.
export function techniqueShapes(scene:T.Scene,halo:T.Texture){
  const brush=weaponMesh(scene,halo)
  const root=brush.root
  root.name='戰技光跡'
  const up=new T.Vector3(0,1,0),axis=new T.Vector3()
  const model=new T.Object3D()
  let cluster:T.InstancedMesh<T.OctahedronGeometry,T.MeshBasicMaterial>|undefined
  let core:T.Mesh<T.SphereGeometry,T.ShaderMaterial>|undefined
  function crystals(){
    // A tall upper pyramid and a short bevel below it. Bake the face values
    // once instead of adding more lights to the already lit battlefield.
    const geo=new T.OctahedronGeometry(1)
    const p=geo.getAttribute('position'),normal=geo.getAttribute('normal')
    const tint=new T.BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),shade=.46-.32*normal.getX(i)+.24*normal.getZ(i)+.15*y
      p.setY(i,y===0?.28:y<0?0:1)
      tint.setXYZ(i,shade,shade,shade)
    }
    geo.setAttribute('color',tint)
    const group=new T.InstancedMesh(geo,new T.MeshBasicMaterial({vertexColors:true,fog:false}),32)
    group.name='晶棱'
    group.frustumCulled=false
    group.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.count=0
    root.add(group)
    return group
  }
  function facet(x:number,y:number,z:number,dx:number,dy:number,dz:number,
    width:number,depth:number,color:T.Color){
    const length=axis.set(dx,dy,dz).length()
    if(length<.001||width<=.001||depth<=.001)return
    const group=cluster??=crystals()
    model.position.set(x,y,z)
    model.quaternion.setFromUnitVectors(up,axis.normalize())
    model.scale.set(width,length,depth)
    model.updateMatrix()
    group.setMatrixAt(group.count,model.matrix)
    group.setColorAt(group.count++,color)
  }
  function eclipse(height:number,radius:number){
    if(!core){
      // Retain the target's silhouette through the centre. Write depth before
      // the ribbons (order 2) so their far side still disappears behind it.
      const horizon=new T.ShaderMaterial({
        transparent:true,depthWrite:true,
        vertexShader:`
          varying vec3 vEye;
          varying vec3 vNormalEye;
          void main(){
            vec4 mv=modelViewMatrix*vec4(position,1.);
            vEye=-mv.xyz;
            vNormalEye=normalMatrix*normal;
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader:`
          varying vec3 vEye;
          varying vec3 vNormalEye;
          void main(){
            float edge=1.-clamp(dot(normalize(vEye),normalize(vNormalEye)),0.,1.);
            float halo=edge*edge*edge;
            vec3 ink=vec3(.006,.002,.024)+vec3(.34,.035,.97)*halo+vec3(1.45,.76,1.4)*halo*halo;
            gl_FragColor=vec4(ink,.56+.4*smoothstep(.04,.62,edge));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      })
      core=new T.Mesh(new T.SphereGeometry(1,32,20),horizon)
      core.renderOrder=1
      core.name='永夜核心'
      root.add(core)
    }
    core.visible=radius>.01
    core.position.set(0,height,0)
    core.scale.setScalar(radius)
  }
  function begin(x:number,z:number,yaw:number,low:boolean){
    brush.begin(low)
    root.position.set(x,0,z)
    root.rotation.y=yaw
    if(cluster)cluster.count=0
    if(core)core.visible=false
  }
  function finish(){
    brush.finish()
    if(cluster){
      cluster.visible=cluster.count>0
      if(cluster.visible){
        cluster.instanceMatrix.needsUpdate=true
        cluster.instanceColor!.needsUpdate=true
      }
    }
  }
  function dispose(){
    if(cluster){
      cluster.geometry.dispose()
      cluster.material.dispose()
      cluster.dispose()
    }
    core?.geometry.dispose()
    core?.material.dispose()
    brush.dispose()
  }
  return {brush,begin,facet,eclipse,finish,dispose,ink:new T.Color(),light:new T.Color()}
}

export const tau=2*Math.PI
export const sat=(k:number)=>Math.max(0,Math.min(1,k))
export const gold=new T.Color(0xffb635).multiplyScalar(1.94)
export const white=new T.Color(0xfff7e2).multiplyScalar(2.08)
export const obsidian=new T.Color(0x633548)

// One sample per simulation tick. Dash endpoints are already clipped by
// combat. An interrupted cast leaves no independent timers to unwind.
export function pose(layer:ReturnType<typeof techniqueShapes>,e:TechniqueCast,low:boolean,still:boolean){
  const {spec,targets,tick}=e
  const {shape,hits}=spec,first=hits[0],last=hits[hits.length-1]
  const beam=shape==='line'||shape==='dash'
  const anchor=shape==='target'?targets[0]:shape==='circle'?e:e.origin
  const length=beam?Math.hypot(targets[0].x-e.origin.x,targets[0].z-e.origin.z):spec.reach
  const head=shape==='dash'?Math.min(length,Math.hypot(e.x-e.origin.x,e.z-e.origin.z)):length
  const r=shape==='cone'?spec.reach:spec.radius
  let index=0
  while(index+1<hits.length&&tick>=hits[index+1])index++
  const age=tick-hits[index],t=tick-first
  const charge=sat((tick+1)/(first+1))
  const pulse=age<0||still?0:1-sat(age/8)
  const alpha=(1-sat((tick-last)/(spec.ticks-last)))*(still?.46:1)
  const color=layer.ink.setHex(spec.color).multiplyScalar(1.3+.15*e.rank+(e.chained?.27:0))
  const light=layer.light.copy(color).lerp(white,.48)
  layer.begin(anchor.x,anchor.z,e.yaw,low)
  return {b:layer.brush,layer,e,low,still,shape,hits,index,tick,t,age,charge,pulse,alpha,r,length,head,color,light}
}

export type Pose=ReturnType<typeof pose>
