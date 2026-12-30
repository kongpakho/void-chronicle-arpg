import * as T from 'three'
import {GLTFLoader, type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {MocapData} from './mocapMotion'
import type {Rapier} from './ragdollTypes'

export const PI=Math.PI, turn=PI*2
export const basic=(color:number)=>new T.MeshBasicMaterial({color})
export const metal=(color:number,roughness=.39,metalness=.78)=>new T.MeshStandardMaterial({color,roughness,metalness})
const base='./echo/'
const kits=['stone','brick','steel','cloth','rust','rock','leather','rubble'] as const
const townKits=['cobble','wood','marble'] as const
type Kit=typeof kits[number]|typeof townKits[number]
type Surface={map:T.Texture;normalMap:T.Texture;roughnessMap:T.Texture}
const models=['knight','gothic_statue','large_iron_gate','lantern_chandelier_01','brass_candleholders'] as const
const townModels=['large_castle_door','wooden_crate_01','wine_barrel_01','wooden_lantern_01'] as const
type Model=typeof models[number]|typeof townModels[number]
export class Art {
  strikes?:import('./openGameCuts').StrikePack
  mocap?:MocapData
  rapier?:Rapier
  textures={} as Record<Kit,Surface>
  models={} as Record<Model,GLTF>
  env!:T.DataTexture
  dusk!:T.DataTexture
  private town?:Promise<void>
  load(progress:(v:number)=>void){
    return this.bundle(kits,models,'chapel',progress)
  }
  // Entering the trial or studio alone never requests the town bundle.
  // Multiple returns to the plaza reuse its decoded images and meshes.
  loadTown(progress:(v:number)=>void=()=>{}){
    return this.town??=this.bundle(townKits,townModels,'dusk',progress).catch(error=>{
      this.town=undefined
      throw error
    })
  }
  private async bundle(kits:readonly Kit[],models:readonly Model[],sky:'chapel'|'dusk',progress:(v:number)=>void){
    const loader=new GLTFLoader(), tex=new T.TextureLoader()
    const total=kits.length*3+models.length+1
    let done=0
    const update=()=>progress(++done/total)
    await Promise.all([
      ...kits.map(async kit=>{
        const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor_gl','arm'].map(async tag=>{
          const t=await tex.loadAsync(base+kit+'_'+tag+'.webp')
          if(tag==='diff')t.colorSpace=T.SRGBColorSpace
          t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
          update();return t
        }))
        this.textures[kit]={map,normalMap,roughnessMap}
      }),
      ...models.map(async name=>{this.models[name]=await loader.loadAsync(base+name+'.glb'); update()}),
      new HDRLoader().loadAsync(base+sky+'.hdr').then(t=>{
        t.mapping=T.EquirectangularReflectionMapping
        if(sky==='chapel')this.env=t
        else this.dusk=t
        update()
      })
    ])
  }
  surface(kit:Kit,color:number,metalness:number,roughness:number,u=1,v=1){
    const maps=this.textures[kit]
    const repeated=(t:T.Texture)=>{
      if(u===1&&v===1)return t
      const copy=t.clone();copy.repeat.set(u,v);return copy
    }
    const mat=new T.MeshStandardMaterial({
      map:repeated(maps.map),roughnessMap:repeated(maps.roughnessMap),normalMap:repeated(maps.normalMap),
      color,roughness,metalness
    })
    // Poly Haven ARM packs ambient occlusion into the red channel. Share the
    // existing GPU texture and UV transform with the roughness (green) channel.
    if(kit==='stone'||kit==='brick'||kit==='rock'||kit==='rubble'||kit==='cobble'||kit==='wood'||kit==='marble'){
      mat.aoMap=mat.roughnessMap
      mat.aoMapIntensity=.84
    }
    // Retain the weave / brushed plate grain without inheriting the red velvet and rust tint.
    if(kit==='cloth'||kit==='steel'){
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', [
          'vec3 fabric = texture2D(map, vMapUv).rgb;',
          'float grain = dot(fabric,vec3(.25,.6,.15));',
          'diffuseColor.rgb *= clamp(0.18 + 1.24 * sqrt(grain), 0.2, 1.0);',
        ].join('\n'))
      }
    }
    return mat
  }
  prop(parent:T.Object3D,id:Exclude<Model,'knight'>,x:number,y:number,z:number,h:number,yaw=0){
    const obj=this.models[id].scene.clone()
    const bounds=new T.Box3().setFromObject(obj)
    const center=bounds.getCenter(new T.Vector3())
    const pivot=new T.Group()
    obj.position.set(-center.x,-bounds.min.y,-center.z)
    pivot.add(obj);pivot.position.set(x,y,z);pivot.rotation.y=yaw
    pivot.scale.setScalar(h/(bounds.max.y-bounds.min.y))
    obj.traverse(n=>{if(n instanceof T.Mesh)n.receiveShadow=true})
    parent.add(pivot)
    return pivot
  }
}
export function mesh(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
  const n=new T.Mesh(g,m)
  n.position.set(x,y,z);parent.add(n)
  return n
}
export const box=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>
  mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z)
