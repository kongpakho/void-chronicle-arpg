// Skills v6 phase A: status looks on mobs (burn / shock / chill / frozen / mark)
// and the four reaction bursts (shatter / detonate / overload / melt).
//
// Everything here is stateless and procedural: particles are derived from
// (time, per-mob seed, index) every frame, so there is nothing to pool or age and
// no arrays are created in the draw loops (paths are built with moveTo/lineTo;
// only the style objects Pixi needs are allocated). The only per-actor memory is
// two WeakMaps (seed cache, freeze start) that allocate once per mob.
//
// Engine contract (all read defensively, a missing field just means "no status"):
//   mob.statuses = { burn?: {stacks, timer}, shock?: {...}, chill?: {...} }
//   mob.markTimer, mob.frozenTimer
//   engine.vfx { type:'reaction', reaction:'shatter'|'detonate'|'overload'|'melt', x, y, radius, color, duration, elapsed }

import { clamp, worldToScreen } from '../constants'
import { drawEllipseOutline, drawSegmentedArc, hashNoise } from './draw'
import { mixTint } from './mobState'

const TAU = Math.PI * 2

// Total status particles drawn per frame, and per mob.
const TOTAL_PARTICLE_CAP = 150
const PER_MOB_PARTICLE_CAP = 16

// Rough body box in px at depth scale 1 (height / half-width / feet ring radius).
const BODY = {
  boss: { h: 128, w: 52, feet: 50 },
  guardian: { h: 66, w: 30, feet: 28 },
  warden: { h: 62, w: 28, feet: 26 },
  hound: { h: 38, w: 28, feet: 23 },
  crawler: { h: 36, w: 24, feet: 20 },
  treasure_imp: { h: 38, w: 24, feet: 21 },
  default: { h: 42, w: 24, feet: 22 },
}

function bodyOf(mob) {
  return BODY[mob.kind] || BODY.default
}

function frac(x) {
  return x - Math.floor(x)
}

function h01(seed) {
  return (hashNoise(seed) + 1) * 0.5
}

// ---------------------------------------------------------------------------
// Status reading
// ---------------------------------------------------------------------------
const MAX_STACKS_SHOWN = 9
const SCRATCH = {
  burn: 0,
  shock: 0,
  chill: 0,
  burnT: 0,
  shockT: 0,
  chillT: 0,
  frozen: false,
  frozenT: 0,
  mark: false,
  markT: 0,
  any: false,
}

function stacksOf(entry) {
  if (!entry || typeof entry !== 'object') return 0
  if (typeof entry.timer === 'number' && entry.timer <= 0) return 0
  const n = entry.stacks
  if (typeof n === 'number') return n > 0 ? Math.min(MAX_STACKS_SHOWN, Math.floor(n)) : 0
  return 1
}

function timerOf(entry) {
  return entry && typeof entry.timer === 'number' ? entry.timer : 99
}

// Fills (and returns) a shared scratch object: callers must read it right away.
export function readMobStatus(mob, out = SCRATCH) {
  const st = mob ? mob.statuses : null
  out.burn = st ? stacksOf(st.burn) : 0
  out.shock = st ? stacksOf(st.shock) : 0
  out.chill = st ? stacksOf(st.chill) : 0
  out.burnT = out.burn ? timerOf(st.burn) : 0
  out.shockT = out.shock ? timerOf(st.shock) : 0
  out.chillT = out.chill ? timerOf(st.chill) : 0
  const frozenT = mob && typeof mob.frozenTimer === 'number' ? mob.frozenTimer : 0
  out.frozen = frozenT > 0
  out.frozenT = frozenT > 0 ? frozenT : 0
  const markT = mob && typeof mob.markTimer === 'number' ? mob.markTimer : 0
  out.mark = markT > 0
  out.markT = markT > 0 ? markT : 0
  out.any = out.burn > 0 || out.shock > 0 || out.chill > 0 || out.frozen || out.mark
  return out
}

// Sprite tint after status colouring: chill deepens to blue per stack, burn warms,
// shock flickers. `tint` is the tint the caller already picked.
export function statusSpriteTint(tint, s, time) {
  let t = tint
  if (s.burn > 0) t = mixTint(t, 0xff9a62, Math.min(0.28, 0.07 * s.burn))
  if (s.chill > 0) t = mixTint(t, 0x5f9cff, Math.min(0.55, 0.11 * s.chill))
  if (s.shock > 0 && frac(time * 9) < 0.2) t = mixTint(t, 0xfff6a8, 0.35)
  return t
}

// ---------------------------------------------------------------------------
// Per-mob caches (allocate once per mob object)
// ---------------------------------------------------------------------------
const seedCache = new WeakMap()
const freezeCache = new WeakMap()

