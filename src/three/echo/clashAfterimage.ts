import * as T from 'three'
import type {Actor} from './knight'
import type {Duel,Event} from './combat'
import {lastPulse} from './impact.ts'

// Armour plates have a single rigid influence per vertex (regalia.ts).
// Snapshot their actual posed vertices, the sword and the simulated cloth.
// The live actor keeps its mixer, skeleton, materials and draw ranges.
function silhouette(hero:Actor){
  const root=hero.root,hand=root.getObjectByName('hand_r')
  const other=root.getObjectByName('hand_l')
  const equipped=(node:T.Mesh)=>node.parent?.parent===hand||
    (node.parent?.parent===other&&node.parent?.name.startsWith('weapon:twins:'))
  const shell=root.getObjectByName('Armour steel') as T.SkinnedMesh
  const skeleton=shell.skeleton
  const joints=skeleton.bones.map(()=>new T.Matrix4())
  const parts:T.Mesh[]=[]
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return
    // Skip the hidden body, individual rivets and runes. Overlapping
    // translucent layers would otherwise obscure the shape of the pose.
    if(node===shell||node.name==='Armour glow'||node.name==='Armour fabric'||node.name==='Armour suit'||
      node.name==='Star mantle'||node.name==='Horsehair'||
      (hand&&equipped(node)&&node.name!=='Sword inlays'))parts.push(node)
  })
  let vertices=0,indices=0
  for(const part of parts){
    const {index,attributes}=part.geometry
    vertices+=attributes.position.count
    indices+=(index?.count??attributes.position.count)*(part.name==='Star mantle'?2:1)
  }
  const faces=vertices<65536?new Uint16Array(indices):new Uint32Array(indices)
  const ink=new Uint8Array(vertices)
  let base=0,k=0
  for(const part of parts){
    const {index,attributes}=part.geometry,n=attributes.position.count
    ink.fill(part.name==='Armour glow'?255:equipped(part)?189:0,base,base+n)
    const start=k
    if(index)for(let i=0;i<index.count;i++)faces[k++]=base+index.getX(i)
    else for(let i=0;i<n;i++)faces[k++]=base+i
    // Both surfaces of the cloth are visible. Keep the armour front-only.
    if(part.name==='Star mantle')for(let i=k-1;i>=start;i--)faces[k++]=faces[i]
    base+=n
  }
  const index=new T.BufferAttribute(faces,1)
  const marks=new T.BufferAttribute(ink,1,true)
  function geometry(){
    const g=new T.BufferGeometry()
    g.setIndex(index);g.setAttribute('ink',marks)
    for(const attr of ['position','normal']){
      g.setAttribute(attr,new T.BufferAttribute(new Float32Array(3*vertices),3).setUsage(T.DynamicDrawUsage))
    }
    return g
  }
  const v=new T.Vector3()
  function capture(g:T.BufferGeometry){
    root.updateWorldMatrix(true,true)
    // The attached skins share the same bind space. Baking into world space
    // keeps each impression fixed even if the actor turns, rolls or swaps.
    for(let i=0;i<joints.length;i++){
      joints[i].multiplyMatrices(skeleton.bones[i].matrixWorld,skeleton.boneInverses[i]).multiply(shell.bindMatrix)
    }
    const points=g.attributes.position,normals=g.attributes.normal
    let k=0
    for(const part of parts){
      const {position,normal,skinIndex}=part.geometry.attributes
      for(let i=0;i<position.count;i++,k++){
        const matrix=skinIndex?joints[skinIndex.getX(i)]:part.matrixWorld
        v.fromBufferAttribute(position,i).applyMatrix4(matrix)
        points.setXYZ(k,v.x,v.y,v.z)
        v.fromBufferAttribute(normal,i).transformDirection(matrix)
        normals.setXYZ(k,v.x,v.y,v.z)
      }
    }
    points.needsUpdate=normals.needsUpdate=true
  }
  return {geometry,capture}
}

