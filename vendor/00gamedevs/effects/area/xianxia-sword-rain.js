// Xianxia Sword Rain (area) — live preview: https://00gamedevs.com/en/effects/xianxia-sword-rain/
// package import: import createVFX from '00gamedevs-vfx/effects/xianxia-sword-rain';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add xianxia-sword-rain --dir ./src/vfx
// note: imports shared runtime from ../../runtime/xianxiaSwordRain.js (use the cli or website for a standalone single file)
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
// 修仙劍雨 / Xianxia Sword Rain — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group to the scene, call fx.update(deltaSeconds), and render normally with renderer.render(scene,camera) or built-in calibrated Level-2 selective glow via fx.render(renderer,scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) or prewarmXianxiaSwordRainAssets(renderer,camera) for zero first-cast shader compile hitch.
// 20 distinct visible layer types (<=20 scene draw calls, ~71k peak triangles, shared zero-copy static VBOs, DynamicDrawUsage streaming buffers, 8-gon decals, single-pass premultiplied shockwave, 100% WebGL1/WebGL2 & transparent canvas safe).
// Deterministic 8.5-second 3-act ultimate timeline at speed 1: giant 3-tier Bagua-Hexagram sky array & 110+ sword summon (0-2.0s), 5.0s torrential barrage of 220 sleek swords across R=30 battlefield from H=40 sky canopy with 3D shock crowns, ground shockwaves, parallax bedrock cracks & basalt debris (2.0-7.0s), and 1.5s hilt-to-tip sword dissolution with 1,400 rising spirit motes & clean sky wipe (7.0-8.5s).
// Full game-controllable API: fallOrder ('inside-out'|'random'), landingPattern ('circle'|'ring'|'cluster'|'line'), timingMode ('waves'|'uniform'|'crescendo'), areaRadius (default 30), skyHeight (default 40), swordCount (40-360), custom strikes array via setStrikes(), terrain height sampling via setGroundHeightFn(), deterministic schedule via getImpactSchedule(), and real-time damage callbacks via onImpact() & onPhaseChange().
// seek(seconds) scrubs deterministically; reset() replays; dispose() releases owned GPU resources cleanly. Procedural textures only; zero camera shake, Impact Frame, or external assets.
import { MAX_RAIN_SWORDS, XIANXIA_SWORD_RAIN, XIANXIA_SWORD_RAIN_DEFAULTS, XIANXIA_SWORD_RAIN_DURATION, clearXianxiaSwordRainCache, createXianxiaSwordRainEffect, normalizeXianxiaSwordRainOptions, prewarmXianxiaSwordRainAssets } from '../../runtime/xianxiaSwordRain.js';
export {XIANXIA_SWORD_RAIN,XIANXIA_SWORD_RAIN_DURATION,XIANXIA_SWORD_RAIN_DEFAULTS,MAX_RAIN_SWORDS,normalizeXianxiaSwordRainOptions,prewarmXianxiaSwordRainAssets,clearXianxiaSwordRainCache};
export const defaultOptions={"size":1,"speed":1,"skyHeight":40,"swordScale":0.72,"intensity":1.04,"trailLength":1.25,"dissolveDrift":1.2,"density":1,"glowIntensity":1,"summonDuration":2,"rainDuration":5,"outroDuration":1.5,"fallDuration":0.48,"timingMode":"waves","fallOrder":"inside-out","swordCount":220,"targetCenter":[0,0,0],"areaRadius":30,"innerRadius":0,"landingPattern":"circle","groundY":0,"colorCore":"#f6feff","colorPrimary":"#24b4ff","colorAccent":"#82f0ff","colorSteel":"#9fbde0","colorDeep":"#0d2868","colorCloud":"#0c1528","colorSpark":"#b8f8ff","seed":20261226,"quality":"high"};
export default function createVFX(options={}){return createXianxiaSwordRainEffect({"id":"xianxia-sword-rain","seed":20261226,"lifecycle":{"start":2,"end":1.5}},{...defaultOptions,...options});}
