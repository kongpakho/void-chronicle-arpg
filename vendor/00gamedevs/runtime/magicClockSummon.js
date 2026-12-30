import * as THREE from "three";
var __vfxModule = (function(exports, three) {

Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region \0rolldown/runtime.js
	var __create = Object.create;
	var __defProp = Object.defineProperty;
	var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
	var __getOwnPropNames = Object.getOwnPropertyNames;
	var __getProtoOf = Object.getPrototypeOf;
	var __hasOwnProp = Object.prototype.hasOwnProperty;
	var __copyProps = (to, from, except, desc) => {
		if (from && typeof from === "object" || typeof from === "function") {
			for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) {
					__defProp(to, key, {
						get: ((k) => from[k]).bind(null, key),
						enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
					});
				}
			}
		}
		return to;
	};
	var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
		value: mod,
		enumerable: true
	}) : target, mod));

//#endregion
three = __toESM(three, 1);

//#region src/effects/option-values.js
/** @param {unknown} value @param {number} min @param {number} max @param {number} fallback */
	function finiteRange(value, min, max, fallback) {
		return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
	}
	/** @param {unknown} value @param {string} fallback */
	function hexColor(value, fallback) {
		return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
	}

//#endregion
//#region src/effects/magic-clock-summon-options.js
	const defaultHold = 12;
	const defaultHit = 21;
	const end = 3;
	const MAGIC_CLOCK_SUMMON = Object.freeze({
		duration: 24,
		start: 5,
		end,
		color: "#ffbd64",
		seed: 91871,
		maxParticles: 540
	});
	function patchMagicClockTiming(current, patch = {}) {
		if (patch?.sustainDuration === void 0 && patch?.hitTime === void 0) return patch;
		const oldHold = current.sustainDuration ?? defaultHold, oldHit = current.hitTime ?? defaultHit;
		const hold = finiteRange(patch.sustainDuration, .5, 30, oldHold);
		const automatic = Number((oldHit - oldHold + hold).toFixed(9));
		const hitTime = finiteRange(patch.hitTime ?? automatic, 2, 39, oldHit);
		return {
			...patch,
			hitTime,
			sustainDuration: Math.min(hold, Number((hitTime - 1).toFixed(9)))
		};
	}
	function normalizeMagicClockSummonOptions(options = {}) {
		const o = options && typeof options === "object" ? options : {};
		const timing = patchMagicClockTiming({}, {
			sustainDuration: defaultHold,
			...o
		});
		return {
			size: finiteRange(o.size, .5, 2, 1),
			speed: finiteRange(o.speed, .25, 2, 1),
			hitTime: timing.hitTime ?? defaultHit,
			sustainDuration: timing.sustainDuration ?? defaultHold,
			radius: finiteRange(o.radius, 1, 8, 3),
			density: finiteRange(o.density, 0, 1.5, 1),
			glow: finiteRange(o.glow, 0, 2, 1),
			orbitSpeed: finiteRange(o.orbitSpeed, 0, 3, 1),
			color: hexColor(o.color, MAGIC_CLOCK_SUMMON.color),
			runeColor: hexColor(o.runeColor, "#89eaff"),
			nebulaColor: hexColor(o.nebulaColor, "#8c60ff"),
			seed: Math.floor(finiteRange(o.seed, 1, 2147483647, MAGIC_CLOCK_SUMMON.seed))
		};
	}

//#endregion
//#region src/effects/clock-metal.js
	const pi$1 = Math.PI;
	const tau$2 = 2 * pi$1;
	const cs = Math.cos;
	const sn = Math.sin;
	const polar = (r, a, z) => [
		cs(a) * r,
		sn(a) * r,
		z
	];
	const clamp = (x) => Math.max(0, Math.min(1, x));
	function ramp(a, b, x) {
		const u = clamp((x - a) / (b - a));
		return u * u * (3 - 2 * u);
	}
	function casting() {
		const p = [], ids = [], finish = [], indices = [];
		let joint = 0;
		function face(v, shade) {
			const n = p.length / 3;
			for (const x of v) {
				p.push(...x);
				ids.push(joint);
				finish.push(shade);
			}
			indices.push(n, n + 1, n + 2);
			if (v.length === 4) indices.push(n + 2, n + 3, n);
		}
		function bevel(path, front, depth, shade, peak) {
			const [x, y] = path.reduce(([x, y], [a, b]) => [x + a / path.length, y + b / path.length], [0, 0]);
			for (let j = 0; j < path.length; j++) {
				const a = path[j], b = path[(j + 1) % path.length], z = front - depth;
				face([
					[...a, front],
					[...b, front],
					[
						x,
						y,
						front + peak
					]
				], shade);
				face([
					[...a, z],
					[
						x,
						y,
						z
					],
					[...b, z]
				], shade * .82);
				face([
					[...a, z],
					[...b, z],
					[...b, front],
					[...a, front]
				], shade * .65);
			}
		}
		function bar(x, y, X, Y, w, W, z, d = .055, s = 1, peak = .015) {
			const l = Math.hypot(X - x, Y - y), u = (Y - y) / l, v = (x - X) / l;
			bevel([
				[x - w * u, y - w * v],
				[x + w * u, y + w * v],
				[X + W * u, Y + W * v],
				[X - W * u, Y - W * v]
			], z, d, s, peak);
		}
		function jewel(x, y, w, h, a, z, d, s, peak) {
			bevel([
				[w, 0],
				[0, h],
				[-w, 0],
				[0, -h]
			].map(([u, v]) => [x + cs(a) * u - sn(a) * v, y + sn(a) * u + cs(a) * v]), z, d, s, peak);
		}
		function turn(profile, steps = 96, start = 0, end = tau$2) {
			for (let i = 0; i < steps; i++) {
				const a = start + (end - start) * i / steps, b = start + (end - start) * (i + 1) / steps;
				profile.forEach(([r, z, s], j) => {
					const [R, Z] = profile[(j + 1) % profile.length];
					face([
						polar(r, a, z),
						polar(R, a, Z),
						polar(R, b, Z),
						polar(r, b, z)
					], s);
				});
			}
			if (end - start < tau$2 - .001) for (const a of [start, end]) {
				const [r, z] = profile[0];
				for (let j = 1; j < profile.length - 1; j++) {
					const [u, v] = profile[j], [U, V] = profile[j + 1];
					face([
						polar(r, a, z),
						polar(u, a, v),
						polar(U, a, V)
					], .53);
				}
			}
		}
		function band(r, R, z, d, s, n = 64, start = 0, end = tau$2) {
			const k = Math.min((R - r) * .27, .022);
			turn([
				[
					r,
					z - k,
					s
				],
				[
					r + k,
					z,
					s
				],
				[
					R - k,
					z,
					s * 1.3
				],
				[
					R,
					z - k,
					s * .6
				],
				[
					R,
					z - d + k,
					s
				],
				[
					R - k,
					z - d,
					s
				],
				[
					r + k,
					z - d,
					s
				],
				[
					r,
					z - d + k,
					s * .6
				]
			], n, start, end);
		}
		function build() {
			const g = new three.BufferGeometry();
			for (const [key, values, size] of [
				[
					"position",
					p,
					3
				],
				[
					"part",
					ids,
					1
				],
				[
					"finish",
					finish,
					1
				]
			]) g.setAttribute(key, new three.Float32BufferAttribute(values, size));
			g.setIndex(indices);
			g.computeVertexNormals();
			return g;
		}
		return {
			build,
			bar,
			jewel,
			turn,
			band,
			set(id) {
				joint = id;
			}
		};
	}
	function bezel() {
		const g = casting();
		for (let j = 0; j < 12; j++) {
			g.set(j);
			const a = j * tau$2 / 12, start = a - pi$1 / 12, end = a + pi$1 / 12;
			g.turn([
				[
					1.66,
					.105,
					1.35
				],
				[
					1.68,
					.149,
					.54
				],
				[
					1.696,
					.149,
					.86
				],
				[
					1.71,
					.118,
					.11
				],
				[
					1.782,
					.118,
					1.2
				],
				[
					1.8,
					.152,
					.62
				],
				[
					1.815,
					.152,
					.3
				],
				[
					1.829,
					.13,
					1.14
				],
				[
					1.85,
					.16,
					1.02
				],
				[
					1.96,
					.146,
					1.18
				],
				[
					1.985,
					.12,
					.24
				],
				[
					1.99,
					.1,
					1.25
				],
				[
					2.022,
					.085,
					.58
				],
				[
					2.022,
					.043,
					.34
				],
				[
					2.005,
					.028,
					.14
				],
				[
					2.005,
					-.04,
					.75
				],
				[
					2.022,
					-.052,
					.45
				],
				[
					2.022,
					-.099,
					1.3
				],
				[
					1.98,
					-.144,
					.87
				],
				[
					1.839,
					-.157,
					.62
				],
				[
					1.81,
					-.125,
					.16
				],
				[
					1.707,
					-.125,
					1.3
				],
				[
					1.68,
					-.145,
					.55
				],
				[
					1.66,
					-.118,
					.36
				]
			], 12, start, end);
			for (let i = -2; i <= 2; i++) {
				const b = a + i * tau$2 / 60;
				for (const side of [-1, 1]) {
					const c = cs(b), s = sn(b), z = side > 0 ? .137 : -.119;
					g.bar(1.704 * c, 1.704 * s, 1.78 * c, 1.78 * s, i ? .009 : .022, i ? .008 : .017, z, .019, 1.35, .004);
				}
			}
			if (j % 3) {
				g.jewel(1.9 * cs(a), 1.9 * sn(a), .061, .051, a, .16, .33, .54, .03);
				g.jewel(1.9 * cs(a), 1.9 * sn(a), .039, .033, a, .18, .36, 1.4, .028);
			}
			for (let i = -2; i <= 2; i++) {
				const b = a + i * tau$2 / 60;
				g.bar(2.002 * cs(b), 2.002 * sn(b), 2.016 * cs(b), 2.016 * sn(b), .012, .008, .03, .07, i ? .54 : 1.35, .002);
			}
		}
		return g.build();
	}
	function markers() {
		const g = casting();
		for (let i = 0; i < 4; i++) {
			g.set(i);
			const a = i * pi$1 / 2;
			const diamond = (r, w, h, z, s, k) => g.jewel(r * cs(a), r * sn(a), w, h, a, z, 2 * z, s, k);
			diamond(1.92, .25, .174, .162, .48, .085);
			diamond(1.93, .195, .129, .195, 1.28, .095);
			diamond(1.96, .106, .063, .258, -1, .037);
			diamond(2.184, .195, .085, .047, 1.26, .088);
			for (const k of [-1, 1]) {
				const b = a + k * .133;
				g.bar(1.757 * cs(a), 1.757 * sn(a), 1.994 * cs(b), 1.994 * sn(b), .028, .002, .179, .352, 1, .02);
			}
		}
		return g.build();
	}
	function chapterRing() {
		const g = casting();
		for (let i = 0; i < 12; i++) {
			g.set(i);
			const a = i * tau$2 / 12;
			g.band(1.135, 1.216, .133, .266, 1.24, 12, a - pi$1 / 12, a + pi$1 / 12);
			g.jewel(1.14 * cs(a), 1.14 * sn(a), .096, .053, a, .13, .26, 1.22, .028);
		}
		return g.build();
	}
	function wheel() {
		const g = casting();
		g.band(.714, .901, .064, .128, .84);
		g.band(.752, .781, .078, .156, 1.32);
		g.band(.147, .347, .085, .17, .94, 36);
		g.band(.15, .211, .097, .194, 1.3, 32);
		for (let i = 0; i < 20; i++) {
			const a = i * tau$2 / 20, c = cs(a), s = sn(a);
			g.bar(.86 * c, .86 * s, c, s, .088, .062, .058, .116, .96, .014);
			if (i % 4 === 0) g.bar(.312 * c, .312 * s, .742 * c, .742 * s, .072, .044, .042, .084, .72, .021);
		}
		return g.build();
	}
	function hand(short) {
		const g = casting(), f = short ? .84 : 1;
		function rod(x, y, X, Y, w, W) {
			g.bar(x * f, y, X * f, Y, w, W, .031, .062, 1.42, .016);
		}
		rod(-.52, 0, -.343, 0, .003, .046);
		rod(-.34, 0, .41, 0, .034, .022);
		rod(.82, 0, 1.34, 0, .036, .003);
		for (const k of [-1, 1]) {
			rod(-.39, 0, -.29, .068 * k, .014, .018);
			rod(-.29, .068 * k, -.19, 0, .018, .015);
			rod(.21, 0, .373, k * .066, .011, .02);
			rod(.373, k * .066, .63, 0, .02, .012);
			rod(.61, 0, .785, k * (short ? .14 : .082), .014, .026);
			rod(.785, k * (short ? .14 : .082), 1.012, 0, .026, .016);
			if (short) for (let i = 0; i < 12; i++) {
				const a = i * pi$1 / 6;
				rod(.64 + .109 * cs(a), k * .094 + .081 * sn(a), .64 + .109 * cs(a + pi$1 / 6), k * .094 + .081 * sn(a + pi$1 / 6), .018, .018);
			}
		}
		g.jewel(.78 * f, 0, .09, .045, 0, .05, .1, -1, .012);
		return g.build();
	}
	const metalVS = `
attribute float part,finish;
uniform mat4 pose[12];
varying vec3 N,P;
varying float polish;
void main(){
  mat4 m=pose[int(part)];
  vec4 p=modelViewMatrix*m*vec4(position,1.);
  N=normalMatrix*mat3(m)*normal;
  P=p.xyz;
  polish=finish;
  gl_Position=projectionMatrix*p;
}`;
	const metalFS = `
varying vec3 N,P;
varying float polish;
uniform vec3 gold,ice;
uniform float power,t;
void main(){
  vec3 v=normalize(-P),n=normalize(N);
  if(dot(n,v)<0.) n=-n;
  vec3 r=reflect(-v,n);
  float w=.84*r.y-.54*r.x+.22*sin(r.x*6.+t*.58)+.067*P.y+.024*P.x;
  float key=pow(max(0.,dot(n,vec3(-.43,.71,.55))),2.);
  float strip=.8*exp(-15.*abs(w-.32))+.58*exp(-22.*abs(w+.5));
  float rim=pow(1.-max(0.,dot(v,n)),3.);
  float wave=.5+.5*cos(9.*w+1.5*r.x);
  vec3 base=polish<0.?ice:mix(gold,vec3(.62,.48,.53),.14);
  float l=abs(polish)*(.078+.45*key+.19*wave+.76*strip+.12*rim);
  vec3 col=mix(base*base,base,.86)*l + vec3(1.,.88,.68)*(.48*strip+.13*key+.073*rim+.21*max(l-.64,0.));
  if(polish<0.)col+=ice*(.37+wave*.55);
  if(polish>=0.&&polish<.026)col=vec3(.003,.009,.027)+ice*.026*rim;
  gl_FragColor=vec4(col+base*power*step(.026,abs(polish)),1.);
  #include <colorspace_fragment>
}`;
	const modelCache = /* @__PURE__ */ new Map();
	function clockwork(parent, uniforms) {
		const parts = [], tmp = new three.Object3D(), zero = new three.Matrix4();
		const piece = (name, make, instances = 1) => {
			if (!modelCache.has(make)) modelCache.set(make, {
				g: make(),
				uses: 0
			});
			const cache = modelCache.get(make);
			cache.uses++;
			const pose = Array.from({ length: 12 }, () => new three.Matrix4());
			const material = new three.ShaderMaterial({
				uniforms: {
					...uniforms,
					pose: { value: pose }
				},
				vertexShader: instances > 1 ? metalVS.replace("pose[int(part)]", "pose[gl_InstanceID]") : metalVS,
				fragmentShader: metalFS,
				side: three.DoubleSide
			});
			const mesh = instances > 1 ? new three.InstancedMesh(cache.g, material, instances) : new three.Mesh(cache.g, material);
			mesh.frustumCulled = false;
			mesh.name = name;
			parent.add(mesh);
			parts.push({
				mesh,
				cache,
				make
			});
			return (i, x, y, z, rx, ry, rz, k, px = 0, py = 0) => {
				tmp.position.set(x, y, z);
				tmp.rotation.set(rx, ry, rz);
				tmp.scale.setScalar(Math.max(0, k));
				tmp.updateMatrix();
				pose[i].copy(tmp.matrix);
				if (px || py) pose[i].multiply(zero.makeTranslation(-px, -py, 0));
			};
		};
		const frame = piece("bezel", bezel), inner = piece("chapter", chapterRing), compass = piece("compass", markers);
		const gears = piece("gears", wheel, 8);
		const hour = piece("hour", hourHand), minute = piece("minute", minuteHand), hub = piece("hub", spindle);
		const reverse = piece("reverse hands", minuteHand, 2);
		const wheels = [
			[
				2.46,
				.54,
				2.1
			],
			[
				.76,
				.556,
				2.17
			],
			[
				3.89,
				.49,
				2.13
			],
			[
				5.59,
				.49,
				2.18
			],
			[
				5.16,
				.29,
				2.15
			],
			[
				2.08,
				.252,
				2.12
			],
			[
				3.42,
				.3,
				1.92
			],
			[
				.26,
				.245,
				2.035
			]
		];
		function ground(y, clearance) {
			const floor = -2.7 + clearance;
			return y < floor ? floor + (floor - y) * .29 : y;
		}
		function update(t, hourAngle, minuteAngle, motion) {
			for (let i = 0; i < 12; i++) {
				const a = i * tau$2 / 12, x = cs(a), y = sn(a);
				const at = 2.68 + .128 * ((i + 3) % 12);
				const join = ramp(at, at + .38, t);
				const q = clamp((t - 12 - .012 * (i % 4)) / (1.28 + .3 * cs(i * 4.6)));
				const travel = q * (1.25 + q * (2.5 - 2.75 * q)), roll = sn(i * 34.2 + 1.12);
				const d = travel * (4.6 + 1.19 * roll);
				const r = 1.85 + .71 * (1 - join);
				const z = travel * sn(i * 7.75 + .55) * 3.48;
				const h = y * r + travel * (1.88 * y + .47 * roll + 1.55) - q * q * 5.14;
				const k = join * (1 - ramp(.46, 1, q));
				frame(i, x * (r + d) - y * travel * .65, ground(h, k * .47), (1 - join) * .59 + z, q * (cs(i) * 5.5 + 1.7), .9 * (1 - join) + q * sn(i * 52) * 4, (1 - join) * .75 + q * roll * 5, k, 1.85 * x, 1.85 * y);
				const seat = 5.52 + .063 * ((15 - i) % 12);
				const j = ramp(seat, seat + .29, t);
				const v = 1.17 + d * .71;
				inner(i, x * v + y * travel, ground(y * 1.17 + travel * (2.45 + y * 1.97) - q * q * 6.5, .32), -z * .92, -q * 6.6, 1.7 * (1 - j) + q * 4, q * cs(i) * 5, j * (1 - ramp(.39, 1, q)), 1.17 * x, 1.17 * y);
				if (i % 3 === 0) {
					const lock = 3.91 + .204 * ((i / 3 + 1) % 4);
					const enter = ramp(lock, lock + .34, t);
					const base = 1.96 + .54 * (1 - enter);
					compass(i / 3, x * (base + 1.06 * d) + y * d * .44, ground(y * base + travel * (2.4 + y * 2.23) - q * q * 4.6, .23), z * .72, q * 5, q * 3, q * roll * 4, enter * (1 - ramp(.42, 1, q)), 1.96 * x, 1.96 * y);
				}
			}
			for (let i = 0; i < wheels.length; i++) {
				const [a, s, r] = wheels[i], odd = i % 2 ? 1 : -1;
				const j = ramp(4.56 + .124 * i, 5.04 + .124 * i, t);
				const q = clamp((t - 12 - .015 * (i % 3)) / (1.47 + .075 * i)), travel = q * (1.27 + q * (2.3 - 2.57 * q));
				const angle = a - .26 * (1 - j) * odd;
				const radius = r + 1.48 * (1 - j);
				const dx = cs(angle) * (radius + (4.68 + .54 * sn(i)) * travel) + travel * sn(a) * odd;
				const dy = sn(angle) * radius + (2.29 + sn(a) * 1.93) * travel - q * q * 5.84;
				const dz = -.24 - (i >= 4 ? .13 : 0) + travel * cs(i * 4.29 + .26) * 4.17;
				gears(i, dx, ground(dy, s * .96), dz, (1 - j) * .48 + q * odd * 5.4, q * cs(i * 3) * 4.13, (motion * .22 / s + (1 - j) * 2 + q * 8.5) * odd, s * ramp(0, .45, j) * (1 - ramp(.51, 1, q)));
			}
			const q = clamp((t - 12.19) / 1.86), exit = 1 - ramp(.45, 1, q);
			const k = ramp(7.55, 8.23, t) * exit, long = ramp(8.24, 8.98, t) * exit;
			const fly = q * (2 - q), loft = fly * 2.15 - 4.16 * q * q;
			hour(0, -fly * 3.4, loft, .211 + fly * 2.6, q * 4.8, q, hourAngle + q * 6.31, k);
			minute(0, fly * 3.7, loft * 1.16, .303 - fly * 1.62, -q * 4, 3.65 * q, minuteAngle - q * 6.5, long);
			reverse(0, fly * 3.4, loft, -.211 - fly * 2.6, q * 4.8, q, pi$1 - hourAngle - q * 6.31, k * .84);
			reverse(1, -fly * 3.7, loft * 1.16, -.303 + fly * 1.62, -q * 4, 3.65 * q, pi$1 - minuteAngle + q * 6.5, long);
			hub(0, 0, -q * q * 2.06, 0, 7 * q, 5 * q, 0, ramp(7.08, 7.52, t) * (1 - ramp(.25, .8, q)));
		}
		return {
			update,
			dispose() {
				for (const { cache, make, mesh } of parts) {
					mesh.material.dispose();
					mesh.dispose?.();
					if (--cache.uses === 0) {
						cache.g.dispose();
						modelCache.delete(make);
					}
				}
			}
		};
	}
	function hourHand() {
		return hand(true);
	}
	function minuteHand() {
		return hand(false);
	}
	function spindle() {
		const g = casting();
		g.band(.003, .269, .387, .774, .48, 48);
		g.band(.207, .265, .413, .826, 1.44, 48);
		g.band(.198, .211, .425, .85, -1, 48);
		g.band(.001, .202, .419, .838, .012, 40);
		for (let i = 0; i < 12; i++) {
			const a = tau$2 * i / 12;
			g.jewel(.244 * cs(a), .244 * sn(a), i % 3 ? .024 : .065, .029, a, .416, .832, 1.24, .015);
		}
		return g.build();
	}

