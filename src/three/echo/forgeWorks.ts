import * as T from 'three'
import {type Art,basic,batch,box,glow,mesh,PI,round,tube,turn} from './art'
import {chain} from './clockwork'
import {dieHeight,strikeAt} from './forgePress'
import {mulberry32} from '../../game/rng.js'
import {CourtScenery} from './courtScenery'

type Workshop={
  soot:T.Material;iron:T.Material;copper:T.Material;brass:T.Material;light:T.Material
  flame:T.Material
}

// The hot seams move between slower rafts of crust. Their illumination stays
// below the play surface and does not compete with red warning rings.
function slagBath(art:Art){
  const uniforms={clock:{value:0},heat:{value:0},basalt:{value:art.textures.rock.normalMap}}
  return new T.ShaderMaterial({
    name:'Molten basin',uniforms,
    vertexShader:/* glsl */`
      varying vec2 st;
      void main(){
        st=uv*vec2(5.8,6.4);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec2 st;
      uniform sampler2D basalt;
      uniform float clock,heat;
      void main(){
        vec2 flow=st+vec2(.009,-.017)*clock;
        vec2 curl=texture2D(basalt,flow,.71).rg-.5;
        vec2 field=texture2D(basalt,.61*st+.098*curl-vec2(.0,.013)*clock,.71).rg-.5;
        float hot=1.-smoothstep(.026,.183,length(field)+.24*curl.g);
        vec3 crest=mix(vec3(.24,.009,.002),vec3(1.94,.245,.013),hot);
        crest+=vec3(1.03,.48,.065)*smoothstep(.92,1.,hot);
        gl_FragColor=vec4(crest*(.52+.34*heat),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

export function forgeWorks(root:T.Group,art:Art,halo:T.Texture,m:Workshop,layout=new CourtScenery()){
  const {soot,iron,copper,brass,light,flame}=m
  const machines=new T.Group(),rear=layout.bay(root,0,-1),distant=new T.Group()
  const front=layout.bay(root,0,1)
  machines.name='Power hammers'
  rear.name='Foundry shaft'
  distant.name='Smelter gallery'
  root.add(machines,distant)
  const mobile=matchMedia('(pointer: coarse)').matches
  const V=T.Vector3
  const black=art.surface('steel',0x252737,.67,.83)
  const scale=art.surface('rust',0x803e27,.49,.91)
  const rim=basic(0xff9d42)
  const bath=slagBath(art)
  const basin=mesh(root,new T.PlaneGeometry(42,44),bath,0,-4.42,-2)
  basin.rotation.x=-PI/2
  basin.renderOrder=2

  const punches:T.Group[]=[],sparks:T.Sprite[]=[]
  // A short pressure front at die height, outside the painted combat floor.
  // Even at full expansion the inner edge stays beyond |x| = 6.4.
  const waves:T.Mesh[]=[]
  const shock=new T.RingGeometry(.74,1,40,3)
  const arcs=shock.attributes.position
  const colors=new T.BufferAttribute(new Float32Array(arcs.count*3),3)
  for(let i=0;i<arcs.count;i++){
    const r=Math.hypot(arcs.getX(i),arcs.getY(i))
    const v=T.MathUtils.smoothstep(r,.75,.97)
    colors.setXYZ(i,v*2.5,v*.96,v*.24)
  }
  shock.setAttribute('color',colors)
  const pressure=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  for(const s of [-1,1]){
    const wing=layout.bay(machines,s),works=layout.bay(root,s)
    const housing=new T.Group()
    wing.add(housing)
    const gallery=layout.bay(distant,s)
    const x=s*7.77,z=-3.34
    // A moving die runs down two guide posts into a separate lower anvil.
    const ram=new T.Group()
    ram.name='Drop hammer'
    ram.position.set(x,0,z)
    wing.add(ram);punches.push(ram)
    round(housing,soot,x,-1.53,z,1.093,1.33,3.94,8)
    round(housing,iron,x,.462,z,1.021,1.12,.203,8)
    round(housing,copper,x,.59,z,.881,1.002,.104,8)
    round(housing,iron,x,.78,z,.812,.744,.36,8)
    box(housing,black,x,.958,z,1.552,.187,1.24)
    box(housing,light,x,1.102,z,1.17,.118,.51)
    box(housing,rim,x,1.17,z,.752,.019,.396)
    const flash=glow(wing,halo,x,1.207,z+.36,2.99,0xff6818,.49)
    sparks.push(flash)
    const wave=mesh(wing,shock,pressure,x,1.197,z)
    wave.rotation.x=-PI/2;wave.visible=false
    waves.push(wave)
    for(const dz of [-.943,.943]){
      round(housing,black,x+s*.23,2.894,z+dz,.193,.236,5.88,10)
      for(const y of [.673,.854,1.243,3.948,4.26,5.35]){
        round(housing,copper,x+s*.23,y,z+dz,.264,.284,.187,10)
      }
      box(housing,light,x+s*.23,2.646,z+dz+.2,.057,2.393,.038)
      box(housing,scale,x+s*.971,2.39,z+dz,.251,4.53,.272).rotation.z=-s*.18
    }
    round(ram,iron,0,3.39,0,.35,.372,2.49,12)
    for(const y of [2.17,2.55,2.884])round(ram,brass,0,y,0,.438,.455,.093,12)
    box(ram,iron,0,1.694,0,1.342,.83,1.227)
    box(ram,black,0,1.239,0,1.061,.151,.813)
    for(const y of [1.378,2.034])box(ram,copper,0,y,0,1.424,.123,1.325)
    for(const t of [-1,1]){
      box(ram,brass,t*.321,1.723,.624,.104,.561,.066).rotation.z=-t*.67
      for(const y of [1.372,2.04]){
        round(ram,brass,t*.553,y,.683,.058,.071,.067,6).rotation.x=PI/2
      }
    }
    batch(ram)
    box(housing,black,x,4.459,z,1.952,.685,2.837)
    for(const y of [4.17,4.68])box(housing,copper,x,y,z,2,.107,2.904)
    round(housing,iron,x,5.532,z,.64,.74,1.624,12)
    for(const y of [4.97,5.65,6.26])round(housing,copper,x,y,z,.769,.785,.191,12)
    for(let i=0;i<10;i++){
      const a=i*turn/10
      box(housing,light,x+.683*Math.sin(a),5.318,z+.683*Math.cos(a),.139,.394,.089).rotation.y=a
    }
    tube(housing,scale,[[x,5.95,z],[x+s*1.17,5.95,z],[s*9.48,5.25,z],[s*9.51,-3.77,z]],.293,14)
    // Winding drums carry the long chain over the open shaft near the player.
    const drum=s*7.87
    box(housing,black,drum,-1.32,4.1,1.69,3.12,1.72)
    for(const y of [.194,.392])box(housing,copper,drum,y,4.1,1.77,.158,1.83)
    round(housing,iron,drum,.989,4.1,.569,.569,1.57,16).rotation.x=PI/2
    for(let j=-4;j<=4;j++){
      const outer=Math.abs(j)===4
      const r=outer?.766:.615
      round(housing,outer?copper:black,drum,.989,4.1+j*.173,r,r,.113,16).rotation.x=PI/2
    }
    round(housing,brass,drum,.989,4.94,.267,.34,.174,10).rotation.x=PI/2
    chain(housing,scale,new V(x,4.531,z+1.394),new V(drum,1.337,3.56),.141)
    // Hot spillway and shoulder pipe cap the narrow fall alongside the arena.
    const outlet=8.49*s
    tube(housing,iron,[[outlet,2.896,-1.21],[outlet,2.896,-1.946],[outlet,2.574,-2.35],[outlet,.34,-2.37]],.31,10)
    for(const f of [-1.47,-1.303])round(housing,copper,outlet,2.897,f,.375,.375,.109,12).rotation.x=PI/2
    round(housing,light,outlet,2.898,-1.145,.283,.283,.118,12).rotation.x=PI/2

    // Thick tie plates and tapered iron teeth replace the nave's candle line.
    box(housing,black,6.905*s,-.011,0,.404,.096,11.52)
    box(housing,copper,6.719*s,.035,0,.063,.068,11.49)
    for(let j=-6;j<=6;j++){
      const dz=j*.88
      box(housing,iron,6.93*s,.069,dz,.551,.092,.191)
      for(const off of [-.175,.175])round(housing,brass,6.93*s+off,.121,dz,.048,.062,.034,6)
    }
    for(const z of [-5.53,5.58]){
      const rail=z<0?rear:front
      box(rail,black,s*5.23,.003,z,2.87,.063,.268)
      box(rail,copper,s*5.23,.037,z,2.83,.028,.06)
      for(let n=-3;n<=3;n++)round(rail,brass,s*5.23+n*.412,.068,z,.048,.064,.056,6)
    }

    // Open space through the lower levels, with catwalks staggered in depth.
    for(let j=0;j<5;j++){
      const zz=j*4.17-9.45
      const beam=s*11.76
      round(works,soot,beam,1.775,zz,.544,.683,13.86,10)
      for(const y of [-2.85,1.18,5.1,8.31]){
        round(works,copper,beam,y,zz,.685,.731,.23,10)
      }
      if(j===4)continue
      for(const y of [-2.82,5.12]){
        box(works,iron,beam,y,zz+2.061,1.759,.252,4.16)
        box(works,copper,beam-s*.841,y+.751,zz+2.08,.094,.082,4.16)
        for(let k=0;k<5;k++)box(works,black,beam-s*.841,y+.415,zz+k*.823,.084,.69,.096)
      }
      box(works,scale,beam,.996,zz+2.06,.314,8.77,.347).rotation.x=(j%2?1:-1)*.467
      const px=15.32*s
      round(works,soot,px,2.51,zz+2.2,1.287,1.62,13.28,10)
      for(const y of [-2.38,2.9,4.13,8.03]){
        round(works,copper,px,y,zz+2.2,1.565,1.62,.237,10)
      }
      mesh(works,new T.PlaneGeometry(1.372,4.332),flame,px-s*1.506,.44,zz+2.2).rotation.y=-s*PI/2
      for(const dz of [-.38,.067,.429]){
        box(works,black,px-s*1.608,.51,zz+2.17+dz,.191,4.882,.091)
      }
      if(!mobile){
        for(let i=0;i<24;i++){
          const link=mesh(gallery,new T.TorusGeometry(.212,.056,4,7),iron,s*10.187,8.2-.451*i,zz)
          link.scale.y=1.423;link.rotation.y=i%2?-.61:.97
        }
        box(gallery,copper,beam,8.12,zz+2.1,4.267,.357,4.17)
        for(const d of [-.43,.43]){
          tube(gallery,scale,[[s*14.48,5.72,zz+d],[s*12.59,6.71,zz+d],
            [s*11.32,6.63,zz+d],[s*10.13,5.93,zz+d]],.242,9)
        }
      }
    }
    box(works,soot,18.17*s,4.28,-1.91,1.02,21,35.78)
    batch(housing)
    batch(works)
    batch(gallery)
    for(let j=0;j<6;j++){
      const beam=(2.44+j*2.73)*s
      round(rear,iron,beam,6,-14.7,.622,.822,21.8,10)
      mesh(rear,new T.PlaneGeometry(1.83,9.12),flame,beam-s*1.37,4.26,-15.58)
      for(const y of [1.31,3.415,7.7])box(rear,soot,beam,y,-14.527,3.04,.274,.806)
    }
  }

  // Sparks arc out from the die, travelling away from the playable arena.
  const rand=mulberry32(5087)
  const particles=mobile?13:36
  const pos=new T.BufferAttribute(new Float32Array(particles*2*3),3)
  const debris=new T.BufferGeometry().setAttribute('position',pos)
  const embers=new T.Points(debris,new T.PointsMaterial({map:halo,size:.138,transparent:true,
    color:0xffb956,blending:T.AdditiveBlending,depthWrite:false}))
  embers.frustumCulled=false
  root.add(embers)
  const plumes=Array.from({length:particles},()=>[.36+rand()*1.16,1.73+rand()*3.14,rand()*4.48-2.24])
  box(rear,soot,0,4.52,-16.21,36.94,26.94,.52)
  batch(rear)
  batch(front)
  return (time:number,heat:number,simple:boolean,age:number)=>{
    distant.visible=!simple
    bath.uniforms.clock.value=time
    bath.uniforms.heat.value=heat
    const waveTime=(age-strikeAt)/.52
    const showWave=waveTime>=0&&waveTime<1
    if(showWave)pressure.opacity=(1-waveTime)*(.62+.37*heat)
    const count=simple?Math.min(13,particles):particles
    debris.setDrawRange(0,count*2)
    for(const [j,ram] of punches.entries()){
      const cycle=(time*.217+j*.52+.39)%1
      const lift=T.MathUtils.smoothstep(cycle,.076,.702)
      const drop=T.MathUtils.smoothstep(cycle,.842,.953)
      ram.position.y=dieHeight(1.596*(lift-drop),age)
      waves[j].visible=showWave
      if(showWave)waves[j].scale.setScalar(.48+.88*(1-(1-waveTime)**2))
      const elapsed=age>=1.38?((cycle+.047)%1)/.217:age<strikeAt?1:age-strikeAt
      sparks[j].material.opacity=.26+Math.exp(-5.16*elapsed)*.69
      const s=j===0?-1:1
      for(let k=0;k<count;k++){
        const [dx,dy,dz]=plumes[k]
        const y=1.219+elapsed*(dy-5.63*elapsed)
        pos.setXYZ(j*count+k,s*(7.77+layout.x+dx*elapsed),y<.83?-8:y,-3.34+dz*elapsed)
      }
    }
    pos.needsUpdate=true
  }
}
