// Skills v6 phase B, C & D visuals (docs/SKILLS_V6.md section 4, 10, 14 B3 + Dual Rune + Manual Tech VFX):
// whirl, pierce, delayed meteor, parry stance / success, decoy ring, chain-lightning nodes,
// whirlwind_slash, aftershock, guard_burst, support_share, guardian_summon taunt aura,
// hero charge glow / converging ring, dash_cancel shock-ring & streaks, charge_release double shockwave & starburst.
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

function fillDiamond(g, cx, cy, rx, ry, color, alpha) {
  if (alpha <= 0.005 || rx <= 0 || ry <= 0) return
  fillQuad(g, cx, cy - ry, cx + rx, cy, cx, cy + ry, cx - rx, cy, color, alpha)
}

// Resolves elapsed/age time defensively for timed fx objects.
export function vfxAge(fx, progress) {
  if (isNum(fx?.age)) return fx.age
  if (isNum(fx?.elapsed)) return fx.elapsed
  const dur = isNum(fx?.duration) && fx.duration > 0 ? fx.duration : 1
  return clamp(progress) * dur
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

// ---------------------------------------------------------------------------
// 旋風斬 whirlwind_slash: 360-degree full-circle slash ring (twin sweeping arcs + glints)
// ---------------------------------------------------------------------------
export function drawWhirlwindSlash(g, p, rx, ry, sf, progress, time, color, seed = 0) {
  if (!isNum(p?.x) || !isNum(p?.y)) return
  const prog = clamp(progress)
  const fade = Math.pow(clamp(1 - prog), 0.85) * clamp(prog * 10, 0.25, 1)
  if (fade <= 0.01) return

  const col = color || '#7deeff'
  const R = Math.max(28 * sf, (isNum(rx) ? rx : 48 * sf) * (0.76 + prog * 0.34))
  const Ry = Math.max(15 * sf, (isNum(ry) ? ry : 24 * sf) * (0.76 + prog * 0.34))
  const cy = p.y - 20 * sf
  const baseAngle = prog * TAU * 1.4 + seed

  // Ground slash ring
  drawEllipseOutline(g, p.x, p.y, R * 0.96, Ry * 0.96, col, 2.2 * sf, 0.45 * fade)
  drawSegmentedArc(g, p.x, p.y, R * 0.78, Ry * 0.78, -prog * 4 + seed, -prog * 4 + seed + TAU, '#ffffff', 1.2 * sf, 0.35 * fade, 14)

  // Sweeping twin 360-degree arcs at body height
  for (let k = 0; k < 2; k += 1) {
    const a = baseAngle + k * Math.PI
    drawCrescentArc(g, p.x, cy, R * 1.02, Ry * 1.02, a - 2.35, a, 0.72, col, 0.52 * fade, 14)
    drawCrescentArc(g, p.x, cy, R * 0.98, Ry * 0.98, a - 1.5, a, 0.86, '#ffffff', 0.88 * fade, 12)
    strokeArc(g, p.x, cy, R * 0.9, Ry * 0.9, a - 2.8, a - 0.1, col, 3.4 * sf, 0.55 * fade, 10)

    const cosA = Math.cos(a)
    const sinA = Math.sin(a)
    const tipX = p.x + cosA * R * 1.04
    const tipY = cy + sinA * Ry * 1.04
    fillBlade(g, p.x + cosA * R * 0.42, cy + sinA * Ry * 0.42, tipX, tipY, 4.8 * sf, '#ffffff', 0.92 * fade)
    fillBlade(g, p.x + cosA * R * 0.48, cy + sinA * Ry * 0.48, tipX, tipY, 6.4 * sf, col, 0.4 * fade)
    drawFourPointStar(g, tipX, tipY, 11 * sf * fade, 2.8 * sf, a * 2 + time * 4, '#ffffff', 0.95 * fade)
  }

  // Radial blade glints
  for (let k = 0; k < 6; k += 1) {
    const ga = baseAngle * 0.5 + (k * TAU) / 6 + hashNoise(k * 3.7 + seed) * 0.18
    const r0 = 0.58 + (k % 2) * 0.12
    const r1 = 1.1 + (k % 3) * 0.06
    const cosG = Math.cos(ga)
    const sinG = Math.sin(ga)
    strokeLine(
      g,
      p.x + cosG * R * r0,
      cy + sinG * Ry * r0,
      p.x + cosG * R * r1,
      cy + sinG * Ry * r1,
      k % 2 === 0 ? '#ffffff' : col,
      (k % 2 === 0 ? 2.2 : 1.6) * sf,
      0.75 * fade
    )
  }
}

export function drawWhirlwindSlashGlow(g, p, rx, sf, progress, color) {
  if (!isNum(p?.x) || !isNum(p?.y)) return
  const fade = Math.sin(clamp(progress) * Math.PI)
  if (fade <= 0.01) return
  drawAdditiveGlow(g, p.x, p.y - 20 * sf, Math.max(46 * sf, (isNum(rx) ? rx : 44 * sf) * 1.05), color || '#7deeff', 0.34 * fade)
}

// ---------------------------------------------------------------------------
// 餘震 aftershock: delayed purple/gold telegraph ring -> expanding double-ring shockwave + diamond sparks
// ---------------------------------------------------------------------------
const _afterPh = { waiting: false, charge: 0, burst: 0 }

function aftershockPhase(fx, progress) {
  const delay = isNum(fx?.delay) && fx.delay > 0 ? fx.delay : 0
  const dur = isNum(fx?.duration) && fx.duration > 0 ? fx.duration : delay + 0.45
  const age = vfxAge(fx, progress)
  if (delay > 0 && age < delay) {
    _afterPh.waiting = true
    _afterPh.charge = clamp(age / delay)
    _afterPh.burst = 0
  } else {
    const span = dur - delay
    _afterPh.waiting = false
    _afterPh.charge = 1
    _afterPh.burst = delay > 0 ? clamp((age - delay) / (span > 0.05 ? span : 0.45)) : clamp(progress)
  }
  return _afterPh
}

export function drawAftershock(g, fx, p, w, h, sf, progress, time, seed = 0) {
  if (!isNum(p?.x) || !isNum(p?.y)) return
  const col = fx?.color || '#d49cff'
  const rWorld = isNum(fx?.radius) && fx.radius > 0 ? fx.radius : 12
  const rxBase = Math.max(28 * sf, (rWorld / 100) * w)
  const ryBase = Math.max(14 * sf, (rWorld / 100) * h)
  const ph = aftershockPhase(fx, progress)

  if (ph.waiting) {
    const c = ph.charge
    const pulse = 0.5 + 0.5 * Math.sin(time * (10 + c * 18))
    g.ellipse(p.x, p.y, rxBase, ryBase).fill({ color: parseColor(col), alpha: 0.07 + 0.1 * c })
    // Pulsing purple & gold dashed telegraph rings
    drawSegmentedArc(g, p.x, p.y, rxBase, ryBase, time * 2.2, time * 2.2 + TAU, col, (2.2 + 0.6 * pulse) * sf, 0.55 + 0.35 * pulse, 20)
    drawSegmentedArc(g, p.x, p.y, rxBase * 0.88, ryBase * 0.88, -time * 2.8, -time * 2.8 + TAU, '#ffd870', 1.6 * sf, 0.45 + 0.4 * c, 16)
    // Shrinking inner charge circle
    const shrink = Math.max(0.08, 1 - c)
    drawEllipseOutline(g, p.x, p.y, rxBase * shrink, ryBase * shrink, c > 0.72 ? '#fff0b8' : '#ffd870', (2.0 + 1.2 * c) * sf, 0.65 + 0.35 * pulse)
    drawFourPointStar(g, p.x, p.y, (7 + 9 * c) * sf, 2 * sf, time * 3, '#f3dcff', 0.45 + 0.5 * c)
    return
  }

  const bp = ph.burst
  const ease = 1 - Math.pow(1 - bp, 3)
  const fade = clamp(1 - bp * 1.08)
  if (fade <= 0.01) return

  // Expanding double-ring aftershock shockwave
  drawEllipseOutline(g, p.x, p.y, rxBase * (0.22 + ease * 0.92), ryBase * (0.22 + ease * 0.92), col, (3.6 - bp * 1.4) * sf, fade * 0.95)
  drawEllipseOutline(g, p.x, p.y, rxBase * (0.14 + ease * 0.72), ryBase * (0.14 + ease * 0.72), '#ffd870', (2.4 - bp * 0.8) * sf, fade * 0.88)
  drawSegmentedArc(g, p.x, p.y, rxBase * (0.28 + ease * 0.85), ryBase * (0.28 + ease * 0.85), bp * 2.4, bp * 2.4 + TAU, '#ffffff', 1.6 * sf, fade * 0.7, 16)
  drawFourPointStar(g, p.x, p.y, 26 * sf * fade, 5 * sf, bp * 2.5, '#f6e4ff', fade)

  // Radial diamond sparks
  for (let k = 0; k < 8; k += 1) {
    const a = (k * TAU) / 8 + hashNoise(k * 4.3 + seed) * 0.25
    const distMul = 0.28 + ease * (0.68 + (hashNoise(k * 7.1 + seed) + 1) * 0.18)
    const sx = p.x + Math.cos(a) * rxBase * distMul
    const sy = p.y + Math.sin(a) * ryBase * distMul - bp * 16 * sf
    const dSize = Math.max(0.5, 4.8 - bp * 2.6) * sf
    fillDiamond(g, sx, sy, dSize * 0.72, dSize * 1.25, k % 2 === 0 ? '#ffd870' : col, fade * 0.92)
  }
}

export function drawAftershockGlow(g, fx, fp, sf, progress) {
  if (!isNum(fp?.x) || !isNum(fp?.y)) return
  const col = fx?.color || '#d49cff'
  const ph = aftershockPhase(fx, progress)
  if (ph.waiting) {
    drawAdditiveGlow(g, fp.x, fp.y, (26 + 28 * ph.charge) * sf, col, 0.16 + 0.18 * ph.charge)
    return
  }
  const fade = Math.sin(clamp(ph.burst) * Math.PI)
  if (fade > 0.01) {
    drawAdditiveGlow(g, fp.x, fp.y, (46 + 48 * ph.burst) * sf, col, 0.45 * fade)
  }
}

// ---------------------------------------------------------------------------
// 護盾爆裂 guard_burst: golden/cyan hexagonal shield shatter burst + radial shards/sparks
// ---------------------------------------------------------------------------
export function drawGuardBurst(g, p, rx, ry, sf, progress, color, seed = 0) {
  if (!isNum(p?.x) || !isNum(p?.y)) return
  const prog = clamp(progress)
  const ease = 1 - Math.pow(1 - prog, 3)
  const fade = clamp(1 - prog * 1.05)
  if (fade <= 0.01) return

  const col = color || '#ffd166'
  const R = Math.max(36 * sf, isNum(rx) ? rx : 52 * sf)
  const Ry = Math.max(18 * sf, isNum(ry) ? ry : 26 * sf)
  const cy = p.y - 22 * sf

  drawEllipseOutline(g, p.x, p.y, R * (0.25 + ease * 0.85), Ry * (0.25 + ease * 0.85), col, 3.2 * sf * (1 - prog * 0.4), fade * 0.85)

  // Shattering hexagonal shield perimeter (golden outer + cyan inner)
  const hexRx = R * (0.28 + ease * 0.78)
  const hexRy = R * 0.68 * (0.28 + ease * 0.78)
  const rot = prog * 0.45
  const shatter = ease * 10 * sf
  for (let k = 0; k < 6; k += 1) {
    const a0 = rot + (k * TAU) / 6
    const a1 = rot + ((k + 1) * TAU) / 6
    const mid = (a0 + a1) * 0.5
    const ox = Math.cos(mid) * shatter
    const oy = Math.sin(mid) * shatter * 0.68
    strokeLine(
      g,
      p.x + Math.cos(a0) * hexRx + ox,
      cy + Math.sin(a0) * hexRy + oy,
      p.x + Math.cos(a1) * hexRx + ox,
      cy + Math.sin(a1) * hexRy + oy,
      col,
      3.2 * sf * (1 - prog * 0.35),
      fade * 0.95
    )
    strokeLine(
      g,
      p.x + Math.cos(a0) * hexRx * 0.82 + ox * 0.6,
      cy + Math.sin(a0) * hexRy * 0.82 + oy * 0.6,
      p.x + Math.cos(a1) * hexRx * 0.82 + ox * 0.6,
      cy + Math.sin(a1) * hexRy * 0.82 + oy * 0.6,
      '#6ceeff',
      2.0 * sf,
      fade * 0.88
    )
  }

  // Radial shards & sparks
  for (let k = 0; k < 10; k += 1) {
    const a = (k * TAU) / 10 + hashNoise(k * 3.9 + seed) * 0.2
    const spd = 0.75 + (hashNoise(k * 6.1 + seed) + 1) * 0.22
    const d = 18 * sf + R * 0.95 * ease * spd
    const cosA = Math.cos(a)
    const sinA = Math.sin(a) * 0.65
    const sx = p.x + cosA * d
    const sy = cy + sinA * d
    fillDiamond(g, sx, sy, 3.2 * sf * (1 - prog * 0.5), 5.6 * sf * (1 - prog * 0.4), k % 2 === 0 ? '#72ebff' : col, fade * 0.92)
    strokeLine(g, p.x + cosA * d * 0.55, cy + sinA * d * 0.55, sx, sy, k % 3 === 0 ? '#ffffff' : '#72ebff', 1.8 * sf, fade * 0.75)
  }

  const starFade = Math.pow(clamp(1 - prog * 1.4), 1.5)
  if (starFade > 0.02) {
    drawFourPointStar(g, p.x, cy, 42 * sf * (0.4 + ease * 0.6), 6 * sf, prog * 2, '#fff6cc', starFade)
  }
}

export function drawGuardBurstGlow(g, p, rx, sf, progress, color) {
  if (!isNum(p?.x) || !isNum(p?.y)) return
  const fade = Math.sin(clamp(progress) * Math.PI)
  if (fade <= 0.01) return
  const R = Math.max(46 * sf, isNum(rx) ? rx : 50 * sf)
  drawAdditiveGlow(g, p.x, p.y - 22 * sf, R * 0.9, color || '#ffd166', 0.44 * fade)
  drawAdditiveGlow(g, p.x, p.y - 22 * sf, R * 0.55, '#6ceeff', 0.3 * fade)
}

// ---------------------------------------------------------------------------
// 連攜共鳴 support_share: glowing tether beam from hero (x1,y1) to summon (x2,y2) + 3 light motes
// ---------------------------------------------------------------------------
export function drawSupportShare(g, x1, y1, x2, y2, sf, progress, time, color) {
  if (!isNum(x1) || !isNum(y1) || !isNum(x2) || !isNum(y2)) return
  const fade = edgeFade(clamp(progress), 8, 4)
  if (fade <= 0.01) return

  const col = color || '#a8f0ff'
  const ay = y1 - 18 * sf
  const by = y2 - 16 * sf
  const dx = x2 - x1
  const dy = by - ay
  const len = Math.max(1, Math.hypot(dx, dy))
  const nx = -dy / len
  const ny = dx / len

  strokeLine(g, x1, ay, x2, by, col, 5.5 * sf, 0.28 * fade)
  strokeLine(g, x1, ay, x2, by, col, 2.8 * sf, 0.68 * fade)
  strokeLine(g, x1, ay, x2, by, '#ffffff', 1.3 * sf, 0.9 * fade)

  drawEllipseOutline(g, x1, ay, 10 * sf, 5 * sf, col, 1.5 * sf, 0.55 * fade)
  drawFourPointStar(g, x2, by, 10 * sf * fade, 2.5 * sf, time * 4, '#ffffff', 0.85 * fade)

  for (let k = 0; k < 3; k += 1) {
    const u = (progress * 1.45 + k / 3) % 1
    const wave = Math.sin(u * Math.PI * 2 + time * 6 + k * 2.1) * 4 * sf * Math.sin(u * Math.PI)
    const mx = x1 + dx * u + nx * wave
    const my = ay + dy * u + ny * wave
    const mAlpha = Math.sin(u * Math.PI) * fade
    g.circle(mx, my, 4.2 * sf).fill({ color: parseColor(col), alpha: 0.45 * mAlpha })
    g.circle(mx, my, 2.3 * sf).fill({ color: 0xffffff, alpha: 0.95 * mAlpha })
  }
}

export function drawSupportShareGlow(g, x1, y1, x2, y2, sf, progress, color) {
  if (!isNum(x1) || !isNum(y1) || !isNum(x2) || !isNum(y2)) return
  const fade = edgeFade(clamp(progress), 8, 4)
  if (fade <= 0.01) return
  const col = color || '#a8f0ff'
  drawAdditiveGlow(g, (x1 + x2) * 0.5, (y1 + y2) * 0.5 - 17 * sf, 28 * sf, col, 0.22 * fade)
  drawAdditiveGlow(g, x2, y2 - 16 * sf, 24 * sf, col, 0.28 * fade)
}

// ---------------------------------------------------------------------------
// 守護嘲諷 guardian_summon: pulsing cyan-blue shield/taunt ground ring around summon
// ---------------------------------------------------------------------------
export function drawGuardianAura(g, p, rx, ry, sf, time, alpha = 1) {
  if (alpha <= 0.01 || !isNum(p?.x) || !isNum(p?.y)) return
  const a = clamp(alpha)
  const R = Math.max(24 * sf, isNum(rx) ? rx : 40 * sf)
  const Ry = Math.max(11 * sf, isNum(ry) ? ry : R * 0.45)
  const pulse = 0.5 + 0.5 * Math.sin(time * 4.2)

  g.ellipse(p.x, p.y, R, Ry).fill({ color: 0x3aa8ff, alpha: (0.06 + 0.04 * pulse) * a })
  drawEllipseOutline(g, p.x, p.y, R * (0.98 + 0.04 * pulse), Ry * (0.98 + 0.04 * pulse), '#5ce1ff', 1.8 * sf, (0.42 + 0.25 * pulse) * a)
  drawSegmentedArc(g, p.x, p.y, R * 0.86, Ry * 0.86, time * 1.8, time * 1.8 + TAU, '#8ceeff', 1.6 * sf, (0.55 + 0.2 * pulse) * a, 12)

  for (let k = 0; k < 4; k += 1) {
    const ang = time * 0.9 + (k * Math.PI) / 2
    const px = p.x + Math.cos(ang) * R * 0.96
    const py = p.y + Math.sin(ang) * Ry * 0.96
    fillDiamond(g, px, py, 3.2 * sf, 4.2 * sf, '#bfefff', (0.65 + 0.25 * pulse) * a)
  }
}

// ---------------------------------------------------------------------------
// 主角蓄力 hero charge: growing aura glow, converging ring, radial progress arc,
// and pulsing golden/white full-charge ring + orbiting sparks.
// ---------------------------------------------------------------------------
export function drawHeroChargeGlow(g, p, sf, ratio, isFull, color, time) {
  if (!isNum(p?.x) || !isNum(p?.y) || !isNum(ratio) || ratio <= 0.02) return
  const r = clamp(ratio)
  const t = isNum(time) ? time : 0
  const col = color || '#ffd870'
  const full = Boolean(isFull)
  const pulse = full ? 0.5 + 0.5 * Math.sin(t * 14) : 0.5 + 0.5 * Math.sin(t * (5 + r * 8))

  // Ground energy pool beneath the hero
  const poolRx = (24 + 18 * r + (full ? 5 * pulse : 0)) * sf
  const poolRy = poolRx * 0.42
  g.ellipse(p.x, p.y, poolRx, poolRy).fill({
    color: parseColor(full ? '#ffe49a' : col),
    alpha: (0.08 + 0.16 * r) * (full ? 1.2 : 1),
  })

  // Growing additive aura at feet & torso
  drawAdditiveGlow(g, p.x, p.y - 6 * sf, (36 + 34 * r + (full ? 10 * pulse : 0)) * sf, col, 0.15 + 0.28 * r)
  drawAdditiveGlow(
    g,
    p.x,
    p.y - 26 * sf,
    (26 + 24 * r + (full ? 9 * pulse : 0)) * sf,
    full ? '#ffe49a' : col,
    0.1 + 0.24 * r + (full ? 0.16 * pulse : 0)
  )
  if (full) {
    drawAdditiveGlow(g, p.x, p.y - 26 * sf, (22 + 8 * pulse) * sf, '#fff6d6', 0.22 + 0.14 * pulse)
  }
}

export function drawHeroCharge(g, p, sf, ratio, isFull, color, time) {
  if (!isNum(p?.x) || !isNum(p?.y) || !isNum(ratio) || ratio <= 0.02) return
  const r = clamp(ratio)
  const t = isNum(time) ? time : 0
  const col = color || '#ffd870'
  const full = Boolean(isFull)
  const cy = p.y - 26 * sf

  // Radial progress arc around hero feet (track + glowing fill + white inner core)
  const arcRx = 34 * sf
  const arcRy = 14.5 * sf
  const startA = -Math.PI / 2
  const endA = startA + TAU * r
  drawEllipseOutline(g, p.x, p.y, arcRx, arcRy, col, 1.4 * sf, 0.22 + 0.16 * r)
  strokeArc(g, p.x, p.y, arcRx, arcRy, startA, endA, full ? '#ffe49a' : col, (2.6 + 1.2 * r) * sf, 0.72 + 0.25 * r, 22)
  strokeArc(g, p.x, p.y, arcRx * 0.96, arcRy * 0.96, startA, endA, '#ffffff', 1.3 * sf, 0.55 + 0.35 * r, 20)

  // Converging outer ring shrinking smoothly from wide radius toward hero
  const convRx = (72 - 36 * r) * sf
  const convRy = (30 - 15 * r) * sf
  const rot = t * (2.4 + 3.2 * r)
  drawSegmentedArc(g, p.x, p.y, convRx, convRy, rot, rot + TAU, full ? '#ffe49a' : col, (1.6 + 0.9 * r) * sf, 0.4 + 0.48 * r, 16)
  drawEllipseOutline(g, p.x, p.y, convRx * 1.04, convRy * 1.04, '#ffffff', 1.1 * sf, 0.22 + 0.35 * r)

  // Inward energy draw-in streaks pulling toward the hero body
  for (let k = 0; k < 4; k += 1) {
    const u = (t * (1.5 + r * 1.2) + k * 0.25) % 1
    const ang = k * (Math.PI / 2) + t * 1.8
    const dOuter = (44 - u * 30) * sf
    const dInner = Math.max(4 * sf, dOuter - 12 * sf)
    const al = Math.sin(u * Math.PI) * (0.35 + 0.5 * r)
    strokeLine(
      g,
      p.x + Math.cos(ang) * dOuter,
      cy + Math.sin(ang) * dOuter * 0.52,
      p.x + Math.cos(ang) * dInner,
      cy + Math.sin(ang) * dInner * 0.52,
      k % 2 === 0 ? '#ffffff' : col,
      1.6 * sf,
      al
    )
  }

  // Full charge: pulsing bright golden/white outer ring + 6 orbiting energy diamonds
  if (full) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 14)
    drawEllipseOutline(g, p.x, p.y, (38 + 6 * pulse) * sf, (16 + 2.6 * pulse) * sf, '#ffe49a', (2.6 + 1.0 * pulse) * sf, 0.78 + 0.22 * pulse)
    drawEllipseOutline(g, p.x, p.y, (42 + 8 * pulse) * sf, (18 + 3.4 * pulse) * sf, '#ffffff', 1.5 * sf, 0.62 + 0.3 * pulse)
    drawSegmentedArc(g, p.x, cy, (30 + 3 * pulse) * sf, (12 + 1.5 * pulse) * sf, -t * 3.6, -t * 3.6 + TAU, '#ffe49a', 2.0 * sf, 0.75 + 0.2 * pulse, 12)

    for (let k = 0; k < 6; k += 1) {
      const ang = t * 4.4 + (k * TAU) / 6
      const bob = Math.sin(t * 7 + k * 1.3) * 6 * sf
      const ox = p.x + Math.cos(ang) * (34 + 3 * pulse) * sf
      const oy = cy + Math.sin(ang) * 14 * sf + bob
      const sz = (3.4 + 1.2 * pulse) * sf
      fillDiamond(g, ox, oy, sz * 0.72, sz * 1.3, k % 2 === 0 ? '#ffffff' : '#ffe49a', 0.94)
      g.circle(ox, oy, sz * 0.38).fill({ color: parseColor(col), alpha: 0.75 })
    }

    drawFourPointStar(g, p.x, cy - 6 * sf, (12 + 5 * pulse) * sf, 2.4 * sf, t * 3.5, '#fff8dc', 0.75 + 0.22 * pulse)
  }
}

