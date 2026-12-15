import {Batch, gold, gilt, ink, slate, silver, tau, EMISSIVE, GLOW} from './batch'
import {HUB_STATIONS} from '../game/constants.js'
import {mulberry32} from '../game/rng.js'

// Static hub scenery (the Starfall Sanctuary), built once into a Batch by buildCitadel();
// animateCitadel() adds the moving parts each frame. Station positions come from HUB_STATIONS.
export function lantern(batch: Batch, x: number, y: number, z: number, color: string) {
  batch.add('bevel', ink, x, y + .75, z, .48, 1.5, .48)
  batch.add('bevel', gold, x, y + 1.6, z, .8, .38, .8)
  batch.add('gem', color, x, y + 2.4, z, .53, 1, .53, 0, 0, 0, EMISSIVE)
  batch.add('tip', gold, x, y + 3.57, z, .83, 1, .83)
  batch.glow(color, x, y + 2.5, z, 5)
}

function spire(batch: Batch, height: number, accent: string) {
  batch.add('bevel', slate, 0, height * .47, 0, 1.22, height * .94, 1.22)
  for (const y of [.12, .81, .94]) batch.add('drum', gold, 0, height * y, 0, 1.3, .41, 1.3)
  batch.add('tip', ink, 0, height + 1.4, 0, 1.46, 3.8, 1.46)
  batch.add('gem', accent, 0, height + 3.4, 0, .44, 1.3, .44, 0, 0, 0, EMISSIVE)
  for (let j = 0; j < 4; j++) batch.joint(0, 0, 0, j * tau / 4, 1, () => {
    batch.add('gem', accent, 0, height * .63, 1, .22, height * .2, .23, 0, 0, 0, EMISSIVE)
  })
}

function stairs(batch: Batch, width: number, radius: number) {
  batch.add('drum', ink, 0, .45, 0, radius, .9, radius)
  batch.add('drum', gold, 0, .94, 0, radius, .13, radius)
  batch.add('drum', slate, 0, 1.08, 0, radius - .17, .18, radius - .17)
  for (let i = 0; i < 4; i++) {
    batch.add('box', slate, 0, .54 - i * .133, radius - .35 + i * .72, width, 1.1 - i * .27, .9)
    batch.add('box', gold, 0, 1.06 - i * .27, radius + .1 + i * .72, width, .08, .06)
  }
}

function arch(batch: Batch, color: string) {
  for (const sign of [-1, 1]) {
    batch.joint(sign * 8.4, 1, -1, 0, 1, () => spire(batch, 10.6, color))
    batch.joint(sign * 10.3, .2, 2.3, 0, .69, () => spire(batch, 9, color))
    lantern(batch, sign * 6.8, .6, 4.8, gilt)
  }
  for (const [radius, z] of [[7.7, -.1], [6.65, .2], [6.25, .23]]) batch.ring(gold, 0, 8, z, radius, false, false, 0)
  for (let j = 0; j < 32; j++) {
    batch.joint(0, 8, 0, 0, 1, () => {
      batch.add('box', j % 2 ? ink : slate, 0, 7.25, 0, 1.36, 1.34, 1.6)
      batch.add('gem', j % 4 ? gold : gilt, 0, 7.25, 1, .38, j % 4 ? .51 : 1.48, .31)
      if (j % 4 === 0) {
        batch.add('tip', gold, 0, 9, 0, .63, 3.7, .63)
        batch.add('gem', color, 0, 7.34, 1.27, .2, .57, .24, 0, 0, 0, EMISSIVE)
      }
    }, 0, j * tau / 32)
  }
}

function forge(batch: Batch) {
  const flame = '#ff7731'
  batch.add('bevel', ink, 0, 5, -2, 5.4, 8, 4.4)
  for (let i = 0; i < 6; i++) batch.add('drum', i % 2 ? gold : slate, 0, 2.4 + i * 1.44, -2, 5.5 - i * .29, .36, 4.54 - i * .25)
  for (const sign of [-1, 1]) {
    batch.add('bevel', slate, sign * 3, 10 + sign, -2, 1.56, 6, 1.56)
    batch.add('drum', gold, sign * 3, 13 + sign, -2, 1.63, .6, 1.63)
    batch.add('drum', flame, sign * 3, 13.36 + sign, -2, 1.17, .2, 1.17, 0, 0, 0, EMISSIVE)
    batch.add('box', slate, sign * 2.55, 3.5, 2, 1.5, 5.8, 2.6)
    batch.add('box', gold, sign * 2.55, 6, 2, 1.75, .5, 2.8)
  }
  batch.add('box', ink, 0, 4, 2.6, 4.1, 5, 1)
  batch.add('box', flame, 0, 3.6, 3.22, 3.8, 3.4, .15, 0, 0, 0, EMISSIVE)
  for (let i = -2; i <= 2; i++) batch.add('box', ink, i * .74, 4, 3.34, .21, 3.6, .22)
  batch.add('box', ink, -2, 2, 5, 2.5, 1.9, 1.5)
  batch.add('box', silver, -2, 3.18, 5, 3.6, .78, 1.8)
  batch.add('tip', silver, .34, 3.2, 5, .53, 1.51, .62, 0, 0, -1.57)
  batch.glow(flame, 0, 3.7, 3.6, 14)
}

