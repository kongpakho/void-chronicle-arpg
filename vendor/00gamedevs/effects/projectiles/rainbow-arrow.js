// Rainbow Arrow (projectiles) — live preview: https://00gamedevs.com/en/effects/rainbow-arrow/
// package import: import createVFX from '00gamedevs-vfx/effects/rainbow-arrow';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add rainbow-arrow --dir ./src/vfx
// note: imports shared runtime from ../../runtime/rainbowArrow.js (use the cli or website for a standalone single file)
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
// 七彩箭 / Rainbow Arrow — Three.js r187 / WebGL1 & WebGL2.
// Add fx.group to the scene and call fx.update(deltaSeconds).
// Works with plain renderer.render(scene,camera) or built-in shared calibrated Level-2 selective glow via fx.render(renderer,scene,camera).
// Optional during loading: await fx.prewarm(renderer,camera,scene) or warmupRainbowArrowEffect(renderer,camera) for zero first-shot stutter.
// Deterministic 7.36-second 3-act archery showcase at speed 1: giant celestial bow overcharge draw & muzzle launch (0-1.24s), supersonic rainbow-ribbon flight (1.24-5.22s), and 2.06s heavy through-target shockwave & crystal rain detonation (5.22-7.36s).
// Full event-driven game combat API: createVFX({ mode:'game', onImpact }) + fx.fire({ origin, direction, speed, skipDraw, target }), fx.setDirection(dir, speed), fx.setEndpoints(from, to, speed), fx.hit(worldPos, surfaceNormal), fx.stop(), fx.getTipOffset(), fx.getTipWorldPosition().
// Supports quality:'ultra'|'high'|'medium', glowIntensity, waveSpeed, waveAmp, tailSpread, intensity, starIntensity, saturation, density, and 6 spectrum colors.
// seek(seconds) samples visual time deterministically; reset() replays; dispose() releases owned GPU resources. Procedural DataTextures only; zero camera shake or external assets.
import { RAINBOW_ARROW, RAINBOW_ARROW_DEFAULTS, RAINBOW_ARROW_DURATION, RAINBOW_ARROW_MAX_PARTICLES, RAINBOW_ARROW_TIP_LOCAL_X, createRainbowArrowEffect, normalizeRainbowArrowOptions, rainbowArrowTipOffset, releaseRainbowArrowCaches, warmupRainbowArrowEffect } from '../../runtime/rainbowArrow.js';
export {RAINBOW_ARROW,RAINBOW_ARROW_DURATION,RAINBOW_ARROW_TIP_LOCAL_X,RAINBOW_ARROW_DEFAULTS,rainbowArrowTipOffset,normalizeRainbowArrowOptions,warmupRainbowArrowEffect,releaseRainbowArrowCaches};
export const defaultOptions={"size":1,"speed":1,"glowIntensity":1,"waveSpeed":1,"waveAmp":1,"tailSpread":1,"intensity":1.05,"starIntensity":1.15,"saturation":1.15,"density":1,"colorCore":"#f6fcff","colorMagenta":"#ff1a8c","colorGold":"#ffe429","colorEmerald":"#00f296","colorCyan":"#00d8ff","colorViolet":"#7b2cff","quality":"ultra"};
export default function createVFX(options={}){return createRainbowArrowEffect({"id":"rainbow-arrow","seed":4219,"lifecycle":{"start":1.24,"end":2.14}},{...defaultOptions,...options});}
