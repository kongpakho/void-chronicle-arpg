import * as T from 'three'
import {mesh,panel,PI,round,tube,turn} from './art'
import {arc,embossed,jewel,plate,sides,star,type Attach,type Outfit} from './armour-parts'
import type {Palette} from './regalia'

function pauldron(p:T.Group,m:Palette,role:Outfit,sign:number) {
  const {steel,gold,silver,fabric,suit,glow}=m
  const hero=role==='hero'||role==='echo',boss=role==='astron',guard=role==='warden'
  const robe=role==='oracle',light=role==='archer',lance=role==='lancer'
  const size=boss?1.24:guard?1.1:light?.76:robe?.89:1
  const layers=light?(sign===1?1:2):robe?2:3
  let crown!:T.BufferAttribute
  // The crown swells over the joint. Successive lames are relieved under
  // the arm and rise into points as they skirt the outer deltoid.
  for(let i=layers-1;i>=0;i--){
    const r=(.185-.022*i)*size,y=.065+.072*i
    const shell=robe&&i===1?fabric:light&&sign===1?suit:steel
    const lip=guard?.012:lance?.044:boss?.034:.031
    const tip=(hero||boss)?.022:.009
    const cap=plate(p,shell,[[y-.225,r*.04,r*.04],[y-.205,r*.47,r*.48],
      [y-.158,r*.778,r*.819],[y-.093,r*.928,r*.931,0,lip*.42],
      [y-.037,r*.952,r*.957,0,lip*.81],[y-.014,r,r,0,lip],
      [y,r*1.038,r*1.038,0,lip]],guard?0:.027,guard?8:24)
    const band=light?suit:lance&&i===1?fabric:i===1?silver:gold
    const rim=plate(p,band,[[y-.009,r*1.021,r*1.021,0,lip],[y,r*1.045,r*1.045,0,lip],
      [y+.005,r*.91,r*.91,0,lip]],0,guard?8:24)
    for(const layer of [cap,rim]){
      const pos=layer.geometry.getAttribute('position')
      for(let j=0;j<pos.count;j++){
        const x=pos.getX(j),z=pos.getZ(j)
        const weight=T.MathUtils.smoothstep(pos.getY(j),y-.12,y+.015)
        const points=Math.cos(4*Math.atan2(x,z))
        pos.setY(j,pos.getY(j)+weight*(tip*points-.012*sign*z/r))
      }
      layer.geometry.computeVertexNormals()
    }
    if(!i)crown=cap.geometry.getAttribute('position') as T.BufferAttribute
  }
  if(light||robe){
    const r=robe?.126:.092
    plate(p,fabric,[[.047,.103,.105],[.165,r,r],[.206,r+.008,r+.008],[.256,.079,.076]],.084)
    plate(p,robe?gold:suit,[[.206,r+.012,r+.013],[.224,r,r]])
  }
  const reach=size*.179
  if(hero||boss){
    // Lay the engraving directly on the curved cap by interpolating its
    // actual section rings. A tangent plane leaves a floating outer edge.
    const yaw=sign===1?-.41:-1.245
    function onCap(a:number,row:number,depth:number){
      const u=T.MathUtils.euclideanModulo(24*a/turn,24),i=Math.floor(row)*25+Math.floor(u)
      const v=u%1,t=row%1
      function get(k:number){
        const at=(j:number)=>crown.getComponent(j,k)*(1-v)+crown.getComponent(j+1,k)*v
        return at(i)*(1-t)+at(i+25)*t
      }
      return [get(0)+depth*Math.sin(a),get(1)-depth*.3,get(2)+depth*Math.cos(a)]
    }
    function mount(piece:T.Mesh,offset:number){
      piece.updateMatrix()
      piece.geometry.applyMatrix4(piece.matrix)
      piece.scale.setScalar(1)
      const pos=piece.geometry.getAttribute('position')
      for(let i=0;i<pos.count;i++){
        const a=yaw+pos.getX(i)/reach,row=2.92+pos.getY(i)*17/size
        const [x,y,z]=onCap(a,row,pos.getZ(i)+offset)
        pos.setXYZ(i,x,y,z)
      }
      piece.geometry.computeVertexNormals()
    }
    mount(arc(p,gold,0,0,0,.065*size,.005),.004)
    mount(star(p,gold,0,0,0,.079*size,.084*size,.017),.007)
    mount(jewel(p,hero?glow:m.edge,0,0,0,.009,.013,.008),.025)
    for(let i=0;i<6;i++){
      const a=turn*(i+.5)/6
      if(Math.cos(a-yaw)>.863)continue
      tube(p,gold,[.7,1,2,3,4,5].map(row=>onCap(a,row,.001)),.0035,7)
      const [x,y,z]=onCap(a,4,.003)
      jewel(p,gold,x,y,z,.009,.009,.009)
    }
    if(boss){
      for(const s of sides){
        const spike=embossed(p,steel,[[-.246,.018,.093,.063],[-.164,.086,.127,.052],
          [-.074,.119,.12,.013],[.033,.086,.089,.008]],3)
        spike.rotation.set(-.35,.47*sign,s*.61,'YXZ')
        spike.position.set(s*.096,-.036,-.041)
        tube(p,m.edge,[[s*.095,-.13,.081],[s*.139,-.088,.108],
          [s*.152,-.065,.127],[s*.182,-.017,.123]],.005,5)
      }
    }
  }else if(guard){
    for(let i=-1;i<=1;i++){
      panel(p,steel,[[-.034,0],[-.032,.076],[.033,.076],[.03,0]],.035,
        i*.076,-.171,sign*.112).rotation.x=PI
    }
    arc(p,gold,0,-.019,sign*reach,.059,.008)
    star(p,gold,0,-.019,(reach+.01)*sign,.086,.086).rotation.y=sign===1?0:PI
  }else if(lance){
    const fin=panel(p,steel,[[-.055,.021],[0,-.195],[.077,-.05],[.057,.06]],.021,0,-.061,sign*.107)
    fin.rotation.x=-sign*.57
  }
}

