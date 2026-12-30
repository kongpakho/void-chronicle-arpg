import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {box,mesh,round,batch,metal,basic,glow,paint,tube,turn} from '../src/three/echo/art.ts'
const {sin,cos,PI}=Math
function group(p,x=0,y=0,z=0){
  const g=new T.Group();p.add(g);g.position.set(x,y,z);return g
}
const ring=(p,m,x,y,z,r,w)=>mesh(p,new T.TorusGeometry(r,w,6,80),m,x,y,z)
const band=(p,m,x,y,z,r,w)=>{const n=ring(p,m,x,y,z,r,w);n.rotation.x=PI/2;return n}
function rose(){
  return paint(1024,1024,c=>{
    c.translate(512,512)
    const grd=c.createRadialGradient(0,0,0,0,0,512)
    for(const [i,color] of [[0,'#fffad4'],[.36,'#ffad48'],[.78,'#ffdb85'],[1,'#ad411a']])grd.addColorStop(i,color)
    c.fillStyle=grd;c.fillRect(-512,-512,1024,1024)
    c.strokeStyle='#24110b'
    for(let i=0;i<64;i++){
      c.rotate(turn/64)
      c.lineWidth=3
      c.beginPath();c.moveTo(0,80);c.lineTo(i%2?9:-9,506);c.stroke()
      c.fillStyle=i%3?'#eb5a103c':'#8e38105e'
      c.beginPath();c.moveTo(0,137);c.lineTo(32,322);c.lineTo(0,364);c.fill()
    }
    for(const r of [90,130,395,440,486,506]){
      c.lineWidth=r===395?18:9;c.beginPath();c.arc(0,0,r,0,turn);c.stroke()
    }
    for(let i=0;i<16;i++){
      c.rotate(turn/16);c.lineWidth=21
      c.beginPath();c.moveTo(0,105)
      c.bezierCurveTo(-26,150,-123,298,0,387);c.bezierCurveTo(123,298,26,150,0,105);c.stroke()
      c.lineWidth=6
      for(let j=0;j<5;j++){c.beginPath();c.arc(0,464,19,0,turn);c.stroke();c.rotate(turn/80)}
      c.beginPath();c.moveTo(0,398);c.lineTo(0,501);c.stroke()
    }
    c.beginPath();c.arc(0,0,58,0,turn);c.stroke()
  })
}

