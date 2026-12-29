import type {Event} from './combat.ts'

// [onset, source duration] in the six original one-shots in arsenal.mp3.
// Trim quiet tails and cut into the swing so its peak lands near contact.
// Edge and thump borrow only the brief attacks of the steel and hammer takes.
export const cuts={
  blade:[.118,.117],shield:[.359,.275],impact:[1.06,.38],
  steel:[1.764,.438],hammer:[2.356,.6],shift:[4.10,.59],
  edge:[1.765,.093],thump:[2.368,.145],
  // The trial separates the air before contact from the edge and the
  // weight behind it. These are slices of the same six recordings.
  air:[.079,.141],sweep:[.152,.064],rim:[.364,.216],
  bite:[1.771,.09],body:[1.064,.207],weight:[2.364,.435],
  shard:[2.037,.103],rubble:[2.483,.19],glint:[4.114,.175],
  cross:[1.77,.084],brace:[2.365,.067],recoil:[.398,.107],
  frost:[4.143,.078],pierce:[1.065,.113],
} as const
export type Cut=keyof typeof cuts
type Layer=(cut:Cut,gain:number,rate:number,delay?:number,lowpass?:number,x?:number)=>void

// Attack in seconds, hold as a fraction of the rate-adjusted slice.
// Keep air out of the low end and free room quickly after the first crack.
export const shapes:Partial<Record<Cut,{attack:number;hold:number;highpass?:number}>>={
  air:{attack:.012,hold:.74,highpass:460},
  sweep:{attack:.004,hold:.47,highpass:760},
  bite:{attack:.0009,hold:.22,highpass:1050},
  rim:{attack:.0013,hold:.32},
  body:{attack:.001,hold:.2},
  weight:{attack:.0015,hold:.17},
  shard:{attack:.002,hold:.32,highpass:1200},
  rubble:{attack:.004,hold:.18},
  glint:{attack:.006,hold:.44},
  cross:{attack:.0008,hold:.28,highpass:1550},
  brace:{attack:.001,hold:.3},
  recoil:{attack:.0015,hold:.16,highpass:970},
  frost:{attack:.002,hold:.36},
  pierce:{attack:.001,hold:.23},
}

// One swing may contact several enemies. Gate a whole event, leaving its
// internal layers intact. The two ghosts have separate onsets and positions.
export function channel(e:Event){
  if(e.kind==='splash'||e.kind==='drop'&&e.foe!=='astron')return null
  if(e.kind==='hit'){
    if(e.blocked)return null // the same strike already emitted a block
    if(e.weaponSkill&&!e.ghost&&(e.pulses??1)>1&&(e.pulse??0)+1===e.pulses)return 'lastContact'
    return e.ghost?'echoHit':e.art?'contact':'hit'
  }
  if(e.kind==='quake')return e.value===3?'quake3':'quake2'
  return e.kind
}

// Emit the dry crack on the impact tick. The second, lower impulse arrives
// inside hit-stop. Only the finishing cut gets a delayed, ringing release.
function contact(e:Event,play:Layer,combo:number,force:number,held:number){
  const finish=e.art==='verdict',heavy=finish||e.art==='smash'
  const strength=finish?1:heavy?.48+.52*held:force
  const rate=heavy?1.16-.28*strength:e.art==='rush'?1.43:[1.31,1.13,.99][combo]
  play('bite',.29+.13*strength,rate)
  play('body',.33+.19*strength,1.34-.48*strength,.005,3900)
  if(heavy){
    play('weight',.12+.23*strength,.98-.25*strength,finish?.082:.026,680)
    if(finish)play('steel',.32,.87,.145,5600)
  }else if(e.art==='rush'){
    play('shard',.28,1.32,.041)
  }else if(combo===2){
    play('thump',.21,1.03,.029,720)
  }
}

