import {danger,dist,type Duel,type Enemy} from './combat.ts'
import {blocked} from './courts.ts'

// The same test draws the glint and accepts the input. Only a melee swing
// that is about to touch this player can be met with a cut.
export const crossingTime=.215
export function contest(g:Duel,lead=crossingTime){
  if(!g.clash||g.mode!=='fight'||g.interlude||g.hero.pose==='stagger'||
    g.hero.pose==='roll'||g.hero.pose==='guard'||g.hero.art==='verdict')return
  let first:Enemy|undefined
  for(const m of g.enemies){
    const w=m.warning
    if(!m.hp||!w||m.stun||w.type==='circle'||w.type==='arrow')continue
    if(w.time>lead||!danger(w,g.hero)||dist(m,g.hero)>m.radius+2.92||blocked(g.court,m,g.hero))continue
    if(!first||w.time<first.warning!.time)first=m
  }
  return first
}