function academy(batch: Batch) {
  const violet = '#cf81ff'
  for (let i = 0; i < 5; i++) batch.joint(0, 0, 0, (i - 2) * .72, 1, () => {
    batch.joint(0, 1, -5, 0, .91, () => spire(batch, 13 - Math.abs(i - 2) * 3, violet))
  })
  batch.add('bevel', silver, 0, 2, 1, 3.4, 2, 3.4)
  batch.add('bevel', gold, 0, 3.4, 1, 2.7, 1, 2.7)
  batch.ring(violet, 0, 4, 1, 2.18, true)
  batch.glow(violet, 0, 6, 2, 16)
}

export function coffer(batch: Batch, x: number, y: number, z: number, color: string) {
  batch.add('box', '#703838', x, y + .8, z, 3.7, 1.6, 2.3)
  batch.add('drum', color, x, y + 1.62, z, 1.12, 3.64, 1.12, 0, 0, 1.57)
  for (const sign of [-1, 1]) batch.add('box', gold, x + sign * 1.46, y + 1.13, z, .27, 2.32, 2.43)
  batch.add('box', gold, x, y + 1.46, z + 1.15, 3.84, .26, .25)
  batch.add('gem', gilt, x, y + 1.48, z + 1.34, .51, .66, .22, 0, 0, 0, EMISSIVE)
}

function booth(batch: Batch, shop: boolean) {
  const hue = shop ? '#95234c' : '#166663'
  for (const sign of [-1, 1]) {
    batch.add('box', '#5f3634', sign * 4.64, 5, 0, .61, 9, .65)
    batch.add('gem', gold, sign * 4.64, 10, 0, .57, 1.6, .57)
    lantern(batch, sign * 5.13, 1, 2.8, shop ? '#ffc471' : '#66ffc7')
  }
  for (let i = -4; i <= 4; i++) {
    const stripe = i % 2 && shop ? '#ffd387' : hue
    for (const sign of [-1, 1]) batch.add('box', stripe, i * 1.24, 8.62 + Math.abs(i) * .12, sign * 1.66, 1.25, .38, 4.35, sign * .63)
    batch.add('gem', stripe, i * 1.24, 6.93 + Math.abs(i) * .12, 3.43, .84, 1.43, .24, 0, 0, .01)
    batch.add('box', gold, i * 1.24, 7.25 + Math.abs(i) * .12, 3.54, 1.28, .2, .23)
  }
  batch.add('box', gold, 0, 10.36, 0, 12, .32, .48)
  if (shop) {
    batch.add('box', '#6c3535', 0, 2.1, 1.55, 9, 2.4, 2.64)
    batch.add('box', gold, 0, 3.4, 1.55, 9.6, .25, 2.9)
    coffer(batch, -2, 3.5, 1.3, hue)
    for (let i = 0; i < 4; i++) batch.add('drum', gilt, 1 + i * .8, 3.7, 2, .53, .68 + i % 3 * .69, .53)
  } else {
    batch.add('box', gold, 0, 4.5, 0, 9, 5.9, .7)
    batch.add('box', '#522f2f', 0, 4.5, .33, 8.6, 5.4, .35)
    for (let i = -1; i < 2; i++) {
      batch.add('box', '#ffe2a1', i * 2.6, 4.6, .64, 2.1, 3.3, .09, 0, 0, i * .18)
      batch.add('gem', '#ab3930', i * 2.6, 4, .78, .48, .63, .08)
    }
  }
}