function mobSeed(mob) {
  let sd = seedCache.get(mob)
  if (sd !== undefined) return sd
  const id = mob.id
  if (typeof id === 'number') {
    sd = id * 3.17
  } else {
    sd = 1
    const str = String(id ?? '')
    for (let i = 0; i < str.length; i += 1) sd = (sd * 31 + str.charCodeAt(i)) % 9973
  }
  seedCache.set(mob, sd)
  return sd
}

// 0..1 pop-in progress since the mob froze (resets if it was not frozen last frame).
function freezePop(mob, time) {
  let rec = freezeCache.get(mob)
  if (!rec) {
    rec = { since: time, seen: time }
    freezeCache.set(mob, rec)
  }
  if (time - rec.seen > 0.25 || time < rec.since) rec.since = time
  rec.seen = time
  return clamp((time - rec.since) / 0.18)
}

// ---------------------------------------------------------------------------
// Mob status visuals (world layer). `add` = additive Graphics, `norm` = normal blend.
// ---------------------------------------------------------------------------
function drawBurn(g, px, py, s, body, time, sd, stacks, nFlames, nEmbers) {
  const bw = body.w * s
  const bh = body.h * s
  const baseY = py - bh * 0.16
  // Low red heat glow
  g.ellipse(px, py - bh * 0.4, bw * 1.05, bh * 0.55).fill({ color: 0xff5a24, alpha: Math.min(0.2, 0.04 + stacks * 0.025) })
  for (let i = 0; i < nFlames; i += 1) {
    const k = sd + i * 7.31
    const speed = 0.85 + h01(k + 1) * 0.9
    const ph = frac(time * speed + h01(k + 2))
    const life = 1 - ph
    const ix = px + (h01(k + 3) - 0.5) * 1.7 * bw + Math.sin(time * 7 + i * 2.3) * 1.6 * s * ph
    const iy = baseY - h01(k + 4) * bh * 0.35 - ph * bh * 0.7
    const r = (2.2 + h01(k + 5) * 1.8 + stacks * 0.35) * s * (0.35 + life * 0.65)
    const col = ph < 0.45 ? 0xffa43a : 0xff5a24
    const a = 0.1 + 0.7 * life
    g.moveTo(ix - r, iy).lineTo(ix + r * 0.15, iy - r * 2.5).lineTo(ix + r, iy).closePath().fill({ color: col, alpha: a })
    g.circle(ix, iy, r).fill({ color: col, alpha: a })
    g.circle(ix, iy + r * 0.1, r * 0.5).fill({ color: 0xffe08a, alpha: 0.85 * life })
  }
  for (let i = 0; i < nEmbers; i += 1) {
    const k = sd + 91 + i * 5.77
    const ph = frac(time * (0.7 + h01(k + 1) * 0.6) + h01(k + 2))
    const life = 1 - ph
    const ex = px + (h01(k + 3) - 0.5) * 1.6 * bw + Math.sin(time * 3 + i * 1.9) * 4 * s
    const ey = py - bh * 0.3 - ph * bh * 1.15
    g.circle(ex, ey, (1 + h01(k + 4) * 0.9) * s * (0.4 + life * 0.6)).fill({ color: 0xffc861, alpha: 0.9 * life })
  }
}

function jaggedPath(g, x1, y1, x2, y2, seed, segs, amp) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.max(1, Math.hypot(dx, dy))
  const nx = -dy / len
  const ny = dx / len
  g.moveTo(x1, y1)
  for (let j = 1; j < segs; j += 1) {
    const t = j / segs
    const off = hashNoise(seed + j * 17.3) * amp * Math.sin(t * Math.PI)
    g.lineTo(x1 + dx * t + nx * off, y1 + dy * t + ny * off)
  }
  g.lineTo(x2, y2)
}

function drawJagged(g, x1, y1, x2, y2, seed, segs, amp, color, width, alpha) {
  jaggedPath(g, x1, y1, x2, y2, seed, segs, amp)
  g.stroke({ color, width, alpha })
}

function drawShock(g, px, py, s, body, time, sd, stacks, nArcs) {
  const bw = body.w * s
  const bh = body.h * s
  const cy = py - bh * 0.5
  const tick = Math.floor(time * 16)
  g.circle(px, cy, bw * 0.9).fill({ color: 0x6ceeff, alpha: 0.03 + stacks * 0.012 })
  for (let k = 0; k < nArcs; k += 1) {
    const ts = tick * 1.3 + sd + k * 5.1
    if (h01(ts) < 0.28) continue
    const a = h01(ts + 2.2) * TAU
    const x1 = px + Math.cos(a) * bw * 0.85
    const y1 = cy + Math.sin(a) * bh * 0.48
    const b = a + (h01(ts + 4.4) - 0.5) * 2.2
    const len = (9 + h01(ts + 6.6) * 10) * s
    const x2 = x1 + Math.cos(b) * len
    const y2 = y1 + Math.sin(b) * len * 0.8 - 3 * s
    drawJagged(g, x1, y1, x2, y2, ts * 3.1, 4, 5.5 * s, 0x35d6ff, 3.2 * s, 0.38)
    drawJagged(g, x1, y1, x2, y2, ts * 3.1, 4, 5.5 * s, 0xf2fdff, 1.2 * s, 0.95)
    g.circle(x2, y2, 1.6 * s).fill({ color: 0xffffff, alpha: 0.9 })
  }
}

