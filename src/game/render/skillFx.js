// Skills v6 phase B visuals (docs/SKILLS_V6.md section 14 B3):
// whirl, pierce, delayed meteor, parry stance / success, decoy ring, chain-lightning nodes.
// Pure drawing helpers; PixiArena.jsx decides when to call them. Every field is read
// defensively: a missing field means "draw less", never a crash.
import { clamp } from '../constants'
import { drawAdditiveGlow, drawCrescentArc, drawEllipseOutline, drawFourPointStar, drawSegmentedArc, hashNoise, parseColor } from './draw'

const TAU = Math.PI * 2

export function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v)
}

// ---------------------------------------------------------------------------
// Tiny allocation-light primitives
// ---------------------------------------------------------------------------
export function strokeLine(g, x1, y1, x2, y2, color, width, alpha) {
  if (alpha <= 0.005) return
  g.moveTo(x1, y1)
  g.lineTo(x2, y2)
  g.stroke({ color: parseColor(color), width, alpha })
}

export function strokeArc(g, cx, cy, rx, ry, a0, a1, color, width, alpha, steps = 10) {
  if (alpha <= 0.005 || rx <= 0 || ry <= 0) return
  g.moveTo(cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry)
  for (let s = 1; s <= steps; s += 1) {
    const a = a0 + ((a1 - a0) * s) / steps
    g.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)
  }
  g.stroke({ color: parseColor(color), width, alpha })
}

function fillQuad(g, x1, y1, x2, y2, x3, y3, x4, y4, color, alpha) {
  if (alpha <= 0.005) return
  g.poly([x1, y1, x2, y2, x3, y3, x4, y4]).fill({ color: parseColor(color), alpha })
}

// A pointed blade from (ix,iy) to (tx,ty): widest ~40% from the base.
function fillBlade(g, ix, iy, tx, ty, halfW, color, alpha) {
  const dx = tx - ix
  const dy = ty - iy
  const len = Math.max(0.01, Math.hypot(dx, dy))
  const nx = (-dy / len) * halfW
  const ny = (dx / len) * halfW
  const mx = ix + dx * 0.4
  const my = iy + dy * 0.4
  fillQuad(g, ix, iy, mx + nx, my + ny, tx, ty, mx - nx, my - ny, color, alpha)
}

// ---------------------------------------------------------------------------
// Fx anchors (follow the hero while a hero timer is running)
// ---------------------------------------------------------------------------
const _anchor = { x: 0, y: 0, active: true }

// Returns a shared object; use immediately. active=false means "do not draw".
export function followHeroAnchor(fx, hero, timerKey) {
  const t = hero ? hero[timerKey] : undefined
  if (isNum(t)) {
    if (t <= 0) {
      _anchor.active = false
      return _anchor
    }
    _anchor.x = hero.x
    _anchor.y = hero.y
    _anchor.active = true
    return _anchor
  }
  _anchor.x = fx.x
  _anchor.y = fx.y
  _anchor.active = isNum(fx.x) && isNum(fx.y)
  return _anchor
}

// Quick fade in at the start, fade out at the end of a timed fx.
export function edgeFade(progress, inRate = 8, outRate = 5) {
  return clamp(Math.min(progress * inRate, (1 - progress) * outRate))
}

