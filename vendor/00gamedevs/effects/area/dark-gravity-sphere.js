// Dark Gravity Sphere (area) — live preview: https://00gamedevs.com/en/effects/dark-gravity-sphere/
// package import: import createVFX from '00gamedevs-vfx/effects/dark-gravity-sphere';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add dark-gravity-sphere --dir ./src/vfx
// note: imports shared runtime from ../../runtime/darkGravitySphere.js (use the cli or website for a standalone single file)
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
// 暗黑重力球 / Dark Gravity Sphere — Three.js r187 / WebGL2.
// Add fx.group at ground level (+Y up) and call fx.update(deltaSeconds).
// Call fx.render(renderer,scene,camera) to face lightning and smoke toward the camera.
// For multiple casts, call fx.setCamera(camera) on each and render once.
// One 5.5-second cast at speed 1. Impact at 4.07s. seek(seconds) samples visual time; reset() replays.
// Uses procedural textures. No camera motion, external assets or gameplay collision.
import { DARK_GRAVITY_SPHERE, createDarkGravitySphereEffect, normalizeDarkGravitySphereOptions } from '../../runtime/darkGravitySphere.js';
export const defaultOptions={"size":1,"speed":1};
export default function createVFX(options={}){return createDarkGravitySphereEffect({"id":"dark-gravity-sphere","lifecycle":{"start":1.21,"end":0.55}},{...defaultOptions,...options});}
