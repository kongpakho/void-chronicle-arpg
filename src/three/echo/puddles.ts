import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import type {Art} from './art'
import {mulberry32} from '../../game/rng.js'

// Water in the side aisles is several metres below the playable floor.
// Broad crossed waves suggest the window light without another reflection.
export function cistern(parent:T.Object3D,art:Art){
  const uniforms={clock:{value:0},stone:{value:art.textures.stone.normalMap},aisle:{value:9.37}}
  const material=new T.ShaderMaterial({
    name:'Flooded aisles',uniforms,
    vertexShader:/* glsl */`
      varying vec2 water;
      void main(){
        water=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec2 water;
      uniform float clock,aisle;
      uniform sampler2D stone;
      void main(){
        vec2 uv=water*vec2(.14,.29);
        vec2 n=texture2D(stone,uv+clock*vec2(.016,-.018)).rg-.5;
        vec2 w=texture2D(stone,uv.yx*.61+clock*vec2(-.028,.021)).rg-.5;
        float ripple=sin(water.y*13.+clock*.83+n.x*4.+w.y*3.);
        float wave=abs(w.x+n.y+.073*ripple);
        float strip=1.-smoothstep(.24,2.9,abs(abs(water.x)-aisle+(.55*n.x+.09*ripple)));
        vec3 colour=vec3(.004,.017,.033);
        colour+=vec3(.005,.092,.136)*strip*(.37+.52*ripple+.74*wave);
        colour+=vec3(.155,.351,.413)*strip*smoothstep(.26,.51,wave);
        gl_FragColor=vec4(colour,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const pool=new T.Mesh(new T.PlaneGeometry(38,36),material)
  pool.rotation.x=-Math.PI/2
  pool.position.y=-3.25
  pool.renderOrder=2
  parent.add(pool)
  return (clock:number,offset=0)=>{uniforms.clock.value=clock;uniforms.aisle.value=9.37+offset}
}

// A fixed, multi-scale height field determines where water collects. Generate
// it once so all devices get the same irregular shoreline without per-pixel fBm.
function waterTable(){
  const n=256, w=n*n, height=new Float32Array(w)
  const random=mulberry32(6047)
  for(let size=8,weight=.57;size<=n;size*=2,weight*=.62){
    const noise=Float32Array.from({length:(size+1)**2},()=>random()-.5)
    for(let y=0;y<n;y++){
      const fy=y*size/n,ty=fy%1,gy=Math.floor(fy)
      for(let x=0;x<n;x++){
        const fx=x*size/n,tx=fx%1,i=gy*(size+1)+Math.floor(fx),j=i+size+1
        const a=noise[i]*(1-tx)+noise[i+1]*tx
        const b=noise[j]*(1-tx)+noise[j+1]*tx
        height[y*n+x]+=(a*(1-ty)+b*ty)*weight
      }
    }
  }
  const map=new T.DataTexture(
    Uint8Array.from(height,h=>Math.max(0,Math.min(255,Math.round((h+.5)*255)))),
    n,n,T.RedFormat,
  )
  map.minFilter=map.magFilter=T.LinearFilter
  map.wrapS=map.wrapT=T.MirroredRepeatWrapping
  map.needsUpdate=true
  return map
}

const vertexShader=/* glsl */`
  varying vec2 ground;
  uniform vec2 coverage;
  #ifndef STILL_WATER
    uniform mat4 textureMatrix;
    varying vec4 reflected;
  #endif
  void main(){
    #ifndef STILL_WATER
      reflected=textureMatrix*vec4(position,1.);
    #endif
    ground=(uv-.5)*coverage+.5;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const fragmentShader=/* glsl */`
  uniform sampler2D surface, heightField;
  varying vec2 ground;
  uniform float clock;
  #ifndef STILL_WATER
    varying vec4 reflected;
    uniform sampler2D tDiffuse;
  #endif
  void main(){
    vec2 st=ground*vec2(4.,3.5);
    vec2 n=texture2D(surface,st).xy-.5;
    float depth=texture2D(heightField,ground).r+dot(n,vec2(.06,-.12));
    if(depth<.433)discard;
    float pool=smoothstep(.433,.659,depth);
    float fringe=1.-smoothstep(.002,.018,abs(depth-.514));
    float ripple=0.;
    #ifdef STILL_WATER
      // The direct path uses the same shoreline without a scene capture
      // or the drop simulation. Broad, broken highlights follow the paving.
      float glint=sin(39.*st.y+5.*st.x+clock*1.13+7.*n.x);
      vec3 shine=vec3(.035,.063,.108)+vec3(.091,.133,.161)*smoothstep(.61,1.,glint);
    #else
      // Stagger drops across the nave and fade the rings inside each cell.
      vec2 cell=ground*vec2(6.4,5.6);
      float seed=fract(sin(dot(floor(cell),vec2(43.4,77.7)))*43758.5453);
      vec2 delta=fract(cell)-vec2(.4+.2*seed,.5+.09*sin(seed*50.));
      float age=fract(.39*clock+seed);
      float wave=length(delta)-age*.525;
      ripple=sin(wave*162.)*(1.-smoothstep(.008,.085,abs(wave)))*(1.-smoothstep(.2,.67,age));
      vec2 offset=delta*ripple*.032+n*mix(.026,.009,pool);
      offset.y+=.0012*sin(ground.y*201.+ground.x*43.+clock*1.6);
      vec3 shine=min(texture2D(tDiffuse,reflected.xy/reflected.w+offset).rgb,vec3(1.65));
    #endif
    vec3 silver=vec3(.64,.82,1.)*(.21*max(0.,ripple)+.103*fringe);
    gl_FragColor=vec4(shine+silver+vec3(.005,.012,.023),.46*pool+.13*fringe);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function puddles(scene:T.Scene,art:Art,paving?:T.MeshStandardMaterial){
  const coverage=new T.Vector2(1,1)
  const surfaces={surface:{value:art.textures.stone.normalMap},heightField:{value:waterTable()},clock:{value:0},coverage:{value:coverage}}
  // Darken porous stone in the same depressions as the reflective water.
  // Leave dry mortar rough so highlights break naturally at the shoreline.
  if(paving?.map){
    const repeat=paving.map.repeat.clone()
    paving.onBeforeCompile=shader=>{
      shader.uniforms.wetMap=surfaces.heightField
      shader.uniforms.tiling={value:repeat}
      shader.fragmentShader='uniform sampler2D wetMap; uniform vec2 tiling;\n'+
        shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          float waterLevel=texture2D(wetMap,vMapUv/tiling).r;
          float wetness=smoothstep(.36,.63,waterLevel);
          diffuseColor.rgb*=mix(1.,.67,wetness);
          roughnessFactor=mix(clamp(roughnessFactor,.42,.88),.274,wetness);
        `)
    }
  }
  const geometry=new T.PlaneGeometry(15.22,13.27)
  function attach(surface:T.Mesh){
    surface.rotation.x=-Math.PI/2
    surface.position.y=.021
    surface.renderOrder=1
    scene.add(surface)
  }
  let mirror:Reflector|undefined,ready=false
  function reflectiveSurface(){
    const plane=new Reflector(geometry,{
      // Clip projected decals slightly above the water to prevent a second
      // distorted copy of the warning guides in the reflection.
      textureWidth:576,textureHeight:344,clipBias:-.0065,multisample:0,
      shader:{
        name:'Chapel reflections',vertexShader,fragmentShader,
        uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},
      },
    })
    const material=plane.material as T.ShaderMaterial
    const reflect=plane.onBeforeRender
    plane.onBeforeRender=function(...args){
      if(ready&&scene.userData.echoReflectionDue===false&&!plane.forceUpdate)return
      reflect.apply(plane,args)
      ready=true
    }
    Object.assign(material.uniforms,surfaces)
    material.transparent=true
    material.depthWrite=false
    attach(plane)
    return plane
  }
  const low=new T.Mesh(geometry,new T.ShaderMaterial({
    name:'Chapel ripples',defines:{STILL_WATER:1},vertexShader,fragmentShader,
    uniforms:surfaces,depthWrite:false,transparent:true,
  }))
  attach(low)
  const mobile=matchMedia('(pointer: coarse)').matches
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
  return (time:number,show:boolean,width=1,depth=1)=>{
    const simple=mobile||scene.userData.echoLowPower===true
    surfaces.clock.value=reducedMotion?0:time
    // Keep a metre of paving, wetness and droplets aligned, including on the
    // still-water path. Scaling the reflector leaves its capture size fixed.
    if(coverage.x!==width||coverage.y!==depth){
      coverage.set(width,depth)
      low.scale.set(width,depth,1)
      ready=false
    }
    // Don't allocate the virtual camera or half-float target on direct-only
    // devices. Force a fresh capture after every transition to the nave.
    if(show&&!simple)mirror??=reflectiveSurface()
    else ready=false
    if(mirror){
      mirror.visible=show&&!simple
      mirror.scale.copy(low.scale)
    }
    low.visible=show&&simple
  }
}