//#endregion
//#region src/effects/clock-face.js
	function skyField() {
		const n = 256, bytes = new Uint8Array(n * n * 4);
		let state = 1307;
		for (let i = 0; i < bytes.length; i++) {
			state = Math.imul(1664525, state) + 1013904223 >>> 0;
			bytes[i] = state >>> 24;
		}
		const map = new three.DataTexture(bytes, n, n);
		map.wrapS = map.wrapT = three.RepeatWrapping;
		map.generateMipmaps = true;
		map.magFilter = three.LinearFilter;
		map.minFilter = three.LinearMipmapLinearFilter;
		map.needsUpdate = true;
		return map;
	}
	function script() {
		if (typeof document === "undefined" && typeof OffscreenCanvas === "undefined") return new three.Texture();
		const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1024, 1024) : document.createElement("canvas");
		canvas.width = 1024;
		canvas.height = 1024;
		const ctx = canvas.getContext("2d");
		if (!ctx?.save) return new three.Texture();
		ctx.fillStyle = "white";
		const polygon = (...pairs) => {
			ctx.beginPath();
			for (let i = 0; i < pairs.length; i += 2) ctx.lineTo(pairs[i], pairs[i + 1]);
			ctx.closePath();
			ctx.fill();
		};
		const serif = (x, y, w) => polygon(x - w, y, x + w, y, x + w, y * .94, x + 4, y * .88, x - 5, y * .88, x - w, y * .94);
		[
			"XII",
			"I",
			"II",
			"III",
			"IV",
			"V",
			"VI",
			"VII",
			"VIII",
			"IX",
			"X",
			"XI"
		].forEach((letters, i) => {
			const widths = [...letters].map((c) => c === "I" ? 31 : 55);
			let x = -widths.reduce((a, b) => a + b) / 2;
			ctx.save();
			ctx.translate(128 + 256 * (i % 4), 128 + 256 * Math.floor(i / 4));
			ctx.scale(1.05, 1);
			[...letters].forEach((c, j) => {
				const w = widths[j];
				ctx.save();
				ctx.translate(x + w / 2, 0);
				x += w;
				if (c === "I") {
					polygon(-7, -57, 7, -57, 6, 57, -7, 57);
					serif(0, -58, 14);
					serif(0, 58, 14);
				} else if (c === "X") {
					polygon(-26, -57, -12, -57, 25, 57, 10, 57);
					polygon(15, -57, 22, -57, -16, 57, -23, 57);
					for (const k of [-1, 1]) {
						serif(k * 18, -58, 10);
						serif(k * 18, 58, 10);
					}
				} else {
					polygon(-27, -57, -11, -57, 5, 36, 18, -57, 26, -57, 5, 58, -3, 58);
					serif(-18, -58, 12);
					serif(21, -58, 9);
				}
				ctx.restore();
			});
			ctx.restore();
		});
		const digits = [
			[[
				0,
				-44,
				18,
				-38,
				25,
				-15,
				25,
				15,
				18,
				38,
				0,
				44,
				-18,
				38,
				-25,
				15,
				-25,
				-15,
				-18,
				-38,
				0,
				-44
			]],
			[[
				-19,
				-29,
				2,
				-43,
				2,
				40
			], [
				-18,
				40,
				20,
				40
			]],
			[[
				-23,
				-24,
				-17,
				-38,
				0,
				-44,
				17,
				-38,
				23,
				-22,
				18,
				-6,
				-23,
				39,
				22,
				39,
				24,
				29
			]],
			[[
				-22,
				-31,
				-11,
				-42,
				7,
				-42,
				21,
				-33,
				22,
				-18,
				14,
				-6,
				-3,
				-2,
				14,
				2,
				24,
				14,
				21,
				31,
				9,
				42,
				-11,
				42,
				-23,
				31
			]],
			[[
				12,
				43,
				12,
				-42,
				7,
				-42,
				-24,
				12,
				-24,
				16,
				25,
				16
			]],
			[[
				20,
				-42,
				-17,
				-42,
				-22,
				-5,
				-7,
				-12,
				11,
				-12,
				23,
				0,
				23,
				26,
				11,
				40,
				-8,
				43,
				-23,
				32
			]],
			[[
				17,
				-41,
				1,
				-40,
				-15,
				-25,
				-23,
				-4,
				-23,
				20,
				-16,
				37,
				0,
				44,
				17,
				37,
				24,
				21,
				21,
				4,
				8,
				-6,
				-10,
				-5,
				-23,
				6
			]],
			[[
				-24,
				-30,
				-24,
				-41,
				24,
				-41,
				2,
				1,
				-9,
				43
			]],
			[[
				0,
				-2,
				-18,
				-12,
				-21,
				-26,
				-14,
				-39,
				0,
				-44,
				14,
				-39,
				21,
				-26,
				18,
				-12,
				0,
				-2,
				-20,
				10,
				-23,
				28,
				-15,
				40,
				0,
				44,
				15,
				40,
				23,
				28,
				20,
				10,
				0,
				-2
			]],
			[[
				-17,
				41,
				-1,
				40,
				15,
				25,
				23,
				4,
				23,
				-20,
				16,
				-37,
				0,
				-44,
				-17,
				-37,
				-24,
				-21,
				-21,
				-4,
				-8,
				6,
				10,
				5,
				23,
				-6
			]]
		];
		ctx.strokeStyle = "white";
		ctx.lineWidth = 10;
		ctx.lineCap = "square";
		ctx.lineJoin = "round";
		digits.forEach((glyph, i) => {
			ctx.save();
			ctx.translate(64 + 128 * (i % 8), 832 + 128 * Math.floor(i / 8));
			for (const path of glyph) {
				ctx.beginPath();
				for (let j = 0; j < path.length; j += 2) ctx.lineTo(path[j], path[j + 1]);
				ctx.stroke();
			}
			ctx.restore();
		});
		const atlas = new three.CanvasTexture(canvas);
		atlas.anisotropy = 4;
		return atlas;
	}
	let sky;
	let roman;
	let users$1 = 0;
	const vortex = `
uniform float t,glow,power,progress,motion,tick,collapse;
uniform vec3 gas,ice,gold;
uniform sampler2D noiseMap;
varying vec2 p;
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float fuzz(vec2 q){
  return dot(vec4(texture2D(noiseMap,q).r,texture2D(noiseMap,q*2.18).g,
                  texture2D(noiseMap,q*4.51).b,texture2D(noiseMap,q*9.7).a),vec4(.5,.27,.15,.08));
}
void main(){
  float r=length(p);
  float bloom=smoothstep(6.78,7.72,t);
  float edge=1.-smoothstep(1.69-.72*collapse,1.7,r);
  if(edge<.005)discard;
  float appear=smoothstep(5.70,6.43,t);
  if(appear<.01)discard;
  vec3 col=vec3(.003,.006,.019)+ice*.021*exp(-5.*abs(r-1.49));
  // Inverse sampling rotation. Read the sky from the same side as the
  // numerals, so both dials advance counterclockwise. Anchor the poster.
  vec2 face=vec2(gl_FrontFacing?p.x:-p.x,p.y);
  float spin=motion-9.65;
  float pull=collapse*(1.82-.59*r);
  vec2 q=turn(4.3*r-1.6*r*r+.31*(9.65-spin)-pull)*face;
  vec2 w=texture2D(noiseMap,.013*q+vec2(.2,motion*.0025)).rg-.5;
  float cloud=fuzz(q*.028+.005*w);
  float warp=(cloud-.5)*.7;
  vec2 axis=turn(2.5*r-.55*r*r+warp)*q;
  float f=fuzz(.067*axis+vec2(motion*.002,.07));
  float band=axis.y/max(.01,r);
  float arch=cos(13.*r-1.7*9.65+.37*spin+warp*8.+band*3.);
  float arm=pow(max(.0,1.-abs(band+.24*arch)),2.);
  float thick=smoothstep(.21,.92,(.5*cloud+.48*f)+.27*arm+.13*arch);
  vec3 rose=mix(gas,vec3(1.,.046,.145),.76);
  vec3 hue=mix(gas,ice,smoothstep(.39,.93,cloud+.26*arch));
  hue=mix(hue,rose,smoothstep(-.19,.46,axis.x+cloud*.44-.21));
  float density=(.038+.82*thick*thick)*(.57+.43*arm);
  float haze=smoothstep(.04,.62,r)*(1.-smoothstep(1.,1.88,r));
  float glint=pow(max(0.,f*.82+.24*cloud+.15*arm),7.);
  vec3 galaxy=hue*density+(ice*.72+vec3(.38))*glint;
  galaxy+=gas*.20*exp(-8.*abs(r-.97-.1*arch));
  galaxy+=vec3(.95,.48,.23)*pow(max(0.,arm*f),3.);
  float mantle=mix(1.-.75*smoothstep(1.19,1.21,r),1.,collapse);
  col+=galaxy*haze*bloom*mantle*(1.+1.3*collapse);
  vec2 st=turn(.067*(9.65-spin)-pull)*face*53.;
  vec3 rng=texture2D(noiseMap,(floor(st)+.5)/256.).rgb;
  float star=max(0.,1.-length(fract(st)-.5)*3.5)*smoothstep(.925,1.,rng.z);
  col+=star*(.36+.32*sin(motion*3.+rng.r*55.))*(ice+vec3(.53));
  col+=ice*(exp(-22.*abs(r-1.225))*.25+exp(-35.*abs(r-1.65))*.097)*glow*(1.-collapse);
  col+=gold*power*.7*exp(-1.2*r);
  // A sapphire sweep erases the gold chapter track counter-clockwise.
  if(r>1.24 && t>8.15){
    float turn=fract(atan(-p.x*(gl_FrontFacing?1.:-1.),p.y)/6.2831853+1.);
    float head=min(abs(turn-progress),1.-abs(turn-progress));
    float arc=smoothstep(progress-.002,progress+.002,turn);
    float edgeLight=abs(r-1.611);
    float notch=smoothstep(.19,.29,abs(fract(60.*turn)-.5));
    float on=smoothstep(8.15,8.93,t)*(1.-smoothstep(.0,.33,collapse));
    float line=(1.-smoothstep(.006,.016,edgeLight))*(.23+.77*notch);
    col+=on*(mix(gas*.23,gold*1.86,arc)*line+
      (ice+vec3(.48))*exp(-105.*head)*(.34*glow+1.58*line)+
      gold*glow*(.16+.2*tick)*arc*exp(-36.*edgeLight));
  }
  gl_FragColor=vec4(col,edge*appear*(1.-smoothstep(.64,.98,collapse)));
  #include <colorspace_fragment>
}`;
	const numerals = `
attribute float number;
varying vec2 tc;
varying float intensity;
uniform float t,digits,tick,progress;
varying float decimal;
void main(){
  float side=dot(modelViewMatrix[2].xyz,-modelViewMatrix[3].xyz)<0.?-1.:1.;
  decimal=step(11.5,number);
  if(decimal>.5){
    bool tens=number>12.5;
    bool pair=digits>9.5;
    float digit=tens?floor(digits*.1):mod(digits,10.);
    intensity=smoothstep(8.86,9.,t)*(1.-smoothstep(12.10,12.19,t));
    if(tens&&!pair)intensity=0.;
    float dx=pair?(tens?-.074:.074):0.;
    vec2 scale=vec2(pair?.245:.334,pair?.279:.334)*(1.+.061*tick);
    vec2 xy=position.xy*scale+vec2(dx,0.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(xy.x*side,xy.y,.433*side,1.);
    tc=(vec2(mod(digit,8.),1.-floor(digit/8.))+uv)/8.;
    return;
  }
  float a=number*.523598776;
  float q=clamp((t-12.05-number*.009)/2.15,0.,1.);
  float u=smoothstep(6.21+.091*number,6.47+.091*number,t);
  float index=mod(12.-number,12.)/12.;
  float head=abs(index-progress);
  float hand=1.-smoothstep(.01,.105,min(head,1.-head));
  intensity=u*(1.-smoothstep(.58,1.,q))*(1.+.59*hand*smoothstep(8.74,9.,t));
  float r=1.435+.18*(1.-u)+(1.-pow(1.-q,3.))*(3.88+.87*cos(number*11.));
  float phi=a-.67*q;
  float b=phi+.31*q*sin(number*47.);

  vec2 offset=mat2(cos(b),-sin(b),sin(b),cos(b))*(position.xy*.61*(1.+q*.44));
  vec2 xy=r*vec2(sin(phi),cos(phi))+offset;
  xy.y+=q*1.8-q*q*3.7;
  xy.y=max(-2.19,xy.y-offset.y)+offset.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(xy.x*side,xy.y,
    side*(.061+q*(.57+sin(a*17.)*3.25)),1.);
  tc=(vec2(mod(number,4.),3.-floor(number/4.))+uv)/4.;
}`;
	const luminous = `
varying vec2 tc;
varying float intensity;
uniform float glow;
uniform vec3 ice;
uniform sampler2D glyphs;
varying float decimal;
void main(){
  float sharp=texture2D(glyphs,tc,-.33).a;
  if(decimal>.5){
    vec3 lit=mix(ice,vec3(1.),.63)*sharp+ice*glow*.37*textureLod(glyphs,tc,3.75).a;
    gl_FragColor=vec4(lit,intensity);
    #include <colorspace_fragment>
    return;
  }
  float mid=textureLod(glyphs,tc,4.65).a;
  float haze=textureLod(glyphs,tc,5.85).a;
  vec3 light=mix(ice,vec3(1.),.20)*sharp+ice*(mid*.22+haze*.10)*glow;
  vec2 edge=abs(fract(tc*4.)-.5);
  float mask=(1.-smoothstep(.32,.5,edge.x))*(1.-smoothstep(.31,.5,edge.y));
  gl_FragColor=vec4(light,intensity*mask);
  #include <colorspace_fragment>
}`;
	function dial(parent, uniforms) {
		if (users$1++ === 0) {
			sky = skyField();
			roman = script();
		}
		const disc = new three.Mesh(new three.CircleGeometry(1.7, 112), new three.ShaderMaterial({
			uniforms: {
				...uniforms,
				noiseMap: { value: sky }
			},
			transparent: true,
			depthWrite: true,
			side: three.DoubleSide,
			forceSinglePass: true,
			vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
			fragmentShader: vortex
		}));
		disc.name = "nebula";
		disc.renderOrder = 2;
		const g = new three.InstancedBufferGeometry(), plane = new three.PlaneGeometry();
		g.setIndex(plane.index);
		g.setAttribute("position", plane.attributes.position);
		g.setAttribute("uv", plane.attributes.uv);
		g.setAttribute("number", new three.InstancedBufferAttribute(Float32Array.from({ length: 14 }, (_, i) => i), 1));
		g.instanceCount = 14;
		const marks = new three.Mesh(g, new three.ShaderMaterial({
			uniforms: {
				...uniforms,
				glyphs: { value: roman }
			},
			side: three.DoubleSide,
			forceSinglePass: true,
			blending: three.AdditiveBlending,
			transparent: true,
			depthWrite: false,
			vertexShader: numerals,
			fragmentShader: luminous
		}));
		marks.name = "numerals";
		marks.frustumCulled = false;
		marks.renderOrder = 3;
		parent.add(disc, marks);
		return {
			disc,
			dispose() {
				disc.material.dispose();
				disc.geometry.dispose();
				marks.material.dispose();
				g.dispose();
				if (--users$1 === 0) {
					sky.dispose();
					roman.dispose();
					sky = roman = null;
				}
			}
		};
	}

