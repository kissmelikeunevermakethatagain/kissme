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
  const render=buildOptics(renderer,camera)
  const anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy())
  const entrance=['storm','ashlar','orders','archivolt','slate','recess','boughs','bridge','gate','lancet','vault','floor','limestone']
  const inside=['runner','frame','evil-wig','buh','chopa','library','folio','throne']
  const textures={}
  const loader=new T.ImageLoader()
  loader.setCrossOrigin(undefined)
  for(const name of [...entrance,...inside]){
    const texture=new T.Texture()
    if(name!=='recess')texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=name==='recess'?1:anisotropy
    if(name==='slate'||name==='floor'||name==='bridge')texture.wrapS=texture.wrapT=T.RepeatWrapping
    if(name==='ashlar'||name==='limestone'||name==='runner')texture.wrapS=texture.wrapT=T.MirroredRepeatWrapping
    textures[name]=texture
  }
  const load=names=>Promise.all(names.map(async name=>{
    textures[name].image=await loader.loadAsync(window.baked?.[name]||'public/media/'+name+(name==='lancet'?'.svg':'.webp'))
    textures[name].needsUpdate=true
  }))
  const direct=initialTime>1.3
  const fonts=Promise.all(['Quill','Rubric'].map(font=>document.fonts.load('55px '+font,'Я').catch(()=>[])))
  if(direct)await fonts
  await load(direct ? [...entrance,...inside] : entrance)
  let interiorReady=direct
  let loading=false
  function warmInterior(){
    if(loading||interiorReady)return
    loading=true
    Promise.all([load(inside),fonts]).then(()=>{
      buildInterior()
      floorLight.needsUpdate=true
      galleries.forEach(g=>g.resize(aspect))
      interiorReady=true
    }).catch(onError)
  }
  const time={value:0}
  const forest=buildForest(scene,textures)
  // Bake the footprints of the actual candle groups once. Red carries warm
  // spill, green carries contact shadows. One filtered lookup per floor pixel.
  const bake=document.createElement('canvas')
  bake.width=768;bake.height=1536
  const ctx=bake.getContext('2d')
  ctx.fillStyle='#000'
  ctx.fillRect(0,0,bake.width,bake.height)
  ctx.scale(bake.width/60,bake.height/114)
  ctx.globalCompositeOperation='lighter'
  function footprint(x,z,radius,colour){
    const gradient=ctx.createRadialGradient(x+30,-z,0,x+30,-z,radius)
    gradient.addColorStop(0,colour)
    gradient.addColorStop(1,'rgba(0,0,0,0)')
    ctx.fillStyle=gradient
    ctx.fillRect(x+30-radius,-z-radius,2*radius,2*radius)
  }
  const floorLight=new T.CanvasTexture(bake)
  floorLight.flipY=false
  const galleries=[]
  const {buildInterior,update:moveDoors}=buildCastle(scene,textures,time,galleries,footprint,renderer)
  if(direct)buildInterior()
  const projector={value:new T.Vector4()}
  const ground=new T.Mesh(new T.PlaneGeometry(60,114),new T.ShaderMaterial({
    uniforms:{stone:{value:textures.floor},rug:{value:textures.runner},projector,footprints:{value:floorLight}},
    vertexShader:`
      varying vec3 v;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        v=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 v;
      uniform sampler2D stone,rug,footprints;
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
        // Lanterns hang from the piers at bay boundaries, windows midway between.
        float pierZ=min(bay,10.4-bay);
        float lamp=exp(-pierZ*pierZ*.19);
        float well=exp(-pow(abs(x-3.42)*.64,2.));
        float spillWindow=pow(max(0.,sin(bay*.302)),3.);
        light+=hall*corridor*(vec3(.53,.24,.075)*lamp*(.26+well)
          +vec3(.18,.32,.59)*spillWindow*(.4+well));
        // Oblique pools from the window tracery on alternating stone bays.
        float windowSide=mod(floor(-v.z/10.4),2.)<.5?1.:-1.;
        vec2 pane=vec2((v.x*windowSide-2.25)*.37,(bay-5.2+v.x*.46)*.54);
        float radius=length(pane);
        float petal=abs(sin(6.*atan(pane.y,pane.x)));
        float rose=(1.-smoothstep(.76,1.,radius))*smoothstep(.1,.35,petal);
        rose*=.28+.72*smoothstep(.02,.09,abs(radius-.53));
        light+=hall*rose*mix(vec3(.27,.17,.18),vec3(.25,.39,.57),smoothstep(.21,.66,radius));
        light*=1.-hall*.45*smoothstep(3.89,5.2,x)*(1.-smoothstep(5.2,5.55,x));
        float pillar=length(vec2(x-4.91,pierZ));
        light*=1.-hall*.83*(1.-smoothstep(.55,1.7,pillar));
        vec3 velvet=texture2D(rug,vec2(v.x/3.2+.5,-v.z/4.8)).rgb;
        float endDist=min(-v.z-.6,107.05+v.z);
        float strip=smoothstep(0.,.03,endDist)*(1.-smoothstep(1.592,1.6,x));
        vec3 hem=texture2D(rug,vec2(endDist/3.2,v.x/4.8)).rgb;
        velvet=mix(hem,velvet,smoothstep(.25,.28,endDist));
        float border=abs(x-1.29);
        float braid=abs(fract(-v.z*17./4.8)-.5)*.22+border;
        velvet+=vec3(.14,.068,.026)*(1.-smoothstep(.008,.021+fwidth(braid),abs(braid-.109)));
        vec2 pool=texture2D(footprints,vec2(v.x/60.+.5,-v.z/114.)).rg;
        light+=vec3(3.8,1.45,.33)*pool.x*pool.x;
        light*=1.-.87*pool.y;
        float pore=texture2D(stone,v.xz*.87).r;
        float pit=1.-smoothstep(.016,.069,tile.r);
        // Finite slopes on the worn paving, with raking light from the side windows.
        vec3 stonePoint=v+vec3(0.,.024*sqrt(tile.r)+.003*pore-.004*pit,0.);
        vec3 stoneNormal=normalize(cross(dFdx(stonePoint),dFdy(stonePoint)));
        float grazing=dot(stoneNormal,normalize(vec3(windowSide,.35,.25)));
        tile*=.81+.38*pore-.29*pit+.39*clamp(grazing,-.38,1.);
        float edgeShade=exp(-abs(x-1.61)*26.);
        tile*=1.-.33*edgeShade;
        float nap=dot(normalize(cameraPosition-v),vec3(.0,.0,1.));
        velvet*=.95+.14*nap+.15*(pore-.17);
        velvet*=1.-.23*exp(-abs(x-.44)*2.1);
        vec3 col=mix(tile,velvet*vec3(.84,.72,.77),strip)*light;
        // A cross runner turns into each chamber and terminates below its frame.
        float room=floor((-v.z-5.2)/20.8);
        float along=v.x*mix(-1.,1.,mod(room,2.));
        float across=v.z+15.6+20.8*room;
        vec3 dye=room<.5?vec3(.88,.6,.58):room<1.5?vec3(.17,.94,1.28):
                 room<2.5?vec3(.34,.55,1.43):vec3(.8,.91,.52);
        float edgeRoom=max(abs(across)-1.46,max(5.27-along,along-(room==3.?24.6:16.05)));
        if(room>=0. && room<4. && edgeRoom<.18){
          vec3 cloth=texture2D(rug,vec2(across/2.92+.5,along/4.6)).rgb;
          float ink=dot(cloth,vec3(.32,.55,.13));
          vec3 carpet=mix(ink*dye,cloth,smoothstep(.026,.075,ink));
          float seam=abs(abs(across)-1.1);
          carpet+=vec3(.15,.077,.022)*(1.-smoothstep(.008,.024,seam));
          col*=.6+.4*smoothstep(0.,.18,edgeRoom);
          col=mix(col,carpet*light*1.26,1.-smoothstep(-.025,0.,edgeRoom));
        }
        if(room==3.){
          float margin=abs(across);
          vec2 projected=vec2(across*.65,(along-22.83)*.34);
          float wheel=length(projected);
          float lead=abs(sin(6.*atan(projected.y,projected.x)));
          float wash=(1.-smoothstep(.64,1.,wheel))*smoothstep(.0,.25,lead);
          col+=mix(vec3(.12,.056,.015),vec3(.031,.083,.18),smoothstep(.1,.38,wheel))*wash;
          float thread=abs(margin-1.24)+abs(fract(along*2.)-.5)*.18;
          col+=vec3(.058,.027,.006)*(1.-smoothstep(.009,.021,abs(thread-.091)))*(1.-smoothstep(24.5,24.6,along))*smoothstep(5.3,5.4,along);
          col+=vec3(.018,.035,.067)*exp(-.55*margin*margin-.09*pow(abs(along-22.),2.));
          vec2 base=vec2(along-11.58,across);
          col*=.35+.65*smoothstep(.24,.69,length(base*vec2(1.2,1.)));
          col*=.4+.6*smoothstep(.0,.46,length(max(abs(vec2(base.x-1.72,abs(across)-2.55))-vec2(.51,1.17),0.)));
        }
        col*=1.-hall*.51*edgeShade;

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
    const fit=Math.min(941,Math.max(1672/aspect,Math.min(834,1990/aspect)))
    const crop=(941-fit)/2
    const base=2*Math.atan(fit/1550)*180/Math.PI
    camera.aspect=aspect
    camera.fov=T.MathUtils.lerp(base,54+interior*12+Math.max(0,1.25-aspect)*14,enter)-apse*(2+4*(1-smooth(.45,1,aspect)))
    const approach=(1-smooth(.06,.89,t))*Math.min(1,aspect)
    const sway=approach*(.51*dx+.12*Math.sin(seconds*.32))
    const rise=approach*(.19*dy+.046*Math.sin(seconds*.58))
    // Tilt up from the parapet. Keep the horizon fixed while the verticals converge.
    const tilt=(.509+.053*smooth(0,.56,t))*(1-smooth(.66,1.72,t))
    camera.position.set(x+sway,y+rise-.56*(1-smooth(.1,1.4,t)),z)
    forest.update(z,seconds)
    camera.rotation.set(tilt,turn*Math.PI/2,0,'YXZ')
    // Keep the portal in view while the near parapets move past at different speeds.
    if(t<1.65){
      const arc=-1.52*Math.min(1,aspect)*Math.sin(Math.PI*smooth(.015,1.65,t))
      camera.position.x+=arc
      camera.rotation.y+=Math.atan2(arc,z+1)
    }
    // Track the cushion through a shallow arc instead of zooming into the wall.
    if(t>17.76){
      const arc=smooth(17.76,18.72,t)
      const lateral=-1.14*Math.sin(Math.PI*arc)+.48*dx*arc
      camera.position.x+=lateral
      camera.position.y+=.16*dy*arc
      camera.rotation.y+=Math.atan2(lateral,z+104.4)
      camera.rotation.x-=Math.atan2(.16*dy*arc,z+104.4)
    }
    // Parallax between shafts and the recessed windows, fading before each turn.
    const aisle=smooth(2.2,2.85,t)*(1-smooth(17.55,17.78,t))*(1-smooth(0,.34,Math.abs(turn)))
    camera.position.x+=.24*dx*aisle
    camera.position.y+=.12*dy*aisle
    // Move the eye parallel to the painting. Off-axis projection keeps its frame steady.
    let shiftX=0,shiftY=0
    for(let i=0;i<3;i++){
      const {start,side}=Journey.rooms[i]
      const hold=smooth(start-.4,start,t)*(1.-smooth(start+.84,start+1.24,t))
      if(!hold)continue
      shiftX=dx*.29*hold
      shiftY=dy*.15*hold
      camera.position.z-=side*shiftX
      camera.position.y+=shiftY
    }
    const studio=galleries[3],timeInStudy=Journey.studyTime(t)
    const reading=smooth(15.64,15.9,timeInStudy)
    if(studio && timeInStudy>14.8){
      const approach=smooth(14.8,15.18,timeInStudy)
      const mixLook=.25+.75*smooth(15.14,15.45,timeInStudy)
      const book=studio.fly(timeInStudy)
      const {distance}=Journey.desk
      const forward=5.2-x-book.z
      camera.position.z+=studio.offset*reading
      camera.rotation.y+=Math.atan2(-book.x,forward)*approach*mixLook
      camera.rotation.x=Math.atan2(book.y-y,Math.hypot(forward,book.x))*approach
      camera.fov=T.MathUtils.lerp(camera.fov,2*Math.atan(studio.span/(2*distance))*180/Math.PI,reading)
    }
    camera.updateProjectionMatrix()
    const offset=(741-crop)/fit*2-1
    camera.projectionMatrix.elements[8]=-sway*22/(fit*aspect)
    camera.projectionMatrix.elements[9]=T.MathUtils.lerp(offset,.25,enter)-Math.tan(tilt)*camera.projectionMatrix.elements[5]+rise*22/fit-.135*interior-.036*apse-.115*smooth(14.8,15.1,timeInStudy)
    const depth=17.8-Math.abs(x)
    camera.projectionMatrix.elements[8]-=shiftX*camera.projectionMatrix.elements[0]/depth
    camera.projectionMatrix.elements[9]-=shiftY*camera.projectionMatrix.elements[5]/depth
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
    if(t<.8){
      anchor.set(0,1.2+270*54/900,0).project(camera)
      const zoom=camera.projectionMatrix.elements[5]*fit/1550*50/z
      const scale=aspect<.95 ? 1+.14*Math.tanh((zoom-1)/.14) : zoom
      inscription.style.transform='translate3d('+anchor.x*50+'vw,'+(-anchor.y*50)+'vh,0) scale('+scale+')'
    }
    time.value=seconds
    Journey.rooms.forEach(({start,side,z:roomZ},i)=>{
      if(Math.abs(t-start-.42)<1.9){
        if(i===3||t>=start-.47&&t<=start+1.31)galleries[i].project(camera,t,dx,dy)
        const power=smooth(start-.46,start,t)*(1-smooth(start+.84,start+1.30,t))
        projector.value.set(-side*16.1,roomZ,i===0||i===3?0:1,power*.23)
      }
    })
    moveDoors(t,z,x,camera)
    ground.visible=t>1.3
    render(scene,reading)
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
