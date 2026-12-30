import * as T from 'three'
import {drapery,echoPlacement} from './drapery.js'
import {staging} from './weight.js'
import {dress} from './vestments.js'
import {actor} from '../src/three/echo/knight.ts'
import {batch,basic,mesh,round,box,metal,turn,tube} from '../src/three/echo/art.ts'
function sundial(rig){
  const brass=metal(0xe8b568,.36,.76),iron=metal(0x523528,.55,.57)
  const sun=new T.Group()
  rig.root.getObjectByName('spine_03').add(sun)
  sun.position.set(0,.32,-.32)
  for(const [r,w] of [[.51,.018],[.59,.013],[.605,.007]])
    mesh(sun,new T.TorusGeometry(r,w,7,72),brass)
  for(let i=0;i<24;i++){
    const a=i*turn/24
    box(sun,brass,.551*Math.sin(a),.551*Math.cos(a),0,i%2?.012:.023,.108,.026).rotation.z=-a
    if(i%3===0)mesh(sun,new T.OctahedronGeometry(.045),iron,.61*Math.sin(a),.61*Math.cos(a)).scale.y=1.65
  }
  batch(sun)
  const dial=new T.Group();sun.add(dial)
  box(dial,brass,0,.31,0,.035,.83,.025)
  mesh(dial,new T.OctahedronGeometry(.06),brass,0,.69,0).scale.y=2.1
  // Replace the forge crown on this instance only. Plates use one joint
  // per triangle, so the other armour remains fully skinned.
  rig.root.traverse(o=>{
    if(!o.isSkinnedMesh||!o.name.startsWith('Armour '))return
    const geo=o.geometry,index=geo.index.array,bones=geo.attributes.skinIndex
    const head=o.skeleton.bones.findIndex(b=>b.name==='Head')
    const keep=[]
    for(let i=0;i<index.length;i+=3){
      if(bones.getX(index[i])!==head)keep.push(index[i],index[i+1],index[i+2])
    }
    if(keep.length!==index.length){o.geometry=geo.clone();o.geometry.setIndex(keep);o.visible=keep.length>0}
  })
  const hood=new T.Group()
  rig.root.getObjectByName('Head').add(hood)
  const shape=[[.272,-.118],[.259,-.094],[.222,-.054],[.203,.091],[.187,.203],[.158,.286],[.099,.346],[.044,.359],[0,.362]]
  mesh(hood,new T.LatheGeometry(shape.map(([r,y])=>new T.Vector2(r,y)),32),iron)
  for(const [r,y] of [[.224,-.05],[.27,-.112],[.19,.196],[.105,.345]]){
    mesh(hood,new T.TorusGeometry(r,.009,5,32),brass,0,y,0).rotation.x=Math.PI/2
  }
  const ember=basic(0xff8620);ember.color.multiplyScalar(3)
  const recess=basic(0x110d0a)
  for(let i=0;i<8;i++){
    const a=turn*i/8,s=Math.sin(a),c=Math.cos(a)
    tube(hood,brass,[[s*.26,-.109,c*.26],[s*.207,.079,c*.207],[s*.16,.283,c*.16],[s*.078,.353,c*.078]],.006,9)
  }
  const crown=mesh(hood,new T.TorusGeometry(.062,.015,6,22),brass,0,.402,0)
  crown.rotation.y=.42
  const visor=[[0,-.073,.25],[0,.06,.226],[0,.17,.217]]
  tube(hood,recess,visor,.041,8)
  tube(hood,ember,[[0,-.048,.282],[0,.047,.266],[0,.144,.256]],.012,8)
  for(const side of [-1,1]){
    tube(hood,recess,[[0,.053,.236],[side*.112,.11,.201],[side*.166,.15,.123]],.026,8)
    tube(hood,brass,[[0,.098,.244],[side*.113,.145,.192],[side*.176,.18,.108]],.011,8)
  }
  batch(hood,true)
  return dial
}
export function cast(scene,art,halo,sets,actions){
  const cloth=sets?drapery():null,placeEcho=echoPlacement()
  const motion=sets?staging(actions,cloth):null
  const create=role=>actor(art,halo,role,motion?.mount)
  const hero=create('hero'),echo=create('echo'),boss=create('astron')
  const clock={value:0}
  const dial=sets?dress(boss,sets,'boss',clock):sundial(boss)
  boss.root.scale.setScalar(.79)
  hero.setWeapon('sword');echo.setWeapon('sword')
  if(sets){
    dress(hero,sets,'hero',clock)
    dress(echo,sets,'echo',clock)
  }else{
    const plume=hero.root.getObjectByName('Horsehair')
    const colors=plume.geometry.attributes.color
    for(let i=0;i<colors.count;i++){
      const l=.37+colors.getZ(i)*.7
      colors.setXYZ(i,l,l*.88,l*.67)
    }
    colors.needsUpdate=true
    hero.setGear([0,1,2,3].map(slot=>({slot,rarity:3,affix:0,id:slot+1,temper:3})))
  }
  const shade=[]
  for(const rig of [hero,echo,boss]){
    scene.add(rig.root)
    if(!sets)rig.root.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      if(rig===echo){
        if(m.isMeshPhongMaterial){m.color.setHex(0x82f7e4);m.emissive.setHex(0x146363)}
      }else{
        if(o.name==='Star mantle'&&rig===boss)m.color.setHex(0x52241d)
        if(m.name==='steel')m.color.setHex(rig===boss?0x604537:0x8c9eb9)
        if(m.name==='gold')m.color.setHex(rig===boss?0xf2bc65:0xffdc92)
        if(m.name==='fabric')m.color.setHex(rig===boss?0x691d13:0x4e2580)
      }
    })
    const r=rig===boss?5:2.8
    const shadow=mesh(scene,new T.PlaneGeometry(r,r),new T.MeshBasicMaterial({map:halo,color:0x030306,
      transparent:true,opacity:rig===echo?.44:.97,depthWrite:false}))
    shadow.rotation.x=-Math.PI/2;shadow.renderOrder=2;shade.push(shadow)
  }
  const light=new T.PointLight(0x58f5f1,3,3.6);scene.add(light)
  function update(g,t,dt,empty){
    const m=g.enemies[0]
    hero.root.visible=boss.root.visible=!empty
    if(empty){echo.root.visible=light.visible=false;shade.forEach(s=>s.visible=false);return}
    echo.root.visible=!!g.echo&&!empty
    motion?.sample(g,dt)
    boss.update(m,t,dt,m,g.court)
    hero.update(g.hero,t,dt,undefined,g.court)
    const displayed=cloth?placeEcho(g,dt):g.echo
    if(displayed)echo.update(displayed,t,dt,undefined,g.court)
    cloth?.finish()
    clock.value=t
    dial.rotation.z=-g.time*.23
    light.visible=echo.root.visible
    light.position.copy(echo.root.position);light.position.y=1.1
    for(const [i,rig] of [hero,echo,boss].entries()){
      shade[i].visible=rig.root.visible
      shade[i].position.set(rig.root.position.x,.041,rig.root.position.z)
    }
  }
  function isolate(name){
    const objects=[hero.root,echo.root,boss.root,...shade,light]
    const keep=objects.map(o=>o.visible)
    const index=['hero','echo','boss'].indexOf(name)
    objects.forEach((o,i)=>{if(i%3!==index||i===6)o.visible=false})
    return ()=>objects.forEach((o,i)=>o.visible=keep[i])
  }
  const ankle=echo.root.getObjectByName('foot_l'),pos=new T.Vector3()
  const airborne=()=>ankle.getWorldPosition(pos).y>.35
  return {hero,echo,boss,update,isolate,airborne}
}