// ---------------------------------------------------------------------------
// 閃現取消 dash_cancel: sharp cyan/white shock-ring + 3 fast motion-streak lines
// ---------------------------------------------------------------------------
function resolveFxProgress(fx, defaultDuration, fallbackProgress) {
  const dur = isNum(fx?.duration) && fx.duration > 0 ? fx.duration : defaultDuration
  if (isNum(fx?.age)) return clamp(fx.age / dur)
  if (isNum(fx?.elapsed)) return clamp(fx.elapsed / dur)
  return clamp(isNum(fallbackProgress) ? fallbackProgress : 0)
}

export function drawDashCancel(g, fx, p1, p2, rx, ry, sf, progress) {
  if (!isNum(p1?.x) || !isNum(p1?.y)) return
  const p = resolveFxProgress(fx, 0.36, progress)
  const fade = Math.pow(clamp(1 - p), 1.2)
  if (fade <= 0.01) return

  const ease = 1 - Math.pow(1 - p, 3)
  const col = fx?.color || '#8cf5ff'
  const x1 = p1.x
  const y1 = p1.y
  const x2 = isNum(p2?.x) ? p2.x : x1
  const y2 = isNum(p2?.y) ? p2.y : y1
  const R = Math.max(30 * sf, isNum(rx) ? rx : 44 * sf)
  const Ry = Math.max(14 * sf, isNum(ry) ? ry : 20 * sf)

  // Sharp cyan/white expanding shock-ring at cancel origin
  drawEllipseOutline(g, x1, y1, R * (0.24 + ease * 0.92), Ry * (0.24 + ease * 0.92), col, (3.6 - p * 1.8) * sf, fade * 0.95)
  drawEllipseOutline(g, x1, y1, R * (0.16 + ease * 0.72), Ry * (0.16 + ease * 0.72), '#ffffff', (2.2 - p * 0.9) * sf, clamp(1 - p * 1.25) * 0.95)
  drawSegmentedArc(g, x1, y1, R * (0.34 + ease * 0.96), Ry * (0.34 + ease * 0.96), p * 3.5, p * 3.5 + TAU, col, 1.8 * sf, fade * 0.72, 14)

  const starFade = Math.pow(clamp(1 - p * 1.5), 1.4)
  if (starFade > 0.02) {
    drawFourPointStar(g, x1, y1 - 22 * sf, 28 * sf * (0.5 + ease * 0.5), 3.6 * sf, p * 2.4, '#ffffff', starFade)
  }

  // 3 fast motion-streak lines from (x1, y1) toward (x2, y2)
  const ay = y1 - 22 * sf
  const by = y2 - 22 * sf
  const dx = x2 - x1
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  if (len >= 2) {
    const ux = dx / len
    const uy = dy / len
    const nx = -uy
    const ny = ux
    const tail = clamp(p * 0.72)
    const head = clamp(0.35 + ease * 0.65)
    for (let k = -1; k <= 1; k += 1) {
      const off = k * 9 * sf
      const t0 = clamp(tail + (k === 0 ? 0 : 0.06))
      const t1 = clamp(head - (k === 0 ? 0 : 0.05))
      if (t1 <= t0) continue
      const sx = x1 + dx * t0 + nx * off
      const sy = ay + dy * t0 + ny * off
      const ex = x1 + dx * t1 + nx * off * 0.55
      const ey = ay + dy * t1 + ny * off * 0.55
      if (k === 0) {
        strokeLine(g, sx, sy, ex, ey, col, (5.2 - p * 2.4) * sf, fade * 0.62)
        strokeLine(g, sx, sy, ex, ey, '#ffffff', (2.2 - p * 0.9) * sf, fade * 0.96)
      } else {
        strokeLine(g, sx, sy, ex, ey, col, (2.6 - p * 1.0) * sf, fade * 0.8)
        strokeLine(g, sx, sy, ex, ey, '#ffffff', 1.1 * sf, fade * 0.72)
      }
    }
    // Kinetic snap chevron along the dash vector
    const midT = clamp(0.35 + p * 0.45)
    const mx = x1 + dx * midT
    const my = ay + dy * midT
    const hw = 10 * sf * (1 - p * 0.4)
    const back = 11 * sf
    g.moveTo(mx + nx * hw - ux * back, my + ny * hw - uy * back)
    g.lineTo(mx, my)
    g.lineTo(mx - nx * hw - ux * back, my - ny * hw - uy * back)
    g.stroke({ color: parseColor('#ffffff'), width: 2.0 * sf, alpha: fade * 0.85 })
  }
}

