import * as T from 'three'
import {basic,batch,mesh,round,tube} from './art'
import {arc,gem,jewel,sides,star} from './armour-parts'
import type {Palette} from './regalia'
import {weapons,type WeaponId} from './weapons'

// Grip origin and local +Y match armament(). The original sword keeps its
// animated forging inlays. These other silhouettes share geometry across rigs.
type ModelId=Exclude<WeaponId,'sword'>
type Finish=Pick<Palette,'suit'|'steel'|'silver'|'gold'|'edge'|'glow'>
type Section=[height:number,centre:number,halfWidth:number,depth:number]
const lengths={
  twins:{tip:1.12,heel:.142,butt:-.237},
  greatsword:{tip:1.93,heel:.244,butt:-.387},
  spear:{tip:2.16,heel:1.396,butt:-.65},
  staff:{tip:1.82,heel:1.192,butt:-.49},
}

// Build separate strips across the bevels. The dark ground, luminous fuller
// and polished cutting edge follow the curvature, even on the hooked knives.
function blade(p:T.Group,m:Finish,sections:Section[]){
  const bands:[T.Material,number,number][]=[
    [m.glow,.092,.95],[m.gold,.16,1],[m.steel,.63,.68],
    [m.silver,.94,.15],[m.edge,1,0],
  ]
  let u=0,v=.94
  for(const [material,right,height] of bands){
    const pts:number[]=[],uv:number[]=[],indices:number[]=[]
    for(const side of sides)for(const face of sides){
      for(const [i,[y,x,w,d]] of sections.entries()){
        const j=pts.length/3
        pts.push(x+side*w*u,y,face*d*v,x+side*w*right,y,face*d*height)
        uv.push(.5+side*u*.5,y,.5+side*right*.5,y)
        if(i===sections.length-1)continue
        if(side===face)indices.push(j,j+1,j+2,j+2,j+1,j+3)
        else indices.push(j,j+2,j+1,j+2,j+3,j+1)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    mesh(p,g,material)
    u=right;v=height
  }
}

function collar(p:T.Group,m:T.Material,y:number,r:number,h=.026){
  round(p,m,0,y,0,r,r*.93,h,10)
}

function hilt(p:T.Group,m:Finish,id:ModelId){
  const {butt,heel}=lengths[id],long=id==='staff'||id==='spear'
  const r=id==='twins'?.028:.035
  const a=butt+.086,b=long?heel+.015:heel
  round(p,long?m.steel:m.suit,0,(a+b)/2,0,r,r*.93,b-a,10)
  collar(p,m.gold,a,.052,.048)
  jewel(p,m.steel,0,butt+.07,0,.052,.07,.052)
  collar(p,m.glow,butt+.06,.051,.013)
  if(long){
    // Leave the forward grip on the spear shaft clear of the head fittings.
    const end=id==='spear'?.49:.216
    collar(p,m.suit,(end-.176)/2,.042,end+.176)
    collar(p,m.gold,-.176,.047)
    collar(p,m.gold,end,.047)
    for(const y of [heel-.22,heel-.084,heel-.04]){
      collar(p,m.gold,y,.047)
      collar(p,m.glow,y+.019,.043,.011)
    }
    for(const s of sides){
      const path=Array.from({length:13},(_,i)=>{
        const angle=i*Math.PI/6
        return [s*.035*Math.cos(angle),end+(heel-.22-end)*i/12,s*.035*Math.sin(angle)]
      })
      tube(p,m.gold,path,.006,12)
    }
  }else{
    for(let y=a+.045;y<heel-.03;y+=.049)
      collar(p,m.gold,y,r+.002,.008)
    collar(p,m.steel,heel-.045,.048,.056)
  }
}

function seal(p:T.Group,m:Finish,y:number,r:number){
  jewel(p,m.gold,0,y,0,r*1.5,r*1.5,r)
  for(const face of sides){
    star(p,m.gold,0,y,face*r*.73,1.12*r,1.65*r,.013).rotation.y=face===1?0:Math.PI
    gem(p,m.glow,0,y,face*r*.89,r*.55,r*.75,r*.32).rotation.x=face*Math.PI/2
  }
}

function twins(p:T.Group,m:Finish){
  const {tip,heel}=lengths.twins
  blade(p,m,[[heel,0,.052,.029],[.236,.015,.073,.032],[.414,.089,.068,.032],
    [.651,.135,.089,.03],[.758,.132,.101,.026],[.945,.088,.056,.019],
    [1.058,.034,.017,.008],[tip,0,.001,.001]])
  // A single recurved guard on the blade's outside mirrors across the pair.
  tube(p,m.gold,[[-.151,.238,0],[-.09,.162,0],[.02,.132,0],[.126,.116,0],[.196,.201,0]],.024,10)
  jewel(p,m.silver,.194,.206,0,.038,.089,.031).rotation.z=-.31
  jewel(p,m.glow,-.145,.233,0,.017,.06,.016).rotation.z=.65
  seal(p,m,heel,.057)
}

function greatsword(p:T.Group,m:Finish){
  const {tip,heel}=lengths.greatsword
  blade(p,m,[[heel,0,.151,.065],[.369,0,.244,.078],[.518,0,.273,.084],
    [.586,0,.204,.078],[.773,0,.177,.074],[1.404,0,.199,.061],
    [1.51,0,.227,.057],[1.682,0,.167,.048],[tip,0,.001,.001]])
  for(const s of sides){
    tube(p,m.steel,[[0,.281,0],[s*.184,.215,0],[s*.296,.244,0],[s*.348,.327,0]],.055,7)
    jewel(p,m.gold,s*.346,.332,0,.065,.162,.056).rotation.z=-s*.405
    jewel(p,m.silver,s*.295,.267,0,.057,.123,.047).rotation.z=-s*1.12
    for(const face of sides){
      tube(p,m.gold,[[0,.246,face*.088],[s*.143,.209,face*.065],[s*.261,.25,face*.055],
        [s*.352,.338,face*.048]],.012,7)
      jewel(p,m.gold,s*.103,.443,face*.068,.038,.159,.014).rotation.z=-s*.42
    }
    for(const y of [.687,.875,1.063]){
      jewel(p,m.edge,0,y,s*(.083-(y-.687)*.022),.057,.081,.009)
    }
  }
  seal(p,m,.309,.113)
}

function spear(p:T.Group,m:Finish){
  const {tip,heel}=lengths.spear
  blade(p,m,[[heel,0,.042,.04],[1.525,0,.084,.054],[1.624,0,.145,.057],
    [1.793,0,.092,.043],[2.032,0,.031,.026],[tip,0,.001,.001]])
  for(const s of sides){
    tube(p,m.gold,[[0,heel-.032,0],[s*.088,1.458,0],[s*.176,1.514,0],[s*.204,1.619,0]],.021,8)
    jewel(p,m.silver,s*.198,1.643,0,.038,.147,.03).rotation.z=s*.135
    jewel(p,m.glow,s*.203,1.546,0,.018,.072,.017).rotation.z=-s*.21
    // A second pair of fins keeps a thrust readable edge-on.
    jewel(p,m.gold,0,1.523,s*.07,.031,.115,.026).rotation.x=s*.42
  }
  seal(p,m,1.445,.066)
}

function staff(p:T.Group,m:Finish){
  const {tip,heel}=lengths.staff,y=1.492
  for(const s of sides){
    tube(p,m.gold,[[0,heel-.034,0],[s*.132,1.225,0],[s*.22,1.32,0],[s*.246,y,0]],.021,9)
    jewel(p,m.silver,s*.238,y,0,.035,.155,.036).rotation.z=s*.165
    star(p,m.glow,0,y,s*.133,.093,.17,.012).rotation.y=s===1?0:Math.PI
  }
  // Two inclined orbits and a suspended star frame the faceted core.
  arc(p,m.gold,0,y,0,.204,.015)
  arc(p,m.edge,0,y,0,.184,.008).rotation.set(.44,.98,.2)
  arc(p,m.silver,0,y,0,.161,.01).rotation.set(-.79,-.67,0)
  jewel(p,m.glow,0,y,0,.124,.189,.124)
  jewel(p,m.gold,0,tip-.103,0,.052,.103,.045)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    jewel(p,i%2?m.glow:m.edge,.204*Math.sin(a),y+.204*Math.cos(a),0,.023,.048,.025).rotation.z=-a
  }
}

const builders={twins,greatsword,spear,staff}
type Part={geometry:T.BufferGeometry;key:keyof Finish}
const models=new Map<ModelId,Part[]>()
function parts(id:ModelId,m:Finish){
  const cached=models.get(id)
  if(cached)return cached
  const p=new T.Group()
  hilt(p,m,id)
  builders[id](p,m)
  batch(p,true)
  const meshes=p.children as T.Mesh[]
  const keys=Object.keys(m) as (keyof Finish)[]
  const result=meshes.map(n=>({geometry:n.geometry,key:keys.find(k=>m[k]===n.material)!}))
  models.set(id,result)
  return result
}

export function weaponModel(parent:T.Object3D,id:ModelId,m:Palette,offHand=false){
  const root=new T.Group()
  root.name='weapon:'+id+(offHand?':left':':right')
  root.userData.weaponId=id
  root.position.set(0,.09,.012)
  root.rotation.x=Math.PI/2
  const glow=basic(weapons[id].color)
  glow.name='glow'
  const colors:Finish={steel:m.steel,gold:m.gold,silver:m.silver,suit:m.suit,edge:m.edge,glow}
  for(const {geometry,key} of parts(id,colors)){
    const piece=mesh(root,geometry,colors[key])
    // Spectral actors replace the material with glass after construction.
    // Retain the finish channel without touching the cached geometry.
    piece.userData.weaponFinish=key
    if(offHand&&id==='twins')piece.rotation.y=Math.PI
    piece.castShadow=piece.receiveShadow=true
  }
  parent.add(root)
  return {root,...lengths[id]}
}
