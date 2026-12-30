// Rainbow Black Hole (area) — live preview: https://00gamedevs.com/en/effects/rainbow-black-hole/
// package import: import createVFX from '00gamedevs-vfx/effects/rainbow-black-hole';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add rainbow-black-hole --dir ./src/vfx
// note: imports shared runtime from ../../runtime/rainbowBlackHole.js (use the cli or website for a standalone single file)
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
// 七彩黑洞 / Rainbow Black Hole — Three.js r187 / WebGL2.
// Add fx.group at the singularity center (+Y up), call fx.update(deltaSeconds, camera), then fx.render(renderer,scene,camera) in place of renderer.render to retain the localized gravitational lensing pass.
// One 10-second 4-act cinematic loopable timeline at speed 1 (steady state around 3.5s). seek(seconds) samples visual time; reset() replays.
// Supports quality:'high'|'medium'|'low', tiltDeg, coreScale, jetIntensity, ribbonIntensity, flareIntensity, finaleIntensity, warpStrength, warpRadius, chromaticStrength, and 6 spectrum colors.
// Also exports { RainbowBlackHoleVFX, LocalGravitationalLensingShader } for custom EffectComposer pipelines. Procedural DataTexture only; no external assets.
import { LocalGravitationalLensingShader, RAINBOW_BLACK_HOLE, RainbowBlackHoleVFX, createRainbowBlackHoleEffect, normalizeRainbowBlackHoleOptions } from '../../runtime/rainbowBlackHole.js';
export {RainbowBlackHoleVFX,LocalGravitationalLensingShader};
export const defaultOptions={"size":1,"speed":1,"tiltDeg":32,"coreScale":1,"jetIntensity":1,"ribbonIntensity":1.1,"flareIntensity":1.2,"finaleIntensity":1,"warpStrength":0.95,"warpRadius":2.25,"chromaticStrength":0.45,"gold":"#ffca28","magenta":"#ff0099","cyan":"#00e5ff","lime":"#a2ff00","violet":"#5c12ff","orange":"#ff5500","quality":"high"};
export default function createVFX(options={}){return createRainbowBlackHoleEffect({"id":"rainbow-black-hole","seed":91211,"lifecycle":{"start":0.56,"end":1.26}},{...defaultOptions,...options});}
