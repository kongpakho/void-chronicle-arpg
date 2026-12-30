import type {Point} from './combat.ts'

type Island = Point & {r:number}
export type Court = Point & {
  cut:number
  slideContact?:boolean
  blocks:readonly Island[]
  pads:readonly Island[]
}
export const originalBounds={x:6.35,z:5.35}
// These are limits on the centre of a combatant, in the same metres as blade
// reach. Both the chamfer and the cover are shared by AI, skills and scenery.
export const courts:readonly Court[]=[
  {x:9.8,z:9.35,cut:2.2,blocks:[{x:-4.95,z:-2.4,r:.93},{x:4.95,z:2.57,r:.93}],pads:[]},
  {x:13.2,z:7.25,cut:3.3,blocks:[{x:-5.8,z:-.72,r:.87},{x:5.8,z:1.18,r:.87}],
    pads:[{x:-3.25,z:4.1,r:1.35},{x:8.55,z:-3.65,r:1.35}]},
  {x:11.5,z:10.6,cut:6,blocks:[],pads:[
    {x:-5.45,z:-1.75,r:2.08},{x:5.45,z:1.75,r:2.08},{x:0,z:-6.4,r:1.88},{x:0,z:6.4,r:1.88}]}
]
type Terrain=Court|null|undefined
const eps=1e-7

export function confine(c:Terrain,p:Point,r=.39):Point|undefined{
  const edge=c??originalBounds
  const x=p.x,z=p.z
  p.x=Math.max(-edge.x,Math.min(edge.x,x))
  p.z=Math.max(-edge.z,Math.min(edge.z,z))
  if(c){
    const excess=(Math.abs(p.x)+Math.abs(p.z)-(c.x+c.z-c.cut))*.5
    if(excess>0){
      p.x-=Math.sign(p.x)*excess
      p.z-=Math.sign(p.z)*excess
    }
    for(const b of c.blocks){
      const dx=p.x-b.x,dz=p.z-b.z,d2=dx*dx+dz*dz
      if(d2>=(b.r+r)**2)continue
      const d=Math.sqrt(d2)
      p.x=b.x+(d>eps?dx/d:1)*(b.r+r)
      p.z=b.z+(d>eps?dz/d:0)*(b.r+r)
    }
  }
  if(x===p.x&&z===p.z)return
  const n=Math.hypot(p.x-x,p.z-z)
  if(n>eps)return {x:(p.x-x)/n,z:(p.z-z)/n}
}

// First intersection of an oriented unit ray with the expanded post.
// Sliding along it, or starting on the surface and leaving, is always legal.
function entry(b:Island,p:Point,ux:number,uz:number,r:number){
  const x=b.x-p.x,z=b.z-p.z,along=x*ux+z*uz
  if(along<=eps)return Infinity
  const q=(b.r+r)**2-(x*uz-z*ux)**2
  return q>eps?Math.max(0,along-Math.sqrt(q)):Infinity
}
export function rayLimit(c:Terrain,p:Point,yaw:number,range:number,r=0){
  if(!c?.blocks.length)return range
  const ux=Math.sin(yaw),uz=Math.cos(yaw)
  for(const b of c.blocks)range=Math.min(range,entry(b,p,ux,uz,r))
  return range
}
export function blocked(c:Terrain,p:Point,to:Point,r=0){
  if(!c?.blocks.length)return false
  const x=to.x-p.x,z=to.z-p.z,d=Math.hypot(x,z)
  if(d<=eps)return false
  for(const b of c.blocks)if(entry(b,p,x/d,z/d,r)<d-eps)return true
  return false
}
export function travel(c:Terrain,p:Point,dx:number,dz:number,r=.39):Point|undefined{
  let normal:Point|undefined
  if(c?.blocks.length){
    // Sweep first. A long dash must not leap through a column even if both
    // endpoints happen to be on the floor. Keep the tangential movement.
    for(let pass=0;pass<c.blocks.length;pass++){
      const d=Math.hypot(dx,dz)
      if(d<eps)break
      const ux=dx/d,uz=dz/d
      let near=d,post:Island|undefined
      for(const b of c.blocks){
        const t=entry(b,p,ux,uz,r)
        if(t<near-eps){near=t;post=b}
      }
      if(!post)break
      p.x+=near*ux;p.z+=near*uz
      const x=p.x-post.x,z=p.z-post.z,n=Math.hypot(x,z)
      if(n<eps)break
      normal={x:x/n,z:z/n}
      const dot=normal.x*ux+normal.z*uz
      dx=(ux-dot*normal.x)*(d-near)
      dz=(uz-dot*normal.z)*(d-near)
    }
  }
  p.x+=dx;p.z+=dz
  return confine(c,p,r)??normal
}

