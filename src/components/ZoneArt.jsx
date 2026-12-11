import React, { useMemo } from 'react'
import { getZoneTheme } from '../game/constants.js'

// Procedural zone illustrations (pure SVG, no image assets): a layered landscape per zone
// theme, drawn from ZONE_THEMES colours with a fixed seed so every render is identical.

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const W = 400
const H = 132

// Ridge line across the banner: base height + layered sine noise, closed to the bottom.
function ridgePath(rand, base, amp, roughness, step = 10) {
  const phases = [rand() * 6.28, rand() * 6.28, rand() * 6.28]
  let d = `M0 ${H}`
  for (let x = 0; x <= W; x += step) {
    const y =
      base -
      amp *
        (0.55 * Math.sin(x / 61 + phases[0]) +
          0.3 * Math.sin(x / 23 + phases[1]) +
          roughness * Math.sin(x / 7.3 + phases[2]) +
          (rand() - 0.5) * roughness * 0.8)
    d += ` L${x} ${y.toFixed(1)}`
  }
  return `${d} L${W} ${H} Z`
}

function stars(rand, n) {
  return Array.from({ length: n }, (_, i) => ({
    x: rand() * W,
    y: rand() * H * 0.55,
    r: 0.4 + rand() * 1.1,
    d: (rand() * 4).toFixed(2),
    k: i,
  }))
}

// ---------------------------------------------------------------- landmarks per theme
function ObsidianLandmarks({ t, rand, id }) {
  const spires = [
    [70, 34, 16],
    [96, 52, 11],
    [300, 28, 18],
    [330, 50, 12],
    [352, 62, 9],
  ]
  const shards = Array.from({ length: 7 }, () => [40 + rand() * 320, 18 + rand() * 40, 3 + rand() * 4])
  return (
    <g>
      {spires.map(([x, top, half], i) => (
        <g key={i}>
          <polygon
            points={`${x - half},${H - 18} ${x - half * 0.25},${top} ${x + half * 0.15},${top - 6} ${x + half},${H - 18}`}
            fill={`url(#${id}-crystal)`}
            opacity="0.92"
          />
          <polyline
            points={`${x - half * 0.25},${top} ${x + half * 0.05},${H - 22}`}
            stroke={t.riftB}
            strokeWidth="0.8"
            opacity="0.7"
          />
        </g>
      ))}
      {shards.map(([x, y, s], i) => (
        <polygon
          key={`s${i}`}
          className="zone-art-float"
          style={{ animationDelay: `${(i * 0.7).toFixed(1)}s` }}
          points={`${x},${y - s} ${x + s * 0.55},${y} ${x},${y + s * 1.1} ${x - s * 0.55},${y}`}
          fill={i % 2 ? t.riftC : t.riftA}
          opacity="0.85"
        />
      ))}
      <path
        d={`M150 ${H} L176 ${H - 14} L196 ${H - 8} L214 ${H - 20} L240 ${H}`}
        fill="none"
        stroke={t.riftB}
        strokeWidth="2"
        filter={`url(#${id}-glow)`}
      />
    </g>
  )
}

function AzureLandmarks({ t, id }) {
  const pillars = [
    [58, 40, 14, 0],
    [92, 58, 10, 1],
    [306, 46, 13, 1],
    [342, 30, 15, 0],
  ]
  return (
    <g>
      <ellipse cx="200" cy="44" rx="58" ry="14" fill="none" stroke={t.riftB} strokeWidth="1.6" opacity="0.8" filter={`url(#${id}-glow)`} />
      <ellipse cx="200" cy="44" rx="44" ry="9" fill="none" stroke={t.riftA} strokeWidth="1" strokeDasharray="5 4" className="zone-art-spin" />
      <circle cx="200" cy="44" r="5" fill={t.riftB} filter={`url(#${id}-glow)`} />
      {pillars.map(([x, top, wd, broken], i) => (
        <g key={i}>
          <rect x={x - wd / 2} y={top} width={wd} height={H - top} fill={`url(#${id}-stone)`} />
          <rect x={x - wd / 2 - 3} y={top - 4} width={wd + 6} height="5" fill={t.gridA} opacity="0.55" />
          {broken ? (
            <polygon points={`${x - wd / 2},${top} ${x},${top - 9} ${x + wd / 2},${top - 2}`} fill={`url(#${id}-stone)`} />
          ) : null}
          <line x1={x} y1={top + 6} x2={x} y2={H} stroke={t.riftA} strokeWidth="0.8" opacity="0.6" />
        </g>
      ))}
      <path d={`M120 ${H} L150 ${H - 30} L178 ${H - 24} L206 ${H - 40} L232 ${H - 28} L262 ${H}`} fill="none" stroke={t.riftB} strokeWidth="1.6" filter={`url(#${id}-glow)`} />
    </g>
  )
}

