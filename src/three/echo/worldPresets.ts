// Only the scene-compatible presets used in play enter the production build.
// They share the legacy runtime already used by spear and greatsword.
import spark from '../../../vendor/00gamedevs/effects/explosions/energy-burst.js'
import fire from '../../../vendor/00gamedevs/effects/explosions/fire-explosion.js'
import ice from '../../../vendor/00gamedevs/effects/explosions/ice-shatter.js'
import frost from '../../../vendor/00gamedevs/effects/area/frost-field.js'
import dodge from '../../../vendor/00gamedevs/effects/smoke/smoke-puff.js'
import gust from '../../../vendor/00gamedevs/effects/vortices/wind-vortex.js'
import storm from '../../../vendor/00gamedevs/effects/vortices/energy-vortex.js'
import flare from '../../../vendor/00gamedevs/effects/explosions/flame-surge.js'
import lava from '../../../vendor/00gamedevs/effects/explosions/magma-fissure.js'
import bolt from '../../../vendor/00gamedevs/effects/explosions/thunder-strike.js'
import heal from '../../../vendor/00gamedevs/effects/area/healing-field.js'
import revive from '../../../vendor/00gamedevs/effects/explosions/revival-bloom.js'
import ward from '../../../vendor/00gamedevs/effects/shields/prism-guard.js'
import gate from '../../../vendor/00gamedevs/effects/portals/astral-gate.js'
import warp from '../../../vendor/00gamedevs/effects/area/dimensional-rend.js'
import stars from '../../../vendor/00gamedevs/effects/explosions/astral-convergence.js'
import runes from '../../../vendor/00gamedevs/effects/area/arcane-matrix.js'
import bind from '../../../vendor/00gamedevs/effects/area/binding-curse.js'
import rain from '../../../vendor/00gamedevs/effects/explosions/frost-lance-rain.js'
import steam from '../../../vendor/00gamedevs/effects/smoke/steam-jet.js'
import mist from '../../../vendor/00gamedevs/effects/smoke/ground-fog.js'
import slice from '../../../vendor/00gamedevs/effects/area/azure-sweep.js'
import echo from '../../../vendor/00gamedevs/effects/area/spatial-sweep.js'
import dust from '../../../vendor/00gamedevs/effects/explosions/shockwave.js'
import tide from '../../../vendor/00gamedevs/effects/explosions/tidal-surge.js'
import sun from '../../../vendor/00gamedevs/effects/vortices/fire-vortex.js'
import abyss from '../../../vendor/00gamedevs/effects/area/black-hole.js'
import ray from '../../../vendor/00gamedevs/effects/beams/radiant-beam.js'
import parry from '../../../vendor/00gamedevs/effects/shields/prism-parry.js'

export const presets={
  spark,fire,ice,frost,dodge,gust,storm,flare,lava,bolt,heal,revive,ward,gate,
  warp,stars,runes,bind,rain,steam,mist,slice,echo,dust,tide,sun,abyss,ray,parry
}
export type Preset=keyof typeof presets
