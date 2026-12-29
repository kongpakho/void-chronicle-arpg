import * as T from 'three'
import {type Art,basic,batch,box,glow,mesh,orb,panel,PI,round,tube,turn} from './art'
import type {TownPalette} from './plaza'
import {mulberry32} from '../../game/rng.js'

// Cloth pulled tight at the four corners, with a scalloped valance and
// embroidered piping following the same catenary as the canvas.
function canopy(p:T.Group,m:TownPalette,center:number,width:number,front:number,top:number){
  const fabric=m.red.clone()
  fabric.side=T.DoubleSide
  const span=front+7.22
  const cloth=new T.PlaneGeometry(span,width,14,32)
  const point=(u:number,v:number)=>{
    const sag=.23*Math.sin(PI*u)+.145*Math.sin(PI*v)
    const fold=.048*Math.cos(v*12*PI)*u
    return [-7.22+span*u,top-.66*u-sag+fold,center+(v-.5)*width]
  }
  for(let j=0;j<=32;j++)for(let i=0;i<=14;i++){
    const [x,y,z]=point(i/14,j/32)
    cloth.attributes.position.setXYZ(15*j+i,x,y,z)
  }
  cloth.computeVertexNormals()
  mesh(p,cloth,fabric)
  const edge=Array.from({length:33},(_,i)=>point(1,i/32))
  tube(p,m.brass,edge,.019,52)
  for(const v of [0,.035,.966,1]){
    const seam=Array.from({length:9},(_,i)=>point(i/8,v))
    tube(p,m.brass,seam,.014,16)
  }
  // Stitch the compass into the deformed canopy, including its sag.
  for(let i=0;i<8;i++){
    const angle=i*PI/4,length=i%2?.31:.52
    const path=Array.from({length:7},(_,k)=>{
      const d=k/6*length
      const stitch=point(.55+Math.sin(angle)*d/span,.5+Math.cos(angle)*d/width)
      stitch[1]+=.018
      return stitch
    })
    tube(p,m.brass,path,.009,8)
  }
  const embroidery=Array.from({length:33},(_,i)=>{
    const a=i*turn/32
    const stitch=point(.55+.32*Math.sin(a)/span,.5+.32*Math.cos(a)/width)
    stitch[1]+=.018
    return stitch
  })
  tube(p,m.bronze,embroidery,.015,36)
  for(let i=0;i<6;i++){
    const [x,y,z]=point(1,(i+.5)/6)
    const drop=panel(p,fabric,[[-width/12,0],[width/12,0],[width/12,-.105],[0,-.232],[-width/12,-.105]],.015,x,y+.036,z)
    drop.rotation.y=PI/2
    mesh(p,new T.OctahedronGeometry(.036),m.brass,x+.024,y-.079,z).scale.y=1.45
  }
  for(const v of [0,1]){
    const [x,y,z]=point(1,v)
    round(p,m.wood,x,y/2,z,.043,.079,y,9)
    for(const h of [.14,.21,y-.18,y-.09,y])round(p,m.brass,x,h,z,.081,.08,.034,9)
    mesh(p,new T.OctahedronGeometry(.087),m.brass,x,y+.111,z).scale.y=1.63
    box(p,m.oak,x-span*.5,y-.043,z,span,.063,.069)
  }
}

function books(p:T.Group,m:TownPalette){
  // A narrow break behind the counter leaves room for the bookseller.
  box(p,m.wood,-5,.43,2,.62,.86,2.15)
  box(p,m.oak,-5,.888,2,.758,.078,2.24)
  for(let i=0;i<12;i++)box(p,i%3?m.oak:m.wood,-4.68,.44,1.01+.18*i,.034,.81,.168)
  for(const y of [.12,.77])box(p,m.iron,-4.643,y,2,.034,.054,2.14)
  const paper=basic(0xf2ce97)
  const covers=[m.indigo,m.red,m.wood,m.iron,m.bronze]
  const rand=mulberry32(801)
  for(const x of [-6.8,-6.19])box(p,m.wood,x,1.119,2.04,.067,2.213,2.22)
  for(let row=0;row<5;row++){
    const y=.308+row*.423
    box(p,m.oak,-6.5,y,2,.573,.071,2.14)
    for(let i=0;i<15;i++){
      const z=1.065+i*.131,h=.21+rand()*.157
      const cover=covers[Math.floor(rand()*covers.length)]
      box(p,cover,-6.31,y+h*.5+.036,z,.261,h,.108)
      for(const k of [.34,.8])box(p,m.brass,-6.175,y+h*k+.036,z,.018,.014,.107)
    }
  }
  for(const z of [1.26,2.79]){
    for(let j=0;j<3;j++){
      const y=.95+j*.085
      const cover=covers[j+(z<2?0:2)]
      box(p,cover,-4.91,y,z,.345,.083,.425)
      box(p,paper,-4.89,y,z,.326,.056,.41)
      box(p,m.brass,-4.891,y,z+.209,.213,.018,.015)
    }
  }
  for(const s of [-1,1]){
    const z=2+s*.147
    box(p,paper,-4.92,1.004,z,.43,.054,.298).rotation.x=-s*.19
    for(let j=0;j<9;j++){
      box(p,m.wood,-5.063+j*.034,1.035,z,.006,.008,.217).rotation.x=-s*.19
    }
    box(p,m.red,-4.925,.952,z,.45,.034,.344).rotation.x=-s*.19
  }
  // The goods at the counter correspond to the star tonic and dust on sale.
  for(let i=0;i<4;i++){
    const x=i%2?-5.14:-4.87,z=i<2?1.62:2.4
    const h=i%2?.24:.174
    round(p,m.brass,x,.953,z,.09,.076,.048,8)
    orb(p,i<2?m.amber:m.star,x,1.014,z,.082,h*.45,.082)
    round(p,m.bronze,x,1.018+h*.49,z,.044,.056,.071,8)
    round(p,m.brass,x,1.052+h*.51,z,.056,.056,.023,8)
  }
}

