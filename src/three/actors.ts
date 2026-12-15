import {Batch, ink, gold, gilt, silver, slate, tau, EMISSIVE, SOLID} from './batch'
import {getGearLook} from '../game/items.js'
import type {Actor, Simulation} from './state'

// Hero and enemy models, rebuilt every frame from engine state (see Batch.joint for how the
// numbers below work). knight() covers the hero, bosses and humanoid enemies; beast() covers
// crawlers, hounds, bombers, nests and turrets. Animation reads engine timers directly:
// stridePhase for walking, actionTimer/attackAnim for swings, windupTimer/chargeRatio for wind-ups.
const cyan = '#67faff'
const sides = [-1, 1]

function knight(batch: Batch, actor: Actor, hero: boolean, guard: boolean, time: number, clothHue = '', bladeHue = cyan) {
  const boss = actor.kind === 'boss', wing = boss && actor.phase > 1
  const bright = actor.hitFlash > 0, moving = actor.animState === 'move'
  const stride = moving ? Math.sin(actor.stridePhase) : 0
  const action = hero ? actor.actionTimer / actor.actionDuration : actor.attackAnim / actor.attackDuration
  const swing = action > 0 ? Math.sin(Math.min(action, 1) * Math.PI) : 0
  const prep = (actor.chargeRatio || 0) || (actor.windupTimer > 0 ? 1 - actor.windupTimer / actor.windupDuration : 0)
  const key = hero ? cyan : actor.frozenTimer > 0 ? '#87e5ff' : actor.color
  const armor = bright ? '#ffd9dd' : hero ? '#393075' : boss ? '#492947' : slate
  const edge = bright ? '#ffffff' : hero ? '#ada5ef' : boss ? gold : key
  const trim = hero || boss ? gold : silver
  const lean = actor.dashTimer > 0 ? .76 : actor.stunTimer > 0 || actor.brokenTimer > 0 ? .49 : .08
  const breathe = Math.sin(time * 2.9) * .074
  const side = hero && actor.comboStep === 1 ? -1 : 1
  for (const sign of sides) {
    batch.joint(.71 * sign, 2.71, 0, 0, 1, () => {
      batch.add('box', ink, 0, -.65, 0, .91, 1.68, 1.03)
      batch.joint(0, -1.35, 0, 0, 1, () => {
        batch.add('bevel', armor, 0, -.57, 0, .66, 1.43, .73)
        batch.add('bevel', edge, 0, -.09, 0, .65, .44, .71)
        batch.add('gem', trim, 0, -.26, .62, .38, .76, .25)
        batch.add('box', ink, 0, -1.03, .28, 1.13, .63, 1.84)
      }, Math.max(0, .9 * stride * sign))
    }, .76 * stride * sign)
  }
  batch.joint(0, 2.75 + breathe + Math.abs(stride) * .14, 0, side * (swing * 1.59 - prep * .54), 1, () => {
    if (hero || boss) {
      // Three segments per cape strip. The tips lag the shoulders when running.
      for (let i = -2; i <= 2; i++) {
        const wave = (segment: number) => Math.sin(time * 4 + i * .47 - segment * .73) * .13 + (moving ? .38 : .1)
        const cloth = hero ? clothHue || (i % 2 ? '#5432ac' : '#7243bf') : '#7e163d'
        const drape = (segment: number) => {
          batch.joint(0, segment ? -1.34 : 0, 0, 0, 1, () => {
            batch.add('box', cloth, 0, -.72, 0, .81 + segment * .14, 1.53, .18)
            if (segment < 2) drape(segment + 1)
            else batch.add('gem', trim, 0, -1.23, 0, .58, .89, .18)
          }, wave(segment), i * .05)
        }
        batch.joint(i * .58, 2.86, -1.1, i * -.13, 1, () => drape(0), .22, i * .07)
      }
    }
    batch.add('bevel', ink, 0, .75, 0, 1.55, 2.19, 1.04)
    batch.add('drum', trim, 0, .37, 0, 1.44, .32, 1.06)
    batch.add('gem', armor, 0, 1.84, 0, 2.01, 2.05, 1.44)
    batch.add('gem', edge, 0, 1.91, .56, 1.86, 1.47, .94)
    batch.add('gem', ink, 0, 1.85, .89, 1.51, 1.36, .74)
    batch.add('gem', key, 0, 2.12, 1.53, .36, .77, .24, 0, 0, 0, EMISSIVE)
    batch.glow(key, 0, 2.12, 1.66, 2.46)
    for (const sign of sides) {
      if (wing || actor.bossId === 'flagship') {
        batch.joint(sign * 1.42, 2.58, -1, sign * (.33 + .23 * Math.sin(time * 3.2)), wing ? 1 : .62, () => {
          for (let i = 0; i < 5; i++) {
            batch.add('gem', i % 2 ? armor : key, sign * (2 + i * .43), i * .9 - 1, -i * .19, 3 + i * .42, .65, .49, 0, 0, sign * (i * .17 - .46), i % 2 ? SOLID : EMISSIVE)
          }
        })
      }
      batch.joint(sign * 1.74, 2.38, 0, sign === 1 ? -swing * 1.76 : 0, 1, () => {
        batch.add('bevel', armor, 0, -.88, 0, .63, 1.89, .63)
        batch.add('gem', trim, 0, .12, 0, 1.19, .92, 1.32)
        batch.add('gem', armor, 0, .36, 0, 1.18, .86, 1.31)
        batch.add('gem', edge, sign * .51, .68, .34, .51, .94, .62, 0, 0, -sign * .54)
        batch.joint(0, -1.52, 0, 0, 1, () => {
          batch.add('drum', trim, 0, -.28, 0, .71, .52, .66)
          batch.add('rock', ink, 0, -.95, 0, .72, .83, .71)
          if (sign === 1) {
            batch.joint(0, -1.03, 0, .25, 1, () => {
              batch.add('drum', ink, 0, 0, 0, .2, 2.83, .21)
              batch.add('gem', trim, 0, 1.26, 0, 1.43, .32, .43)
              batch.add('gem', key, 0, 1.34, .32, .34, .54, .27, 0, 0, 0, EMISSIVE)
              if (actor.bossId === 'forgelord') {
                batch.add('box', armor, 0, 3.9, 0, 2.4, 3.1, 2.4)
                for (const y of [2.62, 4.22, 5.15]) batch.add('box', key, 0, y, 0, 2.58, .24, 2.58, 0, 0, 0, EMISSIVE)
              } else if (actor.kind === 'archer' || actor.kind === 'sniper' || actor.bossId === 'arbiter') {
                batch.add('gem', key, 0, 4.5, 0, 1.14, 2.18, .67, 0, time, 0, EMISSIVE)
                batch.ring(trim, 0, 4.5, 0, 1.62, false, false, 0)
              } else {
                batch.add('gem', edge, 0, 3.49, 0, .64, 3.13, .32)
                batch.add('gem', hero ? bladeHue : key, 0, 3.87, .17, .29, 2.83, .27, 0, 0, 0, EMISSIVE)
              }
            }, guard ? 0 : hero ? 1.21 - swing * .98 - prep * 2 : 1.09 - prep * 1.9 + swing * .9, guard ? 1.15 : hero ? -1.37 : -.31)
          } else if (guard || actor.kind === 'guardian') {
            batch.add('gem', trim, 0, -.76, .81, 1.83, 2.48, .51)
            batch.add('gem', ink, 0, -.76, 1, 1.63, 2.17, .55)
            batch.add('gem', key, 0, -.76, 1.42, .59, 1.44, .29, 0, 0, 0, EMISSIVE)
          }
        }, guard ? -.85 : -.46)
      }, sign === 1 ? stride * -.34 - swing * 1.32 - prep * 1.76 : guard ? -1.24 : stride * .54 - .11, sign * .28)
    }
    batch.joint(0, 3.93, 0, -swing * side, 1, () => {
      batch.add('rock', armor, 0, .18, 0, 1.58, 1.53, 1.48)
      batch.add('bevel', ink, 0, -.28, .55, 1.33, 1.36, 1.04)
      for (const sign of sides) {
        batch.add('gem', trim, sign * .92, .42, 1, .34, 1.37, .42, 0, 0, -sign * .47)
        batch.add('gem', key, sign * .52, -.11, 1.53, .65, .16, .22, 0, 0, sign * .18, EMISSIVE)
        batch.add('tip', trim, sign * 1.41, 1.02, 0, .43, boss ? 3.43 : 2.28, .52, 0, 0, -sign * .65)
      }
      batch.add('gem', trim, 0, .82, 1.19, .51, 1.09, .5)
      batch.add('gem', key, 0, .87, 1.57, .23, .55, .2, 0, 0, 0, EMISSIVE)
      if (hero) for (let i = 0; i < 4; i++) batch.add('gem', i % 2 ? '#b580ff' : '#763edf', .16 * Math.sin(time * 4 + i), 1.74 - i * .26, -i * .81, .37, .81, 1.16, .45)
      if (actor.bossId === 'devourer') for (let i = -2; i <= 2; i++) batch.add('tip', gilt, i * .39, -.85, 1.46, .24, .92, .24, Math.PI)
    }, -lean * .58)
  }, lean + swing * .16 - prep * .16)
}

