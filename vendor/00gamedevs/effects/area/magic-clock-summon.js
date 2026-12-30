// Magic Clock Summon (area) — live preview: https://00gamedevs.com/en/effects/magic-clock-summon/
// package import: import createVFX from '00gamedevs-vfx/effects/magic-clock-summon';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add magic-clock-summon --dir ./src/vfx
// note: imports shared runtime from ../../runtime/magicClockSummon.js (use the cli or website for a standalone single file)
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
// 魔法時鐘召喚 / Magic Clock Summon — Three.js
// Add fx.group at ground center (+Y up, dial facing +Z). Call fx.update(deltaSeconds) before rendering.
// Pass onImpact to apply game damage when playback crosses hitTime. Call fx.containsPoint(worldPoint) to check the area.
// radius sets the ground circle and hit area. The outer shockwave is visual only. The hit occurs after hitTime / speed seconds.
// sustainDuration sets the total time for 12 counterclockwise ticks. An explicit hitTime takes priority. Read fx.duration for the full timeline.
// fx.getHitState() includes countdownStart, remaining (animation seconds), ticksRemaining (12 to 0 on the dial) and countingDown.
// fx.seek(seconds) scrubs without emitting hits. Use fx.reset() to replay and fx.dispose() to free resources.
import { createMagicClockSummonEffect } from '../../runtime/magicClockSummon.js';
export const defaultOptions={"size":1,"speed":1,"hitTime":21,"sustainDuration":12,"radius":3,"density":1,"glow":1,"orbitSpeed":1,"color":"#ffbd64","runeColor":"#89eaff","nebulaColor":"#8c60ff","seed":91871};
export default function createVFX(options={}){return createMagicClockSummonEffect({"id":"magic-clock-summon","seed":91871,"lifecycle":{"start":5,"end":3}},options,defaultOptions);}
