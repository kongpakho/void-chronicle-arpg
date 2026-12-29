import * as T from 'three'
import {type Art,basic,batch,box,glow,mesh,orb,paint,panel,PI,round,tube,turn} from './art'
import {astrolabe,buildPlaza,townPalette,type TownPalette} from './plaza'
import {market} from './market'
import {wisteria} from './wisteria'

function gallery(p:T.Group,m:TownPalette,x:number,y:number,z:number,length:number,alongX=false){
  const bays=Math.ceil(length/2.74)
  const width=alongX?length:.284,depth=alongX?.284:length
  for(const [dy,h] of [[.079,.152],[.738,.117],[.836,.074]]){
    box(p,m.marble,x,y+dy,z,width,h,depth)
  }
  for(let i=0;i<=bays*6;i++){
    const d=length*(i/(bays*6)-.5),px=x+(alongX?d:0),pz=z+(alongX?0:d)
    if(i%6===0){
      box(p,m.marble,px,y+.514,pz,.323,1.036,.323)
      box(p,m.bronze,px,y+.881,pz,.351,.042,.351)
      box(p,m.marble,px,y+1.03,pz,.394,.113,.394)
    }else{
      round(p,m.marble,px,y+.29,pz,.054,.101,.31,7)
      round(p,m.marble,px,y+.536,pz,.082,.054,.261,7)
      round(p,m.bronze,px,y+.461,pz,.076,.076,.037,7)
    }
  }
}

function arcade(p:T.Group,m:TownPalette,art:Art){
  const brick=art.surface('brick',0xbda8a9,.025,.93,4,4)
  const dark=art.surface('rock',0x5b515d,.06,.87,1.33,2.45)
  const glass=basic(0xff9a35)
  glass.color.multiplyScalar(1.38)
  box(p,brick,-8.47,4.15,-1.42,2.14,9.35,11.75)
  box(p,brick,-5.95,3.54,-7.5,4.48,7.98,1.87)
  for(const y of [.245,3.726,4.012,7.269]){
    box(p,m.marble,-7.327,y,-1.42,.406,.184,11.75)
    box(p,m.marble,-5.55,y,-6.55,3.96,.184,.32)
  }
  box(p,m.limestone,-6.836,3.944,-.984,1.293,.24,9.54)
  gallery(p,m,-6.31,4.052,-.984,9.277)
  for(let i=0;i<5;i++){
    const z=-5.91+i*2.28
    for(const y of [0,4.05]){
      box(p,dark,-7.28,y+1.32,z,.31,2.64,.369)
      for(const h of [.23,.38,2.28,2.46])box(p,m.marble,-7.22,y+h,z,.392,.119,.461)
      if(i===4)continue
      const center=z+1.14
      for(let k=0;k<13;k++){
        const a=(k-6)*PI/13
        box(p,m.limestone,-7.225,y+2.411+1.14*Math.cos(a),center+1.14*Math.sin(a),.379,.347,.263).rotation.x=a
      }
      box(p,m.wood,-7.13,y+1.76,center,.162,2.96,1.59)
      for(let j=-2;j<=2;j++){
        const h=1.83-.249*Math.abs(j)
        box(p,glass,-7.034,y+.921+h*.5,center+j*.267,.044,h,.211)
      }
      for(const h of [.893,1.39,1.94,2.39,2.82]){
        box(p,m.oak,-6.982,y+h,center,.075,.079,1.55)
      }
      box(p,m.marble,-6.991,y+.804,center,.414,.151,1.978)
    }
    const beam=box(p,m.wood,-6.779,3.486,z,.133,1.364,.144)
    beam.rotation.z=-.977
  }
  art.prop(p,'large_castle_door',-4.97,.035,-6.327,3.38)
  for(const x of [-6.25,-3.742]){
    box(p,dark,x,3.448,-6.283,.46,6.89,.516)
    for(const h of [.265,3.387,3.541,5.883])box(p,m.marble,x,h,-6.285,.55,.11,.566)
    const spire=round(p,m.marble,x,7.301,-6.283,.02,.356,1.38,4)
    spire.rotation.y=PI/4
    orb(p,m.brass,x,8.023,-6.283,.09)
  }
  for(let j=0;j<3;j++){
    const x=-5.615+j*.321
    const pane=panel(p,glass,[[-.12,0],[.12,0],[.12,1.412],[0,1.711],[-.12,1.412]],.042,x,4.422,-6.501)
    pane.scale.y=j===1?1:.86
  }
  gallery(p,m,-.97,0,-6.209,4.076,true)
  gallery(p,m,7.109,0,2.619,6.62)
  for(const side of [-1,1])gallery(p,m,6.89*side,.337,6.95,2.035)
}

