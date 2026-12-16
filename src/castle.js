window.prepareWorld=async function(canvas) {
  const T=THREE,{smooth,pose}=Journey
  const options={antialias:false,alpha:false,powerPreference:'high-performance'}
  const context=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options)
  if(!context)return null
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(54,1,.055,640)
  const mirror=camera.clone()
  scene.background=new T.Color(0x080d16)
  scene.fog=new T.FogExp2(0x131b29,.031)
  const loader=new T.TextureLoader()
  const textures={}
  const sources=['valley','boughs','bridge','gate','wall','throne','vault','floor']
  await Promise.all(sources.map(async name=>{
    const texture=await loader.loadAsync(window.baked?.[name]||'public/media/'+name+'.webp')
    texture.colorSpace=T.SRGBColorSpace
    if(name==='floor'||name==='bridge')texture.wrapS=texture.wrapT=T.RepeatWrapping
    textures[name]=texture
  }))
  const renderer=new T.WebGLRenderer({canvas,context,...options})
  const anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy())
  for(const name of sources)textures[name].anisotropy=anisotropy
  const time={value:0}
  const forest=buildForest(scene,textures)
  const moveDoors=buildCastle(scene,textures,time)
  const reflection=new T.WebGLRenderTarget(1,1,{depthBuffer:true})
  const resolution={value:new T.Vector2()}
  const projector={value:new T.Vector4()}
  const ground=new T.Mesh(new T.PlaneGeometry(60,92),new T.ShaderMaterial({
    uniforms:{reflected:{value:reflection.texture},stone:{value:textures.floor},resolution,projector},
    vertexShader:`
      varying vec3 v;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        v=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 v;
      uniform sampler2D stone, reflected;
      uniform vec2 resolution;
      uniform vec4 projector;
      void main(){
        vec2 uv=gl_FragCoord.xy/resolution;
        vec2 floorUV=v.xz*.145;
        vec3 tile=texture2D(stone,floorUV).rgb;
        float dist=length(cameraPosition-v);
        vec2 ripple=(texture2D(stone,floorUV*2.35).rg-.04)*.09;
        vec2 proj=vec2(uv.x,1.-uv.y)+ripple;
        vec3 spec=texture2D(reflected,proj).rgb*.42;
        for(int i=1;i<4;i++){
          vec2 off=vec2(0.,float(i)*.005);
          spec+=(texture2D(reflected,proj+off).rgb+texture2D(reflected,proj-off).rgb)*.096;
        }
        float gloss=.13+.33*smoothstep(1.,16.,dist);
        vec3 col=tile*vec3(.39,.46,.59)+spec*gloss;
        // Reflected light from the floating screens, broken up by tile grain.
        vec2 delta=(v.xz-projector.xy)*vec2(.31,.38);
        float spill=exp(-dot(delta,delta))*(.04+tile.r*.8);
        col+=mix(vec3(1.,.51,.31),vec3(.20,.54,1.),projector.z)*spill*projector.w;
        gl_FragColor=vec4(mix(col,vec3(.012,.017,.03),smoothstep(20.,57.,dist)),1.);
        #include <colorspace_fragment>
      }`
  }))
  ground.rotation.x=-Math.PI/2
  ground.position.set(0,-.004,-46)
  scene.add(ground)
  let aspect,ratio,previous=-1,quality=1,slowFrames=0,fastFrames=0
  let settled=false
  function resize(){
    aspect=innerWidth/innerHeight
    forest.resize(aspect)
    ratio=Math.min(devicePixelRatio,1.65,Math.sqrt(2180000/(innerWidth*innerHeight)))*(settled?1:quality)
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth,innerHeight,false)
    renderer.getDrawingBufferSize(resolution.value)
    reflection.setSize(Math.ceil(innerWidth*.42*quality),Math.ceil(innerHeight*.42*quality))
    previous=-1
  }
  resize()
  // Project the inscription at the gate plane, retaining crisp HTML text.
  const inscription=document.querySelector('.hero .wrap')
  const anchor=new T.Vector3()
  let offsetX=0,offsetY=0
  function draw(t,seconds,dt,moving,dx=offsetX,dy=offsetY) {
    offsetX=dx; offsetY=dy
    if(moving&&settled){
      settled=false
      resize()
    }
    if(moving && t>0 && previous>0){
      slowFrames=dt>.029?slowFrames+1:Math.max(0,slowFrames-1)
      fastFrames=dt<.019?fastFrames+1:0
      if(slowFrames>9 && quality>.6){
        quality=Math.max(.6,quality-.2)
        slowFrames=0
        resize()
      }else if(fastFrames>80 && quality<1){
        quality=Math.min(1,quality+.2)
        fastFrames=0
        resize()
      }
    }
    const [x,y,z,turn]=pose(t)
    const enter=smooth(.03,1.83,t)
    const interior=smooth(1.7,2.95,t)
    const apse=smooth(13.85,14.95,t)
    const fit=Math.min(941,1672/aspect)
    const crop=(941-fit)/2
    const base=2*Math.atan(fit/1800)*180/Math.PI
    camera.aspect=aspect
    camera.fov=T.MathUtils.lerp(base,54+interior*12+Math.max(0,1.25-aspect)*14,enter)-apse*8
    const approach=(1-smooth(.06,.89,t))*Math.min(1,aspect)
    const sway=approach*(.44*dx+.095*Math.sin(seconds*.41))
    const rise=approach*(.19*dy+.046*Math.sin(seconds*.58))
    camera.position.set(x+sway,y+rise,z)
    forest.update(z,seconds)
    camera.rotation.set(0,turn*Math.PI/2,0,'YXZ')
    camera.updateProjectionMatrix()
    const offset=(741-crop)/fit*2-1
    camera.projectionMatrix.elements[8]=-sway*22/(fit*aspect)
    camera.projectionMatrix.elements[9]=T.MathUtils.lerp(offset,.25,enter)+rise*22/fit-.135*interior-.16*apse
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    if(t<.8){
      camera.updateMatrixWorld()
      anchor.set(0,1.2+270*54/900,0).project(camera)
      const zoom=camera.projectionMatrix.elements[5]*fit/1800*54/z
      const scale=aspect<.95 ? 1+.14*Math.tanh((zoom-1)/.14) : zoom
      inscription.style.transform='translate3d('+anchor.x*50+'vw,'+(-anchor.y*50)+'vh,0) scale('+scale+')'
    }
    time.value=seconds
    Journey.rooms.forEach(({start,side,z:roomZ},i)=>{
      if(Math.abs(t-start-.42)<1.9){
        const power=smooth(start-.46,start,t)*(1-smooth(start+.84,start+1.30,t))
        projector.value.set(-side*16.1,roomZ,i===0?0:1,power)
      }
    })
    moveDoors(t,resolution.value.y*.93,z)
    ground.visible=false
    const interiorVisible=t>1.3
    if(interiorVisible && previous!==t){
      // A low-resolution mirrored pass supplies the polished tiles. Reuse
      // it while stopped, including when candle flames are flickering.
      mirror.copy(camera)
      mirror.position.y=-y
      mirror.projectionMatrix.elements[9]*=-1
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
      renderer.setRenderTarget(reflection)
      renderer.render(scene,mirror)
      renderer.setRenderTarget(null)
    }
    ground.visible=interiorVisible
    renderer.render(scene,camera)
    previous=t
  }
  // Keep the architecture and fine engravings crisp at each reading stop.
  function settle(t,seconds){
    if(quality===1||settled)return
    settled=true
    resize()
    draw(t,seconds,0,false)
  }
  return {draw,resize,settle}
}
