// Fireworks Bloom (explosions) — live preview: https://00gamedevs.com/en/effects/fireworks-bloom/
// package import: import createVFX from '00gamedevs-vfx/effects/fireworks-bloom';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add fireworks-bloom --dir ./src/vfx
// note: imports shared runtime from ../../runtime/fireworksBloom.js (use the cli or website for a standalone single file)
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
// 煙花綻放 / Fireworks Bloom — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group at ground level (+Y up) and call fx.update(deltaSeconds).
// Works with plain renderer.render(scene,camera) or built-in shared Level-2 selective glow via fx.render(renderer,scene,camera).
// One 5-second continuous multi-wave festival show at speed 1 (4–36 configurable shells via fireworkCount).
// Supports arbitrary groundY or mid-air groundY:false, quality:'high'|'medium'|'low'|'auto', seek(seconds), stop() graceful 0.45s fade, reset() replay, and prewarm(renderer,camera,scene).
// Procedural textures only; no camera shake, pointer handlers, or external assets.
import { FIREWORKS_BLOOM, FIREWORKS_BLOOM_CONTROLS, FIREWORKS_BLOOM_DEFAULTS, FIREWORKS_BLOOM_LAYERS, FIREWORKS_BLOOM_TIMING, createFireworksBloomEffect, fireworksBloomShakeTimes, normalizeFireworksBloomOptions } from '../../runtime/fireworksBloom.js';
export const defaultOptions={"color":"#00e5ff","colorB":"#ff0055","colorC":"#ffcc00","colorD":"#0066ff","fireworkCount":36,"size":1,"burstSize":1,"glowIntensity":1,"density":1,"gravityDroop":1,"launchSpread":1,"hueShift":0,"speed":1};
export default function createVFX(options={}){return createFireworksBloomEffect({"id":"fireworks-bloom","lifecycle":{"start":0.55,"end":0.65}},{...defaultOptions,...options});}
