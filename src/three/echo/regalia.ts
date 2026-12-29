import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Art, basic, batch, glow, mesh, panel, round, tube, turn} from './art'
import {armourMetal} from './metalwork'
import {arc,embossed,gem,jewel,plate,sides,star,type Outfit} from './armour-parts'
import {helmet} from './headgear'
import {limbs} from './limbs'

// Share immutable geometry only. The hero and echo retain independent
// skeletons, shader state and hit flashes when their clips diverge.
type Shell={key:keyof Palette,geometry:T.BufferGeometry}
const heroShells=new WeakMap<Art,Shell[]>()

// Bind each rigid plate to its joint in the source bind pose, then merge
// by surface so even the articulated fingers need no extra draw calls.
function armourRig(avatar:T.Object3D,body:T.SkinnedMesh) {
  const mounts = new Map<T.Bone,T.Group>()
  function attach(name:string) {
    const joint=avatar.getObjectByName(name) as T.Bone
    const layer=new T.Group()
    mounts.set(joint,layer)
    return layer
  }
  function finish():Shell[] {
    const inverse=body.bindMatrix.clone().invert()
    const parts=new Map<T.Material,T.BufferGeometry[]>()
    for (const [bone,layer] of mounts) {
      const joint=body.skeleton.bones.indexOf(bone)
      if (joint<0) throw new Error('Missing joint '+bone.name)
      const bind=body.skeleton.boneInverses[joint].clone().invert().premultiply(inverse)
      for (const child of layer.children) {
        if (!(child instanceof T.Mesh)) continue
        const g:T.BufferGeometry=child.geometry
        child.updateMatrix()
        g.applyMatrix4(new T.Matrix4().multiplyMatrices(bind,child.matrix))
        const n=g.attributes.position.count
        if (!g.index) {
          const index=new Uint16Array(n)
          for(let i=0;i<n;i++)index[i]=i
          g.setIndex(new T.BufferAttribute(index,1))
        }
        // Each plate has a single influence. Normalized bytes encode 0 and
        // 1 exactly, including on the smallest articulated finger plates.
        const joints=body.skeleton.bones.length<=256?new Uint8Array(n*4):new Uint16Array(n*4)
        const weights=new Uint8Array(n*4)
        for (let i=0; i<n; i++) {
          joints[i*4]=joint
          weights[i*4]=255
        }
        g.setAttribute('skinIndex',new T.BufferAttribute(joints,4))
        g.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true))
        if (!parts.has(child.material)) parts.set(child.material,[])
        parts.get(child.material)!.push(g)
      }
    }
    const shells:Shell[]=[]
    for (const [material,geometries] of parts) {
      shells.push({key:material.name as keyof Palette,geometry:mergeGeometries(geometries)})
      for (const g of geometries) g.dispose()
    }
    return shells
  }
  return {attach,finish}
}

function palette(art:Art,role:Outfit) {
  const ally=role==='hero'||role==='echo', boss=role==='astron'
  const steel=armourMetal(ally?0x435374:boss?0x534855:role==='lancer'?0x5a7386:0x676572,.55,.74)
  steel.normalScale.setScalar(.73)
  const silver=armourMetal(ally?0xc8d6e8:0xcac3b6,.43,.81)
  silver.normalScale.setScalar(.62)
  const gold=armourMetal(ally?0xeeba70:boss?0xd6914e:0xc99761,.49,.78)
  const suit=art.surface('leather',0x524555,.17,.88)
  const cloth=ally?0x5c2988:role==='oracle'?0x219491:role==='archer'?0x8e482d:role==='lancer'?0x393880:0x98202a
  const fabric=art.surface('cloth',cloth,.035,.95)
  const glow=basic(ally?0x54eeff:role==='oracle'?0x38ffce:role==='archer'?0xffa136:0xff4109)
  const edge=basic(ally?0xffb943:0xff6622)
  const colors={steel,silver,gold,suit,fabric,glow,edge}
  for (const [key,mat] of Object.entries(colors)) mat.name=key
  return colors
}
export type Palette=ReturnType<typeof palette>

