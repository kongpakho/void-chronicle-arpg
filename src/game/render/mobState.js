// Read-only helpers that interpret combat-v5 engine state for the renderer.
// They accept several field spellings so the renderer keeps working while the
// engine contract settles (see docs/COMBAT_V5.md).

export function mobIsStaggered(mob) {
  if (!mob) return false
  if (mob.staggered === true) return true
  if (mob.state === 'staggered' || mob.animState === 'staggered') return true
  return (mob.staggeredTimer || 0) > 0 || (mob.staggerTimer || 0) > 0 || (mob.missStaggerTimer || 0) > 0
}

export function mobIsBroken(mob) {
  if (!mob) return false
  if (mob.broken === true || mob.isBroken === true) return true
  if (mob.state === 'broken') return true
  return (mob.brokenTimer || 0) > 0 || (mob.breakTimer || 0) > 0
}

export function mobBrokenProgress(mob) {
  const t = mob.brokenTimer ?? mob.breakTimer
  const d = mob.brokenDuration ?? mob.breakDuration ?? 4
  if (typeof t !== 'number' || !d) return 1
  return Math.max(0, Math.min(1, t / d))
}

export function mobIsEnraged(mob, engine) {
  if (!mob || mob.kind !== 'boss') return false
  if (mob.enraged === true || mob.isEnraged === true) return true
  return engine?.bossEnraged === true
}

export function mobShieldAmount(mob) {
  if (!mob) return 0
  const v = mob.wardShield ?? mob.shieldHp ?? mob.shield ?? 0
  const timer = mob.wardShieldTimer ?? mob.shieldTimer
  if (typeof timer === 'number' && timer <= 0) return 0
  return typeof v === 'number' && v > 0 ? v : 0
}

export function mobShieldSourceId(mob) {
  return mob?.wardShieldSourceId ?? mob?.shieldSourceId ?? mob?.shieldedBy ?? null
}

// Facing angle of the guardian's frontal guard (radians), or null if it has none.
export function mobGuardAngle(mob) {
  if (!mob || mob.kind !== 'guardian') return null
  if (mob.guardActive === false || mob.frontGuard === false) return null
  if (typeof mob.guardAngle === 'number') return mob.guardAngle
  if (typeof mob.facingAngle === 'number') return mob.facingAngle
  if (typeof mob.lungeAngle === 'number') return mob.lungeAngle
  return null
}

export function mobGuardArc(mob) {
  return typeof mob?.guardArc === 'number' ? mob.guardArc : (Math.PI / 3) * 2
}

// Multiply-mix two 0xRRGGBB tints.
export function mixTint(a, b, t) {
  const k = Math.max(0, Math.min(1, t))
  const ar = (a >> 16) & 255
  const ag = (a >> 8) & 255
  const ab = a & 255
  const br = (b >> 16) & 255
  const bg = (b >> 8) & 255
  const bb = b & 255
  const r = Math.round(ar + (br - ar) * k)
  const g = Math.round(ag + (bg - ag) * k)
  const bl = Math.round(ab + (bb - ab) * k)
  return (r << 16) | (g << 8) | bl
}
