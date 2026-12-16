// Room IV. Both folios are curved meshes. The type and service controls
// follow the book's projection and stay accessible to keyboards and readers.
window.buildBook=function(parent,maps){
  const T=THREE, text=document.querySelector('.codex')
  const book=new T.Group()
  parent.add(book)
  const leather=new T.MeshBasicMaterial({map:maps.runner,color:0x903a2d})
  const wood=new T.MeshBasicMaterial({map:maps.gate,color:0x977452})
  const brass=new T.MeshBasicMaterial({map:maps.limestone,color:0xe3aa59})
  function block(material,x,y,z){
    const part=new T.Mesh(new T.BoxGeometry(1,1,1),material)
    part.position.set(x,y,z)
    book.add(part)
    return part
  }
  // Each leaf bends away from the seam. The lower leaves fan out over the boards.
  function sheet(material){
    const mesh=new T.Mesh(new T.PlaneGeometry(1,1,material.isShaderMaterial ? 52 : 32,material.isShaderMaterial ? 8 : 3),material)
    book.add(mesh)
    return mesh
  }
  function bend(mesh,sign,single,depth,overhang){
    const {position,uv}=mesh.geometry.attributes
    if(depth && !mesh.geometry.attributes.color){
      mesh.geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(position.count*3),3))
    }
    const shade=mesh.geometry.attributes.color
    for(let i=0;i<position.count;i++){
      const u=sign>0?uv.getX(i):1-uv.getX(i)
      const v=uv.getY(i)-.5
      const ridge=single ? .055*(1-u*u):.34*Math.sin(Math.PI*u**.63)
      const curl=.038*u**5*Math.sin(v*6+depth*7)
      const rise=ridge*(1-depth*.65)+curl
      const x=sign*u*(width/2+overhang)
      const y=v*(height+overhang*.65)+rise*(.61-.48*v)-depth*.34
      if(shade){
        const light=single ? .86: .42+.56*Math.sin(Math.PI*u**.6)
        shade.setXYZ(i,light,light,light)
      }
      position.setXYZ(i,x,y,rise-depth*.36-.21*v)
    }
    if(shade) shade.needsUpdate=true
    position.needsUpdate=true
    mesh.geometry.computeBoundingSphere()
  }
  const layers=[leather,brass,leather]
  for(let i=0;i<17;i++){
    const tone=.32+.036*i+(i%3===0?.12:0)
    layers.push(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(0xecc088).multiplyScalar(tone)}))
  }
  const desk=block(wood,0,0,-.36)
  const lip=block(wood,0,0,0)
  const foot=block(brass,0,0,-.22)
  const leaves=[]
  for(const sign of [-1,1]){
    const paper=new T.ShaderMaterial({
      uniforms:{page:{value:maps.folio},direction:{value:sign},single:{value:0}},
      vertexShader:`
        varying vec2 st;
        void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader:`
        uniform sampler2D page;
        uniform float direction,single;
        varying vec2 st;
        void main(){
          vec2 uv=st;
          if(single>.5)uv.x=st.x*.5+(direction>0.?.5:0.);
          float u=direction>0.?st.x:1.-st.x;
          float spine=(1.-single)*(.77*exp(-u*19.)+.17*exp(-u*6.));
          float ridge=single>.5?1.:.84+.22*sin(3.9*u+direction*.4);
          float gutter=(1.-spine)*ridge;
          float light=.89-.95*dot(uv-.5,uv-.5)+.08*uv.y;
          light+=.14*exp(-pow(abs(u-.31)*7.,2.))*(1.-single);
          light*=1.-.21*smoothstep(.92,1.,u);
          // Bounce light on the reading area, retaining the crease and worn edges.
          vec2 border=min(uv,1.-uv);
          float writing=smoothstep(.02,.105,min(border.x,border.y));
          float exposure=mix(light*gutter,max(light*gutter,.99),writing);
          vec3 c=texture2D(page,uv).rgb*vec3(1.,.88,.73)*exposure;
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`
    })
    const page=sheet(paper)
    leaves.push({page,sign,stack:layers.map(sheet)})
  }
  const silk=new T.PlaneGeometry(.19,.77,10,12)
  const {position,uv}=silk.attributes
  const dye=new T.BufferAttribute(new Float32Array(position.count*3),3)
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i), v=uv.getY(i)
    const notch=.12*(1-v)**3*(1-Math.abs(2*u-1))
    const fold=Math.sin(v*7)
    position.setXYZ(i,(u-.5)*.19+.08*(1-v),v*.77+notch,.038*fold)
    const tint=new T.Color(Math.abs(u-.5)<.39?0x96132a:0xb77c38)
    tint.multiplyScalar(.63+.31*fold)
    dye.setXYZ(i,tint.r,tint.g,tint.b)
  }
  silk.setAttribute('color',dye)
  const ribbon=new T.Mesh(silk,new T.MeshBasicMaterial({vertexColors:true}))
  book.add(ribbon)
  let width,height,distance
  function resize(aspect){
    const single=aspect<1
    const span=6.6
    const fov=66+Math.max(0,1.25-aspect)*14
    distance=span/(2*Math.tan(fov*Math.PI/360))
    width=span*Math.min(single ? .855*aspect:.8*aspect,innerHeight<500?1.16:1.058)
    height=span*Math.min(single?Math.min(.69,aspect*1.43):.63,innerHeight<500?.58:.69)
    const center=3.05+span*.0575
    book.position.set(0,center,-5.9-distance)
    desk.scale.set(width*.73,center,.48)
    desk.position.set(0,-center*.5,-.76)
    lip.scale.set(width+.36,.135,.48)
    lip.position.set(0,-height/2-.52,-.4)
    foot.scale.set(width*.84,.21,.78)
    foot.position.y=.105-center
    ribbon.visible=!single
    ribbon.position.set(width*.205,-height/2-.68,.43)
    for(const {page,sign,stack} of leaves){
      page.material.uniforms.single.value=+single
      bend(page,sign,single,0,0)
      stack.forEach((layer,i)=>{
        const depth=(layers.length-i)/layers.length
        const edge=i<3 ? .205-i*.018:.138*depth+.008*Math.sin(i*3.7)
        bend(layer,sign,single,depth,edge)
      })
    }
  }
  const anchor=new T.Vector3()
  function project(camera){
    book.getWorldPosition(anchor)
    const d=anchor.distanceTo(camera.position)
    anchor.project(camera)
    const pixels=innerHeight*camera.projectionMatrix.elements[5]/(2*distance)
    text.style.cssText='left:'+(1+anchor.x)*50+'%;top:'+(1-anchor.y)*50+'%;width:'+width*pixels+'px;height:'+height*pixels+'px;transform:scale('+distance/d+')'
  }
  return {resize,project}
}
