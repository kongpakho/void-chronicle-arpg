// Low-level Pixi Graphics drawing helpers shared by the arena renderer.

const COLOR_CACHE = new Map()

export function parseColor(value, fallback = 0xffffff) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (!value || typeof value !== 'string') return fallback
  let cached = COLOR_CACHE.get(value)
  if (cached !== undefined) return cached
  const clean = value.trim().replace('#', '')
  const parsed = Number.parseInt(clean.slice(0, 6), 16)
  cached = Number.isFinite(parsed) ? parsed : fallback
  COLOR_CACHE.set(value, cached)
  return cached
}

export function drawPolygon(g, points, fillColor, fillAlpha = 1, strokeColor = null, strokeWidth = 1, strokeAlpha = null) {
  if (!points || points.length < 3) return
  const flat = points.flatMap(([x, y]) => [x, y])
  if (fillColor != null && fillAlpha > 0) {
    g.poly(flat).fill({ color: parseColor(fillColor), alpha: fillAlpha })
  }
  if (strokeColor != null) {
    g.poly(flat).stroke({
      color: parseColor(strokeColor),
      width: strokeWidth,
      alpha: strokeAlpha ?? Math.min(1, fillAlpha + 0.22),
    })
  }
}

export function drawPolyline(g, points, color, width = 1, alpha = 1) {
  if (!points || points.length < 2 || alpha <= 0) return
  g.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i += 1) {
    g.lineTo(points[i][0], points[i][1])
  }
  g.stroke({ color: parseColor(color), width, alpha })
}

export function drawSegmentedArc(g, cx, cy, rx, ry, start, end, color, width = 1.5, alpha = 1, segments = 18) {
  if (alpha <= 0 || rx <= 0 || ry <= 0) return
  const total = Math.max(2, segments)
  const hexColor = parseColor(color)
  for (let i = 0; i < total; i += 2) {
    const a0 = start + ((end - start) * i) / total
    const a1 = start + ((end - start) * Math.min(total, i + 1.38)) / total
    const steps = 5
    g.moveTo(cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry)
    for (let s = 1; s <= steps; s += 1) {
      const a = a0 + ((a1 - a0) * s) / steps
      g.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)
    }
    g.stroke({ color: hexColor, width, alpha })
  }
}

export function drawEllipseOutline(g, cx, cy, rx, ry, color, width = 1.5, alpha = 1) {
  if (alpha <= 0 || rx <= 0 || ry <= 0) return
  g.ellipse(cx, cy, rx, ry).stroke({ color: parseColor(color), width, alpha })
}

export function drawAdditiveGlow(g, x, y, radius, color, alpha = 0.26) {
  if (alpha <= 0 || radius <= 0) return
  const c = parseColor(color)
  g.circle(x, y, radius).fill({ color: c, alpha: alpha * 0.42 })
  g.circle(x, y, radius * 0.56).fill({ color: c, alpha: alpha * 0.65 })
  g.circle(x, y, radius * 0.24).fill({ color: 0xffffff, alpha: alpha * 0.35 })
}

export function drawFourPointStar(g, x, y, outerR, innerR, rot, color, alpha = 1) {
  const pts = []
  for (let i = 0; i < 8; i += 1) {
    const a = rot + (i * Math.PI) / 4
    const r = i % 2 === 0 ? outerR : innerR
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r])
  }
  drawPolygon(g, pts, color, alpha)
}

export function drawCrescentArc(g, cx, cy, rx, ry, startAngle, endAngle, innerRatio, color, alpha, steps = 16) {
  if (alpha <= 0) return
  const pts = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    const a = startAngle + (endAngle - startAngle) * t
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry])
  }
  for (let i = steps; i >= 0; i -= 1) {
    const t = i / steps
    const edgeTaper = Math.sin(t * Math.PI)
    const rScale = 1 - (1 - innerRatio) * edgeTaper
    const a = startAngle + (endAngle - startAngle) * t
    pts.push([cx + Math.cos(a) * rx * rScale, cy + Math.sin(a) * ry * rScale])
  }
  drawPolygon(g, pts, color, alpha)
}

export function hashNoise(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
  return (x - Math.floor(x)) * 2 - 1
}