//#endregion
//#region src/effects/clock-seal.js
	const tau$1 = 2 * Math.PI;
	const span = 1280;
	let atlas;
	let relief;
	let users = 0;
	const tracks = [
		[
			48,
			11,
			.02,
			.35,
			0,
			1,
			0
		],
		[
			74,
			4,
			.17,
			.46,
			0,
			-1,
			1
		],
		[
			306,
			9,
			.42,
			.86,
			0,
			1,
			0
		],
		[
			325,
			4,
			.61,
			.71,
			.5,
			-1,
			0
		],
		[
			356,
			5,
			.95,
			.79,
			0,
			-1,
			0
		],
		[
			441,
			8,
			1.15,
			1.01,
			0,
			1,
			0
		],
		[
			458,
			3,
			1.41,
			.85,
			0,
			-1,
			0
		],
		[
			505,
			6,
			1.56,
			1.13,
			.5,
			-1,
			1
		],
		[
			617,
			10,
			1.84,
			1.25,
			0,
			1,
			1
		],
		[
			641,
			4,
			2.14,
			1.08,
			.5,
			-1,
			.86
		],
		[
			674,
			7,
			2.46,
			1.2,
			0,
			1,
			0
		],
		[
			859,
			10,
			2.73,
			1.6,
			.5,
			-1,
			0
		],
		[
			877,
			3,
			3.04,
			1.34,
			0,
			1,
			0
		],
		[
			970,
			5,
			3.42,
			1.59,
			.5,
			-1,
			0
		],
		[
			1024,
			12,
			3.48,
			1.87,
			0,
			1,
			0
		]
	];
	function trackShader(first, last) {
		if (first === last) {
			const [r, w, start, dt, origin, sign, ice] = tracks[first];
			const lit = (n) => Number(n).toFixed(4);
			return "band=vec4(" + [
				r,
				w * .5,
				start,
				dt
			].map(lit).join(",") + ");sweep=vec3(" + [
				origin,
				sign,
				ice
			].map(lit).join(",") + ");";
		}
		const m = first + last >> 1;
		return "if(unit<" + ((tracks[m][0] + tracks[m + 1][0]) * .5).toFixed(1) + "){" + trackShader(first, m) + "}else{" + trackShader(m + 1, last) + "}";
	}
	function engraveDial() {
		const size = 1536;
		const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(size, size) : typeof document !== "undefined" ? document.createElement("canvas") : null;
		if (!canvas) return new three.DataTexture(/* @__PURE__ */ new Uint8Array(4), 1, 1);
		canvas.width = canvas.height = size;
		const c = canvas.getContext("2d", { alpha: false });
		c.translate(size / 2, size / 2);
		c.scale(size / (span * 2), size / (span * 2));
		c.lineJoin = "miter";
		c.miterLimit = 3;
		const colour = (t, cold) => "rgb(255," + Math.round(t * 40) + "," + Math.round(cold * 255) + ")";
		function turns(n, fn, offset = 0) {
			for (let i = 0; i < n; i++) {
				c.save();
				c.rotate((i + offset) * tau$1 / n);
				fn(i);
				c.restore();
			}
		}
		function paint(x, y, X, Y, start, duration, cold) {
			const g = c.createLinearGradient(x, y, X, Y);
			g.addColorStop(0, colour(start, cold));
			g.addColorStop(1, colour(start + duration, cold));
			return g;
		}
		function arc(r, w, t, d, a = -tau$1 / 4, length = tau$1, cold = 0) {
			const n = Math.ceil(Math.abs(length) * 2.6);
			c.lineWidth = w;
			for (let j = 0; j < n; j++) {
				const u = a + j / n * length, v = a + (j + 1) / n * length;
				c.strokeStyle = paint(r * Math.cos(u), r * Math.sin(u), r * Math.cos(v), r * Math.sin(v), t + d * j / n, d / n, cold);
				c.beginPath();
				c.arc(0, 0, r, u, v + (j === n - 1 ? 0 : Math.sign(length) * .001), length < 0);
				c.stroke();
			}
		}
		function pen(t, d, w, cold, ...p) {
			const g = paint(p[0], p[1], p[p.length - 2], p[p.length - 1], t, d, cold);
			c.beginPath();
			c.moveTo(p[0], p[1]);
			for (let j = 2; j < p.length; j += 2) c.lineTo(p[j], p[j + 1]);
			if (w) {
				c.strokeStyle = g;
				c.lineWidth = w;
				c.stroke();
			} else {
				c.fillStyle = g;
				c.fill();
			}
		}
		function gem(r, w, h, t, cold = 0) {
			pen(t, .165, 0, cold, 0, -r + h, w, -r, 0, -r - h, -w, -r);
		}
		function runes(n, r, h, t, d) {
			turns(n, (i) => {
				c.translate(0, -r);
				c.scale(h, h);
				const b = t + d * i / n, kind = i % 6;
				const mark = (offset, ...p) => pen(b + offset, .102, .147, 0, ...p);
				if (kind === 0 || kind === 4) {
					mark(0, -.35, .47, 0, -.45, .35, .47);
					mark(.06, -.34, .12, .34, kind === 4 ? -.16 : .12);
				} else if (kind === 1 || kind === 3) {
					mark(0, 0, .47, 0, -.48);
					mark(.04, -.38, kind === 1 ? -.25 : .34, 0, .07, .38, -.25);
				} else {
					mark(0, -.29, .5, -.29, -.45, .34, 0, -.29, .16);
					mark(.05, -.17, -.03, .34, kind === 2 ? .47 : -.47);
				}
			}, .5);
		}
		turns(8, (i) => {
			const t = .17 + i % 4 * .092, L = i % 2 ? 201 : 292;
			pen(t, .37, 0, 0, -3, -57, -34, -109, 0, -L, 1, -104);
			pen(t + .04, .345, 6, .08, 3, -57, 34, -109, 0, -L);
			pen(t + .14, .27, 4, .69, 0, -88, 0, -L + 40);
			for (const s of [-1, 1]) pen(.62 + i % 4 * .047, .29, 5, 0, 0, -L, s * 52, -126, s * 110, -152);
		});
		turns(8, (i) => {
			const t = .56 + i % 4 * .102;
			gem(230, 10, 29, t, .84);
			for (const s of [-1, 1]) pen(t, .28, 4, 0, 0, -182, s * 55, -263, s * 98, -237);
		}, .5);
		turns(60, (i) => {
			const b = .78 + i % 30 * .021;
			if (i % 5 === 0) gem(332, 10, 28, b);
			else pen(b, .11, 5, .08, 0, -324, 0, -341);
		});
		runes(36, 398, 46, 1.05, .94);
		turns(96, (i) => {
			if (Math.min(i % 12, 12 - i % 12) < 2) return;
			const b = 1.99 + i % 48 * .022;
			pen(b, .18, i % 3 ? 4 : 8, 1, 0, -616, 0, i % 3 ? -594 : -562);
			if (i % 3 === 0) gem(525, 7, 16, b + .06, .87);
		});
		turns(8, (i) => {
			const b = 2.27 + i % 4 * .214;
			for (const s of [-1, 1]) {
				pen(b, .21, 7, .96, 0, -467, s * 59, -556, 0, -663);
				pen(b + .09, .24, 4, 1, s * 49, -556, s * 84, -539, s * 147, -539);
				pen(b + .14, .23, 5, .74, s * 54, -562, s * 80, -584, s * 134, -584);
			}
			c.save();
			c.translate(0, -557);
			arc(39, 6, b + .14, .32, -tau$1 / 4, tau$1, 1);
			gem(0, 13, 29, b + .31, .19);
			c.restore();
		});
		turns(12, (i) => {
			const numeral = [
				"XII",
				"I",
				"II",
				"III",
				"IV",
				"V",
				"VI",
				"VII",
				"VIII",
				"IX",
				"X",
				"XI"
			][i];
			const advance = (ch) => ch === "I" ? 39 : 73;
			const b = 2.98 + i % 6 * .227;
			c.translate(0, -767);
			c.translate(-[...numeral].reduce((x, ch) => x + advance(ch), 0) / 2, 0);
			let j = 0;
			for (const ch of numeral) {
				const w = advance(ch), t = b + .085 * j++;
				c.translate(w / 2, 0);
				if (ch === "I") pen(t, .21, 16, 0, 0, -52, 0, 52);
				else {
					const foot = ch === "X" ? 26 : 0;
					pen(t, .21, 15, 0, -26, -52, foot, 52);
					pen(t + .054, .22, 8, 0, 26, -52, -foot, 52);
				}
				for (const sign of [-1, 1]) {
					if (sign === 1 && ch === "V") continue;
					for (const x of ch === "I" ? [0] : [-26, 26]) pen(t + (sign < 0 ? .016 : .188), .08, 7, 0, x - 15, sign * 52, x + 15, sign * 52);
				}
				c.translate(w / 2, 0);
			}
		});
		turns(12, (i) => {
			const b = 3.15 + i % 6 * .22;
			for (const s of [-1, 1]) {
				pen(b, .27, 5, 0, s * 93, -682, s * 42, -704, s * 21, -767, s * 45, -812, s * 102, -837);
				pen(b + .13, .17, 4, .76, s * 65, -727, s * 46, -766, s * 65, -799);
			}
			gem(766, 13, 56, b + .12, .88);
		}, .5);
		runes(72, 925, 47, 3.81, 1.46);
		turns(12, (i) => {
			const b = 4.24 + i % 6 * .187;
			const L = i % 3 ? 1150 : 1220;
			for (const s of [-1, 1]) {
				pen(b, .41, 9, 0, 0, -962, s * 76, -1025, 0, -L);
				pen(b + .08, .36, 5, 0, s * 37, -973, s * 88, -1001, s * 165, -991, s * 236, -1042);
				pen(b + .16, .31, 5, .12, s * 78, -1039, s * 121, -1098, s * 224, -1116);
				pen(b + .21, .31, 4, .75, s * 39, -1112, s * 98, -1141, s * 175, -1152);
			}
			gem(1044, 40, 77, b + .24);
			arc(1106, 5, b + .28, .41, -tau$1 / 4 + .126, tau$1 / 12 - .252);
			arc(1178, 4, b + .31, .45, -tau$1 / 4 + .049, tau$1 / 12 - .098);
			c.rotate(tau$1 / 24);
			gem(1125, 17, 53, b + .43, .75);
			for (const s of [-1, 1]) pen(b + .35, .27, 5, 0, 0, -1191, s * 44, -1112, 0, -1060);
		});
		const tex = new three.CanvasTexture(canvas);
		tex.anisotropy = 4;
		return tex;
	}
	function makeRelief() {
		const vertices = [], index = [], detail = [];
		for (let i = 0; i < 12; i++) {
			const a = i * tau$1 / 12, cs = Math.cos(a), sn = Math.sin(a), land = 4.91 + i % 6 * .187;
			function vertex(x, r, y, l, cold) {
				vertices.push((x * cs + r * sn) / 1024, y / 1024, (x * sn - r * cs) / 1024);
				detail.push(land, l, cold);
			}
			function facet(path, l, cold = 0) {
				const j = vertices.length / 3;
				for (const p of path) vertex(...p, l, cold);
				index.push(j, j + 1, j + 2);
				if (path.length === 4) index.push(j + 2, j + 3, j);
			}
			function boss(r, w, h, y, H, base, cold = 0) {
				const corners = [
					[
						0,
						r - h,
						y
					],
					[
						w,
						r,
						y
					],
					[
						0,
						r + h,
						y
					],
					[
						-w,
						r,
						y
					]
				];
				for (let j = 0; j < 4; j++) {
					const v = corners[j], u = corners[(j + 1) % 4];
					facet([
						v,
						u,
						[
							0,
							r,
							H
						]
					], [
						1.18,
						.48,
						.83,
						1.52
					][j], cold);
					facet([
						v,
						[
							v[0],
							v[1],
							base
						],
						[
							u[0],
							u[1],
							base
						],
						u
					], .27, cold);
				}
				facet(corners.map(([x, r]) => [
					x,
					r,
					base
				]), .37, cold);
			}
			for (const s of [-1, 1]) {
				const edge = (r, b, y) => [
					s * r * Math.sin(b),
					r * Math.cos(b),
					y
				];
				const profile = [
					[
						986,
						0,
						.23
					],
					[
						986,
						28,
						1.32
					],
					[
						997,
						38,
						.55
					],
					[
						1009,
						38,
						1.28
					],
					[
						1017,
						29,
						.22
					],
					[
						1017,
						8,
						.79
					],
					[
						1009,
						0,
						.18
					]
				];
				for (let j = 0; j < profile.length; j++) {
					const [r, y, l] = profile[j], [R, Y] = profile[(j + 1) % profile.length];
					for (let k = 0; k < 6; k++) {
						const u = .044 + k * .032, v = u + .032;
						facet([
							edge(r, u, y),
							edge(R, u, Y),
							edge(R, v, Y),
							edge(r, v, y)
						], l);
					}
					for (const b of [.044, .236]) facet([
						edge(r, b, y),
						edge(R, b, Y),
						edge(1001, b, 18)
					], .46);
				}
				const P = [
					s * 52,
					1034,
					22
				], Q = [
					s * 75,
					994,
					10
				], R = [
					s * 168,
					1074,
					3
				], S = [
					s * 89,
					1034,
					38
				];
				facet([
					P,
					Q,
					S
				], .73);
				facet([
					Q,
					R,
					S
				], .44);
				facet([
					S,
					R,
					P
				], 1.37);
				facet([
					P,
					R,
					Q
				], .22);
			}
			boss(1032, 66, i % 3 ? 112 : 161, 23, 79, 0);
			boss(1022, 38, 68, 64, 101, 1);
			boss(1022, 25, 48, 85, 137, -1.25, 1);
		}
		const g = new three.BufferGeometry();
		g.setAttribute("position", new three.Float32BufferAttribute(vertices, 3));
		g.setAttribute("stamp", new three.Float32BufferAttribute(detail, 3));
		g.setIndex(index);
		g.computeVertexNormals();
		g.computeBoundingSphere();
		g.boundingSphere.radius += .81;
		return g;
	}
	const reliefVertex = `
  attribute vec3 stamp;
  uniform float uTime;
  varying vec4 cut;
  varying vec3 positionEye,normalEye;
  void main(){
    float age=uTime-stamp.x;
    float rise=smoothstep(-.61,-.31,age);
    float fall=clamp((age+.29)/.29,0.,1.);
    float bounce=clamp(age/.195,0.,1.);
    float lift=.163*(1.-fall*fall)+.014*4.*bounce*(1.-bounce);
    float end=1.-smoothstep(12.23,13.19,age+4.91);
    vec3 p=position;
    float k=rise*end;
    float q=clamp((uTime-12.-.045*(stamp.x-4.91))/.85,0.,1.);
    float burst=q*(2.-q);
    p.xz*=1.+.54*burst;
    p.y=(p.y+lift+.27*4.*q*(1.-q))*k;
    cut=vec4(stamp.yz,k,age);
    positionEye=(modelViewMatrix*vec4(p,1.)).xyz;
    normalEye=normalMatrix*normal;
    gl_Position=projectionMatrix*vec4(positionEye,1.);
  }`;
	const reliefFragment = `
  varying vec4 cut;
  varying vec3 positionEye,normalEye;
  uniform vec3 uGold,uIce;
  uniform float uTime;
  void main(){
    if(cut.z<.001)discard;
    float hot=1.-smoothstep(0.,.39,abs(cut.w));
    float loaded=smoothstep(11.54,12.,uTime)*(1.-smoothstep(12.,12.61,uTime));
    vec3 n=normalize(normalEye);
    vec3 v=normalize(-positionEye);
    if(dot(n,v)<0.) n=-n;
    vec3 r=reflect(-v,n);
    float w=.84*r.y-.54*r.x+.22*sin(r.x*6.+uTime*.58)+.067*positionEye.y+.024*positionEye.x;
    float line=.88*exp(-15.*abs(w-.32))+.65*exp(-22.*abs(w+.5));
    float key=pow(max(0.,dot(n,vec3(-.43,.71,.55))),2.);
    float wave=.5+.5*cos(9.*w+1.5*r.x);
    vec3 c=mix(uGold,uIce,cut.y);
    float diffuse=cut.x*(.151+.46*key+.19*wave+.81*line)+cut.y*(.27+.38*wave);
    vec3 rgb=c*(diffuse+hot*.37+loaded*.35)+vec3(1.,.88,.68)*(.52*line+.11*key+.17*max(0.,diffuse-.64));
    gl_FragColor=vec4(rgb,cut.z);
    #include <colorspace_fragment>
  }`;
	const sealFragment = `
  varying vec2 vLocal;
  uniform sampler2D uMask;
  uniform vec3 uGold,uIce;
  uniform vec4 uTurn;
  uniform vec2 uSweep;
  uniform float uTime,uGlow;

  float falloff(float x,float k){return 1./(1.+x*x*k*k);}
  void main(){
    float t=uTime,r=length(vLocal);
    vec2 dir=vLocal/max(r,.001);
    vec2 rot=r<.452?uTurn.xy:(r<.654?uTurn.zw:vec2(1.,0.));
    mat2 spin=mat2(rot.x,rot.y,-rot.y,rot.x);
    vec2 p=vLocal*.4;
    vec2 uv=spin*p+.5;
    vec3 pic=textureGrad(uMask,uv,spin*dFdx(p)*.84,spin*dFdy(p)*.84).rgb;
    vec3 mid=textureLod(uMask,uv,3.3).rgb;
    vec3 haze=textureLod(uMask,uv,5.3).rgb;
    float timeAt=6.375*pic.g/max(.024,pic.r);
    float age=t-timeAt;
    float draw=smoothstep(-.048,.045,age)*smoothstep(.024,.16,pic.r);
    float bloom=smoothstep(-.05,.14,t-6.375*mid.g/max(.001,mid.r));
    float cold=clamp(pic.b/max(.001,pic.r),0.,1.);
    float gloss=pow(abs(dot(uSweep,dir)),6.);
    float pulse=smoothstep(11.45,12.,t)*(1.-smoothstep(12.,12.68,t));
    float fade=1.-smoothstep(12.46,14.94,t+.98*r);
    float head=falloff(age-.055,9.)*draw;
    float edge=1.-smoothstep(1.215,1.246,r);
    float ink=smoothstep(.012,.88,pic.r)*.68+pic.r*.32;
    vec4 band;
    vec3 sweep;
    float unit=r*1024.;
    ${trackShader(0, tracks.length - 1)}
    vec2 compass=spin*dir;
    float clockAngle=atan(compass.x,compass.y+.00001)*.159154943;
    float phase=fract((clockAngle-sweep.x)*sweep.y);
    float since=t-band.z-phase*band.w;
    float aa=max(.45,fwidth(unit)*.54);
    float distanceToArc=abs(unit-band.x);
    float arcWidth=band.y+aa;
    float coverage=clamp((arcWidth-distanceToArc)/(2.*aa),0.,min(1.,band.y/aa));
    float arcDraw=smoothstep(-.003,.012,since);
    float penLight=falloff(since-.036,10.);
    vec3 arcColour=mix(uGold,uIce,sweep.z);
    float ridge=coverage*arcDraw*(.76+.39*gloss+.72*penLight+.32*pulse);
    float spread=falloff(distanceToArc,1./(band.y+7.))*(.105+.12*penLight)*arcDraw;
    vec3 track=mix(arcColour,vec3(1.),.095+.29*penLight)*ridge+arcColour*spread*uGlow;
    float reach=smoothstep(.0,.43,t)*.24+smoothstep(.38,1.67,t)*.217+
                smoothstep(1.44,3.,t)*.203+smoothstep(2.43,4.1,t)*.22+smoothstep(3.59,5.32,t)*.125;
    float ground=(1.-smoothstep(reach-.012,reach+.007,r))*smoothstep(.02,.38,t);
    float skirt=smoothstep(3.95,5.47,t)*(1.-smoothstep(1.153,1.205,r));
    ground=max(ground,.85*skirt);
    float sun=exp2(-61.*r*r)*(.114+.29*falloff(t-4.72,3.)+.31*pulse);
    float shock=max(0.,t-12.);
    float wheel=min(shock*2.5,1.);
    float crest=r-1.23*(1.-(1.-wheel)*(1.-wheel));
    float wave=step(12.,t)*(1.-smoothstep(.15,.54,shock))*(1.41*falloff(crest,47.)+.44*falloff(crest,9.));
    float arc=atan(dir.x,dir.y+.00001);
    float radial=pow(max(0.,cos(12.*arc)),17.)+.44*pow(max(0.,cos(24.*arc)),24.);
    float shatter=radial*falloff(crest+.152,4.)*(1.-smoothstep(.14,.51,shock))*step(12.,t);
    wave+=shatter*.78;
    float seat=falloff(r-1.,123.)*pulse;
    // The local recoil moves inward from each opposed pair of locks.
    float recoil=0.;
    if(t>4.75&&t<6.58){
      float angle=atan(dir.x,dir.y+.00001)*1.9098593;
      float key=floor(angle+.5);
      float dt=t-(4.91+mod(key,6.)*.187);
      float sector=1.-smoothstep(.12,.48,abs(angle-key));
      recoil=sector*falloff(1.-r-1.29*dt,47.)*smoothstep(-.04,.035,dt)*(1.-smoothstep(.11,.54,dt));
    }
    vec3 tint=mix(uGold,uIce,cold);
    vec3 strokes=mix(tint,vec3(1.),.086+.34*head)*ink*draw;
    float light=.67+wave*.44+.43*gloss+1.34*head+.36*pulse;
    float outer=1.-.39*smoothstep(1.02,1.15,r);
    vec3 soft=mix(uGold,uIce,clamp(mid.b/max(.001,mid.r),0.,1.));
    vec3 halo=soft*(mid.r*(.21+.31*gloss+.69*head)*bloom+.135*haze.r*smoothstep(.08,.47,t-6.375*haze.g/max(.001,haze.r)));
    vec3 base=vec3(.002,.005,.016)+uIce*.018*falloff(r-.55,14.)+uGold*.021*falloff(r-.78,16.);
    vec3 rgb=max(strokes*light*outer,track)+uGlow*halo*outer+uGold*(seat+sun)+uIce*(.23*wave+.54*recoil)+uGold*.32*shatter+base*ground;
    float alpha=clamp(.83*ground+.86*max(coverage*arcDraw,pic.r*draw)+.35*(wave+seat+recoil),0.,.98);
    gl_FragColor=vec4(max(rgb,vec3(0.)),alpha);
    #include <colorspace_fragment>
    gl_FragColor*=edge*fade*smoothstep(.0,.13,t);
  }`;
	function createClockSeal() {
		const group = new three.Group();
		group.name = "Clock • celestial seal";
		const uniforms = {
			uMask: { value: atlas ??= engraveDial() },
			uGold: { value: new three.Color() },
			uIce: { value: new three.Color() },
			uTurn: { value: new three.Vector4() },
			uSweep: { value: new three.Vector2() },
			uTime: { value: 0 },
			uGlow: { value: 1 }
		};
		++users;
		function material(vertexShader, fragmentShader, premultipliedAlpha) {
			return new three.ShaderMaterial({
				uniforms,
				transparent: true,
				premultipliedAlpha,
				depthWrite: false,
				side: three.DoubleSide,
				forceSinglePass: true,
				toneMapped: false,
				vertexShader,
				fragmentShader
			});
		}
		const seal = new three.Mesh(new three.CircleGeometry(span / 1024, 112), material(`
    varying vec2 vLocal;
    void main(){
      vLocal=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`, sealFragment, true));
		seal.material.side = three.FrontSide;
		seal.renderOrder = .5;
		const underside = new three.Mesh(seal.geometry, material(seal.material.vertexShader, sealFragment, true));
		underside.material.side = three.BackSide;
		underside.renderOrder = 7;
		underside.material.polygonOffset = true;
		underside.material.polygonOffsetFactor = 1;
		underside.material.polygonOffsetUnits = 1;
		seal.rotation.x = underside.rotation.x = -Math.PI / 2;
		const locks = new three.Mesh(relief ??= makeRelief(), material(reliefVertex, reliefFragment, false));
		locks.material.depthWrite = true;
		locks.renderOrder = 1;
		group.position.y = .014;
		group.add(seal, locks, underside);
		let disposed = false;
		function update(t, settings) {
			group.visible = t > 0 && t < 14.94 && !disposed;
			if (!group.visible) return;
			locks.visible = t > 4.3 && t < 14.13;
			const ramp = three.MathUtils.smoothstep;
			const a = .325 * ramp(t, 2.27, 3.45) - .038 * ramp(t, 3.45, 3.72) + .113 * Math.max(0, t - 4);
			const b = -.42 * ramp(t, 3.29, 4.81) + .058 * ramp(t, 4.81, 5.04) - .059 * Math.max(0, t - 5.6);
			const sweep = .72 * t;
			uniforms.uTurn.value.set(Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b));
			uniforms.uSweep.value.set(Math.cos(sweep), Math.sin(sweep));
			uniforms.uTime.value = t;
			uniforms.uGold.value.set(settings.color);
			uniforms.uIce.value.set(settings.runeColor);
			uniforms.uGlow.value = settings.glow;
			group.scale.setScalar(settings.radius);
		}
		function dispose() {
			if (disposed) return;
			disposed = true;
			seal.geometry.dispose();
			seal.material.dispose();
			underside.material.dispose();
			locks.material.dispose();
			if (--users === 0) {
				atlas.dispose();
				atlas = null;
				relief.dispose();
				relief = null;
			}
			group.clear();
		}
		return {
			group,
			update,
			dispose
		};
	}