// ---------------------------------------------------------------------------
// 旋刃風暴 whirl: blades sweeping around the hero
// ---------------------------------------------------------------------------
export function drawWhirl(g, p, rx, ry, sf, time, color, alpha, seed = 0) {
  if (alpha <= 0.01) return
  const R = Math.max(26 * sf, rx)
  const Ry = Math.max(14 * sf, ry)
  const cy = p.y - 24 * sf
  const spin = time * 16 + seed

  drawEllipseOutline(g, p.x, p.y, R * 0.95, Ry * 0.95, color, 2.2 * sf, 0.5 * alpha)
  drawSegmentedArc(g, p.x, p.y, R * 0.76, Ry * 0.76, -time * 4 + seed, -time * 4 + seed + TAU, '#ffffff', 1.3 * sf, 0.4 * alpha, 14)

  for (let k = 0; k < 4; k += 1) {
    const a = spin + (k * Math.PI) / 2
    const cosA = Math.cos(a)
    const sinA = Math.sin(a)
    // Ground shadow of the sweep + glowing trail at body height
    strokeArc(g, p.x, p.y, R * 0.9, Ry * 0.9, a - 0.9, a, color, 4 * sf, 0.2 * alpha, 7)
    strokeArc(g, p.x, cy, R * 0.9, Ry * 0.9, a - 1.3, a, color, 5.5 * sf, 0.16 * alpha, 8)
    strokeArc(g, p.x, cy, R * 0.9, Ry * 0.9, a - 0.8, a, color, 3.4 * sf, 0.42 * alpha, 8)
    strokeArc(g, p.x, cy, R * 0.9, Ry * 0.9, a - 0.32, a, '#ffffff', 2 * sf, 0.85 * alpha, 5)
    const tipX = p.x + cosA * R * 1.02
    const tipY = cy + sinA * Ry * 1.02
    fillBlade(g, p.x + cosA * R * 0.38, cy + sinA * Ry * 0.38, tipX, tipY, 4.2 * sf, '#ffffff', 0.9 * alpha)
    fillBlade(g, p.x + cosA * R * 0.44, cy + sinA * Ry * 0.44, tipX, tipY, 6 * sf, color, 0.4 * alpha)
    drawFourPointStar(g, tipX, tipY, 7 * sf, 2 * sf, a * 2, '#ffffff', 0.9 * alpha)
  }

  // Counter-rotating inner pair
  for (let k = 0; k < 2; k += 1) {
    const a = -spin * 1.3 + k * Math.PI
    strokeArc(g, p.x, cy, R * 0.55, Ry * 0.55, a - 0.9, a, '#ffe9c8', 2.6 * sf, 0.6 * alpha, 6)
    fillBlade(g, p.x, cy, p.x + Math.cos(a) * R * 0.6, cy + Math.sin(a) * Ry * 0.6, 3 * sf, '#ffffff', 0.55 * alpha)
  }

  // Rising wind streaks
  for (let k = 0; k < 6; k += 1) {
    const u = (time * 1.7 + k / 6) % 1
    const a = k * 1.05 + time * 6
    const sx = p.x + Math.cos(a) * R * 0.72
    const sy = p.y + Math.sin(a) * Ry * 0.72 - u * 46 * sf
    const al = Math.sin(u * Math.PI) * 0.7 * alpha
    strokeLine(g, sx, sy, sx - Math.sin(a) * 9 * sf, sy - 10 * sf, color, 1.6 * sf, al)
  }
}

export function drawWhirlGlow(g, p, rx, sf, color, alpha) {
  drawAdditiveGlow(g, p.x, p.y - 22 * sf, Math.max(48 * sf, rx * 0.95), color, 0.3 * alpha)
}