function drawChillFeet(g, px, py, s, body, time, sd, stacks, nCrystals) {
  const feet = body.feet * s
  g.ellipse(px, py + 3 * s, feet * 1.05, feet * 0.4).fill({ color: 0x9fd8ff, alpha: 0.07 + stacks * 0.03 })
  drawEllipseOutline(g, px, py + 3 * s, feet * 1.05, feet * 0.4, '#bfeaff', 1.2 * s, 0.25 + stacks * 0.08)
  for (let k = 0; k < nCrystals; k += 1) {
    const a = (k / nCrystals) * TAU + sd * 0.7
    const hh = h01(sd + k * 3.3)
    const rr = feet * (0.78 + hh * 0.34)
    const x = px + Math.cos(a) * rr
    const y = py + 3 * s + Math.sin(a) * rr * 0.38
    const hgt = (5 + stacks * 1.6 + hh * 3) * s
    const wd = hgt * 0.26
    g.moveTo(x - wd, y).lineTo(x - wd * 0.4, y - hgt * 0.7).lineTo(x, y - hgt).lineTo(x + wd * 0.5, y - hgt * 0.65).lineTo(x + wd, y).closePath()
      .fill({ color: 0xbfeaff, alpha: 0.82 })
      .stroke({ color: 0xffffff, width: 1, alpha: 0.7 })
    g.moveTo(x - wd * 0.1, y).lineTo(x, y - hgt).lineTo(x + wd * 0.5, y - hgt * 0.65).lineTo(x + wd * 0.25, y).closePath()
      .fill({ color: 0x7fc4f2, alpha: 0.5 })
  }
}

// Faceted ice block: unit-ish outline (angle, radius multiplier) so the shell is not a perfect ellipse.
const SHELL_N = 9
const SHELL_ANG = new Float32Array(SHELL_N)
const SHELL_RAD = new Float32Array(SHELL_N)
;(() => {
  const jitter = [1.0, 0.9, 1.06, 0.94, 1.08, 0.92, 1.04, 0.9, 1.02]
  for (let i = 0; i < SHELL_N; i += 1) {
    SHELL_ANG[i] = (i / SHELL_N) * TAU - Math.PI / 2
    SHELL_RAD[i] = jitter[i]
  }
})()

function drawFrozenShell(norm, add, px, py, s, body, time, sd, frozenT, pop) {
  const bw = body.w * s * 1.12
  const bh = body.h * s
  const cy = py - bh * 0.5
  const rx = bw * (0.55 + 0.45 * pop)
  const ry = bh * 0.56 * (0.55 + 0.45 * pop)
  const crack = frozenT < 0.45 ? 1 - frozenT / 0.45 : 0
  const shimmer = 0.5 + 0.5 * Math.sin(time * 5 + sd)

  // Cold glow behind the block
  add.circle(px, cy, Math.max(rx, ry) * 1.15).fill({ color: 0x7fd8ff, alpha: 0.1 + shimmer * 0.06 })

  // Ice spikes at the base
  for (let k = 0; k < 5; k += 1) {
    const a = ((k + 0.5) / 5) * Math.PI
    const bx = px - Math.cos(a) * rx * 0.95
    const by = py + 2 * s + Math.sin(a) * 3 * s
    const hh = (7 + h01(sd + k * 2.9) * 7) * s * pop
    norm.moveTo(bx - 3 * s, by).lineTo(bx + (k - 2) * 0.8 * s, by - hh).lineTo(bx + 3 * s, by).closePath()
      .fill({ color: 0xd6f2ff, alpha: 0.85 })
      .stroke({ color: 0xffffff, width: 1, alpha: 0.6 })
  }

  // Shell body
  for (let i = 0; i < SHELL_N; i += 1) {
    const a = SHELL_ANG[i]
    const m = SHELL_RAD[i]
    const x = px + Math.cos(a) * rx * m
    const y = cy + Math.sin(a) * ry * m
    if (i === 0) norm.moveTo(x, y)
    else norm.lineTo(x, y)
  }
  norm.closePath().fill({ color: 0xbfe9ff, alpha: 0.3 + shimmer * 0.06 }).stroke({ color: 0xffffff, width: 1.8 * s, alpha: 0.78 })

  // Inner facets
  for (let i = 0; i < 3; i += 1) {
    const a0 = SHELL_ANG[i * 3]
    const a1 = SHELL_ANG[(i * 3 + 4) % SHELL_N]
    norm.moveTo(px + Math.cos(a0) * rx * SHELL_RAD[i * 3], cy + Math.sin(a0) * ry * SHELL_RAD[i * 3])
      .lineTo(px + Math.cos(a1) * rx * 0.4, cy + Math.sin(a1) * ry * 0.4)
      .stroke({ color: 0xffffff, width: 1, alpha: 0.28 })
  }

  // Upper-left shine
  norm.moveTo(px - rx * 0.62, cy - ry * 0.35)
    .lineTo(px - rx * 0.28, cy - ry * 0.72)
    .lineTo(px - rx * 0.16, cy - ry * 0.6)
    .lineTo(px - rx * 0.5, cy - ry * 0.22)
    .closePath()
    .fill({ color: 0xffffff, alpha: 0.42 + shimmer * 0.2 })

  // Cracks as the freeze runs out
  if (crack > 0) {
    for (let k = 0; k < 3; k += 1) {
      const a = h01(sd + k * 4.7) * TAU
      jaggedPath(norm, px, cy, px + Math.cos(a) * rx * 0.95, cy + Math.sin(a) * ry * 0.95, sd + k * 13.1, 4, 4 * s)
      norm.stroke({ color: 0xffffff, width: 1.4 * s, alpha: 0.9 * crack })
    }
  }
}

