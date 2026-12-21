// Half-resolution obscurance and light scatter from the same depth-tested frame.
window.buildOptics=function(renderer,camera){
  const T=THREE
  const direct=scene=>renderer.render(scene,camera)
  if(!renderer.capabilities.isWebGL2 || !renderer.extensions.has('EXT_color_buffer_float'))return direct
  const frame=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  })
  const light=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const uniforms={
    source:{value:frame.texture},depthMap:{value:frame.depthTexture},soft:{value:light.texture},
    stepUV:{value:new T.Vector2()},invCamera:{value:camera.projectionMatrixInverse},
    focus:{value:1},nearFar:{value:new T.Vector2(camera.near,camera.far)}
  }
  const screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const quad=new T.PlaneGeometry(2,2)
  function pass(body){
    return new T.Mesh(quad,new T.ShaderMaterial({
      uniforms,depthTest:false,depthWrite:false,
      vertexShader:`
        varying vec2 st;
        void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
        varying vec2 st;
        uniform sampler2D source,depthMap,soft;
        uniform mat4 invCamera;
        uniform vec2 stepUV,nearFar;
        uniform float focus;
        float depthAt(vec2 uv){
          float d=texture2D(depthMap,uv).r;
          return nearFar.x*nearFar.y/(nearFar.y*(1.-d)+nearFar.x*d);
        }
        ${body}`
    }))
  }
  const gather=pass(`
    vec3 point(vec2 uv){
      vec4 ray=invCamera*vec4(uv*2.-1.,1.,1.);
      return ray.xyz*depthAt(uv);
    }
    void main(){
      vec3 p=point(st);
      vec3 n=normalize(cross(dFdx(p),dFdy(p)));
      float d=-p.z;
      float reach=clamp(.062*d,.075,.82);
      float radius=clamp(.44*reach/(d*invCamera[1][1]*stepUV.y),2.,25.);
      vec2 dir=vec2(.88,.48);
      float contact=0.;
      for(int i=0;i<10;i++){
        vec3 v=point(st+stepUV*dir*(1.+radius*(float(i)+.5)*.1))-p;
        float l2=dot(v,v);
        float falloff=max(0.,1.-l2/(reach*reach));
        contact+=max(0.,dot(n,v)*inversesqrt(l2+.000001)-.12)*falloff;
        dir=mat2(-.737,.676,-.676,-.737)*dir;
      }
      vec3 rgb=texture2D(source,st).rgb;
      float highlight=max(max(rgb.r,rgb.g),rgb.b);
      vec3 radiance=min(rgb,vec3(1.))*smoothstep(.085,.64,highlight);
      gl_FragColor=vec4(radiance,clamp(contact*.295,0.,.74));
    }`)
  const composite=pass(`
    void main(){
      vec3 rgb=texture2D(source,st).rgb;
      if(focus>0.){
        vec4 pool=texture2D(soft,st);
        vec3 halo=pool.rgb*.17;
        float ao=pool.a*.4;
        for(int i=0;i<4;i++){
          vec2 axis=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.);
          vec4 tap=texture2D(soft,st+axis*stepUV*2.);
          ao+=tap.a*.15;
          halo+=tap.rgb*.12+texture2D(soft,st+axis*stepUV*6.).rgb*.0875;
        }
        float bright=max(max(rgb.r,rgb.g),rgb.b);
        rgb*=1.-focus*ao*(1.-smoothstep(.08,.47,bright));
        rgb*=1.-.105*focus*(1.-smoothstep(.09,.52,bright));
        rgb+=focus*halo*.15;
      }
      // Gentle shoulder preserves colour in the flames and leaded windows.
      vec3 over=max(rgb-.58,vec3(0.));
      rgb=min(rgb,vec3(.58))+over/(1.+over*2.38);
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`)
  const size=new T.Vector2()
  renderer.info.autoReset=false
  return function render(scene,reading){
    renderer.info.reset()
    renderer.getDrawingBufferSize(size)
    if(frame.width!==size.x||frame.height!==size.y){
      frame.setSize(size.x,size.y)
      light.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
      uniforms.stepUV.value.set(1/size.x,1/size.y)
    }
    uniforms.focus.value=1-reading
    renderer.setRenderTarget(frame)
    renderer.render(scene,camera)
    if(reading<1){
      renderer.setRenderTarget(light)
      renderer.render(gather,screen)
    }
    renderer.setRenderTarget(null)
    renderer.render(composite,screen)
  }
}
