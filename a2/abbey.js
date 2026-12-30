import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {box,round,mesh,batch,glow,panel} from '../src/three/echo/art.ts'

const {sin,cos,PI}=Math
const wetness=`
  uniform sampler2D relief;
  float water(vec2 uv){
    vec3 sampleStone=texture2D(relief,uv).rgb;
    float pool=1.-smoothstep(.543,.752,sampleStone.b+.13*(sampleStone.g-.69));
    return pool*smoothstep(.67,.956,sampleStone.r);
  }
`
async function loadAbbey(scene){
  const loader=new T.TextureLoader()
  const maps={}
  const [{scene:building}]=await Promise.all([
    new GLTFLoader().loadAsync('./a2/abbey.glb'),
    ...['flags','masonry','lichen'].flatMap(id=>(id==='lichen'?['Diffuse']:['Diffuse','nor_gl','arm']).map(async channel=>{
      const t=await loader.loadAsync('./a2/'+id+'-'+channel+'.webp')
      t.wrapS=t.wrapT=T.RepeatWrapping;t.flipY=false;t.anisotropy=4
      if(channel==='Diffuse')t.colorSpace=T.SRGBColorSpace
      maps[id+channel]=t
    }))
  ])
  function stone(color,id='masonry',roughness=.82,metalness=.08){
    const mat=new T.MeshStandardMaterial({color,map:maps[id+'Diffuse'],normalMap:maps[id+'nor_gl'],
      roughnessMap:maps[id+'arm'],aoMap:maps[id+'arm'],roughness,metalness,side:T.DoubleSide})
    mat.normalScale.setScalar(id==='flags'?.83:.78)
    return mat
  }
  const floor=stone(0xb3a89e,'flags',.84,.12)
  floor.onBeforeCompile=s=>{
    s.uniforms.relief={value:maps.flagsarm}
    s.fragmentShader=wetness+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float rain=water(vMapUv);
      float radius=length(vMapUv-.5)*32.;
      float track=1.-smoothstep(.065,.35,abs(radius-5.75));
      diffuseColor.rgb*=1.-track*.25;
      roughnessFactor=mix(roughnessFactor,.26,rain)+.055*track;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(.88,.96,1.04),.51)*(1.-.37*rain);
    `)
  }
  const luminous=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b),side:T.DoubleSide})
  const mats={
    Flags:floor,Nave:stone(0x737981),Ashlar:stone(0x96989b),Column:stone(0xb9b9b8),Trim:stone(0xc7bdab),Coping:stone(0xb0ada1),
    Bell:stone(0xbba796,'masonry',.8,.55),BellInside:stone(0x211a16,'masonry',.96,.09),
    Filigree:stone(0xb09876,'masonry',.48,.55),Crown:stone(0x906e4a,'masonry',.6,.62),
    RoseLead:new T.MeshStandardMaterial({color:0x251a13,metalness:.48,roughness:.54,side:T.DoubleSide}),
    Lantern:luminous(.31,.172,.066),
    Litter:new T.MeshStandardMaterial({map:maps.lichenDiffuse,color:0xc58d45,side:T.DoubleSide}),
    Leaf:new T.MeshStandardMaterial({map:maps.lichenDiffuse,color:0xacb348,side:T.DoubleSide}),
    Glass:luminous(1.46,.63,.14),Ember:luminous(1.32,.33,.061),Ivory:luminous(2.86,1.58,.57)
  }
  // Stone staining follows gravity across UV seams. Exposed bands catch the light.
  mats.BellInside.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight*=.36;\n#include <opaque_fragment>')
  }
  for(const id of ['Ashlar','Column','Trim','Coping','Bell','Crown','Filigree']){
    const mat=mats[id]
    const bronze=['Bell','Crown','Filigree'].includes(id)
    mat.onBeforeCompile=s=>{
      s.uniforms.moss={value:maps.lichenDiffuse}
      s.uniforms.bronze={value:bronze?1:0}
      s.vertexShader='varying vec3 site;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsite=(modelMatrix*vec4(position,1.)).xyz;')
      s.fragmentShader='varying vec3 site;uniform sampler2D moss;uniform float bronze;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec2 run=vec2(site.x+.81*site.z,site.y+.14*site.z);
        vec3 fleck=texture2D(moss,vMapUv*.84).rgb;
        float streak=texture2D(moss,run*vec2(.26,.049)).g;
        float salts=smoothstep(.135,.267,fleck.r)*smoothstep(.025,.15,streak);
        float wetFoot=1.-smoothstep(.04,.8,site.y);
        float damp=clamp(.31+wetFoot*.32+streak*2.-fleck.r*1.65,0.,1.);
        float growth=smoothstep(.17,.37,fleck.g+.48*streak+.038*wetFoot);
        vec3 patina=mix(vec3(.061,.071,.024),vec3(.028,.065,.052),bronze);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.39-damp*.68),patina,growth*.72);
        roughnessFactor=clamp(roughnessFactor-damp*.28+growth*.31,.26,1.);
        // Raking light reveals pale mineral crust on rain-exposed masonry.
        float exposed=(1.-bronze)*smoothstep(.18,.63,site.y);
        diffuseColor.rgb+=vec3(.054,.052,.046)*exposed*salts;
        roughnessFactor=mix(roughnessFactor,.31,.55*exposed*salts);
        // Soft contact under the fallen bell, restricted to the stair treads.
        vec2 offset=site.xz-vec2(-6.78,-7.91);
        float contact=1.-smoothstep(.58,2.14,length(offset*vec2(.92,1.14)));
        float shade=contact*(1.-smoothstep(1.05,1.32,site.y))*(1.-bronze);
        diffuseColor.rgb*=1.-shade*.89;
        roughnessFactor+=.26*shade+.13*bronze;
      `)
    }
  }
  building.traverse(n=>{
    if(!n.isMesh)return
    const id=n.material.name
    if(id==='Flags')maps.pavement=n.geometry
    n.material=mats[id]||n.material
    n.castShadow=!/Ironwork|Nave/.test(n.name)&&!['Flags','Glass','Ember','Ivory'].includes(id)
    n.receiveShadow=true
  })
  scene.add(building)
  return maps
}

