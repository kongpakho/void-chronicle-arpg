import * as T from 'three'
import {batch,mesh,panel,PI,round,tube,turn} from './art'
import {arc,embossed,gem,jewel,star} from './armour-parts'
import type {Role} from './knight'
import type {Palette} from './regalia'

// The fuller, gilt inlay, two bevels and cutting edge share one tapered
// cross-section. Separate normals let a glint travel down the blade on swings.
const profile=[[0,.68],[.137,.68],[.214,.81],[.326,1],[.815,.52],[1,0]]
const bladeSections=(tip:number)=>[[.192,.091,.041],[.336,.113,.044],[.53,.091,.036],
    [tip-.284,.074,.028],[tip-.073,.023,.012],[tip,.0006,.0003]]
function blade(p:T.Group,m:Palette,tip:number){
  const sections=bladeSections(tip)
  const facets=[m.edge,m.gold,m.steel,m.silver,m.silver]
  for(const [i,mat] of facets.entries()){
    const xyz:number[]=[],uv:number[]=[],faces:number[]=[]
    for(const sign of [-1,1])for(const front of [-1,1]){
      for(const [j,[y,w,d]] of sections.entries()){
        const a=xyz.length/3
        for(const [u,v] of [profile[i],profile[i+1]]){
          xyz.push(sign*u*w,y,front*v*d)
          uv.push(.5+sign*u*w*2,y*1.2)
        }
        if(j===sections.length-1)continue
        if(sign===front)faces.push(a,a+1,a+2,a+2,a+1,a+3)
        else faces.push(a,a+2,a+1,a+2,a+3,a+1)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(faces)
    g.computeVertexNormals()
    mesh(p,g,mat)
  }
}

function greatsword(p:T.Group,m:Palette,short:boolean) {
  const {steel,gold,silver,glow}=m
  // Roll the grip to show the fuller and crescent without moving the tip.
  if(!short)p.rotateY(-.18)
  blade(p,m,short?1.34:1.69)
  for (const s of [-1,1]){
    const crescent=[[0,.137],[s*.116,.089],[s*.203,.089],[s*.274,.122],[s*.333,.182],[s*.361,.244],[s*.377,.327],
      [s*.333,.271],[s*.267,.226],[s*.213,.211],[s*.169,.213],[s*.123,.241],[s*.076,.32],[0,.283]]
    panel(p,gold,crescent,.051,0,0,-.026)
    for (const f of [-1,1]){
      tube(p,steel,[[0,.183,f*.038],[s*.128,.137,f*.038],[s*.215,.142,f*.038],[s*.292,.183,f*.038],[s*.351,.271,f*.038]],.012,12)
      const leaf=mesh(p,new T.OctahedronGeometry(1),silver,s*.29,.204,f*.042)
      leaf.scale.set(.01,.082,.012)
      leaf.rotation.z=-s*.74
    }
    const langet=[[0,.063],[.095,.169],[.058,.26],[0,.432],[-.058,.26],[-.095,.169]]
    panel(p,gold,langet,.014,0,0,s*.049-.007)
    mesh(p,new T.OctahedronGeometry(.077),steel,0,.18,s*.064).scale.set(1,1.31,.39)
    jewel(p,gold,0,.18,s*.091,.064,.079,.017)
    gem(p,glow,0,.18,s*.104,.042,.055,.012).rotation.x=s*PI/2
    star(p,gold,0,.301,s*.071,.035,.061,.006).rotation.y=s===1?0:PI
  }
  for(let i=0;i<4;i++)round(p,gold,0,-.199+i*.079,0,.034,.035,.009,9)
}

function recurve(p:T.Group,m:Palette){
  round(p,m.suit,0,0,0,.028,.031,.282,10)
  for(const s of [-1,1]){
    const limb=[[0,s*.095,0],[0,s*.251,.031],[0,s*.46,-.051],
      [0,s*.68,-.237],[0,s*.761,-.281],[0,s*.838,-.23]]
    tube(p,m.steel,limb,.024,16)
    tube(p,m.gold,limb.map(([x,y,z])=>[x,y,z+.023]),.009,16)
    tube(p,m.gold,[[0,s*.179,.024],[0,s*.327,.113],[0,s*.464,.062],
      [0,s*.626,-.181]],.013,12)
    jewel(p,m.gold,0,s*.362,.111,.024,.043,.019)
    round(p,m.gold,0,s*.133,.008,.037,.036,.029,10)
    const brace=panel(p,m.gold,[[0,.126*s],[.057,.247*s],[.008,.376*s],
      [.018,.248*s],[-.027,.172*s]],.029,.015)
    brace.rotation.y=-PI/2
    jewel(p,m.gold,0,s*.793,-.265,.032,.081,.03).rotation.x=s*.498
    jewel(p,m.fabric,0,s*.231,.052,.036,.074,.027)
  }
  round(p,m.silver,0,0,-.281,.0045,.0045,1.523,5)
  // The archer's wrist orientation is corrected every frame. Roll the bow
  // around the grip before merging so its silhouette survives that correction.
  const axis=new T.Vector3(0,1,0)
  for(const part of p.children){
    part.position.applyAxisAngle(axis,-1.073)
    part.rotateOnWorldAxis(axis,-1.073)
  }
}

function maul(p:T.Group,m:Palette) {
  const y=1.18
  round(p,m.suit,0,.536,0,.05,.038,1.117,12)
  // A single spiral wrap follows the handle under the metal ferrules.
  const wire=Array.from({length:57},(_,i)=>[.046*Math.sin(i*.84),.13+i*.0132,.046*Math.cos(i*.84)])
  tube(p,m.gold,wire,.005,58)
  for(const h of [.146,.447,.811,.863]){
    round(p,m.steel,0,h,0,.057,.061,.056,10)
    round(p,m.gold,0,h+.019,0,.064,.067,.014,10)
  }
  round(p,m.silver,0,.909,0,.132,.067,.114,8)
  // The head is a chamfered, rectangular ingot. The broad faces and end
  // caps fit inside the radial contact envelope used by groundWeapon.
  const slab=[[-.552,-.204],[-.514,-.251],[.514,-.251],[.552,-.204],
    [.552,.204],[.514,.251],[-.514,.251],[-.552,.204]]
  panel(p,m.steel,slab,.354,0,y,-.177)
  for(const side of [-1,1]){
    panel(p,m.silver,[[-.069,-.22],[-.048,-.254],[.048,-.254],[.067,-.215],
        [.067,.215],[.048,.254],[-.048,.254],[-.069,.22]],.36,side*.427,y,-.18)
    for(const x of [-1,1]){
      const split=[[.301,.252],[.257,.207],[.298,.128],[.275,.046],[.316,-.048],
        [.25,-.116],[.272,-.179],[.248,-.251]]
      const field=(u:number,v:number)=>[u*x,y+v*x,.191*side]
      tube(p,m.edge,split.map(([u,v])=>field(u,v)),.007,12)
      for(const [u,v,dx,dv] of [[.298,.128,-.127,-.079],[.316,-.048,.067,-.102],[.25,-.116,-.131,-.092]]){
        tube(p,m.edge,[field(u,v),field(u+.51*dx,v+.29*dv),field(u+.52*dx,v+.68*dv),field(u+dx,v+dv)],.0035,5)
      }
      tube(p,m.gold,[[.342*x,y+.224,side*.196],[.368*x,y+.169,side*.196],
        [.368*x,y-.158,side*.196],[.342*x,y-.233,side*.196]],.009,8)
      for(const h of [-.156,0,.156])jewel(p,m.gold,x*.427,y+h,side*.193,.021,.021,.009)
    }
    round(p,m.steel,0,y,side*.193,.222,.222,.027,24).rotation.x=PI/2
    for(const r of [.216,.155])arc(p,m.gold,0,y,side*.213,r,.008)
    star(p,m.gold,0,y,side*.216,.236,.238,.048).rotation.y=side>0?0:PI
    jewel(p,m.edge,0,y,side*.263,.031,.031,.014)
    for(let j=0;j<12;j++){
      const a=turn*(j+.5)/12
      jewel(p,m.gold,.184*Math.sin(a),y+.184*Math.cos(a),side*.213,.008,.016,.007).rotation.z=-a
    }
    const cap=panel(p,m.steel,[[-.124,-.184],[0,-.238],[.124,-.184],[.144,.112],
      [.084,.211],[-.084,.211],[-.144,.112]],.009,.551*side,y)
    cap.rotation.y=side*PI/2
    arc(p,m.edge,side*.565,y,0,.119,.005).rotation.y=PI/2
    star(p,m.gold,side*.565,y,0,.126,.196,.004).rotation.y=side*PI/2
  }
}

export function armament(parent:T.Object3D,role:Role,m:Palette){
  const p=new T.Group()
  parent.add(p)
  p.position.set(0,.09,.012)
  p.rotation.x=PI/2
  if(role!=='archer'){
    round(p,m.suit,0,0,0,.035,.028,.51,10)
    round(p,m.gold,0,-.24,0,.042,.061,.078,8)
    mesh(p,new T.OctahedronGeometry(.052),m.steel,0,-.301,0)
  }
  if(role==='astron'){
    maul(p,m)
  }else if(role==='lancer'||role==='oracle'){
    const staff=role==='oracle', butt=staff?-.803:-1.044
    round(p,m.gold,0,(1.58+butt)/2,0,.029,.023,1.58-butt,10)
    round(p,m.steel,0,butt,0,.033,.019,.094,8)
    for(const y of [.96,1.27])round(p,m.steel,0,y,0,.035,.034,.097,8)
    for (const s of [-1,1]){
      const branch=tube(p,m.steel,[[0,1.354,0],[s*.146,1.492,0],[s*.143,1.694,0],[0,1.962,0]],.028,12)
      if(role==='lancer')branch.scale.x=.42
    }
    if(role==='lancer'){
      // A raised central ridge and two relieved channels distinguish the
      // long thrusting blade from the oracle's orbiting staff head.
      for(const sign of [-1,1]){
        embossed(p,m.silver,[[1.404,.033,.037,.012],[1.565,.108,.064,.004],
          [1.811,.061,.044,.003],[2.108,.001,.001,0]]).rotation.y=sign===1?0:PI
        tube(p,m.gold,[[0,1.422,sign*.041],[0,1.564,sign*.067],
          [0,1.819,sign*.044],[0,2.063,sign*.009]],.007,8)
      }
      round(p,m.gold,0,1.422,0,.106,.061,.067,8)
      for(const s of [-1,1]){
        const pennon=panel(p,m.fabric,[[0,.021],[s*.095,-.042],[s*.193,-.447],
          [s*.12,-.346],[s*.094,-.392],[s*.029,-.091]],.007,0,1.391,.012)
        pennon.rotation.y=s*.337
        jewel(p,m.gold,0,1.551,s*.088,.035,.122,.021).rotation.x=-s*.156
      }
    }else {
      mesh(p,new T.TorusGeometry(.159,.017,7,26),m.gold,0,1.62,0)
      mesh(p,new T.TorusGeometry(.165,.01,6,24),m.gold,0,1.62,0).rotation.y=PI/2
      for(const s of [-1,1]){
        const tip=mesh(p,new T.OctahedronGeometry(1),m.gold,s*.158,1.626,.008)
        tip.scale.set(.027,.112,.036)
        tip.rotation.z=-s*.54
      }
      mesh(p,new T.OctahedronGeometry(.103),m.glow,0,1.62,0).scale.y=1.36
      for(let i=-3;i<4;i++){
        const a=i*PI/6
        jewel(p,m.gold,.197*Math.sin(a),1.62+.197*Math.cos(a),0,.024,i%2?.081:.056,.019).rotation.z=-a
      }
      for(const s of [-1,1]){
        star(p,m.gold,0,1.621,s*.113,.057,.102,.012).rotation.y=s===1?0:PI
      }
      for(const y of [1.147,1.306,1.356])round(p,m.fabric,0,y,0,.037,.037,.046,8)
    }
  }else if(role==='archer'){
    p.rotation.x=.5
    recurve(p,m)
  }else greatsword(p,m,role==='warden')
  batch(p,true)
  return p
}

// Five double-sided inlays, cut inside the blade silhouette. A single draw
// range reveals the forging steps without replacing a weapon or extending it.
export function heroFinish(weapon:T.Group,m:Palette){
  const strip=new T.Group()
  for(let i=0;i<5;i++){
    const y=.5+i*.201
    for(const side of [-1,1]){
      star(strip,m.edge,0,y,side*.04,.048,.075,.004).rotation.y=side<0?PI:0
      for(const x of [-1,1]){
        const barb=jewel(strip,m.edge,x*.031,y+.05,side*.04,.008,.034,.002)
        barb.rotation.z=-x*.67
      }
    }
  }
  batch(strip)
  const runes=strip.children[0] as T.Mesh
  // Follow the taper and bevel. Flat inlays otherwise hang in the air when
  // seen from the side, especially at the narrow end of the fuller.
  const pos=runes.geometry.getAttribute('position'),sections=bladeSections(1.69)
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i),side=Math.sign(pos.getZ(i))
    const row=sections.findIndex(([h])=>h>=y)
    const [lo,w0,d0]=sections[row-1],[hi,w1,d1]=sections[row]
    const w=T.MathUtils.mapLinear(y,lo,hi,w0,w1),d=T.MathUtils.mapLinear(y,lo,hi,d0,d1)
    const j=profile.findIndex(([u],k)=>k>0&&u>=x/w)
    const [u0,v0]=profile[j-1],[u1,v1]=profile[j]
    const z=d*T.MathUtils.mapLinear(x/w,u0,u1,v0,v1)
    pos.setZ(i,side*(z+.003+Math.max(0,Math.abs(pos.getZ(i))-.04)))
  }
  runes.geometry.computeVertexNormals()
  runes.name='Sword inlays'
  runes.visible=false
  runes.geometry.setDrawRange(0,0)
  weapon.add(runes)
  const verticesPerRank=runes.geometry.attributes.position.count/5
  return (edge:number,rank:number)=>{
    m.edge.color.setHex(edge).multiplyScalar(1+.27*rank)
    runes.visible=rank>0
    runes.geometry.setDrawRange(0,verticesPerRank*rank)
  }
}