function brazier(scene:T.Scene,art:Art,m:TownPalette,halo:T.Texture){
  const chamber=new T.Group()
  chamber.position.set(-6.92,0,-4.39)
  chamber.rotation.y=.27
  scene.add(chamber)
  const basalt=art.surface('rock',0x66556b,.12,.83)
  box(chamber,basalt,0,.788,-.106,1.89,1.61,.997)
  round(chamber,m.iron,0,2.21,0,.419,1.124,1.08,8)
  round(chamber,m.iron,0,4.13,0,.343,.406,2.91,8)
  for(const y of [2.68,2.9,4.84,5.37])round(chamber,m.bronze,0,y,0,.43,.46,.093,8)
  for(const side of [-1,1]){
    box(chamber,m.limestone,.729*side,.779,.442,.342,1.534,.423)
    box(chamber,m.bronze,.729*side,1.203,.473,.371,.067,.479)
  }
  for(let i=0;i<=10;i++){
    const a=(i-5)*PI/11
    box(chamber,m.limestone,.72*Math.sin(a),1.247+.72*Math.cos(a),.449,
      .211,i===5?.427:.358,.388).rotation.z=-a
  }
  const red=basic(0xfe5310);red.color.multiplyScalar(2.71)
  const mouth=panel(chamber,red,[[-.557,.61],[.557,.61],[.557,1.26],[.468,1.556],
    [.29,1.737],[0,1.785],[-.29,1.737],[-.468,1.556],[-.557,1.26]],.018,0,0,.415)
  mouth.castShadow=false
  box(chamber,m.iron,0,.588,.715,1.92,.16,.813)
  box(chamber,m.bronze,0,.432,.658,1.812,.103,.715)
  for(let j=0;j<9;j++){
    box(chamber,m.iron,(j-4)*.153,.707,.827,.027,.241,.04)
    if(j%2===0)box(chamber,m.bronze,(j-4)*.153,.85,.827,.043,.04,.051)
  }
  box(chamber,m.iron,0,.784,.831,1.297,.056,.044)
  batch(chamber,true)
  const flames=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),basic(0xffdb68),22)
  flames.frustumCulled=false
  const point=new T.PointLight(0xff722a,24,5.8,1.64)
  point.position.set(0,1.36,1.44)
  chamber.add(flames,point)
  const bloom=glow(chamber,halo,0,1.08,.944,3.15,0xff841c,.94)
  const ember=new T.Object3D()
  for(let i=0;i<22;i++){
    const color=new T.Color(i<11?0xff5714:0xffe7a7)
    flames.setColorAt(i,color.multiplyScalar(i<11?2.04:4.74))
  }
  return (t:number)=>{
    const flicker=Math.sin(t*13.6)+Math.cos(t*19.8)*.39
    point.intensity=17.6+flicker*2.38
    bloom.material.opacity=.88+flicker*.069
    for(let i=0;i<22;i++){
      const x=(i%11-5)*.091
      const h=(i<11?.47:.29)*(.71+.16*Math.cos(i*2+t*9)+.14*Math.sin(t*12-i*.7))*(1.42-Math.abs(x))
      ember.position.set(x+.031*Math.sin(t*7.4+i),.71+h*.72,i<11?.586:.711)
      ember.scale.set(.116,h,.059)
      ember.rotation.z=Math.sin(i+t*7)*.16
      ember.updateMatrix()
      flames.setMatrixAt(i,ember.matrix)
    }
    flames.instanceMatrix.needsUpdate=true
  }
}

