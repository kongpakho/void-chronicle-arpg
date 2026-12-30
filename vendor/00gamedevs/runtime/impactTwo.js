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
//#region src/effects/impact-frame-2-runtime.js
	const FPS = 30;
	const COLOR = 11;
	const RIBBON_START = 10;
	const MARKS = 192;
	const DURATION = COLOR / FPS;
	const VISUAL_DURATION = 20 / FPS;
	const lifecycle = Object.freeze({
		start: 3 / FPS,
		end: 2 / FPS
	});
	function normalizeImpactTwoOptions(values = {}) {
		return {
			color: hexColor(values.color, "#ffffff"),
			secondaryColor: hexColor(values.secondaryColor, "#000000"),
			size: finiteRange(values.size, .5, 1.6, 1),
			speed: finiteRange(values.speed, .25, 2, 1),
			detail: finiteRange(values.detail, .25, 2, 1),
			density: finiteRange(values.density, .125, 1, 1),
			starPower: finiteRange(values.starPower, 0, 1, 1),
			sceneContrast: finiteRange(values.sceneContrast, .25, 2, 1),
			dragLength: finiteRange(values.dragLength, 0, 2, 1),
			backgroundInk: finiteRange(values.backgroundInk, 0, 1, .68),
			strength: finiteRange(values.strength, 0, 1, 1)
		};
	}
	function pigment(random) {
		const width = 2048, height = 32;
		const data = new Uint8Array(width * height * 4);
		const strides = [
			1,
			8,
			64,
			1
		];
		for (let y = 0; y < height; y++) for (let k = 0; k < 4; k++) {
			const w = strides[k];
			let offset = width * y * 4 + k;
			if (w === 1) {
				for (let x = 0; x < width; x++, offset += 4) data[offset] = 255 * random() + .5 | 0;
				continue;
			}
			const first = random();
			let a = first;
			for (let x = 0; x < width; x += w) {
				const b = x + w === width ? first : random();
				for (let j = 0; j < w; j++, offset += 4) {
					const f = j / w, t = f * f * (3 - 2 * f);
					data[offset] = 255 * (a * (1 - t) + b * t) + .5 | 0;
				}
				a = b;
			}
		}
		const texture = new three.DataTexture(data, width, height);
		texture.wrapS = texture.wrapT = three.RepeatWrapping;
		texture.generateMipmaps = true;
		texture.minFilter = three.LinearMipmapLinearFilter;
		texture.magFilter = three.LinearFilter;
		texture.needsUpdate = true;
		return texture;
	}
	const common = `
uniform vec2 extent,center;
uniform float frame,scaleArt,weight,strength,pixels;
uniform vec3 paper,ink;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float bell(float x){return exp2(-x*x);}
float darkField(){return (frame<3.||(frame>=5.&&frame<7.)||frame>=9.)?1.:0.;}
vec3 palette(float l){
  return mix(ink,paper,sq(sat(l)));
}
`;
	const plateFragment = common + `
uniform sampler2D pigmentMap;
varying vec2 pos;
const float TAU=6.28318530718;
vec4 brush(float angle,float dist){
  // Avoid a mip seam where atan wraps. Only the angular footprint varies rapidly.
  return textureLod(pigmentMap,vec2(angle,dist),max(0.,log2(800./pixels)));
}

// Read the live view in linear light. A sky without geometry has no depth,
// while emissive / transparent layers can still contribute through color.
uniform sampler2D viewColor,viewDepth;
uniform vec2 texel;
uniform float sceneContrast,starPower,anchorDepth;
uniform vec4 lens;
varying vec2 viewUV;
float luma(vec3 c){
  return sqrt(max(0.,dot(c,vec3(.245,.65,.105))));
}
uniform sampler2D subjectDepth;
uniform float useSubject,dragLength,backgroundInk;
float depthSample(vec2 uv){return textureLod(viewDepth,clamp(uv,0.,1.),0.).r;}
float distanceOf(float z){
  if(lens.z>.5)z=1.-z;
  if(lens.w>.5)return max(lens.x,exp2(z*log2(lens.y+1.))-1.);
  if(lens.w<-.5)return mix(lens.x,lens.y,z);
  return lens.x/max(1.e-8,1.-z*(1.-lens.x/lens.y));
}
float lightAt(vec2 uv){return luma(textureLod(viewColor,clamp(uv,0.,1.),0.).rgb);}
float widthPx(){return 1./max(1.,pixels*scaleArt);}
float plate(float d,float aa){return 1.-smoothstep(-aa,aa,d);}
float masked(float z,vec2 uv){
  if(useSubject<.5)return 0.;
  float m=textureLod(subjectDepth,uv,0.).r;
  return step(1.e-7,abs(m-(1.-lens.z)))*step(abs(m-z),.00000036);
}

bool offScreen(vec2 p){
  return any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)));
}
// Preserve the scalar cut, taper and dry-nib math at each original tap.
const float minInkDelta=.044;
float dragCut(vec2 pt,float i,float lum,float delta,float prevZ,float zTap,
              float dist,vec4 rake,bool track,inout float draggedLight){
  float d=distanceOf(zTap);
  float jump=abs(prevZ-d)/max(.01,max(prevZ,d));
  float cut=max(smoothstep(.09,.27,delta),smoothstep(.12,.4,jump)*smoothstep(minInkDelta,.091,delta));
  float taper=1.-.042*i;
  float outside=step(min(prevZ,d),dist*1.015);
  float cutout=step(.13,fract(rake.a*4.8+i*(.34+.42*rake.r)));
  float mark=cut*taper*mix(.11,1.,outside)*(.37+.63*cutout);
  if(track){
    float branch=max(masked(zTap,pt),smoothstep(.54,.91,lum)*step(.18,delta));
    draggedLight=max(draggedLight,branch*taper);
  }
  return mark;
}

float printScene(vec2 uv,float z,float y,vec2 pull,float pose,float lane){
  float dist=distanceOf(z);
  #ifdef CLEAR_INK_DEPTH
  float ref=anchorDepth>0.?anchorDepth:dist;
  #else
  float ref=anchorDepth>0.?anchorDepth:distanceOf(depthSample(center));
  #endif
  float nearHit=1.-smoothstep(1.24,2.6,dist/max(.0001,ref));
  float geometry=1.-step(lens.y*.997,dist);
  float level=.52/sceneContrast;
  vec2 px=texel*clamp(pixels/245.,1.45,5.);
  vec2 dx=vec2(px.x,0.),dy=vec2(0.,px.y);
  vec4 taps=vec4(lightAt(uv-dx),lightAt(uv+dx),lightAt(uv-dy),lightAt(uv+dy));
  float gradient=length(taps.xz-taps.yw);
  float outline=0.,outer=0.;
  #ifndef CLEAR_INK_DEPTH
    vec4 dd=vec4(distanceOf(depthSample(uv-dx)),distanceOf(depthSample(uv+dx)),
                 distanceOf(depthSample(uv-dy)),distanceOf(depthSample(uv+dy)));
    vec4 slope=clamp(dd/dist-1.,-.32,.32);
    vec2 curvature=abs(slope.xz+slope.yw);
    // A grid line can have an enormous depth discontinuity on either side
    // but no broad surface. Only keep that jump on a supported boundary.
    float support=dot(1.-smoothstep(vec4(.03),vec4(.16),abs(slope)),vec4(1.));
    float solid=step(2.5,support);
    outline=smoothstep(.035,.19,max(curvature.x,curvature.y))*geometry*solid;
    outer=(1.-solid)*smoothstep(.075,.19,gradient)*step(min(min(dd.x,dd.y),min(dd.z,dd.w)),dist*.93);
  #endif
  float colorEdge=smoothstep(.082,.22,gradient/(.55+y));
  float radius=length(pos);
  float focus=1.-smoothstep(.14,.4,radius);
  // Small luminous branches can have no depth at all. Detect their
  // high-frequency energy before suppressing more distant architecture.
  float spark=smoothstep(.37,.66,y*sceneContrast)*max(1.-geometry,smoothstep(.16,.43,length(taps-y)));
  spark*=focus*smoothstep(.09,.34,length(taps-y)+max(0.,y-.72));
  float edge=max(max(outline,outer),colorEdge*.87);
  // Preserve luminous surfaces and transparent VFX even when there is no
  // depth write. Suppress broad, featureless backgrounds on white paper.
  float bright=smoothstep(level-.055,level+.055,y);
  float peak=smoothstep(.9,1.14,y);
  float surface=bright*geometry*nearHit;
  float relief=bright*step(.13,length(taps-y));
  float body=max(peak,max(surface,relief));
  float exposure=1.-smoothstep(.1,.55,abs(y-.44));
  vec4 rake=brush(lane+.107*pose,.34+.061*pose);
  float q=length(pull);
  vec2 toward=pull/max(.0001,q);
  float tear=pose<1.?.088:pose<2.?.153:pose<3.?.313:pose<5.?.172:pose<6.?.21:pose<9.?.235:.26;
  float lengthInk=tear*dragLength*min(1.,1.85*q)*(.10+.60*rake.g+.77*rake.r);
  float streak=0.;
  float draggedLight=0.;
  // Transport edge fragments towards a different focal point on each beat.
  // The neighbouring color and actual surface depth must disagree first.
  float nib=smoothstep(.11,.47,.33*rake.g+.74*rake.a);
  if(lengthInk>.001&&nib>.05&&backgroundInk>0.){
    vec2 stepUV=toward/extent*(lengthInk/14.);
    vec2 skew=vec2(-toward.y,toward.x)*px*(rake.b-.5);
    float prev=y;
    #ifndef CLEAR_INK_DEPTH
    // A subject mask can seed a branch even if both color cuts are zero.
    bool track=useSubject>.5&&pose<5.&&focus>0.;
    vec2 last=uv;
    #endif
    for(int i=1;i<=14;i+=2){
      vec2 at=vec2(float(i),float(i+1));
      vec2 a=uv+stepUV*at.x+skew*(.55+.048*at.x);
      vec2 b=uv+stepUV*at.y+skew*(.55+.048*at.y);
      if(offScreen(a))break;
      vec2 lum=vec2(lightAt(a),lightAt(b));
      vec2 delta=abs(lum-vec2(prev,lum.x));
      #ifdef CLEAR_INK_DEPTH
      // Equal depths imply zero jump and an outside factor of one.
      // Keep both original luminance differences, taper and off-screen stops.
      vec2 cut=smoothstep(vec2(.09),vec2(.27),delta);
      vec2 cutout=step(vec2(.13),fract(rake.a*4.8+at*(.34+.42*rake.r)));
      vec2 mark=cut*(1.-.042*at)*(.37+.63*cutout);
      streak=max(streak,mark.x);
      if(offScreen(b))break;
      streak=max(streak,mark.y);
      #else
      if(track||max(delta.x,delta.y)>minInkDelta){
        float az=depthSample(a);
        streak=max(streak,dragCut(a,at.x,lum.x,delta.x,distanceOf(depthSample(last)),az,dist,rake,track,draggedLight));
        if(!offScreen(b))streak=max(streak,dragCut(b,at.y,lum.y,delta.y,distanceOf(az),depthSample(b),dist,rake,track,draggedLight));
      }
      if(offScreen(b))break;
      last=b;
      #endif
      prev=lum.y;
    }
  }
  float scratch=smoothstep(.24,.53,streak*nib*(.65+.72*rake.a)*weight);
  float loose=(.21+.79*nearHit)*(.86+.14*exposure);
  float fray=smoothstep(.08,.39,rake.a+.27*rake.g);
  float shell=edge*(.14+.86*fray)*loose;
  float split=smoothstep(.29,.65,rake.a*.67+rake.g*.44);
  float eroded=max(shell,scratch*(.33+.64*split)*(.62+.38*loose));
  float backdrop=sat(backgroundInk*1.34)*eroded;
  float contact=max(spark,focus*smoothstep(.43,.86,draggedLight*nib*weight)*.82);
  // Without a named target, light and range isolate nearby surfaces, even
  // if their materials don't write depth. Keep the contours on both papers.
  #ifndef CLEAR_INK_DEPTH
  if(useSubject<.5)
  #endif
  {
    float base=geometry*(.22+.47*nearHit)*(.72+.54*bright);
    float luminous=(1.-geometry)*smoothstep(.68,.89,y);
    float fill=max(base,luminous);
    return max(max(edge*.98,backdrop),fill*(.74+.26*backgroundInk));
  }
  #ifndef CLEAR_INK_DEPTH
  // Use negative space to punctuate the two white-out drawings.
  if(pose>=3.&&pose<5.){
    float air=pose<4.?.35:.78;
    return max(contact*(pose<4.?.47:.84),max(body*.13*air,backdrop*air));
  }
  if(pose>=9.){
    // Close broad fields, leave isolated lit fragments and broken trails.
    vec2 t=texel*pixels*.018;
    vec4 wide=vec4(lightAt(uv+t),lightAt(uv-t),lightAt(uv+vec2(t.x,-t.y)),lightAt(uv+vec2(-t.x,t.y)));
    float mass=smoothstep(.28,.84,dot(smoothstep(vec4(.39),vec4(.87),wide),vec4(.25)));
    float chips=bright*(1.-mass)*(1.-peak)*max(geometry,.44*colorEdge);
    return max(.78*chips,max(.42*backdrop,.47*backgroundInk*scratch*nearHit*(1.-mass)));
  }
  if(pose==5.)return backdrop*(.47+.26*exp(-abs(pos.y+.09)*9.));
  if(pose>=7.){
    // Find objects in front of their surroundings, including fast-moving
    // fragments silhouetted against a brilliant sky or a bright emitter.
    vec2 span=texel*pixels*.024;
    vec2 diag=vec2(span.x,-span.y);
    vec4 farZ=vec4(distanceOf(depthSample(uv+span)),distanceOf(depthSample(uv-span)),
                   distanceOf(depthSample(uv+diag)),distanceOf(depthSample(uv-diag)));
    float open=dot(smoothstep(vec4(.025),vec4(.083),farZ/dist-1.),vec4(.25));
    float flakes=geometry*nearHit*smoothstep(.26,.74,open)*smoothstep(.17,.55,y);
    return max(max(.68*flakes,peak*.52),backdrop*.45);
  }
  return max(contact,max(body*(.13+.21*peak)*backgroundInk,backdrop));
  #endif
}

// Each arm has a blackletter-cut centre, a combed fringe and an independent
// taper. The hairlines are stationary on a held drawing, not temporal noise.
float arm(vec2 p,float span,float pressure,float seed,float shake){
  float x=abs(p.x)/span;
  if(x>=1.08)return 0.;
  float aa=widthPx()*.82;
  float ripple=sin(46.*x+seed)*span*.011*shake*smoothstep(.045,.22,x)*(1.-smoothstep(.58,1.,x));
  float y=abs(p.y-ripple);
  float taper=pow(max(0.,1.-x*x),1.52)*smoothstep(0.,.21,1.-x);
  float heel=span*pressure*(.024+.032*exp(-16.*x))*taper;
  if(y>heel+span*.15*pressure+aa)return 0.;
  vec4 hair=brush(p.x*.119+seed,.22+seed);
  float fringe=span*pressure*taper*(.012+.069*hair.r)*(.52+.68*hair.g);
  float nib=1.-smoothstep(.6*heel-aa,heel+aa,y);
  float tooth=(.68+.32*hair.r)*(1.-smoothstep(heel*.48-aa,heel+fringe+aa,y));
  return max(nib,tooth*sat(weight))*plate(abs(p.x)-span,aa);
}
float star(vec2 p,vec2 halfSize,float pressure,float seed,float shake){
  return max(arm(p,halfSize.x,pressure,seed,shake),arm(p.yx,halfSize.y,pressure,seed+.286,0.));
}
float daub(vec2 p,float radius,float seed){
  float r=length(p);
  vec4 n=brush(atan(p.y,p.x+.000001)/TAU+seed,.21+seed);
  float d=r/radius-.76-.42*n.b-.18*n.g;
  return max(plate(d-.42*n.r,.07),.48*plate(d-.87*n.r,.16));
}

// A bundle is several ink cuts travelling together, not an evenly spaced
// wheel of rays. The openings, side scratches and tails vary independently.
float wedge(vec2 p,vec2 dir,float breadth,float reach,float seed,float burst){
  float x=dot(p,dir);
  if(x<=.026||x>reach)return 0.;
  float y=dot(p,vec2(-dir.y,dir.x));
  float t=x/reach;
  float w=breadth*(.046+x*(.93+.2*burst))*(1.-smoothstep(.54,1.,t)*.96);
  float c=y/max(.016,w);
  if(abs(c)>1.72)return 0.;
  vec4 bristle=brush(y/(x+.15)*.91+seed,t*.045+.58+seed);
  float aa=widthPx()*.85;
  float edge=w*(.92+weight*(.19*(bristle.g-.5)+.22*(bristle.r-.5)));
  float mark=plate(abs(y)-edge,aa);
  float dry=plate(abs(c-.59)-.038,.006+aa/(w+.001))*.92*smoothstep(.12,.61,x);
  float vein=plate(abs(c+1.19)-.042,aa/(w+.001))*step(.22,bristle.b);
  float chip=smoothstep(.63,.82,bristle.r+.14*bristle.g)*plate(abs(c)-1.51,.05);
  return max(mark*(1.-dry),max(vein,chip*sat(weight)))*plate(x-reach,.024);
}
float blast(vec2 p,float power,float seed){
  float r=length(p);
  float u=atan(p.y,p.x+.000001)/TAU;
  vec4 n=brush(u+seed,.445+seed);
  vec4 f=brush(2.*u-seed,.67+seed);
  float core=(.18+power*.134)*(1.+.14*sin(u*TAU*3.+.3)+.18*sin(u*TAU+1.));
  float ridge=core*(.65+.32*n.b+.24*n.g)+weight*(.21*sq(n.r)+.106*sq(f.r));
  float crown=plate(r-ridge,widthPx());
  float gap=smoothstep(.14,.39,r)*step(.61,f.g)*step(.43,n.r);
  float comb=plate(r-ridge-.23*sq(f.g),widthPx())*step(.62,n.r);
  float rays=0.;
  float span=.072+.55*power;
  rays=max(rays,wedge(p,vec2(-.988,.154),.122*span,1.86,.063,power));
  rays=max(rays,wedge(p,vec2(-.833,-.553),.063*span,1.37,.111,power));
  rays=max(rays,wedge(p,vec2(-.36,.933),.197*span,.94,.222,power));
  rays=max(rays,wedge(p,vec2(.182,-.983),.169*span,1.15,.333,power));
  rays=max(rays,wedge(p,vec2(.59,.807),.087*span,1.17,.455,power));
  rays=max(rays,wedge(p,vec2(.957,.289),.205*span,1.89,.522,power));
  rays=max(rays,wedge(p,vec2(.891,-.454),.099*span,1.44,.663,power));
  rays=max(rays,wedge(p,vec2(-.977,-.213),.028*span,1.84,.875,power));
  rays=max(rays,wedge(p,vec2(.062,.998),.073*span,1.07,.76,power));
  float spray=step(.67,n.a)*smoothstep(.25,.5,r)*plate(r-.29-.65*sq(f.g),.04);
  float hatch=plate(r-.345-.52*sq(n.r),.061)*smoothstep(.17,.41,r)*smoothstep(.26,.88,n.a);
  float fan=max(crown*(1.-gap),max(comb,hatch));
  float cuts=step(.54,f.r)*step(.61,n.g)*smoothstep(.103,.29,r);
  return max(max(fan,spray*weight*.92),rays)*(1.-.9*cuts);
}
// The flare bunches against the scene, implodes for one drawing, then
// reverses direction. Radial fibres stay anchored to the live hit point.
float corona(vec2 p,float radius,float seed){
  float u=atan(p.y,p.x+.000001)/TAU;
  vec4 a=brush(u+seed,.37+seed);
  vec4 b=brush(u*2.-seed,.18+seed);
  float r=length(p)/radius;
  float tooth=.36*a.g+.37*a.r+.25*b.a;
  float outside=.65+tooth+.28*a.b;
  float inside=.68+.16*b.g-.18*a.a;
  float rays=plate(r-outside,widthPx()/radius+.095)*(1.-plate(r-inside,.06));
  float fade=bell((r-.78)*2.8);
  return rays*(.49+.51*a.a)+.16*fade;
}
vec2 starAnchor(vec2 anchor,float margin){
  vec2 room=extent/scaleArt;
  return clamp(anchor,-center*room+margin,(1.-center)*room-margin);
}
void main(){
  vec2 p=pos/scaleArt;
  float pose=floor(frame);
  vec4 source=texture2D(viewColor,viewUV);
  float z=depthSample(viewUV);
  #ifdef CLEAR_INK_DEPTH
  float body=0.;
  #else
  float body=masked(z,viewUV);
  #endif
  // Preserve foreground silhouettes even if they only cover one side.
  float vis=anchorDepth>0.?smoothstep(.69,.91,distanceOf(z)/anchorDepth):1.;
  float rim=0.;
  #ifndef CLEAR_INK_DEPTH
  vec2 stepX=vec2(texel.x,0.)*clamp(pixels/620.,1.,2.);
  vec2 stepY=vec2(0.,texel.y)*clamp(pixels/620.,1.,2.);
  if(useSubject>.5&&body==0.){
    vec2 a=viewUV-stepX,b=viewUV+stepX,c=viewUV-stepY,d=viewUV+stepY;
    rim=max(max(masked(depthSample(a),a),masked(depthSample(b),b)),
            max(masked(depthSample(c),c),masked(depthSample(d),d)));
  }
  #endif
  vec2 pivot=pose<2.?vec2(-.247,.018):pose==2.?vec2(-.223,-.029):pose==3.?vec2(.365,.15):pose==4.?vec2(-.362,.226):vec2(0.);
  vec2 toOrigin=pos-pivot*scaleArt;
  // A short, stepped lens kick transports the real environment. Keep the
  // subject registered to its true silhouette and leave occluders intact.
  float radius=length(p);
  float kick=pose==6.?.129:pose==7.?.089:pose==8.?.057:pose==9.?.03:pose==5.?-.032:0.;
  vec2 ray=pose<5.?toOrigin:pos;
  float lane=atan(ray.y,ray.x+.000001)/TAU;
  vec4 fibre=brush(lane+.11*pose,.21+.043*pose);
  vec2 pull=ray/max(.001,length(ray));
  float ruffle=(.011*(fibre.g-.5)+.028*sq(fibre.r))*(pose==5.?0.:1.);
  vec2 uv=clamp(viewUV+(pull*ruffle-pos*kick)*dragLength*vis*smoothstep(.094,.31,radius)/extent,0.,1.);
  #ifdef CLEAR_INK_DEPTH
  float realInk=printScene(uv,z,lightAt(uv),ray,pose,lane);
  #else
  float realInk=printScene(uv,depthSample(uv),lightAt(uv),ray,pose,lane);
  #endif
  float l=realInk;
  float reverse=0.;
  if(pose<3.){
    vec2 ring=p*vec2(.91,1.);
    ring.x-=.17*ring.y+.19*abs(ring.y);
    float shell=corona(ring,.19,.333);
    shell=max(shell,.76*corona((p-pivot)*vec2(.97,1.15),.109,.541));
    float bolt=smoothstep(.36,.73,luma(source.rgb))*smoothstep(.1,.26,radius);
    // A bright branch remains white in the dark centre and cuts through
    // the lit corona as a negative, without expanding the whole emitter.
    float branch=bolt*smoothstep(.16,.42,abs(lightAt(viewUV+texel*2.)-lightAt(viewUV-texel*2.)));
    l=max(l*(.30+.70*smoothstep(.08,.24,radius)),shell);
    l=max(l,smoothstep(.46,.85,luma(source.rgb))*(1.-smoothstep(.11,.19,radius)));
    l=mix(l,0.,branch*smoothstep(.52,.91,shell));
    l=max(l,star(p-pivot,vec2(.26,.21),1.23,.062,0.));
    reverse=.93*star(p-pivot,vec2(.126,.146),1.42,.19,.37);
    if(pose==2.){
      vec2 at=p-vec2(.068,.092);
      reverse=max(reverse,star(at,vec2(.26,.225),1.62,.42,.39));
      l=max(l,.48*star(at,vec2(.28,.23),1.72,.42,0.));
    }
  }else if(pose<5.){
    if(pose==3.){
      l=max(l,star(p-vec2(-.179,-.092),vec2(.27,.236),1.34,.09,0.));
      l=max(l,star(p-vec2(.355,.113),vec2(.211,.165),1.38,.17,0.));
      l=max(l,star(p-vec2(.439,.202),vec2(.119,.105),1.75,.37,0.));
    }else{
      vec2 at=p-pivot;
      l=max(l,star(at,vec2(.84,.706),1.85,.226,1.12));
      vec2 notch=p-starAnchor(vec2(.483,.227),.15);
      l=max(l,daub(notch,.128,.28));
      reverse=star(notch,vec2(.244,.211),1.33,.37,0.);
    }
  }else if(pose==5.){
    l=max(l,corona(p,.092,.22)*.78);
    l=max(l,star(p,vec2(.192,.175),1.03,.39,0.));
  }else if(pose<9.){
    if(pose==6.){
      float mark=blast(p,.296,.17*pose);
      l=max(realInk*.8,mark);
      vec2 cut=p+vec2(.149,-.048);
      l*=1.-.93*star(cut,vec2(.23,.181),1.38,.528,.44);
      l*=1.-.56*corona(p,.112,.65);
    }else{
      // In one exposure, release the dense dark-field burst to open paper.
      vec2 crossAt=p+vec2(.266,-.042);
      float halo=smoothstep(.134,.372,radius);
      float dash=smoothstep(.51,.87,fibre.r)*smoothstep(.54,.81,fibre.g);
      float pressure=smoothstep(.26,.91,radius)*(pose==7.?.45:.24);
      l=max(realInk*halo,pressure*dash);
      float hollow=corona(p,.158,.12);
      l=max(l,hollow*(pose==7.?.72:.49));
      l=max(l,star(crossAt,vec2(.41,.359),1.67,.07,.72));
      l=max(l,star(p-vec2(.082,-.068),vec2(.145,.22),1.61,.62,0.));
    }
  }
  l=mix(realInk,l*(1.-reverse),starPower*vis);
  float subjectInk=pose<3.||pose==6.||pose==5.||pose>=9.?0.:1.;
  if(pose==5.){
    l=max(l,.67*rim);
    l=mix(l,.11,body*.74);
  }else{
    l=mix(l,1.-subjectInk,rim*.95);
    if(pose==10.)subjectInk=star(p,vec2(.15,.148),1.33,.19,0.)*starPower;
    l=mix(l,subjectInk,body);
  }
  float value=mix(1.-l,l,darkField());
  vec3 original=source.rgb;
  #ifdef TONE_MAPPING
    original=toneMapping(original);
  #endif
  // Carry scene depth into the destination so near geometry can occlude
  // the last stroke before and after live color resumes.
  gl_FragDepth=z;
  gl_FragColor=vec4(mix(original,palette(value),strength),mix(source.a,1.,strength));
  #include <colorspace_fragment>
}

`;
	const marksVertex = common + `
attribute vec4 scatter;
attribute vec4 motion;
varying vec2 local;
varying vec3 style;
void main(){
  vec2 dir=vec2(cos(scatter.x),sin(scatter.x));
  float t=sat((frame-6.)*.2);
  bool dust=motion.w<.5;
  float trail=dust?.35:4.+motion.y*23.;
  float w=dust?.0009+.004*pow(scatter.z,3.):.0009+.0018*scatter.z;
  float radial=dust?mix(.029,.88,scatter.y*scatter.y)*(.48+.15*t):.07+(.25+.93*scatter.y)*(.27+t*1.7);
  float alpha=dust?(1.-smoothstep(7.,9.,frame))*(.25+.48*motion.z):step(6.,frame)*(.33+.63*motion.z)*(1.-smoothstep(9.,11.,frame));
  if(!dust)dir.y*=.62;
  local=vec2(position.x*(1.85+trail)-trail,position.y*1.85);
  vec2 d=normalize(dir);
  vec2 offset=mat2(d.x,d.y,-d.y,d.x)*local*w;
  style=vec3(motion.w,trail,alpha);
  vec2 clip=2.*(center-.5)+2.*scaleArt*(dir*radial+vec2(0.,-.044)+offset)/extent;
  gl_Position=vec4(clip,0.,1.);
}
`;
	const marksFragment = common + `
varying vec2 local;
varying vec3 style;
void main(){
  float speck=1.-smoothstep(.27,1.,length(local*vec2(.81,1.57)));
  float needles=bell(local.y*1.97)*bell((local.x+.35)/style.y)*(1.-smoothstep(.0,.9,local.x));
  float mark=style.x<.5?speck:needles;
  gl_FragColor=vec4(palette(darkField()),sat(mark*style.z*strength*weight));
  #include <colorspace_fragment>
}
`;
	function makeMarks(random) {
		const geometry = new three.InstancedBufferGeometry();
		geometry.setIndex([
			0,
			1,
			2,
			0,
			2,
			3
		]);
		geometry.setAttribute("position", new three.Float32BufferAttribute([
			-1,
			-1,
			0,
			1,
			-1,
			0,
			1,
			1,
			0,
			-1,
			1,
			0
		], 3));
		const scatter = [], motion = [];
		for (let i = 0; i < MARKS; i++) {
			scatter.push(random() * Math.PI * 2, random(), random(), random());
			motion.push(random(), random(), random(), i % 2);
		}
		geometry.setAttribute("scatter", new three.InstancedBufferAttribute(new Float32Array(scatter), 4));
		geometry.setAttribute("motion", new three.InstancedBufferAttribute(new Float32Array(motion), 4));
		return geometry;
	}
	const ribbonVertex = common + `
uniform vec4 lens;
uniform vec2 releaseCenter;
uniform float releaseDepth;
float projectedDepth(float relative){
  float d=max(lens.x+.0001,releaseDepth*relative);
  float z=relative*.0001;
  if(releaseDepth>0.){
    if(lens.w>.5)z=log2(1.+d)/log2(1.+lens.y);
    else if(lens.w<-.5)z=(d-lens.x)/(lens.y-lens.x);
    else z=(1.-lens.x/d)/(1.-lens.x/lens.y);
  }
  return lens.z>.5?1.-z:2.*z-1.;
}
varying vec2 strip;
void main(){
  float age=max(0.,frame-${RIBBON_START}.);
  strip=position.xy;
  float x=strip.x*(1.02+.054*age)-age*.018;
  float y=-.111+.13*x+.031*sin(x*7.6+age*.25)+age*.009;
  y+=position.y*(.059-.003*age);
  vec2 clip=2.*(releaseCenter-.5)+2.*scaleArt*vec2(x,y)/extent;
  gl_Position=vec4(clip,projectedDepth(.71),1.);
}
`;
	const ribbonFragment = common + `
uniform vec3 ribbonTint;
uniform float starPower;
varying vec2 strip;
void main(){
  float age=max(0.,frame-${RIBBON_START}.);
  float v=strip.y+.07*sin(strip.x*52.+age)+.028*sin(strip.x*129.-age*.77);
  float ribbon=bell(v*3.6)+.26*bell(v*1.89)+.35*bell((v-.42)*23.);
  float a=(1.-smoothstep(.19,1.,abs(strip.x)))*(1.-smoothstep(.5,10.,age));
  vec3 c=frame<${COLOR}.?paper:mix(ribbonTint,paper,.79*bell(v*7.));
  if(frame>=${COLOR}.)a*=.54+.22*sin(strip.x*23.+age);
  gl_FragColor=vec4(c,sat(a*ribbon*strength*starPower*.84));
  #include <colorspace_fragment>
}
`;
	function createImpactTwoEffect(spec, options = {}) {
		const settings = normalizeImpactTwoOptions(options);
		const group = new three.Group();
		group.name = "Impact Frame 2";
		group.renderOrder = 1e4;
		let seed = 203171;
		const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
		const texture = pigment(random);
		const post = new three.Scene();
		const extent = new three.Vector2(1, 1);
		const uniforms = {
			subjectDepth: { value: null },
			useSubject: { value: 0 },
			dragLength: { value: 1 },
			backgroundInk: { value: .68 },
			viewColor: { value: null },
			viewDepth: { value: null },
			lens: { value: new three.Vector4() },
			sceneContrast: { value: 1 },
			starPower: { value: 1 },
			anchorDepth: { value: 0 },
			texel: { value: new three.Vector2() },
			frame: { value: 0 },
			extent: { value: extent },
			pixels: { value: 1 },
			center: { value: new three.Vector2(.5, .5) },
			pigmentMap: { value: texture },
			paper: { value: new three.Color() },
			ink: { value: new three.Color() },
			weight: { value: 1 },
			scaleArt: { value: 1 },
			strength: { value: 1 },
			releaseCenter: { value: new three.Vector2(.5, .5) },
			releaseDepth: { value: 0 },
			ribbonTint: { value: new three.Color("#50bbff") }
		};
		const triangle = new three.BufferGeometry();
		triangle.setAttribute("position", new three.Float32BufferAttribute([
			-1,
			-1,
			0,
			3,
			-1,
			0,
			-1,
			3,
			0
		], 3));
		const marks = makeMarks(random);
		function layer(geometry, vertexShader, fragmentShader, order) {
			const material = new three.ShaderMaterial({
				uniforms,
				vertexShader,
				fragmentShader,
				transparent: true,
				depthTest: false,
				depthWrite: false,
				toneMapped: order === 0
			});
			const mesh = new three.Mesh(geometry, material);
			mesh.renderOrder = group.renderOrder + order;
			mesh.frustumCulled = false;
			post.add(mesh);
			return mesh;
		}
		const plate = layer(triangle, `
    uniform vec2 extent,center;
    varying vec2 pos,viewUV;
    void main(){
      viewUV=position.xy*.5+.5;
      pos=((position.xy+1.)*.5-center)*extent;
      gl_Position=vec4(position.xy,0.,1.);
    }`, plateFragment, 0);
		plate.material.blending = three.NoBlending;
		plate.material.depthTest = plate.material.depthWrite = true;
		plate.material.depthFunc = three.AlwaysDepth;
		const sceneMaterial = plate.material;
		const colorMaterial = new three.ShaderMaterial({
			uniforms,
			vertexShader: sceneMaterial.vertexShader,
			fragmentShader: sceneMaterial.fragmentShader,
			defines: { CLEAR_INK_DEPTH: 1 },
			transparent: true,
			blending: three.NoBlending,
			depthFunc: three.AlwaysDepth
		});
		const strokes = layer(marks, marksVertex, marksFragment, 1);
		const ribbon = layer(new three.PlaneGeometry(2, 2, 64, 1), ribbonVertex, ribbonFragment, 2);
		ribbon.material.depthTest = true;
		const quadCamera = new three.OrthographicCamera(-1, 1, 1, -1, 0, 1);
		const capture = new three.WebGLRenderTarget(1, 1, { depthTexture: new three.DepthTexture(1, 1, three.UnsignedIntType) });
		let mask = null;
		const outputSize = new three.Vector4(), savedScissor = new three.Vector4();
		const world = new three.Vector3(), releasePoint = new three.Vector3();
		const manualCenter = new three.Vector2(.5, .5);
		let visualTime = 0, disposed = false, follow = null, contact = null, initialized = false;
		let ribbonAnchored = false, worldAnchor = false;
		function seekVisual(seconds) {
			if (disposed || !Number.isFinite(seconds)) return;
			visualTime = three.MathUtils.clamp(seconds, 0, VISUAL_DURATION);
			if (visualTime >= .6666666656666667) visualTime = VISUAL_DURATION;
			if (Math.abs(visualTime - DURATION) < 1e-9) visualTime = DURATION;
			uniforms.frame.value = visualTime * FPS + 1e-6;
			if (uniforms.frame.value < RIBBON_START || visualTime === VISUAL_DURATION) ribbonAnchored = false;
			group.visible = settings.strength > 0 && (visualTime < DURATION || settings.starPower > 0 && visualTime < VISUAL_DURATION);
		}
		function seek(seconds) {
			if (Number.isFinite(seconds)) seekVisual(seconds >= DURATION ? VISUAL_DURATION : seconds);
		}
		function setOptions(changes = {}) {
			if (disposed) return;
			Object.assign(settings, normalizeImpactTwoOptions({
				...settings,
				...changes
			}));
			uniforms.paper.value.set(settings.color);
			uniforms.ink.value.set(settings.secondaryColor);
			uniforms.scaleArt.value = settings.size;
			uniforms.weight.value = settings.detail;
			uniforms.strength.value = settings.strength;
			uniforms.sceneContrast.value = settings.sceneContrast;
			uniforms.starPower.value = settings.starPower;
			uniforms.dragLength.value = settings.dragLength;
			uniforms.backgroundInk.value = settings.backgroundInk;
			marks.instanceCount = Math.round(MARKS * settings.density);
			seekVisual(visualTime);
		}
		function setCenter(point) {
			if (!disposed && Number.isFinite(point?.x) && Number.isFinite(point?.y)) {
				follow = contact = null;
				manualCenter.set(three.MathUtils.clamp(point.x, 0, 1), three.MathUtils.clamp(point.y, 0, 1));
			}
		}
		const finitePoint = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.z);
		function setTarget(target, worldContact = null) {
			if (disposed) return;
			const object = target instanceof three.Object3D;
			follow = object || !target?.isObject3D && finitePoint(target) ? target : null;
			contact = object && finitePoint(worldContact) ? worldContact : null;
		}
		function resolveTarget(scene, camera) {
			uniforms.center.value.copy(manualCenter);
			uniforms.anchorDepth.value = 0;
			if (!follow || follow === scene) return null;
			const object = follow.isObject3D;
			if (object) {
				let root = follow;
				while (root && root !== scene && root.visible) root = root.parent;
				if (root !== scene || !scene.visible || !follow.layers.test(camera.layers)) return null;
				if (contact) world.copy(contact);
				else world.setFromMatrixPosition(follow.matrixWorld);
			} else world.copy(follow);
			if (!finitePoint(world)) return null;
			projected.copy(world).applyMatrix4(camera.matrixWorldInverse);
			const depth = -projected.z;
			if (!(depth > camera.near && depth < camera.far)) return null;
			projected.applyMatrix4(camera.projectionMatrix);
			if (!finitePoint(projected) || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) return null;
			uniforms.center.value.set(.5 + .5 * projected.x, .5 + .5 * projected.y);
			uniforms.anchorDepth.value = depth;
			return object ? follow : null;
		}
		const projected = new three.Vector3();
		function placeRibbon(camera) {
			if (!ribbonAnchored) {
				ribbonAnchored = true;
				worldAnchor = uniforms.anchorDepth.value > 0;
				if (worldAnchor) releasePoint.copy(world);
				uniforms.releaseCenter.value.copy(uniforms.center.value);
				uniforms.releaseDepth.value = 0;
			}
			if (!worldAnchor) return;
			projected.copy(releasePoint).applyMatrix4(camera.matrixWorldInverse);
			const depth = -projected.z;
			if (depth <= camera.near || depth >= camera.far) {
				ribbon.visible = false;
				return;
			}
			projected.applyMatrix4(camera.projectionMatrix);
			uniforms.releaseCenter.value.set(.5 + .5 * projected.x, .5 + .5 * projected.y);
			uniforms.releaseDepth.value = depth;
		}
		function prepareViewport(renderer, camera) {
			renderer.getCurrentViewport(outputSize);
			const w = Math.max(1, outputSize.z), h = Math.max(1, outputSize.w), unit = Math.min(w, h);
			extent.set(w / unit, h / unit);
			uniforms.pixels.value = unit;
			uniforms.texel.value.set(1 / w, 1 / h);
			uniforms.lens.value.set(camera.near, camera.far, renderer.capabilities.reversedDepthBuffer ? 1 : 0, camera.isOrthographicCamera ? -1 : renderer.capabilities.logarithmicDepthBuffer ? 1 : 0);
		}
		function keepsClearDepth(node) {
			if (!node.visible) return true;
			if (node.isLOD || node.castShadow || node.isBatchedMesh || node.isImmediateRenderObject) return false;
			if (node.onBeforeRender !== three.Object3D.prototype.onBeforeRender || node.onAfterRender !== three.Object3D.prototype.onAfterRender) return false;
			const m = node.material;
			if (m && (m.depthWrite !== false || m.transmission > 0 || m.onBeforeRender !== three.Material.prototype.onBeforeRender)) return false;
			for (let i = 0; i < node.children.length; i++) if (!keepsClearDepth(node.children[i])) return false;
			return true;
		}
		function processView(renderer, scene, camera, warm) {
			const previous = renderer.getRenderTarget();
			const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
			const { autoClear, autoClearColor, autoClearDepth, autoClearStencil } = renderer;
			let scissorTest = false;
			if (previous) {
				const gl = renderer.getContext();
				savedScissor.fromArray(gl.getParameter(gl.SCISSOR_BOX));
				scissorTest = gl.isEnabled(gl.SCISSOR_TEST);
			}
			const w = Math.max(1, outputSize.z), h = Math.max(1, outputSize.w);
			if (!initialized) {
				if (renderer.extensions.has("EXT_color_buffer_float")) capture.texture.type = three.HalfFloatType;
				initialized = true;
			}
			capture.setSize(w, h);
			try {
				renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = renderer.autoClearStencil = true;
				renderer.setRenderTarget(capture);
				const colorOnly = !scene.overrideMaterial && !renderer.xr?.isPresenting && !camera.isArrayCamera && !follow?.isObject3D && keepsClearDepth(scene);
				plate.material = colorOnly ? colorMaterial : sceneMaterial;
				renderer.render(scene, camera);
				uniforms.useSubject.value = 0;
				uniforms.subjectDepth.value = capture.depthTexture;
				const subject = resolveTarget(scene, camera);
				if (subject) {
					mask ??= new three.WebGLRenderTarget(w, h, { depthTexture: new three.DepthTexture(w, h, three.UnsignedIntType) });
					mask.setSize(w, h);
					renderer.setRenderTarget(mask);
					renderer.render(subject, camera);
					uniforms.subjectDepth.value = mask.depthTexture;
					uniforms.useSubject.value = 1;
					plate.material = sceneMaterial;
				}
			} finally {
				renderer.autoClear = autoClear;
				renderer.autoClearColor = autoClearColor;
				renderer.autoClearDepth = autoClearDepth;
				renderer.autoClearStencil = autoClearStencil;
				renderer.setRenderTarget(previous, face, mip);
				if (previous) {
					if (!previous.viewport.equals(outputSize)) renderer.setViewport(outputSize);
					if (!previous.scissor.equals(savedScissor)) renderer.setScissor(savedScissor);
					if (previous.scissorTest !== scissorTest) renderer.setScissorTest(scissorTest);
				}
			}
			uniforms.viewColor.value = capture.texture;
			uniforms.viewDepth.value = capture.depthTexture;
			plate.visible = strokes.visible = true;
			ribbon.visible = warm || uniforms.frame.value >= RIBBON_START && settings.starPower > 0;
			if (!warm && ribbon.visible) placeRibbon(camera);
			if (warm) {
				const oldFrame = uniforms.frame.value;
				try {
					uniforms.frame.value = RIBBON_START;
					for (const mesh of post.children) mesh.material.colorWrite = mesh.material.depthWrite = false;
					renderer.autoClear = false;
					renderer.render(post, quadCamera);
				} finally {
					for (const mesh of post.children) mesh.material.colorWrite = true;
					plate.material.depthWrite = true;
					renderer.autoClear = autoClear;
					uniforms.frame.value = oldFrame;
				}
			} else renderer.render(post, quadCamera);
		}
		function render(renderer, scene, camera) {
			if (disposed || !group.visible || settings.strength <= 0 || visualTime >= VISUAL_DURATION) {
				renderer.render(scene, camera);
				return;
			}
			prepareViewport(renderer, camera);
			if (visualTime < DURATION) {
				processView(renderer, scene, camera, false);
				return;
			}
			renderer.render(scene, camera);
			if (!ribbonAnchored) resolveTarget(scene, camera);
			plate.visible = strokes.visible = false;
			ribbon.visible = true;
			placeRibbon(camera);
			if (!ribbon.visible) return;
			const clear = renderer.autoClear;
			try {
				renderer.autoClear = false;
				renderer.render(post, quadCamera);
			} finally {
				renderer.autoClear = clear;
			}
		}
		async function prewarm(renderer, camera, scene) {
			if (disposed) return;
			renderer.initTexture(texture);
			const active = plate.material;
			let programs;
			try {
				plate.material = colorMaterial;
				const first = renderer.compileAsync(post, quadCamera);
				plate.material = sceneMaterial;
				programs = Promise.all([first, renderer.compileAsync(post, quadCamera)]);
			} finally {
				plate.material = active;
			}
			await programs;
			if (!disposed && scene) {
				prepareViewport(renderer, camera);
				processView(renderer, scene, camera, true);
			}
		}
		setOptions();
		return {
			group,
			settings,
			lifecycle,
			duration: DURATION,
			visualDuration: VISUAL_DURATION,
			setOptions,
			seek,
			seekVisual,
			setCenter,
			setTarget,
			render,
			prewarm,
			get elapsed() {
				return Math.min(visualTime, DURATION);
			},
			get visualElapsed() {
				return visualTime;
			},
			get phase() {
				return visualTime >= DURATION ? "finished" : visualTime >= DURATION - lifecycle.end ? "ending" : visualTime >= lifecycle.start ? "active" : "starting";
			},
			get finished() {
				return visualTime >= DURATION;
			},
			get settled() {
				return visualTime >= VISUAL_DURATION || visualTime >= DURATION && settings.starPower === 0;
			},
			get particleCount() {
				return marks.instanceCount;
			},
			update(delta) {
				if (Number.isFinite(delta) && delta > 0 && visualTime < VISUAL_DURATION) seekVisual(Math.min(VISUAL_DURATION, visualTime + delta * settings.speed));
			},
			reset() {
				seekVisual(0);
			},
			dispose() {
				if (disposed) return;
				seekVisual(VISUAL_DURATION);
				disposed = true;
				group.removeFromParent();
				follow = contact = null;
				post.clear();
				plate.material = sceneMaterial;
				colorMaterial.dispose();
				capture.dispose();
				mask?.dispose();
				texture.dispose();
				for (const mesh of [
					plate,
					strokes,
					ribbon
				]) {
					mesh.material.dispose();
					mesh.geometry.dispose();
				}
			}
		};
	}

//#endregion
exports.createImpactTwoEffect = createImpactTwoEffect;
exports.normalizeImpactTwoOptions = normalizeImpactTwoOptions;
return exports;
})({}, THREE);
const createImpactTwoEffect = __vfxModule.createImpactTwoEffect;
const normalizeImpactTwoOptions = __vfxModule.normalizeImpactTwoOptions;
export { createImpactTwoEffect, normalizeImpactTwoOptions };
