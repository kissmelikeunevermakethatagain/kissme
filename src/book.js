// Room IV. One metre per world unit. The spine is the origin of both hinges.
window.buildBook=function(parent,maps,batch,surface,gold){
  const T=THREE,{smooth}=Journey, pi=Math.PI
  const codex=document.querySelector('.codex'),switchPage=document.querySelector('.turn-leaf')
  const controls=[...codex.querySelectorAll('a,button')]
  const group=(owner,x=0,y=0,z=0)=>{
    const g=new T.Group()
    owner.add(g);g.position.set(x,y,z)
    return g
  }
  const wood=surface('TIMBER',0x754025),dark=surface('TIMBER',0x41251b)
  const trim=surface('BRASS',0xb17e4a)
  const leather=surface('LEATHER',0x691e20),edges=surface('LEATHER',0xc89a56)
  const boxGeometry=new T.BoxGeometry()
  // Round over the joinery, keeping a flat face between the bevels.
  function joinery(w,h,d){
    const geo=new T.BoxGeometry(1,1,1,3,3,3)
    const {position,normal}=geo.attributes
    const dims=[w,h,d],r=Math.min(.012,w*.23,h*.23,d*.23)
    const xyz=new T.Vector3(),edge=new T.Vector3()
    for(let i=0;i<position.count;i++){
      xyz.fromBufferAttribute(position,i)
      edge.set(0,0,0)
      for(let k=0;k<3;k++){
        const v=xyz.getComponent(k),s=Math.sign(v)
        xyz.setComponent(k,s*(.5-r/dims[k]))
        if(Math.abs(v)>.4)edge.setComponent(k,s)
      }
      edge.normalize()
      position.setXYZ(i,xyz.x+r*edge.x/w,xyz.y+r*edge.y/h,xyz.z+r*edge.z/d)
      normal.setXYZ(i,edge.x*w,edge.y*h,edge.z*d)
    }
    return geo
  }
  function box(g,m,x,y,z,w,h,d){
    const obj=new T.Mesh(boxGeometry,m)
    obj.position.set(x,y,z);obj.scale.set(w,h,d);g.add(obj)
    if(m===wood||m===dark||m===leather && w>.4 && d<.019){
      obj.geometry=g.userData.casework?boxGeometry.clone():joinery(w,h,d)
      const uv=obj.geometry.attributes.uv
      for(let i=0;i<uv.count;i++){
        const u=uv.getX(i),v=uv.getY(i)
        uv.setXY(i,(w>h?u:v)+y,(w>h?v:u)+z)
      }
    }
    return obj
  }
  const {pitch,level,depth}=Journey.desk
  const furniture=group(parent)
  const stand=group(furniture,0,0,-depth)
  // Stepped plinth, fluted post, collar and inclined reading surface.
  for(const [y,w,h,d,m] of [[.035,.75,.07,.57,dark],[.08,.69,.025,.51,gold],
    [.132,.64,.08,.48,wood],[.21,.35,.08,.34,dark],[.55,.24,.65,.24,wood],
    [.82,.31,.05,.31,gold],[.88,.4,.075,.35,wood],[.96,.56,.09,.39,dark]]){
    box(stand,m,0,y,0,w,h,d)
  }
  for(let j=-2;j<=2;j++)box(stand,j%2?dark:gold,j*.048,.52,.122,.012,.54,.012)
  const rest=group(stand,0,level,0)
  rest.rotation.x=-pitch
  box(rest,dark,0,0,-.104,1.13,.771,.085)
  box(rest,gold,0,0,-.072,1.14,.78,.012)
  box(rest,wood,0,0,-.06,1.11,.755,.022)
  box(rest,dark,0,-.319,-.028,1.13,.049,.094)
  box(rest,gold,0,-.333,.021,1.13,.008,.006)
  for(const s of [-1,1]){
    box(rest,gold,s*.519,0,-.048,.006,.724,.003)
    box(rest,trim,s*.53,0,-.048,.002,.724,.003)
    for(const y of [-.28,.32])box(rest,gold,s*.52,y,-.044,.032,.032,.01).rotation.z=pi/4
  }
  // A brass compass sunk into the oak, uncovered as the manuscript lifts.
  for(const radius of [.085,.134,.148]){
    const ring=new T.Mesh(new T.TorusGeometry(radius,.0035,4,32),trim)
    ring.position.set(0,0,-.048);rest.add(ring)
  }
  for(let j=0;j<8;j++){
    const a=j*pi/4
    const ray=new T.Mesh(new T.OctahedronGeometry(1),gold)
    ray.scale.set(.014,j%2?.052:.09,.004)
    ray.rotation.z=a
    ray.position.set(-.084*Math.sin(a),.084*Math.cos(a),-.046)
    rest.add(ray)
  }
  for(const s of [-1,1]){
    box(rest,trim,s*.32,0,-.048,.263,.005,.003)
    box(rest,gold,s*.457,0,-.046,.019,.019,.004).rotation.z=pi/4
    for(const j of [-1,1]){
      const stud=new T.Mesh(new T.SphereGeometry(.011,8,6),gold)
      stud.position.set(.52*s,j>0?.32:-.28,-.037);rest.add(stud)
    }
  }
  const cloth=document.createElement('canvas')
  cloth.width=128;cloth.height=512
  const ctx=cloth.getContext('2d')
  const shade=ctx.createLinearGradient(0,0,128,0)
  for(const [x,c] of [[0,'#201717'],[.12,'#9a8068'],[.32,'#f2debc'],[.62,'#b49f84'],[1,'#392e2a']])shade.addColorStop(x,c)
  ctx.fillStyle=shade;ctx.fillRect(0,0,128,512)
  ctx.globalAlpha=.28;ctx.drawImage(maps.limestone.image,0,0,128,512)
  ctx.globalAlpha=1;ctx.strokeStyle='#e1b477';ctx.lineWidth=4
  ctx.strokeRect(14,92,100,318)
  ctx.fillStyle='#fbdaa6';ctx.font='70px serif';ctx.textAlign='center'
  ctx.fillText('✥',64,257)
  for(const y of [119,132,323,337,352])ctx.fillRect(27,y,74,4)
  // Emboss the sewing cords once in the leather map.
  for(const y of [56,103,440]){
    ctx.fillStyle='#362119';ctx.fillRect(0,y-5,128,18)
    ctx.fillStyle='#b1844c';ctx.fillRect(0,y-4,128,9)
    ctx.fillStyle='#ffe3a4';ctx.fillRect(0,y-4,128,3)
  }
  ctx.fillStyle='#4a231c';ctx.fillRect(12,157,104,56)
  ctx.strokeStyle='#af895d';ctx.strokeRect(12,157,104,56)
  ctx.fillStyle='#c6aa75';ctx.font='32px serif'
  for(const y of [179,191])ctx.fillRect(32,y,64,5)
  const spineMap=new T.CanvasTexture(cloth)
  spineMap.colorSpace=T.SRGBColorSpace
  const skins=[0x894932,0x4b6056,0x642928,0x936144,0x514354,0x46342a].map(c=>new T.Color(c))
  // Only the exposed front and ends of each spine are visible inside the case.
  const volume=new T.BoxGeometry(1,1,1,4,1,1)
  const verts=volume.attributes.position
  for(let i=0;i<verts.count;i++){
    if(verts.getZ(i)>0)verts.setZ(i,.5+.06*Math.sqrt(Math.max(0,1-4*verts.getX(i)**2)))
  }
  volume.computeVertexNormals()
  const [rightFace,leftFace,,,frontFace]=volume.groups
  const faces=[rightFace,leftFace,frontFace].flatMap(({start,count})=>Array.from(volume.index.array.subarray(start,start+count)))
  volume.setIndex(faces)
  volume.clearGroups()
  const stacks=[],cases=[]
  const originX=-2.55
  const layout=[[2.55,-7.92,0],[originX,-7.92,0]]
  for(const side of [-1,1]){
    for(let j=0;j<3;j++)layout.push([side*3.73,-2.03-j*2.3,-side*pi/2])
    for(let j=0;j<4;j++)layout.push([side*1.48,-9.64-j*2.3,-side*pi/2])
  }
  const temp=new T.Object3D()
  const grain=n=>.5+.5*Math.sin(113.79*n+Math.sin(n*4.37)*13.)
  for(const [index,[cx,front,angle]] of layout.entries()){
    const rows=angle===0?9:front< -8?6:10
    const top=.17+rows*.64
    const shelf=group(furniture,cx,0,front)
    shelf.rotation.y=angle
    shelf.updateMatrix()

    shelf.userData.casework=true
    // Slender face strips cast a recess down each jamb.
    for(const side of [-1,1]){
      box(shelf,dark,side*.989,top/2,.101,.022,top,.031)
      box(shelf,trim,side*1.11,top/2,.099,.009,top,.014)
    }
    box(shelf,dark,0,top/2,-.505,2.27,top,.07)
    for(const s of [-1,1]){
      box(shelf,wood,s*1.05,top/2,-.22,.15,top,.61)
      box(shelf,gold,s*1.05,top/2,.09,.016,top,.018)
      for(const y of [.18,1.43,2.73,top])box(shelf,gold,s*1.05,y,.11,.081,.081,.026).rotation.z=pi/4
    }
    for(let j=0;j<=rows;j++){
      const y=.17+j*.64+(index===1 && j===3 ? .024 : 0)
      box(shelf,wood,0,y,-.21,2.16,.059,.61)
      box(shelf,gold,0,y,.099,2.16,.009,.011)
      box(shelf,dark,0,y-.034,.062,2.11,.023,.057)
      if(j===rows)break
      const pile=(index+j*3)%7===0&&index!==1
      if(pile)for(let k=0;k<2+(j+index)%3;k++){
        const width=.44+.076*grain(j*19+k)
        const x=.671+.031*Math.sin(k*3.5+j)
        const pileBook=group(shelf,x,y+.08+.105*k,-.185)
        pileBook.rotation.y=.26*Math.sin(6.8*k+j+index)
        box(pileBook,edges,0,0,0,width,.073,.32)
        box(pileBook,leather,0,0,k%2?.162:-.162,width,.094,.02)
        for(const a of [-1,1])box(pileBook,k%2?dark:leather,0,a*.043,0,width+.02,.012,.34)
      }
      for(let k=-8;k<=(pile?3:8);k++){
        const slot=index===1&&j===2
        if(slot&&!k)continue
        const n=index*193+17*j+k+8
        const x=k*.111+(slot?Math.sign(k)*.03:0)
        // Matching bindings form small sets interspersed with individual volumes.
        const set=k< -3 && (index+j)%3===1
        const h=set?.42+.067*grain(n-k)+.012*grain(n):.32+.232*grain(n)
        const z=.012+.046*grain(n+74)
        const w=.094+.014*grain(n+183)
        const lean=set?0:(grain(n+873)-.5)*.085
        temp.position.set(x,y+.03+h/2+.18*Math.abs(lean),z-.18)
        temp.scale.set(w,h,.36);temp.rotation.set(lean,0,0);temp.updateMatrix()
        const tint=skins[Math.floor(grain((set?n-k:n)+59)*skins.length)%skins.length].clone()
        tint.multiplyScalar(.75+.47*grain(n+721))
        stacks.push({matrix:temp.matrix.clone().premultiply(shelf.matrix),tint})
      }
    }
    for(const y of [.067,top+.075])box(shelf,dark,0,y,-.22,2.29,.118,.68)
    for(const x of [-1.05,1.05]){
      box(shelf,wood,x,top+.22,-.22,.13,.24,.14)
      const tip=new T.Mesh(new T.ConeGeometry(.105,.43,8),gold)
      tip.position.set(x,top+.54,-.22);shelf.add(tip)
    }
    for(const x of [-.65,0,.65]){
      const path=new T.CatmullRomCurve3([[-.32,0],[-.25,.16],[0,.36],[.25,.16],[.32,0]].map(([u,v])=>new T.Vector3(x+u,top+.11+v,.038)))
      for(const [r,y,m] of [[.038,0,dark],[.012,.05,gold]]){
        const rib=new T.Mesh(new T.TubeGeometry(path,10,r,5,false),m)
        rib.position.y=y;shelf.add(rib)
      }
      const rose=new T.Mesh(new T.TorusGeometry(.082,.015,4,12),gold)
      rose.position.set(x,top+.27,.04);shelf.add(rose)
      for(let j=0;j<3;j++){
        const a=j*pi*2/3,petal=new T.Mesh(new T.TorusGeometry(.037,.007,3,8),trim)
        petal.position.set(x+.04*Math.sin(a),top+.27+.04*Math.cos(a),.04)
        shelf.add(petal)
      }
    }
    const bounds=new T.Box3(new T.Vector3(-1,.18,-.48),new T.Vector3(1,top,.09))
    cases.push({bounds:bounds.applyMatrix4(shelf.matrix),end:stacks.length})
  }
  const spines=new T.InstancedMesh(volume,surface('LEATHER',0xffffff,spineMap),stacks.length)
  stacks.forEach(({matrix,tint},i)=>{
    spines.setMatrixAt(i,matrix)
    spines.setColorAt(i,tint)
  })
  spines.computeBoundingSphere()
  parent.add(spines)
  // Leave the centre open from the lectern to the stained glass.
  for(const s of [-1,1]){
    box(furniture,dark,s*2.55,.084,-8.04,2.32,.168,.84)
    for(const z of [-7.68,-10.81,-13.11,-15.41,-17.71]){
      const height=z> -8?4.16:3.06
      const post=new T.Mesh(new T.CylinderGeometry(.067,.094,height,10),wood)
      post.position.set(s*1.36,height/2,z);furniture.add(post)
      for(const y of [.12,.24,height-.16,height]){
        const cap=new T.Mesh(new T.CylinderGeometry(.115,.12,.075,10),gold)
        cap.position.set(s*1.36,y,z);furniture.add(cap)
      }
      for(const [r,dz,m] of [[.1,0,dark],[.021,.096,trim]]){
        const arch=new T.QuadraticBezierCurve3(new T.Vector3(s*1.36,height,z+dz),
          new T.Vector3(s*1.36,height+1.12,z+dz),new T.Vector3(0,height+1.94,z+dz))
        furniture.add(new T.Mesh(new T.TubeGeometry(arch,14,r,6,false),m))
      }
    }
  }
  // Pendant tracery beneath the main arch.
  for(const [r,m] of [[.39,dark],[.35,gold]]){
    const circle=new T.Mesh(new T.TorusGeometry(r,.023,5,36),m)
    circle.position.set(0,5.44,-7.68);furniture.add(circle)
  }
  for(let j=0;j<6;j++){
    const a=j*pi/3
    const lobe=new T.Mesh(new T.TorusGeometry(.111,.013,5,16),trim)
    lobe.position.set(.222*Math.sin(a),5.44+.222*Math.cos(a),-7.67)
    furniture.add(lobe)
  }
  for(const s of [-1,1])box(furniture,trim,s*.316,5.73,-7.68,.026,.43,.036).rotation.z=-s*.55
  const ladder=group(furniture,3.19,.026,-6.55)
  ladder.rotation.x=-.226
  for(const s of [-1,1]){
    box(ladder,wood,.324*s,2.79,0,.074,5.58,.1)
    for(const y of [.07,4.91,5.45])box(ladder,gold,.324*s,y,0,.08,.083,.108)
  }
  for(let j=0;j<16;j++)box(ladder,wood,0,.28+.328*j,0,.606,.044,.118)
  for(const s of [-1,1]){
    box(ladder,dark,s*.324,.074,0,.092,.134,.127)
    for(let j=0;j<16;j++)box(ladder,trim,.324*s,.28+.328*j,.053,.029,.029,.013).rotation.z=pi/4
  }
  // The ink lives in page UV space, so it bends and darkens with the vellum.
  const rows=[426,552,678,804,930]
  function manuscript(left){
    const canvas=document.createElement('canvas')
    canvas.width=1024;canvas.height=1280
    const ctx=canvas.getContext('2d')
    const red='#7d2115',brown='#361b10'
    ctx.fillStyle='white';ctx.fillRect(0,0,1024,1280)
    ctx.textBaseline='middle'
    // Keep the natural joins in each word. Vary the angle and pressure by line.
    function write(msg,x,y,size,color=brown,align='center',face='Quill'){
      ctx.save()
      ctx.translate(x,y);ctx.rotate(.009*Math.sin(y*.04))
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=size+'px '+face+',Georgia,serif'
      const limit=align==='left'?(x===268?556:659):810
      ctx.fillText(msg,0,0,limit)
      ctx.restore()
    }
    function rule(y){
      ctx.strokeStyle='#a56435';ctx.lineWidth=2
      ctx.beginPath();ctx.moveTo(196,y);ctx.lineTo(470,y);ctx.moveTo(554,y);ctx.lineTo(828,y);ctx.stroke()
      write('✥',512,y,48,red)
    }
    if(left){
      write('Мастерская',512,154,69,red,'center','Rubric')
      write('kissme',512,276,132,brown)
      rule(385)
      // Rubricated initial, surrounded by the first two lines of the paragraph.
      ctx.fillStyle=red;ctx.fillRect(113,450,118,131)
      ctx.strokeStyle='#bf8741';ctx.lineWidth=4;ctx.strokeRect(120,457,104,117)
      write('Я',172,520,105,'#ffe4a9','center','Rubric')
      write('делаю сайты и веб-сервисы,',257,480,49,brown,'left')
      write('создаю 3D-модели и анимацию.',257,553,49,brown,'left')
      const lines=['Могу провести проект от первого','эскиза до запуска или взять','отдельную часть работы —','например, собрать 3D-сцену.']
      lines.forEach((line,i)=>write(line,512,667+i*76,55))
      write('Написать мне',512,1070,64,red)
      ctx.fillStyle=red;ctx.fillRect(323,1110,378,2)
    }else{
      write('Ремёсла',512,211,118,red,'center','Rubric')
      rule(313)
      controls.slice(1).forEach((button,i)=>{
        const y=rows[i]
        write(button.firstElementChild.textContent,183,y,46,red,'center','Georgia')
        write(button.lastChild.textContent,268,y,69,brown,'left')
        ctx.fillStyle='#915031';ctx.fillRect(235,y-24,2,48)
        write('❧',851,y,49,red,'center','Georgia')
        if(i<4){ctx.fillStyle='#d5b592';ctx.fillRect(156,y+64,714,1.7)}
      })
      write('Сроки и стоимость обсудим лично',512,1095,45,brown)
    }
    const ink=new T.CanvasTexture(canvas)
    ink.colorSpace=T.SRGBColorSpace;ink.anisotropy=maps.folio.anisotropy
    return ink
  }
  // The penumbra sharpens as the binding reaches the tilted oak surface.
  const shadow=new T.Mesh(new T.PlaneGeometry(1.10,.733),new T.ShaderMaterial({
    uniforms:{landing:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 point;
      void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 point;
      uniform float landing;
      void main(){
        vec2 delta=point+vec2(.22,.018)*(1.-landing);
        float dist=length(max(abs(delta)-vec2(.445,.28),0.));
        float blur=mix(.17,.052,landing);
        gl_FragColor=vec4(.018,.006,.003,.83*landing*(1.-smoothstep(0.,blur,dist)));
      }`
  }))
  shadow.userData.live=true
  shadow.position.z=-.046;rest.add(shadow)
  batch(furniture)
  const book=group(parent),leaves=[]
  for(const sign of [-1,1]){
    const hinge=group(book)
    const binding=group(hinge)
    box(binding,leather,sign*.229,0,-.041,.458,.585,.016)
    box(binding,edges,sign*.22,0,-.021,.44,.558,.027)
    for(let j=0;j<5;j++)box(binding,j%2?edges:gold,sign*.221,0,-.033+j*.005,.442+j*.0006,.559,.002)
    for(const y of [-.253,.253])box(binding,gold,sign*.228,y,-.05,.391,.005,.002)
    for(const x of [.036,.42])box(binding,gold,sign*x,0,-.05,.005,.51,.002)
    box(binding,gold,sign*.23,0,-.05,.134,.134,.003).rotation.z=pi/4
    box(binding,leather,sign*.23,0,-.053,.109,.109,.003).rotation.z=pi/4
    for(const corner of [-1,1]){
      const cap=box(binding,gold,sign*.426,corner*.257,-.051,.043,.043,.003)
      cap.rotation.z=pi/4
      const rivet=new T.Mesh(new T.SphereGeometry(.009,7,4),gold)
      rivet.position.set(sign*.426,corner*.257,-.053)
      binding.add(rivet)
    }
    for(let k=0;k<12;k++){
      box(binding,gold,sign*.028,(k-5.5)*.042,-.051,.008,.019,.002).rotation.z=.28*sign
    }
    batch(binding)
    const paper=new T.ShaderMaterial({
      uniforms:{page:{value:maps.folio},ink:{value:manuscript(sign<0)},sideSign:{value:sign}},
      vertexShader:`
        varying vec2 st;
        varying vec3 pos;
        void main(){
          st=uv;vec4 p=modelViewMatrix*vec4(position,1.);
          pos=p.xyz;gl_Position=projectionMatrix*p;
        }
      `,
      fragmentShader:`
        varying vec2 st;
        varying vec3 pos;
        uniform sampler2D page,ink;
        uniform float sideSign;
        void main(){
          float u=sideSign>0.?st.x:1.-st.x;
          vec3 vellum=texture2D(page,st).rgb;
          vec2 hand=st;
          hand.y+=.0025*sin(st.x*6.+st.y*10.)+.00045*sin(st.x*41.+st.y*22.);
          hand.x+=.0007*sin(st.y*74.+st.x*22.);
          vec3 pigment=texture2D(ink,hand).rgb;
          float light=(1.-.83*exp(-u*19.)-.18*exp(-u*6.))*(.85+.19*sin(4.*u)+.12*st.y);
          vec3 surface=normalize(cross(dFdx(pos),dFdy(pos)));
          light*=.46+.67*max(0.,dot(surface,normalize(vec3(-.48,.38,1.))));
          light*=1.-.21*smoothstep(.94,1.,u);
          float fibre=fract(sin(dot(floor(st*vec2(1024.,1280.)),vec2(17.3,51.7)))*3237.5);
          float wear=smoothstep(.87,1.,u)*(.35+.65*fibre);
          float curl=smoothstep(.81,1.,u)*smoothstep(.33,.5,abs(st.y-.5));
          vellum*=vec3(1.,.994,.982)-vec3(.04,.11,.16)*wear;
          light*=1.-.16*curl+.09*curl*surface.y;
          float gilding=smoothstep(.68,.98,vellum.r-vellum.b+.35)*(1.-smoothstep(.04,.085,min(1.-u,min(st.y,1.-st.y))));
          vellum+=vec3(.085,.05,.012)*gilding;
          vec3 stain=mix(pigment,vec3(1.),.006+.025*fibre+.016*(1.-vellum.b));
          gl_FragColor=vec4(vellum*stain*vec3(1.,.91,.78)*light,1.);
          #include <colorspace_fragment>
        }`
    })
    const geo=new T.PlaneGeometry(1,1,64,12)
    const {position,uv}=geo.attributes
    for(let i=0;i<position.count;i++){
      const u=sign>0?uv.getX(i):1-uv.getX(i),v=uv.getY(i)-.5
      const curl=.008*u**7*(2*v)**6
      const rise=.031*Math.sin(pi*u**.61)+.002*u**5*Math.sin(6*v)+curl
        +.00072*Math.sin(21*v+u*6)*u**3
      position.setXYZ(i,sign*u*.444,v*.56,rise-.004)
    }
    const surface=new T.Mesh(geo,paper)
    hinge.add(surface)
    leaves.push({hinge,sign,surface})
  }
  const spine=box(book,leather,0,0,-.025,.046,.585,.044)
  for(const y of [-.246,-.20,.20,.246])box(spine,gold,0,y/.585,0,1.07,.022,1.07)
  const ribbon=group(leaves[1].hinge,.323,-.345,.024)
  ribbon.scale.set(.029,.134,.003)
  box(ribbon,leather,0,0,0,1,1,1)
  ribbon.rotation.z=.06
  for(const sign of [-1,1])box(ribbon,trim,sign*.38,0,.51,.041,.998,.08)
  batch(ribbon)
  let portrait=false,left=false,span
  function resize(aspect){
    portrait=aspect<1.02
    span=portrait?Math.max(.855,.493/aspect):Math.max(.738,1.08/aspect)
    switchPage.hidden=!portrait
    if(!portrait)left=false
    codex.classList.toggle('verso',left)
    controls.forEach((b,i)=>b.hidden=portrait&&(i===0)!==left)
    switchPage.textContent=left?'Ремёсла →':'← О мастере'
  }
  switchPage.onclick=()=>{
    left=!left
    resize(innerWidth/innerHeight)
    codex.dispatchEvent(new Event('pagechange'))
  }
  const point=new T.Vector3()
  function fly(time){
    const flight=smooth(15.235,15.69,time),pull=smooth(15.04,15.27,time)
    const open=smooth(15.32,15.68,time),land=smooth(15.49,15.755,time)
    shadow.material.uniforms.landing.value=smooth(15.46,15.755,time)
    shadow.visible=time>15.46
    const arc=Math.sin(pi*flight)*smooth(15.235,15.36,time)
    book.position.set(originX*(1-flight),1.772+.35*arc-(1.772-level)*land,
      -7.92+.66*pull+.88*flight+.37*arc)
    book.rotation.set(-pitch*land+.12*arc,-pi*(1-smooth(15.235,15.51,time)),.17*arc,'YXZ')
    for(const {hinge,sign} of leaves){
      hinge.rotation.y=-sign*(pi/2-.012)*(1-open)
      hinge.position.x=sign*.017*(1-open)
    }
    ribbon.visible=open>.12
    ribbon.scale.y=.134*open
    ribbon.position.y=-.278-.067*open
    spine.scale.x=.046+.086*(1-open)
    spine.position.z=-.025+.049*(1-open)
    return book.position
  }
  const frustum=new T.Frustum(),clip=new T.Matrix4()
  function project(camera,t){
    // The enclosing sphere of one instanced run spans both sides of the aisle.
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(parent.matrixWorld)
    frustum.setFromProjectionMatrix(clip)
    spines.count=0
    for(let i=cases.length-1;i>=0;i--){
      if(frustum.intersectsBox(cases[i].bounds)){
        spines.count=cases[i].end
        break
      }
    }
    if(Journey.studyTime(t)<15.89)return
    // Project transparent native controls from the same curved meshes as the ink.
    book.updateWorldMatrix(true,true)
    controls.forEach((button,i)=>{
      if(button.hidden)return
      const face=leaves[i?1:0].surface
      const v=.5-(i?rows[i-1]:1070)/1280
      point.set(i?.222:-.222,v*.56,.013).applyMatrix4(face.matrixWorld).project(camera)
      button.style.cssText='left:'+(1+point.x)*50+'%;top:'+(1-point.y)*50+'%;width:'+(.353/span*100)+'vh;height:'+(.054/span*100)+'vh'
    })
  }
  fly(0)
  return {resize,project,fly,get span(){return span},get offset(){return portrait?(left?-.222:.222):0}}
}