function waterPlane(scene,maps){
  // The reflection follows the curved parapet exactly, including the cut-away corner.
  const surface=new T.BufferGeometry()
  // Collapse each north-south row to two boundary points on the flat water surface.
  const pos=maps.pavement.attributes.position,columns=new Map()
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=-pos.getZ(i)
    const pair=columns.get(x)
    if(pair){pair[0]=Math.min(pair[0],y);pair[1]=Math.max(pair[1],y)}
    else columns.set(x,[y,y])
  }
  const vertices=[],faces=[]
  for(const [x,[lo,hi]] of [...columns].sort(([a],[b])=>a-b)){
    const i=vertices.length/3
    vertices.push(x,lo,0,x,hi,0)
    if(i)faces.push(i-2,i,i-1,i-1,i,i+1)
  }
  surface.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  surface.setIndex(faces)
  const plane=new Reflector(surface,{textureWidth:1024,textureHeight:576,multisample:0,clipBias:.001})
  plane.rotation.x=-PI/2;plane.position.y=.021;scene.add(plane)
  const m=plane.material
  m.transparent=true;m.depthWrite=false;plane.renderOrder=1
  Object.assign(m.uniforms,{relief:{value:maps.flagsarm},nor:{value:maps.flagsnor_gl},clock:{value:0}})
  m.vertexShader='varying vec2 ground;\n'+m.vertexShader.replace('vUv =','ground = position.xy; vUv =')
  m.fragmentShader=wetness+`
    varying vec2 ground;uniform sampler2D nor,tDiffuse;varying vec4 vUv;uniform float clock;
    void main(){
      vec2 uv=.5+vec2(dot(ground,vec2(.904,.428)),dot(ground,vec2(.428,-.904)))/32.;
      float w=water(uv);
      vec2 grain=texture2D(nor,uv).rg-.5;
      vec2 cell=ground*2.3;
      float seed=fract(sin(dot(floor(cell),vec2(43.,72.)))*1674.);
      float age=fract(clock*1.64+seed*15.);
      vec2 d=fract(cell)-.5;
      float wave=exp(-abs(length(d)-age*.45)*94.)*(1.-age)*step(.78,seed);
      vec2 reflection=vUv.xy/vUv.w+grain*(.21-.154*w)+wave*d*.048;
      vec3 col=texture2D(tDiffuse,reflection).rgb;
      // Broad glints from the lit choir break up over small-scale ripples.
      vec3 incident=normalize(vec3(ground.x,0.,-ground.y)-cameraPosition);
      vec3 N=normalize(vec3(grain.x*.44,1.,grain.y*.44));
      vec3 reflected=reflect(incident,N);
      vec3 source=normalize(vec3(-6.53-ground.x,3.69,-10.36+ground.y));
      float glint=pow(max(0.,dot(reflected,source)),116.);
      float fresnel=pow(1.-abs(dot(incident,N)),3.);
      col+=glint*vec3(2.9,1.07,.22);
      gl_FragColor=vec4(min(col,vec3(4.))+wave*.31,.014+(.24+fresnel*.32)*w*w);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  return plane
}

function dial(scene,maps){
  const root=new T.Group();scene.add(root)
  const gold=new T.MeshStandardMaterial({color:0x9b7340,roughness:.56,metalness:.71})
  gold.onBeforeCompile=s=>{
    s.uniforms.oxide={value:maps.lichenDiffuse}
    s.vertexShader='varying vec2 brassUV;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbrassUV=position.xz*.54;')
    s.fragmentShader='uniform sampler2D oxide;varying vec2 brassUV;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float wear=smoothstep(.015,.19,texture2D(oxide,brassUV).g);
      diffuseColor.rgb*=.48+.83*wear;
      roughnessFactor=.69-.32*wear;
    `)
  }
  const dark=new T.MeshStandardMaterial({color:0x271d15,roughness:.81})
  for(const r of [5.68,5.82,.34,.56]){
    for(const [m,w,h] of [[dark,.036,.022],[gold,.014,.029]]){
      mesh(root,new T.RingGeometry(r-w,r+w,192),m,0,h,0).rotation.x=-PI/2
    }
  }
  for(let i=0;i<12;i++){
    const a=i*PI/6+.113
    for(const b of [a-.012,a+.012]){
      box(root,gold,5.37*sin(b),.026,5.37*cos(b),.045,.014,.54).rotation.y=b
    }
  }
  const ticks=[]
  for(let i=0;i<4;i++){
    const a=2-i*.23
    const t=box(scene,new T.MeshBasicMaterial({color:new T.Color(.31,2,1.84)}),5.39*sin(a),.063,5.39*cos(a),.059,.025,.47)
    t.rotation.y=a;ticks.push(t)
  }
  const hand=panel(root,gold,[[0,-1.28],[.13,-.9],[.05,-.64],[.05,3.28],[.2,3.56],[.1,3.85],[0,4.83],[-.1,3.85],[-.2,3.56],[-.05,3.28],[-.05,-.64],[-.13,-.9]],.048,0,.044,0)
  hand.rotation.set(-PI/2,0,-2.59)
  const inset=panel(root,dark,[[0,.32],[.019,3.31],[.13,3.56],[0,4.17],[-.13,3.56],[-.019,3.31]],.009,0,.104,0)
  inset.rotation.copy(hand.rotation)
  for(const r of [.092,.181]){
    mesh(root,new T.RingGeometry(r-.018,r+.018,40),dark,0,.145,0).rotation.x=-PI/2
  }
  round(root,gold,0,.085,0,.24,.3,.11,40)
  batch(root)
  return ticks
}