function beast(batch: Batch, mob: Actor, time: number) {
  const hue = mob.frozenTimer > 0 ? '#a6f7ff' : mob.color
  const shell = mob.hitFlash > 0 ? '#fff9d7' : '#352240'
  const step = mob.animState === 'move' ? Math.sin(mob.stridePhase) : 0
  const charge = mob.windupTimer > 0, lunge = mob.attackAnim > 0 ? 1.3 * Math.sin(mob.attackAnim / mob.attackDuration * Math.PI) : 0
  const nest = mob.kind === 'spore_nest', turret = mob.kind === 'turret', hound = ['hound', 'charger'].includes(mob.kind)
  if (turret || nest) {
    batch.add('bevel', shell, 0, 1, 0, 3.33, 2, 3.33)
    for (let i = 0; i < 7; i++) batch.joint(0, 1, 0, i * tau / 7, 1, () => {
      batch.add('gem', i % 2 ? hue : slate, 0, 1.47, 2.36, .84, 2.86, 1, .43)
    })
    batch.add('rock', hue, 0, 3.78, 0, 1.61, 1.98, 1.61, 0, time, 0, EMISSIVE)
    if (turret) batch.add('drum', ink, 0, 4, 1.7, .95, 4.1, .94, 1.57)
    batch.glow(hue, 0, 4, 0, 9)
    return
  }
  const crawler = mob.kind === 'crawler', bomb = mob.kind === 'bomber'
  const pairs = crawler ? 3 : hound ? 2 : 1
  const y = (hound ? 2.71 : crawler ? 1.88 : 3.3) + .23 * Math.abs(step) - (charge ? .75 : 0)
  for (const sign of sides) for (let j = 0; j < pairs; j++) {
    const z = (j - (pairs - 1) * .5) * (crawler ? 1.45 : 3.3)
    const lift = step * (j % 2 ? 1 : -1) * sign
    batch.joint(sign * 1.1, y - .5, z, 0, 1, () => {
      batch.add('gem', shell, sign * .71, 0, 0, 1.51, .62, .69, 0, 0, sign * .54)
      batch.add('tip', hue, sign * 1.47, -.54, 0, .51, 2.56, .52, Math.PI, 0, sign * .41)
    }, lift * .73)
  }
  batch.joint(0, y, lunge, 0, 1, () => {
    batch.add('rock', shell, 0, 0, 0, 2.01, bomb ? 2.4 : 1.43, hound ? 3.44 : 2.46)
    for (let i = -1; i <= 1; i++) batch.add('gem', hue, 0, 1, i * 1.02, 1.34, 1.37, .86, -.6)
    batch.add('rock', shell, 0, .36, hound ? 2.53 : 1.45, 1.6, 1.4, 1.75)
    for (const sign of sides) {
      batch.add('gem', charge ? gilt : hue, sign * .71, .51, hound ? 3.91 : 2.89, .51, .3, .32, 0, 0, sign * .39, EMISSIVE)
      batch.add('tip', mob.kind === 'charger' ? gold : hue, sign * 1.2, 1.52, hound ? 2.57 : 1.26, .51, mob.kind === 'charger' ? 3.8 : 1.9, .64, .66, 0, -sign * .32)
    }
    if (bomb) batch.glow('#ff6156', 0, 2.7, 0, 8 + Math.sin(time * 8) * 2)
  })
}

