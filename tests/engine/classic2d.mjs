// The classic 2D view is frozen (see docs/VOYAGER.md): new content is drawn in 3D only, and 2D
// only has to stay playable. Its one hard requirement is that every enemy kind has some sprite,
// either its own image or a tinted stand-in from KIND_FALLBACK, so nothing turns invisible.
import { existsSync, readFileSync } from 'node:fs'
import { MOB_TEMPLATES } from '../../src/game/constants.js'

const poses = readFileSync(new URL('../../src/game/render/poses.js', import.meta.url), 'utf8')
const block = poses.match(/export const KIND_FALLBACK = \{([\s\S]*?)\n\}/)[1]
const fallback = new Set([...block.matchAll(/^\s+(\w+):\s*\{/gm)].map(m => m[1]))
let failed = 0
console.log('--- classic 2D: every enemy kind has a sprite ---')
for (const kind of Object.keys(MOB_TEMPLATES)) {
  const own = existsSync(new URL(`../../public/sprites/${kind}.png`, import.meta.url))
  const ok = own || fallback.has(kind)
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${kind}: ${own ? 'own sprite' : ok ? 'KIND_FALLBACK stand-in' : 'no 2D art; add a KIND_FALLBACK entry in src/game/render/poses.js'}`)
  if (!ok) failed++
}
console.log(`\nResult: ${failed ? failed + ' failed' : 'all passed'}`)
if (failed) process.exit(1)