// The contact palette uses the same dry onsets as the timing cues. Early
// pulses stay light, reserving the low-frequency accent for the final blow.
function weaponContact(e:Event,play:Layer,force:number){
  const last=(e.pulse??0)+1>=(e.pulses??1)
  const accent=last&&(e.combo===2||e.chained||e.technique===3)
  const power=(.64+.36*force)*(last?1:.48)
  switch(e.weapon){
    case 'twins':
      play('edge',.30*power,e.combo===1?1.6:1.36)
      play('pierce',.28*power,1.46,.008,5600)
      break
    case 'greatsword':
      play('bite',.32*power,.94)
      play('body',.48*power,.81,.006,3300)
      if(last)play('weight',.27*power,accent?.72:.84,.021,850)
      break
    case 'spear':
      play('pierce',.42*power,1.15,.001,6100)
      play('steel',.22*power,1.47,.014,5300)
      break
    case 'staff':
      play('frost',.34*power,1.02+.22*force)
      play('body',.29*power,.86,.019,2100)
      break
    default:
      play('bite',.33*power,1.30-.27*force)
      play('body',.4*power,1.2-.31*force,.007,3900)
  }
  if(accent&&e.weapon!=='greatsword')play('thump',.22*power,.93,.032,880)
}

export function mixEvent(e:Event,play:Layer){
  const combo=e.combo===2?2:e.combo===1?1:0
  const force=Math.max(0,Math.min(1,e.force??(e.value>=40?.8:.36)))
  const held=Math.max(0,Math.min(1,e.held??0))
  if(e.art&&(e.kind==='blade'||e.kind==='riposte')){
    // A missed third swing or riposte must never get the old simulated impact.
    play('sweep',.17+.065*force,e.art==='rush'?1.51:e.art==='verdict'?.78:1.24-.35*force)
    return
  }
  switch(e.kind){
    case 'land':
      // A low, short body impact below the weapon sounds. No blade transient.
      play('thump',.14+.14*force,1.08-.28*force,0,880)
      play('body',.09+.1*force,1.22-.29*force,.018,1700)
      return
    case 'windup':{
      // The air slice peaks 94 ms in. Lead the quick combo's 5/7/11
      // frame contacts by roughly one frame, including on the slower cut.
      const rates={quick:[1.45,.99,.6][combo],rush:1.15,verdict:.84,charge:.57,smash:.76-.09*held}
      play('air',e.art==='charge'?.2:.29,e.art==='rush'&&e.empowered?1.51:rates[e.art??'quick'])
      break
    }
    case 'blade':
      play('blade',.4+.19*force,[1.27,1.04,.82][combo])
      if(combo>0)play('edge',combo===1?.16:.23,combo===1?1.25:.92,.018)
      if(combo===2)play('thump',.18,.93,.033,480)
      break
    case 'blue':
    case 'twin':{
      const twin=e.kind==='twin',delay=twin?.064:.022
      play('blade',(twin?.17:.25)+force*.1,(twin?1.75:1.5)-combo*.11,delay,10600)
      play('shift',twin?.14:.22,twin?.88:.75,delay+.013,8100)
      break
    }
    case 'hit':
      if(e.blocked)break
      if(e.weapon&&!e.ghost&&(!e.art||e.art==='quick')){weaponContact(e,play,force);break}
      if(e.art&&!e.ghost){contact(e,play,combo,force,held);break}
      play('impact',(.28+.3*force)*(e.ghost?.65:1),1.39-.6*force,e.ghost?.027:0)
      break
    case 'block':
    case 'shelter':
      if(e.art){
        play('rim',.52,1.04-.23*held)
        if(e.art==='smash')play('thump',.1+.18*held,.89-.13*held,.009,410)
        play('shard',.34,.82,.064)
        break
      }
      play('shield',.52,.82,0,5800)
      break
    case 'charged':
      play('glint',.56,.69)
      play('bite',.24,1.63,.078)
      break
    case 'evade':
      play('sweep',.32,1.55,0,0,e.origin?.x)
      play('shift',.43,.51,.04,6200)
      break
    case 'intercept':
      // Both blades lock within 80 ms. Leave the rest of the 108 ms
      // contact freeze empty, then a short metal rebound on release.
      play('cross',.59,1.17)
      play('brace',.5,.91,.005,660)
      play('recoil',.39,.94,.109)
      if(e.brokeArmor)play('shard',.32,1.41,.158)
      break
    case 'flashcut':{
      // A cold onset on approach, a narrow cut at contact, then the air
      // trailing past the target. Pan each layer from its own world point.
      const x=e.contact?.x??e.x
      const travel=Math.sin(e.angle)*1.9
      play('frost',.47,.76,0,11200,e.origin?.x??x-travel)
      if(e.blocked){
        play('rim',.54,1.06,.013)
        if(!e.brokeArmor)play('shard',.33,.87,.077)
      }else{
        play('bite',.33,1.62,.01)
        play('pierce',.44,1.24,.021,4600)
        play('sweep',.28,1.21,.054,0,x+travel)
      }
      if(e.brokeArmor)play('shard',.32,1.51,.124)
      break
    }
    case 'rupture':
      // A sharp fracture followed by two uneven fragments, leaving the
      // first 24 ms to the physical hit that caused the break.
      play('shard',.52,1.49,.024)
      play('bite',.36,.77,.089)
      play('steel',.29,1.12,.159,6900)
      break
    case 'wall':
      play('weight',.51,.79,0,1550)
      play('rubble',.35,1.16,.065,3100)
      play('rubble',.17,.83,.171,1750)
      break
    case 'counter':
      play('steel',.54,1.21)
      play('shield',.35,1.44,.02)
      play('thump',.33,.95,.044,690)
      break
    case 'shatter':play('steel',.53,.79);play('shield',.29,.72,.074);break
    case 'cleave':play('blade',.56,.73);play('steel',.45,.93,.045);break
    case 'riposte':play('blade',.51,.81);play('steel',.47,1.14,.015);break
    case 'damage':play('impact',.68,.76);break
    case 'dash':play('blade',.31,.71,0,5300);break
    case 'arrival':
      // A distant footfall, armour settling, then the hammer grounding.
      play('hammer',.55,.68,0,560)
      play('steel',.31,.72,.16,5100)
      play('thump',.57,.79,.36)
      break
    case 'quake':{
      const final=e.value===3
      play('hammer',.7,final?.6:.79)
      play('shield',.39,final?.98:.7,.077)
      if(final){
        play('edge',.31,1.21,.142)
        play('thump',.52,.76,.225,820)
      }
      break
    }
    case 'drop':
      // Land the collapse before the transition into the results screen.
      if(e.foe==='astron'){
        play('steel',.48,.67,.05,5400)
        play('hammer',.65,.65,.175,1150)
        play('impact',.36,.71,.43,430)
      }
      break
    case 'cast':
    case 'stomp':
      if(e.foe==='astron')play('hammer',.69,.8)
      else if(e.foe==='oracle')play('shift',.61,.54)
      else if(e.foe==='hound')play('impact',.36,1.61)
      else play('blade',.41,e.foe==='lancer'?1.39:.82)
      break
    case 'arrow':play('blade',.24,2.11);break
    case 'echo':play('shift',.68,.84);break
    case 'slow':play('shield',.19,.64);play('shift',.29,.62,.108,6400);break
    case 'rewind':
      play('shift',.56,.76,0,8800,e.origin?.x)
      play('blade',.44,1.47,.084)
      break
    case 'detonate':play('hammer',.57,.95);play('edge',.26,.77,.062);break
    case 'swap':
      play('blade',.47,1.34,0,0,e.origin?.x)
      play('shift',.7,.95,.059)
      break
    case 'pincer':
    case 'sync':
    case 'execute':
      play('steel',.57,e.kind==='sync'?1.27:1)
      if(e.kind!=='sync')play('hammer',e.kind==='execute'?.68:.45,e.kind==='execute'?.82:1.29,.072)
      play('shift',.35,.93,.063,9100,e.partner?.x)
      break
    case 'break':play('impact',.46,1.45);break
    case 'chest':case 'solved':case 'potion':
      play('steel',.3,1.69);play('shift',.44,1.04,.085);break
    case 'rebirth':play('shift',.59,.7,.06);break
  }
}
