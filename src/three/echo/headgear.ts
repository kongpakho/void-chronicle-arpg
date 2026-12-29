import * as T from 'three'
import {box,mesh,panel,PI,round,tube,turn} from './art'
import {arc,embossed,gem,jewel,plate,sides,star,type Outfit} from './armour-parts'
import type {Palette} from './regalia'

function wingedHelm(p:T.Group,m:Palette){
  const {steel,silver,gold,suit,glow,fabric}=m
  plate(p,steel,[[-.069,.098,.127,.024],[-.016,.129,.162,.016],[.067,.148,.179,.006],
    [.164,.15,.17,.001],[.217,.132,.149],[.258,.101,.122],[.286,.047,.071],[.293,.002,.002]],.019)
  // The lower visor wraps under the jaw. A second dark layer behind its
  // enamel rim gives the eye slit a visible recess at grazing angles.
  embossed(p,suit,[[-.072,.052,.21,.167,.025],[.039,.131,.232,.092,.057],
    [.092,.141,.222,.083,.044],[.155,.116,.179,.107,.012]])
  embossed(p,steel,[[-.088,.024,.213,.191,.008],[-.082,.095,.224,.114,.047],
    [-.012,.133,.238,.086,.019],[.042,.139,.238,.083,.052]])
  embossed(p,gold,[[.035,.14,.241,.085,.053],[.044,.138,.24,.089,.054]])
  embossed(p,glow,[[.046,.127,.237,.116,.061],[.068,.126,.235,.117,.041]])
  embossed(p,gold,[[.077,.144,.237,.081,.052],[.092,.143,.232,.087,.046]])
  embossed(p,steel,[[.091,.144,.231,.086,.047],[.134,.137,.205,.092,.021],[.171,.085,.167,.125,.008]])
  embossed(p,gold,[[.133,.14,.209,.089,.023],[.144,.14,.205,.088,.023]])
  for(const s of sides){
    tube(p,gold,[[s*.009,-.081,.224],[s*.017,-.012,.239],[s*.022,.044,.231]],.004,5)
    tube(p,gold,[[s*.039,.15,.193],[s*.062,.202,.148],[s*.056,.265,.084],
      [s*.032,.294,-.027],[s*.054,.24,-.131],[s*.064,.168,-.157],[s*.069,.125,-.157]],.0045,14)
    tube(p,gold,[[s*.032,-.079,.197],[s*.109,-.022,.112],[s*.111,.036,.139],
      [s*.135,.076,.109],[s*.149,.09,.055]],.005,9)
    for(let i=0;i<3;i++){
      const x=.053+i*.019
      tube(p,suit,[[s*x,.047+i*.008,.239-.151*(x/.136)*(.37+.63*x/.136)],
        [s*(x+.005),.012+i*.012,.233-.149*(x/.136)*(.37+.63*x/.136)]],.004,2)
    }
    // Bend the fin itself into a swept arc. Each cross section is orientated
    // across the temple so its enamel face is visible from front and side.
    const fin=[
      [.058,.156,.059,.029,.014],[.09,.165,.067,.048,.019],
      [.145,.178,.024,.056,.021],[.188,.196,-.025,.047,.018],
      [.228,.219,-.071,.032,.014],[.258,.232,-.111,.017,.011],
      [.295,.242,-.156,.001,.001]
    ]
    for(const enamel of [false,true]){
      const rows=enamel?fin.slice(1,-1):fin
      const wing=plate(p,enamel?steel:gold,rows.map(([h,,,w,d])=>[h,w*(enamel?.67:1),d*(enamel?.62:1)]),0,10)
      const pos=wing.geometry.attributes.position
      for(let i=0;i<pos.count;i++){
        const [,x,z]=rows[Math.floor(i/11)]
        const u=pos.getX(i),v=pos.getZ(i)+(enamel?.011:0)
        pos.setXYZ(i,s*x+.74*u+s*.673*v,pos.getY(i),z-s*.673*u+.74*v)
      }
      wing.geometry.computeVertexNormals()
    }
    const barb=panel(p,gold,[[.019,-.009],[.096,.023],[.153,.072],[.089,-.012],
      [.019,-.048]],.008,s*.157,.108,.03)
    barb.rotation.y=s>0?1.17:PI-1.17
    for(const [i,mat] of [gold,steel,silver].entries()){
      round(p,mat,s*(.153+i*.018),.098,.055,.053-i*.015,.056-i*.015,.023,14).rotation.z=PI/2
    }
    star(p,gold,s*.205,.098,.055,.022,.031,.005).rotation.y=s*PI/2
  }
  for(let i=0;i<2;i++){
    const y=.032+i*.054
    embossed(p,steel,[[y-.051,.043,.171,.156,.014],[y-.011,.139,.18,.073,.028],
      [y+.057,.127,.174,.088,.018]]).rotation.y=PI
    const rim=Array.from({length:13},(_,j)=>{
      const a=(j-6)*.233
      return [.152*Math.sin(a),y-.028+.048*(1-Math.cos(a)),-.182*Math.cos(a)]
    })
    tube(p,gold,rim,.004,17)
  }
  arc(p,gold,0,.144,-.171,.042,.004)
  star(p,gold,0,.144,-.179,.033,.048,.007).rotation.y=PI
  jewel(p,glow,0,.145,-.184,.008,.014,.006)
  plate(p,gold,[[.26,.082,.087],[.282,.062,.063],[.302,.049,.05],[.311,.04,.041]])
  plate(p,fabric,[[.274,.074,.078],[.288,.059,.064]])
  tube(p,glow,[[0,-.073,.225],[0,-.012,.239],[0,.058,.24]],.009,4)
  jewel(p,gold,0,.156,.2,.043,.084,.027)
  jewel(p,suit,0,.156,.222,.034,.056,.011)
  gem(p,glow,0,.156,.231,.019,.04,.014)
  jewel(p,silver,-.006,.167,.246,.005,.012,.003)
}