function CrimsonLandmarks({ t, rand, id }) {
  const embers = Array.from({ length: 14 }, () => [60 + rand() * 280, 40 + rand() * 70, 0.6 + rand() * 1.4])
  return (
    <g>
      <polygon points={`120,${H} 182,36 200,42 214,34 280,${H}`} fill={`url(#${id}-stone)`} />
      <path d="M190 40 Q200 22 210 38" fill={t.riftB} opacity="0.9" filter={`url(#${id}-glow)`} />
      <path
        d={`M200 42 C 196 70, 214 82, 204 ${H}`}
        fill="none"
        stroke={`url(#${id}-lava)`}
        strokeWidth="4"
        filter={`url(#${id}-glow)`}
      />
      <path d={`M0 ${H - 8} C 80 ${H - 16}, 140 ${H - 2}, 210 ${H - 10} S 340 ${H - 4}, 400 ${H - 12}`} fill="none" stroke={`url(#${id}-lava)`} strokeWidth="3" opacity="0.9" filter={`url(#${id}-glow)`} />
      {embers.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 3 ? t.riftB : t.riftA} className="zone-art-rise" style={{ animationDelay: `${(i * 0.37).toFixed(2)}s` }} />
      ))}
    </g>
  )
}

function EmeraldLandmarks({ t, id }) {
  return (
    <g>
      {/* crashed hull */}
      <path d={`M60 ${H - 10} L120 ${H - 48} L240 ${H - 56} L300 ${H - 40} L262 ${H - 26} L140 ${H - 20} Z`} fill={`url(#${id}-stone)`} />
      <path d={`M120 ${H - 48} L240 ${H - 56} L250 ${H - 46} L128 ${H - 40} Z`} fill={t.gridA} opacity="0.25" />
      {[150, 176, 202, 228].map((x, i) => (
        <rect key={i} x={x} y={H - 46} width="10" height="5" rx="1.5" fill={t.riftB} opacity="0.85" className="zone-art-blink" style={{ animationDelay: `${i * 0.5}s` }} />
      ))}
      <line x1="300" y1={H - 40} x2="330" y2={H - 76} stroke={t.gridA} strokeWidth="2" />
      <circle cx="330" cy={H - 78} r="3" fill={t.riftC} className="zone-art-blink" filter={`url(#${id}-glow)`} />
      {/* broken antenna mast */}
      <path d={`M340 ${H} L346 ${H - 64} L352 ${H - 60} L350 ${H}`} fill={`url(#${id}-stone)`} />
      <path d={`M30 ${H} L44 ${H - 30} L52 ${H - 26} L58 ${H}`} fill={`url(#${id}-stone)`} />
    </g>
  )
}

const LANDMARKS = {
  'obsidian-rift': ObsidianLandmarks,
  'azure-fault': AzureLandmarks,
  'crimson-abyss': CrimsonLandmarks,
  'emerald-ruins': EmeraldLandmarks,
}

/**
 * Zone banner. themeIndex 1..4 (EXPLORE_ZONES[].themeIndex). locked darkens it and shows a
 * seal; cleared adds a small boss-cleared crest.
 */
