import * as T from 'three'
import {batch,basic,glow} from './art'
import {arc,gem,jewel,star} from './armour-parts'
import {armourMetal} from './metalwork'
import {limbPlate} from './kitPlates'
import {torsoPlate} from './kitCuirass'
import type {Frame} from './combat'
import {sigilColors,type GearItem} from './gear'
import type {EvolutionLook} from './evolutionLook'

const plateColors=[0x485168,0x9bb8df,0x63469b,0xcc7728]
const trimColors=[0xd1b78c,0xe4f7ff,0xeabb78,0xffda85]
const hues=sigilColors.map(rgb=>new T.Color(rgb))
type Attachment={
  key:string;groups:T.Group[];lights:T.Sprite[];energy:T.MeshBasicMaterial
  steel:T.MeshStandardMaterial;trim:T.MeshStandardMaterial;glint:T.Color;level:number
  inlays:T.Group[];affix:number;stone:number;legendary:boolean;resonance:number
}

function removeMount(e:Attachment){
  for(const group of [...e.groups,...e.inlays]){
    group.removeFromParent()
    for(const piece of group.children){
      if(piece instanceof T.Mesh)piece.geometry.dispose()
      if(piece instanceof T.Sprite)piece.material.dispose()
    }
  }
  // Keep the shared steel maps and sprite halo alive for all other actors.
  e.steel.dispose();e.trim.dispose();e.energy.dispose()
}

// Socket bezels follow the actual gem normals, including the back of the
// mantle. They are cosmetic, so they sit outside the leg contact probes.
function inlay(e:Attachment,slot:number,light:T.Sprite){
  const p=new T.Group(),point=light.position
  p.name='Gem socket '+slot
  p.position.copy(point)
  p.rotation.y=slot===0?Math.sign(point.x)*Math.PI/2:point.z>0?0:Math.PI
  const scale=slot===2?1.22:slot===0?.83:1
  p.scale.setScalar(scale)
  if(e.stone>=0){
    arc(p,e.trim,0,0,-.004,.034,.005)
    gem(p,e.energy,0,0,-.007,.031,.038,.023)
    for(const s of [-1,1])jewel(p,e.trim,s*.033,0,.004,.007,.011,.008)
  }
  if(e.legendary||e.resonance>=4){
    for(const side of [-1,1]){
      star(p,e.energy,side*.041,0,-.01,.023,.034,.008)
      jewel(p,e.trim,0,side*.045,-.014,.008,.024,.009)
    }
  }
  batch(p)
  light.parent!.parent!.add(p)
  return p
}

export function wornKit(avatar:T.Object3D,halo:T.Texture){
  const pieces=new Map<number,Attachment>()
  const still=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null
  let look:EvolutionLook|undefined
  function finish(slot:number,p:Attachment){
    const stone=look?.gems[slot]??-1,legendary=!!look?.legendary[slot]
    const resonance=look?.setAffix===p.affix?look.set:0
    for(const light of p.lights)light.visible=!look?.low
    if(p.stone===stone&&p.legendary===legendary&&p.resonance===resonance)return
    const remount=(p.stone<0)!==(stone<0)||(p.legendary||p.resonance>=4)!==(legendary||resonance>=4)
    p.stone=stone;p.legendary=legendary;p.resonance=resonance
    p.glint.setHex(sigilColors[stone]??sigilColors[p.affix])
    p.energy.color.copy(p.glint)
    for(const light of p.lights)light.material.color.copy(p.glint)
    if(remount){
      for(const g of p.inlays){
        g.removeFromParent()
        for(const part of g.children)if(part instanceof T.Mesh)part.geometry.dispose()
      }
      p.inlays=stone>=0||legendary||resonance>=4?p.lights.map(light=>inlay(p,slot,light)):[]
    }
  }
  function setFinery(next:EvolutionLook){
    look=next
    for(const [slot,p] of pieces)finish(slot,p)
  }
  function mount(item:GearItem,key:string){
    const {slot,affix,rarity,temper}=item
    const steel=armourMetal(plateColors[rarity],.54-rarity*.065,.73)
    const trim=armourMetal(trimColors[rarity],.35,.81)
    const energy=basic(sigilColors[affix])
    const glint=energy.color.clone()
    energy.toneMapped=false
    const groups:T.Group[]=[],lights:T.Sprite[]=[]
    const level=rarity+temper
    const socket=(bone:string)=>{
      const g=new T.Group()
      g.name='Worn '+slot+' · '+key
      avatar.getObjectByName(bone)!.add(g)
      groups.push(g)
      return g
    }
    function flare(g:T.Group,x:number,y:number,z:number,size:number){
      const s=glow(g,halo,x,y,z,size*(1+level*.065),sigilColors[affix])
      s.renderOrder=2
      lights.push(s)
    }
    if(slot===0||slot===3){
      for(const side of ['l','r'] as const){
        const g=socket((slot===0?'lowerarm_':'calf_')+side)
        limbPlate(g,slot,side,rarity,steel,trim,energy)
        batch(g)
        if(slot===0)flare(g,side==='l'?-.171:.171,.03,0,.17)
        else flare(g,0,.006,-.244,.17)
      }
    }else if(slot===1||slot===2){
      const g=socket('spine_03')
      torsoPlate(g,slot,rarity,steel,trim,energy)
      batch(g)
      if(slot===1){
        for(const side of [-1,1])flare(g,side*.244,.191,-.267,.14)
        flare(g,0,-.111,.262,.15)
      }else{
        flare(g,0,.038,.32,.22);flare(g,0,.159,-.272,.17)
      }
    }
    const piece:Attachment={key,steel,trim,energy,glint,groups,lights,level,affix,
      stone:-1,legendary:false,resonance:0,inlays:[]}
    finish(slot,piece)
    return piece
  }
  function setGear(items:GearItem[]){
    for(let slot=0;slot<4;slot++){
      const item=items.find(i=>i.slot===slot),previous=pieces.get(slot)
      const key=item?[item.rarity,item.affix,item.temper].join('/'):''
      if(previous?.key===key)continue
      if(previous){removeMount(previous);pieces.delete(slot)}
      if(item)pieces.set(slot,mount(item,key))
    }
  }
  let flash=0
  function update(f:Frame,t:number,dt:number){
    if(!pieces.size)return
    const calm=still?.matches||look?.low
    flash=calm?0:f.hit||f.pose==='cast'?1:flash*Math.exp(-dt*9)
    for(const [slot,p] of pieces){
      const pulse=calm?.5:.5+.5*Math.sin(3*t+(p.resonance?0:slot*1.17))
      const intensity=.15+.07*p.level+.22*pulse+.37*flash+.05*p.resonance+(p.legendary?.12:0)
      for(const s of p.lights)s.material.opacity=Math.min(1,intensity)
      p.energy.color.copy(p.glint).multiplyScalar(1.25+intensity)
      p.steel.emissive.copy(p.glint).multiplyScalar(.026+.045*intensity)
      p.trim.emissive.copy(p.glint).multiplyScalar(.17*flash+.016*p.level)
      if(p.resonance)p.trim.emissive.lerp(hues[p.affix],p.resonance*(.025+.045*pulse))
    }
  }
  return {setGear,setFinery,update}
}
