import * as T from 'three'

// The HUD is DOM-based. Only light emitted by the actual 3D scene is spread
// over neighbouring pixels, and all passes before the final grade are linear.
const vertexShader = /* glsl */`
  varying vec2 screen;
  void main(){
    screen=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }
`

const threshold = /* glsl */`
  varying vec2 screen;
  uniform sampler2D source;
  uniform vec2 pixel;
  vec3 bright(vec2 offset){
    vec3 light=texture2D(source,screen+offset*pixel).rgb;
    float peak=max(max(light.r,light.g),light.b);
    // Let highlights bloom, but keep pale stone, brass and telegraphs sharp.
    return min(light,vec3(4.))*smoothstep(.8,1.62,peak);
  }
  void main(){
    vec3 sum=bright(vec2(-1.,-1.))+bright(vec2(1.,-1.))
            +bright(vec2(-1.,1.))+bright(vec2(1.,1.));
    gl_FragColor=vec4(sum*.25,1.);
  }
`

const diffuse = /* glsl */`
  varying vec2 screen;
  uniform sampler2D source;
  uniform vec2 stepUV;
  void main(){
    vec3 sum=.227027*texture2D(source,screen).rgb;
    vec2 a=stepUV*1.384615, b=stepUV*3.230769;
    sum+=.316216*(texture2D(source,screen+a).rgb+texture2D(source,screen-a).rgb);
    sum+=.070270*(texture2D(source,screen+b).rgb+texture2D(source,screen-b).rgb);
    gl_FragColor=vec4(sum,1.);
  }
`