function cowl(p:T.Group,m:Palette){
  const {suit,fabric,gold,glow,silver}=m
  // The crown folds backwards behind a projecting peaked hem. The veil
  // wraps under the eyes, leaving a deep opening between the two folds.
  plate(p,fabric,[[-.109,.225,.232,-.031,-.032],[-.046,.188,.195,-.024],
    [.11,.177,.192,-.018],[.182,.18,.245,.011],[.229,.163,.214,.005],[.292,.121,.157,-.049],
    [.339,.057,.082,-.093],[.325,.009,.008,-.202]],.039)
  plate(p,suit,[[-.071,.106,.092,.103],[.046,.119,.117,.11],[.141,.13,.115,.103],
    [.188,.089,.075,.141],[.213,.001,.001,.173]])
  for(const s of sides){
    const seam=[[0,.175,.257],[s*.082,.185,.232],[s*.143,.1,.165],
      [s*.152,.002,.117],[s*.196,-.092,.099]]
    tube(p,fabric,seam,.029,12)
    tube(p,gold,seam.map(([x,y,z])=>[x,y,z+.026]),.006,12)
    tube(p,glow,[[s*.019,.079,.232],[s*.064,.093,.218],[s*.091,.102,.191]],.009,5)
    tube(p,fabric,[[s*.164,.036,.048],[s*.179,.128,.016],[s*.158,.226,-.036],
      [s*.064,.309,-.141]],.014,8)
    tube(p,gold,[[s*.029,.183,.268],[s*.091,.252,.187],[s*.103,.306,.051],
      [s*.052,.329,-.134]],.004,8)
    for(let i=0;i<3;i++){
      const feather=panel(p,i===1?silver:suit,[[.003,.052],[.029,-.018],
        [.023,-.121],[-.009,-.063],[-.021,.002]],.007,s*(.154+i*.017),.067-i*.02,.114-i*.052)
      feather.rotation.set(.24,s*.83,s*(.23+i*.17))
    }
    arc(p,gold,s*.157,.065,.141,.024,.004)
  }
  for(let i=0;i<2;i++){
    const wrap=plate(p,fabric,[[-.1,.139,.117,.098],[-.034,.154,.131,.1],[.008,.127,.123,.111]],.035)
    wrap.position.y=i*.042
    wrap.rotation.z=i?.17:-.2
  }
  jewel(p,gold,0,.173,.284,.021,.044,.011)
  gem(p,glow,0,.181,.297,.009,.018,.007)
}

