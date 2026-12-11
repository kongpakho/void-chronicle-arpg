// Art wiring: every base item resolves to its own icon file, monster icons exist, derived
// monster art listed in derived.json exists, and the gear-look helper picks the right aura.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const root = new URL('../../', import.meta.url)
const C = await import(new URL('src/game/constants.js', root).href)
const { itemIconName, mobIconName } = await import(new URL('src/components/itemArt.js', root).href)
const { getGearLook, getHeroLook, heroLookLayers } = await import(new URL('src/game/items.js', root).href)
const { mulberry32 } = await import(new URL('src/game/rng.js', root).href)

let passed = 0
let failed = 0
const assert = (c, msg) => {
  if (!c) {
    failed++
    console.error('FAIL:', msg)
  } else {
    passed++
    console.log('ok  -', msg)
  }
}
const iconFile = (name) => fileURLToPath(new URL(`src/assets/icons/${name}.svg`, root))

// ---------------------------------------------------------------- item icons
const seen = new Set()
for (const [slot, nouns] of Object.entries(C.ITEM_NOUNS)) {
  assert(nouns.length === 8, `${slot}: 8 base items`)
  const icons = new Set()
  for (const noun of nouns) {
    const icon = itemIconName({ slot, name: `星雷·太初${noun}` })
    assert(icon && icon.startsWith('item_') && existsSync(iconFile(icon)), `${slot} ${noun} -> ${icon}`)
    icons.add(icon)
    seen.add(icon)
  }
  assert(icons.size === nouns.length, `${slot}: every base item has a different icon`)
}
const starter = C.createStarterEquipment()
for (const item of Object.values(starter)) {
  const icon = itemIconName(item)
  assert(icon.startsWith('item_') && existsSync(iconFile(icon)), `starter ${item.name} -> ${icon}`)
}
assert(itemIconName({ slot: 'weapon', name: '神秘的東西' }) === 'slot_weapon', 'unknown name falls back to the slot icon')
assert(itemIconName({ slot: 'core', name: '微光反應爐 +3' }) === 'item_c_reactor', 'enhance suffix is ignored')

const rand = mulberry32(17)
let generatedOk = true
for (let i = 0; i < 400; i++) {
  const item = C.generateItem(1 + (i % 10), null, null, 0, null, rand)
  const icon = itemIconName(item)
  if (!icon.startsWith('item_') || !existsSync(iconFile(icon))) {
    generatedOk = false
    console.error('  no icon for', item.slot, item.name)
  }
}
assert(generatedOk, '400 generated items all resolve to a base-item icon')

// ---------------------------------------------------------------- monster icons
for (const kind of Object.keys(C.MOB_TEMPLATES)) {
  assert(existsSync(iconFile(mobIconName(kind))), `monster icon for ${kind}`)
}

// ---------------------------------------------------------------- derived monster art
const derivedDir = new URL('public/sprites/derived/', root)
const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('derived.json', derivedDir)), 'utf8'))
const files = []
for (const [kind, poses] of Object.entries(manifest.kinds)) {
  files.push(kind, ...poses.map((p) => `${kind}_${p}`))
}
for (const [zone, kinds] of Object.entries(manifest.zones)) {
  for (const [kind, poses] of Object.entries(kinds)) files.push(`${kind}_z${zone}`, ...poses.map((p) => `${kind}_z${zone}_${p}`))
}
assert(files.every((f) => existsSync(fileURLToPath(new URL(`${f}.webp`, derivedDir)))), `all ${files.length} derived images exist`)
for (const kind of ['bomber', 'charger', 'sniper', 'spore_nest']) {
  assert(Array.isArray(manifest.kinds[kind]), `signature art for ${kind}`)
}
for (const zone of ['2', '3', '4']) {
  assert(['crawler', 'hound', 'guardian', 'archer', 'warden'].every((k) => manifest.zones[zone]?.[k]), `zone ${zone} recolours for the original monsters`)
}

for (const zone of ['2', '3', '4']) {
  const poses = manifest.zones[zone]?.boss
  assert(Array.isArray(poses) && poses.includes('windup') && poses.includes('attack'), `zone ${zone} boss recolour with poses`)
}

// ---------------------------------------------------------------- arena decals module
const decalSrc = readFileSync(fileURLToPath(new URL('src/game/render/zoneDecals.js', root)), 'utf8')
for (const t of C.ZONE_THEMES) {
  assert(decalSrc.includes(`'${t.id}':`), `ground decals for theme ${t.id}`)
}

// ---------------------------------------------------------------- gear look
const plain = getGearLook(starter)
assert(plain.setId === null && plain.color === C.RARITIES.rare.color, 'starter gear: no set aura, best rarity colour')
const fourSet = {
  weapon: { slot: 'weapon', rarity: 'legendary', setId: 'frost' },
  helm: { slot: 'helm', rarity: 'epic', setId: 'frost' },
  armor: { slot: 'armor', rarity: 'epic', setId: 'frost' },
  bracer: { slot: 'bracer', rarity: 'epic', setId: 'frost' },
  ring: { slot: 'ring', rarity: 'rare', setId: 'storm' },
  core: null,
}
const look = getGearLook(fourSet)
assert(look.setId === 'frost' && look.setCount === 4 && look.color === C.GEAR_SETS.frost.color, '4-piece set tints the aura')
assert(look.rank === C.RARITIES.legendary.rank, 'best rarity rank tracked')
assert(getGearLook({ a: { rarity: 'mythic', setId: 'blood' } }).setId === null, 'a single set piece is not a set aura')

// ---------------------------------------------------------------- hero gear look
assert(JSON.stringify(getHeroLook(starter)) === JSON.stringify({ blade: 'rare', cloth: null, glow: 'common' }), 'starter gear: rare blade, original cape, common armour glow')
const mythicLook = getHeroLook({ ...fourSet, weapon: { slot: 'weapon', rarity: 'mythic', setId: 'frost' }, armor: { slot: 'armor', rarity: 'legendary', setId: 'frost' } })
assert(mythicLook.blade === 'mythic' && mythicLook.cloth === 'frost' && mythicLook.glow === 'legendary', 'mythic weapon + frost set + legendary armour')
assert(getHeroLook({ weapon: { rarity: 'legendary' } }).blade === null, 'legendary blade is the original art')
assert(getHeroLook({}).blade === null && getHeroLook(null).cloth === null, 'empty equipment: original art')
let heroFilesOk = true
for (const region of Object.keys(manifest.hero.layers)) {
  for (const lookName of manifest.hero.layers[region]) {
    for (const pose of manifest.hero.poses) {
      const name = heroLookLayers({ [region]: lookName }, pose)[0]
      if (!existsSync(fileURLToPath(new URL(`${name}.webp`, derivedDir)))) {
        heroFilesOk = false
        console.error('  missing', name)
      }
    }
  }
}
assert(heroFilesOk, 'every hero look layer exists for every pose')
for (const id of Object.keys(C.GEAR_SETS)) {
  assert(manifest.hero.layers.cloth.includes(id), `cape colour for set ${id}`)
}
for (const r of ['common', 'rare', 'epic', 'mythic']) assert(manifest.hero.layers.blade.includes(r), `blade colour for ${r}`)

console.log(`\n${failed ? `${failed} FAILED` : 'all passed'} (${passed} passed)`)
if (failed) process.exit(1)
