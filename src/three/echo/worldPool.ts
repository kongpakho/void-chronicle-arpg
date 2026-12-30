import * as T from 'three'
import type {Point} from './combat.ts'
import type {Preset} from './worldPresets.ts'

type Effect={
  group:T.Group
  update:(seconds:number)=>void
  reset:()=>void
  dispose:()=>void
  setEndpoints:(start:T.Vector3,end:T.Vector3)=>void
}
type Slot={key:object|string|null;id:Preset;root:T.Group;fx:Effect;time:number;frame:number}
type Library=typeof import('./worldPresets.ts').presets

// One pool per Three scene. Loading resolves to factories only, so a late
// import cannot repopulate a room that has already been left.
export function worldPool(scene:T.Scene,capacity=8){
  let presets:Library|undefined,loading:Promise<void>|undefined
  const slots:Slot[]=[],start=new T.Vector3(),end=new T.Vector3()
  let frame=0,available=0
  function prepare(){
    return loading??=import('./worldPresets.ts').then(m=>{presets=m.presets})
      .catch(error=>console.warn('World effects unavailable',error))
  }
  function release(s:Slot){
    s.root.removeFromParent()
    // The legacy runtime disposes geometry and materials, but the instance
    // matrices live on InstancedMesh and have their own WebGL buffers.
    s.fx.group.traverse(node=>{
      if(node instanceof T.InstancedMesh)node.dispose()
    })
    s.fx.dispose()
  }
  function begin(limit:number){
    frame++
    available=Math.min(capacity,limit)
    if(available&&!loading)void prepare()
  }
  function sample(key:object|string,id:Preset,p:Point,y:number,yaw:number,size:number,
    seconds:number,beamLength=0){
    if(!available||!presets||size<=0)return
    let s=slots.find(v=>v.key===key&&v.id===id)
    if(!s){
      s=slots.find(v=>v.id===id&&v.key===null)
      if(!s){
        if(slots.length>=capacity){
          let oldest:Slot|undefined
          for(const v of slots)if(v.frame!==frame&&(!oldest||v.frame<oldest.frame))oldest=v
          if(!oldest)return
          release(oldest)
          slots.splice(slots.indexOf(oldest),1)
        }
        const fx:Effect=presets[id]({density:.38,detail:1})
        // Refraction requires Three to redraw the entire arena to a texture.
        // Keep the glow and streak layers without the lens in combat.
        fx.group.traverse(node=>{
          const mesh=node as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>
          if(mesh.material?.transmission>0)mesh.material.visible=false
        })
        const root=new T.Group()
        root.name='世界特效 / '+id
        root.add(fx.group)
        scene.add(root)
        s={id,root,fx,time:0,key:null,frame}
        slots.push(s)
      }
      s.key=key
      s.fx.reset()
      s.time=0
      if(id==='ray')s.fx.setEndpoints(start.set(0,0,0),end.set(0,0,beamLength/size))
    }
    available--
    s.frame=frame
    s.root.visible=true
    s.root.position.set(p.x,y,p.z)
    s.root.rotation.y=yaw
    s.root.scale.setScalar(size)
    if(seconds<s.time){s.fx.reset();s.time=0}
    if(seconds!==s.time)s.fx.update(seconds-s.time)
    s.time=seconds
  }
  function finish(){
    for(const s of slots)if(s.frame!==frame){
      s.key=null
      s.root.visible=false
    }
  }
  function reset(){
    for(const s of slots)release(s)
    slots.length=0
  }
  return {begin,sample,finish,reset,prepare}
}