// Draws every status visual for the living mobs.
export function renderMobStatusFx(add, norm, w, h, engine, time) {
  const mobs = engine.mobs
  if (!mobs || mobs.length === 0) return
  const camera = engine.camera || { x: 50, y: 50 }
  const sf = clamp(Math.min(w, h) / 760, 0.72, 1.35)

  let nStatus = 0
  for (let i = 0; i < mobs.length; i += 1) {
    const m = mobs[i]
    if (!m || !(m.hp > 0) || m.alive === false) continue
    if (!m.statuses && !(m.frozenTimer > 0)) continue
    const st = readMobStatus(m)
    if (st.burn > 0 || st.shock > 0 || st.chill > 0 || st.frozen) nStatus += 1
  }
  if (nStatus === 0) return
  const allot = Math.max(3, Math.min(PER_MOB_PARTICLE_CAP, Math.floor(TOTAL_PARTICLE_CAP / nStatus)))

  for (let i = 0; i < mobs.length; i += 1) {
    const mob = mobs[i]
    if (!mob || !(mob.hp > 0) || mob.alive === false) continue
    if (!mob.statuses && !(mob.frozenTimer > 0)) continue
    const st = readMobStatus(mob)
    if (st.burn + st.shock + st.chill === 0 && !st.frozen) continue
    const p = worldToScreen(mob.x, mob.y, w, h, camera)
    if (p.x < -90 || p.x > w + 90 || p.y < -60 || p.y > h + 220) continue
    const s = (0.86 + clamp(p.y / h) * 0.24) * sf
    const body = bodyOf(mob)
    const sd = mobSeed(mob)

    const nFlames = st.burn ? Math.min(2 + st.burn * 2, 10) : 0
    const nEmbers = st.burn ? Math.min(st.burn, 4) : 0
    const nArcs = st.shock ? Math.min(1 + st.shock, 4) : 0
    const nCrystals = st.chill ? Math.min(2 + st.chill, 7) : 0
    const need = nFlames + nEmbers + nArcs * 2 + nCrystals
    const k = need > allot ? allot / need : 1
    const stacksBurn = st.burn
    const stacksShock = st.shock
    const stacksChill = st.chill
    const frozen = st.frozen
    const frozenT = st.frozenT

    if (stacksChill > 0 || frozen) {
      drawChillFeet(norm, p.x, p.y, s, body, time, sd, Math.max(stacksChill, frozen ? 5 : 0), frozen ? Math.max(3, Math.floor(nCrystals * k)) : Math.max(1, Math.floor(nCrystals * k)))
    }
    if (stacksBurn > 0) {
      drawBurn(add, p.x, p.y, s, body, time, sd, stacksBurn, Math.max(1, Math.floor(nFlames * k)), Math.max(1, Math.floor(nEmbers * k)))
    }
    if (stacksShock > 0) {
      drawShock(add, p.x, p.y, s, body, time, sd, stacksShock, Math.max(1, Math.floor(nArcs * k)))
    }
    if (frozen) {
      drawFrozenShell(norm, add, p.x, p.y, s, body, time, sd, frozenT, freezePop(mob, time))
    }
  }
}

