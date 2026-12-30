import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {forged} from '../src/three/echo/metalwork.ts'
import {paint} from '../src/three/echo/art.ts'

export async function vestments(){
  const {scene}=await new GLTFLoader().loadAsync('./a2/vestments.glb')
  const sets={Vesper:[],Sexton:[]}
  scene.traverse(o=>{
    if(!o.isMesh)return
    const {role,socket,finish}=o.userData
    sets[role].push({socket,finish,geometry:o.geometry})
  })
  return sets
}

function damask(boss,spirit){
  return paint(768,1024,c=>{
    const dye=c.createLinearGradient(0,0,105,1024)
    for(const [i,tint] of (boss?['#413232','#753b2e','#402023']:spirit?['#266565','#67bbac','#255356']:['#201939','#58367f','#241845']).entries())
      dye.addColorStop(i/2,tint)
    c.fillStyle=dye;c.fillRect(0,0,768,1024)
    for(let i=0;i<1024;i+=2){
      c.fillStyle=i%4?'#06081927':'#fff9db16';c.fillRect(0,i,768,1)
    }
    const gold=c.createLinearGradient(0,0,694,1030)
    const threads=['#825335','#ffe0a4','#9b633c','#ffde92','#99592b']
    threads.forEach((v,i)=>gold.addColorStop(i*.25,spirit?'#a8ffea':v))
    c.strokeStyle=gold;c.fillStyle=gold
    function stitch(pts,width){
      c.lineWidth=width;c.beginPath()
      for(const p of pts)c.lineTo(...p)
      c.stroke()
    }
    for(const s of [-1,1]){
      c.save();c.translate(384,0);c.scale(s,1)
      for(const u of [0,14])stitch([[365-u,0],[355-u,682],[323-u,874],[0,963-u]],u?2:6)
      for(let j=0;j<12;j++){
        const y=76+j*61,x=337-j*.9
        stitch([[x,y],[x-13,y+16],[x,y+33],[x+13,y+16],[x,y]],3)
      }
      stitch([[0,168],[115,379],[0,704],[78,487],[0,526]],5)
      stitch([[0,753],[161,407],[210,315],[138,483],[209,419],[0,839]],3)
      for(let j=0;j<4;j++)stitch([[70+54*j,904-15*j],[106+54*j,813-15*j],[89+54*j,895-15*j]],4)
      c.restore()
    }
    for(const r of [76,96,105]){
      c.lineWidth=r===96?6:3;c.beginPath();c.arc(384,457,r,0,Math.PI*2);c.stroke()
    }
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6
      stitch([74,94].map(r=>[384+r*Math.sin(a),457+r*Math.cos(a)]),4)
    }
    stitch([[384,222],[384,588]],6)
    stitch([[384,457],[449,489]],6)
    c.globalCompositeOperation='destination-out'
    for(let j=0;j<91;j++){
      const x=(j*199)%768,tip=1023-(j%8)*4.2-(boss?123:40)*Math.sin(j*17)**8
      c.beginPath();c.moveTo(x-11,1024);c.lineTo(x+9,tip);c.lineTo(x+14,1024);c.fill()
    }
    // Part the echo's hem into separately legible streamers.
    for(const x of spirit?[190,338,500,654]:boss?[93,291,564]:[122,631]){
      c.beginPath();c.moveTo(x-42,1024);c.quadraticCurveTo(x+5,848,x,spirit?409:622)
      c.quadraticCurveTo(x+23,865,x+66,1024);c.fill()
    }
  })
}