// ---------------------------------------------------------------------------
// 斷空突刺 pierce: tapered slash streak + chevron afterimages along the line
// ---------------------------------------------------------------------------
export function drawPierce(g, ax, ay, bx, by, widthPx, sf, progress, color, time) {
  const fade = Math.pow(1 - progress, 1.35)
  if (fade <= 0.01) return
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  if (len < 2) return
  const ux = dx / len
  const uy = dy / len
  const nx = -uy
  const ny = ux
  // The tail catches up with the head as the fx ages, so the trail "rolls up" toward the target.
  const tail = clamp(progress * 0.9)
  const sx = ax + dx * tail
  const sy = ay + dy * tail
  const mx = sx + (bx - sx) * 0.7
  const my = sy + (by - sy) * 0.7
  const W = widthPx

  fillQuad(g, sx, sy, mx + nx * W * 0.8, my + ny * W * 0.8, bx, by, mx - nx * W * 0.8, my - ny * W * 0.8, color, 0.28 * fade)
  fillQuad(g, sx, sy, mx + nx * W * 0.5, my + ny * W * 0.5, bx, by, mx - nx * W * 0.5, my - ny * W * 0.5, color, 0.55 * fade)
  fillQuad(g, sx, sy, mx + nx * W * 0.2, my + ny * W * 0.2, bx, by, mx - nx * W * 0.2, my - ny * W * 0.2, '#ffffff', 0.92 * fade)

  // Chevron afterimages (each one fades a little later than the one before it)
  for (let i = 0; i < 5; i += 1) {
    const t = (i + 0.7) / 5.2
    if (t < tail) continue
    const cx = ax + dx * t
    const cy = ay + dy * t
    const al = clamp(1 - progress * 1.15 + t * 0.35) * 0.75
    const hw = W * (0.95 - t * 0.3)
    const back = 13 * sf
    g.moveTo(cx + nx * hw - ux * back, cy + ny * hw - uy * back)
    g.lineTo(cx, cy)
    g.lineTo(cx - nx * hw - ux * back, cy - ny * hw - uy * back)
    g.stroke({ color: parseColor(i % 2 === 0 ? '#ffffff' : color), width: 2.2 * sf, alpha: al })
  }

  // Speed lines flanking the trail
  for (let k = -1; k <= 1; k += 2) {
    const off = W * 1.25 * k
    strokeLine(g, sx + nx * off, sy + ny * off, sx + dx * 0.6 + nx * off * 0.6, sy + dy * 0.6 + ny * off * 0.6, color, 1.4 * sf, 0.5 * fade)
  }

  // Impact star at the end of the thrust
  const hit = clamp(1 - progress * 1.4)
  if (hit > 0.02) {
    drawFourPointStar(g, bx, by, (20 + W * 0.6) * hit, 3.5 * sf, progress * 4 + time * 0.2, '#ffffff', hit)
    drawEllipseOutline(g, bx, by, 18 * sf * (1.4 - hit), 8 * sf * (1.4 - hit), color, 2 * sf, hit * 0.8)
  }
}

export function drawPierceGlow(g, ax, ay, bx, by, sf, progress, color) {
  const fade = Math.pow(1 - progress, 1.5)
  if (fade <= 0.02) return
  drawAdditiveGlow(g, bx, by, 38 * sf, color, 0.4 * fade)
  drawAdditiveGlow(g, (ax + bx) * 0.5, (ay + by) * 0.5, 30 * sf, color, 0.22 * fade)
}

// ---------------------------------------------------------------------------
// 星隕術 meteor (with optional delay): marker circle fills up, star falls, then impact
// ---------------------------------------------------------------------------
const _ph = { delayed: false, waiting: false, fall: 1, impact: 0 }

// Returns a shared object. Without `delay` the entry behaves exactly like the old meteor
// (impact = progress). With `delay`: waiting while elapsed < delay (fall 0..1), then impact 0..1
// (spread over duration - delay when the entry outlives the delay; otherwise it is simply removed).
export function meteorPhase(fx, progress) {
  const delay = isNum(fx.delay) && fx.delay > 0 ? fx.delay : 0
  if (!delay) {
    _ph.delayed = false
    _ph.waiting = false
    _ph.fall = 1
    _ph.impact = progress
    return _ph
  }
  const dur = isNum(fx.duration) && fx.duration > 0 ? fx.duration : delay
  const t = isNum(fx.elapsed) ? fx.elapsed : progress * dur
  _ph.delayed = true
  if (t < delay) {
    _ph.waiting = true
    _ph.fall = clamp(t / delay)
    _ph.impact = 0
  } else {
    const span = dur - delay
    _ph.waiting = false
    _ph.fall = 1
    _ph.impact = clamp((t - delay) / (span > 0.05 ? span : 0.55))
  }
  return _ph
}

