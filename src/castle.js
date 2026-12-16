window.prepareWorld=async function(canvas,initialTime,onError) {
  const T=THREE,{smooth,pose}=Journey
  const options={antialias:false,alpha:false,powerPreference:'high-performance'}
  const context=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options)
  if(!context)return null
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(54,1,.055,640)
  scene.background=new T.Color(0x080d16)
  scene.fog=new T.FogExp2(0x131b29,.031)
  const renderer=new T.WebGLRenderer({canvas,context,...options})
  const anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy())
  const entrance=['valley','boughs','bridge','gate','wall','vault','floor']
  const inside=['limestone','runner','frame','evil-wig','buh','chopa','library','folio','throne']
  const textures={}
  const loader=new T.ImageLoader()
  loader.setCrossOrigin(undefined)
  for(const name of [...entrance,...inside]){
    const texture=new T.Texture()
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=anisotropy
    if(name==='floor'||name==='bridge')texture.wrapS=texture.wrapT=T.RepeatWrapping
    if(name==='limestone'||name==='runner')texture.wrapS=texture.wrapT=T.MirroredRepeatWrapping
    textures[name]=texture
  }
  const load=names=>Promise.all(names.map(async name=>{
    textures[name].image=await loader.loadAsync(window.baked?.[name]||'public/media/'+name+'.webp')
    textures[name].needsUpdate=true
  }))
  const direct=initialTime>1.3
  await load(direct ? [...entrance,...inside] : entrance)
  let interiorReady=direct
  let loading=false
  function warmInterior(){
    if(loading||interiorReady)return
    loading=true
    load(inside).then(()=>{
      buildInterior()
      galleries.forEach(g=>g.resize(aspect))
      interiorReady=true
    }).catch(onError)
  }
  const time={value:0}
  const forest=buildForest(scene,textures)
  const galleries=[]
  const {buildInterior,update:moveDoors}=buildCastle(scene,textures,time,galleries)
  if(direct)buildInterior()
  const resolution={value:new T.Vector2()}
  const projector={value:new T.Vector4()}
  const ground=new T.Mesh(new T.PlaneGeometry(60,114),new T.ShaderMaterial({
    uniforms:{stone:{value:textures.floor},rug:{value:textures.runner},projector},
    vertexShader:`
      varying vec3 v;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        v=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 v;
      uniform sampler2D stone,rug;
      uniform vec4 projector;
      void main(){
        // Diffuse stone. Light is tied to the masonry and candle positions.
        vec3 tile=texture2D(stone,v.xz/7.8).rgb;
        float dist=length(cameraPosition-v);
        float x=abs(v.x);
        float bay=mod(-v.z,10.4);
        float corridor=1.-smoothstep(4.5,6.,x);
        float edge=exp(-pow(abs(x-4.45),2.)*.65);
        float candles=.32+.68*pow(abs(cos((bay-.65)*.604)),4.);
        float aisle=exp(-x*x*.115);
        vec3 light=vec3(.54,.64,.77)*(.76+.34*aisle);
        light+=vec3(1.,.46,.16)*edge*candles;
        light+=vec3(.85,.42,.19)*smoothstep(5.,9.,x)*(1.-corridor)*.38;
        vec2 delta=(v.xz-projector.xy)*vec2(.31,.38);
        float spill=exp(-dot(delta,delta))*projector.w;
        light+=mix(vec3(.86,.43,.22),vec3(.20,.46,.76),projector.z)*spill;
        float hall=1.-smoothstep(93.55,93.62,-v.z);
        float lamp=exp(-pow(abs(bay-5.2)*.47,2.));
        float well=exp(-pow(abs(x-3.42)*.64,2.));
        float spillWindow=pow(max(0.,sin(bay*.302)),3.);
        light+=hall*corridor*(vec3(.53,.24,.075)*lamp*(.26+well)
          +vec3(.18,.32,.59)*spillWindow*(.4+well));
        float pillar=length(vec2(x-4.91,min(bay,10.4-bay)));
        light*=1.-hall*.83*(1.-smoothstep(.55,1.7,pillar));
        vec3 velvet=texture2D(rug,vec2(v.x/3.2+.5,-v.z/4.8)).rgb;
        float endDist=min(-v.z-.6,107.05+v.z);
        float strip=smoothstep(0.,.03,endDist)*(1.-smoothstep(1.592,1.6,x));
        vec3 hem=texture2D(rug,vec2(endDist/3.2,v.x/4.8)).rgb;
        velvet=mix(hem,velvet,smoothstep(.25,.28,endDist));
        light*=1.-.47*exp(-pow(abs(x-4.09)*1.96,2.)-pow(abs(min(bay,10.4-bay)-.9)*2.,2.));
        light*=1.-.42*exp(-pow(abs(x-4.2)*2.,2.)-pow(abs(bay-5.2)*1.8,2.));
        vec3 col=mix(tile,velvet*vec3(.84,.72,.77),strip)*light;
        // A cross runner turns into each chamber and terminates below its frame.
        float room=floor((-v.z-5.2)/20.8);
        float along=v.x*mix(-1.,1.,mod(room,2.));
        float across=v.z+15.6+20.8*room;
        vec3 dye=room<.5?vec3(.88,.6,.58):room<1.5?vec3(.17,.94,1.28):
                 room<2.5?vec3(.34,.55,1.43):vec3(.8,.91,.52);
        float edgeRoom=max(abs(across)-1.46,max(5.27-along,along-16.05));
        if(room>=0. && room<4. && edgeRoom<.18){
          vec3 cloth=texture2D(rug,vec2(across/2.92+.5,along/4.6)).rgb;
          float ink=dot(cloth,vec3(.32,.55,.13));
          vec3 carpet=mix(ink*dye,cloth,smoothstep(.026,.075,ink));
          float seam=abs(abs(across)-1.1);
          carpet+=vec3(.15,.077,.022)*(1.-smoothstep(.008,.024,seam));
          col*=.6+.4*smoothstep(0.,.18,edgeRoom);
          col=mix(col,carpet*light*1.26,1.-smoothstep(-.025,0.,edgeRoom));
        }
        col*=1.-hall*.62*exp(-abs(x-1.61)*26.);

        gl_FragColor=vec4(mix(col,vec3(.013,.021,.036),smoothstep(20.,57.,dist)),1.);
        #include <colorspace_fragment>
      }`
  }))
  ground.rotation.x=-Math.PI/2
  ground.position.set(0,-.004,-57)
  scene.add(ground)
  let aspect,ratio,previous=-1,quality=1,slowFrames=0,fastFrames=0
  let settled=false
  function resize(){
    aspect=innerWidth/innerHeight
    forest.resize(aspect)
    galleries.forEach(g=>g.resize(aspect))
    resizeBuffer()
  }
  function resizeBuffer(){
    const next=Math.min(devicePixelRatio,1.65,Math.sqrt(2180000/(innerWidth*innerHeight)))*(settled?1:quality)
    if(next===ratio && canvas.width===Math.floor(innerWidth*next) && canvas.height===Math.floor(innerHeight*next))return
    ratio=next
    renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio)
    renderer.getDrawingBufferSize(resolution.value)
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
      resizeBuffer()
    }
    if(moving && t>0 && previous>0){
      slowFrames=dt>.029?slowFrames+1:Math.max(0,slowFrames-1)
      fastFrames=dt<.019?fastFrames+1:0
      if(slowFrames>9 && quality>.6){
        quality=Math.max(.6,quality-.2)
        slowFrames=0
        resizeBuffer()
      }else if(fastFrames>80 && quality<1){
        quality=Math.min(1,quality+.2)
        fastFrames=0
        resizeBuffer()
      }
    }
    const [x,y,z,turn]=pose(t)
    const enter=smooth(.03,1.83,t)
    const interior=smooth(1.7,2.95,t)
    const apse=smooth(17.60,18.70,t)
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
    camera.updateMatrixWorld()
    if(t<.8){
      anchor.set(0,1.2+270*54/900,0).project(camera)
      const zoom=camera.projectionMatrix.elements[5]*fit/1800*54/z
      const scale=aspect<.95 ? 1+.14*Math.tanh((zoom-1)/.14) : zoom
      inscription.style.transform='translate3d('+anchor.x*50+'vw,'+(-anchor.y*50)+'vh,0) scale('+scale+')'
    }
    time.value=seconds
    Journey.rooms.forEach(({start,side,z:roomZ},i)=>{
      if(Math.abs(t-start-.42)<1.9){
        if(i===3||t>=start-.47&&t<=start+1.31)galleries[i].project(camera)
        const power=smooth(start-.46,start,t)*(1-smooth(start+.84,start+1.30,t))
        projector.value.set(-side*16.1,roomZ,i===0||i===3?0:1,power*.23)
      }
    })
    moveDoors(t,resolution.value.y*.93,z,x)
    ground.visible=t>1.3
    renderer.render(scene,camera)
    if(t>0 && !interiorReady)warmInterior()
    previous=t
  }
  // Keep the architecture and fine engravings crisp at each reading stop.
  function settle(t,seconds){
    if(quality===1||settled)return
    settled=true
    resizeBuffer()
    draw(t,seconds,0,false)
  }
  if(!direct)setTimeout(warmInterior,1400)
  return {draw,resize,settle,get interiorReady(){return interiorReady}}
}
