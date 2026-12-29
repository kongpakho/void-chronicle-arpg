import {enemy,face,type Duel,type EchoStyle,type Enemy} from './combat.ts'
import {campaignDuel} from './clash.ts'

// An ordinary, unarmoured opponent in the first court. A fresh duel keeps
// progress, gear and drops out of the drill. No simulated hits or poses.
export function sparringPractice(style:EchoStyle='shift'):Duel{
  const g=campaignDuel(0,style)
  g.sparring=true
  g.roomTitle=g.bossName='槍兵陪練'
  g.battleHint='蓄滿重擊後放開，擊飛槍兵。起身後短暫抗硬直。'
  // Stagger the pair across the screen so the grounded lancer stays
  // visible behind neither the player's cape nor the greatsword.
  const m:Enemy=enemy('lancer',.91,-.48,3.6)
  g.hero.x=-.91;g.hero.z=.48
  g.hero.yaw=face(g.hero,m)
  m.yaw=face(m,g.hero)
  m.hp=m.max=1200
  m.resolve=m.resolveMax=240
  m.broken=0
  m.power=8
  g.enemies=[m]
  g.setWeapon('greatsword')
  return g
}