export function drawDashCancelGlow(g, fx, p1, p2, sf, progress) {
  if (!isNum(p1?.x) || !isNum(p1?.y)) return
  const p = resolveFxProgress(fx, 0.36, progress)
  const fade = Math.pow(clamp(1 - p), 1.3)
  if (fade <= 0.01) return
  const col = fx?.color || '#8cf5ff'
  drawAdditiveGlow(g, p1.x, p1.y - 16 * sf, (42 + 26 * p) * sf, col, 0.45 * fade)
  if (isNum(p2?.x) && isNum(p2?.y)) {
    drawAdditiveGlow(g, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5 - 18 * sf, 30 * sf, col, 0.25 * fade)
  }
}

// ---------------------------------------------------------------------------
// 滿蓄力釋放 charge_release: expanding double shockwave ring + 8-point starburst flash
// ---------------------------------------------------------------------------
export function drawChargeRelease(g, fx, pt, rx, ry, sf, progress) {
  if (!isNum(pt?.x) || !isNum(pt?.y)) return
  const p = resolveFxProgress(fx, 0.42, progress)
  const fade = clamp(1 - p * 1.05)
  if (fade <= 0.01) return

  const ease = 1 - Math.pow(1 - p, 3)
  const col = fx?.color || '#ffd870'
  const gold = '#ffe49a'
  const R = Math.max(40 * sf, isNum(rx) ? rx : 58 * sf)
  const Ry = Math.max(19 * sf, isNum(ry) ? ry : 28 * sf)
  const cy = pt.y - 24 * sf

  // Expanding double shockwave ring (skill color outer + bright gold inner)
  drawEllipseOutline(g, pt.x, pt.y, R * (0.22 + ease * 1.02), Ry * (0.22 + ease * 1.02), col, (4.2 - p * 2.0) * sf, fade * 0.95)
  drawEllipseOutline(g, pt.x, pt.y, R * (0.14 + ease * 0.78), Ry * (0.14 + ease * 0.78), gold, (2.8 - p * 1.1) * sf, fade * 0.92)
  drawSegmentedArc(g, pt.x, pt.y, R * (0.3 + ease * 1.08), Ry * (0.3 + ease * 1.08), p * 2.8, p * 2.8 + TAU, '#ffffff', 1.8 * sf, fade * 0.72, 16)

  // Body-level circular energy wave
  const bodyRingFade = clamp(1 - p * 1.25)
  if (bodyRingFade > 0.02) {
    const br = R * 0.56 * (0.3 + ease * 0.85)
    drawEllipseOutline(g, pt.x, cy, br, br, gold, (2.2 - p * 1.0) * sf, bodyRingFade * 0.82)
  }

  // 8-point starburst flash (two overlaid 4-point stars rotated 45 deg apart)
  const flash = Math.pow(clamp(1 - p * 1.15), 1.5)
  if (flash > 0.015) {
    const rot = p * 0.8
    const outerR1 = (62 + 34 * ease) * sf * (0.55 + 0.45 * flash)
    const outerR2 = (52 + 28 * ease) * sf * (0.55 + 0.45 * flash)
    drawFourPointStar(g, pt.x, cy, outerR1, 7 * sf * flash, rot, gold, flash * 0.95)
    drawFourPointStar(g, pt.x, cy, outerR2, 6 * sf * flash, rot + Math.PI / 4, col, flash * 0.9)
    drawFourPointStar(g, pt.x, cy, 34 * sf * flash, 4 * sf * flash, rot, '#ffffff', flash)
    drawFourPointStar(g, pt.x, cy, 26 * sf * flash, 3.2 * sf * flash, rot + Math.PI / 4, '#ffffff', flash * 0.92)
    g.circle(pt.x, cy, 16 * sf * flash).fill({ color: 0xfff8dc, alpha: flash * 0.85 })
  }

  // 8 outward starburst spark streaks + diamond tips
  for (let k = 0; k < 8; k += 1) {
    const ang = p * 0.5 + (k * TAU) / 8
    const distR = 16 * sf + R * 0.85 * ease
    const cosA = Math.cos(ang)
    const sinA = Math.sin(ang) * 0.62
    const sx = pt.x + cosA * distR
    const sy = cy + sinA * distR
    fillDiamond(g, sx, sy, 3.2 * sf * fade, 5.2 * sf * fade, k % 2 === 0 ? gold : col, fade * 0.92)
    strokeLine(g, pt.x + cosA * distR * 0.55, cy + sinA * distR * 0.55, sx, sy, k % 2 === 0 ? '#ffffff' : gold, 1.8 * sf, fade * 0.72)
  }
}

export function drawChargeReleaseGlow(g, fx, pt, rx, sf, progress) {
  if (!isNum(pt?.x) || !isNum(pt?.y)) return
  const p = resolveFxProgress(fx, 0.42, progress)
  const fade = Math.pow(clamp(1 - p), 1.3)
  if (fade <= 0.01) return
  const col = fx?.color || '#ffd870'
  const R = Math.max(46 * sf, isNum(rx) ? rx : 58 * sf)
  drawAdditiveGlow(g, pt.x, pt.y - 22 * sf, R * (0.75 + 0.55 * p), col, 0.48 * fade)
  drawAdditiveGlow(g, pt.x, pt.y - 22 * sf, R * (0.48 + 0.35 * p), '#ffe49a', 0.44 * fade)
}
