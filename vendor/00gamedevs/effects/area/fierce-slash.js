// Fierce Slash (area) — live preview: https://00gamedevs.com/en/effects/fierce-slash/
// package import: import createVFX from '00gamedevs-vfx/effects/fierce-slash';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add fierce-slash --dir ./src/vfx
// note: imports shared runtime from ../../runtime/fierceSlash.js (use the cli or website for a standalone single file)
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
// 強烈斬擊！ / Fierce Slash — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group to the scene, call fx.update(deltaSeconds), and render normally with renderer.render(scene,camera) or built-in calibrated Level-2 selective glow via fx.render(renderer,scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) or prewarmFierceSlash(renderer,camera) for zero first-cast stutter; use createFierceSlashPool(count, opts) (including unified pool.render()) for zero-GC multi-cast combat.
// 14 distinct visible VFX layer types mega-batched into 7 GPU-driven draw calls per active strike (zero per-frame bufferSubData uploads, shared ref-counted GPU VBO pool & procedural sakuga atlas, fog:false, 100% WebGL1 & WebGL2 compatible).
// Instant frame-1 launch (zero startup glint delay) with native 1-3 hit combo choreography (comboMode: "triple" | "double" | "single", default "triple" 2.12s at speed 1): forehand diagonal cleave -> backhand diagonal X-cross -> massive horizontal finisher, with every strike's ground fissures & shock wind locked strictly horizontal on y=0 and sweep-direction synced.
// Full gameplay combat API: comboMode (or comboCount 1-3), hitTiming (default 0.13s), hitRange (default 3.2), hitArcAngle (default 240 deg, 1-to-1 synced with visuals), hitHeight, hitCount, onHit & onComplete callbacks, trigger(), cancel(), isPointInRange(), getHitSchedule(), getHitVolume(), seek(), reset(), and dispose(). Procedural DataTexture only; zero camera shake or external assets.
import { FIERCE_SLASH, FIERCE_SLASH_BASE_RANGE, FIERCE_SLASH_DEFAULTS, FIERCE_SLASH_DOUBLE_DELAY, FIERCE_SLASH_DURATION, FIERCE_SLASH_LAYER_NAMES, FIERCE_SLASH_SINGLE_DURATION, FIERCE_SLASH_TRIPLE_DELAYS, createFierceSlashEffect, createFierceSlashPool, normalizeFierceSlashOptions, prewarmFierceSlash } from '../../runtime/fierceSlash.js';
export {FIERCE_SLASH,FIERCE_SLASH_DURATION,FIERCE_SLASH_SINGLE_DURATION,FIERCE_SLASH_DOUBLE_DELAY,FIERCE_SLASH_TRIPLE_DELAYS,FIERCE_SLASH_BASE_RANGE,FIERCE_SLASH_LAYER_NAMES,FIERCE_SLASH_DEFAULTS,normalizeFierceSlashOptions,prewarmFierceSlash,createFierceSlashPool};
export const defaultOptions={"comboMode":"triple","hitTiming":0.13,"hitRange":3.2,"hitArcAngle":240,"hitHeight":2.6,"hitCount":1,"forwardAxis":"+z","size":1,"speed":1,"intensity":1.08,"arcSpan":1,"bladeVolume":1,"splatterDensity":1,"inkContrast":1.05,"windStrength":1,"cyanBalance":1,"glowIntensity":1,"quality":"high","outputColorSpace":"auto","seed":202604,"colorPrimary":"#ffb42e","colorCyan":"#24e8ff"};
export default function createVFX(options={}){return createFierceSlashEffect({"id":"fierce-slash","seed":202604,"lifecycle":{"start":0.12,"end":0.65}},{...defaultOptions,...options});}
