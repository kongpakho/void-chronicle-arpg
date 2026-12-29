import * as T from 'three'
import {basic,batch,box,glow,mesh,paint,PI,round,turn} from './art'
import {mulberry32} from '../../game/rng.js'
import {viaduct} from './viaduct'
import {CourtScenery} from './courtScenery'

// Seamless cloud bands on the inside of the sky cylinder. Low-frequency
// colour variation comes from a stack of progressively finer wrapped grids.
function midnight(){
  const random=mulberry32(73027)
  const map=paint(1024,256,c=>{
    const w=1024,h=256,clouds=new Float32Array(w*h)
    for(let s=8;s<=512;s*=2){
      const grid=Float32Array.from({length:s*s+1},()=>random()-.5)
      const scale=(8/s)**.6
      for(let y=0;y<h;y++){
        const row=s*y/h,top=Math.floor(row),v=T.MathUtils.smoothstep(row-top,0,1)
        for(let x=0;x<w;x++){
          const col=s*x/w,left=Math.floor(col),right=(left+1)%s
          const u=T.MathUtils.smoothstep(col-left,0,1)
          const lo=top*s,hi=(top+1)%s*s
          clouds[y*w+x]+=scale*T.MathUtils.lerp(
            T.MathUtils.lerp(grid[lo+left],grid[lo+right],u),
            T.MathUtils.lerp(grid[hi+left],grid[hi+right],u),v)
        }
      }
    }
    const image=c.createImageData(w,h)
    for(let i=0;i<w*h;i++){
      const y=Math.floor(i/w)/h
      const fog=T.MathUtils.smoothstep(y+clouds[i]*.23,.26,.68)
      const band=Math.max(0,1-Math.abs(y-.449+clouds[i]*.134)*10)**2
      const gleam=Math.max(0,1-Math.abs(y-.69)*5)
      const base=i*4
      image.data[base]=9+fog*22+gleam*23+band*9
      image.data[base+1]=14+fog*48+gleam*23+band*27
      image.data[base+2]=36+fog*86+gleam*26+band*24
      image.data[base+3]=255
    }
    c.putImageData(image,0,0)
    for(let i=0;i<1540;i++){
      c.globalAlpha=.1+random()*.59
      c.fillStyle='#b3eaff'
      c.fillRect(random()*w,random()*h*.64,.65,.65)
    }
  })
  map.wrapS=T.RepeatWrapping
  return new T.MeshBasicMaterial({map,side:T.BackSide,fog:false,depthWrite:false})
}

export function skyline(parent:T.Group,halo:T.Texture,layout=new CourtScenery()){
  const backdrop=mesh(parent,new T.CylinderGeometry(31,31,45,64,1,true),midnight(),0,-2.2,0)
  backdrop.renderOrder=-4
  const birds=viaduct(parent,halo,layout)
  const g=new T.Group();parent.add(g)
  const random=mulberry32(16432)
  const wall=basic(0x050f22),lead=basic(0x030918),trim=basic(0x12203a)
  const windows=basic(0xffb765),azure=basic(0x75bef7)
  for(let i=0;i<66;i++){
    const a=i*turn/66,r=14+random()*13,x=Math.sin(a)*r,z=Math.cos(a)*r
    if(z>11)continue
    const h=1.95+random()*4.3,w=.77+random()*.91,y=-4-random()*5
    const b=new T.Group();g.add(b);b.position.set(x,y,z);b.rotation.y=a+PI
    box(b,wall,0,-6,0,w,12,w)
    round(b,lead,0,h/2,0,.048,w*.81,h,8)
    round(b,trim,0,h,0,.014,.066,1.5,6)
    for(const y of [-.16,-.4,-2.49,-5.35])box(b,trim,0,y,0,w*1.084,.109,w*1.084)
    for(const side of [-1,1]){
      const x=side*w*.49
      round(b,lead,x,-1.95,w*.49,.124,.228,5.86,6)
      round(b,trim,x,1.21,w*.49,.013,.19,1.02,6)
      for(let k=0;k<7;k++){
        if(random()<.32)continue
        box(b,random()<.2?azure:windows,side*w*.171,-1.08-k*1.31,w*.51,.093,.61,.021)
      }
    }
    b.updateMatrix()
    for(const child of [...b.children]){
      child.applyMatrix4(b.matrix)
      g.add(child)
    }
    g.remove(b)
  }
  batch(g)
  const clouds=new T.Group()
  parent.add(clouds)
  for(let i=0;i<15;i++){
    const a=i*turn/15
    const plume=glow(clouds,halo,Math.sin(a)*14,-6-random()*2.5,Math.cos(a)*14,13,0x76e5ff,.26)
    plume.scale.x=22
  }
  return (t:number)=>{
    // Lift only the distant rooftops into view beyond the larger balcony.
    // The round moon, swifts, bridge arches and sky retain their proportions.
    g.scale.x=1+layout.x*.025
    g.position.y=layout.x*.18
    clouds.rotation.y=t*.013
    birds(t)
  }
}
