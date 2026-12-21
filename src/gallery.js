// Each room has a freestanding carved reredos. The print, stepped molding,
// backing and stone base share a world transform and the doorway depth test.
window.buildGallery=function(parent,maps,time,index,surface,bronze,batch,bump){
  const T=THREE
  const link=document.querySelectorAll('.projection')[index]
  const panel=new T.Group()
  parent.add(panel)
  const stone=surface("ROCK",0x655c56)
  const backing=surface("TIMBER",0x522c1e)
  function block(w,h,d,y,z,material){
    const part=new T.Mesh(new T.BoxGeometry(w,h,d),material)
    part.position.set(0,y,z)
    panel.add(part)
    return part
  }
  const h=7/12
  // Recessed stone panels between narrow uprights, with a stepped foot.
  const base=block(1.04,1,.092,0,-.069,stone)
  const foot=block(1.14,.038,.166,0,-.05,stone)
  const ledge=block(1.1,.015,.128,0,-.052,bronze)
  const supports=new T.Group()
  panel.add(supports)
  for(const x of [-.51,-.485,.485,.51]){
    const shaft=new T.Mesh(new T.CylinderGeometry(.009,.013,1,12),bronze)
    shaft.position.set(x,0,-.009)
    supports.add(shaft)
  }
  batch(supports)
  const trim=new T.Group()
  panel.add(trim)
  for(const [w,r,y,z,m] of [[1.12,.013,-.05,-.008,backing],[1.1,.004,-.064,.001,bronze],[1.13,.005,-.042,.007,bronze]]){
    const moulding=new T.Mesh(new T.CylinderGeometry(r,r,w,10),m)
    moulding.rotation.z=Math.PI/2
    moulding.position.set(0,-h/2+y,z)
    trim.add(moulding)
  }
  for(let j=-24;j<=24;j++){
    const bead=new T.Mesh(new T.OctahedronGeometry(.0047),bronze)
    bead.position.set(j*.022,-h/2-.053,.004)
    trim.add(bead)
  }
  // Stone settings echo the colour of the fabric in each chamber.
  const enamel=surface('BRASS',[0xa72f23,0x428295,0x695399][index])
  for(const side of [-1,1]){
    for(const y of [-1,1]){
      const x=side*.505,cy=y*(h/2+.013)
      const setting=new T.Mesh(new T.TorusGeometry(.019,.003,5,18),bronze)
      setting.position.set(x,cy,.035);trim.add(setting)
      const gem=new T.Mesh(new T.OctahedronGeometry(.016),enamel)
      gem.position.set(x,cy,.037);gem.scale.y=1.25;trim.add(gem)
    }
    for(let j=0;j<5;j++){
      const stud=new T.Mesh(new T.OctahedronGeometry(.006),bronze)
      stud.position.set(side*.505,(j-2)*.114,.033);trim.add(stud)
    }
  }
  batch(trim)
  block(1.066,h+.072,.072,0,-.043,backing)
  block(1.039,h+.039,.035,0,-.019,bronze)
  const paint=new T.ShaderMaterial({
    uniforms:{
      image:{value:maps[['evil-wig','buh','chopa'][index]]},
      cursor:{value:new T.Vector2()},time, sky:{value:new T.Color().setRGB(...[[.96,.76,.54],[.69,.86,.95],[.78,.75,1.]][index])}, focus:{value:0}
    },
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D image;
      uniform float time, focus;
      uniform vec3 sky;
      uniform vec2 cursor;
      varying vec2 p;
      void main(){
        vec3 ink=texture2D(image,p).rgb;
        float value=dot(ink,vec3(.2126,.7152,.0722));
        ink=mix(ink,vec3(value),.19-.14*focus);
        // Pigment over fine linen, lit by the high window and two candles.
        vec2 threads=p*vec2(840.,490.);
        float grain=fract(sin(dot(floor(threads),vec2(12.9898,78.233)))*43758.54);
        float weave=1.+(grain-.5)*.073*(1.-smoothstep(.9,2.7,length(fwidth(threads))));
        vec2 edge=min(p,1.-p)*vec2(1.,.5833);
        float border=min(edge.x,edge.y);
        float shade=mix(.23,1.,smoothstep(.0,.036,border));
        vec2 q=p-.5;
        float vignette=1.-dot(q,q)*(1.15-focus*.55);
        shade*=.76+.24*smoothstep(.004,.054,1.-p.y);
        shade+=.11*(1.-smoothstep(.001,.005,abs(border-.012)));
        vec3 skylight=mix(sky,vec3(1.),focus*.39);
        float flame=1.+.045*sin(time*5.3)+.024*sin(time*8.);
        float corners=exp(-length(vec2(edge.x,p.y*.62))*5.);
        float ray=1.-smoothstep(.05,.33,abs(q.x-q.y*.48+.22));
        vec3 light=skylight*(.59+.25*p.y+.085*ray)+vec3(1.,.46,.14)*corners*flame;
        float oil=pow(max(0.,1.-abs(q.x-.37*q.y+.16-cursor.x*.31+cursor.y*.09)*3.),4.);
        float fleck=smoothstep(.18,.53,value)*(grain-.5);
        vec3 color=(ink+.009)*light*weave*shade*vignette;
        color+=skylight*oil*(.008+.006*fleck)*shade*(1.-.57*focus);
        color+=vec3(.048,.018,.004)*corners*flame;
        gl_FragColor=vec4(color*(1.+focus*.18),1.);
        #include <colorspace_fragment>
      }`
  })
  const picture=new T.Mesh(new T.PlaneGeometry(1,h),paint)
  panel.add(picture)
  const surround=new T.Mesh(new T.PlaneGeometry(1,1,36,36),new T.ShaderMaterial({
    uniforms:{frame:{value:maps.frame}},transparent:true,depthWrite:true,
    vertexShader:`
      uniform sampler2D frame;
      varying vec2 st;
      varying vec3 point;
      void main(){
        st=uv;
        vec4 carving=texture2D(frame,uv);
        float depth=.014*carving.a*sqrt(carving.r);
        vec4 p=modelViewMatrix*vec4(position+vec3(0.,0.,depth),1.);
        point=p.xyz;gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D frame;
      varying vec2 st;
      varying vec3 point;
      ${bump}
      void main(){
        vec4 pigment=texture2D(frame,st);
        vec3 n=normalize(cross(dFdx(point),dFdy(point)));
        n=reliefNormal(point,n,.029*sqrt(pigment.r));
        if(pigment.a<.12)discard;
        vec3 lamp=normalize(vec3(sign(.5-st.x)*.74,-.5,.75));
        float sheen=pow(max(dot(n,normalize(lamp-normalize(point))),0.),13.);
        vec3 gilding=pigment.rgb*vec3(.54,.405,.275)*(.87+.27*max(dot(n,lamp),0.));
        gilding+=vec3(.074,.043,.012)*sheen*smoothstep(.036,.25,pigment.r);
        float brass=smoothstep(.05,.35,pigment.r);
        float recess=smoothstep(.02,.31,pigment.r);
        gilding*=.72+.31*recess;
        gilding+=vec3(.033,.047,.062)*brass*max(0.,n.y)*smoothstep(.43,.94,st.y);
        gilding+=vec3(.068,.032,.009)*brass*(1.-smoothstep(.0,.35,st.y));
        gl_FragColor=vec4(gilding,pigment.a);
        #include <colorspace_fragment>
      }`
  }))
  panel.add(surround)
  // The aperture and carved margins have different proportions. Keep the
  // outer edges narrow without cropping the crown or distorting the print.
  const {position,uv}=surround.geometry.attributes
  function piece(t,points){
    const j=Math.min(2,Math.floor(t))
    return T.MathUtils.lerp(points[j],points[j+1],t-j)
  }
  for(let i=0;i<position.count;i++){
    const c=(i%37)/12,r=Math.floor(i/37)/12
    const edge=Math.min(c,r,3-c,3-r,1)
    const relief=.026*Math.sin(Math.PI*edge)+.006*Math.sin(5*Math.PI*edge)
    position.setXYZ(i,piece(c,[-.583,-.49,.49,.583]),piece(r,[h/2+.151,h/2-.006,-h/2+.006,-h/2-.105]),.009+relief)
    uv.setXY(i,piece(c,[0,144/1536,1392/1536,1]),1-piece(r,[0,300/1024,831/1024,1]))
  }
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
    supports.scale.y=base.scale.y
    supports.position.y=base.position.y
    foot.position.y=.019-y/width
    ledge.position.y=.045-y/width
  }
  function project(camera,t,dx,dy){
    paint.uniforms.cursor.value.set(dx,dy)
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
