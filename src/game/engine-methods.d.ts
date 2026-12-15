// Editor types for GameEngine's mixin methods. engine.js copies every function exported by the
// modules below onto GameEngine.prototype at load time; this declaration tells the TypeScript
// language service the same thing, so `this.someMethod()` and `engine.someMethod()` resolve to
// the module function (go to definition, hover, rename). Keep the list in step with engine.js.
import type * as duel from './systems/core/duel.js'
import type * as expedition from './systems/core/expedition.js'
import type * as persistence from './systems/core/persistence.js'
import type * as runes from './systems/core/runes.js'
import type * as equipment from './systems/core/equipment.js'
import type * as statistics from './systems/core/statistics.js'
import type * as scenes from './systems/core/scenes.js'
import type * as trials from './systems/core/trials.js'
import type * as zones from './systems/core/zones.js'
import type * as offline from './systems/core/offline.js'
import type * as encounters from './systems/core/encounters.js'
import type * as hazards from './systems/core/hazards.js'
import type * as feedback from './systems/core/feedback.js'
import type * as loot from './systems/core/loot.js'
import type * as damage from './systems/core/damage.js'
import type * as reactions from './systems/core/reactions.js'
import type * as controls from './systems/core/controls.js'
import type * as loadouts from './systems/core/loadouts.js'
import type * as strategy from './systems/core/strategy.js'
import type * as forge from './systems/core/forge.js'
import type * as rewards from './systems/core/rewards.js'
import type * as casting from './systems/core/casting.js'
import type * as skills from './systems/core/skills.js'
import type * as profile from './systems/core/profile.js'
import type * as movement from './systems/core/movement.js'
import type * as zonesFx from './systems/core/zonesFx.js'
import type * as summons from './systems/core/summons.js'
import type * as enemies from './systems/core/enemies.js'
import type * as bosses from './systems/core/bosses.js'
import type * as projectiles from './systems/core/projectiles.js'
import type * as waves from './systems/core/waves.js'
import type * as hud from './systems/core/hud.js'

type Methods<M> = { [K in keyof M]: M[K] }

declare module './engine.js' {
  interface GameEngine
    extends Methods<typeof duel>,
      Methods<typeof expedition>,
      Methods<typeof persistence>,
      Methods<typeof runes>,
      Methods<typeof equipment>,
      Methods<typeof statistics>,
      Methods<typeof scenes>,
      Methods<typeof trials>,
      Methods<typeof zones>,
      Methods<typeof offline>,
      Methods<typeof encounters>,
      Methods<typeof hazards>,
      Methods<typeof feedback>,
      Methods<typeof loot>,
      Methods<typeof damage>,
      Methods<typeof reactions>,
      Methods<typeof controls>,
      Methods<typeof loadouts>,
      Methods<typeof strategy>,
      Methods<typeof forge>,
      Methods<typeof rewards>,
      Methods<typeof casting>,
      Methods<typeof skills>,
      Methods<typeof profile>,
      Methods<typeof movement>,
      Methods<typeof zonesFx>,
      Methods<typeof summons>,
      Methods<typeof enemies>,
      Methods<typeof bosses>,
      Methods<typeof projectiles>,
      Methods<typeof waves>,
      Methods<typeof hud> {}
}

export {}
