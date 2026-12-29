import * as T from 'three'
import {type Art,basic,box,glow,mesh,metal,orb,panel,PI,round,tube} from './art'
import {arc,jewel,plate,sides,star} from './armour-parts'
import {forged} from './metalwork'
import {folkRig,reach} from './folkRig'

type Trade='smith'|'merchant'|'herald'
function attire(art:Art,trade:Trade){
  const smith=trade==='smith',scribe=trade==='merchant'
  return {
    coat:art.surface('cloth',smith?0xa93c23:scribe?0x137579:0xe6d6bd,.03,.94),
    hood:art.surface('cloth',smith?0xe5b580:scribe?0xffe4b8:0x353571,.04,.93),
    hide:art.surface('leather',0xf7c192,.05,.81),
    skin:metal(smith?0xbc7050:0xe4a884,.83,.01),
    dark:metal(0x251c29,.87,.1),
    steel:forged(0x7785a2,.56,.72),gold:forged(0xffbf65,.42,.69),
    gem:basic(smith?0xff781b:0x7fffee)
  }
}
type Dyes=ReturnType<typeof attire>

function dress(legs:T.Group,chest:T.Group,m:Dyes,trade:Trade){
  const smith=trade==='smith',w=smith?.215:.174
  for(const side of sides){
    const x=(smith?.158:.115)*side,z=smith?side*.111:0
    const foot=orb(legs,m.hide,x,.083,z+.044,.088,.076,.163)
    foot.rotation.y=side*.18
    round(legs,m.hide,x,.239,z,.098,.076,.361,10)
    if(smith){
      round(legs,m.dark,x-.021*side,.595,z*.722,.109,.089,.442,12).rotation.set(-side*.21,0,side*.123)
      for(const y of [.125,.369,.419])round(legs,m.hide,x,y,z,.112,.112,.035,12)
      jewel(legs,m.gold,x,.369,z+.108,.023)
    }
  }
  if(smith){
    plate(legs,m.coat,[[.61,.309,.212],[.85,.247,.189],[1.01,.224,.176]],.064)
    panel(legs,m.hide,[[-.232,.073],[.232,.073],[.21,-.323],[.133,-.408],[-.201,-.346]],.019,0,.921,.18).rotation.x=-.24
  }else{
    plate(legs,m.coat,[[.105,.352,.306,-.029,.02],[.31,.32,.272,-.015],[.73,.233,.19],[1.011,.178,.132]],.117)
    plate(legs,m.gold,[[.124,.355,.31,-.029,.019],[.153,.352,.307,-.029,.017]],.117)
    panel(legs,m.hood,[[-.112,.034],[.112,.034],[.113,-.529],[0,-.639],[-.113,-.529]],.013,0,.917,.155).rotation.x=-.243
    star(legs,m.gold,0,.481,.286,.076,.103).rotation.x=-.24
  }
  plate(chest,smith?m.hide:m.coat,[[-.063,w+.013,.169],[.097,w,.149],[.29,w+.05,.175],
    [.437,w+.068,.19],[.528,w+.015,.136],[.565,.095,.098]],.047)
  round(chest,m.skin,0,.581,0,.084,.103,.153,12)
  plate(chest,m.hide,[[-.007,w+.029,.183],[.093,w+.019,.177]])
  for(const y of [.001,.079])plate(chest,m.gold,[[y,w+.031,.186],[y+.011,w+.031,.186]])
  jewel(chest,m.gold,0,.044,.189,.059,.052,.018)
  jewel(chest,m.gem,0,.044,.21,.018,.024,.009)
  orb(chest,m.hide,-w,-.025,.104,.093,.114,.067)
  arc(chest,m.gold,-w,.025,.171,.038,.006)
  if(smith){
    for(const s of sides){
      tube(chest,m.hide,[[s*.157,.247,.158],[s*.157,.432,.171],[s*.16,.551,.067],
        [s*.15,.54,-.106],[s*.111,.305,-.164]],.032,11)
      jewel(chest,m.gold,s*.159,.374,.198,.018)
    }
    plate(chest,m.hood,[[.49,.166,.143],[.547,.174,.15],[.583,.121,.12]],.09)
  }else{
    for(const y of [.399,.456,.511]){
      const r=.341-(y-.399)*.71
      plate(chest,m.hood,[[y-.034,r,.228,0,-.034],[y+.049,r-.068,.183],[y+.078,.122,.13]],.054)
      plate(chest,m.gold,[[y-.037,r+.003,.231,0,-.034],[y-.024,r-.006,.226,0,-.03]],.054)
    }
    for(const s of sides)tube(chest,m.gold,[[s*.222,.441,.172],[s*.14,.315,.182],[0,.255,.194]],.009,9)
    arc(chest,m.gold,0,.26,.2,.061,.009)
    star(chest,m.gold,0,.26,.211,.051,.075)
    jewel(chest,m.gem,0,.26,.225,.018,.027,.012)
  }
}