function gauntlet(attach:Attach,m:Palette,role:Outfit,side:string,sign:number){
  const {gold,silver,steel,suit,fabric}=m
  const light=role==='archer'||role==='oracle'
  const hero=role==='hero'||role==='echo'
  const arm=attach('lowerarm_'+side)
  plate(arm,light?suit:steel,[[-.055,.031,.045],[.018,.092,.094],[.098,.094,.091],
    [.175,.068,.074],[.218,.061,.067],[.243,.064,.071]],.076)
  for(const y of [.062,.207]) {
    const r=y>.1?.074:.1
    plate(arm,gold,[[y,r,r],[y+.007,r+.003,r+.003],[y+.012,r*.87,r*.91]])
  }
  round(arm,steel,.075*sign,.02,0,.075,.091,.053,10).rotation.z=PI/2
  round(arm,gold,.103*sign,.02,0,.042,.049,.018,8).rotation.z=PI/2
  if(hero||role==='astron'){
    const leaf=embossed(arm,steel,[[-.095,.011,.126,.11],[-.032,.079,.143,.071],
      [.033,.106,.131,.019],[.091,.068,.111,.058],[.19,.006,.079,.071]])
    leaf.rotation.y=sign*PI/2
    for(const s of sides){
      tube(arm,gold,[[sign*.126,-.095,0],[sign*.129,-.05,s*.043],
        [sign*.11,.023,s*.049],[sign*.1,.101,s*.024],[sign*.079,.19,0]],.004,8)
    }
    plate(arm,fabric,[[.179,.082,.08],[.205,.072,.076]])
    jewel(arm,hero?silver:m.edge,sign*.133,.011,0,.007,.031,.016)
  }
  const hand=attach('hand_'+side)
  // The palm is narrow across X. Ending the cuff before the knuckles gives
  // the fingers room to close around the hilt without exposing black tips.
  plate(hand,steel,[[-.021,.053,.063],[.013,.058,.067],[.058,.046,.064],
    [.103,.041,.062],[.12,.027,.054]],.04,16)
  for(const y of [.013,.071,.097]){
    const r=y===.013?.057:.043
    plate(hand,y===.013?gold:silver,[[y,r,.066],[y+.009,r+.003,.068]],0,10)
  }
  for(const [index,digit] of ['index','middle','ring','pinky','thumb'].entries()){
    const thumb=digit==='thumb'
    const radius=thumb?.019:index===3?.012:.014
    for(let j=1;j<=3;j++){
      const part=attach(digit+'_0'+j+'_'+side)
      const length=thumb?.036:j===1?.034:j===2?.027:.024
      const r=radius*(1.09-j*.074)
      const finish=j===1?silver:j===2?steel:hero?gold:silver
      plate(part,finish,[[-.005,r*.9,r*.93],[length*.28,r*1.05,r*1.07],
        [length*.88,r,r],[length+.002,j===3?.002:r*.77,j===3?.002:r*.78]],0,7)
    }
  }
}

