// Precision Sword Rain (area) — live preview: https://00gamedevs.com/en/effects/precision-sword-rain/
// package import: import createVFX from '00gamedevs-vfx/effects/precision-sword-rain';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add precision-sword-rain --dir ./src/vfx
// note: imports shared runtime from ../../runtime/precisionSwordRain.js (use the cli or website for a standalone single file)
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
// 精準劍雨 / Precision Sword Rain — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group at ground level (+Y up) and call fx.update(deltaSeconds).
// Works with plain renderer.render(scene,camera) or built-in shared calibrated Level-2 selective glow via fx.render(renderer,scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) or prewarmPrecisionSwordRainCache() for zero first-cast stutter.
// Deterministic 7.0-second 3-act timeline at speed 1: 40 sculpted light-swords emerge tip-first from 40 aerial magic circles (0-2s), plunge sequentially into the ground with sonic-boom rings and cracks (2-4s), then dissolve head-first into rising golden crystal shards while keeping full size (4-7s).
// Supports quality:'high'|'medium'|'low', color (sword, beam & closing dissolve primary, default #5ce1ff), secondaryColor (magic circle & hilt accent, default #ffca3a), swordScale (default 1.15), domeRadius, intensity, trailLength, dissolveDrift, density, and glowIntensity.
// seek(seconds) samples visual time deterministically; reset() replays; dispose() releases owned GPU resources. Procedural textures only; no camera shake or external assets.
import { PRECISION_SWORD_RAIN, PRECISION_SWORD_RAIN_DEFAULTS, PRECISION_SWORD_RAIN_DURATION, SWORD_COUNT, clearPrecisionSwordRainCache, createPrecisionSwordRainEffect, derivePrecisionSwordRainPalette, normalizePrecisionSwordRainOptions, prewarmPrecisionSwordRainCache } from '../../runtime/precisionSwordRain.js';
export {prewarmPrecisionSwordRainCache,clearPrecisionSwordRainCache,derivePrecisionSwordRainPalette};
export const defaultOptions={"color":"#5ce1ff","secondaryColor":"#ffca3a","size":1,"speed":1,"swordScale":1.15,"domeRadius":1,"intensity":1.05,"trailLength":1.2,"dissolveDrift":1.15,"density":1,"glowIntensity":1,"quality":"high"};
export default function createVFX(options={}){return createPrecisionSwordRainEffect({"id":"precision-sword-rain","seed":20261220,"lifecycle":{"start":2,"end":3}},{...defaultOptions,...options});}
