// One bay runs from z=0 to z=-W. All static carving is merged by material
// with the rest of the hall once, including the small lantern fittings.
window.buildNave=function({halls,maps,mesh,place,light,W,rooms,door,vault,candles}){
  const T=THREE, PI=Math.PI
  const finish=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{stone:{value:maps.limestone},carved:{value:maps.gate}},
    vertexShader:`
      varying vec3 p;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        p=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      varying vec3 p;
      uniform sampler2D stone, carved;
      uniform float brass;
      void main(){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        vec3 a=abs(n);
        vec2 uv=a.y>max(a.x,a.z)?p.xz:(a.x>a.z?p.zy:p.xy);
        float grain=texture2D(stone,uv*.78).r;
        float grooves=texture2D(carved,fract(uv*vec2(.37,.29))).g;
        float patina=clamp((grain-.065)*5.6,.1,1.4);
        float textureLight=.46+min(1.1,grooves*12.);
        vec3 base=mix(vec3(.145,.163,.19),vec3(.49,.284,.106),brass)*(.13+.52*patina)*mix(.63+.44*textureLight,textureLight,brass);
        float z=mod(p.z+5.2,10.4)-5.2;
        vec3 lamp=vec3(sign(p.x)*3.38- p.x,4.93-p.y,-z);
        float d=length(lamp);
        vec3 l=lamp/max(.01,d);
        vec3 eye=normalize(cameraPosition-p);
        float side=dot(n,normalize(vec3(-sign(p.x)*.54,.81,.48)));
        float warmLight=(.10+max(0.,dot(n,l)))*2.45/(.91+d*d);
        float candle=exp(-abs(p.y-.52)*1.35-abs(z)*.68);
        vec3 col=base*(vec3(.32,.43,.63)*(.09+.82*max(0.,side))
                     +vec3(1.,.44,.14)*(warmLight+candle*.62));
        float edge=pow(1.-clamp(dot(eye,n),0.,1.),3.);
        col+=vec3(.25,.36,.54)*edge*(.012+.027*brass);
        col+=vec3(1.,.6,.24)*pow(max(0.,dot(n,normalize(l+eye))),26.)*brass*.42/(1.+d);
        col*=.62+.38*smoothstep(.0,.44,p.y);
        gl_FragColor=vec4(mix(col,vec3(.007,.011,.02),smoothstep(13.,64.,distance(cameraPosition,p))),1.);
        #include <colorspace_fragment>
      }`
  })
  finish.uniforms.brass={value:0}
  const gold=finish.clone()
  gold.uniforms.brass.value=1
  const ember=new T.ShaderMaterial({
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 st;
      void main(){
        float fade=pow(max(0.,sin(st.y*3.14159)),2.);
        float seam=abs(fract(st.x*8.)-.5);
        vec3 gold=mix(vec3(.24,.048,.006),vec3(1.,.57,.16),fade);
        gl_FragColor=vec4(gold*(1.-.35*smoothstep(.31,.49,seam)),1.);
        #include <colorspace_fragment>
      }
    `
  })
  const core=new T.MeshBasicMaterial({color:0xffedbf})
  const cylinder=(g,x,y,z,r,b,h,m=finish,n=12)=>mesh(g,new T.CylinderGeometry(r,b,h,n),m,x,y,z)
  const line=(g,points,r,m=finish)=>{
    const path=new T.QuadraticBezierCurve3(...points.map(v=>new T.Vector3(...v)))
    mesh(g,new T.TubeGeometry(path,r<.02?5:16,r,7,false),m)
  }
  function pier(g){
    cylinder(g,0,3.9,0,.44,.51,7.8)
    for(let k=0;k<12;k++){
      const a=PI*k/6,r=k%2?.085:.145
      const x=.49*Math.cos(a),z=.49*Math.sin(a)
      cylinder(g,x,3.88,z,r,r+.016,6.6,finish,8)
      cylinder(g,x,6.99,z,r*1.48,r,.36,gold,8)
      cylinder(g,x,.85,z,r,r*1.45,.19)
    }
    for(const [y,top,b,h,m] of [
      [.18,.84,.85,.36],[.42,.76,.84,.13],[.53,.75,.75,.1,gold],
      [.67,.66,.79,.18],[.79,.69,.69,.09],[1.08,.62,.64,.05,gold],
      [2.42,.65,.65,.08],[2.49,.64,.64,.035,gold],
      [6.66,.66,.66,.065,gold],[6.76,.68,.67,.11],[7.13,.8,.69,.28],
      [7.32,.87,.82,.12,gold],[7.48,.93,.86,.19],[7.62,.86,.92,.11]
    ])cylinder(g,0,y,0,top,b,h,m)
  }
  function lantern(g){
    // A forged bracket and a hanging, twelve-sided cage with a pierced crown.
    const bracket=mesh(g,new T.BoxGeometry(1.57,.074,.096),gold,.76,6.51,0)
    bracket.rotation.z=.04
    line(g,[[0,5.63,0],[.54,6.46,0],[1.45,6.53,0]],.046,gold)
    for(let i=0;i<6;i++){
      const link=mesh(g,new T.TorusGeometry(.058,.014,5,9),gold,1.56,6.52-i*.105,0)
      link.scale.y=1.36
      link.rotation.y=i%2?PI/2:0
    }
    const body=place(g,new T.Group(),1.56,4.93,0)
    for(const [y,r,b,h,m] of [
      [.96,.044,.11,.21,gold],[.73,.076,.39,.38],[.53,.41,.41,.06,gold],
      [.46,.34,.35,.075],[0,.247,.225,.89,ember],[0,.25,.236,.065,core],
      [-.47,.35,.35,.075,gold],[-.57,.37,.24,.15],[-.68,.25,.2,.06,gold],
      [-.82,.18,.022,.26,gold],[-.99,.046,.009,.16,gold],
      [.42,.345,.345,.04,gold],[-.4,.345,.345,.04,gold],[-.23,.316,.316,.03,gold]
    ])cylinder(body,0,y,0,r,b,h,m)
    for(let k=0;k<8;k++){
      const a=PI*k/4,x=.31*Math.cos(a),z=.31*Math.sin(a)
      cylinder(body,x,0,z,.028,.022,1,gold,6)
      cylinder(body,x,.62,z,.005,.063,.33,gold,6)
      for(const dir of [-1,1]){
        const end=a+dir*PI/8
        line(body,[[x,.1,z],[x,.28,z],[.33*Math.cos(end),.39,.33*Math.sin(end)]],.018,gold)
      }
    }
    light(body,0,0,0,3.85,.72)
    light(body,0,0,0,1.65,1.5)
  }
  function windowRelief(g){
    // Recess the glass. Sculpt the two statues and the medieval jambs
    // independently so their silhouettes shift when viewed from the side.
    const panel=new T.PlaneGeometry(W,14.2,80,60)
    const p=panel.attributes.position
    for(let k=0;k<p.count;k++){
      const x=Math.abs(p.getX(k)),y=p.getY(k)+7.1
      const statue=Math.exp(-(((x-3.5)/.65)**4+((y-7.1)/2.5)**6))
      const jamb=Math.exp(-(((x-2.36)/.27)**2))
      p.setZ(k,.02+.18*Journey.smooth(1.8,2.7,x)+.43*statue+.2*jamb+.13*(1-Journey.smooth(2.3,2.5,y)))
    }
    mesh(g,panel,glass,0,7.1,0)
    for(const s of [-1,1]){
      for(const x of [.73,2.18,2.49]){
        const r=x<1?.062:.095
        const z=x<1?.085:.36
        cylinder(g,x*s,5.6,z,r,r,6.68)
        for(const y of [2.46,8.82])cylinder(g,x*s,y,z,r*1.32,r*1.54,.14,gold)
      }
      for(const r of [2.22,2.49]){
        line(g,[[s*r,8.9,.35],[s*r,11.8,.35],[0,13.75,.35]],r>2.3?.12:.05,r>2.3?finish:gold)
      }
      cylinder(g,3.5*s,4.69,.14,.77,.57,.21)
      cylinder(g,3.5*s,4.41,.14,.6,.16,.37)
      cylinder(g,3.5*s,4.17,.14,.2,.12,.13,gold)
      cylinder(g,3.5*s,4.84,.14,.78,.78,.095,gold)
    }
    for(const [y,d,h,m] of [[.11,.69,.22],[.26,.63,.055,gold],[.92,.52,.12],[1.01,.61,.055,gold]]){
      mesh(g,new T.BoxGeometry(W,h,d),m||finish,0,y,.16)
    }
  }
  // Inner archivolt at the threshold of the throne room.
  for(const sign of [-1,1]){
    for(const [offset,r,m] of [[0,.28,finish],[.24,.105,gold],[.4,.14,finish]]){
      line(halls,[[sign*4.85,7.14,-72.8+offset],[sign*4.08,10.6,-72.8+offset],[0,12.53,-72.8+offset]],r,m)
    }
  }
  const glass=new T.MeshBasicMaterial({map:maps.wall,color:0xc1cdda,side:T.DoubleSide})
  for(let i=0;i<7;i++){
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
            cylinder(bay,a*r,2.26,.13,d,d,4.52,m)
            line(bay,[[a*r,4.52,.13],[a*r,6.15,.13],[0,7.51+(r-1.86)*1.08,.13]],d,m)
          }
        }
      }else{
        windowRelief(bay)
        candles(halls,-s*4.2,z,6)
      }
      candles(halls,-s*4.06,-i*W-.92,8)
    }
  }
}