const styles={
  dash:      {lit:0x99e9ff,tail:0x5359ba,life:.135,gain:.19},
  evade:     {lit:0xb9ffff,tail:0x3179fd,life:.278,gain:.51},
  flashcut:  {lit:0xfff4c6,tail:0x29dbff,life:.234,gain:.47},
  verdict:   {lit:0xffdf86,tail:0xff6964,life:.216,gain:.41},
  intercept: {lit:0xfff8c8,tail:0xf29832,life:.19,gain:.44},
  chain:     {lit:0xffefbf,tail:0xd88b4e,life:.16,gain:.32},
  ultimate:  {lit:0xfff7dc,tail:0xae6bff,life:.254,gain:.43}
}
type Sign=keyof typeof styles
const vertexShader=/* glsl */`
  attribute float ink;
  varying float trim, height;
  varying vec3 view, surface;
  void main(){
    vec4 point = modelViewMatrix * vec4(position,1.);
    view = -point.xyz;
    surface = normalMatrix * normal;
    height = position.y;
    trim = ink;
    gl_Position = projectionMatrix * point;
  }
`
const fragmentShader=/* glsl */`
  varying float trim, height;
  varying vec3 view, surface;
  uniform vec3 lit, tail;
  uniform float age, gain;
  void main(){
    float edge = 1. - abs(dot(normalize(surface), normalize(view)));
    float rim = edge * edge;
    float wash = smoothstep(-.45, .36, height * .54 - age * .82);
    vec3 color = mix(tail, lit, clamp(.13 + .48 * wash + .4 * rim + .32 * trim - age * .48, 0., 1.));
    // A moving edge catches the armour seams and blade, not the entire
    // body. It uses the captured vertex heights with no new texture pass.
    float seam = 1. - smoothstep(.026,.19,abs(height - mix(-.12,2.55,age)));
    float light = .056 + rim * .86 + .39 * trim + seam*(.08+.37*trim+.21*rim);
    gl_FragColor = vec4(color * (1.6 + rim), gain * light * (.24 + .76 * wash));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function impression(scene:T.Scene,geometry:T.BufferGeometry){
  const uniforms={lit:{value:new T.Color()},tail:{value:new T.Color()},age:{value:0},gain:{value:0}}
  const material=new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Clash afterimage'
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.renderOrder=2
  scene.add(mesh)
  return {mesh,uniforms,style:styles.dash,age:0,x:0,z:0}
}

export function clashAfterimage(scene:T.Scene,hero:Actor){
  const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  const slots:ReturnType<typeof impression>[]=[]
  let shape:ReturnType<typeof silhouette>|undefined
  let pending:Sign|undefined,last:typeof slots[number]|undefined
  let tint:number|undefined
  let motion:Sign|undefined,lastAge=-1,wave=-1
  let weapon:Duel['weaponId']
  function clear(){
    for(const slot of slots)slot.mesh.visible=false
    last=motion=pending=tint=undefined
    lastAge=wave=-1
  }
  function cue(e:Event){
    if(e.ghost)return
    if(e.kind==='hit'&&e.technique!==undefined&&!e.blocked&&lastPulse(e)&&(e.chained||e.technique===3)){
      pending=e.technique===3?'ultimate':'chain'
      tint=e.tint
      return
    }
    if(pending==='ultimate'||pending==='chain')return
    if(e.kind==='evade'||e.kind==='flashcut'||e.kind==='intercept')pending=e.kind
    else if(e.kind==='blade'&&e.art==='verdict')pending='verdict'
    else if(e.kind==='dash'&&!pending)pending='dash'
  }
  function record(kind:Sign,x:number,z:number,low:boolean){
    if(low&&(kind==='dash'||kind==='chain'))return
    const style=styles[kind]
    const near=last?.mesh.visible&&Math.hypot(x-last.x,z-last.z)<.42
    // Upgrade the roll's silhouette in place on a perfect dodge. A counter
    // against a nearby target can rotate the sword without moving the feet,
    // so replace that pose in its slot instead of stacking two bodies.
    const lightOnly=near&&kind==='evade'&&last?.style===styles.dash
    let slot=near||low?last:slots.find(s=>!s.mesh.visible)
    if(!slot&&low)slot=slots[0]
    if(!slot){
      if(slots.length<(low?1:3)){
        shape??=silhouette(hero)
        slot=impression(scene,shape.geometry())
        slots.push(slot)
      }else slot=slots.reduce((a,b)=>a.age>b.age?a:b)
    }
    if(!lightOnly){
      shape!.capture(slot.mesh.geometry)
      slot.x=x;slot.z=z
    }
    slot.mesh.visible=true
    slot.style=style;slot.age=0
    slot.uniforms.lit.value.setHex(style.lit)
    slot.uniforms.tail.value.setHex(tint??style.tail)
    if(tint!==undefined)slot.uniforms.lit.value.lerp(slot.uniforms.tail.value,.31)
    slot.uniforms.gain.value=style.gain
    slot.uniforms.age.value=0
    last=slot
  }
  function draw(g:Duel,dt:number,preview:boolean){
    // The number of vertices can change when a new expedition equips
    // a different weapon. Rebuild the snapshot on the next dodge only.
    if(weapon!==g.weaponId){
      weapon=g.weaponId
      for(const {mesh} of slots){
        mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose()
      }
      slots.length=0;shape=last=undefined
    }
    const h=g.hero
    if(!g.clash&&pending!=='ultimate'&&pending!=='chain')pending=undefined
    const finish=pending==='ultimate'||pending==='chain'||
      (last?.mesh.visible&&(last.style===styles.ultimate||last.style===styles.chain))
    if((!g.clash&&!g.technique)||preview||reduced?.matches||g.mode!=='fight'||(g.interlude&&!finish)||h.warp){
      clear();return
    }
    if(wave!==g.wave&&wave!==-1)clear()
    wave=g.wave
    const low=!!scene.userData.echoLowPower||dt>.034
    for(const slot of slots){
      if(!slot.mesh.visible)continue
      const elapsed=(slot.age+=dt)/slot.style.life
      if(elapsed>=1||(low&&slot!==last)){slot.mesh.visible=false;continue}
      slot.uniforms.age.value=elapsed
      slot.uniforms.gain.value=slot.style.gain*(1-elapsed)**1.38
    }
    const action=!g.clash?undefined:h.pose==='roll'?'dash':h.art==='rush'&&h.empowered?'flashcut':
      h.art==='verdict'?'verdict':undefined
    const start=action!==motion||h.age<lastAge
    const travelling=action&&action!=='dash'&&h.age<(h.contactAt??.14)
    const spaced=last&&Math.hypot(last.x-h.x,last.z-h.z)>.79
    if(pending)record(pending,h.x,h.z,low)
    else if(action&&((start&&h.age<.13)||(!low&&travelling&&spaced)))record(action,h.x,h.z,low)
    pending=tint=undefined
    motion=action;lastAge=h.age
  }
  return {draw,cue,clear}
}