function hierophant(p:T.Group,m:Palette){
  const {suit,fabric,gold,glow,silver}=m
  plate(p,fabric,[[-.082,.189,.193,0,-.029],[.079,.164,.184],[.182,.159,.191],
    [.277,.138,.133,-.006],[.381,.055,.075,-.038],[.451,.005,.005,-.063]],.065)
  plate(p,suit,[[-.052,.085,.053,.123],[.06,.116,.076,.133],[.162,.107,.06,.136],
    [.219,.037,.038,.129]],.037)
  // The incomplete astrolabe leaves a gap for the neck and cape in deep bows.
  const dawn=mesh(p,new T.TorusGeometry(.274,.013,6,40,PI*1.42),gold,0,.163,-.162)
  dawn.rotation.z=-PI*.21
  const orbit=mesh(p,new T.TorusGeometry(.242,.006,5,32,PI*1.3),silver,0,.163,-.162)
  orbit.rotation.z=-PI*.15
  for(let i=-4;i<=4;i++){
    const a=i*.493,x=.273*Math.sin(a),y=.163+.273*Math.cos(a)
    const ray=jewel(p,gold,x,y,-.162,.026,i%2?.044:.079,.019)
    ray.rotation.z=-a
    jewel(p,glow,x,y,-.143,.012,.019,.01)
  }
  for(const s of sides){
    tube(p,gold,[[0,.421,-.027],[s*.093,.307,.086],[s*.119,.185,.156],[s*.126,.018,.152],
      [s*.091,-.091,.161]],.011,10)
    tube(p,gold,[[0,.136,.22],[s*.081,.19,.187],[s*.137,.21,.128],[s*.16,.18,.001]],.013,9)
    const ear=panel(p,gold,[[0,.129],[s*.06,.043],[s*.033,-.131],[0,-.065]],.012,
      s*.126,.044,.091)
    ear.rotation.y=s*.49
    jewel(p,glow,s*.156,.076,.104,.011,.027,.009)
    tube(p,glow,[[s*.037,.089,.206],[s*.068,.102,.196],[s*.093,.133,.174]],.005,5)
    tube(p,gold,[[s*.14,.097,.108],[s*.173,-.013,.106],[s*.144,-.146,.108]],.005,6)
    jewel(p,gold,s*.145,-.155,.107,.018,.043,.011)
  }
  star(p,gold,0,.239,.169,.054,.086,.021)
  jewel(p,glow,0,.237,.187,.015,.03,.014)
  arc(p,gold,0,.071,.212,.049,.007)
  jewel(p,glow,0,.071,.216,.019,.052,.023)
}

function greatHelm(p:T.Group,m:Palette){
  const {steel,gold,silver,glow,suit}=m
  plate(p,steel,[[-.089,.149,.164,.019],[-.023,.183,.187,.012],[.087,.178,.198,.004],
    [.154,.178,.197,.003],[.273,.167,.178],[.299,.135,.138],[.304,.001,.001]],0,12)
  plate(p,gold,[[.237,.176,.187],[.269,.179,.193],[.28,.154,.168]],0,12)
  plate(p,suit,[[.055,.186,.211],[.128,.186,.211]],0,12)
  plate(p,silver,[[-.077,.163,.185,.017],[-.062,.172,.193,.015]],0,12)
  for(const s of sides){
    tube(p,glow,[[.026*s,.091,.214],[.079*s,.095,.201],[.144*s,.103,.138]],.01,5)
    tube(p,gold,[[0,.121,.218],[.078*s,.128,.207],[.172*s,.134,.081],[.18*s,.144,-.032]],.014,7)
    for(let i=0;i<3;i++){
      const slit=box(p,suit,s*(.05+i*.03),-.007,.197-i*.012,.015,.078-i*.008,.017)
      slit.rotation.y=s*.47
      jewel(p,gold,s*(.05+i*.041),.248,.186-i*.016,.012,.012,.011)
    }
    const guard=panel(p,gold,[[-.101,.085],[0,.127],[.098,.09],[.074,-.093],[0,-.128],[-.053,-.079]],
      .015,s*.164,.051,.013)
    guard.rotation.y=s*PI/2
    round(p,steel,s*.185,.082,.03,.063,.063,.017,8).rotation.z=PI/2
    star(p,gold,s*.197,.082,.03,.051).rotation.y=s*PI/2
    for(let i=0;i<3;i++){
      const y=.171+i*.022
      tube(p,i===1?gold:steel,[[s*.011,y,.205],[s*.083,y+.014,.185],
        [s*.13,y+.019,.136],[s*.172,y+.009,.048]],.007,8)
    }
  }
  panel(p,gold,[[0,-.085],[.04,-.041],[.025,.176],[0,.288],[-.025,.176],[-.04,-.041]],.019,0,0,.206)
  jewel(p,steel,0,.183,.233,.022,.048,.013)
  plate(p,gold,[[.297,.074,.071],[.315,.047,.044],[.321,.037,.034]])
}

