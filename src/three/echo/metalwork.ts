import * as T from 'three'

// World steel is diamond tread plate. Armour and weapons instead share a
// seamless, deterministic set of hammered metal maps. Generate it only once.
const width=256
const wrap=(x:number,y:number)=>(x&255)+(y&255)*width
const clamp=T.MathUtils.clamp

function metalMap(name:string,rgba:Uint8Array) {
  const tex=new T.DataTexture(rgba,width,width,T.RGBAFormat)
  tex.name=name
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.generateMipmaps=true
  tex.anisotropy=2
  tex.needsUpdate=true
  return tex
}

function hammer() {
  const count=width*width
  let seed=19673
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  // Periodic value noise. Stretch the last layer along the grinding direction.
  function layer(w:number,h=w) {
    const grid=Float32Array.from({length:w*h},rand)
    const field=new Float32Array(count)
    for(let y=0;y<width;y++){
      const v=y*h/width, row=Math.floor(v), b=v-row, t=b*b*(3-2*b)
      const lo=row*w,hi=(row+1)%h*w
      for(let x=0;x<width;x++){
        const u=x*w/width, left=Math.floor(u), right=(left+1)%w, a=u-left, s=a*a*(3-2*a)
        const p=grid[lo+left]*(1-s)+grid[lo+right]*s
        const q=grid[hi+left]*(1-s)+grid[hi+right]*s
        field[y*width+x]=p+(q-p)*t
      }
    }
    return field
  }
  const cloud=layer(5), scale=layer(13), pits=layer(43), grind=layer(124,9)
  const height=new Float32Array(count), cut=new Float32Array(count), burr=new Float32Array(count)
  // A score exposes a polished lip on one side and gathers oxide in the
  // trough. Groups of short parallel cuts follow the same glancing blow.
  for(let i=0;i<106;i++){
    const x=rand()*width,y=rand()*width,angle=rand()*Math.PI
    const dx=Math.cos(angle),dy=Math.sin(angle),length=6+Math.round(rand()**2*54)
    const lines=1+Math.floor(rand()**2*3)
    for(let n=0;n<lines;n++){
      const steps=Math.round(length*(1-.18*n)),start=rand()*7
      for(let j=0;j<steps;j++){
        const u=x+dx*(j+start)-dy*n*3,v=y+dy*(j+start)+dx*n*3
        const a=wrap(Math.floor(u),Math.floor(v))
        const b=wrap(Math.floor(u-dy),Math.floor(v+dx))
        const depth=Math.sin(Math.PI*j/steps)*(1-.24*n)
        cut[a]=Math.max(cut[a],depth)
        burr[b]=Math.max(burr[b],depth)
      }
    }
  }
  const colour=new Uint8Array(count*4),roughness=new Uint8Array(count*4),normal=new Uint8Array(count*4)
  for(let i=0;i<count;i++) {
    const wear=clamp(.56*cloud[i]+.48*scale[i]+.24*pits[i]-.14,0,1)
    const oxide=clamp((wear-.43)*1.8,0,1)
    const grain=rand()-.5
    const base=clamp(.99-.33*wear-.26*oxide+.11*grain+.112*(grind[i]-.5)+burr[i]*.37-cut[i]*.24,.24,1)
    const shine=clamp(.45+.44*wear+.16*oxide-.32*burr[i]+.21*cut[i]+.08*grain,.31,1)
    const k=i*4
    colour[k]=base*255
    colour[k+1]=base*(255-oxide*21)
    colour[k+2]=base*(255-oxide*34)
    roughness[k+1]=shine*255
    colour[k+3]=roughness[k+3]=normal[k+3]=255
    height[i]=cloud[i]*.67+scale[i]*.45+pits[i]*.2+grind[i]*.043+grain*.032-cut[i]*.31+burr[i]*.12
  }
  for(let y=0;y<width;y++)for(let x=0;x<width;x++) {
    const k=wrap(x,y)*4
    const dx=height[wrap(x-1,y)]-height[wrap(x+1,y)]
    const dy=height[wrap(x,y-1)]-height[wrap(x,y+1)]
    const inv=1/Math.sqrt(1+dx*dx+dy*dy)
    normal[k]=Math.round((dx*inv+1)*127.5)
    normal[k+1]=Math.round((dy*inv+1)*127.5)
    normal[k+2]=Math.round((inv+1)*127.5)
  }
  return {
    map:metalMap('Burnishing',colour),
    normalMap:metalMap('Hammer marks',normal),
    roughnessMap:metalMap('Scoring and tarnish',roughness)
  }
}

let shared:ReturnType<typeof hammer>|undefined
export function forged(color:number,roughness:number,metalness:number) {
  shared??=hammer()
  return new T.MeshStandardMaterial({...shared,color,roughness,metalness})
}

// The darkest areas of the rigs can face away from both key lights. A
// restrained reflection from the sky keeps overlapping plates legible.
// Use the existing normal and grind maps, without another texture sample.
export function armourMetal(color:number,roughness:number,metalness:number){
  const mat=forged(color,roughness,metalness)
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
      'float rim = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);',
      'float worn = 1.0 - smoothstep(0.21, 0.42, roughnessFactor);',
      'vec3 sky = mix(vec3(.065, .081, .128), vec3(.25, .34, .5), normal.y * .5 + .5);',
      'outgoingLight += diffuseColor.rgb * (.125 + worn * .116);',
      'outgoingLight += sky * rim * rim * (.19 + worn * .33);',
      '#include <opaque_fragment>'
    ].join('\n'))
  }
  return mat
}
