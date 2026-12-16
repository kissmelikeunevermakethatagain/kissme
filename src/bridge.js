/* Modelled parapets, stone posts and individual fire bowls along both sides.
   Build the repeated solids once and reuse their material across all posts. */
window.buildBridge=function(outside,maps,time,mesh,batch){
  const T=THREE
  const side=T.DoubleSide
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
      uniform float time;
      void main(){
        vec3 N=normalize(cross(dFdx(v),dFdy(v)));
        float deck=1.-step(.002,abs(v.y));
        vec2 uv=deck>.5 ? v.xz*.10 : (abs(N.x)>.65?v.zy:abs(N.z)>.65?v.xy:v.xz)*.25;
        vec3 tile=texture2D(stone,uv).rgb;
        float layer=abs(v.x);
        float lamp=abs(mod(48.5-v.z+3.325,6.65)-3.325);
        vec3 glow=vec3(1.,.43,.107);
        float d=distance(v,cameraPosition);
        vec3 color=vec3(.008,.015,.022)+tile*vec3(.68,.75,.9);
        if(deck>.5){
          // Fire breaks into short dashes across rough cobbles.
          float gloss=smoothstep(.011,.09,tile.r);
          float glint=texture2D(stone,v.xz*vec2(.31,.43)).r;
          float width=abs(layer-2.42+glint*3.);
          float stripe=exp(-width*3.1)*(.35+gloss*2.);
          float splinter=exp(-abs(layer+glint*.65-.11)*3.);
          float beam=stripe+splinter*(.24+.78*gloss);
          float shine=beam*(tile.r*3.1+.024+glint*1.38);
          color=color*1.17+glow*shine*(.58+.065*cos(v.z*.97+time*2.));
          color*=1.-smoothstep(2.35,3.21,layer)*.58;
        }else{
          float warm=max(0.,1.75-distance(vec2(lamp,v.y),vec2(0.,1.85)));
          color*=.56+1.12*max(0.,dot(N,normalize(vec3(.4,1.,.4))));
          color+=glow*warm*(tile.r*1.86+.018);
          color+=vec3(.04,.05,.07)*pow(1.-abs(dot(normalize(cameraPosition-v),N)),5.);
        }
        gl_FragColor=vec4(mix(color,vec3(.022,.032,.043),smoothstep(16.,62.,d)*.6),1.);
        #include <colorspace_fragment>
      }`
  })
  const steel=new T.MeshBasicMaterial({map:maps.gate,color:0x9b8069})
  const wall=new T.Group()
  outside.add(wall)
  const deck=mesh(wall,new T.PlaneGeometry(6.7,57,4,19),masonry,0,0,28.5)
  deck.rotation.x=-Math.PI/2
  const fire=new T.ShaderMaterial({
    uniforms:{time},side,forceSinglePass:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      varying float seed;
      void main(){
        p=uv;seed=modelMatrix[3].z+modelMatrix[3].x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying float seed;
      uniform float time;
      void main(){
        float t=time*5.7+seed*3.;
        vec2 q=(p-.5)*2.;
        float halo=pow(max(0.,1.-length(q)),4.);
        float y=q.y+.14;
        float x=q.x+y*(sin(t-y*17.)*.085+cos(y*33.-t*1.4)*.06);
        float h=.36+.065*sin(t*1.8)+.055*cos(t*2.3);
        float width=.11*(1.-smoothstep(.04,h,y))*(.91+.14*sin(y*80.-t*2.));
        float flame=(1.-smoothstep(width*.42,width+.007,abs(x)))*smoothstep(-.02,.04,y)*(1.-smoothstep(h*.7,h,y));
        vec3 col=vec3(1.,.22,.024)*halo*(.19+.04*sin(t*3.))
                +vec3(1.,.51,.067)*flame+vec3(1.,.79,.44)*flame*pow(max(0.,1.-y),4.);
        // Secondary tongues peel away from the core over the brazier.
        float fork=abs(x-.088*sin(y*11.+t*.5)-.09*y);
        col+=vec3(.72,.16,.022)*(1.-smoothstep(.0,.046,fork))
             *smoothstep(.10,.24,y)*(1.-smoothstep(h*.64,h*1.35,y));
        for(int i=0;i<5;i++){
          float n=float(i);
          float age=fract(t*(.088+n*.009)+n*.216);
          vec2 spark=vec2(.13*sin(seed+n*13.+age*3.)+.22*age*age,.08+.97*age);
          float d=length((q-spark)*vec2(1.,.5));
          col+=vec3(1.,.42,.066)*(1.-smoothstep(.002,.012,d))*(1.-age);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  const flames=[]
  for(const s of [-1,1]){
    const x=3.18*s
    for(const [w,h,y] of [[.36,.26,.13],[.4,.05,.275],[.36,.11,.99],[.45,.06,1.08],[.39,.06,1.13]]){
      mesh(wall,new T.BoxGeometry(w,h,57,1,1,19),masonry,x,y,28.5)
    }
    for(let i=0;i<80;i++){
      const z=54*.0125*i
      mesh(wall,new T.CylinderGeometry(.113,.12,.7,6),masonry,x,.62,z)
      mesh(wall,new T.CylinderGeometry(.16,.11,.09,6),masonry,x,.69,z)
      for(const sign of [-1,1]){
        const curve=new T.QuadraticBezierCurve3(
          new T.Vector3(x,.6,z),new T.Vector3(x,.83,z+sign*.09),
          new T.Vector3(x,.92,z+sign*.3375))
        mesh(wall,new T.TubeGeometry(curve,5,.075,6,false),masonry)
      }
    }
    for(let j=0;j<8;j++){
      const z=48.5-6.65*j
      mesh(wall,new T.BoxGeometry(.61,1.39,.61),masonry,x,.68,z)
      for(const [w,h,y] of [[.68,.17,.22],[.69,.13,1.28],[.77,.07,1.38],[.65,.08,1.46]]){
        mesh(wall,new T.BoxGeometry(w,h,w),masonry,x,y,z)
      }
      for(const [a,b,h,y] of [[.12,.28,.18,1.54],[.23,.11,.24,1.7],[.25,.25,.034,1.82]]){
        mesh(wall,new T.CylinderGeometry(a,b,h,10),steel,x,y,z)
      }
      for(let k=0;k<8;k++){
        const angle=k*Math.PI/4
        mesh(wall,new T.ConeGeometry(.035,.13,5),steel,x+.23*Math.cos(angle),1.87,z+.23*Math.sin(angle))
      }
      flames.push(mesh(outside,new T.PlaneGeometry(2.4,2.4),fire,x,1.99,z))
    }
  }
  batch(wall)
  return z=>{
    for(const flame of flames){
      const p=flame.position
      flame.visible=p.z<z+1
      flame.rotation.y=Math.atan2(-p.x,z-p.z)
    }
  }
}