export const round=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,a:number,b:number,h:number,segments=16)=>
  mesh(p,new T.CylinderGeometry(a,b,h,segments),m,x,y,z)
export function orb(p:T.Object3D,m:T.Material,x:number,y:number,z:number,a:number,b=a,c=a){
  const n=mesh(p,new T.SphereGeometry(1,16,12),m,x,y,z);n.scale.set(a,b,c);return n
}
export function tube(p:T.Object3D,m:T.Material,points:number[][],r:number,segments=20){
  const line=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)))
  return mesh(p,new T.TubeGeometry(line,segments,r,6,false),m)
}
export function panel(p:T.Object3D,m:T.Material,points:number[][],thick:number,x=0,y=0,z=0){
  const path=new T.Shape(points.map(([a,b])=>new T.Vector2(a,b)))
  return mesh(p,new T.ExtrudeGeometry(path,{depth:thick,bevelEnabled:true,bevelSegments:2,
    bevelSize:Math.min(.012,thick*.32),bevelThickness:Math.min(.012,thick*.32)}),m,x,y,z)
}
// Batch static details per material. Animated attachments stay in their own local frames.
export function batch(parent:T.Group,shadow=false) {
  const byMaterial=new Map<T.Material,T.BufferGeometry[]>()
  for(const obj of [...parent.children]){
    if(!(obj instanceof T.Mesh)||Array.isArray(obj.material))continue
    obj.updateMatrix()
    const g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone()
    g.applyMatrix4(obj.matrix)
    if(!byMaterial.has(obj.material))byMaterial.set(obj.material,[])
    byMaterial.get(obj.material)!.push(g)
    obj.geometry.dispose()
    parent.remove(obj)
  }
  for(const [material,geos] of byMaterial){
    const n=mesh(parent,mergeGeometries(geos),material)
    n.receiveShadow=true;n.castShadow=shadow
    for(const geo of geos)geo.dispose()
  }
}
export function paint(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  const c=document.createElement('canvas');c.width=w;c.height=h
  draw(c.getContext('2d')!)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}
export const halo=()=>paint(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'#fff');g.addColorStop(.12,'rgba(255,255,255,.7)')
  g.addColorStop(.4,'rgba(255,255,255,.23)');g.addColorStop(1,'rgba(255,255,255,0)')
  c.fillStyle=g;c.fillRect(0,0,128,128)
})
export function glow(parent:T.Object3D,map:T.Texture,x:number,y:number,z:number,r:number,color:number,intensity=.75){
  const n=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,blending:T.AdditiveBlending,opacity:intensity,depthWrite:false}))
  n.position.set(x,y,z);n.scale.set(r,r,1);parent.add(n)
  return n
}