// Resolve only the inward component. Keep the direction of tangential
// movement, and give a wall-blocked fighter's share to the free fighter.
export function slideContact(c:Court,player:Point,foe:Point,range:number,braced:boolean){
  const x=player.x-foe.x,z=player.z-foe.z,d=Math.hypot(x,z)
  if(d>=range)return
  const nx=d>eps?x/d:0,nz=d>eps?z/d:1
  const push=(range-d)*(braced?1:.76)
  travel(c,player,nx*push,nz*push)
  if(!braced){
    const left=range-Math.hypot(player.x-foe.x,player.z-foe.z)
    if(left>eps)travel(c,foe,-nx*left,-nz*left,range-.39)
  }
  const dx=player.x-foe.x,dz=player.z-foe.z,now=Math.hypot(dx,dz)
  if(now>=range-eps)return
  // A planted boss against a bevel cannot move backwards. Find the
  // nearest valid point on its contact circle instead of pushing out of bounds.
  const angle=Math.atan2(now>eps?dx:nx,now>eps?dz:nz)
  for(let j=0;j<=96;j++){
    const a=angle+Math.ceil(j/2)*(j%2?1:-1)*Math.PI/48
    const q={x:foe.x+Math.sin(a)*range,z:foe.z+Math.cos(a)*range}
    if(!confine(c,q)){player.x=q.x;player.z=q.z;return}
  }
}

// Visibility graph of the two outlying columns. Cache it by body radius.
// A straight walk, the overwhelmingly common case, never builds this graph.
const length=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z)
function build(c:Court,r:number){
  const pts:Point[]=[]
  for(const b of c.blocks)for(let i=0;i<16;i++){
    const a=i*Math.PI/8,d=(b.r+r+.06)/Math.cos(Math.PI/16)
    pts.push({x:b.x+d*Math.cos(a),z:b.z+d*Math.sin(a)})
  }
  const cost=pts.map(a=>pts.map(b=>blocked(c,a,b,r)?Infinity:length(a,b)))
  for(let k=0;k<pts.length;k++)for(const row of cost)for(let j=0;j<pts.length;j++)
    row[j]=Math.min(row[j],row[k]+cost[k][j])
  return {pts,cost,ends:new Float64Array(pts.length)}
}
const cache=new WeakMap<Court,Map<number,ReturnType<typeof build>>>()
export function route(c:Terrain,from:Point,to:Point,r=.39):Point{
  if(!c||!blocked(c,from,to,r))return to
  const goal={x:to.x,z:to.z}
  confine(c,goal,r)
  if(!blocked(c,from,goal,r))return goal
  let graphs=cache.get(c)
  if(!graphs){graphs=new Map();cache.set(c,graphs)}
  let graph=graphs.get(r)
  if(!graph){graph=build(c,r);graphs.set(r,graph)}
  const {pts,cost,ends}=graph
  for(let j=0;j<pts.length;j++)ends[j]=blocked(c,pts[j],goal,r)?Infinity:length(pts[j],goal)
  let best=Infinity,waypoint=goal
  for(let i=0;i<pts.length;i++){
    if(blocked(c,from,pts[i],r))continue
    const start=length(from,pts[i])
    if(start<.025)continue
    for(let j=0;j<pts.length;j++){
      const d=start+cost[i][j]+ends[j]
      if(d<best){best=d;waypoint=pts[i]}
    }
  }
  return waypoint
}
