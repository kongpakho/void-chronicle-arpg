import * as T from 'three'
import {mesh,tube} from './art'
import {arc,embossed,gem,jewel,sides,star} from './armour-parts'

// A raised keel on each face catches the light both from the town camera and
// from behind in combat. Mirror the winding as well as the outline.
function feather(p:T.Group,m:T.Material,s:number,x:number,y:number,z:number,
  dx:number,dy:number,dz:number,width:number){
  const length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length
  const xyz:number[]=[],uv:number[]=[],index:number[]=[]
  // Distance along the shaft, swept centreline and half-width.
  for(const [u,bend,r] of [[0,0,.15],[.29,-.28,.87],[.61,-.39,1],[.86,-.23,.51],[1,0,.012]]){
    for(const [v,h] of [[-1,0],[0,.51],[1,0],[0,-.51]]){
      const off=width*(bend+r*v)
      xyz.push(s*(x+u*dx+nx*off),y+u*dy+ny*off,z+u*dz+h*r*width)
      uv.push(u,.5+.5*v)
    }
  }
  function triangle(a:number,b:number,c:number){
    if(s>0)index.push(a,b,c)
    else index.push(a,c,b)
  }
  for(let i=0;i<16;i++){
    const next=i%4===3?i-3:i+1
    triangle(i,i+4,next)
    triangle(next,i+4,next+4)
  }
  triangle(0,1,2);triangle(0,2,3)
  triangle(16,18,17);triangle(16,19,18)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  const faces=g.toNonIndexed()
  faces.computeVertexNormals()
  mesh(p,faces,m)
}

function cuirass(p:T.Group,rank:number,steel:T.Material,trim:T.Material,glow:T.Material){
  // Cross the lower ribs beneath the hero's original raised compass. Leave
  // enough room for its existing centre stone even without the pendant.
  embossed(p,steel,[[-.171,.091,.197,.173,.047],[-.132,.188,.221,.142,.138],
    [-.098,.24,.232,.108,.205],[-.073,.221,.232,.136,.245]],8)
  for(const s of sides){
    tube(p,trim,[[0,-.073,.233],[s*.079,-.01,.213],[s*.157,.078,.18],[s*.221,.172,.136]],.007,9)
    tube(p,trim,[[0,-.17,.198],[s*.089,-.125,.174],[s*.178,-.019,.149],[s*.24,.107,.108]],.006,9)
    if(rank>0){
      tube(p,trim,[[0,-.116,.23],[s*.091,-.066,.208],[s*.135,.001,.186],
        [s*.177,.039,.16],[s*.186,.022,.154],[s*.166,.012,.171]],.004,9)
      jewel(p,glow,s*.176,.022,.171,.011,.017,.008)
    }
    // The mantle is pinned at y=.167, z=-.184. Start the fan on the
    // outside of that seam and sweep its tips away from the moving arms.
    const x=s*.244
    jewel(p,steel,x,.191,-.181,.094,.095,.074)
    const span=[.198,.269,.321,.366][rank]
    const rise=[.122,.195,.243,.289][rank]
    for(let i=0;i<=rank;i++){
      feather(p,rank===3||i%2?trim:steel,s,.237,.189,-.208-i*.009,
        span+(i===1?.035:i===3?-.044:0),rise-i*.095,-.104,.053-i*.004)
    }
    // Shorter coverts overlap the roots, leaving a stepped outer contour.
    if(rank>0)for(let i=0;i<rank;i++)
      feather(p,i%2?trim:steel,s,.235,.188,-.24-i*.006,
        span*.61,rise*.66-.076*i,-.097,.037)
    if(rank===3)
      feather(p,trim,s,.215,.199,-.212,.134,.261,-.091,.036)
    star(p,trim,x,.191,-.235,.073,.08,.014).rotation.y=Math.PI
    arc(p,trim,x,.191,-.249,.035,.006)
    gem(p,glow,x,.191,-.248,.029,.033,.019).rotation.x=-Math.PI/2
    if(rank>=2)star(p,trim,s*.184,.1,.178,.04,.052,.013).rotation.y=s*.46
  }
  star(p,trim,0,-.111,.235,.071,.061,.013)
  gem(p,glow,0,-.111,.245,.022,.028,.017)
}

function pendant(p:T.Group,rank:number,steel:T.Material,trim:T.Material,glow:T.Material){
  for(const s of sides){
    tube(p,trim,[[s*.17,.162,.128],[s*.122,.142,.18],
      [s*.067,.119,.222],[s*.023,.105,.271],[0,.1,.276]],.005,8)
    tube(p,trim,[[s*.17,.169,-.145],[s*.119,.175,-.205],[0,.159,-.225]],.006,6)
  }
  // Match the atlas's four-point gems. A smaller reversed clasp bridges the
  // mantle seam so the equipped amulet remains visible in the rear view.
  for(const face of sides){
    const front=face===1,y=front?.038:.159,z=front?.271:-.225,k=front?1:.76
    const yaw=front?0:Math.PI
    star(p,trim,0,y,z,.112*k,.107*k,.022*k).rotation.y=yaw
    star(p,steel,0,y,z+face*.009,.091*k,.088*k,.022*k).rotation.y=yaw
    if(rank>=1)arc(p,trim,0,y,z+face*.011,.064*k,.004)
    if(rank>=2)for(const s of sides){
      for(const v of sides)
        jewel(p,glow,s*.046*k,y+v*.046*k,z+face*.018,.008*k,.012*k,.007)
      if(rank===3)for(let i=0;i<3;i++)
        feather(p,trim,s,.039*k,y+.005*k,z+face*.012,.079*k,(.084-i*.029)*k,.012*face,.011*k)
    }
    arc(p,trim,0,y,z+face*.026,.035*k,.006)
    const stone=gem(p,glow,0,y,z+face*.026,.031*k,(rank?.045:.031)*k,front?.023:.021)
    stone.rotation.x=face*Math.PI/2
    if(rank>=1)star(p,glow,0,y,z+face*.038,.062*k,.068*k,.009).rotation.y=yaw
  }
}

export function torsoPlate(group:T.Group,slot:1|2,rarity:number,steel:T.Material,trim:T.Material,glow:T.Material):void{
  if(slot===1)cuirass(group,rarity,steel,trim,glow)
  else pendant(group,rarity,steel,trim,glow)
}