function smithy(scene:T.Scene,p:T.Group,m:TownPalette,halo:T.Texture){
  const block=new T.Group()
  block.position.set(-4.5,0,-2.5)
  block.rotation.y=-.213
  scene.add(block)
  round(block,m.wood,0,.238,0,.27,.312,.472,9)
  for(const y of [.04,.391])round(block,m.iron,0,y,0,.302,.329,.059,9)
  panel(block,m.iron,[[-.35,.474],[.272,.474],[.246,.552],[.111,.612],[.125,.726],
    [.459,.832],[.469,.887],[-.362,.887],[-.362,.762],[-.155,.666],[-.167,.57]],.323,0,0,-.159)
  box(block,m.bronze,0,.826,0,.744,.035,.348)
  box(block,m.amber,0,.914,0,.564,.034,.097)
  box(block,m.light,0,.941,0,.253,.013,.045)
  batch(block,true)
  const flare=glow(block,halo,0,.991,0,.61,0xff7d24,.81)
  // Finished blades offered for sale against the back of the forge.
  for(let j=0;j<5;j++){
    const x=-5.16+j*.183,h=1.12+.18*Math.cos(j*1.8)
    const sword=panel(p,m.iron,[[-.064,0],[.064,0],[.056,h-.16],[0,h],[-.056,h-.16]],.031,x,.36,-4.91)
    sword.rotation.x=-.13
    box(p,m.brass,x,.312,-4.91,.315,.047,.036)
    round(p,m.wood,x,.203,-4.91,.027,.024,.222,8)
  }
  box(p,m.wood,-4.79,.11,-4.91,1.23,.229,.37)
  box(p,m.oak,-4.79,.866,-4.913,1.26,.081,.094)
  for(const x of [-5.38,-4.19])box(p,m.wood,x,.49,-4.91,.079,.978,.137)
  // Hammer contact at the anvil repeats on the same 2.4 s clock as the smith.
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),m.light,23)
  sparks.frustumCulled=false;scene.add(sparks)
  const shard=new T.Object3D()
  return (t:number)=>{
    const age=t%2.4
    flare.material.opacity=.57+Math.exp(-age*15)*.95
    sparks.visible=age<.36&&!scene.userData.echoLowPower
    if(!sparks.visible)return
    for(let j=0;j<sparks.count;j++){
      const a=j*turn*.618,d=(1.76+.936*Math.sin(j*7))*age
      const rise=2.69+Math.sin(j*27)*1.2
      shard.position.set(-4.5+d*Math.sin(a),.95+age*(rise-5.55*age),-2.5+d*Math.cos(a))
      shard.rotation.set(a,0,.44-a+age*4)
      shard.scale.set(.013,.082,.013).multiplyScalar(1-age/.36)
      shard.updateMatrix();sparks.setMatrixAt(j,shard.matrix)
    }
    sparks.instanceMatrix.needsUpdate=true
  }
}

function notices(p:T.Group,m:TownPalette){
  const x=-.78,z=-5.72
  for(const s of [-1,1]){
    box(p,m.wood,x+s*.681,1.02,z,.132,2.01,.168)
    box(p,m.brass,x+s*.681,.275,z,.155,.066,.197)
    orb(p,m.brass,x+s*.681,2.068,z,.106)
  }
  box(p,m.wood,x,1.32,z,1.37,1.142,.121)
  for(const y of [.756,1.911])box(p,m.oak,x,y,z+.06,1.566,.098,.192)
  const paper=basic(0xf5cb8a)
  for(let i=0;i<4;i++){
    const px=x-.452+i*.288,py=1.12+.367*(i%2)
    box(p,paper,px,py,z+.083,.293,.432,.014).rotation.z=.129*Math.sin(i*10)
    mesh(p,new T.OctahedronGeometry(.041),m.brass,px,py+.166,z+.11)
    for(let line=0;line<4;line++)box(p,m.wood,px,py+.076-line*.037,z+.099,.202-line*.018,.008,.009)
    orb(p,m.red,px+.06,py-.135,z+.105,.038,.047,.017)
  }
}

export function market(scene:T.Scene,art:Art,p:T.Group,m:TownPalette,halo:T.Texture){
  canopy(p,m,-2.66,3.85,-5.17,3.76)
  canopy(p,m,2.01,2.86,-5.28,3.37)
  books(p,m);notices(p,m)
  const furnace=brazier(scene,art,m,halo),strike=smithy(scene,p,m,halo)
  const light=new T.PointLight(0xffaf5d,9.1,4.65,1.74)
  light.position.set(-4.49,2.28,1.18);scene.add(light)
  return (t:number)=>{
    furnace(t);strike(t)
    light.intensity=9.2+Math.sin(t*4.4)*.56
  }
}