// The ankle's Y axis slopes down to the ball, whose own Y axis points
// horizontally towards the toe. Keep the two soles on the same ground plane.
function sabaton(attach:Attach,m:Palette,side:string,light:boolean){
  const {steel,silver,gold,suit}=m
  const foot=attach('foot_'+side),toe=attach('ball_'+side)
  const slope=-.537
  const heel=[[-.062,-.056],[-.044,-.083],[.044,-.083],[.062,-.056],
    [.071,.042],[.079,.148],[-.079,.148],[-.071,.042]]
  panel(foot,suit,heel,.019).rotateX(slope).translateZ(.108)
  plate(foot,light?suit:steel,[[-.081,.006,.008,.052],[-.066,.063,.073,.046],
    [-.013,.078,.094,.029],[.043,.081,.086,.036],[.12,.079,.057,.066],
    [.153,.079,.043,.077]],.029,16).rotation.x=slope
  for(let i=0;i<2;i++){
    const y=.042+i*.041,d=.086-i*.015
    plate(foot,light?suit:steel,[[y,.084,d,.036+i*.014],[y+.039,.085,d-.009,.045+i*.014]],
      .023,16).rotation.x=slope
    plate(foot,i?silver:gold,[[y+.027,.087,d-.005,.043+i*.014],[y+.037,.087,d-.007,.045+i*.014]],
      0,16).rotation.x=slope
  }
  panel(toe,suit,[[-.077,-.011],[.077,-.011],[.071,.064],[.028,.112],
    [-.028,.112],[-.071,.064]],.014,0,0,-.047)
  plate(toe,light?suit:steel,[[-.032,.078,.055,.014],[-.001,.086,.058,.016],
    [.046,.079,.048,.009],[.087,.056,.039,.002],[.119,.029,.022,.003],[.123,.002,.002,.003]])
  plate(toe,gold,[[.006,.087,.059,.016],[.021,.086,.057,.014]])
  plate(toe,light?suit:steel,[[.078,.065,.045,.002],[.11,.044,.034,.003],[.129,.018,.017,.003],
    [.133,.001,.001,.003]])
}

