import * as T from 'three'
import {type Art,basic,batch,box,glow,mesh,paint,PI,round,tube,turn} from './art'
import {mulberry32} from '../../game/rng.js'
import type {Court} from './courts'
import {CourtScenery} from './courtScenery'

// A sheet of quarter-sawn timber. Sample a different strip for each plank.
// The long fibres bow around the knots, and darker pores sit in latewood.
function oak(){
  const rand=mulberry32(6781)
  const map=paint(1024,512,c=>{
    const grain=c.createImageData(1024,512)
    const knots=Array.from({length:9},(_,i)=>({x:95+rand()*834,y:i*53+38,w:16+rand()*25}))
    const streaks=Float32Array.from({length:530},()=>rand()*35-17)
    for(let y=0;y<512;y++){
      const knot=knots[Math.min(8,Math.max(0,Math.round((y-38)/53)))]
      for(let x=0;x<1024;x++){
        const dx=(x-knot.x)/knot.w,dy=(y-knot.y)*.123
        const radius=dx*dx+dy*dy
        const bend=1/(1+radius)
        const t=8+y+Math.sin(x*.008+y*.015)*2.3+Math.sin(x*.023-y*.016)*.82-dy*bend*8
        const ring=Math.sin(t*.434+Math.sin(t*.107)+x*.0021)
        const shade=streaks[Math.floor(t)]+ring*18+rand()*27-13-Math.pow(Math.max(0,ring),6)*33
          -bend*(46+20*Math.cos(radius*6))+15*Math.sin(t*.151+Math.sin(x*.009+t*.027))
        const j=4*(1024*y+x)
        grain.data[j]=107+shade
        grain.data[j+1]=67+shade*.83
        grain.data[j+2]=39+shade*.66
        grain.data[j+3]=255
      }
    }
    c.putImageData(grain,0,0)
    for(let i=0;i<940;i++){
      c.globalAlpha=.11+rand()*.39
      c.fillStyle=i%3?'#311b15':'#ffd999'
      c.fillRect(rand()*1024,rand()*512,2+rand()*137,.68+rand()*1.42)
    }
    for(let i=0;i<74;i++){
      const x=rand()*1024,y=rand()*512
      c.globalAlpha=.32+rand()*.48
      c.lineWidth=.7+rand()*3.2
      c.strokeStyle='#140b0a'
      c.beginPath();c.moveTo(x,y)
      for(let j=1;j<8;j++)c.lineTo(x+j*23,y+rand()*5-j*.76)
      c.stroke()
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

function tarnished(art:Art){
  const rand=mulberry32(4177)
  const map=paint(512,512,c=>{
    c.fillStyle='#97602d';c.fillRect(0,0,512,512)
    for(let i=0;i<134;i++){
      const x=rand()*512,y=rand()*512,k=rand()*52+8
      c.fillStyle=['#25534c','#5dad99','#143334','#392619','#d8ac64'][i%5]
      for(let j=0;j<76;j++){
        c.globalAlpha=.06+rand()*.49
        const r=(1-j/76)*k*.46
        c.beginPath();c.arc(x+(rand()-.5)*k,y+(rand()-.5)*k,r,0,turn);c.fill()
      }
    }
    for(let i=0;i<846;i++){
      c.globalAlpha=rand()*.66
      c.fillStyle=i%2?'#2b2826':'#f7c679'
      c.fillRect(rand()*512,rand()*512,rand()*32,rand()*2.2)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  // A broad, matte highlight keeps long flat rails legible at grazing angles.
  const bronze=new T.MeshStandardMaterial({map,normalMap:art.textures.rust.normalMap,
    roughness:.74,metalness:.49})
  bronze.normalScale.set(.38,.38)
  return bronze
}

// Contact shade at the base of the metalwork and pools of warm light under
// the grilles. Bake the soft edges into one transparent layer for mobile too.
function deckShadows(){
  const rand=mulberry32(225)
  const map=paint(1510,1225,c=>{
    c.translate(755,600);c.scale(100,100)
    const shade=(start:number,end:number,alongX:boolean,amount:number)=>{
      const g=alongX?c.createLinearGradient(start,0,end,0):c.createLinearGradient(0,start,0,end)
      g.addColorStop(0,'rgba(11,11,17,0)')
      g.addColorStop(1,'rgba(11,11,17,'+amount+')')
      c.fillStyle=g
      if(alongX)c.fillRect(start,-6,end-start,12.25)
      else c.fillRect(-7.55,start,15.1,end-start)
    }
    const ring=(from:number,edge:number,to:number,opacity:number)=>{
      const g=c.createRadialGradient(0,0,from,0,0,to)
      g.addColorStop(0,'rgba(15,11,10,0)')
      g.addColorStop((edge-from)/(to-from),'rgba(15,11,10,'+opacity+')')
      g.addColorStop(1,'rgba(15,11,10,0)')
      c.fillStyle=g;c.fillRect(-to,-to,2*to,2*to)
    }
    ring(.86,1,1.27,.57)
    ring(2.48,2.857,2.963,.49)
    ring(4.085,4.135,4.56,.84)
    for(const s of [-1,1]){
      shade(s*4.61,s*5.06,true,.51)
      shade(s*5.54,s*5.214,true,.42)
      shade(s*5.19,s*6.548,true,.72)
      shade(s*4.14,s*5.39,false,.57)
      for(const z of [-4.62,3.3]){
        const x=s*6.82
        const g=c.createRadialGradient(x,z,0,x,z,1.87)
        g.addColorStop(0,'rgba(255,175,69,.58)')
        g.addColorStop(.49,'rgba(255,131,38,.13)')
        g.addColorStop(1,'rgba(240,92,15,0)')
        c.fillStyle=g;c.fillRect(x-2,z-2,4,4)
      }
      for(let i=0;i<1600;i++){
        const x=s*(6.49-rand()**2*1.56),z=rand()*10.89-5.44
        c.fillStyle=i%4?'rgba(25,13,6,.34)':'rgba(232,182,104,.21)'
        c.fillRect(x,z,rand()*.095,rand()*.029)
      }
    }
  })
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
}

export function buildTowerFloor(scene:T.Scene,art:Art,halo:T.Texture){
  const deck=new T.Group(),gear=new T.Group()
  const rim=new T.Group(),winches=new CourtScenery(6.65,5.35)
  deck.add(rim)
  deck.name='Belfry floor'
  deck.visible=false
  scene.add(deck)
  const rand=mulberry32(4776)
  const slab=art.surface('stone',0x879db2,.18,.79)
  const iron=art.surface('steel',0x384350,.66,.64)
  const brass=art.surface('steel',0xcc8742,.71,.61)
  brass.roughnessMap=null
  const gilt=art.surface('steel',0xf7bf69,.64,.46)
  const patina=tarnished(art)
  const timber=oak()
  const wood=new T.MeshStandardMaterial({
    map:timber,bumpMap:timber,bumpScale:.011,roughness:.89,metalness:.025,vertexColors:true,
  })
  const weathering=mulberry32(730)
  function agePlank(geo:T.BufferGeometry){
    const fade=.61+weathering()*.48
    const color=new T.Color(fade,fade+weathering()*.09,fade+weathering()*.12)
    const values=new Float32Array(geo.attributes.position.count*3)
    for(let i=0;i<values.length;i+=3)color.toArray(values,i)
    geo.setAttribute('color',new T.BufferAttribute(values,3))
  }
  const dark=basic(0x0b0e15),amber=basic(0xffae55)
  amber.color.multiplyScalar(1.46)
  const bolt=(x:number,y:number,z:number,r=.041)=>{
    round(deck,brass,x,y,z,r*.84,r,.018,6)
  }

  // Deck planking and staggered end joints. Leave a dark recess between boards.
  box(deck,iron,0,-.238,.125,15.1,.332,12.25)
  for(let row=0;row<24;row++){
    const z=-5.29+.46*row
    let left=-6.55
    while(left<6.55){
      let right=left+(left===-6.55?1.18:2.7)+rand()*1.9
      if(right>5.41)right=6.55
      const width=right-left
      const plank=box(deck,wood,(left+right)*.5,-.053,z,width-.017,.063,.45)
      agePlank(plank.geometry)
      const uv=plank.geometry.attributes.uv
      const offset=rand()*.76
      for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*width*.204,offset+uv.getY(j)*.22)
      for(const x of [left+.079,right-.079]){
        if(x*x+z*z>17.7)bolt(x,-.018,z,.029)
      }
      left=right
    }
  }
  // A continuous iron frame under the inset turntable. The entire fighting
  // surface, including rivets, stays below the attack overlay at y=.038.
  function band(material:T.Material,inner:number,outer:number,y:number,parent=deck){
    const geo=new T.RingGeometry(inner,outer,128)
    const uv=geo.attributes.uv,pos=geo.attributes.position
    for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)*.48,pos.getY(i)*.48)
    mesh(parent,geo,material,0,y,0).rotation.x=-PI/2
  }
  band(dark,0,4.14,-.017)
  band(iron,3.6,4.11,-.009)
  band(patina,3.697,3.99,-.004)
  band(brass,4.018,4.064,.001)
  band(gilt,3.642,3.675,.001)
  band(iron,.48,3.283,-.011)
  band(patina,3.121,3.224,.004)
  band(gilt,3.065,3.093,.004)
  for(let i=0;i<24;i++){
    const angle=i*turn/24
    const sector=new T.RingGeometry(.651,3.045,8,1,angle+.003,turn/24-.006)
    agePlank(sector)
    const pos=sector.attributes.position,uv=sector.attributes.uv
    const offset=rand()*.69
    for(let j=0;j<pos.count;j++){
      const dx=pos.getX(j),dy=pos.getY(j)
      const r=Math.sqrt(dx*dx+dy*dy)
      uv.setXY(j,r*.28,offset+.29*(j%9)/8)
    }
    mesh(deck,sector,wood,0,-.004).rotation.x=-PI/2
    const a=angle+turn/48
    bolt(Math.cos(a)*2.938,.009,-Math.sin(a)*2.938,.04)
  }
  band(patina,2.859,3.031,.001)
  band(patina,.776,.983,.001)
  for(const r of [.757,.982,1.071,2.566,2.833,3.012])band(brass,r,r+.023,.006)

  // Seconds wheel beneath twelve bridged windows. Only the toothed ring
  // moves, leaving the fighting area and minute scale fixed in world space.
  band(amber,3.366,3.493,-.012)
  band(brass,3.235,3.37,-.005,gear)
  for(let i=0;i<60;i++){
    const a=i*turn/60,x=Math.sin(a),z=Math.cos(a)
    box(gear,brass,x*3.396,-.008,z*3.396,.184,.02,.242).rotation.y=a
    const major=i%5===0
    box(deck,major?gilt:brass,x*3.84,.001,z*3.84,major?.073:.032,.012,major?.272:.136).rotation.y=a
    const r=major?2.652:2.728
    box(deck,major?gilt:brass,x*r,.003,z*r,major?.058:.023,.008,major?.405:.13).rotation.y=a
    if(major){
      box(deck,brass,x*.876,.008,z*.876,.105,.009,.105).rotation.y=a+PI*.25
      box(deck,brass,x*2.398,.006,z*2.398,.112,.014,.112).rotation.y=a+PI*.25
      bolt(x*2.398,.017,z*2.398,.041)
      box(deck,iron,x*3.42,.006,z*3.42,.31,.008,.476).rotation.y=a
      box(deck,brass,x*3.42,.012,z*3.42,.16,.009,.413).rotation.y=a
      bolt(x*3.421,.019,z*3.421,.058)
    }
  }
  band(iron,0,.758,.001)
  band(patina,.542,.724,.006)
  band(gilt,.413,.45,.009)
  round(deck,brass,0,.008,0,.266,.286,.014,12)
  for(let i=0;i<8;i++){
    const a=i*turn/8
    bolt(.634*Math.cos(a),.015,.634*Math.sin(a),.045)
  }

  // Bronze grilles over the lit machinery pit. The outer stone rim meets the
  // tower beams at z=-6 and the two capstans stay out of the playable width.
  for(const side of [-1,1]){
    const rail=side*6.815
    box(deck,amber,rail,-.023,.125,.41,.009,12.2)
    for(let i=0;i<71;i++){
      const z=-5.825+i*.17
      box(deck,iron,rail,-.023,z,.485,.067,.101).rotation.y=.21*side
    }
    for(const x of [side*6.554,side*7.068]){
      box(deck,patina,x,-.016,.125,.111,.051,12.25)
      for(let i=0;i<12;i++)bolt(x,.016,-5.36+i)
    }
    for(let i=0;i<10;i++){
      const z=-5.39+i*1.225
      box(rim,slab,side*7.333,-.052,z,.429,.204,1.207)
    }
    const rear=side===-1
    const d=rear?.43:.67,z=rear?-5.778:5.904
    for(let i=0;i<11;i++){
      box(deck,slab,(i-5)*1.19,-.051,z,1.175,.125,d)
    }
    box(deck,iron,0,-.016,side*5.45,13.14,.058,.245)
    box(deck,brass,0,.011,side*5.48,13.14,.014,.052)
    box(deck,patina,side*5.13,-.015,0,.23,.037,10.65)
    for(let i=-5;i<=5;i++){
      bolt(side*5.13,.009,i)
      for(const x of [-.064,.064]){
        box(deck,brass,side*5.13+x,.006,i,.021,.009,.93)
      }
    }
    for(const z of [-4.62,3.3])glow(deck,halo,rail,.01,z,2.27,0xffaa49,.32)

    const x=side*7.85
    const winchZ=4.45
    const capstan=winches.bay(deck,side)
    round(capstan,slab,x,-.01,winchZ,.713,.77,.58,8)
    round(capstan,iron,x,.725,winchZ,.412,.488,1.09,12)
    for(const y of [.29,.421,1.121,1.242]){
      round(capstan,patina,x,y,winchZ,.57,.59,.088,12)
    }
    const coil:number[][]=[]
    for(let i=0;i<=64;i++){
      const a=i*turn/12,r=.481-.063*i/64
      coil.push([x+r*Math.cos(a),.522+i*.0087,winchZ+r*Math.sin(a)])
    }
    tube(capstan,iron,coil,.049,126)
    round(capstan,gilt,x,1.317,winchZ,.17,.35,.12,12)
    for(let i=0;i<12;i++){
      const a=turn*i/12
      round(capstan,brass,x+Math.sin(a)*.49,1.29,winchZ+Math.cos(a)*.49,.03444,.041,.018,6)
    }
    batch(capstan)
  }
  batch(rim)
  batch(deck)
  batch(gear)
  const shade=mesh(deck,new T.PlaneGeometry(15.1,12.25),deckShadows(),0,.031,.125)
  shade.rotation.x=-PI/2
  shade.renderOrder=-1
  deck.add(gear)
  // Surround the intact seconds wheel with new planking. The two original
  // grilles become expansion joints between the centre and the side spans.
  function extension(c:Court){
    const span=new T.Group()
    span.name='Belfry gallery deck'
    const x=c.x+1.25,z=c.z+1.25,cut=c.cut+1.25*(2-Math.SQRT2)
    const outline=[[-x+cut,-z],[x-cut,-z],[x,-z+cut],[x,z-cut],
      [x-cut,z],[-x+cut,z],[-x,z-cut],[-x,-z+cut]]
    const shape=new T.Shape(outline.map(([a,b])=>new T.Vector2(a,-b)))
    const plate=new T.ExtrudeGeometry(shape,{depth:.44,bevelEnabled:false})
    mesh(span,plate,iron,0,-.524).rotation.x=-PI/2
    // Cut each outside board along the same diagonal as the bearing below.
    const end=(v:number)=>Math.min(x,x+z-cut-Math.abs(v))
    function run(a:number,b:number,wings:boolean){
      const n=Math.ceil((b-a)/.47),depth=(b-a)/n
      for(let i=0;i<n;i++){
        const v=a+(i+.5)*depth,limit=Math.max(end(v-depth*.5),end(v+depth*.5))
        const spans=wings?[[-limit,-7.114],[7.114,limit]]:[[-limit,limit]]
        for(const [left,right] of spans){
          let start=left
          while(start<right){
            let stop=start+2.15+rand()*1.7
            if(stop>right-.83)stop=right
            const width=stop-start,mid=(start+stop)*.5
            const plank=box(span,wood,mid,-.053,v,width-.017,.063,depth-.013)
            const {uv,position}=plank.geometry.attributes,offset=rand()*.76
            agePlank(plank.geometry)
            for(let k=0;k<position.count;k++){
              const edge=end(v+position.getZ(k))
              const px=T.MathUtils.clamp(mid+position.getX(k),-edge,edge)
              position.setX(k,px-mid)
              uv.setXY(k,(px-start)*.204,offset+uv.getY(k)*.22)
            }
            for(const u of [start+.09,stop-.09])if(Math.abs(u)<end(v)-.28){
              round(span,brass,u,-.018,v,.025,.029,.018,6)
            }
            start=stop
          }
        }
      }
    }
    run(-z,-6,false)
    run(-6,6.25,true)
    run(6.25,z,false)
    for(const [i,[a,b]] of outline.entries()){
      const [u,v]=outline[(i+1)%8]
      const angle=-Math.atan2(v-b,u-a),length=Math.hypot(u-a,v-b)
      const mx=(a+u)*.5,mz=(b+v)*.5
      box(span,patina,mx,-.29,mz,length+.18,.602,.473).rotation.y=angle
      box(span,brass,mx,-.139,mz,length,.089,.491).rotation.y=angle
      const n=Math.ceil(length/.99)
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,h=a+(u-a)*t,k=b+(v-b)*t
        box(span,iron,h,-.012,k,length/n-.019,.07,.45).rotation.y=angle
        round(span,gilt,h,.022,k,.052,.067,.013,8)
        if(j%3===1)box(span,iron,h,-.837,k,.286,1.65,.567).rotation.y=angle
      }
    }
    batch(span)
    deck.add(span)
    return span
  }
  let extra:T.Group|undefined
  return (clock:number,show:boolean,court:Court|null=null)=>{
    deck.visible=show
    if(!show)return
    winches.fit(court)
    rim.visible=!court
    shade.position.y=court?.028:.031
    if(court)extra??=extension(court)
    if(extra)extra.visible=!!court
    const s=clock%1
    const tick=T.MathUtils.smoothstep(s,.72,.99)
    gear.rotation.y=-(Math.floor(clock)+tick)*turn/60
  }
}