// ---------------------------------------------------------------------------
// HP-bar pips. Returns the new "top" y for labels placed above the bar.
// Row (left to right): mark, burn, shock, chill, frozen. Stack count = dots under the icon.
// ---------------------------------------------------------------------------
const COS60 = Math.cos(Math.PI / 3)
const SIN60 = Math.sin(Math.PI / 3)

function pipBack(g, x, iy, r, sf) {
  g.roundRect(x - r * 1.35, iy - r * 1.35, r * 2.7, r * 2.7, 2 * sf).fill({ color: 0x070812, alpha: 0.72 })
}

function pipDots(g, x, y, n, color, sf) {
  const shown = Math.min(5, n)
  const gap = 3.1 * sf
  const x0 = x - ((shown - 1) * gap) / 2
  for (let i = 0; i < shown; i += 1) g.circle(x0 + i * gap, y, 1.15 * sf).fill({ color, alpha: 0.95 })
}

export function drawStatusPips(g, cx, topY, sf, time, st) {
  let count = 0
  if (st.mark) count += 1
  if (st.burn > 0) count += 1
  if (st.shock > 0) count += 1
  if (st.chill > 0) count += 1
  if (st.frozen) count += 1
  if (count === 0) return topY

  const r = 4.4 * sf
  const step = 13 * sf
  const iy = topY - 3.4 * sf - 2.2 * sf - r * 1.1
  const dotY = topY - 2.6 * sf
  let x = cx - ((count - 1) * step) / 2

  if (st.mark) {
    const a = st.markT < 1 ? 0.5 + 0.5 * Math.sin(time * 18) : 1
    const pr = r * (1 + Math.sin(time * 7) * 0.12)
    pipBack(g, x, iy, r, sf)
    g.moveTo(x, iy - pr * 1.1).lineTo(x + pr * 0.8, iy).lineTo(x, iy + pr * 1.1).lineTo(x - pr * 0.8, iy).closePath()
      .fill({ color: 0xb96eff, alpha: 0.95 * a })
      .stroke({ color: 0xf2dcff, width: 1.1, alpha: a })
    x += step
  }
  if (st.burn > 0) {
    const a = st.burnT < 1 ? 0.5 + 0.5 * Math.sin(time * 18) : 1
    pipBack(g, x, iy, r, sf)
    g.circle(x, iy + r * 0.3, r * 0.72).fill({ color: 0xff7a30, alpha: a })
    g.moveTo(x - r * 0.72, iy + r * 0.2).lineTo(x + r * 0.1, iy - r * 1.25).lineTo(x + r * 0.72, iy + r * 0.2).closePath().fill({ color: 0xff7a30, alpha: a })
    g.circle(x, iy + r * 0.45, r * 0.34).fill({ color: 0xffe08a, alpha: a })
    pipDots(g, x, dotY, st.burn, 0xffb066, sf)
    x += step
  }
  if (st.shock > 0) {
    const a = st.shockT < 1 ? 0.5 + 0.5 * Math.sin(time * 18) : 1
    pipBack(g, x, iy, r, sf)
    g.moveTo(x + r * 0.3, iy - r * 1.15).lineTo(x - r * 0.7, iy + r * 0.1).lineTo(x - r * 0.05, iy + r * 0.1)
      .lineTo(x - r * 0.3, iy + r * 1.15).lineTo(x + r * 0.75, iy - r * 0.2).lineTo(x + r * 0.1, iy - r * 0.2).closePath()
      .fill({ color: 0xfff2a0, alpha: a })
      .stroke({ color: 0x4fdcff, width: 1, alpha: a })
    pipDots(g, x, dotY, st.shock, 0x7deeff, sf)
    x += step
  }
  if (st.chill > 0) {
    const a = st.chillT < 1 ? 0.5 + 0.5 * Math.sin(time * 18) : 1
    pipBack(g, x, iy, r, sf)
    const lr = r * 1.05
    g.moveTo(x - lr, iy).lineTo(x + lr, iy).stroke({ color: 0x9fdcff, width: 1.5 * sf, alpha: a })
    g.moveTo(x - lr * COS60, iy - lr * SIN60).lineTo(x + lr * COS60, iy + lr * SIN60).stroke({ color: 0x9fdcff, width: 1.5 * sf, alpha: a })
    g.moveTo(x + lr * COS60, iy - lr * SIN60).lineTo(x - lr * COS60, iy + lr * SIN60).stroke({ color: 0x9fdcff, width: 1.5 * sf, alpha: a })
    g.circle(x, iy, 1.3 * sf).fill({ color: 0xffffff, alpha: a })
    pipDots(g, x, dotY, st.chill, 0xbfe8ff, sf)
    x += step
  }
  if (st.frozen) {
    const a = st.frozenT < 0.45 ? 0.5 + 0.5 * Math.sin(time * 22) : 1
    pipBack(g, x, iy, r, sf)
    g.moveTo(x, iy - r * 1.15).lineTo(x + r * 0.95, iy - r * 0.55).lineTo(x + r * 0.95, iy + r * 0.55)
      .lineTo(x, iy + r * 1.15).lineTo(x - r * 0.95, iy + r * 0.55).lineTo(x - r * 0.95, iy - r * 0.55).closePath()
      .fill({ color: 0xcfeeff, alpha: 0.85 * a })
      .stroke({ color: 0xffffff, width: 1.2 * sf, alpha: a })
  }
  return topY - (3.4 + 2.2 + r * 2.2 + 3) * sf
}

