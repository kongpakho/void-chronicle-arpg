import type {Frame,Point} from './combat'

// The shop counter, anvil, herald, astrolabe and two wide stair plinths.
// Bounds include the player's boot clearance. The middle of the gate remains
// walkable, as does the passage across the square in front of the steps.
const edges=[-4.47,5.94,-4.04,4.94] as const
const walls=[
  [-5,-4.02,.43,3.58],[-5,-3.61,-3.49,-1.53],[-.76,.76,-5,-3.93],
  [3.68,7,.38,3.14],[.73,3.15,-5,-.99],[5.29,7,-5,-.36],[3,5.4,-5,-2.74],
] as const
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))

function slide(p:Point,dx:number,dz:number){
  let x=clamp(p.x+dx,edges[0],edges[1]),z=clamp(p.z+dz,edges[2],edges[3])
  for(let i=0;i<walls.length;i++){
    const r=walls[i]
    if(x<=r[0]||x>=r[1]||z<=r[2]||z>=r[3])continue
    if(p.x<=r[0])x=r[0]
    else if(p.x>=r[1])x=r[1]
    else z=p.z<=r[2]?r[2]:r[3]
  }
  p.x=x;p.z=z
}

// Taps on props stop at their nearest accessible face. The four corners
// of each obstacle also serve as waypoints for click-to-walk.
function onFloor(x:number,z:number){
  if(x<edges[0]||x>edges[1]||z<edges[2]||z>edges[3])return false
  return !walls.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3])
}
function clearLine(a:Point,b:Point){
  const dx=b.x-a.x,dz=b.z-a.z
  for(let i=0;i<walls.length;i++){
    const r=walls[i]
    if(Math.min(a.x,b.x)>=r[1]||Math.max(a.x,b.x)<=r[0]||
      Math.min(a.z,b.z)>=r[3]||Math.max(a.z,b.z)<=r[2])continue
    const xmin=dx?((dx>0?r[0]:r[1])-a.x)/dx:0
    const xmax=dx?((dx>0?r[1]:r[0])-a.x)/dx:1
    const zmin=dz?((dz>0?r[2]:r[3])-a.z)/dz:0
    const zmax=dz?((dz>0?r[3]:r[2])-a.z)/dz:1
    if(Math.min(xmax,zmax)>Math.max(xmin,zmin)+1e-6)return false
  }
  return true
}
const corners:Point[]=[]
for(const [left,right,back,front] of walls){
  for(const x of [left-.04,right+.04])for(const z of [back-.04,front+.04]){
    if(onFloor(x,z))corners.push({x,z})
  }
}
const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z)

export function townWalk(hero:Frame){
  const goal={x:0,z:0}
  const nodes=[hero,goal,...corners]
  const costs=new Float64Array(nodes.length),previous=new Int16Array(nodes.length)
  const seen=new Uint8Array(nodes.length),path:Point[]=[]
  let speed=0

  function target(x:number,z:number){
    path.length=0
    goal.x=clamp(x,edges[0],edges[1]);goal.z=clamp(z,edges[2],edges[3])
    if(!onFloor(goal.x,goal.z)){
      let best=Infinity
      function edge(px:number,pz:number){
        const d=Math.hypot(px-x,pz-z)
        if(d<best&&onFloor(px,pz)){goal.x=px;goal.z=pz;best=d}
      }
      for(const [left,right,back,front] of walls){
        const px=clamp(x,left,right),pz=clamp(z,back,front)
        edge(px,front);edge(px,back);edge(left,pz);edge(right,pz)
      }
      for(const corner of corners)edge(corner.x,corner.z)
    }
    if(clearLine(hero,goal)){path.push(goal);return}
    // A tiny visibility graph, searched only when a tap is obstructed.
    costs.fill(Infinity);costs[0]=0
    seen.fill(0)
    while(true){
      let next=-1
      for(let i=0;i<nodes.length;i++){
        if(!seen[i]&&costs[i]<(next<0?Infinity:costs[next]))next=i
      }
      if(next<0)return
      if(next===1)break
      seen[next]=1
      for(let j=1;j<nodes.length;j++){
        if(seen[j])continue
        const cost=costs[next]+distance(nodes[next],nodes[j])
        if(cost<costs[j]&&clearLine(nodes[next],nodes[j])){
          costs[j]=cost;previous[j]=next
        }
      }
    }
    for(let i=1;i;i=previous[i])path.push(nodes[i])
  }
  function stop(){
    path.length=0;speed=0
    if(hero.pose==='run'){hero.pose='idle';hero.age=0}
  }
  function walk(x:number,z:number,dt:number){
    const px=hero.x,pz=hero.z
    let input=Math.hypot(x,z)
    if(input>.1)path.length=0
    if(path.length){
      const point=path[path.length-1]
      x=point.x-px;z=point.z-pz;input=Math.hypot(x,z)
    }
    const pace=path.length?1:input>.1?Math.min(input,1):0
    speed+=(4.9*pace-speed)*(1-Math.exp(-dt*19))
    if(path.length&&input<=speed*dt+.001){
      hero.x=path[path.length-1].x;hero.z=path[path.length-1].z
      path.pop()
    }else if(pace&&input){
      const step=speed*dt/input
      slide(hero,x*step,z*step)
    }
    const moved=Math.hypot(hero.x-px,hero.z-pz)
    const pose=moved>.0001?'run':'idle'
    if(pose==='run')hero.yaw=Math.atan2(hero.x-px,hero.z-pz)
    if(pose!==hero.pose){hero.age=0;hero.pose=pose}
    hero.age+=dt
    return moved
  }
  return {target,stop,walk,get destination(){return path.length?goal:null}}
}