function quiver(torso:T.Group,m:Palette){
  // Shoulder-mounted case. Space the fletching in a fan so the bundle is
  // legible from the front as well as over the archer's cloak.
  const tilt=-.43
  round(torso,m.suit,.16,.041,-.259,.093,.068,.515,12).rotation.z=tilt
  for(const y of [-.24,.176,.24]){
    const r=y<0?.074:.097
    round(torso,m.gold,.16-y*Math.sin(tilt),.041+y*Math.cos(tilt),-.259,r,r,.022,12).rotation.z=tilt
  }
  for(let i=-2;i<=2;i++){
    const lean=-.44-i*.094,x=.269+i*.021,z=-.259+.043*(i%2)
    const length=.26+.036*Math.cos(i*2)
    const dx=-Math.sin(lean),dy=Math.cos(lean)
    round(torso,m.gold,x+dx*length*.5,.254+dy*length*.5,z,.007,.007,length,6).rotation.z=lean
    const fletch=jewel(torso,i%2?m.fabric:m.silver,x+dx*(length-.021),.254+dy*(length-.021),z,.024,.073,.018)
    fletch.rotation.z=lean
  }
  tube(torso,m.suit,[[.176,.209,-.208],[.184,.188,.029],[.122,.151,.156],[-.118,-.104,.152],
    [-.166,-.174,.082]],.024,10)
  for(let i=0;i<4;i++){
    const x=.099-i*.038,y=.113-i*.038
    round(torso,m.gold,x,y,.191,.012,.013,.091,7).rotation.z=-.74
    jewel(torso,m.silver,x+.025,y-.028,.19,.023,.038,.009).rotation.z=.74
  }
}

function breastplate(torso:T.Group,m:Palette){
  const {steel,gold,silver,glow}=m
  embossed(torso,steel,[[-.127,.072,.179,.143,.031],[-.093,.203,.199,.071,.082],
    [.002,.244,.226,.048,.076],[.103,.225,.215,.093,.027],
    [.166,.181,.178,.108,-.014],[.186,.138,.151,.104,-.011]],9)
  embossed(torso,gold,[[-.131,.072,.181,.146,.031],[-.122,.072,.185,.147,.032]])
  for(const s of sides){
    tube(torso,gold,[[0,-.13,.181],[s*.081,-.067,.172],[s*.149,-.037,.149],
      [s*.209,.013,.111],[s*.229,.065,.061]],.006,10)
    tube(torso,gold,[[0,.074,.229],[s*.093,.094,.192],[s*.173,.137,.14]],.004,7)
    const brooch=gem(torso,gold,s*.184,.14,.135,.041,.043,.026)
    brooch.rotation.order='YXZ';brooch.rotation.y=s*.561
    jewel(torso,steel,s*.193,.141,.151,.023,.025,.017)
  }
  // The surrounding dials and their inset divisions are pressed directly
  // into the keel, leaving the four brightest spokes to frame the stone.
  const y=.038
  arc(torso,gold,0,y,.221,.083,.006)
  arc(torso,gold,0,y,.226,.062,.004)
  for(let i=0;i<12;i++){
    const a=turn*i/12
    jewel(torso,gold,.071*Math.sin(a),y+.071*Math.cos(a),.227,.0035,.013,.003).rotation.z=-a
  }
  star(torso,gold,0,y,.227,.123,.122,.022)
  arc(torso,silver,0,y,.246,.036,.005)
  gem(torso,glow,0,y,.246,.026,.029,.016)
  jewel(torso,silver,-.01,y+.009,.261,.005,.008,.003)
}