// ---------------------------------------------------------------------------
// Reaction bursts (additive layer). `p` = screen point of the burst on the ground.
// ---------------------------------------------------------------------------
function easeOut3(t) {
  const u = 1 - t
  return 1 - u * u * u
}

function easeOut4(t) {
  const u = 1 - t
  return 1 - u * u * u * u
}

function drawShatter(g, p, rx, ry, sf, prog, seed) {
  const e = easeOut3(prog)
  const fade = 1 - prog
  const cy = p.y - 22 * sf
  // White flash
  if (prog < 0.3) {
    const a = 1 - prog / 0.3
    g.circle(p.x, cy, rx * 0.5 * (0.6 + prog * 2.4)).fill({ color: 0xcfefff, alpha: 0.4 * a })
    g.circle(p.x, cy, rx * 0.3 * (0.6 + prog * 2)).fill({ color: 0xffffff, alpha: 0.85 * a })
  }
  drawEllipseOutline(g, p.x, p.y, rx * (0.2 + 0.85 * e), ry * (0.2 + 0.85 * e), '#bfeaff', 3 * sf, fade * 0.9)
  drawEllipseOutline(g, p.x, p.y, rx * (0.14 + 0.62 * e), ry * (0.14 + 0.62 * e), '#ffffff', 1.4 * sf, fade * 0.7)
  // Ice shards bursting outward
  const N = 16
  const alpha = Math.pow(fade, 0.7)
  for (let k = 0; k < N; k += 1) {
    const hh = h01(seed + k * 3.7)
    const h2 = h01(seed + k * 5.3 + 1)
    const a = (k / N) * TAU + hh * 0.4
    const dist = e * (0.3 + 0.7 * h2)
    const px = p.x + Math.cos(a) * rx * dist * 0.9
    const py = cy + Math.sin(a) * ry * dist * 0.9 - Math.sin(prog * Math.PI) * (16 + 22 * hh) * sf + prog * prog * 16 * sf
    const size = (5 + 6 * h2) * sf * (1 - prog * 0.55)
    const rot = a + prog * (hh - 0.5) * 6
    const tx = px + Math.cos(rot) * size * 1.7
    const ty = py + Math.sin(rot) * size * 1.4
    g.moveTo(tx, ty)
      .lineTo(px + Math.cos(rot + 1.9) * size * 0.55, py + Math.sin(rot + 1.9) * size * 0.45)
      .lineTo(px + Math.cos(rot - 1.9) * size * 0.55, py + Math.sin(rot - 1.9) * size * 0.45)
      .closePath()
      .fill({ color: k % 3 === 0 ? 0xffffff : 0xa8e4ff, alpha: alpha * 0.95 })
      .stroke({ color: 0xffffff, width: 1, alpha: alpha * 0.6 })
  }
  // Rising frost glints
  for (let k = 0; k < 6; k += 1) {
    const hh = h01(seed + k * 9.1)
    const gx = p.x + (hh - 0.5) * rx * 1.4
    const gy = cy - prog * (14 + hh * 26) * sf
    g.circle(gx, gy, 1.6 * sf * fade + 0.4).fill({ color: 0xffffff, alpha: fade * 0.8 })
  }
}