function mist(camera){
  return {uniforms:{eye:{value:camera.matrixWorld},lens:{value:camera.projectionMatrixInverse}},glsl:`
    uniform mat4 eye,lens;
    vec3 abbeyFog(vec3 color,vec2 uv,float depth){
      vec3 ray=mat3(eye)*(lens*vec4(uv*2.-1.,1.,1.)).xyz;
      float stepSize=min(depth,46.)/16.;
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
      vec3 fog=vec3(0.);
      for(int i=0;i<16;i++){
        vec3 p=eye[3].xyz+ray*((float(i)+jitter)*stepSize);
        float haze=smoothstep(9.,22.,length(p.xz))*(1.-smoothstep(-6.,8.,p.y));
        fog+=vec3(.00129,.00154,.00187)*haze;
        float z=p.z+10.36;
        if(z>0.&&z<10.){
          vec2 q=p.xy-vec2(-6.53,3.69)-vec2(.19,-.43)*z;
          float aperture=1.-smoothstep(1.3,2.45,length(q));
          float beam=.68+.32*sin(12.*atan(q.y,q.x));
          fog+=vec3(.027,.012,.002)*beam*aperture*exp(-z*.34);
        }
      }
      float vignette=1.-.19*smoothstep(.39,.73,length(uv-.5));
      vec3 lit=color+fog*stepSize;
      float lum=dot(lit,vec3(.213,.715,.072));
      // Retain silvery blacks without lifting the emissive glass.
      lit=mix(lit,vec3(lum),.20*(1.-smoothstep(.06,.29,lum)));
      return (lit+vec3(.0021,.002,.0017)*exp(-lum*33.))*vignette;
    }
  `}
}
export async function abbey(scene,art,halo,camera){
  const maps=await loadAbbey(scene)
  const mirror=waterPlane(scene,maps),ticks=dial(scene,maps)
  let seed=8191
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  scene.background=new T.Color(0x30353d)
  scene.fog=new T.FogExp2(0x484e59,.014)
  scene.environment=art.env;scene.environmentIntensity=.26
  const sky=new T.Group();scene.add(sky)
  const slate=new T.MeshStandardMaterial({color:0x767e8b,map:maps.masonryDiffuse,roughness:.84})
  const copper=new T.MeshStandardMaterial({color:0x444a52,map:maps.masonryDiffuse,metalness:.54,roughness:.62})
  const amber=new T.MeshBasicMaterial({color:0xdf9d57})
  for(let i=0;i<54;i++){
    const x=rnd()*57-28,z=-12-rnd()*23,h=rnd()*15-6,r=.68+rnd()*1.26
    round(sky,slate,x,h-12,z,r,r*1.24,24,8)
    round(sky,copper,x,h+r*1.85,z,.025,r*1.15,r*3.96,8)
    for(let k=0;k<8;k++){
      const a=k*PI/4,u=x+r*sin(a),v=z+r*cos(a)
      round(sky,slate,u,h-8,v,.124,.24,17,6)
      round(sky,copper,u,h+1.21,v,0,.18,1.6,6)
      if(k%2===0)box(sky,amber,x+r*.993*sin(a),h-1.47,z+r*.993*cos(a),.11,1.25,.11)
    }
  }
  for(let i=-6;i<8;i++){
    const x=i*3.68
    box(sky,slate,x,-9.2,-12.9,.92,21,1.32)
    box(sky,slate,x,.54,-12.9,3.69,.61,1.02)
    for(let j=0;j<9;j++)box(sky,copper,x+j*.41,1.06,-12.9,.12,.58,.2)
    box(sky,copper,x,1.36,-12.9,3.69,.12,.28)
    const arch=mesh(sky,new T.TorusGeometry(1.66,.29,6,20,PI),slate,x+1.84,-2.95,-12.9)
    arch.scale.y=1.93
  }
  for(let i=0;i<11;i++){
    const z=i*3.24-16
    box(sky,slate,15.1,-10,z,1.21,21,1.08)
    box(sky,slate,15.1,.12,z,1.13,.65,3.24)
    const arch=mesh(sky,new T.TorusGeometry(1.44,.28,6,20,PI),slate,15.1,-3.22,z+1.62)
    arch.scale.y=2.05;arch.rotation.y=PI/2
    round(sky,copper,15.1,1.63,z,.026,.55,2.61,6)
  }
  batch(sky)
  const hemi=new T.HemisphereLight(0xe3edff,0x897f72,.83)
  const moon=new T.DirectionalLight(0xdfebff,.63)
  moon.position.set(12.6,9.4,-6.7);moon.castShadow=true
  Object.assign(moon.shadow.camera,{top:13,bottom:-13,left:-13,right:13,near:.4,far:38})
  moon.shadow.mapSize.set(2048,2048);moon.shadow.normalBias=.017;moon.shadow.bias=-.00017
  const key=new T.DirectionalLight(0xffe1c2,1.19);key.position.set(-4,6,6)
  const fire=new T.SpotLight(0xffbc71,270,18,1.13,.79,1.75)
  fire.position.set(-6.53,3.69,-9.79);fire.target.position.set(-5.1,0,-2.8)
  fire.castShadow=true;fire.shadow.mapSize.set(1024,1024);fire.shadow.bias=-.0004;fire.shadow.normalBias=.017
  const spill=new T.SpotLight(0xffa656,51,12,.32,.76,1.72)
  spill.position.set(-7.8,3.36,-6.97);spill.target.position.set(-6.94,0,-2.78)
  scene.add(spill,spill.target)
  const bounce=new T.PointLight(0xffb268,31,10,1.75)
  bounce.position.set(-5.84,2.24,-7.12)
  scene.add(bounce)
  const rim=new T.DirectionalLight(0xd4e0ff,.36)
  rim.position.set(2,4,-12)
  scene.add(hemi,moon,key,fire,fire.target,rim)
  for(const [x,z] of [[-3.82,-5.85],[-8.7,-5.8],[-8.9,.35],[9.49,.72],[6.38,-5.72],[-1.25,-6.96]]){
    glow(scene,halo,x,.24,z+.28,.91,0xff962d,.42)
    const light=new T.PointLight(0xffab55,1.19,2.16)
    light.position.set(x,.53,z+.32);scene.add(light)
  }
  const rain=new Float32Array(1450*6)
  const layers=new T.BufferGeometry(),attr=new T.BufferAttribute(rain,3)
  layers.setAttribute('position',attr)
  const streaks=new T.LineSegments(layers,new T.LineBasicMaterial({color:0xc9edff,transparent:true,opacity:.047,depthWrite:false}))
  streaks.frustumCulled=false;scene.add(streaks)
  const drops=Array.from({length:1450},()=>[rnd()*26-13,rnd()*13,rnd()*19-10])
  function update(t,charge,low,reduced){
    mirror.visible=!low&&!scene.userData.echoLowPower
    mirror.material.uniforms.clock.value=reduced?0:t
    fire.intensity=reduced?270:270+3*sin(t*16)+2*sin(t*9)
    moon.castShadow=fire.castShadow=!low
    ticks.forEach((m,i)=>m.visible=charge*4>=i+1)
    streaks.visible=!reduced
    if(reduced)return
    const count=low?375:1450
    for(let i=0;i<count;i++){
      const [x,h,z]=drops[i],y=13-(h+17*t)%13,j=6*i
      rain[j]=x+y*.14;rain[j+1]=y;rain[j+2]=z
      rain[j+3]=rain[j]+.017;rain[j+4]=y+.12;rain[j+5]=z
    }
    attr.needsUpdate=true
    layers.setDrawRange(0,count*2)
  }
  update.volume=mist(camera)
  return update
}
