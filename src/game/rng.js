// Seeded RNG (mulberry32). createRng(seed) returns a function rand() -> [0, 1),
// usable anywhere Math.random is expected, with a few helpers attached.

export function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function seedFromString(str) {
  let h = 2166136261 >>> 0
  const s = String(str)
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function createRng(seed = Date.now()) {
  const base = mulberry32(typeof seed === 'number' ? seed : seedFromString(seed))
  const rand = () => base()
  rand.range = (min, max) => min + base() * (max - min)
  rand.int = (min, max) => Math.floor(min + base() * (max - min + 1))
  rand.chance = (p) => base() < p
  rand.pick = (list) => (list && list.length ? list[Math.floor(base() * list.length)] : undefined)
  // Rounds x to an integer, rounding the fractional part up with probability = fraction.
  rand.roundStochastic = (x) => {
    const f = Math.floor(x)
    return f + (base() < x - f ? 1 : 0)
  }
  // Multiplies x by a factor in [1 - spread, 1 + spread].
  rand.vary = (x, spread = 0.08) => x * (1 - spread + base() * spread * 2)
  return rand
}

export function shuffleCopy(list, rand = Math.random) {
  const arr = [...list]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}
