/* One world unit is a metre. The apse and all five portals share a local
   coordinate system: the viewer approaches along -Z, and Y is up. */
window.buildCastle = function (scene, maps, time, galleries) {
  const T=THREE, {rooms,smooth}=Journey, PI=Math.PI, W=10.4
  const side=T.DoubleSide
  const halls=new T.Group(), outside=new T.Group()
  scene.add(halls,outside)
  function material(map,color=0xffffff,extra={}) {
    return new T.MeshBasicMaterial({map,color,side,...extra})
  }
  function place(parent,object,x=0,y=0,z=0,angle=0) {
    object.position.set(x,y,z);object.rotation.y=angle
    parent.add(object)
    return object
  }
  function mesh(parent,geometry,mat,...args){
    return place(parent,new T.Mesh(geometry,mat),...args)
  }
  const geo=(xyz,uv,index)=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    return g
  }
  // Aggregate repeated architectural trim per material so each bay is cheap to draw.
  function batch(parent){
    parent.updateWorldMatrix(true,true)
    const inverse=parent.matrixWorld.clone().invert()
    const batches=new Map()
    parent.traverse(node=>{
      if(!node.isMesh || node.userData.live) return
      const g=node.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,node.matrixWorld))
      const m=node.material
      if(!batches.has(m)) batches.set(m,{p:[],uv:[],i:[],nodes:[]})
      const b=batches.get(m),offset=b.p.length/3
      for(const v of g.attributes.position.array)b.p.push(v)
      for(const v of g.attributes.uv.array)b.uv.push(v)
      if(g.index) for(const v of g.index.array)b.i.push(v+offset)
      else for(let j=0;j<g.attributes.position.count;j++)b.i.push(j+offset)
      b.nodes.push(node)
    })
    for(const [m,b] of batches){
      for(const n of b.nodes)n.removeFromParent()
      mesh(parent,geo(b.p,b.uv,b.i),m)
    }
  }

  // Architectural camera projection. Each turret and buttress takes UVs
  // from the original entrance view. The bridge has its own UV mapping.
  const stonePhoto = new T.ShaderMaterial({
    uniforms:{plate:{value:maps.valley},time},
    side,vertexShader:`
      varying vec3 wp;
      void main(){
        vec4 v=modelMatrix*vec4(position,1.);
        wp=v.xyz;
        gl_Position=projectionMatrix*viewMatrix*v;
      }`,
    fragmentShader:`
      uniform sampler2D plate;
      uniform float time;
      varying vec3 wp;
      void main(){
        vec3 cut=mix(cameraPosition,wp,cameraPosition.z/(cameraPosition.z-wp.z));
        if(wp.z<0. && abs(cut.x)<5.19 && cut.y<9.5 && cut.y>-.005)discard;
        vec2 uv=vec2(836.,181.)+900.*(wp.xy-vec2(0.,1.2))/(54.-wp.z);
        vec3 col=texture2D(plate,uv/vec2(1672.,941.)).rgb;

        // Moonlight moves through the bright cloud layers, leaving masonry in shadow.
        vec2 sky=uv/vec2(1672.,941.);
        float cloud=smoothstep(.045,.22,col.b)*smoothstep(.33,.75,sky.y);
        float haze=sin(11.*sky.x+time*.18+sky.y*3.)*.5+.5;
        col+=vec3(.042,.068,.105)*cloud*haze;
        gl_FragColor=vec4(col*vec3(.69,.66,.65),1.);
        #include <colorspace_fragment>
      }`
  })
  // The sky recedes behind stepped tiers, round keeps, spires and flying buttresses.
  mesh(outside,new T.PlaneGeometry(1800,1200),stonePhoto,0,0,-410)
  const frontTier=new T.Group()
  outside.add(frontTier)
  const portalCutout = new T.Shape()
  portalCutout.moveTo(-44,-3);portalCutout.lineTo(-44,66);portalCutout.lineTo(44,66)
  portalCutout.lineTo(44,-3);portalCutout.lineTo(W/2,-3);portalCutout.lineTo(W/2,W)
  portalCutout.lineTo(-W/2,W);portalCutout.lineTo(-W/2,-3)
  // Recede toward the flanking flying buttresses instead of stretching
  // a single vertical facade across the whole valley.
  const relief=new T.PlaneGeometry(185,95,160,52)
  const vertices=relief.attributes.position
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i), y=vertices.getY(i)+30
    const radius=Math.abs(x)
    const depth=5.8+smooth(11,38,radius)*23+smooth(34,76,radius)*76
      +smooth(32,62,y)*19+smooth(10,36,radius)*Math.sin(radius*.77)*2
    const ratio=(54+depth)/59.8
    vertices.setXYZ(i,x*ratio,1.2+(y-1.2)*ratio,-depth)
  }
  mesh(frontTier,relief,stonePhoto)
  const tower=(x,z,r,h,tip)=>{
    const turret=place(frontTier,new T.Group(),x,0,z)
    mesh(turret,new T.CylinderGeometry(r*.92,r,h,12),stonePhoto,0,h/2)
    mesh(turret,new T.ConeGeometry(r,tip,12),stonePhoto,0,h+tip/2)
    for(const yy of [.2,.52,.86,1]){
      mesh(turret,new T.CylinderGeometry(r*1.04,r*1.04,.4,12),stonePhoto,0,h*yy)
    }
    for(let i=0;i<6;i++) {
      const px=r*Math.cos(i*PI/3),pz=r*Math.sin(i*PI/3)
      mesh(turret,new T.CylinderGeometry(.13,.21,h,6),stonePhoto,px,h*.5,pz)
      mesh(turret,new T.ConeGeometry(.24,tip*.38,6),stonePhoto,px,h+tip*.19,pz)
    }
  }
  tower(0,-10,5.4,33,18.3)
  for(const s of [-1,1]){
    tower(s*6.2,-2.05,1.1,17,5.8)
    tower(s*11.9,-6.8,1.65,33,9.6)
    tower(s*18.6,-7.2,2.1,27.2,11)
    tower(s*25.2,-14,2.4,24,9)
    tower(s*33.8,-18,2,21,6)
    for(let j=0;j<6;j++){
      const level=15-j*1.8
      mesh(frontTier,new T.BoxGeometry(3,level*2,4),stonePhoto,s*(7.6+3*j),level-3,-4-1.6*j)
    }
  }
  batch(frontTier)
  const updateFire=buildBridge(outside,maps,time,mesh,batch)
  // The view through the doorway must remain open once the leaves move.
  const metal=material(maps.floor,0x806347)
  const gilt=material(maps.gate,0xb7a388)
  const ashlar=material(maps.vault,0x686f80)
  const wall=material(maps.wall,0xb4bdcc)
  const facade=material(maps.gate,0xc0c9d6)
  const front=new T.ShaderMaterial({
    side,uniforms:{gate:{value:maps.gate},plate:{value:maps.valley}},
    vertexShader:`
      varying vec2 tex;
      void main(){
        tex=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D gate,plate;
      varying vec2 tex;
      void main(){
        vec2 st=(tex-vec2(.5,0.))*10.4-vec2(0.,1.2);
        vec3 paper=texture2D(plate,(vec2(836.,181.)+st*16.667)/vec2(1672.,941.)).rgb;
        float arch=tex.y+.66*abs(tex.x-.5);
        float w=1.-smoothstep(.85,1.,arch);
        vec3 closeup=texture2D(gate,tex).rgb*vec3(.62,.67,.76);
        gl_FragColor=vec4(mix(paper*.66,closeup,w),1.);
        #include <colorspace_fragment>
      }`
  })
  const leafMat=material(maps.gate,0xe6e1d9,{fog:false})
  const ceiling=material(maps.vault,0x757b8b)
  const warm=material(null,0xffe6aa)
  const gradient=document.createElement('canvas')
  gradient.width=128;gradient.height=256
  const painter=gradient.getContext('2d')
  const waxColor=painter.createLinearGradient(0,0,0,256)
  for(const [p,c] of [[0,'#ffdea3'],[.09,'#f1a94b'],[.2,'#ac6937'],[.52,'#613c25'],[1,'#291810']])waxColor.addColorStop(p,c)
  painter.fillStyle=waxColor
  painter.fillRect(0,0,128,256)
  const grain=painter.createLinearGradient(0,0,128,0)
  for(const [p,c] of [[0,'#0008'],[.25,'#0000'],[.5,'#0008'],[.76,'#0000'],[1,'#0008']])grain.addColorStop(p,c)
  painter.fillStyle=grain
  painter.fillRect(0,0,128,256)
  const waxMap=new T.CanvasTexture(gradient)
  waxMap.colorSpace=T.SRGBColorSpace
  const wax=material(waxMap)
  const moving=[]
  const lightData=[]
  function light(group,x,y,z,size,intensity=1){
    const v=new T.Vector3(x,y,z)
    group.localToWorld(v)
    lightData.push([v,size,intensity])
  }

  function door(parent, start, entrance=false){
    const hinges=[]
    for(const s of [-1,1]){
      // Parameterise the pointed arch so stone and door share a single cut line.
      const edge=[]
      for(let j=0;j<=32;j++){
        let u=j/32
        edge.push([s*(.179*(1-(1-u)**2)),.722-.226*u-.061*u*u])
      }
      edge.push([s*.179,0])
      function part(container,outline,pivot,z,mat) {
        const points=outline.map(([x,y])=>new T.Vector2((x-pivot)*W,y*W))
        const shape=new T.Shape(points)
        const geometry=new T.ShapeGeometry(shape)
        const {position,uv}=geometry.attributes
        for(let i=0;i<position.count;i++) uv.setXY(i,.5+pivot+position.getX(i)/W,position.getY(i)/W)
        const m=mesh(container,geometry,mat,0,0,z)
        if(pivot)m.userData.live=true
        return m
      }
      part(parent,[...edge,[s*.5,0],[s*.5,1],[0,1]],0,0,entrance?front:facade)
      const pivot=s*.179
      const hinge=place(parent,new T.Group(),pivot*W,0,0)
      hinges.push({hinge,s})
      part(hinge,[...edge,[0,0]],pivot,0,leafMat)
      part(hinge,[...edge,[0,0]],pivot,-.13,leafMat)
      const sideEdge=mesh(hinge,new T.BoxGeometry(.034,W*.722,.145),metal,-pivot*W,W*.361,-.064)
      sideEdge.userData.live=true
      const ring=mesh(hinge,new T.TorusGeometry(.23,.032,8,36),gilt,-s*.087*W,.251*W,.063)
      ring.userData.live=true
      // Depth at the jamb and behind the archivolt.
      const pts=[],uv=[],tri=[]
      for(let i=0;i<edge.length;i++){
        const [x,y]=edge[i]
        pts.push(x*W,y*W,-.01,x*W,y*W,-.54)
        uv.push(i*.07,0,i*.07,.3)
        const n=i*2
        if(i)tri.push(n-2,n-1,n,n,n-1,n+1)
      }
      mesh(parent,geo(pts,uv,tri),ashlar)
      light(parent,s*3.3,4.14,.17,3.7,1.0)
      light(parent,s*3.3,4.14,.17,.6,1.25)
    }
    moving.push({hinges,start,entrance})
  }
  const gate=place(scene,new T.Group())
  door(gate,0,true)
  batch(gate)
  const shine=new T.ShaderMaterial({
    uniforms:{opening:{value:0}},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float opening;
      void main(){
        float dist=smoothstep(8.,49.,cameraPosition.z);
        vec2 q=vec2((p.x-.5)*2.,p.y*1.35);
        float b=pow(1.-min(length(q),1.),3.);
        vec3 col=vec3(1.,.51,.165)*(b+.03)*dist;
        float veil=exp(-abs(q.x)*4.)*opening*(1.-smoothstep(.2,1.05,q.y));
        col+=vec3(.091,.128,.194)*veil;
        gl_FragColor=vec4(col*1.5,b*2.*dist+veil*.55);
        #include <colorspace_fragment>
      }`
  })
  mesh(outside,new T.PlaneGeometry(10.36,9),shine,0,4.5,.06)
  const wings=material(maps.wall,0x939cae,{transparent:true})
  for(const s of [-1,1]){
    mesh(outside,new T.PlaneGeometry(W,14.2),wings,s*10.4,7.1,-.65)
  }
  // Stone columns made of fluted shafts, stacked plinths and capitals.
  function column(parent,x,z){
    const base=place(parent,new T.Group(),x,0,z)
    mesh(base,new T.CylinderGeometry(.36,.43,9,10),ashlar,0,4.5)
    for(let i=0;i<6;i++){
      const a=i*PI/3
      mesh(base,new T.CylinderGeometry(.092,.12,7.3,7),ashlar,.38*Math.cos(a),4.15,.38*Math.sin(a))
    }
    for(const [y,r,h] of [[.22,.68,.44],[.5,.57,.17],[.68,.54,.12],[2.25,.51,.08],[6.75,.49,.09],[7,.54,.24],[7.27,.64,.21],[7.48,.67,.1]]){
      mesh(base,new T.CylinderGeometry(r,r*1.04,h,8),h<.13?gilt:ashlar,0,y)
    }
  }
  function candles(parent,x,z,count){
    for(let i=0;i<count;i++){
      const height=.19+.74*(Math.abs(Math.sin(135.8*i+x))**3)
      const px=x+Math.sin(7*i)*.43,pz=z+Math.cos(11*i)*.34
      mesh(parent,new T.CylinderGeometry(.048,.06,height,8),wax,px,height/2,pz)
      mesh(parent,new T.SphereGeometry(.037,6,5).scale(.65,1.96,.72),warm,px,height+.1,pz)
      light(parent,px,height+.1,pz,.74,1.4)
    }
    light(parent,x,.48,z,3.3,.34)
  }
  function rib(parent,z,span=W){
    for(const s of [-1,1]){
      const path=new T.QuadraticBezierCurve3(
        new T.Vector3(s*(span/2-.16),7.2,z),
        new T.Vector3(s*(span/2-.56),11.47,z),
        new T.Vector3(0,13.43,z))
      for(const dz of [0,.23,-.23]){
        mesh(parent,new T.TubeGeometry(path,16,dz===0?.26:.12,6,false),dz?gilt:ashlar,0,0,dz)
      }
    }
  }
  function vault(parent,cz){
    const g=new T.PlaneGeometry(W,W,20,20)
    g.rotateX(PI/2)
    const pos=g.attributes.position
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i)/5.2,z=pos.getZ(i)/5.2
      pos.setY(i,14.4-3.6*(x*z)**2-.58*(x*x+z*z))
    }
    mesh(parent,g,ceiling,0,0,cz)
  }
  function windowBay(parent,x,z,angle,mat=wall) {
    mesh(parent,new T.PlaneGeometry(W,14.2),mat,x,7.1,z,angle)
  }
  let flames,lightMat,chapels=[]
  halls.visible=false
  function buildInterior(){
    buildNave({halls,maps,mesh,place,light,W,rooms,door,vault,candles})
    chapels=rooms.map((room,i)=>{
      const g=place(scene,new T.Group(),-room.side*W/2,0,room.z,room.side*PI/2)
      const glass=i===3?material(maps.library,0xffe4c3):material(maps.wall,[0xffa275,0x8cceff,0x7794ff][i])
      for(let bay=0;bay<2;bay++){
        const z=-(bay+.5)*W
        vault(g,z)
        rib(g,-bay*W)
        for(const s of [-1,1]){
          windowBay(g,s*W/2,z,-s*PI/2,glass)
          column(g,s*5.08,-bay*W)
          candles(g,s*4.35,z+1,8)
          candles(g,s*4.25,-bay*W-.82,7)
        }
      }
      windowBay(g,0,-2*W,0,glass)
      for(const s of [-1,1]) {
        column(g,s*4.75,-W*2+.24)
        candles(g,s*2.7,-W*2+1,12)
        candles(g,s*3.55,-W*1.23,12)
      }
      batch(g)
      galleries.push(i===3 ? buildBook(g,maps) : buildGallery(g,maps,time,i))
      return g
    })

    // The apse opens into a wider chamber. Relief follows the throne, the
    // stairs and the two statues so they separate from the far rose window.
    const apse=place(halls,new T.Group(),0,0,-9*W)
    rib(apse,0)
    for(const s of [-1,1]){
      column(apse,s*5.09,0)
      windowBay(apse,s*10.4,0,0)
      candles(apse,s*4.24,.82,13)
      for(let i=0;i<2;i++)windowBay(apse,s*14.6,-W*(.5+i),-s*PI/2)
    }
    mesh(apse,new T.PlaneGeometry(31,20),ceiling,0,13.8,-9).rotation.x=PI/2
    const apseGeo=new T.PlaneGeometry(29.8,13.68,180,120)
    const pos=apseGeo.attributes.position,uv=apseGeo.attributes.uv
    for(let i=0;i<pos.count;i++){
      const x=Math.abs(pos.getX(i)), y=pos.getY(i)+6.84
      const steps=Math.max(0,1.9-y)*.34
      const seat=1.4*(1-smooth(1.7,2.95,x))*(1-smooth(3.9,10.6,y))
      const angels=1.1*(1-smooth(.6,2.4,Math.abs(x-10.7)))
      const relief=steps+seat+angels
      pos.setXYZ(i,pos.getX(i)*(1-relief/13.5),pos.getY(i)+(3.04-y)*relief/13.5,relief)
      uv.setY(i,.185+.815*uv.getY(i))
    }
    mesh(apse,apseGeo,material(maps.throne,0xffffff,{fog:false}),0,6.84,-14.5)
    for(const s of [-1,1]){
      for(let i=0;i<5;i++){
        candles(apse,s*(4.4+i*.52),-4.1-i*1.55,9)
      }
    }
    batch(halls)
    Regalia.install(halls,chapels,rooms,maps,mesh,batch)

    // Light sprites have soft edges, no square alpha borders or hard depth writes.
    const lights=new T.BufferGeometry()
    lights.setAttribute('position',new T.Float32BufferAttribute(lightData.flatMap(([p])=>p.toArray()),3))
    lights.setAttribute('size',new T.Float32BufferAttribute(lightData.map(d=>d[1]),1))
    lights.setAttribute('power',new T.Float32BufferAttribute(lightData.map(d=>d[2]),1))
    lightMat=new T.ShaderMaterial({
      uniforms:{time,scale:{value:650}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        uniform float time, scale;
        attribute float size,power;
        varying float strength;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          float d=-p.z;
          gl_Position=projectionMatrix*p;
          float flicker=sin(time*7.+position.x*16.)*.06+sin(time*13.+position.z)*.04;
          gl_PointSize=clamp(size*scale/max(d,.01),1.,480.);
          strength=power*(.9+flicker)*smoothstep(.2,2.,d)*(1.-smoothstep(21.,58.,d));
        }`,
      fragmentShader:`
        varying float strength;
        void main(){
          float r=distance(gl_PointCoord,vec2(.5))*2.;
          float f=max(0.,1.-r);
          gl_FragColor=vec4(1.,.45,.16,strength*pow(f,3.6)*.67);
        }`
    })
    flames=new T.Points(lights,lightMat)
    flames.visible=false
    scene.add(flames)
  }
  return {buildInterior,update}
  function update(t,resolution,z,x){
    if(t<2.43)updateFire(z)
    shine.uniforms.opening.value=smooth(1.45,1.92,t)*(1-smooth(1.92,2.39,t))
    wings.opacity=smooth(.94,1.32,t)
    if(lightMat)lightMat.uniforms.scale.value=resolution
    outside.visible=t<2.43
    // Beyond the jamb the camera faces the room until it crosses back.
    halls.visible=t>1.3 && Math.abs(x)<W/2+.6
    gate.visible=t<3.15
    if(flames)flames.visible=t>1.3
    chapels.forEach((g,i)=>g.visible=Math.abs(t-rooms[i].start-.42)<1.53)
    for(const {hinges,start,entrance} of moving){
      let swing=entrance?smooth(1.46,2.25,t):
        smooth(start-1.03,start-.46,t)*(1-smooth(start+1.30,start+1.87,t))
      for(const {hinge,s} of hinges)hinge.rotation.y=-s*swing*1.53
    }
  }
}