function kettleHelm(p:T.Group,m:Palette){
  const {steel,silver,suit,gold,glow,fabric}=m
  plate(p,suit,[[-.07,.121,.153,.013],[.09,.158,.191],[.221,.124,.136]])
  plate(p,steel,[[.132,.239,.246,.004,-.014],[.144,.244,.249,0,-.014],
    [.193,.151,.19],[.269,.121,.152],[.331,.068,.094],[.357,.019,.042]],.039)
  plate(p,gold,[[.126,.242,.249,.004,-.016],[.138,.248,.253,0,-.015],[.148,.238,.241,0,-.014]])
  plate(p,fabric,[[.183,.17,.203],[.215,.152,.182]])
  round(p,gold,0,.368,-.008,.027,.063,.071,8)
  round(p,silver,0,.449,-.016,.001,.038,.178,8).rotation.x=-.18
  for(let i=0;i<5;i++){
    const x=(i-2)*.024
    tube(p,fabric,[[x*.31,.375,-.014],[x,.411,-.085],[x*.67,.38,-.173],
      [x*.42,.272,-.221],[x,.138+i*.021,-.242]],.016,9)
  }
  for(let i=-3;i<=3;i++){
    const a=i*.387
    jewel(p,gold,.205*Math.sin(a),.166-.013*Math.cos(a*2),.226*Math.cos(a),.008,.014,.008)
  }
  for(const s of sides){
    tube(p,glow,[[s*.018,.036,.213],[s*.075,.055,.187],[s*.113,.07,.156]],.012,5)
    for(let i=0;i<3;i++){
      const guard=panel(p,i===2?gold:steel,[[0,.035],[s*.09,.077],[s*.078,-.019],[0,-.077]],
        .014,s*.095,.036-i*.064,.088-i*.008)
      guard.rotation.y=s*.74
    }
  }
  plate(p,fabric,[[-.116,.146,.152,.043],[-.057,.141,.162,.052],[.008,.121,.139,.072]],.029)
}