//#endregion
//#region src/effects/clock-light.js
	const pi = Math.PI;
	const tau = 2 * pi;
	const sin = Math.sin;
	const cos = Math.cos;
	function s(a, b, x) {
		const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
		return u * u * (3 - 2 * u);
	}
	const stripVertex = `
uniform float t,y,spin,motion,tick;
varying vec4 trace;
vec3 path(float u,float k){
  #if KIND == 1
    float a=u*6.2831853-1.570796+k*3.141593;
    float r=1.98+.10*k+.063*sin(5.*u);
    return vec3(r*cos(a),r*sin(a),.211-.16*k);
  #elif KIND == 2 || KIND == 3
    // The second strand winds above and below the spine of each path.
    float twist=sin(24.*u+motion*3.)*k*sin(3.141593*u);
    #if KIND == 2
      float a=6.2831853*u+spin;
      float r=2.86+.11*cos(3.*a+motion)+.145*twist;
      return vec3(cos(a)*r,.38*r*cos(a)-.12+1.21*sin(a)+.14*twist,2.12*sin(a)-.17*twist);
    #else
      float a=6.2831853*u-spin*1.14+3.141593;
      float r=2.69+.105*cos(2.*a+motion)+.12*twist;
      return vec3(cos(a)*r,-.84-.36*r*cos(a)-1.43*sin(a)+.156*twist,2.28*sin(a)+.146*twist);
    #endif
  #else
    float a=6.2831853*u+spin*.48+k*3.141593;
    float r=2.159+.056*sin(3.*a+motion*.74);
    return vec3(cos(a)*r,sin(a)*r,.29*sin(2.*a+.84));
  #endif
}
void main(){
  float u=position.x,k=position.z;
  float strength=1.,w=.19;
  #if KIND == 1
    float head=smoothstep(2.58,3.87,t);
    u=clamp(head-(1.-u)*.87,0.,1.);
    strength=(1.-smoothstep(.956,1.,position.x))*smoothstep(0.,.06,u)*smoothstep(.01,.72,position.x)*(1.-smoothstep(3.6,4.29,t));
    w=.16;
  #elif KIND == 2 || KIND == 3
    float head=smoothstep(7.65,9.,t);
    strength=smoothstep(.0,.17,head-u+.12)*smoothstep(0.,.043,min(u,1.-u));
    strength*=smoothstep(7.63,8.31,t)*(1.-smoothstep(11.98,12.41,t));
    w=k<.5?.174+.033*tick:.058;
  #else
    u=u*.368;
    strength=smoothstep(0.,.16,position.x)*(1.-smoothstep(.75,1.,position.x))*smoothstep(4.53,5.6,t)*(1.-smoothstep(12.,12.26,t));
    w=.086;
  #endif
  vec4 p=modelViewMatrix*vec4(path(u,k),1.);
  vec3 d=mat3(modelViewMatrix)*(path(u+.002,k)-path(u-.002,k));
  vec2 tangent=d.xy*p.z-d.z*p.xy;
  vec2 normal=vec2(tangent.y,-tangent.x)/max(.0001,length(tangent));
  p.xy+=normal*position.y*w*length(modelViewMatrix[0].xyz)*sqrt(strength)
      *smoothstep(.0,.28,length(tangent)/max(.0001,length(d)*length(p.xyz)));
  trace=vec4(position.y,position.x,k,strength);
  gl_Position=projectionMatrix*p;
}`;
	const stripFragment = `
uniform float t,glow,motion,tick;
uniform vec3 gold,gas,ice;
varying vec4 trace;
void main(){
  float x=trace.x,h=trace.y,k=trace.z;
  float fade=trace.w;
  vec3 col=gold;
  float line=exp(-36.*abs(x));
  float aura=exp(-4.8*abs(x))*(1.-smoothstep(.6,1.,abs(x)));
  #if KIND == 2 || KIND == 3
    #if KIND == 2
      float tail=1.-h;
      vec3 jewel=gold,veil=mix(gas,vec3(1.,.12,.16),.57);
    #else
      float tail=h;
      vec3 jewel=ice,veil=gas;
    #endif
    float comet=exp(-tail*5.);
    float braid=sin(28.*tail-motion*2.8);
    float shift=.22*braid;
    float wisps=exp(-13.*abs(x-shift))*(.45+.38*sin(h*36.+motion*3.));
    float pulse=.5+.5*cos(18.*tail+braid+motion*2.);
    float beads=pow(max(0.,cos(tail*213.63)),9.);
    col=mix(veil,jewel,clamp(.12+.56*pulse+comet+.7*k,0.,1.));
    line=exp(-23.*abs(x))+.46*exp(-34.*abs(x+.295*braid));
    line*=.45+.31*pulse+.73*comet+.24*tick;
    aura+=wisps+.44*exp(-5.*abs(x+.22*braid))*comet;
    fade*=k>.5?.33+.46*beads:.63+.24*comet;
  #elif KIND == 4
    col=mix(gold,ice,.5+.5*sin(h*8.));
    fade*=.74;
  #else
    line=exp(-15.*abs(x));
    aura+=.32*exp(-18.*abs(x+.107*sin(h*18.+t)));
  #endif
  vec3 lit=(col+.46)*line+col*glow*.58*aura;
  float alpha=fade*(1.-smoothstep(.58,1.,abs(x)));
  gl_FragColor=vec4(lit,alpha);
  #include <colorspace_fragment>
  #if KIND == 2 || KIND == 3
    gl_FragColor.rgb*=alpha;
    gl_FragColor.a=clamp((.52*line+.19*aura)*alpha,0.,.66);
  #endif
}`;
	function echo(parent, uniforms) {
		const g = new three.BufferGeometry(), pos = [], ids = [];
		for (let band = 0; band < 4; band++) for (let i = 0; i <= 192; i++) {
			const j = pos.length / 3;
			pos.push(i / 192, 0, band, i / 192, 1, band);
			if (i < 192) ids.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
		}
		g.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		g.setIndex(ids);
		const wave = add(parent, "echo", g, uniforms, 0, `
    uniform float t,y,reach;
    varying vec4 state;
    void main(){
      float lane=position.z,u=position.x,h=position.y;
      float age=t-12.;
      float a=u*6.2831853;
      vec2 dir=vec2(cos(a),sin(a));
      float q=clamp(age/(lane<.5?.84:lane<1.5?1.15:lane<2.5?.92:.64),0.,1.);
      float p=1.-(1.-q)*(1.-q)*(1.-q);
      // Show the entire first rim before it overtakes the camera.
      float flight=clamp(age/1.01,0.,1.);
      float r=1.25+6.65*mix(flight,smoothstep(.08,.88,flight),.57);
      vec3 pt;
      float light=.92*(1.-smoothstep(.72,1.33,age));
      if(lane<.5){
        // Longitudinal pressure front. The two sides twist in opposite directions.
        float elev=.024+.014*sin(3.*a+age*3.)+.031*cos(a);
        float wave=.009*sin(7.*a+4.*age)+.004*sin(17.*a-8.*age);
        float R=r*(.687+.389*h+wave*(1.-.61*h));
        pt=vec3(R*dir.x,R*elev+(.37-h)*.108,R*dir.y);
      }else if(lane<1.5){
        float R=(1.38+4.37*p)*(.82+.237*h+.008*cos(9.*a-age*5.));
        pt=vec3(dir.x*R,.78*dir.y*R,.61*dir.y*R);
        light=smoothstep(.12,.31,age)*(1.-smoothstep(.55,1.36,age));
        light*=smoothstep(-y+.04,-y+.55,pt.y);
      }else if(lane<2.5){
        float spread=smoothstep(.035,.95,age);
        float R=(.51+1.49*spread)*reach*(.687+.387*h);
        pt=vec3(dir.x*R,-y+.05+(.07+.031*sin(12.*a))*p,dir.y*R);
        light=smoothstep(.19,.4,age)*(1.-smoothstep(.89,1.5,age));
      }else{
        float R=reach*(.968+.18*p+.035*h);
        float H=(.065+.96*p)*(.61+.28*sin(12.*a+1.57)+.12*cos(31.*a-age*8.));
        pt=vec3(dir.x*R,-y+.045+h*H*reach,dir.y*R);
        light=smoothstep(.01,.135,age)*(1.-smoothstep(.26,.79,age));
      }
      state=vec4(u,h,lane,light);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
    }`, `
    varying vec4 state;
    uniform float t,glow;
    uniform vec3 ice,gold,gas;
    float line(float d,float w,float aa){
      return (1.-smoothstep(max(0.,w-aa),w+aa,abs(d)))*min(1.,w/aa);
    }
    void main(){
      float u=state.x,h=state.y,lane=state.z;
      float age=t-12.,light=state.w;
      float a=6.2831853*u;
      float aa=max(.002,fwidth(h)*.72);
      float ba=max(.001,fwidth(u));
      float teeth=sin(12.*a+age*4.);
      float surge=.5+.5*cos(a*7.+age*8.);
      float filigree=.5+.5*sin(19.*a-5.*age+2.5*sin(31.*a+age*7.));
      vec3 color;
      if(lane>2.5){
        float notch=abs(fract(u*12.+.5)-.5);
        float beam=line(notch,.009,ba*12.)+.75*line(notch-.071,.005,ba*12.);
        float flame=pow(max(.0,.5+.5*cos(89.*a+sin(37.*a)*3.)),4.);
        float plume=exp(-12.*notch);
        float veil=(.15+.24*filigree+.3*flame)*exp(-6.*h);
        color=mix(ice,gold,.44+.47*sin(6.*a))*(veil+plume*(.052+.19*flame)*glow);
        color+=(vec3(.17)+gold)*beam*(.45+.42*plume);
        light*=1.-smoothstep(.16+.37*plume,1.,h);
      }else{
        float dir=lane<.5?1.:-1.;
        float rot=u+age*dir*(lane>1.5?.09:.139);
        float phase=fract(rot*6.);
        float gap=smoothstep(.75,1.43,age);
        float mask=smoothstep(gap*.36,gap*.36+.052,phase)*(1.-smoothstep(.965-gap*.37,1.-gap*.37,phase));
        float front=h-.803;
        float eye=abs(fract(12.*rot+.5)-.5);
        float face=abs(fract(60.*rot+.5)-.5);
        float stroke=line(front,.019,aa)+.61*line(h-.869,.006,aa)+.64*line(h-.41,.011,aa);
        float tick=line(face,.051,ba*60.)*smoothstep(.54,.63,h)*(1.-smoothstep(.745,.759,h));
        float gem=line(eye+.76*abs(h-.611)-.119,.015,max(aa,ba*12.));
        float index=line(eye,.021,ba*12.)*smoothstep(.25,.54,h)*(1.-smoothstep(.86,.95,h));
        float ripple=h-.37-.111*teeth-.037*filigree;
        float arc=line(ripple,.014,aa)+.68*line(ripple-.077,.006,aa);
        float current=exp(-14.*abs(ripple))*(.23+.44*filigree)+exp(-12.*abs(front))*(.68+.38*surge);
        vec3 embers=lane<.5?ice:gold;
        vec3 mist=lane>1.5?ice:gas;
        color=mask*((embers+.36)*stroke+(gold+.23)*(tick+.86*gem+index)+mist*arc*.79);
        color+=glow*(mix(mist,embers,h)*current*(.64+.36*mask)+embers*.102*filigree);
        light*=smoothstep(.0,.16,h)*(1.-smoothstep(.88,1.,h));
        if(lane>.5&&lane<1.5)light*=.86*mix(.12,1.,smoothstep(-.39,.29,cos(3.*a-8.*age)));
      }
      // Limit overlapping veils while retaining the sharp rim, dial ticks
      // and chromatic separation of the sapphire and brass wave fronts.
      float peak=max(color.r,max(color.g,color.b));
      vec3 hue=color/max(.001,peak);
      float cover=smoothstep(.014,.61,peak)*.87;
      float bright=smoothstep(.08,1.45,peak);
      float strength=clamp(light,0.,1.);
      if(lane>2.5)strength*=.65;
      vec3 edgeColor=mix(hue*hue,vec3(1.),.21*bright);
      gl_FragColor=vec4(edgeColor,cover);
      #include <colorspace_fragment>
      gl_FragColor.rgb*=strength*(.85*cover+.25*bright+.13*min(1.,peak*4.));
      gl_FragColor.a*=strength;
    }`);
		wave.material.premultipliedAlpha = true;
		wave.material.blending = three.NormalBlending;
		return wave;
	}
	function fragments(parent, uniforms) {
		const g = new three.InstancedBufferGeometry(), positions = [], shade = [];
		const corners = [
			[-.71, -.84],
			[.81, -.59],
			[.42, .38],
			[-.37, 1.4]
		];
		for (let i = 0; i < 4; i++) {
			const a = corners[i], b = corners[(i + 1) % 4];
			for (const sign of [-1, 1]) {
				positions.push(...a, 0, ...b, 0, .02, -.11, sign * .34);
				shade.push(.87, .87, .21 + .18 * i);
			}
		}
		g.instanceCount = 84;
		g.setAttribute("position", new three.Float32BufferAttribute(positions, 3));
		g.setAttribute("sheen", new three.Float32BufferAttribute(shade, 1));
		const bits = add(parent, "summon", g, uniforms, 0, `
    uniform float t,y;
    attribute float sheen;
    varying vec3 glass;
    float hash(float id){return fract(sin(id*32.13+4.42)*413.73);}
    mat2 turn(float q){float c=cos(q),s=sin(q);return mat2(c,s,-s,c);}
    void main(){
      float id=float(gl_InstanceID);
      float b=hash(id),d=hash(id+15.),k=hash(id+77.);
      float a=id*2.3999632;
      float age=t-12.-b*.091;
      float q=clamp(age/(.99+d*.97),0.,1.);
      float fly=1.-pow(1.-q,3.);
      float strength=smoothstep(0.,.055,age)*(1.-smoothstep(.38,1.,q));
      float scale=(.057+.121*pow(b,3.))*strength;
      vec3 p=position*scale*vec3(.65,1.+k,.87);
      p.yz=turn(q*(7.+b*12.)+id)*p.yz;
      p.xy=turn(a+q*(6.+k*11.))*p.xy;
      p.xz=turn(k*4.+q*13.)*p.xz;
      float r=.35+b*1.4;
      float h=sin(a)*r+fly*(2.43*sin(a)+d*2.4+.54)-5.6*q*q;
      h=max(h,-y+.19)+max(.0,-y+.19-h)*.35;
      vec3 center=vec3((r+fly*(2.2+4.68*k))*cos(a),h,(d-.5)*fly*10.4);
      glass=vec3(k,sheen,.57+.43*cos(11.*id+q*16.));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(center+p,1.);
    }`, `
    varying vec3 glass;
    uniform vec3 ice,gold,gas;
    void main(){
      vec3 gem=glass.x<.43?gold:mix(gas,ice,glass.z);
      float bevel=smoothstep(.75,.864,glass.y);
      vec3 col=gem*(.13+glass.z*.72+bevel*.7)+vec3(.67,.64,.55)*bevel;
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`);
		bits.material.transparent = false;
		bits.material.blending = three.NormalBlending;
		bits.material.depthWrite = true;
		return bits;
	}
	const pointVertex = `
attribute vec4 point,style;
varying vec2 q;
varying vec4 param;
void main(){
  vec4 pos=modelViewMatrix*vec4(point.xyz,1.);
  vec2 plane=position.xy*2.;
  vec2 xy=plane*point.w*vec2(style.z,1.);
  float c=cos(style.w),s=sin(style.w);
  #if KIND == 2
    vec4 center=modelViewMatrix[3];
    vec2 axis=pos.xy-center.xy*(pos.z/center.z);
    float len=length(axis);
    c=axis.x/max(len,.0001);s=axis.y/max(len,.0001);
    xy.x*=min(1.,len/(point.w*style.z*length(modelViewMatrix[0].xyz)));
  #endif
  pos.xy+=mat2(c,s,-s,c)*xy*length(modelViewMatrix[0].xyz);
  q=plane;
  param=style;
  gl_Position=projectionMatrix*pos;
}`;
	const pointFragment = `
uniform vec3 gold,ice,gas;
uniform float glow;
varying vec2 q;
varying vec4 param;
void main(){
  float r=length(q),a=param.x;
  vec3 col=param.y<1.?mix(gold,ice,param.y):mix(ice,gas,param.y-1.);
  float core;
  #if KIND == 1
    if(param.y<0.){
      // Astral companions share the existing instanced star pass.
      bool sun=param.y>-.5;
      bool bead=param.y< -1.5;
      vec2 p=abs(q);
      float diamond=p.x*1.48+p.y;
      float hot=0.,halo=0.,cover=0.;
      vec3 glass=vec3(0.);
      if(bead){
        hot=(1.-smoothstep(.32,.5,diamond))+.68*exp(-14.*abs(diamond-.72));
        col=param.y< -2.5?ice:gold;
        halo=.27*exp(-3.*r);cover=hot*.31;
      }else{
        float phi=atan(q.y,q.x);
        vec2 b=abs(vec2(q.x+q.y,q.x-q.y)*.707107);
        float axis=min(p.x,p.y);
        float skew=min(b.x,b.y);
        float engrave=exp(-88.*abs(r-.59))*(.68+.32*cos(phi*12.));
        float band=exp(-75.*abs(r-.715))*smoothstep(.11,.28,cos(8.*phi));
        cover=(1.-smoothstep(.554,.60,r))*.934;
        glass=(sun?vec3(.054,.008,.009):vec3(.008,.013,.075))*cover;
        if(sun){
          float teeth=.395+.078*cos(12.*phi)+.031*cos(24.*phi);
          float core=1.-smoothstep(.234,.259,r);
          float rays=exp(-34.*abs(r-teeth))+.4*smoothstep(.87,1.,cos(12.*phi))*(1.-smoothstep(.29,.56,r));
          hot=.75*rays+.53*exp(-77.*abs(r-.264))+.35*exp(-58.*abs(r-.505));
          hot+=1.24*exp(-42.*axis-1.75*r)*smoothstep(.26,.36,r);
          glass+=core*mix(vec3(1.,.60,.19),vec3(.86,.156,.022),smoothstep(.0,.24,r));
          col=mix(gold,vec3(1.,.23,.031),.36);
        }else{
          vec2 hole=q-vec2(.164,.107);
          float crescent=(1.-smoothstep(.40,.428,r))*smoothstep(.32,.351,length(hole));
          vec2 spark=abs(q-vec2(.185,.097));
          hot=2.15*exp(-56.*min(spark.x,spark.y)-8.*length(spark));
          hot+=.59*exp(-45.*abs(r-.493));
          col=mix(ice,gas,.24);
          glass+=crescent*mix(ice*.86,vec3(.85,.98,1.),smoothstep(.0,.38,r));
        }
        hot+=engrave*.81+band+1.48*exp(-58.*abs(r-.615)-10.*min(axis,skew));
        halo=.24*exp(-3.14*r)+.17*exp(-10.*abs(r-.53));
        cover+=hot*.48;
      }
      float energy=min(a,1.)*(1.-smoothstep(.79,1.,r));
      gl_FragColor=vec4(glass+(col+.068)*hot+glow*col*halo,clamp(cover,0.,.98));
      #include <colorspace_fragment>
      gl_FragColor*=energy;
      return;
    }
    vec2 p=abs(q);
    float crossLight=exp(-48.*min(p.x,p.y)*(.44+r*4.))*exp(-2.6*r);
    float facet=1.-smoothstep(.33,.44,sqrt(p.x)+sqrt(p.y));
    core=(crossLight*2.35+facet+.67*exp(-33.*r));
    float aura=.67*exp(-4.72*r);
  #elif KIND == 2
    float taper=1.-smoothstep(.05,.98,abs(q.x));
    core=exp(-28.*abs(q.y))*taper;
    float aura=.52*exp(-6.*abs(q.y))*taper;
  #else
    core=1.-smoothstep(.04,.30,r);
    float aura=.55*exp(-4.6*r);
  #endif
  gl_FragColor=vec4((col+.63)*core+col*glow*aura,a*(1.-smoothstep(.66,1.,r)));
  #include <colorspace_fragment>
  #if KIND == 1
    gl_FragColor=vec4(gl_FragColor.rgb*gl_FragColor.a,0.);
  #endif
}`;
	function add(parent, name, geo, uniforms, kind, vs, fs) {
		const mat = new three.ShaderMaterial({
			uniforms,
			defines: { KIND: kind },
			vertexShader: vs,
			fragmentShader: fs,
			depthWrite: false,
			side: three.DoubleSide,
			forceSinglePass: true,
			transparent: true,
			blending: three.AdditiveBlending
		});
		const companions = name === "stars";
		if (companions || name === "ecliptic" || name === "lower orbit") {
			mat.premultipliedAlpha = true;
			mat.blending = three.NormalBlending;
		}
		const obj = new three.Mesh(geo, mat);
		obj.name = name;
		obj.frustumCulled = false;
		obj.renderOrder = companions ? 6 : 5;
		parent.add(obj);
		return obj;
	}
	function ribbon(parent, uniforms, name, kind) {
		const pos = [], ids = [], count = 120;
		for (let k = 0; k < 2; k++) for (let i = 0; i <= count; i++) {
			const j = pos.length / 3;
			pos.push(i / count, -1, k, i / count, 1, k);
			if (i < count) ids.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
		}
		const g = new three.BufferGeometry();
		g.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
		g.setIndex(ids);
		return add(parent, name, g, uniforms, kind, stripVertex, stripFragment);
	}
	function quads(parent, uniforms, name, kind, max) {
		const g = new three.InstancedBufferGeometry(), plane = new three.PlaneGeometry();
		g.setIndex(plane.index);
		g.setAttribute("position", plane.attributes.position);
		const attr = () => new three.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(three.DynamicDrawUsage);
		const point = attr(), style = attr();
		g.setAttribute("point", point);
		g.setAttribute("style", style);
		const mesh = add(parent, name, g, uniforms, kind, pointVertex, pointFragment);
		let n = 0;
		function push(x, y, z, w, a, color = 0, aspect = 1, angle = 0) {
			if (a < .002 || w < 2e-4 || n >= max) return;
			point.setXYZW(n, x, y, z, w);
			style.setXYZW(n++, a, color, aspect, angle);
		}
		function commit() {
			g.instanceCount = n;
			if (n) {
				point.needsUpdate = true;
				style.needsUpdate = true;
			}
			n = 0;
		}
		return {
			mesh,
			push,
			commit
		};
	}
	function celestialTrails(parent, common) {
		const u = {
			...common,
			spin: { value: 0 },
			y: { value: 0 }
		};
		const bands = [
			"forge",
			"ecliptic",
			"lower orbit",
			"halo"
		].map((name, i) => ribbon(parent, u, name, i + 1));
		bands.push(echo(parent, u), fragments(parent, u));
		const stars = quads(parent, u, "stars", 1, 44);
		const dust = quads(parent, u, "dust", 0, MAGIC_CLOCK_SUMMON.maxParticles);
		const burst = quads(parent, u, "rays", 2, 72);
		const seedData = new Float32Array(MAGIC_CLOCK_SUMMON.maxParticles * 5);
		let seed;
		function update(t, settings, y, hour, groundTime) {
			const motion = common.motion.value, tick = common.tick.value;
			const spin = u.spin.value = (motion - 9.65) * settings.orbitSpeed * 1.23 + .19;
			u.y.value = y;
			if (seed !== settings.seed) {
				seed = settings.seed;
				let state = seed;
				for (let j = 0; j < seedData.length; j++) {
					state = Math.imul(1664525, state) + 1013904223 >>> 0;
					seedData[j] = state / 4294967296;
				}
			}
			const v = s(2.67, 3.24, t) * (1 - s(12, 12.35, t));
			const show = s(8.11, 9, t) * (1 - s(11.91, 12.16, t));
			const tail = t - 12, flash = s(11.76, 12, t) * (1 - s(12, 12.77, t));
			const spark = s(8.65, 8.99, t) * (1 - s(12, 12.29, t));
			for (const side of [-1, 1]) {
				stars.push(1.117 * cos(hour) * side, 1.117 * sin(hour), .389 * side, .341 + .051 * sin(4 * motion) + .09 * tick, spark * 1.24, 0, 1.13);
				stars.push(0, 0, .456 * side, .69, s(7.1, 7.51, t) * (1 - s(7.51, 8.22, t)));
				stars.push(.261 * side, .005, .451 * side, .12, tick * .58, 1, 1.18);
				stars.push(0, 0, .16 * side, .78, flash * .84, 0, 1.64);
			}
			for (let i = 0; i < 17; i++) {
				const a = i * 2.4 + .04 * motion, r = 2.37 + .46 * sin(i * 5.61), w = .188 + .13 * cos(i * 19.72);
				stars.push(r * cos(a), r * sin(a), .8 * sin(i * 5.37), w, (.57 + .47 * sin(i + 2.73 * motion)) * s(3.71, 6.29, t) * v, i % 4 === 0 ? .86 : 0);
			}
			function orbit(sun, trail, width, brightness, tint) {
				const a = sun ? spin - trail : pi - spin * 1.14 + trail;
				const r = sun ? 2.86 + .11 * cos(3 * a + motion) : 2.69 + .105 * cos(2 * a + motion);
				const x = cos(a) * r, z = sin(a);
				const dy = sun ? .38 * x - .12 + 1.21 * z : -.84 - .36 * x - 1.43 * z;
				stars.push(x, dy, (sun ? 2.12 : 2.28) * z, width, brightness, tint, 1, sun ? motion * .64 : -.4 + .54 * sin(motion * 1.86));
			}
			if (show > 0) for (const sun of [true, false]) {
				orbit(sun, 0, (sun ? .47 : .499) + .066 * tick, show, sun ? -.22 : -1);
				for (let i = 0; i < 9; i++) orbit(sun, .18 + i * .198, (i % 3 ? .067 : .123) * (1.19 - .06 * i), show * (.94 - .055 * i), sun ? -2 : -3);
			}
			const floorRadius = u.reach.value;
			function tip(time, len, dist, start, arc, cold) {
				const q = (groundTime - time) / len;
				if (q <= 0 || q >= 1) return;
				const a = start + q * arc, r = dist * floorRadius / 1024;
				stars.push(cos(a) * r, .037 - y, sin(a) * r, .135 * floorRadius, s(0, .06, q) * (1 - s(.92, 1, q)), cold, 1.22);
			}
			tip(.42, .86, 306, -pi / 2, tau, 0);
			tip(1.15, 1.01, 441, -pi / 2, tau, 0);
			tip(1.56, 1.13, 505, pi / 2, -tau, .94);
			tip(1.84, 1.25, 617, -pi / 2, tau, 1);
			tip(2.73, 1.6, 859, pi / 2, -tau, 0);
			tip(3.48, 1.87, 1024, -pi / 2, tau, 0);
			for (let i = 0; i < 12; i++) {
				const age = groundTime - 4.91 - i % 6 * .187;
				if (age < -.13 || age > .52) continue;
				const a = tau * i / 12;
				stars.push(sin(a) * floorRadius, .09 * floorRadius - y, -cos(a) * floorRadius, .145 * floorRadius, s(-.13, .025, age) * (1 - s(.025, .52, age)), .27, 1.36);
			}
			if (tail >= 0 && tail < 1.3) {
				const jet = s(.034, .142, tail) * (1 - s(.21, .7, tail));
				const R = floorRadius * (.96 + .18 * (1 - (1 - Math.min(1, tail / .64)) ** 3));
				for (let i = 0; i < 12; i++) {
					const a = i * tau / 12;
					stars.push(cos(a) * R, .12 - y, sin(a) * R, .41, jet * .78, i % 2 ? .99 : 0, 1.17);
				}
				for (const side of [-1, 1]) {
					const force = s(.11, .22, tail) * (1 - s(.25, .72, tail));
					stars.push(0, 0, .25 * side, 1.42, force * .57, .81, 1.27);
					stars.push(0, 0, .54 * side, .67, force * .53, .11);
				}
			}
			stars.commit();
			const count = Math.round(360 * settings.density);
			const collapse = common.collapse.value;
			for (let i = 0; i < count; i++) {
				const j = i * 5, b = seedData[j], c = seedData[j + 1], e = seedData[j + 2], f = seedData[j + 3], g = seedData[j + 4];
				const q = (b + motion * (.17 + .37 * f)) % 1;
				const pulse = sin(pi * q);
				const alpha = (.43 + .57 * cos(g * 42 + motion * (2 + 3 * e)) ** 2) * pulse;
				const w = .009 + g * g * .047;
				if (i % 6 === 1 && (collapse > 0 || tail >= 0)) {
					const v = s(.03 + .32 * b, 1, collapse);
					const flight = Math.max(0, tail) / (.75 + 1.04 * g);
					if (flight >= 1) continue;
					const side = f > .5 ? 1 : -1;
					const angle = c * tau + v * (1.51 + e * .92) + flight * (2.54 + 1.86 * f);
					const r = (.64 + .93 * e) * (1 - v) + .18 * v + flight * (2 - flight) * (1.7 + 3.42 * e);
					const z = side * (.11 + .28 * v + flight * (1.12 + 3.5 * b) + .35 * sin(pi * v));
					const light = s(.01, .38, collapse) * (1 - s(.16, 1, flight));
					dust.push(side * cos(angle) * r, sin(angle) * r - flight * flight * .83, z, (.025 + .057 * g) * (.82 + .42 * v), light * (.54 + .46 * e), i % 12 === 1 ? 1.48 : .89, .74);
					continue;
				}
				if (tail >= 0) {
					const q = tail / (1.26 + 1.68 * g);
					if (q >= 1) continue;
					const fly = 1 - (1 - q) ** 3;
					const a = c * tau;
					if (i % 3 === 0) {
						const phi = Math.round(c * 12) * tau / 12 + .32 * (f - .5);
						const r = floorRadius * (.9 + fly * (.12 + 1.23 * b));
						const h = .043 + q * (1 - q) * (1.1 + 2.09 * e);
						dust.push(cos(phi) * r, -y + h * floorRadius, sin(phi) * r, w * 1.7, s(0, .044, q) * (1 - s(.41, .94, q)), b > .5 ? 1 : 0, .48);
					} else {
						const r = .35 + e * 1.46 + fly * (2.14 + 5.61 * b);
						const h = sin(a) * (.51 + e * 1.45 + fly * 2.56) + q * 3.3 - 3.88 * q * q;
						dust.push(r * cos(a), Math.max(.06 - y, h), r * (f - .5) * 1.53, w * (2.28 - q * .88), s(0, .043, q) * (1 - s(.39, 1, q)), b > .57 ? 1 : 0, .63);
					}
					continue;
				}
				if (i % 4 === 0) {
					if (show > 0 && t < 12.5) {
						const sun = c < .5, trail = q * 2.6;
						const a = sun ? spin - trail : pi - spin * 1.14 + trail;
						const x = (sun ? 2.86 + .11 * cos(3 * a + motion) : 2.69 + .105 * cos(2 * a + motion)) * cos(a), z = sin(a);
						const dy = sun ? .38 * x - .12 + 1.21 * z : -.84 - .36 * x - 1.43 * z;
						dust.push(x + (b - .5) * q * .5, dy + (e - .5) * q * .72, (sun ? 2.12 : 2.28) * z + (g - .5) * q * .62, w * 1.34, show * alpha * .73, sun ? .09 : 1.37);
						continue;
					}
				} else if (i % 4 === 1) {
					const key = Math.floor(c * 12), age = groundTime - 4.91 - key % 6 * .187;
					if (age > 0 && age < .68) {
						const u = age / .68, angle = key * tau / 12 + (f - .5) * u * .49;
						const dist = floorRadius * (1 + u * (b - .57) * .43);
						const h = .049 + u * (1 - u) * (.34 + e * .62);
						dust.push(sin(angle) * dist, -y + h * floorRadius, -cos(angle) * dist, (.019 + g * .044) * floorRadius / 3, s(0, .04, u) * (1 - s(.41, .96, u)), b > .58 ? .93 : 0, .34);
					} else {
						const angle = tau * c + motion * .28, r = floorRadius * (.13 + .9 * e);
						const idle = 1 - s(-.32, 0, age) * (1 - s(.68, .95, age));
						const wake = s(.32 + e * 2.8, 1.07 + e * 2.8, groundTime);
						dust.push(cos(angle) * r, -y + q * 1.54, r * sin(angle), w, alpha * wake * idle * (1 - s(12.3, 14.69, t)), b > .73 ? .97 : 0, .64);
					}
				} else {
					const angle = c * tau + .04 * motion, r = 1.91 + e * .96;
					dust.push(r * cos(angle), r * sin(angle) + q * .64 - .26, 2.62 * f - 1.31, w, alpha * v * s(2.49, 3.37, t), g > .8 ? 1.12 : 0);
				}
			}
			dust.commit();
			if (tail >= 0 && tail < 1.14) for (let i = 0; i < 72; i++) {
				const j = i * 5, a = seedData[j] * tau, b = seedData[j + 1], speed = seedData[j + 3], z = seedData[j + 2] - .5;
				const q = tail / (.39 + b * .74);
				if (q >= 1) continue;
				const r = 1.39 + (1 - (1 - q) ** 3) * (1.86 + 4.87 * speed);
				burst.push(r * cos(a), r * sin(a), r * z * 1.41, .054 + .053 * b, (1 - s(.13, .91, q)) * (.37 + .43 * speed), i % 3 === 0 ? .96 : .03, (1 - q) * (7.62 + 15.21 * speed), a);
			}
			burst.commit();
		}
		return {
			update,
			dispose() {
				for (const o of [
					...bands,
					stars.mesh,
					dust.mesh,
					burst.mesh
				]) {
					o.geometry.dispose();
					o.material.dispose();
				}
			}
		};
	}