function metal(tint,roughness,metalness,heavy,flash){
  const m=forged(tint,roughness,metalness)
  m.normalScale.setScalar(heavy?.73:.49)
  m.side=T.DoubleSide
  m.envMapIntensity=heavy?1.25:1.1
  m.onBeforeCompile=s=>{
    s.uniforms.strike={value:flash}
    s.uniforms.cold={value:heavy?0:1}
    s.fragmentShader='uniform vec3 strike;uniform float cold;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(vViewPosition);
      float rim=pow(1.-abs(dot(normal,eye)),2.5);
      vec3 sky=mix(vec3(.40,.31,.20),vec3(.51,.71,.95),cold);
      float strip=pow(max(0.,dot(reflect(-eye,normal),normalize(vec3(-.3,.81,.29)))),9.);
      outgoingLight+=diffuseColor.rgb*(.069+.052*cold)+sky*(rim*(.14+.12*cold)+.28*strip)*(1.-roughnessFactor*.63);
      outgoingLight+=strike*vec3(.22,.27,.3)*(.32+.68*rim);
      #include <opaque_fragment>
    `)
  }
  return m
}

function spiritMaterial(kind,clock,cloth=null){
  const bright=['Gilt','Edge','Hone','Ice','Horsehair'].includes(kind)
  const haze=!!cloth
  const m=new T.MeshPhongMaterial({color:bright?0x87e4d7:haze?0x348f89:0x256260,
    shininess:54,map:cloth,alphaTest:haze?.12:0,transparent:true,side:T.DoubleSide,
    depthWrite:!haze,forceSinglePass:true,opacity:bright?.86:haze?.47:.79})
  m.onBeforeCompile=s=>{
    s.uniforms.hour=clock
    s.uniforms.silverThread={value:bright?1:0}
    s.uniforms.streaming={value:haze?1:0}
    s.vertexShader='varying vec3 drift;uniform float hour,streaming;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #ifdef USE_MAP
        // Only the spectral silk lifts clear of the physical drape at the hem.
        float loose=pow(1.-uv.y,1.76)*streaming;
        float curl=sin(uv.x*15.+uv.y*6.-hour*4.3);
        transformed.z-=loose*(.59+.19*curl);
        transformed.y+=loose*(.52+.21*curl);
        transformed.x+=loose*(.19*sin(hour*3.+uv.y*7.)+(uv.x-.5)*.37);
      #endif
      drift=(modelMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>`)
    s.fragmentShader='varying vec3 drift; uniform float hour,silverThread;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.25);
      float band=pow(.5+.5*sin(7.2*drift.y-3.6*hour+.92*sin(5.*drift.x)),6.);
      vec3 jade=vec3(.31,1.,.86);
      outgoingLight=min(outgoingLight,vec3(.44,.82,.73))*.43+jade*(.038+.129*silverThread+band*.058);
      outgoingLight+=vec3(.37,1.1,.92)*grazing*(.86+.32*band);
      diffuseColor.a=min(1.,diffuseColor.a+.29*grazing);
      #include <opaque_fragment>
    `)
  }
  return m
}

// Each piece is modelled in its socket's local space. Resolve bind matrices once,
// then combine by finish, keeping one rigid influence per vertex.
function fit(geometry,socket,body){
  const skeleton=body.skeleton
  const index=skeleton.bones.findIndex(b=>b.name===socket)
  if(index<0)throw Error('Missing armour joint '+socket)
  const bind=body.bindMatrix.clone().invert().multiply(skeleton.boneInverses[index].clone().invert())
  const g=geometry.clone().applyMatrix4(bind)
  const count=g.attributes.position.count,indices=new Uint16Array(count*4),weights=new Uint8Array(count*4)
  for(let i=0;i<count;i++){indices[i*4]=index;weights[i*4]=255}
  g.setAttribute('skinIndex',new T.BufferAttribute(indices,4))
  g.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true))
  return g
}

function retainInnerArmour(o,replaced){
  const g=o.geometry,indices=g.index.array,keep=[]
  const skip=o.skeleton.bones.map(b=>replaced.has(b.name))
  for(let i=0;i<indices.length;i+=3){
    if(!skip[g.attributes.skinIndex.getX(indices[i])])keep.push(indices[i],indices[i+1],indices[i+2])
  }
  if(!keep.length)o.visible=false
  else if(keep.length!==indices.length){
    // The other meshes continue to share immutable source vertex buffers.
    const rest=new T.BufferGeometry()
    for(const [key,value] of Object.entries(g.attributes))rest.setAttribute(key,value)
    rest.setIndex(keep);o.geometry=rest
  }
}

export function dress(rig,sets,who,clock){
  const heavy=who==='boss',ghost=who==='echo'
  const parts=heavy?sets.Sexton:sets.Vesper
  const root=rig.root,body=root.getObjectByProperty('isSkinnedMesh',true)
  const hand=root.getObjectByName('hand_r')
  const grip=hand.children.find(o=>o.isGroup&&Math.abs(o.position.y-.09)<.0001)
  if(!grip)throw Error('No right-hand weapon socket')
  const joints=new Set(parts.map(p=>p.socket))
  const flash=root.getObjectByName('Armour steel').material.emissive
  const fabrics=damask(heavy,ghost)
  const mats={}
  if(ghost){
    for(const kind of ['Steel','Edge','Gilt','Black','Hone','Ice','Horsehair'])mats[kind]=spiritMaterial(kind,clock)
  }else{
    const forge=(c,r,m)=>metal(c,r,m,heavy,flash)
    mats.Steel=forge(heavy?0x786c5e:0x4e5c73,heavy?.6:.44,.81)
    mats.Edge=forge(heavy?0xb2a189:0xc2cde0,.37,.79)
    mats.Gilt=forge(heavy?0xc79e63:0xdcae68,.43,.77)
    mats.Black=forge(heavy?0x27201b:0x232232,.7,.49)
    mats.Hone=forge(0xffffff,.24,.86)
    mats.Fire=new T.MeshBasicMaterial({color:new T.Color(3.1,.71,.086)})
    mats.Ice=new T.MeshBasicMaterial({color:new T.Color(.44,1.39,1.46)})
  }
  if(ghost)mats.Linen=spiritMaterial('silk',clock)
  else{
    mats.Linen=root.getObjectByName('Armour fabric').material.clone()
    mats.Linen.side=T.DoubleSide
    mats.Linen.map=null
    mats.Linen.color.setHex(heavy?0x77634f:0x33204e)
    mats.Linen.roughness=.92
    mats.Linen.metalness=0
  }
  root.traverse(o=>{
    if(!o.isMesh)return
    if(o.isSkinnedMesh&&o.name.startsWith('Armour '))retainInnerArmour(o,joints)
    if(heavy&&!o.isSkinnedMesh&&o.material.name==='steel')o.material=mats.Steel
    if(heavy&&!o.isSkinnedMesh&&o.material.name==='gold')o.material=mats.Gilt
    if(o.name==='Star mantle'){
      if(ghost)o.material=spiritMaterial('silk',clock,fabrics)
      else{
        o.material.map=fabrics;o.material.color.setHex(0xffffff)
        o.material.roughness=.84;o.material.metalness=.075
        o.material.onBeforeCompile=s=>{
          s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            float thread=smoothstep(.088,.33,diffuseColor.g);
            roughnessFactor=mix(roughnessFactor,.34,thread);
          `).replace('#include <metalnessmap_fragment>',`
            #include <metalnessmap_fragment>
            metalnessFactor=mix(metalnessFactor,.67,thread);
          `)
        }
      }
    }else if(o.name==='Horsehair'){
      o.scale.set(ghost?1.25:.97,1.04,ghost?.87:.77)
      if(ghost)o.material=mats.Horsehair
      else{
        const col=o.geometry.attributes.color
        for(let i=0;i<col.count;i++){
          const l=.4+.74*col.getZ(i)
          col.setXYZ(i,l,l*.856,l*.622)
        }
        col.needsUpdate=true
        o.material.roughness=.52
      }
    }else if(o.isSkinnedMesh){
      const id=o.name.replace('Armour ','')
      if(ghost)o.material=mats[({gold:'Gilt',silver:'Edge',steel:'Steel',glow:'Ice'})[id]||'Black']
      else if(id==='fabric')o.material.color.setHex(heavy?0x52291e:0x39214d)
      else if(id==='steel')o.material=mats.Steel
      else if(id==='silver')o.material=mats.Edge
      else if(id==='gold')o.material=mats.Gilt
    }
  })
  if(!heavy){
    // Additional wisps follow the animated guide mesh.
    const plume=root.getObjectByName('Horsehair')
    for(const side of [-1,1]){
      const wisp=new T.Mesh(plume.geometry,plume.material)
      wisp.position.copy(plume.position)
      wisp.rotation.y=side*.068
      wisp.scale.copy(plume.scale).multiply(new T.Vector3(.83,side>0?.82:1.18,.92+side*.04))
      wisp.frustumCulled=false;wisp.renderOrder=plume.renderOrder
      plume.parent.add(wisp)
    }
  }
  const batches=new Map()
  const dial=new T.Group(),pointer=new T.Group()
  if(heavy){
    root.getObjectByName('spine_03').add(dial)
    dial.position.set(0,.318,-.336);dial.add(pointer)
  }
  const mounts={weapon:grip,pointer,dial}
  grip.clear()
  for(const {socket,finish,geometry} of parts){
    const mat=mats[finish]
    if(!mat)throw Error('Unmapped armour finish '+finish)
    if(['weapon','pointer','dial'].includes(socket)){
      const piece=new T.Mesh(geometry,mat)
      piece.castShadow=piece.receiveShadow=!ghost
      piece.renderOrder=ghost?3:0
      mounts[socket].add(piece)
    }else{
      if(!batches.has(mat))batches.set(mat,[])
      batches.get(mat).push(fit(geometry,socket,body))
    }
  }
  for(const [mat,geometries] of batches){
    const shell=new T.SkinnedMesh(mergeGeometries(geometries),mat)
    shell.bind(body.skeleton,body.bindMatrix)
    shell.frustumCulled=false;shell.castShadow=shell.receiveShadow=!ghost
    shell.renderOrder=ghost?3:0
    shell.name='Belfry '+who+' '+Object.keys(mats).find(k=>mats[k]===mat)
    body.parent.add(shell)
    for(const g of geometries)g.dispose()
  }
  return pointer
}