export function actors(batch: Batch, sim: Simulation, time: number) {
  const hero = sim.hero, guard = sim.duel.guard > 0
  for (const mob of sim.mobs) {
    if (!mob.alive) continue
    const boss = mob.kind === 'boss', soldier = ['boss', 'guardian', 'warden', 'archer', 'sniper'].includes(mob.kind)
    const facing = Math.atan2(hero.x - mob.x, hero.y - mob.y)
    batch.shade(mob.x, mob.y, mob.radius * 3.1)
    if (mob.id === sim.targetId || mob.windupTimer > 0) batch.ring(mob.windupTimer > 0 ? '#ff694d' : gilt, mob.x, .2, mob.y, mob.radius, true, true)
    batch.joint(mob.x, 0, mob.y, facing, mob.radius / (soldier ? 3.86 : 4), () => {
      if (soldier) knight(batch, mob, false, mob.guardActive, time)
      else beast(batch, mob, time)
      if (mob.wardShield > 0 || mob.frozenTimer > 0) batch.ring(cyan, 0, 2.3, 0, 4.2, true)
      if (boss && mob.phase > 1) batch.glow(mob.color, 0, 5, -2, 19)
    })
  }
  const walking = Math.hypot(hero.vx, hero.vy) > .1
  const yaw = walking && hero.actionTimer <= 0 ? Math.atan2(hero.vx, hero.vy) :
    sim.scene === 'hub' && !walking ? -.29 : Math.PI / 2 - hero.aimAngle
  const gear = getGearLook(sim.equipment)
  const blade: Record<string, string> = {rare: cyan, epic: '#de95ff', legendary: '#ffcf66', mythic: '#ff466c'}
  const bladeHue = blade[sim.equipment.weapon?.rarity] || gilt
  for (const ghost of sim.afterimages) {
    batch.glow(ghost.color, ghost.x, 3, ghost.y, 8 * ghost.life / ghost.maxLife)
    batch.add('gem', ghost.color, ghost.x, 3, ghost.y, .36 * ghost.life / ghost.maxLife, 2.57, .34, 0, 0, .48, EMISSIVE)
  }
  batch.shade(hero.x, hero.y, 10)
  batch.ring(guard ? gilt : cyan, hero.x, .24, hero.y, 3.48, true, true)
  batch.joint(hero.x, .2, hero.y, hero.whirlTimer > 0 ? time * 16 : yaw, sim.scene === 'hub' ? 1.14 : .97, () => knight(batch, hero, true, guard, time, gear.setId ? gear.color : '', bladeHue), 0, hero.isDead ? 1.47 : 0)
  if (guard || hero.shield > 0 || sim.duel.riposte > 0 || hero.chargeRatio > 0) {
    const hue = guard || sim.duel.riposte > 0 ? gilt : hero.chargeColor || cyan
    batch.ring(hue, hero.x, 3.68, hero.y, 4.61, true, false, .5 + Math.sin(time * 3) * .5)
    batch.glow(hue, hero.x, 3, hero.y, 14)
  }
}
