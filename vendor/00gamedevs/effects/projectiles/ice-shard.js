// Frostcrystal Dart (projectiles) — live preview: https://00gamedevs.com/en/effects/ice-shard/
// package import: import createVFX from '00gamedevs-vfx/effects/ice-shard';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add ice-shard --dir ./src/vfx
// note: imports shared runtime from ../../runtime/iceShard.js (use the cli or website for a standalone single file)
/*!
00GameDevs exported assets — original code only
This license applies only to original code delivered by the VFX, Shader and Object copy/download functions. Website UI code, branding, avatars and promotional images are not licensed by this notice. Third-party code retains its own copyright and license.

The MIT License

Copyright (c) 2026 00GameDevs (@00vchannel)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

Third-party dependency: Three.js (including its addons).
Keep the notices supplied with each dependency when distributing your game.
The notice below does not replace any additional notices in imported modules.

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
// 霜晶飛矢 / Frostcrystal Dart — Three.js r187 / WebGL1 & WebGL2 (Zero-FBO Single-Pass).
// Add fx.group at ground level (+Y up), call fx.update(deltaSeconds), and render normally with renderer.render(scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) for zero first-cast shader compile hitch.
// Optional 3D combat aiming: fx.aim(origin, target, { scaleToDistance: true, groundY: 0 }) aligns flight and keeps ground decals flat on groundY.
// Zero-allocation pooling: fx.recycle(nextOptions) resets in place for rapid casting.
// Deterministic 4.8-second 4-act timeline at speed 1: 6-fold cryo-forge sigil & lance formation (0-0.85s), hypersonic glacial flight with helical frost ribbons & ground rime wake (0.85-2.15s), piercing impact burst with 18-spire crystal crown & curved frost-fracture obsidian crater (2.15-3.35s), and diamond-dust sublimation dissolve (3.35-4.80s).
// Supports quality:'high'|'medium'|'low', color (crystal & ground frost primary, default #4ee8ff), secondaryColor (aurora & rim accent, default #8b5cf6), intensity, crystalSharpness, trailIntensity, impactScale, density, and glowIntensity.
// seek(seconds) samples visual time deterministically; reset() replays; dispose() releases owned GPU resources. Procedural DataTextures only; zero offscreen FBOs, no camera shake or external assets.
import { FROSTCRYSTAL_DART_DEFAULTS, FROSTCRYSTAL_DART_DURATION, FROSTCRYSTAL_DART_TIMING, clearFrostcrystalDartCache, createFrostcrystalDartEffect, deriveFrostcrystalDartPalette, evalDartHeadX, evalFlightProgress, normalizeFrostcrystalDartOptions, renderFrostcrystalEffects } from '../../runtime/iceShard.js';
export {FROSTCRYSTAL_DART_TIMING,FROSTCRYSTAL_DART_DEFAULTS,deriveFrostcrystalDartPalette,normalizeFrostcrystalDartOptions,clearFrostcrystalDartCache};
export const defaultOptions={"color":"#4ee8ff","secondaryColor":"#8b5cf6","size":1,"speed":1,"intensity":1.05,"crystalSharpness":1.15,"trailIntensity":1,"impactScale":1,"density":1,"glowIntensity":1,"quality":"high"};
export default function createVFX(options={}){return createFrostcrystalDartEffect({"id":"ice-shard","seed":27561,"lifecycle":{"start":0.85,"end":1.45}},{...defaultOptions,...options});}
