import * as T from 'three'
import {mesh, turn} from './art'
import type {Role} from './knight'

export type Attach = (name:string)=>T.Group
export type Outfit = Exclude<Role, 'hound'>
type Section = [height:number, width:number, depth:number, centreZ?:number, scallop?:number]
export const sides = [-1, 1]

type Rib=[y:number,halfWidth:number,ridgeZ:number,edgeZ:number,edgeRise?:number]

// A longitudinal keel, a shallow compound curve towards both flanks and a
// swept hem. Work on each face separately to keep a crisp ridge highlight.
// Ribs are specified bottom to top; the front is +Z.
export function embossed(p:T.Group,m:T.Material,ribs:Rib[],steps=5){
  const xyz:number[]=[],uv:number[]=[],indices:number[]=[]
  for(const s of sides)for(const [row,[y,w,spine,edge,lift=0]] of ribs.entries()){
    for(let i=0;i<=steps;i++){
      const u=i/steps,a=xyz.length/3,b=a+steps+1
      const x=s*w*u,h=y+lift*u*(.62+.38*u)
      xyz.push(x,h,spine+(edge-spine)*u*(.37+.63*u))
      uv.push(.5+x*1.8,h*2)
      if(i===steps||row===ribs.length-1)continue
      if(s>0)indices.push(a,a+1,b,b,a+1,b+1)
      else indices.push(a,b,a+1,b,b+1,a+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return mesh(p,g,m)
}

// Step-cut gemstone with a small table and a separate polished girdle.
export function gem(p:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
  const profile=[new T.Vector2(.72,0),new T.Vector2(1,.19),new T.Vector2(.54,.91),new T.Vector2(.001,1)]
  const g=new T.LatheGeometry(profile,8).toNonIndexed()
  g.computeVertexNormals()
  const stone=mesh(p,g,m,x,y,z)
  stone.rotation.x=Math.PI/2
  stone.scale.set(w,d,h)
  return stone
}

// Each section is an ellipse with an optional scalloped lip. Successive sections
// overlap slightly to form articulated plate, with facets catching the key light.
export function plate(parent:T.Group, material:T.Material, sections:Section[], flutes=0, sides=flutes?32:16) {
  const xyz:number[] = [], uv:number[] = [], faces:number[] = []
  for (let row=0; row<sections.length; row++) {
    const [y,w,d,z=0,lip=0] = sections[row]
    for (let i=0; i<=sides; i++) {
      // Four samples per flute keep a slope either side of the crest. A
      // two-sample zigzag cancels out when smooth normals are generated.
      const theta=turn*i/sides, ridge=1-flutes*(.5-.5*Math.cos(theta*8))**2
      const height=y+lip*Math.cos(theta*2)
      xyz.push(Math.sin(theta)*w*ridge, height, z+Math.cos(theta)*d*ridge)
      uv.push(i/sides,height*1.7)
      if (i===sides || row===sections.length-1) continue
      const a=row*(sides+1)+i, b=a+sides+1
      faces.push(a,a+1,b,b,a+1,b+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  // Weld the lighting across the UV seam, particularly on the helmet front.
  const normal=g.attributes.normal
  for(let row=0;row<sections.length;row++){
    const a=row*(sides+1), b=a+sides
    const x=normal.getX(a)+normal.getX(b),y=normal.getY(a)+normal.getY(b),z=normal.getZ(a)+normal.getZ(b)
    const s=1/(Math.hypot(x,y,z)||1)
    normal.setXYZ(a,x*s,y*s,z*s)
    normal.setXYZ(b,x*s,y*s,z*s)
  }
  return mesh(parent,g,material)
}

export function jewel(p:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h=w,d=w){
  const n=mesh(p,new T.OctahedronGeometry(1),m,x,y,z)
  n.scale.set(w,h,d)
  return n
}

export function arc(p:T.Group,m:T.Material,x:number,y:number,z:number,r:number,wire:number){
  // Avoid spending the same tessellation on a tiny cuff and a boss core.
  const count=r<.04?12:r<.074?16:r<.125?22:28
  return mesh(p,new T.TorusGeometry(r,wire,r<.074?4:5,count),m,x,y,z)
}

// A pressed compass rose. One high central boss, a crease down each point and
// a recessed valley either side produce alternating bright and dark facets.
export function star(p:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h=w,d=.015) {
  const xyz=[0,0,d],uv=[.5,.5],index:number[]=[]
  for(let i=0;i<16;i++){
    const a=turn*i/16,r=i%2?.219:i%4?.56:1,u=r*Math.cos(a),v=r*Math.sin(a)
    xyz.push(w*u,h*v,i%2?0:d*.29)
    uv.push(.5+u*.5,.5+v*.5)
    index.push(0,i+1,(i+1)%16+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  const faces=g.toNonIndexed()
  faces.computeVertexNormals()
  return mesh(p,faces,m,x,y,z)
}
