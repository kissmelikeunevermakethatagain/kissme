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
  const cover=block(leather,0,0,-.18)
  const rim=block(brass,0,0,-.13)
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
          float gutter=1.-(1.-single)*(.6*exp(-u*15.)+.18*exp(-u*4.));
          float light=.87-.92*dot(uv-.5,uv-.5);
          vec3 c=texture2D(page,uv).rgb*vec3(1.,.88,.73)*light*gutter;
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`
    })
    const page=new T.Mesh(new T.PlaneGeometry(1,1,40,1),paper)
    book.add(page)
    leaves.push({page,sign,stack:Array.from({length:6},(_,i)=>
      block(i%2?brass:wood,0,0,-.11+i*.021))})
  }
  const ribbon=block(leather,0,0,.09)
  let width,height,distance
  function resize(aspect){
    const single=aspect<1
    const span=6.6
    const fov=66+Math.max(0,1.25-aspect)*14
    distance=span/(2*Math.tan(fov*Math.PI/360))
    width=span*Math.min(single?.855*aspect:.8*aspect,innerHeight<500?1.16:1.058)
    height=span*Math.min(single?Math.min(.69,aspect*1.43):.63,innerHeight<500?.58:.69)
    const center=3.05+span*.0575
    book.position.set(0,center,-5.9-distance)
    cover.scale.set(width+.24,height+.21,.12)
    rim.scale.set(width+.18,height+.15,.027)
    desk.scale.set(width*.73,center,.48)
    desk.position.y=-center*.5
    lip.scale.set(width+.36,.135,.48)
    lip.position.y=-height/2-.16
    foot.scale.set(width*.84,.21,.78)
    foot.position.y=.105-center
    ribbon.visible=!single
    ribbon.scale.set(.105,.63,.024)
    ribbon.position.set(.09,-height/2-.29,.28)
    for(const {page,sign,stack} of leaves){
      const {position,uv}=page.geometry.attributes
      page.material.uniforms.single.value=+single
      for(let i=0;i<position.count;i++){
        const u=sign>0?uv.getX(i):1-uv.getX(i)
        const arch=single?0:.145*Math.sin(Math.PI*u**.65)-.045*u
        position.setXYZ(i,sign*u*width/2,(uv.getY(i)-.5)*height+arch*.41,arch+.056)
      }
      position.needsUpdate=true
      page.geometry.computeBoundingSphere()
      stack.forEach((layer,i)=>{
        layer.scale.set(width/2+.07-i*.01,height+.11-i*.018,.021)
        layer.position.x=sign*(width/4+.028-.005*i)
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
