// One contour owns the cut in the stone, the stepped reveal and its inset panel.
window.buildWindows=function(maps,bump){
  const T=THREE,vec=(x,y)=>new T.Vector2(x,y)
  const outer=[vec(-5.2,2.65),vec(5.2,2.65),vec(5.2,14.2),vec(-5.2,14.2)]
  const xyz=[],uv=[],detail=[],tri=[],holes=[]
  function vertex(p,z,kind=0,shade=1){
    xyz.push(p.x,p.y,z)
    uv.push(.5+p.x/10.4,p.y/14.2)
    detail.push(z,kind,shade)
  }
  function face(outline,cuts,z,kind,shade){
    const start=xyz.length/3
    const indices=T.ShapeUtils.triangulateShape(outline,cuts)
    for(const contour of [outline,...cuts])for(const p of contour)vertex(p,z,kind,shade)
    for(const f of indices)tri.push(start+f[0],start+f[1],start+f[2])
  }
  function opening(path,kind){
    const depth=kind ? .055 : -.33
    const profile=[[0,.18,.43],[.028,.226,.84],[.048,.24,1.24],[.067,.204,.75],
      [.089,.18,.43],[.102,.17,1.08],[.127,depth+.03,.46],[.145,depth,.32]]
    let contour
    for(const [inset,z,shade] of profile){
      contour=path(inset)
      if(!inset)holes.push(contour)
      const k=xyz.length/3,n=contour.length
      for(let i=0;i<n;i++){
        vertex(contour[i],z,0,shade)
        const a=k+i,b=k+(i+1)%n
        if(inset)tri.push(a-n,b-n,b,a-n,b,a)
      }
    }
    face(contour,[],depth,kind,kind?1:.75)
  }
  const arch=(x,y,r,spring,rise)=>d=>{
    const w=r-d
    const points=[vec(x-w,y+d),vec(x+w,y+d)]
    for(let i=0;i<=16;i++){
      const t=Math.abs(i-8)/8
      points.push(vec(x+Math.sign(8-i)*w*t*(2-t),spring+(1-t)*(rise-d)))
    }
    return points
  }
  for(const x of [-1.41,0,1.41])opening(arch(x,2.69,.699,8.47,1.23),1)
  for(const x of [-3.5,3.5])opening(arch(x,4.84,.79,9.24,1.84),0)
  opening(d=>Array.from({length:40},(_,i)=>{
    const a=i*Math.PI/20
    return vec((1.39-d)*Math.cos(a),11.32+(1.39-d)*Math.sin(a))
  }),2)
  face(outer,holes,.18,0,1)
  const bay=new T.BufferGeometry()
  bay.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  bay.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  bay.setAttribute('color',new T.Float32BufferAttribute(detail,3))
  bay.setIndex(tri)
  function glazing(tint=0xffffff){
    return new T.ShaderMaterial({
      side:T.DoubleSide,vertexColors:true,
      uniforms:{wall:{value:maps.limestone},glass:{value:maps.lancet},
        tint:{value:new T.Color(tint)}},
      vertexShader:`
        varying vec3 world,section;
        varying vec2 panel;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          world=p.xyz;section=color;
          panel=(uv-vec2(.5,0.))*vec2(10.4,14.2);
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        uniform sampler2D wall,glass;
        uniform vec3 tint;
        varying vec3 world,section;
        varying vec2 panel;
        ${bump}
        void main(){
          float x=abs(panel.x),y=panel.y,z=section.x;
          vec2 q=panel+z*vec2(.67,.87);
          // Keep the grain continuous across each bay without repeating identical blocks.
          q+=vec2(.127,.049)*(world.x+world.z);
          float grain=texture2D(wall,q*.72).g;
          float pits=texture2D(wall,q*2.41).r;
          float vein=texture2D(wall,q*.24).r;
          vec2 groutUV=(panel+vec2(.126*grain,.121*vein))/vec2(1.16,.536);
          groutUV.y+=.087*sin(groutUV.y*1.79)+.026*sin(panel.x*1.34);
          float row=floor(groutUV.y);
          groutUV.x=groutUV.x*(1.+.117*sin(row*2.15))+fract(row*.419);
          vec2 seam=abs(fract(groutUV)-.5);
          float joint=max(seam.x,.5-.55*(.5-seam.y));
          float cut=smoothstep(.473,.499+min(.05,fwidth(joint)),joint)*step(abs(z-.18),.001);
          float mortar=smoothstep(.487,.502+min(.045,fwidth(joint)),joint);
          vec3 n=normalize(cross(dFdx(world),dFdy(world)));
          n=reliefNormal(world,n,.071*vein+.053*grain+.018*pits-.023*cut);
          float sky=max(dot(n,normalize(vec3(-.43,.84,.32))),0.);
          float cell=fract(dot(floor(groutUV),vec2(.618,.392)));
          float stone=clamp(.85+5.*(vein-.16)+3.9*(grain-.16)+2.*(pits-.16),.19,1.85);
          float stain=texture2D(wall,q*vec2(.57,.104)).r;
          stone*=(.73+.5*cell)*clamp(.85+3.45*(stain-.15),.47,1.3);
          stone*=1.-.59*cut*mortar;
          float edge=1.-smoothstep(4.1,5.2,x);
          float pool=exp(-.79*abs(y-3.04)-1.7*abs(x-3.58));
          vec3 light=vec3(.032,.033,.039)*(.49+1.12*sky);
          light+=vec3(.013,.025,.044)*exp(-1.85*abs(x-2.14))*smoothstep(2.7,5.,y);
          light+=vec3(.128,.056,.017)*pool;
          light+=vec3(.092,.039,.011)*exp(-1.24*abs(x-4.93)-.94*abs(y-4.93));
          float sill=smoothstep(2.64,3.12,y)*(1.-.7*smoothstep(10.,14.,y));
          float shaft=abs(abs(x-3.5)-.79);
          float shade=(1.-.72*exp(-shaft*6.)*smoothstep(4.25,4.84,y))*(.22+.78*sill);
          light*=shade*(1.-.56*exp(-abs(y-4.74)*10.)*smoothstep(2.5,3.,x));
          light*=1.-.5*exp(-abs(x-2.22)*10.);
          light*=mix(vec3(.64,.73,.77),vec3(1.),smoothstep(.085,.18,stain));
          light+=vec3(.011,.013,.018)*smoothstep(.23,.36,pits);
          vec3 rgb=light*stone*section.z*(.34+.66*edge)*(.4+.60*smoothstep(-.35,.31,z))*(1.-.61*cut);
          if(section.y>.5){
            float u=panel.x-clamp(floor(panel.x/1.41+.5),-1.,1.)*1.41;
            vec2 st=vec2(.5+u/1.108,(y-2.835)/6.72);
            float rim=1.-smoothstep(.3,.51,abs(u));
            st.x=.5*(clamp(st.x,.003,.997)+1.-step(.7,x));
            vec3 pane=texture2D(glass,st).rgb;
            if(section.y>1.5){
              vec2 rose=vec2(panel.x,y-11.32);
              float a=atan(rose.y,rose.x+.00001)*1.909859;
              float r=length(rose)/1.245;
              float petal=length(vec2((fract(a)-.5)*2.18,(r-.57)*2.9));
              float lead=min(abs(petal-.92),min(abs(r-.17)*3.,abs(r-.915)*3.));
              float brass=1.-smoothstep(.015,.068,abs(r-.32-.047*cos(6.283*a)));
              pane=mix(vec3(.094,.21,.36),vec3(.58,.78,.86),1.-smoothstep(.22,.93,petal));
              pane=mix(pane,vec3(.81,.53,.21),max(brass,1.-smoothstep(.11,.14,r)));
              pane*=.72+.23*cos(84.*r+grain*21.)+.14*cos(24.*a);
              rim=smoothstep(.025,.105,lead)*smoothstep(.02,.07,abs(fract(a)-.5)+1.-smoothstep(.12,.18,r));
            }
            float cloud=clamp(.14+vein*2.7+grain*1.42,.34,1.38);
            float falloff=.39+.61*smoothstep(2.75,6.,y);
            rgb=pane*tint*vec3(.77,.88,1.)*(.10+.90*rim)*cloud*falloff;
          }
          gl_FragColor=vec4(mix(rgb,vec3(.009,.015,.026),smoothstep(11.,59.,distance(cameraPosition,world))),1.);
          #include <colorspace_fragment>
        }`
    })
  }
  return {bay,glazing}
}