function drawComet(g, hx, hy, tdx, tdy, orbR, color, tailFade) {
  const len = Math.max(0.01, Math.hypot(tdx, tdy))
  const px = (-tdy / len) * orbR
  const py = (tdx / len) * orbR
  const tx = hx + tdx
  const ty = hy + tdy
  fillQuad(g, hx - px * 0.85, hy - py * 0.85, tx, ty, tx, ty, hx + px * 0.85, hy + py * 0.85, color, 0.62 * tailFade)
  const t2x = hx + tdx * 0.68
  const t2y = hy + tdy * 0.68
  fillQuad(g, hx - px * 0.42, hy - py * 0.42, t2x, t2y, t2x, t2y, hx + px * 0.42, hy + py * 0.42, '#ffd66b', 0.8 * tailFade)
  g.circle(hx, hy, orbR * 1.15).fill({ color: parseColor(color), alpha: 0.78 })
  g.circle(hx, hy, orbR * 0.75).fill({ color: 0xffb84d, alpha: 0.95 })
  g.circle(hx, hy, orbR * 0.4).fill({ color: 0xfff8dc, alpha: 0.98 })
}

function drawCrater(g, p, rxBase, ryBase, blast, color, sf) {
  const bFade = Math.sin(clamp(blast) * Math.PI)
  const crRx = rxBase * (0.28 + blast * 0.95)
  const crRy = ryBase * (0.28 + blast * 0.95)
  drawEllipseOutline(g, p.x, p.y, crRx, crRy, color, 3.6 * sf, bFade * 0.95)
  drawEllipseOutline(g, p.x, p.y, crRx * 0.78, crRy * 0.78, '#ffe07a', 2 * sf, bFade * 0.88)
  drawSegmentedArc(g, p.x, p.y, crRx * 1.08, crRy * 1.08, blast * 2.5, blast * 2.5 + TAU, '#ff5c38', 2.4 * sf, bFade * 0.8, 16)
  drawFourPointStar(g, p.x, p.y, 28 * sf * bFade, 6 * sf, blast * 2, '#fff5cc', bFade)
}

// p = screen position of the impact point. rWorld = impact radius (world units).
export function drawMeteorFx(g, fx, p, w, h, sf, progress, time) {
  const mCol = fx.color || '#ff7840'
  const rWorld = fx.radius || 12
  const rxBase = Math.max(36 * sf, (rWorld / 100) * w)
  const ryBase = Math.max(18 * sf, (rWorld / 100) * h)
  const ph = meteorPhase(fx, progress)

  if (!ph.delayed) {
    // Original instant meteor: fall + impact squeezed into one short fx.
    if (progress < 0.94) {
      const dropY = p.y - 180 * sf * (1 - progress)
      const dropX = p.x - 32 * sf * (1 - progress)
      const tailFade = clamp((1 - progress) * 2.2)
      drawComet(g, dropX, dropY, -18 * sf, -76 * sf, (13 + progress * 5) * sf, mCol, tailFade)
    }
    if (progress < 0.65) {
      const shrink = 1 - progress * 0.75
      drawEllipseOutline(g, p.x, p.y, rxBase * shrink, ryBase * shrink, '#ff8e54', 1.8 * sf, 0.55)
    }
    if (progress > 0.45) drawCrater(g, p, rxBase, ryBase, clamp((progress - 0.45) / 0.55), mCol, sf)
    return
  }

  if (ph.waiting) {
    const f = ph.fall
    const pulse = 0.5 + 0.5 * Math.sin(time * (8 + f * 16))
    // Landing marker: dim disc, filling inner disc, outline, rotating arc, crosshair ticks
    g.ellipse(p.x, p.y, rxBase, ryBase).fill({ color: parseColor(mCol), alpha: 0.06 })
    g.ellipse(p.x, p.y, rxBase * f, ryBase * f).fill({ color: parseColor(mCol), alpha: 0.12 + 0.26 * f })
    drawEllipseOutline(g, p.x, p.y, rxBase, ryBase, '#ff8e54', 2.2 * sf, 0.5 + 0.35 * pulse)
    drawSegmentedArc(g, p.x, p.y, rxBase * 1.08, ryBase * 1.08, time * 2.6, time * 2.6 + TAU, '#ffd07a', 1.8 * sf, 0.55 + 0.3 * f, 20)
    const tk = 0.22
    strokeLine(g, p.x - rxBase * 1.08, p.y, p.x - rxBase * (1.08 - tk), p.y, '#fff1c4', 2 * sf, 0.8)
    strokeLine(g, p.x + rxBase * 1.08, p.y, p.x + rxBase * (1.08 - tk), p.y, '#fff1c4', 2 * sf, 0.8)
    strokeLine(g, p.x, p.y - ryBase * 1.08, p.x, p.y - ryBase * (1.08 - tk), '#fff1c4', 2 * sf, 0.8)
    strokeLine(g, p.x, p.y + ryBase * 1.08, p.x, p.y + ryBase * (1.08 - tk), '#fff1c4', 2 * sf, 0.8)
    drawFourPointStar(g, p.x, p.y, (6 + 10 * f) * sf, 1.6 * sf, time * 2, '#ffe9b0', 0.4 + 0.5 * f)

    // Falling star (accelerating), appears quickly at the top of the screen
    const e = f * f
    const sky = Math.min(h * 0.95, 430 * sf)
    const dropY = p.y - sky * (1 - e)
    const dropX = p.x - 80 * sf * (1 - e)
    const appear = clamp(f * 7)
    const tailLen = (84 + 60 * f) * sf
    const dirX = -80 * sf
    const dirY = -sky
    const dl = Math.max(1, Math.hypot(dirX, dirY))
    drawComet(g, dropX, dropY, (dirX / dl) * tailLen, (dirY / dl) * tailLen, (9 + 9 * f) * sf, mCol, appear)
    // Embers shed along the tail
    for (let k = 1; k <= 3; k += 1) {
      const d = k * 0.26 * tailLen
      g.circle(dropX + (dirX / dl) * d + hashNoise(k * 3.1 + Math.floor(time * 20)) * 4 * sf, dropY + (dirY / dl) * d, (3.2 - k * 0.6) * sf)
        .fill({ color: 0xffb060, alpha: 0.7 * appear })
    }
    return
  }

  // Impact after the delay: the marker flashes and bursts into the crater
  const ip = ph.impact
  const markerFade = 1 - ip
  g.ellipse(p.x, p.y, rxBase, ryBase).fill({ color: 0xfff0c0, alpha: 0.4 * markerFade * markerFade })
  drawEllipseOutline(g, p.x, p.y, rxBase, ryBase, '#ffd07a', 2.2 * sf, 0.8 * markerFade)
  drawCrater(g, p, rxBase, ryBase, ip, mCol, sf)
}

