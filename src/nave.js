// One bay runs from z=0 to z=-W. All static carving is merged by material
// with the rest of the hall once, including the small lantern fittings.
window.buildNave=function({windowBay,halls,maps,mesh,place,light,W,rooms,door,vault,candles,bump}){
  const T=THREE, PI=Math.PI
  const finish=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{stone:{value:maps.limestone},carved:{value:maps.gate}},
    vertexShader:`
      varying vec3 p,carvingNormal;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        p=w.xyz;carvingNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      varying vec3 p,carvingNormal;
      uniform sampler2D stone, carved;
      ${bump}
      void main(){
        vec3 face=normalize(cross(dFdx(p),dFdy(p)));
        vec3 rounded=normalize(carvingNormal*mat3(viewMatrix));
        vec3 n=normalize(mix(face,rounded*sign(dot(face,rounded)),.68));
        vec3 a=abs(face);
        vec2 uv=a.y>.71?p.xz:vec2(p.x+p.z*.83,p.y);
        float grain=texture2D(stone,uv*.78).r;
        float pock=texture2D(stone,uv*.23).g;
        float grooves=texture2D(carved,fract(uv*vec2(.37,.29))).g;
        float fleck=clamp((grain-.164)*3.7,-.38,.49);
        float block=clamp((pock-.16)*3.,-.29,.45);
        float channel=abs(fract(uv.y*1.56+.018*fleck)-.5);
        float mortar=(1.-smoothstep(.001,.015+fwidth(channel),channel))*(1.-a.y);
        #ifdef METAL
          float oxide=1.-smoothstep(.087,.253,pock*.65+grain*.35);
          vec3 base=mix(vec3(.32,.175,.064),vec3(.044,.046,.039),oxide);
          n=reliefNormal(p,n,.003*pock+.0016*grain);
        #else
          // Limestone scatters light diffusely. Recesses lose skylight first.
          vec3 base=mix(vec3(.087,.092,.105),vec3(.22,.202,.169),.43+block);
          base*=clamp(.87+fleck+.53*block+.43*grooves,.29,1.48);
          base*=1.-.53*mortar;
          base*=mix(vec3(.46,.51,.52),vec3(1.),smoothstep(.03,1.21,p.y+.48*grain));
          n=reliefNormal(p,n,.033*pock+.016*grain+.006*grooves-.008*mortar);
        #endif
        float z=mod(p.z+5.2,10.4)-5.2;
        float inset=length(vec2(abs(p.x)-4.94,z));
        base*=.39+.61*smoothstep(.44,.67,inset);
        vec3 lamp=vec3(sign(p.x)*3.38- p.x,4.93-p.y,-z);
        float d=length(lamp);
        vec3 l=lamp/max(.01,d);
        float window=exp(-pow(abs(abs(z)-5.2)*.51,2.));
        vec3 sky=normalize(vec3(-sign(p.x)*.57,.89,.21));
        float diffuse=max(0.,dot(n,sky));
        float bounce=.091+.13*max(0.,n.y);
        float crown=smoothstep(5.,10.,p.y);
        float daylight=bounce+diffuse*(.34+.74*window+.35*crown);
        float shaft=1.-smoothstep(.65,.92,inset);
        float recess=exp(-abs(p.y-.47)*21.)+exp(-abs(p.y-6.79)*13.);
        daylight*=1.-.53*shaft*recess;
        float warm=(.065+max(0.,dot(n,l)))*2.23/(.87+d*d);
        float candle=exp(-abs(p.y-.48)*1.52-abs(z+.92)*.76);
        vec3 col=base*(vec3(.39,.48,.61)*daylight+vec3(1.,.46,.176)*(warm+candle*.9));
        #ifdef METAL
          vec3 eye=normalize(cameraPosition-p);
          float reflected=max(0.,dot(n,normalize(l+eye)));
          float rough=mix(38.,8.,oxide);
          col+=base*vec3(1.,.71,.38)*pow(reflected,rough)*1.24/(1.+d);
          col+=base*vec3(.32,.42,.64)*pow(max(0.,dot(n,normalize(sky+eye))),rough*.59)*window;
        #endif
        col*=.38+.62*smoothstep(.01,.59,p.y);
        col*=1.-.48*shaft*recess;
        gl_FragColor=vec4(mix(col,vec3(.009,.015,.026),smoothstep(13.,64.,distance(cameraPosition,p))),1.);
        #include <colorspace_fragment>
      }`
  })
  finish.userData.surface='ROCK'
  const gold=finish.clone()
  gold.uniforms.stone.value=maps.limestone
  gold.uniforms.carved.value=maps.gate
  gold.defines={METAL:1}
  const ember=new T.ShaderMaterial({
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 st;
      void main(){
        float haze=sin(st.x*110.+sin(st.y*21.))*sin(st.y*76.+st.x*13.);
        float fade=exp(-11.*(st.y-.44)*(st.y-.44));
        float seam=abs(fract(st.x*8.+.5)-.5);
        vec3 gold=mix(vec3(.24,.048,.006),vec3(1.,.57,.16),fade);
        gold*=.91+.052*haze+.065*cos(50.265*st.x);
        gold+=vec3(.41,.28,.098)*exp(-abs(st.y-.44)*9.);
        gold*=.52+.48*smoothstep(.015,.12,min(st.y,1.-st.y));
        gl_FragColor=vec4(gold*(1.-.35*smoothstep(.31,.49,seam)),1.);
        #include <colorspace_fragment>
      }
    `
  })

  // Reuse identical profiles until the static batches have been built.
  const profiles=new Map()
  function cylinder(g,x,y,z,r,b,h,m=finish,n=12,open=false){
    const key=[r,b,h,n,open].join('/')
    if(!profiles.has(key))profiles.set(key,new T.CylinderGeometry(r,b,h,n,1,open))
    return mesh(g,profiles.get(key),m,x,y,z)
  }
  const line=(g,points,r,m=finish)=>{
    const path=new T.QuadraticBezierCurve3(...points.map(v=>new T.Vector3(...v)))
    mesh(g,new T.TubeGeometry(path,r<.02?4:11,r,6,false),m)
  }
  // Profiles run from the foot to the neck. Only exposed surfaces need triangles.
  const turned=(points,embedded=false)=>new T.LatheGeometry(
    points.map(([r,y])=>new T.Vector2(r,y)),12,embedded?-.58:0,embedded?PI+1.16:2*PI)
  const foot=turned([[.82,0],[.862,.045],[.86,.295],[.841,.343],[.789,.37],
    [.768,.418],[.747,.488],[.74,.558],[.75,.591],[.738,.62],[.668,.695],
    [.658,.747],[.695,.785],[.678,.837],[.54,.866]],true)
  const head=turned([[.528,6.67],[.686,6.733],[.69,6.78],[.648,6.83],
    [.691,6.97],[.75,7.108],[.82,7.248],[.854,7.36],[.915,7.398],
    [.936,7.49],[.918,7.559],[.869,7.66],[.39,7.69]],true)
  const shade=turned([[.334,.426],[.358,.478],[.396,.513],[.397,.554],
    [.319,.589],[.225,.64],[.142,.74],[.091,.856],[.046,.918]])
  const base=turned([[0,-1.06],[.044,-.936],[.043,-.916],[.116,-.84],
    [.158,-.76],[.203,-.711],[.234,-.66],[.33,-.606],[.361,-.532],[.338,-.47]])
  function pier(g){
    cylinder(g,0,3.9,0,.44,.51,7.8,finish,12,true)
    for(let k=0;k<12;k++){
      if(k>=5 && k<=7)continue // Buried in the wall behind the pier.
      const a=PI*k/6,r=k%2?.085:.145
      const x=.49*Math.cos(a),z=.49*Math.sin(a)
      cylinder(g,x,3.88,z,r,r+.016,6.6,finish,8,true)
      cylinder(g,x,6.99,z,r*1.48,r,.36,gold,8,true)
      cylinder(g,x,.85,z,r,r*1.45,.19,finish,8,true)
    }
    mesh(g,foot,finish)
    mesh(g,head,finish)
    for(const [y,r,h,m] of [[.53,.761,.068,gold],[1.08,.64,.05,gold],
      [2.42,.65,.08,finish],[2.49,.64,.035,gold],[6.66,.66,.065,gold],
      [7.32,.87,.12,gold]])cylinder(g,0,y,0,r,r,h,m,16,true)
  }
  function lantern(g){
    // A forged bracket and a hanging, twelve-sided cage with a pierced crown.
    const bracket=mesh(g,new T.BoxGeometry(1.57,.074,.096),gold,.76,6.51,0)
    bracket.rotation.z=.04
    line(g,[[0,5.63,0],[.54,6.46,0],[1.45,6.53,0]],.046,gold)
    for(let i=0;i<6;i++){
      const link=mesh(g,new T.TorusGeometry(.058,.014,4,8),gold,1.56,6.52-i*.105,0)
      link.scale.y=1.36
      link.rotation.y=i%2?PI/2:0
    }
    const body=place(g,new T.Group(),1.56,4.93,0)
    mesh(body,shade,finish)
    mesh(body,base,gold)
    cylinder(body,0,.96,0,.044,.11,.21,gold,8)
    cylinder(body,0,0,0,.247,.225,.89,ember,12)
    for(const [y,r,h] of [[.53,.408,.045],[-.47,.35,.075],[-.68,.25,.06],
      [.42,.345,.04],[-.4,.345,.04],[-.23,.316,.03]]){
      cylinder(body,0,y,0,r,r,h,gold,12,true)
    }
    for(let k=0;k<8;k++){
      const a=PI*k/4,x=.31*Math.cos(a),z=.31*Math.sin(a)
      cylinder(body,x,0,z,.028,.022,1,gold,6,true)
      cylinder(body,x,.62,z,.005,.063,.33,gold,6)
      for(const dir of [-1,1]){
        const end=a+dir*PI/8
        line(body,[[x,.1,z],[x,.28,z],[.33*Math.cos(end),.39,.33*Math.sin(end)]],.018,gold)
      }
    }
    light(body,0,0,0,3.85,.72)
    light(body,0,0,0,1.65,1.5)
  }
  // Inner archivolt at the threshold of the throne room.
  for(const sign of [-1,1]){
    for(const [offset,r,m] of [[0,.28,finish],[.24,.105,gold],[.4,.14,finish]]){
      line(halls,[[sign*4.85,7.14,-9*W+offset],[sign*4.08,10.6,-9*W+offset],[0,12.53,-9*W+offset]],r,m)
    }
  }
  // Each side window casts a fan of light onto the opposite edge of the runner.
  // Vary the axial position across the fan to keep the shafts in depth on a turn.
  const beams=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 st;
      varying vec3 view;
      void main(){
        st=uv;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        view=eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 st;
      varying vec3 view;
      void main(){
        float d=length(view);
        float u=st.x,v=st.y;
        float fade=smoothstep(.95,4.2,d)*(1.-smoothstep(17.,43.,d));
        float feather=smoothstep(.0,.27,min(u,1.-u))*smoothstep(.0,.28,v)*(1.-smoothstep(.77,1.,v));
        float panes=.59+.28*smoothstep(.01,.89,abs(sin(u*12.57+.2)));
        float lead=.83+.17*smoothstep(.04,.48,abs(sin(u*36.)));
        vec3 blue=mix(vec3(.36,.44,.56),vec3(.52,.63,.76),smoothstep(.23,.8,u));
        gl_FragColor=vec4(blue,fade*feather*panes*lead*(.039+.14*v));
      }`
  })
  for(let i=0;i<9;i++){
    const z=-(i+.5)*W
    vault(halls,z)
    cylinder(halls,0,13.23,z,.43,.23,.43,gold)
    for(const s of [-1,1]){
      for(const end of [-1,1]){
        for(const off of [0,.21]){
          line(halls,[[s*4.85,7.46,z+end*5.2],[s*4.24,11.65,z+end*4.6],[0,13.38,z+off*end]],off?.068:.175,off?gold:finish)
        }
      }
      if(i){
        const g=place(halls,new T.Group(),-s*4.94,0,-i*W,s===1?0:PI)
        pier(g)
        lantern(g)
        for(const dz of [0,.21,-.21,.34,-.34]){
          line(g,[[0,7.42,dz],[.56,11.55,dz],[4.94,13.1,dz]],dz===0?.25:Math.abs(dz)<.3?.09:.06,Math.abs(dz)>.3?gold:finish)
        }
      }
      const bay=place(halls,new T.Group(),-s*W/2,0,z,s*PI/2)
      const room=rooms.find(r=>Math.abs(r.z-z)<.1 && r.side===s)
      if(room){
        door(bay,room.start)
        mesh(bay,new T.PlaneGeometry(W,4.2),finish,0,12.5)
        for(const a of [-1,1]){
          for(const [r,d,m] of [[2.11,.095,finish],[2.25,.047,gold],[2.43,.11,finish]]){
            cylinder(bay,a*r,2.26,.32,d,d,4.52,m)
            line(bay,[[a*r,4.52,.32],[a*r,6.15,.32],[0,7.51+(r-1.86)*1.08,.32]],d,m)
          }
        }
      }else{
        windowBay(bay,0,0,0)
        if(i%2===(s>0?0:1)||i===0){
          const ray=new T.PlaneGeometry(1,1)
          const {position,uv}=ray.attributes
          for(let k=0;k<4;k++){
            const v=uv.getY(k),u=uv.getX(k)-.5
            position.setXYZ(k,s*(3.8-8.83*v+u*2.9),.06+8.4*v+u*4.3*v,z-2.65*(1-v)+u*1.73)
          }
          mesh(halls,ray,beams)
        }
        candles(halls,-s*4.2,z,6)
      }
      candles(halls,-s*4.06,-i*W-.92,8)
    }
  }
}
