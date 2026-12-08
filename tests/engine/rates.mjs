const base = new URL('../../src/game/', import.meta.url).href
const { estimateFarmRate } = await import(base + 'idle.js')
const { EXPLORE_ZONES, MATERIALS } = await import(base + 'constants.js')
const cps = [1150, 2000, 3500, 6000, 9000]
console.log('per-hour AFK rates (lootMatrix 0). cols: kills | exp | gold | crystals | gear drops | common | rare | eff')
for (const z of EXPLORE_ZONES) {
  console.log(`\n${z.name} (${z.id}) recCp ${z.recCp}  sigil ${JSON.stringify(z.bossSigilCost)}`)
  for (const cp of cps) {
    const r = estimateFarmRate({ cp, zone: z })
    const h = (v) => Math.round(v * 60).toLocaleString()
    console.log(`  cp ${String(cp).padStart(5)}: ${h(r.kills).padStart(6)} | ${h(r.exp).padStart(9)} | ${h(r.gold).padStart(9)} | ${h(r.crystals).padStart(8)} | ${h(r.itemRolls + r.chestItemRolls).padStart(6)} | ${MATERIALS[z.commonMaterial].name} ${h(r.materials[z.commonMaterial])} | ${MATERIALS[z.rareMaterial].name} ${h(r.materials[z.rareMaterial])} | ${r.efficiency}  → sigil in ${(Math.max(z.bossSigilCost[z.commonMaterial] / r.materials[z.commonMaterial], z.bossSigilCost[z.rareMaterial] / r.materials[z.rareMaterial])).toFixed(1)} min`)
  }
}