export function drawMeteorGlow(g, fx, fp, sf, progress) {
  const ph = meteorPhase(fx, progress)
  if (!ph.delayed) {
    const fade = Math.sin(clamp(progress) * Math.PI)
    drawAdditiveGlow(g, fp.x - 32 * sf * (1 - progress), fp.y - 180 * sf * (1 - progress), 44 * sf, '#ff7840', 0.45 * fade)
    if (progress > 0.55) {
      const blast = clamp((progress - 0.55) / 0.45)
      drawAdditiveGlow(g, fp.x, fp.y, (48 + blast * 56) * sf, '#ff944d', 0.46 * Math.sin(blast * Math.PI))
    }
    return
  }
  if (ph.waiting) {
    const e = ph.fall * ph.fall
    const sky = 430 * sf
    drawAdditiveGlow(g, fp.x - 80 * sf * (1 - e), fp.y - sky * (1 - e), (36 + 22 * ph.fall) * sf, '#ff7840', 0.5 * clamp(ph.fall * 6))
    drawAdditiveGlow(g, fp.x, fp.y, (28 + 40 * ph.fall) * sf, '#ff7840', 0.1 + 0.22 * ph.fall)
    return
  }
  const ip = ph.impact
  drawAdditiveGlow(g, fp.x, fp.y, (52 + ip * 60) * sf, '#ff944d', 0.55 * Math.sin(clamp(ip) * Math.PI * 0.85 + 0.2))
}

