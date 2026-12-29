import * as T from 'three'

const {sin,cos}=Math
const turn=2*Math.PI

// Ribbons, cracks and bevelled shards share one indexed draw. Work in metres
// in each attack's own basis, with +Z pointing from the caster to the target.
export function weaponMesh(scene:T.Scene,halo:T.Texture){
  const root=new T.Group()
  root.name='武器光跡'
  root.visible=false
  scene.add(root)
  const geometry=new T.BufferGeometry()
  const attribute=(n:number)=>new T.BufferAttribute(new Float32Array(4096*n),n).setUsage(T.DynamicDrawUsage)
  const pos=attribute(3),tint=attribute(4)
  const index=new T.BufferAttribute(new Uint16Array(18432),1).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',tint)
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
    transparent:true,vertexColors:true,blending:T.AdditiveBlending,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fog:false
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=2
  root.add(mesh)
  const glows=Array.from({length:4},()=>{
    const spot=new T.Sprite(new T.SpriteMaterial({
      map:halo,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false
    }))
    root.add(spot)
    return spot
  })
  let rock:T.Mesh<T.IcosahedronGeometry,T.MeshBasicMaterial>|undefined
  let u=0,v=0,s=0,c=1,n=0,j=0,l=0,low=false
  function begin(minimal:boolean){
    n=j=l=0
    low=minimal
    if(rock)rock.visible=false
  }
  function place(x:number,z:number,yaw=0){
    u=x;v=z;s=sin(yaw);c=cos(yaw)
  }
  function put(x:number,y:number,z:number,color:T.Color,alpha:number){
    pos.setXYZ(n,u+c*x+s*z,y,v-s*x+c*z)
    tint.setXYZW(n,color.r,color.g,color.b,alpha)
    return n++
  }
  function tri(a:number,b:number,d:number){
    index.array[j++]=a;index.array[j++]=b;index.array[j++]=d
  }
  // A section through a tapered ribbon, invisible at both edges.
  function rib(i:number,x:number,y:number,z:number,dx:number,dy:number,dz:number,color:T.Color,alpha:number){
    const first=put(x-dx,y-dy,z-dz,color,0)
    put(x,y,z,color,alpha)
    put(x+dx,y+dy,z+dz,color,0)
    if(i)for(let k=first;k<first+2;k++){
      tri(k-3,k-2,k)
      tri(k,k-2,k+1)
    }
  }
  function arc(x:number,y:number,z:number,r:number,w:number,col:T.Color,alpha:number,
    start=0,length=turn,tilt=0){
    if(alpha<=.001||r<=.001)return
    const steps=Math.max(6,Math.ceil(Math.abs(length)*(low?3.5:7)))
    for(let i=0;i<=steps;i++){
      const t=i/steps,a=start+length*t,dx=sin(a),dz=cos(a)
      const edge=length===turn?1:Math.sqrt(Math.max(0,sin(Math.PI*t)))
      const width=edge*w
      rib(i,x+dx*r,y+dx*tilt,z+dz*r,dx*width,tilt*width*.6,dz*width,col,alpha*edge)
    }
  }
  // A faceted diamond with a longitudinal ridge. Unlike flat billboards,
  // these stay legible when a thrust points along the camera's line of sight.
  function shard(x:number,y:number,z:number,dx:number,dy:number,dz:number,w:number,
    col:T.Color,alpha:number,cut=.48){
    const h=Math.hypot(dx,dz),len=Math.hypot(h,dy)
    if(len<.001||w<=.0001||alpha<=.001)return
    const ax=h?w*dz/h:w,az=h?-w*dx/h:0
    const bx=-az*dy/len,by=-h*w/len,bz=ax*dy/len
    const a=put(x,y,z,col,.36*alpha)
    put(x+dx,y+dy,z+dz,col,.69*alpha)
    x+=dx*cut;y+=dy*cut;z+=dz*cut
    put(x+ax,y,z+az,col,.21*alpha)
    put(x+bx,y+by,z+bz,col,.51*alpha)
    put(x-ax,y,z-az,col,.26*alpha)
    put(x-bx,y-by,z-bz,col,alpha)
    for(let i=0;i<4;i++){
      const p=a+2+i,q=a+2+(i+1)%4
      tri(a,p,q);tri(a+1,q,p)
    }
  }
  function glow(x:number,y:number,z:number,r:number,col:T.Color,alpha:number){
    if(l>=(low?1:glows.length)||alpha<=.001)return
    const spot=glows[l++]
    spot.visible=true
    spot.material.color.copy(col)
    spot.material.opacity=alpha
    spot.scale.set(r,r,1)
    spot.position.set(u+c*x+s*z,y,v-s*x+c*z)
  }
  // The three meteors have disjoint flight windows. A single cold, solid
  // stone under the hot additive wake gives each impact a readable mass.
  function meteor(x:number,y:number,z:number,age:number){
    if(!rock){
      const geo=new T.IcosahedronGeometry(.43,1)
      const p=geo.getAttribute('position')
      const colors=new T.BufferAttribute(new Float32Array(3*p.count),3)
      for(let i=0;i<p.count;i++){
        const k=1+.14*sin(31*p.getX(i)+19*p.getY(i)+17*p.getZ(i))
        p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*k)
        const shade=.5+.5*cos(Math.floor(i/3)*47)
        colors.setXYZ(i,.09+.47*shade,.025+.09*shade,.19+.81*shade)
      }
      geo.setAttribute('color',colors)
      rock=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true}))
      root.add(rock)
    }
    rock.visible=true
    rock.position.set(u+c*x+s*z,y,v-s*x+c*z)
    rock.rotation.set(.13*age,.05*age,age*.17)
  }
  function upload(buffer:T.BufferAttribute,count:number){
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0,count*buffer.itemSize)
    buffer.needsUpdate=true
  }
  function finish(){
    for(let i=l;i<glows.length;i++)glows[i].visible=false
    root.visible=!!(j||l||rock?.visible)
    geometry.setDrawRange(0,j)
    if(j){
      upload(pos,n);upload(tint,n);upload(index,j)
    }
  }
  function dispose(){
    root.removeFromParent()
    geometry.dispose()
    mesh.material.dispose()
    for(const glow of glows)glow.material.dispose()
    rock?.geometry.dispose()
    rock?.material.dispose()
  }
  return {root,begin,place,rib,arc,shard,glow,meteor,finish,dispose}
}
