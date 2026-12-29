import * as T from 'three'
import {basic,batch,glow,metal,tube} from './art'
import {arc,jewel,sides,star} from './armour-parts'
import {isWeapon,type WeaponId} from './weapons.ts'
import type {Frame} from './combat.ts'

export type EvolutionLook={
  skin:number
  gems:number[]
  legendary:boolean[]
  set:number
  setAffix?:number
  low?:boolean
}

// Values are elevations in the weapon's local grip frame, never combat reach.
const seats:Record<WeaponId,[number,number]>={
  sword:[.301,1],twins:[.142,.68],greatsword:[.309,1.32],spear:[1.445,.89],staff:[1.492,1.34]
}
const skins=[
  null,
  {steel:0x8d371c,silver:0xffbb38,gold:0xffe7a3,edge:0xff6215,glow:0xffcd53},
  {steel:0x346786,silver:0xc4faff,gold:0x9dcbff,edge:0x70fdff,glow:0xebfeff},
  {steel:0x4b247c,silver:0xd89dff,gold:0xffbede,edge:0xce61ff,glow:0xff80ec}
] as const
type Tint=NonNullable<(typeof skins)[number]>

function crest(p:T.Group,id:number,trim:T.Material,light:T.Material){
  if(id===1){
    // Paired rising phoenix feathers.
    for(const s of sides)for(let i=0;i<4;i++){
      const x=s*(.108+.041*i),y=.149-.029*i,length=.218-.021*i
      jewel(p,trim,x,y,0,.05,length,.046).rotation.z=-s*(.49+.16*i)
      jewel(p,light,x,y+.013,.009,.019,length*1.13,.044).rotation.z=-s*(.49+.16*i)
    }
  }else if(id===2){
    // A split crescent with ice points. Leave the centre open for the seal.
    for(const s of sides){
      tube(p,trim,[[0,-.047,0],[s*.172,.014,0],[s*.244,.145,0],[s*.211,.298,0]],.023,10)
      jewel(p,light,s*.229,.26,0,.04,.121,.036).rotation.z=s*.24
      jewel(p,trim,s*.136,.098,0,.023,.141,.025).rotation.z=-s*.22
    }
  }else{
    // Crossing orbital bands and step-cut satellites.
    for(const s of sides){
      const ring=arc(p,trim,0,.103,0,.238,.012)
      ring.scale.y=.46
      ring.rotation.z=s*.57
      jewel(p,light,s*.223,.235,0,.053,.105,.047).rotation.z=-s*.57
      jewel(p,trim,s*.221,-.02,0,.035,.063,.029).rotation.z=s*.57
    }
  }
  for(const face of sides){
    star(p,trim,0,0,face*.108,.119,.142,.025).rotation.y=face===1?0:Math.PI
    jewel(p,light,0,0,face*.128,.048,.072,.025)
  }
}

function adorn(root:T.Group,skin:number,halo:T.Texture,echo:boolean,low:boolean){
  const tint=skins[skin]!
  const id=isWeapon(root.userData.weaponId)?root.userData.weaponId:'sword'
  const [height,size]=seats[id]
  const saved=new Map<T.Mesh,T.Material>()
  const paints=new Map<T.Material,T.Material>()
  for(const part of root.children){
    if(!(part instanceof T.Mesh)||Array.isArray(part.material))continue
    const base=part.material as T.Material
    const key=part.userData.weaponFinish||base.name
    if(!Object.hasOwn(tint,key))continue
    if(!paints.has(base)){
      // Never recolour the actor's shared armour or modify map ownership.
      const paint=base.clone()
      paint.onBeforeCompile=base.onBeforeCompile
      if('color' in paint&&paint.color instanceof T.Color){
        const color=new T.Color(tint[key as keyof Tint])
        paint.color.lerp(color,echo?.42:1)
        if(!echo&&(key==='glow'||key==='edge'))paint.color.multiplyScalar(1.65)
      }
      paints.set(base,paint)
    }
    saved.set(part,base)
    part.material=paints.get(base)!
  }
  const trim=metal(tint.gold,.25,.77),light=basic(tint.glow)
  light.toneMapped=false
  if(echo)for(const m of [trim,light]){
    m.transparent=true;m.opacity=.52;m.depthWrite=false
    m.color.lerp(new T.Color(0x82ffff),.56)
  }
  // A sibling mount follows the selected weapon but never enters the
  // weapon's cached floor-contact probes, including on the off hand.
  const mount=new T.Group(),ornament=new T.Group()
  mount.name='Weapon finery'
  mount.add(ornament)
  ornament.position.y=height
  ornament.scale.setScalar(size)
  crest(ornament,skin,trim,light)
  batch(ornament)
  if(echo)for(const child of ornament.children)child.renderOrder=3
  const flare=low||echo?null:glow(ornament,halo,0,.03,0,.78,tint.edge)
  const crystal=light.color.clone()
  function update(pulse:number){
    if(root.parent!==mount.parent){
      mount.removeFromParent()
      root.parent?.add(mount)
    }
    mount.visible=root.visible
    mount.position.copy(root.position);mount.quaternion.copy(root.quaternion);mount.scale.copy(root.scale)
    light.color.copy(crystal).multiplyScalar(1.18+pulse*.91)
    trim.emissive.copy(crystal).multiplyScalar(.06+pulse*.21)
    if(flare)flare.material.opacity=.29+.61*pulse
  }
  function remove(){
    mount.removeFromParent()
    for(const [part,base] of saved)part.material=base
    for(const paint of paints.values())paint.dispose()
    for(const part of ornament.children)if(part instanceof T.Mesh)part.geometry.dispose()
    trim.dispose();light.dispose();flare?.material.dispose()
  }
  return {root,update,remove}
}

export function finery(halo:T.Texture,echo:boolean){
  const still=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  let skin=0,low=false,flash=0
  let main:ReturnType<typeof adorn>|undefined,off:typeof main
  function setFinery(look:EvolutionLook){
    const next=skins[look.skin]?look.skin:0
    if(next===skin&&!!look.low===low)return
    skin=next;low=!!look.low
    main?.remove();off?.remove()
    main=off=undefined
  }
  function update(right:T.Group,left:T.Group|undefined,f:Frame,t:number,dt:number){
    if(!skin)return
    if(right!==main?.root){
      main?.remove()
      main=adorn(right,skin,halo,echo,low)
    }
    if(left!==off?.root){
      off?.remove()
      off=left?adorn(left,skin,halo,echo,low):undefined
    }
    const calm=still?.matches||low
    flash=calm?0:f.hit||f.pose==='cast'?1:flash*Math.exp(-9*dt)
    const pulse=calm?.26:.24+.15*Math.sin(t*3)+.6*flash
    main.update(pulse)
    off?.update(pulse)
  }
  return {setFinery,update}
}