function tabard(thigh:T.Group,m:Palette,sign:number,boss:boolean){
  // Drape over the cuisse rather than the waist so the two tails open with
  // each stride. The raised piping samples the same pleats as the fabric.
  const xyz:number[]=[],uv:number[]=[],faces:number[]=[]
  const rows=8,cols=12
  function drape(u:number,t:number,relief=0){
    const ripple=Math.cos(u*turn*1.17+t*.96)
    const torn=boss?.024*Math.sin(11*u+sign*3)*t**5:0
    const width=boss?.096-.016*t:.07-.014*t
    const x=u*width+sign*(.034+.02*t)+.009*Math.sin(t*4)
    const y=.021+t*(boss?.267:.252)+.062*(1-Math.abs(u))*t**4+torn
    const z=-.166+.027*u*u-.008*ripple-.005*Math.sin(t*PI)-relief
    return [x,y,z]
  }
  for(let row=0;row<=rows;row++){
    for(let col=0;col<=cols;col++){
      const t=row/rows,u=col/cols*2-1,a=xyz.length/3,b=a+cols+1
      xyz.push(...drape(u,t))
      uv.push(col/cols,t)
      if(row<rows&&col<cols)faces.push(a,b,a+1,a+1,b,b+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  mesh(thigh,g,m.fabric)
  for(const s of sides){
    const seam=[.04,.26,.53,.7,.91].map(t=>drape(s*.91,t,.002))
    for(const u of [.69,.46,.17,0])seam.push(drape(s*u,.921,.003))
    tube(thigh,m.gold,seam,.003,12)
    for(let i=0;i<4;i++){
      const [x,y,z]=drape(s*.68,.22+i*.119,.004)
      jewel(thigh,m.gold,x,y,z,.004,.006,.003)
    }
  }
  const [x,y,z]=drape(0,.718,.011)
  const mark=star(thigh,m.gold,x,y,z,.039,.054,.008)
  mark.rotation.y=PI
  arc(thigh,m.gold,x,y,z,.029,.0026)
}

function leg(attach:Attach,m:Palette,role:Outfit,side:string,sign:number){
  const {steel,gold,silver,suit,fabric}=m
  const hero=role==='hero'||role==='echo',robe=role==='oracle',light=robe||role==='archer'
  const thigh=attach('thigh_'+side),boot=attach('calf_'+side)
  plate(thigh,light?suit:steel,[[.067,.12,.121],[.179,.134,.125],[.278,.118,.119],
    [.352,.098,.109],[.401,.092,.096]],.041)
  for(let i=0;i<2;i++){
    const y=.16+i*.114,r=.142-i*.013
    plate(thigh,robe?fabric:light?suit:steel,[[y-.096,r*.86,r*.83],
      [y+.007,r*.98,r*.95],[y+.061,r*.976,r*.97,0,.015],[y+.095,r,r,0,.043]],.029)
    plate(thigh,gold,[[y+.09,r+.004,r+.003,0,.042],[y+.098,r+.004,r+.005,0,.044]])
  }
  if(robe||hero||role==='astron'){
    // Split tabard fastened to each thigh. The opening follows the stride.
    tabard(thigh,m,sign,role==='astron')
  }
  plate(boot,light?suit:steel,[[-.028,.09,.098],[.085,.114,.119],[.152,.114,.116],
    [.286,.09,.086],[.379,.075,.073],[.433,.084,.081],[.47,.078,.073]],.069)
  // Overlapping poleyn and lateral pivot cover the gap at a bent knee.
  plate(boot,steel,[[-.124,.004,.004,.009],[-.104,.078,.082,-.006],
    [-.082,.099,.101,-.024],[-.049,.116,.114,-.033],
    [.026,.127,.125,-.038],[.081,.107,.102,-.042],[.116,.073,.074,-.035]],.041)
  plate(boot,gold,[[-.063,.114,.118,-.031],[-.056,.124,.119,-.033]])
  round(boot,gold,-sign*.123,.007,-.022,.05,.055,.025,10).rotation.z=PI/2
  round(boot,steel,-sign*.137,.007,-.022,.034,.036,.011,8).rotation.z=PI/2
  const trim=hero||role==='warden'?gold:silver
  const knee=embossed(boot,steel,[[-.098,.024,.128,.11],[-.061,.112,.171,.077,.008],
    [.008,.123,.2,.059],[.073,.088,.161,.092,-.012],[.149,.004,.131,.113]])
  knee.rotation.y=PI
  const shin=embossed(boot,steel,[[.095,.098,.148,.068],[.169,.089,.138,.067],
    [.311,.064,.11,.052],[.397,.071,.102,.043],[.438,.085,.096,.032,-.074]])
  shin.rotation.y=PI
  jewel(boot,trim,0,-.004,-.199,.008,.041,.007)
  for(const s of sides){
    tube(boot,trim,[[s*.022,-.087,-.124],[s*.084,-.056,-.13],[s*.097,.004,-.12],
      [s*.055,.074,-.138],[0,.15,-.131]],.004,8)
    tube(boot,hero?m.glow:trim,[[s*.061,.12,-.116],[s*.048,.189,-.117],[s*.031,.297,-.097],
      [s*.021,.398,-.098]],.0035,8)
  }
  plate(boot,gold,[[.37,.08,.079],[.384,.085,.082]])
  plate(boot,steel,[[.398,.084,.081],[.429,.091,.086],[.453,.086,.085]])
  plate(boot,silver,[[.441,.09,.089],[.454,.088,.087]])
  sabaton(attach,m,side,light)
}

export function limbs(attach:Attach,m:Palette,role:Outfit){
  for(const side of ['l','r']){
    const sign=side==='l'?-1:1
    pauldron(attach('upperarm_'+side),m,role,sign)
    gauntlet(attach,m,role,side,sign)
    leg(attach,m,role,side,sign)
  }
}