function face(head:T.Group,m:Dyes,trade:Trade){
  const smith=trade==='smith',herald=trade==='herald'
  plate(head,herald?m.dark:m.skin,[[.004,.075,.09,.035],[.057,.109,.116,.023],[.155,.134,.144],
    [.232,.125,.133,-.012],[.296,.067,.078,-.018],[.303,.002,.002]])
  for(const s of sides){
    const brow=orb(head,herald?m.gem:m.dark,s*.057,.147,.133,.034,.008,.011)
    brow.rotation.set(0,s*.32,s*.185)
    if(!herald){
      tube(head,m.dark,[[s*.026,.173,.145],[s*.066,.18,.129],[s*.094,.17,.108]],.011,5)
      orb(head,m.skin,s*.13,.121,-.008,.022,.041,.026)
      arc(head,m.gold,s*.134,.082,.008,.021,.005)
    }
  }
  if(!herald){
    jewel(head,m.skin,0,.123,.149,.022,.046,.032)
    tube(head,m.dark,[[-.034,.062,.136],[0,.058,.141],[.034,.062,.136]],.005,5)
  }
  if(smith){
    orb(head,m.dark,0,.23,-.033,.143,.106,.151)
    orb(head,m.dark,0,.266,-.171,.068,.076,.082)
    plate(head,m.coat,[[.185,.142,.15,-.009],[.221,.143,.152,-.012]],.025)
    plate(head,m.dark,[[-.094,.016,.027,.117],[-.03,.083,.079,.086],[.065,.117,.128,.033],[.096,.123,.092,.023]])
    for(const s of sides){
      tube(head,m.dark,[[0,.084,.155],[s*.054,.078,.157],[s*.089,.021,.139],[s*.054,-.037,.132]],.023,8)
      tube(head,m.dark,[[s*.12,.191,.016],[s*.108,.102,.048],[s*.09,.066,.111]],.019,8)
    }
    round(head,m.gold,0,-.054,.099,.071,.058,.024,10)
    return
  }
  // A deep cowl, rolled rim and hanging temple chains frame the face.
  plate(head,m.hood,[[-.101,.214,.172,-.069],[.091,.183,.162,-.06],
    [.237,.174,.167,-.048],[.336,.099,.132,-.065],[.388,.001,.001,-.129]],.059)
  for(const s of sides){
    const fold=[[s*.174,-.103,.124],[s*.151,.073,.081],[s*.143,.215,.087],
      [s*.082,.283,.126],[0,.317,.158]]
    tube(head,m.hood,fold,.046,13)
    tube(head,m.gold,fold.map(([x,y,z])=>[x,y,z+.045]),.008,13)
    for(let j=0;j<3;j++)jewel(head,m.gold,s*.144,.131-j*.043,.123,.009,.024,.012)
    jewel(head,m.gem,s*.144,.009,.123,.017,.038,.014)
  }
  jewel(head,m.gold,0,.292,.202,.039,.053,.018)
  jewel(head,m.gem,0,.291,.221,.015,.026,.011)
  if(herald)plate(head,m.hood,[[-.062,.167,.134,.058],[.063,.137,.135,.026],[.109,.124,.128,.026,-.014]])
}

