// Crimson Slash Hit (explosions) — live preview: https://00gamedevs.com/en/effects/crimson-slash-hit/
// package import: import createVFX from '00gamedevs-vfx/effects/crimson-slash-hit';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add crimson-slash-hit --dir ./src/vfx
// note: imports shared runtime from ../../runtime/crimsonSlashHit.js (use the cli or website for a standalone single file)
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
// 熾紅斬擊命中 / Crimson Slash Hit — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group to the scene, call fx.update(deltaSeconds), and render normally with renderer.render(scene,camera) or built-in calibrated Level-2 selective glow via fx.render(renderer,scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) or prewarmCrimsonSlashHit(renderer,camera) for zero first-hit stutter; use createCrimsonSlashHitPool(count, opts) for zero-GC multi-hit combat.
// 16 distinct visible VFX layer types mega-batched into 7 GPU-driven draw calls (~6.7k peak triangles, 100% GPU-analytic stateless particles, zero per-frame JS particle loops or bufferSubData uploads, shared immutable GPU geometry pool & mipmapped procedural atlas, fog:false, 100% WebGL1 & WebGL2 compatible).
// Deterministic 0.90-second stylized slash-hit impact burst at speed 1: instant white-hot 4-point star core, 10 asymmetric 3D starburst needles, 3-plane diagonal crimson-gold cut fissure, counter-cut needle, jagged angular fracture crackle, 8 conical flame-ink splash ribbons, 3 GPU-rotated broken shock-sickles, cel shock crescents, split-bristle ink splatter, hierarchical lance rays, directional blade-exit sparks, charred shards, rising embers, Fresnel smoke wakes, and floor light bounce.
// Easy 1-slider color control (hueShiftDeg 0-360 deg + saturation 0-2) plus 2 main palette colors (colorCrimson & colorGold, auto-harmonizing core/ink/smoke); full Web-game combat API: playAt(hitPoint, opts), createCrimsonSlashHitPool(count, opts), cutLength, impactRadius, cutAngleDeg, cutPitchDeg, hitTime, hitWindowDuration, onHit & onComplete callbacks, getHitSchedule(), getActiveHitboxes(), isHitWindowActive(), testSphereHit(), cancel(), seek(), reset(), and dispose(). Procedural DataTexture only; zero camera shake or external assets.
import { CRIMSON_SLASH_DEFAULTS, CRIMSON_SLASH_HIT, CRIMSON_SLASH_HIT_DEFAULTS, CRIMSON_SLASH_HIT_DURATION, CRIMSON_SLASH_HIT_LAYERS, CRIMSON_SLASH_LAYERS, computeCrimsonSlashHitTimeline, computeCrimsonSlashTimeline, createCrimsonSlashEffect, createCrimsonSlashHitEffect, createCrimsonSlashHitPool, disposeSharedSlashHitResources, normalizeCrimsonSlashHitOptions, prewarmCrimsonSlashHit } from '../../runtime/crimsonSlashHit.js';
export {CRIMSON_SLASH_HIT,CRIMSON_SLASH_HIT_DURATION,CRIMSON_SLASH_HIT_DEFAULTS,CRIMSON_SLASH_HIT_LAYERS,normalizeCrimsonSlashHitOptions,prewarmCrimsonSlashHit,createCrimsonSlashHitPool,disposeSharedSlashHitResources};
export const defaultOptions={"size":1,"speed":1,"intensity":1.12,"brushContrast":1,"sparkEnergy":1,"density":1,"glowIntensity":1,"forwardAxis":"+z","originHeight":1.55,"hueShiftDeg":0,"saturation":1,"cutLength":4.4,"impactRadius":1.55,"cutAngleDeg":-26,"cutPitchDeg":8,"hitTime":0,"hitWindowDuration":0.12,"duration":0.9,"colorCrimson":"#d8161a","colorGold":"#ffb426","quality":"high","outputColorSpace":"auto","seed":202642};
export default function createVFX(options={}){return createCrimsonSlashHitEffect({"id":"crimson-slash-hit","seed":202642,"lifecycle":{"start":0.14,"end":0.42}},{...defaultOptions,...options});}