export function buildCitadel(batch: Batch) {
  const rand = mulberry32(121)
  batch.joint(50, 0, 52, 0, 1, () => {
    batch.add('disk', ink, 0, -2, 0, 42.9, 3.9, 42.9)
    for (const y of [-.39, -3.4]) batch.add('disk', gold, 0, y, 0, 43, .32, 43)
    for (let i = 0; i < 48; i++) batch.joint(0, 0, 0, i * tau / 48, 1, () => {
      batch.add('rock', slate, 0, -6, 39, 4.2, 3.4, 4.9)
      batch.add('tip', i % 3 ? ink : slate, 0, -14, 36, 5.5, 9 + rand() * 15, 6, Math.PI)
      batch.add('box', slate, 0, .36, 42, 5.3, 1.1, 1.44)
      batch.add('box', gold, 0, .96, 42, 5.3, .14, 1.43)
      if (i % 2 === 0) lantern(batch, 0, .5, 41.9, '#fbb976')
      if (i >= 15 && i <= 33 && i % 3 === 0 && i !== 24) {
        batch.joint(0, 0, 41, 0, 1, () => spire(batch, 8 + rand() * 6, '#99ddff'))
        for (const sign of [-1, 1]) {
          batch.add('box', gold, sign * 2.1, 8, 41, 4.1, .22, .24)
          batch.add('box', '#483183', sign * 2.3, 5.57, 41, 2.64, 4.9, .14)
          batch.add('gem', gold, sign * 2.3, 5.99, 40.88, .64, 1.54, .19)
        }
      }
    })
  })
  for (const station of HUB_STATIONS) {
    const {id, x, y} = station
    batch.shade(x, y, 21)
    batch.joint(x, 0, y, id === 'portal' ? 0 : x < 50 ? .37 : -.37, 1, () => {
      if (id === 'portal') {
        stairs(batch, 12, 10)
        arch(batch, station.color)
      } else {
        stairs(batch, 6.4, 6.8)
        if (id === 'blacksmith') forge(batch)
        else if (id === 'trainer') academy(batch)
        else booth(batch, id === 'merchant')
      }
    })
  }
}

export function portal(batch: Batch, x: number, z: number, time: number, color: string, small = false) {
  batch.joint(x, 0, z, 0, small ? .73 : 1, () => {
    if (small) arch(batch, color)
    batch.add('disk', '#150f44', 0, 8, 0, 6.42, .38, 6.42, 1.57, 0, 0, EMISSIVE)
    for (let i = 0; i < 4; i++) batch.ring([color, '#467cff', '#b79aff', color][i], 0, 8, .34 + i * .07, 6.36 - i * .32, true, i !== 0, 0)
    for (let i = 0; i < 66; i++) {
      const angle = i * 2.4 + time * (.34 + i % 3 * .25), radius = 1 + (i % 22) * .235
      batch.add('gem', i % 3 ? color : gilt, radius * Math.cos(angle), 8 + radius * Math.sin(angle), .68, .065, .11 + i % 4 * .11, .12, 0, 0, angle, EMISSIVE)
    }
    batch.add('plane', '#5ab7ff', 0, 8, .8, 24, 24, 1, 0, 0, 0, GLOW)
    batch.add('gem', gilt, 0, 8, 1, .48, 2.51, .5, 0, time, 0, EMISSIVE)
    batch.add('gem', gilt, 0, 8, 1, 1.66, .26, .3, 0, 0, 0, EMISSIVE)
    batch.add('plane', color, 0, 8, 1.15, 9, 9, 1, 0, 0, 0, GLOW)
    batch.add('plane', color, 0, 1.27, 4, 19, 10, 1, -Math.PI / 2, 0, 0, GLOW)
  })
}

export function animateCitadel(batch: Batch, time: number) {
  portal(batch, 50, 26, time, '#6ae8ff')
  batch.joint(75.7, 8 + .54 * Math.sin(time * 2), 47, time, 1, () => {
    batch.add('gem', '#8748ff', 0, 0, 0, 2.28, 4.47, 2.28)
    batch.add('gem', '#efcbff', 0, 0, 0, 1.75, 4.57, 1.75, 0, .76, 0, EMISSIVE)
    batch.ring(gilt, 0, 0, 0, 3.42, true, false, .82)
    batch.ring('#cc80ff', 0, 0, 0, 3.9, true, false, 2.21)
  })
  for (const sign of [-1, 1]) for (let i = 0; i < 15; i++) {
    const life = (i / 15 + time * .43) % 1
    const x = 24 + 2.80 * sign - .72 + Math.sin(i * 9) * .62
    const z = 46 - sign * 1.08 - 1.86 + Math.cos(i * 9) * .62
    batch.add('gem', i % 2 ? '#ff9737' : '#ffdd71', x + life, 13.35 + sign + life * 4, z, .13 * (1 - life), .37 * (1 - life), .18 * (1 - life), 0, 0, 0, EMISSIVE)
    if (!i) batch.glow('#ff8435', x, 13.54 + sign, z, 6)
  }
  for (let i = 0; i < 28; i++) {
    const progress = (i / 28 + time * .66) % 1
    batch.add('gem', i % 2 ? '#ffb04e' : '#ff5737', 25.3 + Math.sin(i * 14) * 1.72, 3.5 + progress * 3, 49, .53 - progress * .42, 1.38 - progress, .47, 0, 0, 0, EMISSIVE)
  }
}