function harness(attach:(name:string)=>T.Group,m:Palette,role:Outfit){
  const {steel,gold,silver,suit,fabric,glow}=m
  const boss=role==='astron',hero=role==='hero'||role==='echo',archer=role==='archer'
  const base=archer?suit:role==='oracle'?fabric:steel
  const torso=attach('spine_03'), waist=attach('pelvis')
  plate(torso,base,[[-.14,.152,.12,0,-.036],[-.043,.226,.166],[.091,.274,.196],[.176,.239,.156],[.223,.133,.115]],.045)
  for(let i=0;i<3;i++){
    const y=-.175+i*.055, r=.178+i*.014
    plate(torso,base,[[y-.069,r+.003,.146,0,-.018],[y-.028,r,.15],[y+.017,r-.009,.141]])
    plate(torso,archer?suit:gold,[[y-.072,r+.008,.15,0,-.019],[y-.065,r+.008,.15,0,-.019]])
    if(hero)embossed(torso,steel,[[y-.092,.084,.153,.139,.031],[y-.072,r,.164,.047,.053],
      [y+.012,r-.011,.165,.081,.021]])
  }
  const ribs=hero||boss?0:archer?1:3
  for (const side of sides) {
    for(let i=0;i<ribs;i++){
      const y=i*.048
      tube(torso,i===0?gold:silver,[[0,y-.113,.153],[side*.112,y-.041,.158],[side*.196,y+.053,.121],
        [side*.24,y+.071,.015]],i===0?.011:.005,9)
    }
    if(!hero){
      jewel(torso,gold,side*.184,.164,.101,.054,.047,.029)
      jewel(torso,steel,side*.183,.165,.127,.027,.029,.013)
    }
    // Two overlapping pointed tassets over the hips.
    for (let i=0;i<2;i++){
      const item=panel(waist,base,[[-.1*side,0],[.036*side,.037],[.094*side,-.083],[.012*side,-.208],[-.123*side,-.109]],
        .026,side*.126,.048-i*.103,.09)
      item.rotation.set(.16,side*.46,side*.24)
      tube(waist,gold,[[.047*side,-.043-i*.1,.151],[side*.144,-.121-i*.103,.141],[side*.235,-.023-i*.103,.074]],.008,5)
    }
  }
  const neck=attach('neck_01')
  for(let i=0;i<(boss?2:3);i++){
    const r=(hero?.258:.226)-.028*i,y=-.117+i*.047
    const fold=plate(neck,fabric,[[y-.014,r*.79,.158,0,-.041],[y+.014,r*.96,.183,0,-.047],
      [y+.041,r,.2,0,-.046],[y+.066,r*.897,.179,0,-.041]],.071)
    fold.rotation.z=i%2?.19:-.158
  }
  plate(waist,suit,[[.016,.193,.144],[.099,.19,.147]])
  for(const y of [.022,.098])plate(waist,gold,[[y,.197,.15],[y+.011,.197,.15]])
  jewel(waist,gold,0,.062,.161,.071,.066,.024)
  jewel(waist,suit,0,.062,.183,.042,.035,.013)
  if(archer){
    quiver(torso,m)
  }else if(hero){
    star(waist,gold,0,.062,.199,.043,.039,.009)
    breastplate(torso,m)
  }else if (!boss) {
    arc(torso,gold,0,.064,.212,.079,.008)
    jewel(torso,gold,0,.064,.213,.051,.082,.024)
    jewel(torso,glow,0,.064,.242,.031,.046,.016)
    if(role==='oracle'){
      for(const s of sides){
        tube(torso,gold,[[s*.184,.138,.13],[s*.149,-.007,.18],[s*.071,-.128,.157],
          [0,-.149,.169]],.004,10)
        for(let i=0;i<3;i++){
          const x=s*(.149-i*.042),y=-.037-i*.053
          jewel(torso,gold,x,y,.189,.021,.046,.012)
          jewel(torso,glow,x,y,.202,.009,.021,.007)
        }
      }
    }
  } else {
    arc(waist,gold,0,.06,.195,.078,.01)
    star(waist,gold,0,.06,.202,.067,.077)
    for(const s of sides){
      // A fixed yoke joins the moving shutters to the breastplate.
      round(torso,steel,s*.241,.042,.157,.061,.068,.312,10)
      round(torso,gold,s*.241,.042,.201,.027,.027,.297,10)
      for(const y of [-.078,.157])round(torso,steel,s*.241,y,.201,.037,.037,.035,10)
      for(let i=0;i<9;i++){
        const u=i/8
        const link=mesh(torso,new T.TorusGeometry(.024,.006,4,7),i%2?gold:silver,
          s*(.017+u*.254),-.167+u*u*.27,.181-u*.077)
        link.rotation.set(0,i%2?.87:0,s*u)
      }
    }
  }
}

