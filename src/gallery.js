// Each room has a freestanding carved reredos. The print, stepped molding,
// backing and stone base share a world transform and the doorway depth test.
window.buildGallery=function(parent,maps,time,index){
  const T=THREE
  const link=document.querySelectorAll('.projection')[index]
  const panel=new T.Group()
  parent.add(panel)
  const stone=new T.MeshBasicMaterial({map:maps.floor,color:0x72665c})
  const bronze=new T.MeshBasicMaterial({map:maps.gate,color:0xc89e69})
  const backing=new T.MeshBasicMaterial({map:maps.wall,color:0x5e5042})
  function block(w,h,d,y,z,material){
    const part=new T.Mesh(new T.BoxGeometry(w,h,d),material)
    part.position.set(0,y,z)
    panel.add(part)
    return part
  }
  const h=7/12
  // Recessed stone panels between narrow uprights, with a stepped foot.
  const datum=maps.wall.clone()
  datum.wrapS=T.RepeatWrapping
  datum.repeat.set(3,.59)
  datum.offset.y=.14
  datum.needsUpdate=true
  const dado=new T.MeshBasicMaterial({map:datum,color:0x524438})
  const base=block(1.04,1,.092,0,-.069,dado)
  const foot=block(1.14,.038,.166,0,-.05,stone)
  const ledge=block(1.1,.015,.128,0,-.052,bronze)
  const posts=[-.51,-.485,.485,.51].map(x=>{
    const shaft=block(.024,1,.115,0,-.052,bronze)
    shaft.position.x=x
    return shaft
  })
  block(1.12,.032,.124,-h/2-.05,-.047,bronze)
  block(1.066,h+.072,.072,0,-.043,backing)
  block(1.039,h+.039,.035,0,-.019,bronze)
  const paint=new T.ShaderMaterial({
    uniforms:{
      image:{value:maps[['evil-wig','buh','chopa'][index]]},
      time, warm:{value:index===0?1:0}, focus:{value:0}
    },
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D image;
      uniform float time, warm, focus;
      varying vec2 p;
      void main(){
        vec3 ink=texture2D(image,p).rgb;
        float value=dot(ink,vec3(.2126,.7152,.0722));
        ink=mix(ink,vec3(value),.19-.14*focus);
        // Pigment over fine linen, lit by the high window and two candles.
        vec2 threads=p*vec2(840.,490.);
        float grain=fract(sin(dot(floor(threads),vec2(12.9898,78.233)))*43758.54);
        float weave=1.+(grain-.5)*.065;
        vec2 edge=min(p,1.-p)*vec2(1.,.5833);
        float border=min(edge.x,edge.y);
        float shade=mix(.23,1.,smoothstep(.0,.036,border));
        vec2 q=p-.5;
        float vignette=1.-dot(q,q)*1.2;
        vec3 skylight=mix(vec3(.72,.80,.91),vec3(.94,.76,.55),warm);
        float flame=1.+.045*sin(time*5.3)+.024*sin(time*8.);
        float corners=exp(-length(vec2(edge.x,p.y*.62))*5.);
        vec3 light=skylight*(.58+.25*p.y)+vec3(1.,.46,.14)*corners*flame;
        vec3 color=(ink+.009)*light*weave*shade*vignette;
        color+=vec3(.048,.018,.004)*corners*flame;
        gl_FragColor=vec4(color*(1.+focus*.36),1.);
        #include <colorspace_fragment>
      }`
  })
  const picture=new T.Mesh(new T.PlaneGeometry(1,h),paint)
  panel.add(picture)
  const surround=new T.Mesh(new T.PlaneGeometry(1,1,3,3),new T.MeshBasicMaterial({
    map:maps.frame,transparent:true,alphaTest:.12,depthWrite:true,fog:false
  }))
  panel.add(surround)
  // The aperture and carved margins have different proportions. Keep the
  // outer edges narrow without cropping the crown or distorting the print.
  const {position,uv}=surround.geometry.attributes
  for(let i=0;i<16;i++){
    const c=i%4,r=Math.floor(i/4)
    position.setXYZ(i,[-.583,-.49,.49,.583][c],[h/2+.151,h/2-.006,-h/2+.006,-h/2-.105][r],.012)
    uv.setXY(i,[0,144/1536,1392/1536,1][c],1-[0,300/1024,831/1024,1][r])
  }
  surround.material.color.setHex(0xc0ab8d)
  const center=new T.Vector3()
  let width
  function resize(aspect){
    const fov=66+Math.max(0,1.25-aspect)*14
    const span=2*6.7*Math.tan(fov*Math.PI/360)
    width=Math.min(7.94,span*aspect*.805,span*(innerHeight<500?.55:innerHeight<680?.715:.823))
    const y=3.05+span*(aspect<.85?.09:.06)
    panel.position.set(0,y,-12.6)
    panel.scale.setScalar(width)
    base.scale.y=y/width-h/2
    base.position.y=-h/2-base.scale.y*.5
    for(const post of posts){
      post.scale.y=base.scale.y
      post.position.y=base.position.y
    }
    foot.position.y=.019-y/width
    ledge.position.y=.045-y/width
  }
  function project(camera){
    picture.getWorldPosition(center)
    center.project(camera)
    const distance=-panel.position.z-(Math.abs(camera.position.x)-5.2)
    const pixels=innerHeight*camera.projectionMatrix.elements[5]*width/(2*distance)
    const room=link.parentElement
    room.style.setProperty('--corner-x',((center.x+1)*innerWidth+pixels)/2+'px')
    room.style.setProperty('--corner-y',((1-center.y)*innerHeight-pixels*h)/2+'px')
    link.style.width=pixels+'px'
    link.style.left=(center.x+1)*50+'%'
    link.style.top=(1-center.y)*50+'%'
    paint.uniforms.focus.value=link.matches(':hover,:focus-visible')?1:0
  }
  return {resize,project}
}