const composite = /* glsl */`
  varying vec2 screen;
  uniform sampler2D source, depths, radiance;
  uniform vec2 clipping, pixel;
  uniform float fire, focus, lensSamples;
  uniform vec4 clash; // Contact UV (bottom-left origin), envelope, cool accent.
  float rangeAt(vec2 p){
    float z=texture2D(depths,p).r;
    return clipping.x*clipping.y/mix(clipping.y,clipping.x,z);
  }
  // Opposing depth samples cancel ordinary slopes on the tilted ground.
  // Reject large jumps so distant walls never outline the player's armour.
  float contact(float d,vec2 offset){
    float l=d-rangeAt(screen-offset), r=d-rangeAt(screen+offset);
    return smoothstep(.014,.145,l+r)*(1.-smoothstep(.31,.93,max(abs(l),abs(r))));
  }
  vec3 clashGrade(vec3 colour){
    vec2 delta=screen-clash.xy;
    float distancePx=length(delta/pixel);
    float reach=distancePx*max(pixel.x,pixel.y);
    float away=smoothstep(.08,.58,reach);
    vec2 frame=abs(2.*screen-1.);
    float rim=away*smoothstep(.44,.99,max(frame.x,frame.y));
    vec3 accent=mix(vec3(1.,.78,.42),vec3(.23,.91,1.),clash.w);
    // Protect the existing blade light and enemy warnings. Pull colour out
    // of the surrounding midtones, with a gentler change at the contact.
    float peak=max(max(colour.r,colour.g),colour.b);
    float red=smoothstep(.054,.24,colour.r-max(1.8*colour.g,1.4*colour.b));
    float keep=max(.94*red,smoothstep(.44,1.27,peak));
    float quiet=clash.z*(1.-keep);
    if(rim>.001){
      // Draw the periphery inward from real highlights. The central pose
      // stays sharp and the longest sample never travels over nine pixels.
      vec2 pull=delta*min(.024,9./max(1.,distancePx))*rim*clash.z;
      vec3 streak=texture2D(source,screen+pull*.24).rgb*.52
                 +texture2D(source,screen+pull*.56).rgb*.31
                 +texture2D(source,screen+pull).rgb*.17;
      colour=mix(colour,min(streak,colour*1.35+.16*accent),.41*rim*quiet);
    }
    float grey=dot(colour,vec3(.2126,.7152,.0722));
    vec3 shade=mix(vec3(.96,.94,.94),vec3(.71,.95,1.08),clash.w);
    colour=mix(colour,grey*shade,quiet*(.32+.34*away));
    colour*=1.-quiet*(.08*away+.18*rim);
    // The pulse catches light already present on the weapon and sparks.
    float glint=(1.-smoothstep(.035,.27,reach))*smoothstep(.13,.76,peak);
    return colour+accent*glint*min(.17,.14*peak)*clash.z*(1.-red);
  }
  void main(){
    float d=rangeAt(screen);
    // Six evenly spaced depth taps. Keep the world-space contact width
    // stable across viewport sizes and the adaptive-resolution settings.
    vec2 radius=pixel*clamp(.117/(d*pixel.y),2.5,10.);
    float occlusion;
    if(lensSamples<10.){
      occlusion=1.5*(contact(d,vec2(radius.x,0.))+contact(d,vec2(0.,radius.y)));
    }else{
      occlusion=contact(d,vec2(radius.x,0.))
                +contact(d,radius*vec2(.5,.866))+contact(d,radius*vec2(-.5,.866));
    }
    vec3 lit=texture2D(source,screen).rgb;
    if(focus>0. && d>focus*1.27){
      // Behind the subject only. Reject foreground samples at silhouette edges.
      float blur=smoothstep(1.27,2.42,d/focus);
      vec2 orbit=vec2(1.,0.);
      vec3 sum=lit;
      float weight=1.;
      // A denser, feathered lens avoids duplicate outlines on candles and
      // ironwork. Only portrait and cinematic cameras enter this branch.
      for(int i=0;i<12;i++){
        if(float(i)>=lensSamples)break;
        float radius2=(float(i)+.5)/lensSamples;
        vec2 q=screen+orbit*pixel*blur*sqrt(radius2)*4.56;
        float mask=(1.-.49*radius2)*smoothstep(1.12,1.35,rangeAt(q)/focus);
        sum+=texture2D(source,q).rgb*mask;
        weight+=mask;
        orbit=mat2(-.73737,.67549,-.67549,-.73737)*orbit;
      }
      lit=mix(lit,sum/weight,blur)*mix(1.,.73,blur);
    }
    // Cool skylight in crevices, warm reflected light in the forge. Haze
    // rolls off with depth, excluding bright lamps and red warning marks.
    float red=smoothstep(.04,.2,lit.r-max(lit.g*1.4,lit.b*1.2));
    float ambient=(1.-red)*(1.-smoothstep(.19,1.,max(max(lit.r,lit.g),lit.b)));
    vec3 shadeLoss=mix(vec3(.146,.127,.098),vec3(.10,.127,.146),fire);
    lit*=vec3(1.)-mix(vec3(.117),shadeLoss,ambient)*occlusion;
    vec3 mist=mix(vec3(.052,.092,.164),vec3(.175,.069,.044),fire);
    lit=mix(lit,mist,.16*smoothstep(18.,43.,d)*ambient);
    lit+=texture2D(radiance,screen).rgb*mix(.15,.18,fire);
    float luma=dot(lit,vec3(.2126,.7152,.0722));
    // A cool toe separates dark metal from its warm surroundings. Leave
    // saturated accents intact so a red strike stays distinct from moonlight.
    vec3 shade=mix(vec3(.87,.968,1.056),vec3(.91,.94,1.079),fire);
    lit*=mix(shade,vec3(1.034,1.,.973),smoothstep(.021,.41,luma));
    lit+=vec3(.0012,.0019,.0036)*(1.-smoothstep(.004,.067,luma));
    if(clash.z>0.)lit=clashGrade(lit);
    gl_FragColor=vec4(lit,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function atmosphere(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,volume?:{glsl:string;uniforms:Record<string,T.IUniform>}){
  // MAX_SAMPLES describes the framebuffer in general; some drivers only
  // expose multisampling for 8-bit colour, so query the actual HDR format.
  const gl=renderer.getContext() as WebGL2RenderingContext
  const hasHDRSamples=()=>{
    const counts=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES) as Int32Array|null
    return counts?.some(n=>n>=2)??false
  }
  const reduced=matchMedia('(pointer: coarse)').matches ||
    !renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.capabilities.maxSamples<2 || !hasHDRSamples()
  // The reflection plane also checks this flag before rendering the scene a second time.
  function direct(){
    scene.userData.echoLowPower=true
    renderer.render(scene,camera)
  }
  if(reduced){
    scene.userData.echoLowPower=true
    return {render:direct,dispose(){},reduced}
  }

  const size=new T.Vector2(), pixel=new T.Vector2()
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
  const frame=new T.WebGLRenderTarget(1,1,{depthTexture:depth,type:T.HalfFloatType,samples:2})
  const glow=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const horizontal=glow(),vertical=glow()
  const pass=(fragmentShader:string,uniforms:Record<string,T.IUniform>)=>
    new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false})
  const bright=pass(threshold,{source:{value:frame.texture},pixel:{value:pixel}})
  const blur=pass(diffuse,{source:{value:horizontal.texture},stepUV:{value:new T.Vector2()}})
  const clash=new T.Vector4(.5,.5,0,0)
  const fragment=volume ? composite.replace('void main(){',volume.glsl+'\nvoid main(){')
    .replace('vec3 lit=texture2D(source,screen).rgb;', 'vec3 lit=abbeyFog(texture2D(source,screen).rgb,screen,d);') : composite
  const grade=pass(fragment,{
    ...volume?.uniforms,
    source:{value:frame.texture},depths:{value:depth},radiance:{value:horizontal.texture},
    clipping:{value:new T.Vector2(camera.near,camera.far)},pixel:{value:pixel},fire:{value:0},focus:{value:0},
    clash:{value:clash},lensSamples:{value:12},
  })
  const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),bright)
  screen.frustumCulled=false
  function blit(shader:T.ShaderMaterial,output:T.WebGLRenderTarget|null){
    screen.material=shader
    renderer.setRenderTarget(output)
    renderer.render(screen,ortho)
  }
  function dispose(){
    screen.geometry.dispose()
    for(const pass of [bright,blur,grade,frame,horizontal,vertical])pass.dispose()
  }
  let lastDivisor=0
  function render(phase:number,focus=0){
    if(scene.userData.echoLowPower)return direct()
    renderer.getDrawingBufferSize(size)
    // The balanced preset keeps full-resolution geometry, telegraphs and
    // frame compositing. Only the soft glow buffers use the coarser grid.
    const balanced=renderer.domElement.dataset.quality==='balanced'
    const divisor=balanced?6:4
    if(size.x!==frame.width||size.y!==frame.height||lastDivisor!==divisor){
      const w=Math.max(1,size.x),h=Math.max(1,size.y)
      frame.setSize(w,h)
      pixel.set(1/w,1/h)
      lastDivisor=divisor
      grade.uniforms.lensSamples.value=balanced?6:12
      horizontal.setSize(Math.ceil(w/divisor),Math.ceil(h/divisor))
      vertical.setSize(horizontal.width,horizontal.height)
    }
    renderer.setRenderTarget(frame)
    renderer.render(scene,camera)
    blit(bright,horizontal)
    blur.uniforms.source.value=horizontal.texture
    const spread=1.46*4/divisor
    blur.uniforms.stepUV.value.set(spread/horizontal.width,0)
    blit(blur,vertical)
    blur.uniforms.source.value=vertical.texture
    blur.uniforms.stepUV.value.set(0,spread/horizontal.height)
    blit(blur,horizontal)
    grade.uniforms.fire.value=phase/3
    grade.uniforms.focus.value=focus
    const {clashPulse,clashU,clashV,clashCold}=scene.userData
    if(clashPulse>0&&Number.isFinite(clashPulse)){
      clash.set(Number.isFinite(clashU)?T.MathUtils.clamp(clashU,0,1):.5,
        Number.isFinite(clashV)?T.MathUtils.clamp(clashV,0,1):.5,Math.min(1,clashPulse),clashCold?1:0)
    }else clash.z=0
    blit(grade,null)
  }
  return {render,dispose,reduced}
}