function drawDetonate(g, p, rx, ry, sf, prog, seed, color) {
  const e = easeOut3(prog)
  const fade = 1 - prog
  const cy = p.y - 16 * sf
  // Fireball core
  if (prog < 0.5) {
    const t = prog / 0.5
    const r = rx * 0.5 * (0.4 + t * 0.9)
    g.circle(p.x, cy, r).fill({ color: 0xff6a24, alpha: 0.5 * (1 - t) })
    g.circle(p.x, cy, r * 0.62).fill({ color: 0xffc04a, alpha: 0.75 * (1 - t) })
    g.circle(p.x, cy, r * 0.3).fill({ color: 0xffffff, alpha: 0.6 * (1 - t) * (1 - t) })
  }
  // Explosion rings on the ground
  drawEllipseOutline(g, p.x, p.y, rx * (0.15 + 0.95 * e), ry * (0.15 + 0.95 * e), color, 4.2 * sf, fade * 0.95)
  drawEllipseOutline(g, p.x, p.y, rx * (0.12 + 0.78 * e), ry * (0.12 + 0.78 * e), '#ffe07a', 2.2 * sf, fade * 0.9)
  drawSegmentedArc(g, p.x, p.y, rx * (0.2 + 1.05 * e), ry * (0.2 + 1.05 * e), prog * 3, prog * 3 + TAU, '#ff3a1a', 2.4 * sf, fade * 0.7, 20)
  // Flame tongues
  const tongues = 8
  const lift = Math.sin(prog * Math.PI)
  for (let k = 0; k < tongues; k += 1) {
    const hh = h01(seed + k * 4.1)
    const a = (k / tongues) * TAU + hh * 0.5
    const bx = p.x + Math.cos(a) * rx * 0.62 * e
    const by = p.y + Math.sin(a) * ry * 0.62 * e
    const hgt = (14 + 16 * hh) * sf * lift
    const wd = (4 + 3 * hh) * sf
    g.moveTo(bx - wd, by).lineTo(bx + (hh - 0.5) * 6 * sf, by - hgt).lineTo(bx + wd, by).closePath().fill({ color: 0xff7a30, alpha: fade * 0.7 })
  }
  // Scattering embers (arc out and fall back)
  const N = 22
  for (let k = 0; k < N; k += 1) {
    const hh = h01(seed + k * 2.9)
    const h2 = h01(seed + k * 6.1 + 3)
    const a = (k / N) * TAU + hh
    const dist = easeOut3(prog) * (0.35 + 0.8 * h2)
    const ex = p.x + Math.cos(a) * rx * dist * 1.1
    const ey = p.y + Math.sin(a) * ry * dist * 1.1 - Math.sin(prog * Math.PI) * (18 + 34 * hh) * sf + prog * prog * 24 * sf
    const r = (2.2 + 1.8 * h2) * sf * (1 - prog * 0.65)
    const col = k % 3 === 0 ? 0xffffff : k % 3 === 1 ? 0xffd27a : 0xff7a30
    g.circle(ex, ey, r).fill({ color: col, alpha: Math.pow(fade, 0.8) })
  }
}

function drawOverload(g, p, rx, ry, sf, prog, seed) {
  const e = easeOut4(prog)
  const fade = 1 - prog
  const cy = p.y - 20 * sf
  // Core flash: purple outside, orange middle, white centre
  if (prog < 0.36) {
    const a = 1 - prog / 0.36
    const r = rx * 0.5 * (0.5 + prog * 2.2)
    g.circle(p.x, cy, r).fill({ color: 0xa04cff, alpha: 0.5 * a })
    g.circle(p.x, cy, r * 0.62).fill({ color: 0xff9a3c, alpha: 0.7 * a })
    g.circle(p.x, cy, r * 0.28).fill({ color: 0xffffff, alpha: 0.85 * a })
  }
  // Knockback rings
  drawEllipseOutline(g, p.x, p.y, rx * (0.18 + 0.95 * e), ry * (0.18 + 0.95 * e), '#b45cff', 5.4 * sf, fade * 0.95)
  drawEllipseOutline(g, p.x, p.y, rx * (0.14 + 0.78 * e), ry * (0.14 + 0.78 * e), '#ff9a3c', 2.6 * sf, fade * 0.95)
  drawSegmentedArc(g, p.x, p.y, rx * (0.2 + 1.08 * e), ry * (0.2 + 1.08 * e), -prog * 4, -prog * 4 + TAU, '#e7c4ff', 2 * sf, fade * 0.75, 22)
  // Radial knockback streaks
  const R = 12
  for (let k = 0; k < R; k += 1) {
    const a = (k / R) * TAU + h01(seed + k) * 0.25
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const r0 = 0.62 * e
    const r1 = 0.62 * e + 0.32 * (0.4 + 0.6 * fade) * (0.6 + 0.4 * h01(seed + k * 2.3))
    g.moveTo(p.x + ca * rx * r0, p.y + sa * ry * r0)
      .lineTo(p.x + ca * rx * r1, p.y + sa * ry * r1)
      .stroke({ color: k % 2 === 0 ? 0xb45cff : 0xff9a3c, width: 2 * sf, alpha: fade * 0.85 })
  }
  // Electric arms from the centre
  const tick = Math.floor(prog * 16)
  const ARMS = 7
  for (let k = 0; k < ARMS; k += 1) {
    const a = (k / ARMS) * TAU + h01(seed + k * 1.7) * 0.5
    const len = 0.95 * e
    const x2 = p.x + Math.cos(a) * rx * len
    const y2 = p.y + Math.sin(a) * ry * len - 14 * sf * (1 - prog)
    const sd = seed + tick * 7.7 + k * 13.3
    drawJagged(g, p.x, cy, x2, y2, sd, 5, 9 * sf, 0xa04cff, 4.2 * sf, fade * 0.5)
    drawJagged(g, p.x, cy, x2, y2, sd, 5, 9 * sf, 0xffb060, 1.8 * sf, fade * 0.95)
  }
}