// ---------------------------------------------------------------------------
// 反擊架式 parry stance (around the hero) and parry success burst
// ---------------------------------------------------------------------------
export function drawParryStance(g, p, sf, time, aim, color, alpha) {
  if (alpha <= 0.01) return
  const cy = p.y - 30 * sf
  const pulse = 0.5 + 0.5 * Math.sin(time * 18)
  const dirX = Math.cos(aim)
  const dirY = Math.sin(aim) * 0.5

  // Guard arc in front of the hero
  drawCrescentArc(g, p.x, cy, 46 * sf, 34 * sf, aim - 1.05, aim + 1.05, 0.8, color, 0.5 * alpha, 12)
  drawCrescentArc(g, p.x, cy, 48 * sf, 36 * sf, aim - 0.9, aim + 0.9, 0.9, '#ffffff', 0.7 * alpha, 12)

  // Crossed blades
  const bx = p.x + dirX * 24 * sf
  const by = cy + dirY * 14 * sf
  const L = (26 + pulse * 3) * sf
  for (let k = -1; k <= 1; k += 2) {
    const a = -Math.PI / 2 + k * 0.78
    const ex = Math.cos(a) * L
    const ey = Math.sin(a) * L
    fillBlade(g, bx - ex, by - ey, bx + ex, by + ey, 5 * sf, color, 0.55 * alpha)
    fillBlade(g, bx - ex, by - ey, bx + ex, by + ey, 2.4 * sf, '#ffffff', 0.95 * alpha)
  }
  drawFourPointStar(g, bx, by, (9 + pulse * 5) * sf, 2.4 * sf, time * 3, '#ffffff', 0.85 * alpha)

  // Bracing ring that tightens toward the hero
  const tight = 1 - ((time * 3) % 1)
  drawEllipseOutline(g, p.x, p.y, (20 + 34 * tight) * sf, (8 + 14 * tight) * sf, color, 2 * sf, tight * 0.8 * alpha)
  drawEllipseOutline(g, p.x, p.y, 26 * sf, 10 * sf, '#ffffff', 1.4 * sf, 0.55 * alpha)
}

export function drawParryStanceGlow(g, p, sf, color, alpha) {
  drawAdditiveGlow(g, p.x, p.y - 30 * sf, 52 * sf, color, 0.28 * alpha)
}

export function drawParrySuccess(g, p, rx, ry, sf, progress, color, seed = 0) {
  const flash = Math.pow(clamp(1 - progress), 2)
  const ease = 1 - Math.pow(1 - progress, 3)
  const cy = p.y - 30 * sf
  // Sharp white flash: crossed four-point stars + horizontal flare
  drawFourPointStar(g, p.x, cy, 86 * sf * (0.35 + ease * 0.65), 7 * sf, 0, '#ffffff', flash)
  drawFourPointStar(g, p.x, cy, 56 * sf * (0.4 + ease * 0.6), 6 * sf, Math.PI / 4, color, flash * 0.9)
  strokeLine(g, p.x - 150 * sf * ease, cy, p.x + 150 * sf * ease, cy, '#ffffff', 3.2 * sf * (1 - progress), flash)
  g.circle(p.x, cy, 22 * sf * (1 - progress * 0.6)).fill({ color: 0xffffff, alpha: flash * 0.9 })

  // Shockwave rings
  const R = Math.max(70 * sf, rx)
  const Ry = Math.max(30 * sf, ry)
  drawEllipseOutline(g, p.x, p.y, R * (0.15 + ease * 0.85), Ry * (0.15 + ease * 0.85), color, 4 * sf * (1 - progress * 0.5), clamp(1 - progress * 1.1))
  drawEllipseOutline(g, p.x, p.y, R * 0.8 * (0.1 + ease * 0.9), Ry * 0.8 * (0.1 + ease * 0.9), '#ffffff', 2 * sf, clamp(1 - progress * 1.4) * 0.9)
  drawSegmentedArc(g, p.x, p.y, R * 1.05 * ease, Ry * 1.05 * ease, progress * 3, progress * 3 + TAU, color, 2 * sf, clamp(1 - progress * 1.2) * 0.7, 16)

  // Spark burst (deterministic jitter, no allocation)
  for (let k = 0; k < 14; k += 1) {
    const a = (k * TAU) / 14 + hashNoise(k * 5.7 + seed) * 0.25
    const speed = 0.7 + (hashNoise(k * 2.3 + seed + 9) + 1) * 0.25
    const d = (16 + 120 * ease * speed) * sf
    const d0 = d * 0.62
    const al = clamp(1 - progress * 1.15)
    strokeLine(g, p.x + Math.cos(a) * d0, cy + Math.sin(a) * d0 * 0.78, p.x + Math.cos(a) * d, cy + Math.sin(a) * d * 0.78, k % 3 === 0 ? '#ffffff' : color, 2.4 * sf * (1 - progress * 0.5), al)
  }
}

