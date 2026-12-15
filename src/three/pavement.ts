import {painted, tau} from './batch'
import {mulberry32} from '../game/rng.js'

// The observatory is built from concentric courses of individually shaded basalt.
export function pavement() {
  const rand = mulberry32(43)
  const map = painted(2048, ctx => {
    ctx.translate(1024, 1024)
    const disk = (radius: number, stroke: string, width: number) => {
      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, tau)
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke()
    }
    ctx.fillStyle = '#13132c'
    ctx.fillRect(-1024, -1024, 2048, 2048)
    const rings = [0, 184, 281, 319, 420, 520, 620, 718, 745, 838, 925, 951, 1023]
    rings.slice(1).forEach((radius, i) => {
      const count = [12, 24, 32, 24, 28, 36, 40, 48, 52, 56, 64, 64][i]
      for (let j = 0; j < count; j++) {
        const start = (j + (i % 2) / 2) * tau / count, end = start + tau / count
        ctx.beginPath()
        ctx.arc(0, 0, radius - 1, start, end)
        ctx.arc(0, 0, rings[i] + 2, end, start, true)
        ctx.closePath()
        const gradient = ctx.createRadialGradient(0, 0, rings[i], 0, 0, radius)
        const lightness = ([2, 7, 10].includes(i) ? 20 : 32) + rand() * 8
        gradient.addColorStop(0, 'hsl(235,24%,' + lightness + '%)')
        gradient.addColorStop(1, 'hsl(228,26%,' + (lightness + 6) + '%)')
        ctx.fillStyle = gradient
        ctx.fill()
        ctx.lineWidth = 3
        ctx.strokeStyle = '#1c1a35'
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(0, 0, radius - 5, start, end)
        ctx.lineWidth = 2
        ctx.strokeStyle = '#8f8eac'
        ctx.stroke()
      }
    })
    for (let i = 0; i < 80000; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff0b' : '#04021516'
      ctx.fillRect(rand() * 2048 - 1024, rand() * 2048 - 1024, rand() * 6, rand() * 3)
    }
    for (const radius of [123, 187, 197, 278, 317, 325, 710, 719, 742, 922, 950, 1008]) {
      disk(radius, '#171327', 11)
      disk(radius, '#ab7647', 6)
      disk(radius + 2, '#f5d895', 2)
    }
    disk(730, '#80bbef', 3)
    for (let i = 0; i < 96; i++) {
      ctx.rotate(tau / 96)
      ctx.fillStyle = '#efd295'
      ctx.fillRect(-2, 930, 4, i % 4 ? 9 : 16)
      if (i % 2) continue
      ctx.save()
      ctx.translate(0, 297)
      ctx.rotate(Math.PI / 4)
      ctx.strokeStyle = '#fee4ac'
      ctx.lineWidth = 2
      ctx.strokeRect(-6, -6, 12, 12)
      ctx.restore()
      if (i % 3) continue
      ctx.beginPath()
      ctx.moveTo(-26, 326)
      ctx.lineTo(0, i % 6 ? 416 : 706)
      ctx.lineTo(26, 326)
      ctx.lineTo(0, 349)
      ctx.closePath()
      ctx.fillStyle = '#302c4b'
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = '#d4a35d'
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-23, 33)
      ctx.lineTo(0, i % 6 ? 171 : 266)
      ctx.lineTo(23, 33)
      ctx.fillStyle = '#d3ac73'
      ctx.fill()
      ctx.lineTo(0, 47)
      ctx.fillStyle = '#71503e'
      ctx.fill()
      ctx.fillStyle = '#ffeac4'
      ctx.fillRect(-2, 748, 4, 165)
    }
    disk(82, '#ffda87', 5)
    disk(70, '#7bc3e9', 3)
  })
  map.anisotropy = 4
  return map
}
