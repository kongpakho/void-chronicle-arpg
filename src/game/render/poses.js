// Sprite + pose texture loading and selection.
//
// Base images: /sprites/{key}.png (idle / move).
// Pose images: /sprites/{key}_{pose}.png for pose in POSES, listed in /sprites/poses.json:
//   { "_base": ["archer"], "guardian": ["windup"], "hero": ["windup", "attack", "hurt"] }
// Only listed files are requested, so missing art never produces 404 noise.
// Kinds without their own base art borrow another sprite with a tint (KIND_FALLBACK).

export const POSES = ['windup', 'attack', 'hurt']
export const CORE_SPRITE_KEYS = ['hero', 'crawler', 'hound', 'guardian', 'boss', 'sentinel']

// How long a new pose crossfades over the previous one (seconds).
export const POSE_FADE = 0.09

export const KIND_FALLBACK = {
  treasure_imp: { keys: ['crawler', 'hound'], tint: 0xffe37a, scale: 1 },
  archer: { keys: ['hound', 'crawler'], tint: 0x8fe3ff, scale: 0.9 },
  warden: { keys: ['guardian', 'crawler'], tint: 0xd4a2ff, scale: 0.82 },
  turret: { keys: ['sentinel', 'guardian'], tint: 0xffb36b, scale: 1.25 },
  // early content kinds (placeholder art until their own sprites exist; prompts in docs/ART_PROMPTS.md)
  spore_nest: { keys: ['crawler', 'guardian'], tint: 0xd08cff, scale: 1.3 },
  bomber: { keys: ['crawler', 'hound'], tint: 0xff8a4a, scale: 0.92 },
  sniper: { keys: ['archer', 'hound'], tint: 0x9ff8ff, scale: 1.0 },
  charger: { keys: ['hound', 'guardian'], tint: 0xffa860, scale: 1.22 },
}

const BASE_URL = import.meta.env.BASE_URL || '/'

export function spriteUrl(name) {
  return `${BASE_URL}sprites/${name}.png`
}

async function fetchManifest() {
  try {
    const res = await fetch(`${BASE_URL}sprites/poses.json`, { cache: 'no-cache' })
    if (!res.ok) return {}
    const data = await res.json()
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

// Fills `textures` in place: textures[key] for bases, textures[`${key}_${pose}`] for poses.
export async function loadSpriteTextures(textures, Assets, isDisposed) {
  const manifest = await fetchManifest()
  const jobs = new Map()
  for (const key of CORE_SPRITE_KEYS) jobs.set(key, spriteUrl(key))
  const extraBases = Array.isArray(manifest._base) ? manifest._base : []
  for (const key of extraBases) {
    if (typeof key === 'string' && /^[a-z0-9_]+$/.test(key)) jobs.set(key, spriteUrl(key))
  }
  for (const [key, poses] of Object.entries(manifest)) {
    if (key.startsWith('_') || !Array.isArray(poses) || !/^[a-z0-9_]+$/.test(key)) continue
    for (const pose of poses) {
      if (POSES.includes(pose)) jobs.set(`${key}_${pose}`, spriteUrl(`${key}_${pose}`))
    }
  }
  await Promise.allSettled(
    [...jobs.entries()].map(async ([key, url]) => {
      const tex = await Assets.load(url)
      if (!isDisposed() && tex) textures[key] = tex
    })
  )
}

// Base texture for an actor kind. Returns { tex, key, tint, scale } or null.
// `key` is the texture key used to look up poses; `tint` is non-null for borrowed art.
export function resolveKindTexture(textures, kind) {
  if (textures[kind]) return { tex: textures[kind], key: kind, tint: null, scale: 1 }
  const fb = KIND_FALLBACK[kind]
  if (!fb) return null
  for (const key of fb.keys) {
    if (textures[key]) return { tex: textures[key], key, tint: fb.tint, scale: fb.scale, borrowed: true }
  }
  return null
}

// Pose from engine animState, with timer-based fallbacks for older engine fields.
export function getMobPose(mob) {
  const s = mob.animState
  if (s === 'windup' || s === 'attack' || s === 'hurt') return s
  if ((mob.windupTimer || 0) > 0) return 'windup'
  if ((mob.attackAnim || 0) > 0) return 'attack'
  if (s == null && (mob.hitFlash || 0) > 0) return 'hurt'
  return null
}

export function getHeroPose(hero, phase) {
  // Parry stance: hold the braced "windup" art for the whole guard window.
  if ((hero.parryTimer || 0) > 0) return 'windup'
  const s = hero.animState
  if (s === 'windup' || s === 'attack' || s === 'hurt') return s
  const act = hero.action || 'idle'
  if (act === 'attack' || act === 'slash') return phase < 0.2 ? 'windup' : phase < 0.65 ? 'attack' : null
  if (act === 'nova') return phase < 0.48 ? 'windup' : 'attack'
  if (act === 'ult') return 'attack'
  if ((hero.hitFlash || 0) > 0) return 'hurt'
  return null
}

// Picks the texture for this frame and tracks pose changes on the animator state `st`
// (any object; fields are added lazily). Returns { tex, prevTex, fade, pop } where
// prevTex/fade describe the outgoing pose for a short crossfade and pop is 0..1.
export function selectPoseTexture(textures, baseKey, baseTex, pose, st, time) {
  const poseTex = pose && baseKey ? textures[`${baseKey}_${pose}`] : null
  const tex = poseTex || baseTex
  if (!st) return { tex, prevTex: null, fade: 0, pop: 0 }
  if (st.poseTex !== tex) {
    st.prevPoseTex = st.poseTex || null
    st.poseTex = tex
    st.poseAt = time
  }
  const since = time - (st.poseAt ?? -10)
  const fade = st.prevPoseTex && since >= 0 && since < POSE_FADE ? 1 - since / POSE_FADE : 0
  const pop = poseTex && since >= 0 && since < 0.12 ? 1 - since / 0.12 : 0
  return { tex, prevTex: fade > 0 ? st.prevPoseTex : null, fade, pop }
}