//#endregion
//#region src/effects/magic-clock-summon-runtime.js
	function ease(a, b, x) {
		const f = Math.max(0, Math.min(1, (x - a) / (b - a)));
		return f * f * (3 - 2 * f);
	}
	function createMagicClockSummonEffect(spec = {}, options = {}, defaults = {}) {
		const { start, end } = MAGIC_CLOCK_SUMMON;
		const lifecycle = spec.lifecycle ?? {
			start,
			end
		};
		let elapsed = 0, disposed = false, triggered = false, callback = options?.onImpact;
		const settings = normalizeMagicClockSummonOptions({
			...defaults,
			...patchMagicClockTiming(defaults, options)
		});
		let duration = MAGIC_CLOCK_SUMMON.duration;
		const countdownStart = () => settings.hitTime - settings.sustainDuration;
		function countdown() {
			return Math.min(settings.sustainDuration, Math.max(0, settings.hitTime - elapsed));
		}
		const group = new three.Group(), body = new three.Group(), sealRoot = new three.Group();
		group.name = "Magic Clock Summon";
		sealRoot.name = "seal";
		group.add(body, sealRoot);
		const uniforms = {
			collapse: { value: 0 },
			reach: { value: 3 },
			progress: { value: 0 },
			digits: { value: 0 },
			tick: { value: 0 },
			motion: { value: 0 },
			t: { value: 0 },
			glow: { value: 1 },
			power: { value: 0 },
			gold: { value: new three.Color() },
			ice: { value: new three.Color() },
			gas: { value: new three.Color() }
		};
		const metal = clockwork(body, uniforms), face = dial(body, uniforms), seal = createClockSeal();
		sealRoot.add(seal.group);
		const lights = celestialTrails(body, uniforms);
		const layers = new Map([...body.children, sealRoot].map((o) => [o.name, o]));
		const hidden = /* @__PURE__ */ new Set();
		const point = new three.Vector3();
		function phase() {
			if (elapsed >= duration) return "finished";
			if (elapsed >= settings.hitTime) return "ending";
			return elapsed < Math.min(lifecycle.start, settings.hitTime * .43) ? "starting" : "active";
		}
		let ended = false;
		function sample() {
			if (ended !== elapsed >= duration) {
				ended = elapsed >= duration;
				group.visible = !ended;
			}
			const hit = settings.hitTime;
			const start = countdownStart(), hold = settings.sustainDuration;
			const phaseTime = elapsed < start ? 9 * elapsed / start : elapsed < hit ? 9 + 3 * (elapsed - start) / hold : 12 + 3 * (elapsed - hit) / (duration - hit);
			const groundTime = phaseTime < 4.4 ? phaseTime * 1.5 : phaseTime < 9 ? 6.6 + (phaseTime - 4.4) * 2.4 / 4.6 : phaseTime;
			const t = phaseTime < 3.75 ? phaseTime * 2.58 / 3.75 : phaseTime < 9 ? 2.58 + (phaseTime - 3.75) * 6.42 / 5.25 : phaseTime;
			const remaining = countdown();
			const motion = t < 9 ? t : 9 + elapsed - start;
			const beats = 12 * (1 - remaining / hold);
			const whole = Math.min(12, Math.floor(beats + 1e-9)), fraction = beats - whole;
			const progress = (whole + ease(1 - Math.min(.34, 1.32 / hold), 1, fraction)) / 12;
			const tick = (1 - ease(0, Math.min(.47, 2 / hold), fraction)) * ease(8.83, 9, t) * (1 - ease(12, 12.23, t));
			const collapse = 1 - ease(0, Math.min(.42, hold * .5), remaining);
			uniforms.collapse.value = collapse;
			face.disc.scale.setScalar(1 - .998 * collapse * collapse);
			uniforms.t.value = t;
			uniforms.motion.value = motion;
			uniforms.progress.value = progress;
			uniforms.digits.value = 12 - whole;
			uniforms.tick.value = tick;
			uniforms.power.value = .31 * ease(11.82, 12, t) * (1 - ease(12, 12.51, t));
			const rise = ease(2.6, 3.4, t);
			const seat = ease(6.98, 7.36, groundTime);
			const settle = .16 * (1 - seat) * ease(5.92, 6.95, groundTime) - .094 * seat * (1 - ease(7.36, 7.82, groundTime));
			const squeeze = ease(11.62, 12, t) * (1 - ease(12, 12.096, t));
			body.scale.setScalar(settings.size * (1 - .068 * squeeze));
			const y = 2.78 + settle - .104 * squeeze + .042 * Math.sin((motion - 3.45) * 1.83) * rise;
			body.position.y = y * settings.size;
			const tau = Math.PI * 2;
			const hourAngle = tau * (.25 + progress) - 1.14 * (1 - ease(7.55, 8.23, t));
			const minuteAngle = tau * .25 - 1.39 * (1 - ease(8.24, 9, t));
			metal.update(t, hourAngle, minuteAngle, motion);
			uniforms.reach.value = settings.radius / body.scale.x;
			lights.update(t, settings, body.position.y / body.scale.x, hourAngle, groundTime);
			seal.update(groundTime, settings);
			for (const [name, obj] of layers) obj.visible = !hidden.has(name) && elapsed > 0 && elapsed < duration && (name === "summon" ? t >= 12 && t < 14.08 : name === "forge" ? t > 2.58 && t < 4.29 : name === "echo" ? t >= 12 && t < 13.54 : name === "halo" ? t > 4.53 && t < 12.26 : name === "lower orbit" || name === "ecliptic" ? t > 7.51 && t < 12.41 : name === "nebula" ? t >= 5.7 && elapsed < hit : name === "numerals" ? t > 6.21 && t < 14.33 : name === "gears" ? t >= 4.56 && t < 14.1 : name === "bezel" || name === "compass" ? t > 2.64 && t < 13.67 : name === "chapter" ? t > 5.52 && t < 13.67 : name === "minute" ? t > 8.24 && t < 14.37 : name === "hub" ? t > 7.08 && t < 14.37 : name === "hour" || name === "reverse hands" ? t > 7.55 && t < 14.37 : true);
		}
		function setOptions(patch) {
			if (disposed) return;
			if (patch && Object.hasOwn(patch, "onImpact")) callback = patch.onImpact;
			Object.assign(settings, normalizeMagicClockSummonOptions({
				...settings,
				...patchMagicClockTiming(settings, patch)
			}));
			duration = Math.max(15, settings.hitTime + end);
			elapsed = Math.min(elapsed, duration);
			if (elapsed >= settings.hitTime) triggered = true;
			uniforms.glow.value = settings.glow;
			uniforms.gold.value.set(settings.color);
			uniforms.ice.value.set(settings.runeColor);
			uniforms.gas.value.set(settings.nebulaColor);
			sample();
		}
		function getHitState() {
			group.updateWorldMatrix(true, false);
			return {
				time: settings.hitTime,
				radius: settings.radius,
				elapsed,
				triggered,
				countdownStart: countdownStart(),
				remaining: countdown(),
				ticksRemaining: uniforms.digits.value,
				countingDown: elapsed >= countdownStart() && elapsed < settings.hitTime,
				center: group.getWorldPosition(new three.Vector3()),
				phase: phase()
			};
		}
		function containsPoint(world) {
			if (disposed || !world) return false;
			group.worldToLocal(point.copy(world));
			return point.x * point.x + point.z * point.z <= settings.radius * settings.radius + 1e-8;
		}
		function seek(seconds) {
			if (disposed || !Number.isFinite(seconds)) return;
			elapsed = three.MathUtils.clamp(seconds, 0, duration);
			triggered = elapsed >= settings.hitTime;
			sample();
		}
		function update(dt) {
			if (disposed || !Number.isFinite(dt) || dt <= 0 || elapsed >= duration) return;
			const prev = elapsed;
			elapsed = Math.min(duration, elapsed + dt * settings.speed);
			const fired = !triggered && prev < settings.hitTime && elapsed >= settings.hitTime - 1e-9;
			if (fired) {
				triggered = true;
				elapsed = Math.max(elapsed, settings.hitTime);
			}
			sample();
			if (fired && typeof callback === "function") callback({
				...getHitState(),
				elapsed: settings.hitTime,
				phase: "ending"
			});
		}
		function prewarm(renderer, camera, scene) {
			if (disposed || !renderer || !camera) return false;
			group.traverse((o) => {
				const us = o.material?.uniforms;
				if (us) {
					for (const u of Object.values(us)) if (u.value?.isTexture) renderer.initTexture?.(u.value);
				}
			});
			if (renderer.compileAsync) return renderer.compileAsync(group, camera, scene);
			renderer.compile?.(group, camera, scene);
			return true;
		}
		function dispose() {
			if (disposed) return;
			disposed = true;
			callback = null;
			elapsed = duration;
			group.visible = false;
			metal.dispose();
			face.dispose();
			lights.dispose();
			seal.dispose();
			layers.clear();
			group.removeFromParent();
			group.clear();
			body.clear();
			sealRoot.clear();
		}
		setOptions(settings);
		return {
			group,
			settings,
			lifecycle,
			get duration() {
				return duration;
			},
			get cycleDuration() {
				return duration;
			},
			get currentTime() {
				return elapsed;
			},
			get elapsed() {
				return elapsed;
			},
			get finished() {
				return elapsed >= duration;
			},
			get phase() {
				return phase();
			},
			get hitTime() {
				return settings.hitTime;
			},
			update,
			setOptions,
			seek,
			setTime: seek,
			reset() {
				seek(0);
			},
			stop() {
				if (!disposed) {
					elapsed = duration;
					sample();
				}
			},
			getHitState,
			containsPoint,
			prewarm,
			dispose,
			getLayerNames: () => [...layers.keys()],
			setLayerVisible(name, visible) {
				if (disposed || !layers.has(name)) return false;
				if (visible) hidden.delete(name);
				else hidden.add(name);
				sample();
				return true;
			}
		};
	}

//#endregion
exports.createMagicClockSummonEffect = createMagicClockSummonEffect;
return exports;
})({}, THREE);
const createMagicClockSummonEffect = __vfxModule.createMagicClockSummonEffect;
export { createMagicClockSummonEffect };