function forgeCrown(p:T.Group,m:Palette){
  const {steel,gold,silver,edge,suit,glow}=m
  plate(p,steel,[[-.112,.089,.143,.031],[-.066,.137,.159,.024],[.039,.157,.183,.011],
    [.139,.162,.184],[.219,.138,.165],[.29,.068,.092],[.308,.005,.014]],.056)
  embossed(p,suit,[[-.12,.064,.222,.168,.018],[-.034,.119,.241,.147,.011],
    [.068,.152,.234,.097,.013],[.153,.128,.214,.117,.034]])
  // A cracked, open iron jaw. Its glowing slit is recessed behind the teeth.
  embossed(p,steel,[[-.144,.062,.218,.18,.018],[-.119,.109,.246,.158,.009],
    [-.097,.113,.256,.148,.021]])
  embossed(p,edge,[[-.096,.058,.249,.228,.009],[-.09,.056,.249,.229,.011]])
  for(const s of sides){
    const cheek=panel(p,steel,[[.059,-.123],[.108,-.098],[.157,-.031],[.172,.059],
      [.136,.066],[.078,.026],[.064,-.041]].map(([x,y])=>[s*x,y]),.031,0,0,.236)
    cheek.rotation.y=s*.63
    tube(p,edge,[[s*.067,-.102,.229],[s*.087,-.066,.215],[s*.104,-.052,.204],
      [s*.108,-.01,.199],[s*.128,.019,.184]],.004,6)
    tube(p,edge,[[s*.108,-.01,.199],[s*.091,.004,.211],[s*.098,.032,.207]],.0025,4)
    tube(p,gold,[[s*.067,-.124,.23],[s*.124,-.069,.148],[s*.157,.012,.073]],.009,6)
    // A wide brow casts the deep eye sockets into shadow.
    const eye=gem(p,glow,s*.07,.079,.216,.052,.018,.013)
    eye.rotation.order='ZYX';eye.rotation.y=s*.54;eye.rotation.z=s*.22
    jewel(p,edge,s*.066,.079,.23,.018,.012,.008)
    tube(p,steel,[[0,.113,.252],[s*.069,.133,.232],[s*.124,.136,.168],[s*.148,.136,.095]],.032,9)
    tube(p,gold,[[0,.137,.262],[s*.069,.156,.24],[s*.127,.164,.177],[s*.164,.17,.066]],.007,9)
    for(let i=0;i<3;i++){
      const x=.012+i*.021,z=.254-i*.007
      round(p,i===2?gold:silver,s*x,-.026-i*.005,z,.011,.001,i===2?.053:.028,5)
      round(p,steel,s*x,-.091,z,.002,.011,.031,5)
    }
    round(p,gold,s*.161,.066,.045,.057,.059,.025,12).rotation.z=PI/2
    round(p,suit,s*.175,.066,.045,.043,.044,.023,12).rotation.z=PI/2
    arc(p,silver,s*.181,.019,.045,.044,.009).rotation.y=PI/2
    for(let i=0;i<4;i++){
      const length=.156+i*.021
      tube(p,i%2?steel:silver,[[s*.135,.144,-.064],[s*.144,.073,-.135],
        [s*(.123+i*.021),.037-i*.03,-.186],[s*(length+.037),-.04-i*.031,-.275]],.019-i*.003,7)
    }
  }
  embossed(p,steel,[[-.017,.056,.266,.24,.006],[.021,.044,.289,.223,.005],
    [.091,.026,.265,.226,.008],[.137,.041,.266,.249,.011]])
  jewel(p,gold,0,.124,.262,.014,.044,.007)
  plate(p,gold,[[.144,.168,.182,.008,-.006],[.166,.177,.192,.006],
    [.19,.172,.189],[.207,.15,.161]],.028)
  // Hammered, broken coronet. The dark cut-in and the narrow raised ridge
  // follow each prong instead of floating in front of a flat, solid spike.
  for(let i=0;i<9;i++){
    const angle=turn*i/9,h=[.246,.147,.29,.224,.166,.278,.191,.247,.159][i]
    const x=.162*Math.sin(angle),z=.182*Math.cos(angle),y=.18
    if(i%2===0){
      const sn=Math.sin(angle),cs=Math.cos(angle)
      tube(p,gold,[[.149*sn,.189,.181*cs],[.118*sn,.25,.146*cs],
        [.063*sn,.295,.093*cs],[0,.311,0]],.004,7)
    }
    const rotation=new T.Euler(.37,angle,(i%3-1)*.074,'YXZ')
    const spike=embossed(p,gold,[[-.034,.053,.039,-.009],[.014,.064,.044,-.014],
      [h*.36,.038,.034,-.013],[h*.77,.018,.016,-.005],[h,.0003,.002,0]],3)
    spike.position.set(x,y,z);spike.rotation.copy(rotation)
    const back=embossed(p,gold,[[-.034,.053,.019,.009],[.014,.064,.024,.014],
      [h*.36,.038,.017,.013],[h*.77,.018,.01,.005],[h,.0003,.002,0]],2)
    back.position.set(x,y,z);back.rotation.copy(rotation);back.rotateY(PI)
    const channel=jewel(p,steel,x,y,z,.023,h*.323,.008)
    channel.rotation.copy(rotation);channel.translateY(h*.34).translateZ(.039)
    const rivet=jewel(p,edge,x,y,z,.012,.029,.009)
    rivet.rotation.copy(rotation);rivet.translateY(.039).translateZ(.046)
  }
}

export function helmet(p:T.Group,m:Palette,role:Outfit){
  switch(role){
    case 'archer':return cowl(p,m)
    case 'oracle':return hierophant(p,m)
    case 'lancer':return kettleHelm(p,m)
    case 'warden':return greatHelm(p,m)
    case 'astron':return forgeCrown(p,m)
    default:return wingedHelm(p,m)
  }
}
