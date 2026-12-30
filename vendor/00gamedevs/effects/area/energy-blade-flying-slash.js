// Azure Blade Barrage (area) — live preview: https://00gamedevs.com/en/effects/energy-blade-flying-slash/
// package import: import createVFX from '00gamedevs-vfx/effects/energy-blade-flying-slash';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add energy-blade-flying-slash --dir ./src/vfx
// note: imports shared runtime from ../../runtime/energyBladeFlyingSlash.js (use the cli or website for a standalone single file)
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
// 蒼刃連爆 / Azure Blade Barrage — Three.js r187 / WebGL2.
// Add fx.group, call update(deltaSeconds), and render normally. One 2.4 s cast at speed 1.
// Ground is local XZ; the sequence travels from (-9.2,0,-3.2) to (8.8,0,3) at size 1.
// reset() replays; seek(seconds) samples visual time. The named class accepts local origin and target.
// No external assets, collision, damage, custom render pass or camera movement.
import { ENERGY_BLADE_SLASH, EnergyBladeFlyingSlashVFX, bladeImpactTimes, createEnergyBladeFlyingSlashEffect, normalizeEnergyBladeFlyingSlashOptions } from '../../runtime/energyBladeFlyingSlash.js';
export {EnergyBladeFlyingSlashVFX};
export const defaultOptions={"color":"#0095ff","quantity":8,"size":1,"speed":1,"detail":1,"density":1};
export default function createVFX(options={}){return createEnergyBladeFlyingSlashEffect({"id":"energy-blade-flying-slash","lifecycle":{"start":0.168,"end":0.43}},{...defaultOptions,...options});}
