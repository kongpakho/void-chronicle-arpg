// Energy Sword Wave (area) — live preview: https://00gamedevs.com/en/effects/energy-sword-wave/
// package import: import createVFX from '00gamedevs-vfx/effects/energy-sword-wave';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add energy-sword-wave --dir ./src/vfx
// note: imports shared runtime from ../../runtime/energySwordWave.js (use the cli or website for a standalone single file)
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
// 扇形劍氣 / Energy Sword Wave — Three.js 0.187.0 / WebGL2.
// Add fx.group and call update(deltaSeconds). Reset replays from the same placement.
// Launch point: group origin. XZ ground, +Y up, +Z forward; one 1.55-second cast at speed 1.
// quantity: 1–5 (default 5); spread: 1 for a 60-degree fan. No external assets or render hook.
import { ENERGY_SWORD_WAVE, EnergySwordWaveFanVFX, EnergySwordWaveVFX, createEnergySwordWaveEffect, normalizeEnergySwordWaveOptions } from '../../runtime/energySwordWave.js';
export {EnergySwordWaveVFX,EnergySwordWaveFanVFX};
export const defaultOptions={"quantity":5,"spread":1,"theme":"azure","size":1,"speed":1,"detail":1};
export default function createVFX(options={}){return createEnergySwordWaveEffect({"id":"energy-sword-wave","lifecycle":{"start":0.078,"end":0.31}},{...defaultOptions,...options});}