export function armour(art:Art,avatar:T.Object3D,role:Outfit) {
  const m=palette(art,role)
  avatar.traverse(n=>{
    if (n instanceof T.SkinnedMesh) {
      n.material=m.suit
      n.castShadow=n.receiveShadow=true
      n.frustumCulled=false
    }
  })
  const body=avatar.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh
  const ally=role==='hero'||role==='echo'
  let shells=ally?heroShells.get(art):undefined
  if(!shells){
    const rig=armourRig(avatar,body)
    helmet(rig.attach('Head'),m,role)
    harness(rig.attach,m,role)
    limbs(rig.attach,m,role)
    shells=rig.finish()
    if(ally)heroShells.set(art,shells)
  }
  for(const {geometry,key} of shells){
    const shell=new T.SkinnedMesh(geometry,m[key])
    shell.name='Armour '+key
    shell.bind(body.skeleton,body.bindMatrix)
    shell.frustumCulled=false
    shell.castShadow=shell.receiveShadow=true
    body.parent!.add(shell)
  }
  return m
}

// A double set of articulated chest shutters hides the hot miniature sun until
// phase two. During stagger they open further, matching the damage window.
export function furnace(spine:T.Object3D,m:Palette,halo:T.Texture) {
  const core=new T.Group()
  core.position.set(0,.043,.236)
  spine.add(core)
  // Ribbons of heat are baked into the moving surface. The lit cage can
  // turn independently without a new pass or a second dynamic point light.
  const sphere=new T.SphereGeometry(.118,28,18)
  const pos=sphere.attributes.position,colors:number[]=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const field=Math.sin(94*x+Math.sin(59*y)*2.7)+Math.cos(120*z+62*y)+Math.sin(164*y+78*x)
    const heat=T.MathUtils.smoothstep(field,-1.68,1.8)
    colors.push(1.05+2.95*heat,.082+1.37*heat,.011+.32*heat**3)
  }
  sphere.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const sun=mesh(core,sphere,new T.MeshBasicMaterial({vertexColors:true}))
  const flare=glow(core,halo,0,0,.188,.92,0xff7115)
  const arms=[0,1,2].map(i=>arc(core,m.gold,0,0,0,.133+i*.019,.009))
  const shutters=sides.map(s=>{
    const hinge=new T.Group()
    hinge.position.set(s*.241,0,-.035)
    core.add(hinge)
    for(let i=0;i<3;i++){
      const h=.11-i*.108
      // Broken feather-shaped shutters frame the core through the fissures.
      const x=i===1?.184:.221
      const shape=[[0,.011],[-s*.116,.06],[-s*x,.039],[-s*(x-.036),-.012],
        [-s*(x-.01),-.061],[-s*.12,-.052],[s*.017,-.074]]
      const flap=panel(hinge,m.steel,shape,.037,0,h,.031)
      flap.rotation.y=s*.493
      const trim=tube(hinge,m.gold,[[s*.004,.011,.05],[-s*.055,.033,.05],
        [-s*.116,.053,.05],[-s*x*.908,.041,.05]],.006,7)
      const split=tube(hinge,m.edge,[[-s*.024,-.048,.05],[-s*.077,-.019,.05],
        [-s*.094,-.027,.05],[-s*.146,.009,.05]],.004,6)
      for(const part of [trim,split]){
        part.position.copy(flap.position);part.rotation.copy(flap.rotation)
      }
      jewel(hinge,m.gold,-s*.03,h+.012,.103,.011,.011,.008)
    }
    batch(hinge,true)
    return hinge
  })
  let opening=0
  return (phase:number,exposed:boolean,t:number,dt:number,reset:boolean)=>{
    const goal=phase===1?0:exposed?1.78:phase===2?1.28:1.55
    opening=reset?goal:T.MathUtils.damp(opening,goal,6.8,dt)
    shutters.forEach((panel,i)=>panel.rotation.y=sides[i]*opening)
    arms.forEach((ring,i)=>{
      ring.rotation.set(.36+i*.87,t*(i+1)*.79+.41*i,t*.25)
      ring.scale.setScalar(.74+.26*Math.min(1,opening))
    })
    sun.rotation.set(t*.477,t*.82,t*.294)
    sun.scale.setScalar((phase===1?.62:exposed?1.1:.94)+Math.sin(t*7)*.041)
    flare.material.opacity=(.19+opening*.5)*(.78+.15*Math.sin(t*8))
    m.edge.color.setHex(phase===1?0xd33908:phase===2?0xff961b:0xffed85)
  }
}
