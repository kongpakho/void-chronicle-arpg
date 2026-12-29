import {HZ,type Duel} from './combat.ts'
import {techniqueFor} from './techniques.ts'
import {weaponIds} from './weapons.ts'

// Four icons per weapon, with the ultimate at the end of each row.
export function iconPosition(index:number,rows=5){
  return (index%4)*100/3+'% '+Math.floor(index/4)*100/(rows-1)+'%'
}

export function lessonHint(g:Duel,touch:boolean){
  const s=g.technique
  if(!s)return ''
  const x=techniqueFor(s.id,s.slot,s.rank),v=techniqueFor(s.id,3)
  return '<p><b>連招</b>'+(touch?'點':'X　')+x.name+' Lv.'+s.rank+'。'+x.detail+
    '普攻連中 '+x.threshold+' 次，於 1.2 秒內接招可強化。</p><p><b>終極技</b>'+
    (touch?'點':'V　')+v.name+'。'+v.detail+'命中或格擋蓄能，滿 100 可用。</p>'
}
export function skillDisplay(tip:(label:string,seconds:number,priority:number)=>void){
  const x=document.getElementById('technique')!,v=document.getElementById('ultimate')!
  const stamp=x.querySelector('em')!,power=v.querySelector('em')!
  const hits=x.querySelector('strong')!
  let last:NonNullable<Duel['technique']>['effect']=null
  let bound=''
  function render(g:Duel){
    const s=g.technique
    x.hidden=v.hidden=!s||g.exploring
    if(!s||x.hidden){last=null;return}
    const spec=techniqueFor(s.id,s.slot,s.rank)
    if(bound!==s.id+s.slot+s.rank){
      bound=s.id+s.slot+s.rank
      for(const button of [x,v]){
        const slot=button===v?3:s.slot
        const a=button===v?techniqueFor(s.id,3):spec
        button.style.setProperty('--rune','#'+a.color.toString(16).padStart(6,'0'))
        button.querySelector('u')!.style.backgroundPosition=iconPosition(weaponIds.indexOf(s.id)*4+slot)
        button.title=(button===v?'V　':'X　')+a.name+'　'+a.detail+(button===v?'滿 100 能量可用。':
          'Lv.'+s.rank+'　冷卻 '+a.cd+' 秒，普攻連中 '+a.threshold+' 次可接強化招。')
        button.setAttribute('aria-label',a.name)
        button.querySelector('b')!.textContent=a.name
      }
    }
    const cooldown=s.cooldown?(Math.ceil(s.cooldown*10/HZ)/10).toFixed(1):''
    if(stamp.textContent!==cooldown){
      stamp.textContent=cooldown
      x.style.setProperty('--left',String(s.cooldown/(spec.cd*HZ)))
    }
    const energy=s.energy>=100?'':String(s.energy)
    if(power.textContent!==energy){
      power.textContent=energy
      v.style.setProperty('--left',String(1-s.energy/100))
    }
    v.classList.toggle('charged-art',s.energy>=100)
    const primed=!!(s.window&&!s.cooldown&&s.combo>=spec.threshold)
    x.classList.toggle('charged-art',primed)
    const tag=s.window&&!s.cooldown?(primed?'連招':s.combo+'/'+spec.threshold):''
    if(hits.textContent!==tag)hits.textContent=tag
    if(s.effect!==last){
      last=s.effect
      if(last)tip((last.ultimate?'終極　':last.chained?'連招　':'')+last.spec.name,.88,last.ultimate?5:3)
    }
  }
  return render
}