export function towerShield(root:T.Object3D,m:Palette) {
  const wall=new T.Group()
  root.add(wall)
  // Two folded leaves meet at a raised spine. Mount all the inlays on the
  // same planes, then bridge the fold with a chased circular shield boss.
  const angle=.307,cos=Math.cos(angle),sin=Math.sin(angle)
  const z=.195
  for(const s of [-1,1]){
    function leaf(mat:T.Material,path:number[][],thickness:number,lift=0){
      const points=path.map(([x,y])=>[s*x,y])
      const part=panel(wall,mat,points,thickness,-s*thickness*sin,0,z+lift-thickness*cos)
      part.rotation.y=s*angle
    }
    function face([x,y]:number[],lift:number):[number,number,number]{
      return [s*x*cos,y,z+lift-x*sin]
    }
    const edge=[[0,.857],[.23,.519],[.36,.664],[.42,.432],[.423,-.377],[.32,-.602],[0,-.91]]
    leaf(m.steel,edge,.095)
    for(let i=1;i<edge.length;i++){
      tube(wall,m.gold,[face(edge[i-1],.011),face(edge[i],.011)],.023,2)
    }
    leaf(m.suit,[[.014,.705],[.296,.296],[.291,-.335],[.215,-.542],[.009,-.774]],.021,.022)
    leaf(m.steel,[[.036,.604],[.243,.283],[.256,-.352],[.047,-.678]],.026,.048)
    leaf(m.silver,[[.281,.473],[.352,.562],[.381,.377],[.328,.266]],.023,.025)
    leaf(m.silver,[[.301,-.399],[.376,-.325],[.298,-.557],[.135,-.714]],.023,.025)
    // A pair of folded trefoils braces the shield's central boss.
    for(const d of [-1,1]){
      const scale=d>0?1:.82
      const seam=[[.035,.278],[.091,.436],[.183,.496],[.209,.322],[.148,.36],[.107,.285]]
      leaf(m.suit,seam.map(([u,v])=>[u,v*d*scale]),.009,.051)
      tube(wall,m.gold,seam.map(([u,v])=>face([u,v*d*scale],.066)),.007,10)
      tube(wall,m.gold,[[.064,.434],[.084,.536],[.042,.628]].map(([u,v])=>face([u,v*d*scale],.061)),.007,6)
      jewel(wall,m.gold,...face([.144,.379*d*scale],.066),.022,.042,.014)
    }
    const trim=[[0,.743],[.284,.313],[.283,-.297],[0,-.799]]
    tube(wall,m.gold,trim.map(point=>face(point,.047)),.013,14)
    for(let i=0;i<5;i++){
      const [x,y,d]=face([.363,.235-i*.12],.021)
      mesh(wall,new T.OctahedronGeometry(.027),m.gold,x,y,d)
    }
    const rib=mesh(wall,new T.OctahedronGeometry(1),m.gold,0,s*.421,z+.062)
    rib.scale.set(.047,.379,.039)
  }
  round(wall,m.silver,0,0,z+.048,.24,.259,.072,12).rotation.x=PI/2
  round(wall,m.steel,0,0,z+.085,.209,.234,.046,12).rotation.x=PI/2
  mesh(wall,new T.TorusGeometry(.202,.014,6,32),m.gold,0,0,z+.111)
  for(let i=0;i<8;i++){
    const a=turn*i/8,len=i%2?.154:.231
    const spike=mesh(wall,new T.OctahedronGeometry(1),m.gold,Math.sin(a)*len*.48,Math.cos(a)*len*.48,z+.127)
    spike.scale.set(.035,len*.53,.03)
    spike.rotation.z=-a
  }
  mesh(wall,new T.OctahedronGeometry(.117),m.silver,0,0,z+.152).scale.y=1.23
  mesh(wall,new T.OctahedronGeometry(.076),m.glow,0,0,z+.211).scale.y=1.29
  wall.position.set(.25,1.05,.57)
  wall.scale.setScalar(1.18)
  batch(wall,true)
  return wall
}
