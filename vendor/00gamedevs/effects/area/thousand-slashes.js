// Thousand Slashes (area) — live preview: https://00gamedevs.com/en/effects/thousand-slashes/
// package import: import createVFX from '00gamedevs-vfx/effects/thousand-slashes';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add thousand-slashes --dir ./src/vfx
// note: imports shared runtime from ../../runtime/thousandSlashes.js (use the cli or website for a standalone single file)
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
// 一瞬千斬 / Thousand Slashes — Three.js 0.187.0 / WebGL2.
// Add fx.group at the ground center (XZ, +Y up), call update(deltaSeconds), then render normally.
// A one-shot ends after duration seconds at speed 1; reset() replays and seek(seconds) samples the timeline.
// For camera-facing glow, call setCameraPosition(worldPosition) before drawing or use fx.render(renderer,scene,camera).
// detail sets blade thickness (0.25–4×); duration is 1–8 s; density adjusts secondary slashes and ground marks. No external assets, damage or collision.
import { THOUSAND_SLASHES, ThousandSlashesVFX, createThousandSlashesEffect, derivePaletteFromBase, normalizeThousandSlashesOptions } from '../../runtime/thousandSlashes.js';
export {ThousandSlashesVFX,derivePaletteFromBase};
export const defaultOptions={"color":"#ff5514","size":1,"speed":1,"detail":2,"density":1,"duration":2.5};
export default function createVFX(options={}){return createThousandSlashesEffect({"id":"thousand-slashes","seed":202611,"lifecycle":{"start":0.05,"end":0.36}},{...defaultOptions,...options});}