function puddles(scene,art){
  const mirror=new Reflector(new T.PlaneGeometry(18,15),{textureWidth:640,textureHeight:360,multisample:0,clipBias:.001})
  mirror.rotation.x=-PI/2;mirror.position.y=.008;scene.add(mirror)
  const mat=mirror.material
  mat.transparent=true;mat.depthWrite=false;mirror.renderOrder=1
  mat.uniforms.grain={value:art.textures.rock.map}
  mat.uniforms.nor={value:art.textures.stone.normalMap}
  mat.uniforms.clock={value:0}
  mat.vertexShader='varying vec2 ground;\n'+mat.vertexShader.replace('vUv =','ground = uv; vUv =')
  mat.fragmentShader=`varying vec2 ground;
  uniform sampler2D grain,nor; uniform float clock;
  uniform sampler2D tDiffuse;varying vec4 vUv;
  void main(){
    vec2 stone=texture2D(nor,ground*5.).rg-.5;
    float pool=texture2D(grain,ground*2.3).g;
    vec2 cell=ground*vec2(37.,31.);
    float age=fract(clock*1.5+fract(sin(dot(floor(cell),vec2(43.,72.)))*1674.));
    vec2 d=fract(cell)-.5;
    float wave=exp(-abs(length(d)-age*.39)*120.)*(1.-age);
    vec2 uv=vUv.xy/vUv.w+stone*.033+wave*d*.034;
    vec3 col=texture2D(tDiffuse,uv).rgb;
    float wet=smoothstep(.035,.22,pool);
    gl_FragColor=vec4(min(col,vec3(3.))+wave*.18,.045+.25*wet);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
  return mirror
}
export function belfry(scene,art,halo){
  let seed=8191
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  scene.background=new T.Color(0x28394e)
  scene.fog=new T.FogExp2(0x304154,.029)
  scene.environment=art.env;scene.environmentIntensity=.29
  const stone=art.surface('stone',0x737780,.09,.87,2,2),trim=art.surface('rock',0x6e7883,.13,.78)
  const dark=art.surface('rock',0x494849,.15,.83),brass=metal(0x976c40,.54,.72)
  const bronze=art.surface('rust',0xe9ac70,.63,.55,3,2),iron=metal(0x393537,.67,.56)
  const lit=new T.MeshBasicMaterial({color:new T.Color(4.7,1.85,.43)})
  const votive=basic(0xffd79d),root=group(scene),flags=group(scene)
  // Broken bond masonry with real joints, bevel shading, and varying UV origins.
  const pavement=art.surface('stone',0x656470,.18,.88)
  pavement.normalScale.set(.68,.68)
  box(root,dark,0,-.18,0,18,.32,15)
  for(let j=-10;j<=10;j++){
    let x=-9
    while(x<8.99){
      const w=Math.min(9-x,.69+rnd()*.85)
      if(w<.055)break
      const block=box(flags,pavement,x+w/2,-.075,j*.716,w-.018,.15,.7)
      const uv=block.geometry.attributes.uv,off=rnd(),v=rnd()
      for(let i=0;i<uv.count;i++)uv.setXY(i,off+uv.getX(i)*w/3.2,v+uv.getY(i)*.22)
      x+=w
    }
  }
  batch(flags)
  const floor=group(scene)
  for(const [r,w] of [[.38,.038],[.57,.017],[5.56,.018],[5.72,.047],[5.84,.009],[6.35,.013]])band(floor,brass,0,.022,0,r,w)
  const ticks=[]
  for(let i=0;i<120;i++){
    const a=i*turn/120,big=i%10===0
    const tick=box(floor,brass,5.4*sin(a),.028,5.4*cos(a),big?.072:.019,.032,big?.51:.11)
    tick.rotation.y=a
    if(big){
      for(const d of [-.022,.022])box(floor,brass,5.4*sin(a+d),.024,5.4*cos(a+d),.026,.026,.45).rotation.y=a+d
      box(floor,brass,5*sin(a),.025,5*cos(a),.115,.04,.115).rotation.y=a+PI/4
    }
  }
  for(let i=0;i<4;i++){
    const a=2-i*.23
    const t=box(scene,basic(0x84f9fe),5.39*sin(a),.063,5.39*cos(a),.059,.025,.47)
    t.rotation.y=a;ticks.push(t)
  }
  const a=1.05
  for(const side of [-1,1]){
    const l=side===1?4.56:1.32
    box(floor,brass,side*sin(a)*l/2,.058,side*cos(a)*l/2,.098,.046,l).rotation.y=a
    for(const s of [-1,1])box(floor,brass,side*sin(a)*(l-.36),.055,side*cos(a)*(l-.36),.063,.05,.84).rotation.y=a+s*.38
    band(floor,brass,side*sin(a)*l*.71,.062,side*cos(a)*l*.71,.21,.036)
  }
  round(floor,brass,0,.064,0,.28,.34,.11,40)
  batch(floor)
  const mirror=puddles(scene,art)
  const candles=group(scene)
  function cluster(x,y,z,count=4){
    for(let j=0;j<count;j++){
      const dx=x+(rnd()-.5)*.55,dz=z+(rnd()-.5)*.42,h=.12+rnd()*.34
      round(candles,votive,dx,y+h/2,dz,.042,.06,h,9)
      mesh(candles,new T.OctahedronGeometry(.046),lit,dx,y+h+.066,dz).scale.y=2
    }
    glow(scene,halo,x,y+.36,z,1.45,0xff963f,.74)
  }
  function pillar(x,z,h){
    round(root,stone,x,h/2,z,.36,.46,h,10)
    for(let i=0;i<8;i++){
      const a=i*PI/4
      round(root,trim,x+sin(a)*.4,h/2,z+.4*cos(a),.084,.11,h,7)
    }
    for(const [y,r,w] of [[.16,.87,.32],[.42,.73,.21],[.69,.58,.32],[.92,.64,.105],[1.1,.54,.07],[h-.5,.55,.14],[h-.28,.67,.24],[h,.81,.32]])
      round(root,trim,x,y,z,r*.93,r,w,8)
    for(const y of [.57,1.02,h-.4])round(root,brass,x,y,z,.56,.56,.044,12)
  }
  function arch(x,z,w,y,height){
    for(const s of [-1,1])for(const r of [0,.21,.39]){
      const path=[]
      for(let j=0;j<=10;j++){
        let t=j/10
        path.push([x+s*(w/2+r)*(1-t*t),y+height*t+r*1.32,z])
      }
      tube(root,r===.21?dark:trim,path,r===.21?.205:.096,16)
    }
  }
  // Choir and buttresses
  for(let j=0;j<7;j++)box(root,stone,-5.7,.12*j,-6.55-j*.4,7.8,.23,.415)
  box(root,stone,-5.7,4,-9.32,8,9,.69)
  for(const x of [-9.15,-2.25,3.5,9.25])pillar(x,-8.65,5.3)
  arch(-5.7,-8.62,6.9,5.3,4.8)
  for(const x of [.625,6.375])arch(x,-8.65,5.75,5.3,4.45)
  const windowMat=new T.MeshBasicMaterial({map:rose(),color:new T.Color(1.98,1.38,.77)})
  mesh(root,new T.CircleGeometry(2.65,80),windowMat,-5.65,3.92,-8.85)
  for(let i=0;i<4;i++)ring(root,i===1?brass:trim,-5.65,3.92,-8.75,2.64+i*.15,.088)
  glow(scene,halo,-5.65,3.9,-8.1,10.2,0xff922a,.39)
  for(const s of [-1,1]){
    for(let j=-3;j<=3;j++){
      const x=s*8.48,z=j*2.15
      box(root,stone,x,.14,z,.58,.28,2.15)
      if(j!==1)box(root,trim,x,1,z,.48,.17,2.15)
      for(let i=-2;i<=2;i++)if(j!==1)round(root,stone,x,.62,z+i*.42,.09,.147,.72,8)
      if(j%2===0){pillar(x,z,j===2?4.35:2.2);cluster(x-s*.77,0,z)}
    }
    for(let i=0;i<42;i++){
      const x=s*(7.45+rnd()*1.2),z=rnd()*13-6.5
      mesh(root,new T.DodecahedronGeometry(.06+rnd()*.2),dark,x,.085,z).rotation.y=rnd()*5
    }
  }
  for(let i=0;i<12;i++){
    const x=-1.45+i*.94
    if(i===5||i===6)continue
    box(root,stone,x,.15,-7.15,.95,.31,.62)
    box(root,trim,x,1.04,-7.15,.93,.159,.54)
    for(const d of [-.23,.23])round(root,stone,x+d,.67,-7.15,.1,.144,.78,8)
  }
  for(const x of [-7.7,-3.05,-2.52])for(const j of [1,4,6])cluster(x,.12*j+.12,-6.55-j*.4)
  for(const x of [1,4.5,7])cluster(x,1.14,-7.1)
  // A cast bronze bell with a visible hollow lip and broken zigzag seam.
  const bell=group(scene,-5.68,2.21,-6.86)
  bell.rotation.set(-1.05,.27,.64)
  const profile=[[1.65,-1.22],[1.74,-1.12],[1.72,-1],[1.48,-.87],[1.29,-.58],[1.08,.08],[.94,1.03],[.89,1.16],[.6,1.31],[0,1.34],[0,1.12],[.78,1],[.9,.14],[1.16,-.55],[1.49,-1.22],[1.65,-1.22]]
  mesh(bell,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),72),bronze)
  for(const [r,y] of [[1.72,-1.13],[1.51,-.88],[1.27,-.47],[1.22,-.33],[.99,.79],[.98,.95],[.92,1.12]])
    band(bell,brass,0,y,0,r,.035)
  for(let i=0;i<32;i++){
    const a=i*PI/16
    box(bell,brass,1.08*sin(a),.27,1.08*cos(a),.084,.27,.063).rotation.set(-.17,a,.49,'YXZ')
  }
  round(bell,iron,0,-.22,0,.079,.12,2.5)
  mesh(bell,new T.SphereGeometry(.29,18,12),iron,0,-1.48,0)
  ring(bell,brass,0,1.51,0,.29,.1)
  tube(bell,iron,[[0,-1.23,1.71],[.23,-.86,1.5],[.06,-.68,1.39],[.28,-.31,1.2],[.15,.12,1.1]],.042)
  // Soot inside the bell and a ragged fracture visible from the main camera.
  const lining=[[1.48,-1.219],[1.142,-.55],[.885,.14],[.77,1],[0,1.11]]
  const black=metal(0x181415,.83,.15);black.side=T.DoubleSide
  mesh(bell,new T.LatheGeometry(lining.map(p=>new T.Vector2(...p)),64),black)
  for(const side of [-1,1]){
    tube(bell,black,[[side*1.72,-1.14,.18],[side*1.53,-.85,.03],[side*1.4,-.71,.23],[side*1.31,-.46,.06],[side*1.11,-.1,.34]],.026)
  }
  batch(bell,true)
  // Suspended chains and hanging winter ivy at the edges of the playable area.
  const ivy=[0x394a31,0x506048,0x222d22].map(c=>metal(c,.84,.01))
  for(const x of [-8.1,-1.71,3,7.68]){
    for(let j=0;j<28;j++){
      const link=mesh(root,new T.TorusGeometry(.091,.022,4,10),iron,x,1.3+j*.227,-7.7)
      link.scale.y=1.67;link.rotation.y=(j%2)*1.31
    }
    for(let i=0;i<300;i++){
      const leaf=mesh(root,new T.OctahedronGeometry(.088),ivy[i%3],x+rnd()*1.4-.7,rnd()**2*1.7,-7.15+rnd()*.55)
      leaf.scale.set(1.15,.45,1.67);leaf.rotation.set(rnd()*4,rnd()*6,rnd())
    }
  }
  // Long lancets and moulded buttresses against the hazy city beyond.
  for(const x of [.625,6.375]){
    for(const s of [-1,1]){
      const mid=x+1.14*s
      round(root,trim,mid,1.52,-8.38,.139,.175,3.04,9)
      round(root,trim,mid,3.24,-8.38,.27,.19,.42,9)
      arch(mid+s*.97,-8.36,1.94,3.44,2.32)
    }
  }
  for(const x of [-9.35,-2.27,3.51,9.24]){
    for(const dx of [-.75,.75])round(root,dark,x+dx,2.23,-8.66,.135,.195,4.5,9)
    for(let j=0;j<6;j++)box(root,trim,x,.42+j*.77,-8.75,1.29,.68,1.08)
  }
  // Chipped buttress plinths, gold strips and a scattering of fallen slate.
  for(const side of [-1,1]){
    for(const z of [-5.5,-2.15,2.16,5.44]){
      const x=8.24*side
      for(const y of [.32,.8,1.05,1.17])box(root,trim,x,y,z,.68,.085,.7)
      box(root,dark,x,.72,z,.49,1.41,.49)
      round(root,brass,x,1.46,z,.24,.33,.16,8)
      round(root,iron,x,1.93,z,.008,.27,.86,8)
    }
    for(let i=0;i<160;i++){
      const z=rnd()*13-6.5,x=side*(Math.min(7.7,10.7-Math.abs(z))+.48+rnd()*.98)
      const piece=mesh(root,new T.DodecahedronGeometry(.027+.115*rnd()),i%3?dark:trim,x,.039,z)
      piece.scale.y=.38;piece.rotation.y=rnd()*turn
    }
  }
  // Stone UVs are projected along each face to keep masonry at a consistent scale.
  for(const piece of root.children){
    if(!piece.isMesh||piece.material!==stone&&piece.material!==trim&&piece.material!==dark)continue
    const {uv,normal,position}=piece.geometry.attributes
    if(!uv)continue
    const u=rnd(),v=rnd()
    for(let i=0;i<uv.count;i++){
      const a=Math.abs(normal.getX(i))>.67?position.getZ(i):position.getX(i)
      const b=Math.abs(normal.getY(i))>.67?position.getZ(i):position.getY(i)
      uv.setXY(i,u+a*.28,v+b*.28)
    }
  }
  // Tangled trailing stems below the balustrades break the straight skyline.
  for(let j=0;j<27;j++){
    const s=j%2?1:-1,x=s*8.27,z=(j*4.77)%13-6.5
    const path=[[x,1.15,z],[x-s*.31,.89,z+.09],[x-s*.49,.62,z-.12],[x-s*.57,.07,z-.28]]
    tube(root,ivy[2],path,.021,8)
    for(let k=0;k<30;k++){
      const f=rnd(),leaf=mesh(root,new T.OctahedronGeometry(.088),ivy[k%3],x-s*f*.7,1.14-f,z+(rnd()-.5)*.56-f*.32)
      leaf.rotation.set(rnd(),rnd()*5,rnd()*2);leaf.scale.set(1,.19,1.36)
    }
  }
  batch(root,true);batch(candles)
  const shaftMap=paint(128,512,c=>{
    const f=c.createLinearGradient(0,0,0,512)
    f.addColorStop(0,'#ffb25861');f.addColorStop(1,'#ffb25800')
    c.fillStyle=f;c.fillRect(0,0,128,512);c.globalCompositeOperation='destination-in'
    const g=c.createLinearGradient(0,0,128,0)
    g.addColorStop(0,'#fff0');g.addColorStop(.5,'#ffff');g.addColorStop(1,'#fff0')
    c.fillStyle=g;c.fillRect(0,0,128,512)
  })
  const shaft=new T.MeshBasicMaterial({map:shaftMap,transparent:true,opacity:.43,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  for(let i=0;i<5;i++){
    const beam=mesh(scene,new T.PlaneGeometry(.3+rnd()*1.35,8.1),shaft,-5.1+i*.6,2.36,-5.48)
    beam.rotation.set(-.95,0,.46)
  }
  const distant=group(scene),slate=basic(0x111724),roof=basic(0x0b101c)
  for(let i=0;i<120;i++){
    const a=(rnd()-.5)*3.6,r=15+rnd()*33,x=r*sin(a),z=-r*cos(a)
    const y=-7+rnd()*9,w=.28+rnd()*1.02
    box(distant,slate,x,y-10,z,w*1.4,20,w*1.4)
    for(const s of [-1,1]){
      round(distant,slate,x+s*w*.66,y-5,z+w*.59,.12,.175,11,6)
      round(distant,roof,x+s*w*.66,y+1.36,z+w*.59,.004,.225,1.95,6)
    }
    box(distant,roof,x,y-.2,z,w*1.59,.18,w*1.58)
    round(distant,roof,x,y+w*1.65,z,.015,w,w*3.45,6)
    if(i%3===0)for(let j=0;j<3;j++)box(distant,basicWindow,x-.28+j*.28,y-1,z+w*.71,.076,.39,.04)
  }
  for(let i=0;i<8;i++){
    const x=i*3-3,y=-1.55+i*.42
    box(distant,slate,x,y-6,-13.4,1.15,12,1.5)
    for(const dx of [-.53,.53])round(distant,roof,x+dx,y-4.6,-12.73,.11,.18,10,6)
    if(i!==4){
      const bridge=mesh(distant,new T.TorusGeometry(1.5,.35,8,24,PI),slate,x+1.5,y-1.7,-13.4)
      bridge.scale.y=1.35
      box(distant,slate,x+1.5,y+.5,-13.4,3.2,.54,1.46).rotation.z=.137
    }
  }
  batch(distant)
  const hemi=new T.HemisphereLight(0xcadfff,0x6b5353,.81)
  const moon=new T.DirectionalLight(0xbcd9ff,2.76)
  moon.position.set(6,11,-5);moon.castShadow=true
  Object.assign(moon.shadow.camera,{top:12,bottom:-12,left:-12,right:12,near:.4,far:36})
  moon.shadow.mapSize.set(2048,2048);moon.shadow.normalBias=.023;moon.shadow.bias=-.00024
  const key=new T.DirectionalLight(0xffdeb5,1.24);key.position.set(-4,6,6)
  const fire=new T.PointLight(0xff9e45,105,15,1.7);fire.position.set(-5,3.6,-5.8)
  scene.add(hemi,moon,key,fire)
  const rain=new Float32Array(1450*6)
  const layers=new T.BufferGeometry(),attr=new T.BufferAttribute(rain,3)
  layers.setAttribute('position',attr)
  const streaks=new T.LineSegments(layers,new T.LineBasicMaterial({color:0xc9edff,transparent:true,opacity:.19,depthWrite:false}))
  streaks.frustumCulled=false;scene.add(streaks)
  const ripples=new T.InstancedMesh(new T.RingGeometry(.95,1,20),new T.MeshBasicMaterial({color:0xadcde8,transparent:true,opacity:.27,depthWrite:false}),135)
  const dummy=new T.Object3D();dummy.rotation.x=-PI/2;scene.add(ripples)
  const drops=Array.from({length:1450},()=>[rnd()*22-11,rnd()*13,rnd()*19-10])
  return (t,charge,low,reduced)=>{
    mirror.visible=!low;mirror.material.uniforms.clock.value=reduced?0:t
    fire.intensity=reduced?57:60+3*sin(t*16)+2*sin(t*9)
    moon.castShadow=!low
    ticks.forEach((m,i)=>m.visible=charge*4>=i+1)
    ripples.visible=streaks.visible=!reduced
    if(reduced)return
    const count=low?375:1450
    for(let i=0;i<count;i++){
      const [x,h,z]=drops[i],y=13-(h+17*t)%13,j=6*i
      rain[j]=x+y*.14;rain[j+1]=y;rain[j+2]=z
      rain[j+3]=rain[j]+.033;rain[j+4]=y+.23;rain[j+5]=z
      if(i<ripples.count){
        const u=(h+t*1.73)%1
        dummy.position.set(x*.715,.027,z*.68);dummy.scale.setScalar(.015+u*.147);dummy.updateMatrix();ripples.setMatrixAt(i,dummy.matrix)
      }
    }
    ripples.instanceMatrix.needsUpdate=attr.needsUpdate=true
    layers.setDrawRange(0,count*2)
  }
}
const basicWindow=basic(0xc48957)
