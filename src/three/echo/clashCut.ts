import * as T from 'three'
import type {Event} from './combat'

const gold=new T.Color(0xffa329).multiplyScalar(3.55)
const frost=new T.Color(0x35cfff).multiplyScalar(3.1)
const violet=new T.Color(0x996eff).multiplyScalar(2.75)
const white=new T.Color(0xfff7df).multiplyScalar(5.1)
const ice=new T.Color(0xcaffff).multiplyScalar(4.62)
const tau=2*Math.PI
const {smoothstep}=T.MathUtils
export const crosscut=(e:Event)=>e.kind==='flashcut'||e.kind==='intercept'
export const split=(e:Event)=>e.kind==='rupture'||(e.kind==='hit'&&!e.ghost&&!e.blocked&&
  (e.art==='verdict'||e.art==='smash'&&e.combo!==1))

// An in-world fan of tapered slivers, with one transparent draw for all
// contacts. Local X is horizontal, Y follows the combat camera's pitch.
// The Z offset curls each sliver around the actual contact surface.
export function clashCut(scene:T.Scene){
  const capacity=320
  const attr=(size:number)=>new T.BufferAttribute(new Float32Array(capacity*4*size),size).setUsage(T.DynamicDrawUsage)
  const points=attr(3),colours=attr(4)
  const path=new T.BufferGeometry(),faces=[]
  for(let i=0;i<capacity*4;i+=4)faces.push(i,i+1,i+2,i+1,i+3,i+2)
  path.setIndex(faces);path.setAttribute('position',points);path.setAttribute('color',colours)
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
    blending:T.AdditiveBlending,depthWrite:false,forceSinglePass:true,fog:false})
  const mesh=new T.Mesh(path,material)
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=7;mesh.name='Clash facets'
  scene.add(mesh)
  const center=new T.Vector3()
  let count=0,gain=1
  function vertex(i:number,x:number,y:number,z:number,c:T.Color,alpha:number){
    points.setXYZ(i,center.x+x,center.y+.763*y+.646*z,center.z-.646*y+.763*z)
    colours.setXYZW(i,c.r,c.g,c.b,alpha*gain)
  }
  function blade(x:number,y:number,z:number,a:number,left:number,right:number,w:number,
    body:T.Color,core:T.Color,alpha:number){
    if(count>=capacity||alpha<=0)return
    const i=count++*4,s=Math.sin(a),c=Math.cos(a)
    vertex(i,x-c*left,y-s*left,z,body,0)
    vertex(i+1,x-s*w,y+c*w,z+.014,core,alpha)
    vertex(i+2,x+s*w,y-c*w,z,body,alpha*.91)
    vertex(i+3,x+c*right,y+s*right,z,body,0)
  }
  function arc(a:number,r:number,s:number,fade:number,tone:T.Color,core:T.Color,n:number){
    const c=Math.cos(a),v=Math.sin(a)
    for(let k=0;k<n;k++){
      if(count>=capacity)return
      for(let j=0;j<2;j++){
        const u=(k+j)/n,span=(u-.5)*2,bulge=1-span*span
        const x=span*r,y=s*(.14*span-.39*bulge)*r
        const depth=.14+.26*bulge
        const w=.058*bulge*(.51+u)*fade
        const i=count*4+j*2
        vertex(i,c*x-v*y,v*x+c*y,depth,core,fade*.88)
        vertex(i+1,c*x-v*(y+s*w),v*x+c*(y+s*w),depth,tone,fade*.14)
      }
      count++
    }
  }
  function draw(e:Event,u:number,low:boolean,warning:boolean){
    const p=e.contact??e
    center.set(p.x,(e.contact?.y??1.16)+.06,p.z+.087)
    const clash=e.kind==='intercept',cold=e.kind==='flashcut',verdict=e.art==='verdict'
    const tone=cold?frost:verdict&&!clash?violet:gold,core=cold?ice:white
    const a=cold?.19*Math.cos(e.angle):clash?.36+.41*Math.sin(e.angle):
      verdict?1.13+.21*Math.sin(e.angle):1.62+.12*Math.cos(e.angle)
    const fade=1-smoothstep(u,.02,.59)
    const length=cold?2.23:clash?1.27:verdict?1.83:1.52
    const tail=length*(.76+.51*u),lead=length*(1.15+.76*u)
    gain=warning?.59:1
    if(fade>0){
      // A very thin incandescent edge, coloured penumbra and offset thread.
      const width=(cold?.028:.049)*(.62+.38*fade)
      blade(0,0,0,a,tail,lead,width*3.7,tone,tone,fade*.139)
      blade(0,0,.018,a,tail,lead,width,tone,core,fade)
      blade(0,0,.029,a,tail*.83,lead*.92,width*.37,core,core,fade)
      blade(0,.108+.13*u,0,a-.06,tail*.8,lead*.76,.011,tone,core,.74*fade)
      if(clash){
        // A forged four-point star. Two short bevels split the long axis.
        blade(0,0,.014,a+Math.PI/2,.77,.91,.077,tone,white,fade)
        for(const s of [-1,1]){
          blade(0,0,.02,a+s*.72,.41,.53,.044,tone,white,fade*.83)
        }
      }else if(e.kind==='rupture'){
        blade(0,0,.038,a-1.18,.94,.69,.056,gold,white,.89*fade)
      }else if(cold){
        blade(0,0,.035,a-.67,.71,1.22,.026,frost,ice,.87*fade)
      }
      if(crosscut(e)||verdict){
        for(const s of [-1,1]){
          arc(a+s*(cold?.31:.82),(.68+.63*u)*(cold?1.64:1.21),s,fade,
            s>0?frost:tone,core,low?9:18)
        }
      }
    }

    // The caller's clock is the combat clock: these prisms hang at the
    // impact while hit stop runs, then shear along the two outgoing edges.
    const n=low?7:crosscut(e)?17:10
    for(let i=0;i<n;i++){
      const side=i%2?1:-1,j=(i*.618034)%1
      const theta=a+(side<0?Math.PI:0)+(j-.5)*(cold?.79:2.64)
      const distance=.21+j*.42+u*(1.19+.86*Math.sin(i*57))
      const x=Math.cos(theta)*distance,y=Math.sin(theta)*distance-u*u*.86
      const z=.06+.27*Math.sin(i*1.9+u)
      const len=.054+.137*j
      const shine=1-smoothstep(u,.12,.69+.3*j)
      blade(x,y,z,theta+u*side*.71,len*(1+u*3),len*.65,.013+.023*j,tone,core,shine)
    }
  }
  function flush(){
    path.setDrawRange(0,count*6);mesh.visible=count>0
    if(count)for(const a of [points,colours]){
      a.clearUpdateRanges()
      a.addUpdateRange(0,count*4*a.itemSize)
      a.needsUpdate=true
    }
    count=0
  }
  flush()
  return {draw,flush}
}

export function contactTrace(c:CanvasRenderingContext2D,e:Event,u:number,warning:boolean){
  const p=e.contact??e,from=e.origin??e,cold=e.kind==='flashcut'
  const dx=p.x-from.x,dz=p.z-from.z
  const length=Math.min(cold?5:2.6,Math.hypot(dx,dz))
  c.save();c.translate(p.x,p.z);c.rotate(-Math.atan2(dx,dz))
  c.globalAlpha=(warning?.27:.75)*(1-u)**2
  c.beginPath()
  for(const s of [-1,1]){
    c.moveTo(s*.059,.51);c.lineTo(0,0);c.lineTo(s*.048,-length*.59);c.lineTo(0,-length)
    c.moveTo(0,.28);c.lineTo(s*.26,0);c.lineTo(0,-.28)
  }
  c.lineWidth=.083;c.strokeStyle='#111625';c.stroke()
  c.lineWidth=.032;c.strokeStyle=cold?'#74f3ff':'#ffdc86';c.stroke()
  c.restore()
}