function fixtures(p:T.Group,m:TownPalette,art:Art,halo:T.Texture){
  const lantern=(x:number,y:number,z:number,carved=false)=>{
    if(carved){
      const model=art.prop(p,'wooden_lantern_01',x,y,z,.637,.22)
      model.traverse(n=>{
        if(n instanceof T.Mesh&&n.material.name.includes('glass'))n.material=m.amber
      })
    }else{
      round(p,m.amber,x,y+.227,z,.132,.12,.359,6)
      for(let i=0;i<6;i++){
        const a=i*turn/6
        round(p,m.bronze,x+.134*Math.sin(a),y+.241,z+.134*Math.cos(a),.012,.015,.413,4)
      }
      round(p,m.iron,x,y+.051,z,.154,.173,.108,6)
      round(p,m.brass,x,y+.43,z,.075,.177,.124,6)
      orb(p,m.brass,x,y+.514,z,.052)
    }
    orb(p,m.light,x,y+.253,z,.073,.129,.071)
    glow(p,halo,x,y+.248,z+.117,1.46,0xff9c3a,.594)
  }
  for(const [x,y,z] of [[-6.528,2.573,-.736],[-5.28,1.857,.579],[-6.221,4.86,.964]]){
    tube(p,m.iron,[[x,y+.866,z],[x+.231,y+.992,z],[x+.394,y+.867,z],[x+.394,y+.509,z]],.022,11)
    lantern(x+.394,y,z)
  }
  lantern(7.109,1.09,2.619,true)
  lantern(1.068,1.09,-6.209)
  lantern(-6.07,.55,.193,true)
  lantern(-3.94,.474,-5.776)
  lantern(6.89,1.42,5.946)
  art.prop(p,'wooden_crate_01',-6.07,0,.193,.541,.296)
  art.prop(p,'wooden_crate_01',-3.94,0,-5.776,.473,-.151)
  art.prop(p,'wine_barrel_01',-6.49,0,-1.32,1.023,.413)
  art.prop(p,'wine_barrel_01',-6.366,0,3.983,.913,-.48)
}

function standards(scene:T.Scene,p:T.Group,m:TownPalette){
  const map=paint(256,640,c=>{
    c.fillStyle='#502454';c.fillRect(0,0,256,640)
    c.fillStyle='#9e5175'
    for(let j=0;j<256;j++){
      c.globalAlpha=.071+.17*(.5+.5*Math.sin(j*.19))
      c.fillRect(j,0,1,640)
    }
    c.globalAlpha=1;c.strokeStyle='#ecc78a'
    for(const d of [9,17]){
      c.lineWidth=d===9?5:2
      c.beginPath();c.moveTo(d,0);c.lineTo(d,517-d*.5)
      c.lineTo(128,640-d*1.47);c.lineTo(256-d,517-d*.5)
      c.lineTo(256-d,0);c.stroke()
    }
    c.translate(128,259)
    c.beginPath();c.arc(0,0,73,0,turn);c.stroke()
    for(let i=0;i<8;i++){
      const r=i%4===0?176:i%2?67:96
      c.fillStyle=i%2?'#e9a853':'#ffdd93'
      c.beginPath();c.moveTo(0,-r);c.lineTo(18,0);c.lineTo(-18,0);c.fill()
      c.rotate(turn/8)
    }
  })
  const silk=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.91,normalMap:m.indigo.normalMap})
  const wind={value:0}
  silk.onBeforeCompile=shader=>{
    shader.uniforms.bannerWind=wind
    shader.vertexShader='uniform float bannerWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',[
      '#include <begin_vertex>',
      'float drop=1.-uv.y;',
      'transformed.z+=drop*(.106*sin(uv.x*8.+bannerWind*2.-3.*drop)+.05*sin(uv.x*16.-bannerWind));',
      'transformed.x+=drop*drop*(.18+.147*sin(bannerWind*1.1-4.*drop));',
    ].join('\n'))
  }
  const sheet=new T.PlaneGeometry(.774,1.845,14,22)
  const pos=sheet.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i)
    pos.setY(i,y+Math.abs(x)*.911*(1-sheet.attributes.uv.getY(i)))
  }
  for(const [x,y,z] of [[-2.049,3.673,-6.148],[6.991,3.994,.303],[-6.051,6.201,-.644]]){
    if(x>-3)round(p,m.iron,x,y/2,z,.031,.061,y,8)
    box(p,m.brass,x,y,z,.994,.049,.047)
    for(const s of [-1,1])orb(p,m.brass,x+s*.511,y,z,.052)
    mesh(scene,sheet,silk,x,y-.939,z+.063)
  }
  return (t:number)=>{wind.value=t}
}

export function buildSanctuary(scene:T.Scene,art:Art,smoke:T.Texture){
  const small=matchMedia('(pointer: coarse)').matches
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  scene.add(new T.HemisphereLight(0xb8caff,0x916c90,1.44))
  const sun=new T.DirectionalLight(0xffce9e,2.73)
  sun.position.set(-4.6,10.2,-8.9);sun.castShadow=true
  const resolution=small?1024:1536
  sun.shadow.mapSize.set(resolution,resolution)
  Object.assign(sun.shadow.camera,{left:-11,right:11,bottom:-10,top:10,near:.32,far:33})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00027;sun.shadow.normalBias=.026
  scene.add(sun)
  const m=townPalette(art),fixed=new T.Group()
  fixed.name='Star Sanctuary • market square'
  const water=buildPlaza(scene,art,m)
  const dial=astrolabe(scene,m,smoke)
  arcade(fixed,m,art)
  fixtures(fixed,m,art,smoke)
  const flags=standards(scene,fixed,m)
  const stalls=market(scene,art,fixed,m,smoke)
  const flowers=wisteria(scene,fixed,m)
  batch(fixed,true)
  scene.add(fixed)
  return (t:number,_dt:number)=>{
    const time=still?.61:t
    water(time,true)
    dial(time);flags(time);stalls(time);flowers(time)
  }
}
