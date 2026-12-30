// Rainbow Flame (area) — live preview: https://00gamedevs.com/en/effects/rainbow-flame/
// package import: import createVFX from '00gamedevs-vfx/effects/rainbow-flame';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add rainbow-flame --dir ./src/vfx
// note: imports shared runtime from ../../runtime/rainbowFlame.js (use the cli or website for a standalone single file)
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
// 七彩火焰 / Rainbow Flame — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group at ground level (+Y up) and call fx.update(deltaSeconds).
// Works with plain renderer.render(scene,camera) or built-in shared calibrated Level-2 selective glow via fx.render(renderer,scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) or prewarmRainbowFlameCache({ renderer, camera }) for zero first-cast stutter.
// Configurable 3-20 second 360-degree 4-act timeline (default 8s at speed 1: ignition burst 0.04s, mid-show zenith surge, 7-color outline dissolve at closing).
// Supports duration (3-20s, default 8s), quality:'high'|'medium'|'low', glowIntensity, intensity, turbulence, wingSpread, starIntensity, saturation, density, and 6 spectrum colors.
// seek(seconds) samples visual time deterministically; reset() replays; dispose() releases owned GPU resources. Procedural DataTexture only; no camera shake or external assets.
import { RAINBOW_FLAME, RAINBOW_FLAME_DEFAULTS, RAINBOW_FLAME_DURATION, clearRainbowFlameCache, createRainbowFlameEffect, getRainbowFlameCacheStats, normalizeRainbowFlameOptions, prewarmRainbowFlameCache } from '../../runtime/rainbowFlame.js';
export {prewarmRainbowFlameCache,clearRainbowFlameCache};
export const defaultOptions={"size":1,"speed":1,"duration":8,"glowIntensity":1,"intensity":1.05,"turbulence":1.08,"wingSpread":1,"starIntensity":1.15,"saturation":1.16,"density":1,"colorCore":"#fff2b2","colorWarm":"#ff5c00","colorMagenta":"#ff087f","colorEmerald":"#0ae69e","colorCobalt":"#1645ff","colorVoid":"#2b0659","quality":"high"};
export default function createVFX(options={}){return createRainbowFlameEffect({"id":"rainbow-flame","seed":20261219,"lifecycle":{"start":0.85,"end":1.82}},{...defaultOptions,...options});}
