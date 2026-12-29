// Keeps src/game/engine-methods.d.ts (editor types) in step with the mixin list in engine.js,
// and checks every module function carries the @this tag that gives it GameEngine's type.
import { readFileSync, readdirSync } from 'node:fs'

const root = new URL('../../src/game/', import.meta.url)
const engine = readFileSync(new URL('engine.js', root), 'utf8')
const dts = readFileSync(new URL('engine-methods.d.ts', root), 'utf8')
let failed = 0
const check = (ok, msg) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failed++ }

console.log('--- editor types: engine mixins ---')
const loop = engine.match(/for \(const system of \[([\s\S]*?)\]\)/)[1].split(',').map(s => s.trim()).filter(Boolean)
const typed = [...dts.matchAll(/import type \* as (\w+) from '\.\/systems\/core\/(\w+)\.js'/g)]
check(typed.every(([, a, b]) => a === b), 'each type import is named after its module file')
check(JSON.stringify(typed.map(m => m[1]).sort()) === JSON.stringify([...loop].sort()), `engine-methods.d.ts lists the same ${loop.length} modules as engine.js`)
for (const name of typed.map(m => m[1])) check(dts.includes(`Methods<typeof ${name}>`), `${name} is merged into GameEngine`)

const dir = new URL('systems/core/', root)
const untagged = []
for (const file of readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'shared.js')) {
  const lines = readFileSync(new URL(file, dir), 'utf8').split(/\r?\n/)
  lines.forEach((line, i) => { if (line.startsWith('export function') && lines[i - 1] !== '/** @this {GameEngine} */') untagged.push(`${file}:${i + 1}`) })
}
check(untagged.length === 0, 'every exported module function has /** @this {GameEngine} */' + (untagged.length ? ': ' + untagged.slice(0, 5).join(', ') : ''))

console.log(`\nResult: ${failed ? 'FAILED' : 'all passed'}`)
if (failed) process.exit(1)
