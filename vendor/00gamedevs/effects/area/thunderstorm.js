// Thunderstorm (area) — live preview: https://00gamedevs.com/en/effects/thunderstorm/
// package import: import createVFX from '00gamedevs-vfx/effects/thunderstorm';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add thunderstorm --dir ./src/vfx
// note: imports shared runtime from ../../runtime/thunderstorm.js (use the cli or website for a standalone single file)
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
// 雷鳴暴風雨 / Thunderstorm — Three.js r187 / WebGL2.
// Add fx.group at ground level and call fx.update(deltaSeconds, camera).
// Call fx.render(renderer,scene,camera) in place of renderer.render to retain the optical glow.
// One 10-second performance; fx.seek(seconds) samples visual time. fx.reset() replays.
// The group origin is the strike plane. No terrain, camera motion, sound or external assets.
import { THUNDERSTORM, createThunderstormEffect, normalizeThunderstormOptions } from '../../runtime/thunderstorm.js';
export const defaultOptions={"color":"#28b8ff","secondaryColor":"#a855f7","cloudColor":"#324260","sparkColor":"#ff8528","size":1,"speed":1,"bloomIntensity":0,"strikeDensity":1,"boltThickness":1,"swirlSpeed":1,"rainIntensity":1,"erosionSharpness":1,"cloudHeight":2,"quality":"high"};
export default function createVFX(options={}){return createThunderstormEffect({"id":"thunderstorm","seed":7741,"lifecycle":{"start":1.5,"end":2.5}},{...defaultOptions,...options});}
