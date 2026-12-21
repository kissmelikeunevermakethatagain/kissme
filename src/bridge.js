/* Modelled parapets, stone posts and individual fire bowls along both sides.
   Build the repeated solids once and reuse their material across all posts. */
window.buildBridge=function(outside,maps,time,mesh,batch,steel,brass,bump){
  const T=THREE
  const side=T.DoubleSide
  // Use the same phase for a brazier and the masonry below it.
  const pulse=`
    float heatAt(float t,float id){
      return .94+.12*sin(t*7.1+id)+.085*sin(t*11.7-id*.61)+.08*sin(t*3.6+id*.4);
    }
  `
  const masonry=new T.ShaderMaterial({
    uniforms:{stone:{value:maps.bridge},time},
    side,vertexShader:`
      varying vec3 v;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        v=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 v;
      uniform sampler2D stone;
      ${bump}
      uniform float time;
      ${pulse}
      void main(){
        vec3 N=normalize(cross(dFdx(v),dFdy(v)));
        float deck=1.-step(.002,abs(v.y));
        vec2 uv=deck>.5 ? v.xz*.10 : (abs(N.x)>.65?v.zy:abs(N.z)>.65?v.xy:v.xz)*.25;
        vec3 tile=texture2D(stone,uv).rgb;
        if(deck>.5){
          vec3 view=normalize(cameraPosition-v);
          float height=clamp(sqrt(tile.r)-.19,-.15,.26);
          uv+=view.xz*height*.006/max(.28,abs(view.y));
          tile=texture2D(stone,uv).rgb;
        }
        N=reliefNormal(v,N,.105*sqrt(tile.r));
        float layer=abs(v.x);
        float lamp=abs(mod(48.5-v.z+3.325,6.65)-3.325);
        float nearest=48.5-6.65*floor((48.5-v.z)/6.65+.5);
        vec3 glow=vec3(1.,.36,.088)*heatAt(time,nearest+sign(v.x)*3.18);
        float d=distance(v,cameraPosition);
        vec3 color=vec3(.008,.015,.022)+tile*vec3(.68,.75,.9);
        if(deck>.5){
          // Diffuse spill falls away from each actual bowl, even as the camera moves.
          vec3 delta=vec3(sign(v.x)*3.18-v.x,2.03,nearest-v.z);
          float distance2=dot(delta,delta);
          float incidence=max(0.,dot(N,delta)*inversesqrt(distance2));
          color*=.82+.32*max(0.,N.y);
          color+=glow*tile*(.17+.83*incidence)*7.4/distance2;
          float grout=1.-smoothstep(.007,.042,tile.r);
          color*=1.-.31*grout;
          color*=1.-.22*exp(-abs(layer-2.94)*9.);
          float shadow=exp(-1.8*length(vec2(layer-3.18,lamp)));
          color*=(1.-smoothstep(2.35,3.21,layer)*.58)*(1.-.73*shadow);
          color*=.88+.27*max(0.,dot(N,normalize(vec3(sign(v.x),.5,.13))));
        }else{
          float warm=max(0.,1.75-distance(vec2(lamp,v.y),vec2(0.,1.85)));
          float ledge=abs(v.y-1.32);
          float contact=length(vec2(layer-3.18,lamp));
          color*=.56+1.12*max(0.,dot(N,normalize(vec3(.4,1.,.4))));
          float joint=abs(fract((v.z+.16)/1.35)-.5);
          color*=.61+.39*smoothstep(.002,.014+fwidth(joint),joint);
          color*=1.-.41*exp(-abs(v.y-1.035)*24.);
          float moss=smoothstep(.012,.065,tile.g)*(1.-smoothstep(.04,.63,v.y));
          color=mix(color,color*vec3(.54,.86,.44),moss*.67);
          color+=glow*warm*(tile.r*1.54+.009)*(.35+.65*max(0.,N.y));
          color*=1.-.64*exp(-ledge*31.)*(1.-smoothstep(.31,.56,contact));
          color*=1.-.72*(1.-smoothstep(.18,.36,contact))*smoothstep(1.42,1.49,v.y);
          float soot=1.-smoothstep(.03,.32,lamp+abs(v.y-1.51));
          color*=1.-.64*soot;
          color+=tile*vec3(.085,.11,.15)*max(0.,N.y);
        }
        gl_FragColor=vec4(mix(color,vec3(.022,.032,.043),smoothstep(16.,62.,d)*.6),1.);
        #include <colorspace_fragment>
      }`
  })
  const wall=new T.Group()
  outside.add(wall)
  const deck=mesh(wall,new T.PlaneGeometry(6.7,57),masonry,0,0,28.5)
  deck.rotation.x=-Math.PI/2
  // A small, repeatable velocity field. Linear filtering interpolates the flow
  // between cells and mipmaps suppress shimmer on the distant bowls.
  const cells=new Uint8Array(64*64*4)
  let state=913
  for(let j=0;j<cells.length;j++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    cells[j]=state>>>24
  }
  const flow=new T.DataTexture(cells,64,64)
  flow.wrapS=flow.wrapT=T.RepeatWrapping
  flow.magFilter=T.LinearFilter
  flow.minFilter=T.LinearMipmapLinearFilter
  flow.generateMipmaps=true
  flow.needsUpdate=true
  const fire=new T.ShaderMaterial({
    uniforms:{time,flow:{value:flow}},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      varying vec2 q;
      varying vec3 phase;
      ${pulse}
      void main(){
        vec3 centre=instanceMatrix[3].xyz;
        float id=centre.z+centre.x;
        phase=vec3(id*.317,heatAt(time,id),.12+.14*sin(time*1.94+id));
        q=position.xy+vec2(0.,.325);
        vec4 eye=viewMatrix*vec4(centre,1.);
        eye.xy+=position.xy+vec2(0.,.17);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float time;
      uniform sampler2D flow;
      varying vec2 q;
      varying vec3 phase;
      void main(){
        float y=max(0.,q.y);
        float x=q.x-phase.z*y*y;
        vec2 origin=vec2(phase.x,phase.x*.41);
        vec2 uv=vec2(x,y-time*.82);
        vec2 drift=texture2D(flow,origin+uv*vec2(.071,.055)).rg-.5;
        x+=drift.x*(.063+.39*y);
        vec2 eddy=texture2D(flow,origin+vec2(x,y-time*1.12)*vec2(.195,.108)+.011*drift).ba-.5;
        float wisp=texture2D(flow,origin+vec2(x,y-time*1.37)*vec2(.43,.21)+.015*eddy).g-.5;
        float h=y/(.54*phase.y);
        float heat=1.-h-abs(x+.083*eddy.x)/.205;
        heat+=(.34*drift.y+.62*eddy.y+.38*wisp)*(.48+min(h,.68));
        float split=abs(x-.109*sign(eddy.y)-.046*wisp);
        float tongue=.7-y*1.38-split*9.+.58*eddy.x+.26*wisp;
        heat=max(heat,tongue);
        float aa=clamp(fwidth(heat)*.44,.027,.16);
        float base=smoothstep(-.025,.036,q.y);
        float flame=smoothstep(-.095-aa,.112+aa,heat)*base*(1.-smoothstep(.57,.78,y));
        vec3 hot=mix(vec3(.91,.043,.002),vec3(1.,.38,.028),smoothstep(-.08,.27,heat));
        hot=mix(hot,vec3(1.68,1.12,.56),smoothstep(.18,.73,heat));
        vec2 radial=q-vec2(.02,.17);
        float halo=max(0.,exp(-dot(radial,radial)*8.)-.028)*phase.y;
        float coals=(1.-smoothstep(.12,.23,abs(q.x)))*exp(-abs(q.y)*38.);
        float sparks=0.;
        for(int i=0;i<5;i++){
          float k=float(i);
          float age=fract(time*(.71+k*.077)+phase.x+k*.31);
          vec2 delta=q-vec2(.137*sin(phase.x+k*11.+age*3.)+.16*age*age,.1+.86*age);
          delta.y*=.49;
          sparks+=max(0.,1.-dot(delta,delta)*10900.)*(1.-age);
        }
        float alpha=clamp(flame+halo*.205+coals*.84+sparks,0.,1.)*smoothstep(-.31,-.09,q.y);
        vec3 color=mix(vec3(.93,.142,.012),hot,flame);
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`
  })
  const flames=new T.InstancedMesh(new T.PlaneGeometry(1.38,1.34),fire,16)
  // Draw the fires before the foreground mist.
  flames.renderOrder=1
  outside.add(flames)
  // A continuous stone profile with clipped corners, shared along the bridge.
  const profile=[[.338,0],[.348,.022],[.348,.224],[.335,.263],[.304,.302],
    [.3,1.195],[.339,1.224],[.344,1.28],[.375,1.322],[.38,1.374],
    [.365,1.401],[.32,1.43],[.32,1.477],[.301,1.497],[0,1.497]]
  const post=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),8)
  const corners=[[1,.86],[1,-.86],[.86,-1],[-.86,-1],[-1,-.86],[-1,.86],[-.86,1],[.86,1]]
  const pos=post.attributes.position
  for(let i=0;i<pos.count;i++){
    const [r,y]=profile[i%profile.length]
    const [x,z]=corners[Math.floor(i/profile.length)%8]
    pos.setXYZ(i,x*r,y,z*r)
  }
  const bowl=new T.LatheGeometry([[.262,1.497],[.27,1.51],[.253,1.536],
    [.146,1.57],[.101,1.607],[.108,1.639],[.165,1.672],[.215,1.728],
    [.243,1.788],[.248,1.822],[.232,1.839],[.207,1.827],[.174,1.794],[0,1.794]
  ].map(([r,y])=>new T.Vector2(r,y)),20)
  const finShape=new T.CylinderGeometry(.019,.013,.204,6,1,true)
  const pointShape=new T.ConeGeometry(.029,.117,6)
  const emberShape=new T.IcosahedronGeometry(.067)
  const shaft=new T.CylinderGeometry(.113,.12,.7,6,1,true)
  const collar=new T.CylinderGeometry(.16,.11,.09,6,1,true)
  const arch=new T.TubeGeometry(new T.QuadraticBezierCurve3(
    new T.Vector3(0,.6,0),new T.Vector3(0,.83,.09),new T.Vector3(0,.92,.3375)),4,.075,5,false)
  const bands=[[1.538,.235],[1.619,.11],[1.793,.244]].map(([y,r])=>
    [y,new T.TorusGeometry(r,.011,4,16)])
  for(const s of [-1,1]){
    const x=3.18*s
    for(const [w,h,y] of [[.36,.26,.13],[.4,.05,.275],[.36,.11,.99],[.45,.06,1.08],[.39,.06,1.13]]){
      mesh(wall,new T.BoxGeometry(w,h,57),masonry,x,y,28.5)
    }
    for(let i=0;i<80;i++){
      const z=54*.0125*i
      mesh(wall,shaft,masonry,x,.62,z)
      mesh(wall,collar,masonry,x,.69,z)
      mesh(wall,arch,masonry,x,0,z)
      mesh(wall,arch,masonry,x,0,z,Math.PI)
    }
    for(let j=0;j<8;j++){
      const z=48.5-6.65*j
      mesh(wall,post,masonry,x,0,z)
      mesh(wall,bowl,steel,x,0,z)
      for(const [y,band] of bands)mesh(wall,band,brass,x,y,z).rotation.x=Math.PI/2
      for(let k=0;k<8;k++){
        const angle=k*Math.PI/4
        const fin=mesh(wall,finShape,brass,x+.183*Math.cos(angle),1.709,z+.183*Math.sin(angle))
        fin.rotation.z=-.759;fin.rotateOnWorldAxis(new T.Vector3(0,1,0),-angle)
        mesh(wall,pointShape,steel,x+.23*Math.cos(angle),1.87,z+.23*Math.sin(angle))
      }
      for(let i=0;i<7;i++){
        const a=i*2.4
        const coal=mesh(wall,emberShape,steel,x+.11*Math.sin(a),1.835,z+.11*Math.cos(a))
        coal.scale.set(1,.54+.19*Math.sin(a+z),.77);coal.rotation.y=a+z
      }
      flames.setMatrixAt((7-j)*2+(s+1)/2,new T.Matrix4().makeTranslation(x,1.99,z))
    }
  }
  batch(wall,3.325)
  return z=>{
    flames.count=2*Math.max(0,Math.min(8,Math.ceil((z+1-1.95)/6.65)))
  }
}
