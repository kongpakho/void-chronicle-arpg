import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {Duel,STEP,enemy,frame} from '../../src/three/echo/combat.ts'
import {courts} from '../../src/three/echo/courts.ts'
import {fragments,wallNormal} from '../../src/three/echo/fragments.ts'

const base=new URL('../../src/three/echo/',import.meta.url)
const hook=registerHooks({resolve(id,c,next){
  if(c.parentURL?.startsWith(base.href)&&/^\.\/[\w-]+$/.test(id))id+='.ts'
  return next(id,c)
}})
const {effects}=await import('../../src/three/echo/effects.ts')
hook.deregister()

// Record the path and the texture transform before drawing to the real
// Three.js floor plane. The texture must not be reallocated between rooms.
const close=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' vs '+b)
let transform,clear,mask,depth=0
const strokes=[],path=[],arrows=[],shadows=[]
const noop=()=>{}
const ctx=new Proxy({
  setTransform(...args){transform=args},
  clearRect(...args){clear=args;mask=null;strokes.length=arrows.length=shadows.length=0},
  beginPath(){path.length=0},
  moveTo(...p){path.push(p)},lineTo(...p){path.push(p)},
  arc(...p){path.push(p)},rect(...p){arrows.push(p)},
  save(){depth++},restore(){depth--},
  clip(rule){
    if(rule!=='evenodd')return
    if(mask)shadows.push(path.slice())
    else mask=path.slice()
  },
  stroke(){strokes.push({style:this.strokeStyle,path:path.slice()})},
  createRadialGradient:()=>({addColorStop:noop})
},{get:(o,k)=>o[k]??noop})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),fx=effects(scene),game=new Duel()
const plane=scene.children.find(o=>o.material?.map?.isCanvasTexture)
const texture=plane.material.map
game.mode='fight'
for(const court of [...courts,null]){
  game.field=court?{kind:'fight'}:null
  game.wave=court?courts.indexOf(court):0
  assert.equal(game.court,court)
  const x=court?.x??6.35,z=court?.z??5.35
  game.hero=frame(x,0)
  const route=[frame(-x,.1),frame(-x,.2)]
  game.preview=()=>({path:route,start:0,reach:2.1,halfArc:1})
  const post=court?.blocks[0]
  const m=post?enemy('archer',post.x,post.z-3):enemy('oracle',0,-z)
  game.warn(m)
  game.enemies=[m]
  fx.add({kind:'cleave',x,z:0,angle:0,value:2.1})
  const before=texture.version
  // A map switch can happen at the same time and preview cursor.
  fx.draw(game,STEP,1,0)
  assert.equal(texture.version,before+1)
  assert.equal(texture,plane.material.map)
  assert.equal(depth,0)
  const [sx,,,sz,cx,cz]=transform
  assert(Math.min(sx,sz)*.046>1.65,'the warning rim must remain legible')
  close(clear[0]*sx+cx,0);close(clear[1]*sz+cz,0)
  close(clear[2]*sx,1024);close(clear[3]*sz,896)
  const echo=strokes.find(s=>s.style==='#a4faff')
  assert.deepEqual(echo.path,route.map(f=>[f.x,f.z]))
  assert(strokes.some(s=>s.style==='#ffdf96'))
  assert.equal(strokes.at(-1).style,'#ff6442')
  if(post){
    close(arrows[0][3],3-post.r)
    assert.deepEqual(mask.filter(p=>p.length===5).map(p=>p.slice(0,3)),court.blocks.map(b=>[b.x,b.z,b.r]))
    for(const type of ['arc','circle']){
      m.warning.type=type;m.warning.radius=4.5
      fx.draw(game,STEP,type==='arc'?1.2:1.4,0)
      assert.equal(shadows.length,1)
      const [start,arc,end]=shadows[0]
      const half=Math.asin(post.r/3)
      close(arc[3],Math.PI/2-half);close(arc[4],Math.PI/2+half)
      for(const [a,b] of [start,end]){
        close(Math.hypot(a,b-3),post.r)
        close(a*a+b*(b-3),0)
      }
    }
  }
  const corners=court?mask.slice(0,8):[]
  for(const [u,v] of [[x,0],[-x,0],[0,z],[0,-z],...corners]){
    const px=sx*u+cx,pz=sz*v+cz
    assert(px>1&&px<1023&&pz>1&&pz<895)
    const world=plane.localToWorld(new T.Vector3((px/1024-.5)*16,(.5-pz/896)*14,0))
    close(world.x,u);close(world.z,v)
    if(u&&v)close(Math.abs(u)+Math.abs(v),x+z-court.cut+.55*Math.SQRT2)
  }
  if(!court){assert.equal(mask,null);assert.deepEqual(transform,[64,0,0,64,512,448])}
}

// A wall hit points back into play. A separate outward armour break tests
// the actual collisions with the chamfer and posts after the initial burst.
const chips=fragments(scene),mesh=scene.getObjectByName('Shattered plate')
const matrix=new T.Matrix4(),point=new T.Vector3(),verts=mesh.geometry.attributes.position
for(const court of courts){
  const {x,z,cut,blocks}=court
  const edge=[[x,0,-1,0],[0,-z,0,1],[x-cut/2,z-cut/2,-Math.SQRT1_2,-Math.SQRT1_2]]
  for(const b of blocks)edge.push([b.x+b.r,b.z,1,0])
  for(const [u,v,nx,nz] of edge)for(const kind of ['wall','rupture']){
    chips.reset()
    const ev={kind,x:u,z:v,angle:Math.atan2(-nx,-nz),contact:{x:u,y:1.18,z:v},value:0}
    if(kind==='wall'){
      ev.normal={x:nx,z:nz};ev.angle+=1
      close(Math.sin(wallNormal(ev)),-nx);close(Math.cos(wallNormal(ev)),-nz)
    }
    chips.add(ev)
    for(let tick=0;tick<18;tick++){
      chips.draw(1/15,court)
      if(!tick)assert(mesh.count>0)
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        const [px,,pz]=matrix.elements.slice(12)
        if(!tick&&kind==='wall'){
          assert((px-u)*nx+(pz-v)*nz>0)
          assert(Math.hypot(px-u,pz-v)<.6,'debris jumped back to the small room')
        }
        for(let j=0;j<verts.count;j++){
          point.fromBufferAttribute(verts,j).applyMatrix4(matrix)
          const a=Math.abs(point.x),b=Math.abs(point.z)
          assert(a<x+.55&&b<z+.55&&a+b<x+z-cut+.55*Math.SQRT2)
          for(const post of blocks)assert(Math.hypot(point.x-post.x,point.z-post.z)>post.r)
        }
      }
    }
  }
}
console.log('Court FX: floor coordinates, warning priority, pillar masks, legacy reset and debris envelopes passed')