export function drawParrySuccessGlow(g, p, sf, progress, color) {
  const flash = Math.pow(clamp(1 - progress), 1.6)
  drawAdditiveGlow(g, p.x, p.y - 30 * sf, (60 + 70 * progress) * sf, color, 0.7 * flash)
}

// ---------------------------------------------------------------------------
// 相位分身 decoy: ground ring (drawn on the glow layer, below the sprite)
// ---------------------------------------------------------------------------
export function drawDecoyGround(g, p, sf, lifeRatio, lifeLeft, time, seed) {
  const fadeOut = clamp(lifeLeft / 0.6)
  const warn = lifeLeft < 0.9 ? 0.5 + 0.5 * Math.sin(time * 26) : 0
  const rx = 28 * sf
  const ry = 11 * sf
  g.ellipse(p.x, p.y, rx * 0.9, ry * 0.9).fill({ color: 0x4a9bff, alpha: 0.14 * fadeOut })
  drawEllipseOutline(g, p.x, p.y, rx, ry, '#7fb8ff', 1.4 * sf, 0.3 * fadeOut)
  // Remaining-time sweep (clockwise from the top)
  const start = -Math.PI / 2
  strokeArc(g, p.x, p.y, rx, ry, start, start + TAU * clamp(lifeRatio), warn > 0.5 ? '#ffffff' : '#9fd8ff', 2.6 * sf, (0.85 + warn * 0.15) * fadeOut, 20)
  // Warning pulse expanding when it is about to explode
  if (lifeLeft < 0.9) {
    const e = 1 - lifeLeft / 0.9
    drawEllipseOutline(g, p.x, p.y, rx * (1 + e * 0.9), ry * (1 + e * 0.9), '#bfe4ff', 1.8 * sf, 0.5 * (1 - e * 0.5))
  }
  // Drifting shimmer motes
  for (let k = 0; k < 3; k += 1) {
    const u = (time * 0.9 + k / 3 + seed * 0.37) % 1
    const a = k * 2.1 + seed + time * 0.8
    g.circle(p.x + Math.cos(a) * rx * 0.7, p.y - u * 54 * sf, (1.8 - u) * sf)
      .fill({ color: 0xbfe8ff, alpha: Math.sin(u * Math.PI) * 0.6 * fadeOut })
  }
}

export function drawDecoyGlow(g, p, sf, lifeLeft) {
  drawAdditiveGlow(g, p.x, p.y - 26 * sf, 34 * sf, '#6cb6ff', 0.2 * clamp(lifeLeft / 0.6))
}

// ---------------------------------------------------------------------------
// 雷鏈 chain: node rings so consecutive hops read as one connected chain
// ---------------------------------------------------------------------------
export function chainEnvelope(progress) {
  // Fast zap, then a short decay (peaks at ~12% of the lifetime).
  return progress < 0.12 ? clamp(progress / 0.12) : Math.pow(clamp((1 - progress) / 0.88), 0.8)
}

export function drawChainNode(g, x, y, sf, progress, color, big) {
  const e = chainEnvelope(progress)
  const r = (big ? 15 : 10) * sf
  drawEllipseOutline(g, x, y, r * (0.7 + progress * 0.9), r * (0.7 + progress * 0.9) * 0.62, color, 2 * sf, e * 0.85)
  g.circle(x, y, r * 0.38).fill({ color: 0xffffff, alpha: e * 0.9 })
  drawFourPointStar(g, x, y, r * 1.4 * e, r * 0.32, progress * 5, '#e8fbff', e * 0.85)
}