function arm(rig:ReturnType<typeof folkRig>,torso:T.Bone,s:number,m:Dyes,smith:boolean){
  const upper=rig.joint(),sleeve=rig.joint(),hand=rig.joint()
  const skin=smith?m.skin:m.coat
  const width=smith?.112:.097
  orb(upper.part,m.coat,0,-.062,0,width+.016,.141,width+.014)
  round(upper.part,skin,0,-.212,0,width,.077,.28,14)
  round(upper.part,m.hood,0,-.15,0,width+.009,width+.006,.066,14)
  round(upper.part,m.gold,0,-.178,0,width+.009,width+.011,.013,14)
  orb(sleeve.part,skin,0,0,0,.081)
  plate(sleeve.part,smith?m.skin:m.coat,[[-.31,smith?.069:.108,smith?.069:.108],
    [-.1,.096,.09],[.02,.074,.072]],.073)
  round(sleeve.part,m.hide,0,-.217,0,.088,.074,.155,12)
  for(const y of [-.164,-.279])round(sleeve.part,m.gold,0,y,0,smith?.089:.108,smith?.089:.11,.016,12)
  orb(hand.part,m.hide,0,0,0,.065,.064,.078)
  for(let i=0;i<4;i++)orb(hand.part,m.hide,s*(i*.026-.039),-.023,.052,.017,.037,.034)
  orb(hand.part,m.hide,-s*.046,.026,.03,.027,.033,.046)
  return {...hand,solve:reach(torso,upper.bone,sleeve.bone,hand.bone,s*(smith?.259:.226))}
}

function tools(hammer:T.Group,tongs:T.Group,m:Dyes){
  const head=Math.hypot(.83,.1)-.48
  round(hammer,m.hide,0,0,.142,.028,.034,.535,10).rotation.x=PI/2
  round(hammer,m.steel,0,0,head,.084,.084,.28,8)
  for(const s of sides){
    round(hammer,m.gold,0,s*.069,head,.089,.089,.023,8)
    round(hammer,m.steel,0,s*.113,head,.094,.094,.054,8)
    tube(tongs,m.steel,[[s*.026,0,-.09],[0,0,0],[-.097,-.065,.092],
      [-.155-s*.062,-.099,.163],[-.222-s*.054,-.128,.204-s*.003]],.012,9)
  }
  round(tongs,m.gold,-.097,-.065,.092,.023,.023,.03,8)
}

function ledger(book:T.Group,pen:T.Group,m:Dyes){
  for(const s of sides){
    const cover=box(book,m.hide,s*.104,.068,0,.217,.028,.278)
    cover.rotation.z=s*.283
    const paper=box(book,m.hood,s*.096,.096,0,.197,.042,.252)
    paper.rotation.z=s*.283
    for(let i=0;i<6;i++){
      const line=box(book,m.hide,s*.096,.119,.081-i*.031,i===5?.075:.137,.003,.006)
      line.rotation.z=s*.283
    }
  }
  round(pen,m.gold,0,.034,0,.006,.003,.324,6)
  jewel(pen,m.coat,0,.185,.026,.034,.136,.013).rotation.x=.23
  tube(pen,m.gold,[[0,0,0],[0,.116,.022],[0,.219,.049],[0,.3,.057]],.004,6)
}

function insignia(staff:T.Group,scroll:T.Group,m:Dyes){
  round(staff,m.hide,0,-.319,0,.027,.032,1.708,10)
  for(const y of [-1.128,-.131,.109,.452,.511])round(staff,m.gold,0,y,0,.041,.041,.045,8)
  arc(staff,m.gold,0,.677,0,.161,.014)
  star(staff,m.gold,0,.677,.01,.105,.199)
  jewel(staff,m.gem,0,.677,.021,.041,.072,.039)
  for(const s of sides)round(scroll,m.gold,0,s*.17,0,.051,.051,.034,10)
  round(scroll,m.hood,0,0,0,.044,.044,.33,14)
  round(scroll,m.coat,0,.081,0,.049,.049,.038,10)
  jewel(scroll,m.gold,0,.08,.052,.024)
}

