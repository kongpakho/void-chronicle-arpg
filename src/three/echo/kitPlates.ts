import * as T from 'three'
import {PI, tube} from './art'
import {embossed, gem, jewel, plate, sides, star} from './armour-parts'

type Ribs=Parameters<typeof embossed>[2]
type Mark=[row:number,across:number]

// Engraving coordinates are fractional rib indices and distances from the
// keel. Following the embossed shell keeps the inlay seated on tapered edges.
function engraving(p:T.Group,m:T.Material,ribs:Ribs,path:Mark[],radius:number){
  for(const s of sides){
    const points=path.map(([row,u])=>{
      const i=Math.min(Math.floor(row),ribs.length-2),t=row-i
      const a=ribs[i],b=ribs[i+1]
      const mix=(k:number)=>(a[k]??0)*(1-t)+(b[k]??0)*t
      const z=mix(2)+(mix(3)-mix(2))*u*(.37+.63*u)
      return [s*mix(1)*u,mix(0)+mix(4)*u*(.62+.38*u),z+.001]
    })
    tube(p,m,points,radius,path.length*2)
  }
}

// Fold the tips back along the limb. A pair of faceted quills shares each
// root, with the smaller vane riding on the ridge of the longer one.
function wing(p:T.Group,steel:T.Material,trim:T.Material,s:number,arm:boolean){
  for(let i=0;i<4;i++){
    const x=(arm?.085:.112)-i*.004,y=(arm?-.013:-.036)+i*.028
    const z=(arm?.087:.126)-i*.002,angle=s*(.64+.18*i),length=(arm?.084:.097)-i*.01
    const blade=jewel(p,steel,s*x,y,z,.022,length,.021)
    const ridge=jewel(p,trim,s*x,y,z+.012,.011,length*.98,.013)
    for(const f of [blade,ridge]){
      f.rotation.order='ZXY'
      f.rotation.set(.28,0,angle)
    }
  }
}

function bracer(p:T.Group,r:number,steel:T.Material,trim:T.Material,glow:T.Material){
  plate(p,steel,[[.076,.101,.104],[.136,.089,.089],[.188,.085,.087],[.232,.075,.078]],.022)
  plate(p,trim,[[.206,.081,.084],[.217,.084,.086],[.224,.076,.08]])
  const ribs:Ribs=[
    [-.064-.009*r,.041-.009*r,.146,.102],[-.023,.094,.155,.075],
    [.030,.106,.148,.056],[.087,.089,.129,.064],[.145,.071,.108,.068],
    [.193,.065,.097,.061],[.231,.051-.008*r,.088,.066, -.016]
  ]
  embossed(p,steel,ribs)
  engraving(p,trim,ribs,[[0,0],[0,.94],[1,.94],[2,.94],[3,.94],[4,.94],[5,.94],[6,.94],[6,0]],.0036)
  if(r>0)engraving(p,trim,ribs,[[.15,.6],[1,.51],[2,.2],[3,.5],[4,.73],[5,.51],[5.88,0]],.0035)
  if(r>1){
    engraving(p,trim,ribs,[[3.1,.52],[3.35,.24],[3.78,.23],[4.12,.47],[4.61,.54],[4.9,.26],[4.55,.17]],.0026)
    engraving(p,glow,ribs,[[.75,.18],[1.16,.2],[1.52,.09]],.0022)
  }
  if(r===3)for(const s of sides)wing(p,steel,trim,s,true)
}

function greave(p:T.Group,r:number,s:number,steel:T.Material,trim:T.Material,glow:T.Material){
  // Leave the ankle free to articulate over the original sabaton.
  plate(p,steel,[[.331,.085,.084],[.374,.091,.09],[.409,.098,.093],[.431,.091,.09]],.018)
  plate(p,trim,[[.378,.092,.092],[.387,.096,.095],[.395,.095,.094]])
  const shin:Ribs=[
    [.099,.098,.153,.075],[.167,.096,.149,.073],[.242,.079,.134,.067],
    [.32,.073,.119,.06],[.382,.08,.113,.053],[.433,.092,.106,.051,-.059]
  ]
  embossed(p,steel,shin)
  engraving(p,trim,shin,[[0,.87],[1,.87],[2,.87],[3,.87],[4,.87],[5,.88],[5,.53],[5,.04]],.004)
  if(r>0)engraving(p,trim,shin,[[.28,.8],[1,.47],[2,.32],[3,.13],[4,.38],[4.8,.8]],.0035)
  if(r>1){
    engraving(p,glow,shin,[[1.03,.4],[2,.25],[2.84,.06]],.0025)
    engraving(p,trim,shin,[[3.97,.34],[3.7,.63],[3.23,.67],[2.94,.48],[3.24,.38]],.0028)
  }
  const knee:Ribs=[
    [-.082-.006*r,.046-.01*r,.163,.12],[-.054,.106,.189,.102,.014],
    [.006,.110,.214,.099],[.068,.089,.174,.112,-.008],[.152,.013,.157,.141,-.03]
  ]
  embossed(p,steel,knee)
  engraving(p,trim,knee,[[0,0],[0,.93],[1,.93],[2,.93],[3,.93],[4,.93],[4,0]],.0042)
  if(r>0)engraving(p,trim,knee,[[.16,.46],[1,.55],[2,.25],[3,.62],[3.87,.06]],.0035)
  if(r>1)engraving(p,glow,knee,[[1,.84],[1.45,.6],[2,.42],[2.48,.7]],.0024)
  if(r===3)wing(p,steel,trim,s,false)
}

// Work in a common +Z-facing space, then turn only the new children into
// the lowerarm/calf bind axes. A flat set of meshes lets batch merge by metal.
export function limbPlate(group:T.Group,slot:0|3,side:'l'|'r',rarity:number,
  steel:T.Material,trim:T.Material,glow:T.Material):void{
  const first=group.children.length,s=side==='l'?-1:1,arm=slot===0
  if(arm)bracer(group,rarity,steel,trim,glow)
  else greave(group,rarity,s,steel,trim,glow)
  const y=arm?.030:.006,z=arm?.148:.214,w=(arm?.013:.016)+.003*rarity
  const h=w*(rarity===0?1:1.39)
  star(group,trim,0,y,z-.009,w*2.4,h*2.12,.016)
  gem(group,trim,0,y,z-.006,w+.006,h+.006,.015)
  gem(group,glow,0,y,z+.004,w,h,arm?.017:.022)
  const up=new T.Vector3(0,1,0),angle=arm?s*PI/2:PI
  for(const part of group.children.slice(first)){
    part.position.applyAxisAngle(up,angle)
    part.rotateOnWorldAxis(up,angle)
  }
}
