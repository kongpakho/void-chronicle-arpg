// Repeatable comparison, not a player win-rate estimate. No parry or dodge.
// Run with node scripts/echo-balance.mjs from a checkout with dependencies.
import {eclipsePractice,eclipseBosses} from '../src/three/echo/eclipse.ts'
import {emptyInput,dist,HZ} from '../src/three/echo/combat.ts'
import {weaponIds} from '../src/three/echo/weapons.ts'

function fight(index,id,skills,echo){
  const g=eclipsePractice(index,true,'blade'),m=g.enemies[0]
  g.setWeapon(id)
  g.setTechnique(0,1)
  for(let i=0;i<90*HZ&&g.health>0&&m.hp>0;i++){
    const d=dist(m,g.hero),move=d>1.55
    const keys={...emptyInput(),attack:d<2.45,echo:echo>0&&g.hasEcho,swap:echo===2&&g.canSkill&&d<3}
    if(move){
      keys.x=(m.x-g.hero.x)/d
      keys.z=(m.z-g.hero.z)/d
    }
    if(skills&&keys.attack&&i%12===0)
      keys.weaponSkill=keys.astral=keys.technique=keys.ultimate=true
    g.events.length=0
    g.step(keys)
  }
  return {id,boss:eclipseBosses[index].title,win:m.hp===0,seconds:+g.time.toFixed(2),
    remaining:m.hp,echoes:g.echoes,syncs:g.syncs,pincers:g.pincers}
}
for(const skills of [false,true])for(const echo of [0,1,2]){
  const plan=(skills?'J+skills':'J')+['','+E','+E+F'][echo]
  const rows=weaponIds.flatMap(id=>eclipseBosses.map((_,i)=>fight(i,id,skills,echo)))
  console.log(plan,rows.filter(r=>r.win).length+'/'+rows.length)
  if(process.argv.includes('--details'))console.table(rows)
}