export default function ZoneArt({ themeIndex = 1, locked = false, cleared = false, className = '' }) {
  const t = getZoneTheme(themeIndex)
  const id = `za-${t.id}`
  const layers = useMemo(() => {
    const rand = mulberry32(1000 + themeIndex * 97)
    return {
      stars: stars(rand, 46),
      far: ridgePath(rand, H - 46, 16, 0.25),
      mid: ridgePath(rand, H - 28, 12, 0.4, 8),
      near: ridgePath(rand, H - 10, 6, 0.6, 6),
      rand,
    }
  }, [themeIndex])
  const Landmarks = LANDMARKS[t.id] || ObsidianLandmarks
  const planetX = 60 + ((themeIndex * 89) % 280)

  return (
    <div className={`zone-art ${locked ? 'locked' : ''} ${className}`.trim()} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={t.bg} />
            <stop offset="0.65" stopColor={t.nebulaA} />
            <stop offset="1" stopColor={t.nebulaB} />
          </linearGradient>
          <radialGradient id={`${id}-neb`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor={t.riftA} stopOpacity="0.45" />
            <stop offset="1" stopColor={t.riftA} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}-planet`} cx="0.35" cy="0.35" r="0.75">
            <stop offset="0" stopColor={t.riftC} />
            <stop offset="0.6" stopColor={t.nebulaB} />
            <stop offset="1" stopColor={t.bg} />
          </radialGradient>
          <linearGradient id={`${id}-crystal`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={t.riftC} />
            <stop offset="0.5" stopColor={t.riftA} />
            <stop offset="1" stopColor={t.bg} />
          </linearGradient>
          <linearGradient id={`${id}-stone`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={t.nebulaB} />
            <stop offset="1" stopColor={t.bg} />
          </linearGradient>
          <linearGradient id={`${id}-lava`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={t.riftA} />
            <stop offset="0.5" stopColor={t.riftB} />
            <stop offset="1" stopColor={t.riftA} />
          </linearGradient>
          <radialGradient id={`${id}-vig`} cx="0.5" cy="0.45" r="0.75">
            <stop offset="0.6" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.55" />
          </radialGradient>
          <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width={W} height={H} fill={`url(#${id}-sky)`} />
        <ellipse cx={W * 0.62} cy={H * 0.36} rx={W * 0.42} ry={H * 0.42} fill={`url(#${id}-neb)`} />
        {layers.stars.map((s) => (
          <circle key={s.k} cx={s.x} cy={s.y} r={s.r} fill="#fff" className="zone-art-star" style={{ animationDelay: `${s.d}s` }} />
        ))}
        <circle cx={planetX} cy="30" r="17" fill={`url(#${id}-planet)`} opacity="0.9" />
        <ellipse cx={planetX} cy="30" rx="27" ry="5" fill="none" stroke={t.gridA} strokeOpacity="0.45" strokeWidth="1" />

        <path d={layers.far} fill={t.nebulaB} opacity="0.55" />
        <Landmarks t={t} rand={mulberry32(77 + themeIndex)} id={id} />
        <path d={layers.mid} fill={t.nebulaA} opacity="0.85" />
        <path d={layers.near} fill={t.bg} />
        <rect width={W} height={H} fill={`url(#${id}-vig)`} />
      </svg>
      {locked && <span className="zone-art-seal">🔒 未解鎖</span>}
      {!locked && cleared && <span className="zone-art-crest">✦ 頭目已討伐</span>}
      <span className="zone-art-sector">{t.sector} · {t.name}</span>
    </div>
  )
}

/** Horizontal star-route of the explore zones; click a node to scroll its card into view. */
export function ZoneRouteMap({ nodes = [], onPick }) {
  return (
    <div className="zone-route" role="list" aria-label="星域航線">
      {nodes.map((n, i) => {
        const t = getZoneTheme(n.themeIndex)
        return (
          <React.Fragment key={n.id}>
            {i > 0 && <span className={`zone-route-link ${n.unlocked ? 'open' : ''}`} style={{ '--from': nodes[i - 1].color, '--to': n.color }} />}
            <button
              type="button"
              role="listitem"
              className={`zone-route-node ${n.unlocked ? 'open' : 'locked'} ${n.cleared ? 'cleared' : ''} ${n.current ? 'current' : ''}`}
              style={{ '--node': n.color, '--node-b': t.riftB }}
              onClick={() => onPick?.(n.id)}
              title={`${n.name}${n.unlocked ? '' : '（未解鎖）'}`}
            >
              <span className="zone-route-orb">
                <i>{n.tier}</i>
              </span>
              <small>{n.name}</small>
              <em>{n.cleared ? '✦ 已討伐' : n.unlocked ? (n.current ? '● 掛機中' : '可出擊') : '未解鎖'}</em>
            </button>
          </React.Fragment>
        )
      })}
    </div>
  )
}
