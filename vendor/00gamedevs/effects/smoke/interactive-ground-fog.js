// Interactive Ground Fog (smoke) — live preview: https://00gamedevs.com/en/effects/interactive-ground-fog/
// package import: import createVFX from '00gamedevs-vfx/effects/interactive-ground-fog';
// standalone copy: npx github:00vchannel/00GameDevs-VFX-Library add interactive-ground-fog --dir ./src/vfx
// note: imports shared runtime from ../../runtime/groundFog.js (use the cli or website for a standalone single file)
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
// Interactive Ground Fog — Three.js r187, WebGL2.
// scene.add(fx.group); fx.setTerrain((x,z)=>0); fx.prepare(renderer);
// Each frame: fx.update(dt); fx.render(renderer,scene,camera) REPLACES renderer.render.
// One render call covers every fog field in this scene. No automatic input or animation loop.
// blast(position,direction), stir(position,velocity), setObstacle(position,velocity): WORLD coordinates.
// One moving influence, approximate flow; not physical obstacle collision.
// setTerrain(heightAt): local XZ, +Y up, sampled 256x256 over [-48,48]; resets simulation.
// Flat by default. Terrain and models remain host-owned. Upright uniform scale and yaw supported.
// reset preserves terrain, transform and settings; stop fades in one second; dispose at teardown.
// No support for caves, stacked floors, camera inside fog or arbitrary postprocessing composition.
import { createInteractiveGroundFog, groundFogDefaults } from '../../runtime/groundFog.js';
export const defaultOptions={"density":1,"strength":1,"swirl":1,"recovery":1};
export default function createVFX(options={}){return createInteractiveGroundFog({...defaultOptions,...options});}