function citizen(scene:T.Scene,art:Art,smoke:T.Texture,trade:Trade,x:number,z:number,yaw:number){
  const rig=folkRig(),m=attire(art,trade),smith=trade==='smith',merchant=trade==='merchant'
  rig.root.name='Sanctuary '+trade
  rig.root.position.set(x,0,z);rig.root.rotation.y=yaw
  const hips=rig.joint(),torso=rig.joint(),head=rig.joint(torso.bone)
  head.bone.position.set(0,.612,.014)
  dress(hips.part,torso.part,m,trade)
  face(head.part,m,trade)
  const right=arm(rig,torso.bone,-1,m,smith),left=arm(rig,torso.bone,1,m,smith)
  const a=right.bone,b=left.bone
  if(smith){
    tools(right.part,left.part,m)
    b.position.set(.237,1.047,.461)
  }else if(merchant){
    ledger(left.part,right.part,m)
    b.rotation.x=.287
  }else{
    insignia(left.part,right.part,m)
    b.position.set(.401,1.185,.174)
    a.rotation.z=-.558
    glow(rig.root,smoke,.401,1.862,.229,.57,0x2fffdf,.47)
  }
  const shade=new T.MeshBasicMaterial({map:smoke,color:0x090616,transparent:true,opacity:.89,depthWrite:false})
  mesh(rig.root,new T.PlaneGeometry(1.56,1.17),shade,0,.023,0).rotation.x=-PI/2
  rig.assemble()
  scene.add(rig.root)
  return (t:number)=>{
    const breath=.012*Math.sin(t*2.07+x)
    torso.bone.position.y=.928+breath
    if(smith){
      // Anvil and sparks share this beat. The hammer face contacts the
      // billet at (-4.5, .9475, -2.5) exactly every 2.4 seconds.
      const beat=t%2.4,fall=Math.max(0,(beat-2.077)/.323)
      const rise=T.MathUtils.smoothstep(beat,.58,2.03)*(1-fall*fall)
      const recoil=Math.max(0,Math.sin(Math.min(1,beat/.37)*PI))*.088
      const lift=rise+recoil
      torso.bone.rotation.x=.26-.23*rise
      head.bone.rotation.set(.24+.086*rise,-.041*rise,0)
      a.position.set(-.297*lift,1.0875+.686*lift,.48-.209*lift*lift)
      a.rotation.x=-1.24*lift
    }else if(merchant){
      const scan=.5+.5*Math.sin(t*.94),lift=scan**6
      torso.bone.rotation.x=.084-.064*lift
      head.bone.rotation.set(.449-.433*lift,.218*lift-.047,.048*Math.cos(t*1.2))
      b.position.set(.094,1.074+breath,.412)
      a.position.set(-.073+.062*scan,1.325+breath+.148*lift,.439+Math.cos(t*7.88)*.013)
      a.rotation.z=.58+.289*lift
    }else{
      torso.bone.rotation.y=.086*Math.cos(.94*t)
      head.bone.rotation.set(.049+.08*Math.cos(t*1.48),.316*Math.sin(.73*t),.027)
      a.position.set(-.194,1.079+breath+.064*Math.cos(t*1.27),.314)
      a.rotation.x=.22*Math.sin(t*1.27)
    }
    right.solve();left.solve()
  }
}

export function townsfolk(scene:T.Scene,art:Art,smoke:T.Texture){
  const smith=citizen(scene,art,smoke,'smith',-5.33,-2.6,Math.atan2(.83,.1))
  const merchant=citizen(scene,art,smoke,'merchant',-5.8,2,PI/2-.17)
  const herald=citizen(scene,art,smoke,'herald',0,-4.8,0)
  const update=(t:number,_dt:number)=>{smith(t);merchant(t);herald(t)}
  update(0,0)
  return update
}