function drawMelt(g, p, rx, ry, sf, prog, seed) {
  const e = easeOut3(prog)
  const fade = 1 - prog
  const cy = p.y - 20 * sf
  // Dual-colour flash
  if (prog < 0.3) {
    const a = 1 - prog / 0.3
    g.circle(p.x - rx * 0.1, cy, rx * 0.34 * (0.6 + prog * 2)).fill({ color: 0xff8a3c, alpha: 0.5 * a })
    g.circle(p.x + rx * 0.1, cy, rx * 0.34 * (0.6 + prog * 2)).fill({ color: 0x4fb6ff, alpha: 0.5 * a })
  }
  drawEllipseOutline(g, p.x, p.y, rx * (0.2 + 0.8 * e), ry * (0.2 + 0.8 * e), '#ff9a50', 2.4 * sf, fade * 0.75)
  drawEllipseOutline(g, p.x, p.y, rx * (0.14 + 0.6 * e), ry * (0.14 + 0.6 * e), '#6cc4ff', 2 * sf, fade * 0.75)
  // Orange / blue swirl arms
  const SEG = 16
  const rot = prog * 5 + seed * 0.01
  for (let arm = 0; arm < 2; arm += 1) {
    const widths = arm === 0 ? 0xff8a3c : 0x4fb6ff
    for (let pass = 0; pass < 2; pass += 1) {
      for (let j = 0; j <= SEG; j += 1) {
        const t = j / SEG
        const ang = rot + arm * Math.PI + t * TAU * 1.15
        const r = (0.12 + 0.85 * t) * (0.35 + 0.65 * e)
        const x = p.x + Math.cos(ang) * rx * 0.85 * r
        const y = p.y + Math.sin(ang) * ry * 0.85 * r - t * (8 + 18 * prog) * sf
        if (j === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      if (pass === 0) g.stroke({ color: widths, width: 4.6 * sf, alpha: fade * 0.8 })
      else g.stroke({ color: arm === 0 ? 0xffe0b0 : 0xd8f2ff, width: 1.6 * sf, alpha: fade * 0.75 })
    }
  }
  // Steam puffs
  const PUFFS = 9
  for (let k = 0; k < PUFFS; k += 1) {
    const hh = h01(seed + k * 3.9)
    const h2 = h01(seed + k * 7.7 + 2)
    const d = hh * 0.4
    const q = clamp((prog - d) / (1 - d))
    if (q <= 0) continue
    const x = p.x + (h2 - 0.5) * rx * 1.3 + Math.sin(q * 4 + k) * 4 * sf
    const y = cy - q * (26 + 30 * hh) * sf
    const r = (8 + 14 * q) * sf * (0.7 + 0.5 * hh)
    const a = Math.sin(q * Math.PI) * 0.22
    g.circle(x, y, r).fill({ color: 0xe6f4ff, alpha: a })
    g.circle(x, y, r * 0.55).fill({ color: 0xffffff, alpha: a * 0.7 })
  }
}

// Draws one engine.vfx entry of type 'reaction' into the additive layer.
export function drawReactionFx(g, fx, p, w, h, sf, prog) {
  const rWorld = typeof fx.radius === 'number' && fx.radius > 0 ? fx.radius : 10
  const rx = Math.max(30 * sf, (rWorld / 100) * w)
  const ry = Math.max(30 * sf * (h / Math.max(1, w)), (rWorld / 100) * h)
  const seed = (fx.x || 0) * 12.9898 + (fx.y || 0) * 78.233
  switch (fx.reaction) {
    case 'shatter':
      drawShatter(g, p, rx, ry, sf, prog, seed)
      break
    case 'detonate':
      drawDetonate(g, p, rx, ry, sf, prog, seed, fx.color || '#ff7a30')
      break
    case 'overload':
      drawOverload(g, p, rx, ry, sf, prog, seed)
      break
    case 'melt':
      drawMelt(g, p, rx, ry, sf, prog, seed)
      break
    default: {
      const e = easeOut3(prog)
      drawEllipseOutline(g, p.x, p.y, rx * (0.2 + 0.8 * e), ry * (0.2 + 0.8 * e), fx.color || '#ffffff', 3 * sf, (1 - prog) * 0.9)
    }
  }
}
