// Dark Annihilation Beam (beams) — live preview: https://00gamedevs.com/en/effects/dark-annihilation-beam/
// package import: import createVFX from '00gamedevs-vfx/effects/dark-annihilation-beam';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add dark-annihilation-beam --dir ./src/vfx
// note: imports shared runtime from ../../runtime/darkAnnihilationBeam.js (use the cli or website for a standalone single file)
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
// 黑暗死滅光 / Dark Annihilation Beam — Three.js r187 / WebGL2.
// Add fx.group at ground level (+Y up) and call fx.update(deltaSeconds).
// Works with plain renderer.render(scene,camera) or built-in selective glow via fx.render(renderer,scene,camera).
// One 7-second cast at speed 1 (charge 0-2.0s, launch & impact 2.0-2.18s, sustain 2.18-6.0s, collapse 6.0-7.0s).
// Move the target in real time with fx.setTarget([x,y,z]) or fx.setAim(worldPoint); emitter stays stationary unless setEmitter/setEndpoints is called.
// seek(seconds) samples visual time; stop() ends gracefully; reset() replays; await fx.prewarm(renderer,camera,scene) pre-compiles all shaders for zero first-cast stutter. Procedural textures only; no camera shake, pointer handlers or external assets.
import { DARK_ANNIHILATION_BEAM, DARK_ANNIHILATION_BEAM_CONTROLS, DARK_ANNIHILATION_BEAM_DEFAULTS, DARK_ANNIHILATION_BEAM_LAYERS, DARK_ANNIHILATION_BEAM_TIMING, createDarkAnnihilationBeamCore, createDarkAnnihilationBeamEffect, normalizeDarkAnnihilationBeamOptions } from '../../runtime/darkAnnihilationBeam.js';
export const defaultOptions={"color":"#ff0868","outerAuraColor":"#6d1cff","size":1,"beamRadius":1,"orbScale":1,"impactScale":1,"rockScale":1,"inkTurbulence":1,"glowIntensity":1,"density":1,"beamDuration":4,"speed":1};
export default function createVFX(options={}){return createDarkAnnihilationBeamEffect({"id":"dark-annihilation-beam","lifecycle":{"start":2,"end":1}},{...defaultOptions,...options});}
