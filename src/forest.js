// The trees frame the original camera frustum. Their world positions remain
// fixed throughout the dolly so that the viewer can actually pass them.
window.buildForest=function(scene, maps) {
  const T=THREE
  const group=new T.Group()
  scene.add(group)
  const fly=buildRooks(group)
  const plane=new T.PlaneGeometry(1,1,6,3)
  function branch(z,tint){
    const material=new T.MeshBasicMaterial({map:maps.boughs,color:tint,transparent:true,
      fog:false,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,alphaTest:.02})
    // Curve the lower trunk out of the field of view, including on phones.
    const treeShape=new T.PlaneGeometry(1,1,6,25)
    const p=treeShape.attributes.position
    for(let i=0;i<p.count;i++){
      const v=.5-p.getY(i)
      p.setX(i,p.getX(i)-Journey.smooth(.48,.99,v)*.41)
    }
    const tree=new T.Mesh(treeShape,material)
    tree.position.z=z
    tree.renderOrder=8
    group.add(tree)
    return tree
  }
  const left=branch(35.6,0x878891),right=branch(29.6,0x7d7e87)
  function frame(tree,side,width,height,top,margin,horizon){
    const u=(Journey.pose(0)[2]-tree.position.z)/818
    tree.scale.set(-side*height*u,height*u,1)
    tree.position.x=side*(width*.62+margin-height*.5)*u
    tree.position.y=1.2+(horizon-top-height*.5)*u
  }
  function resize(aspect){
    const height=Math.min(941,1672/aspect), width=height*aspect
    const horizon=height/2+270+height*.19
    const near=Math.min(height*1.35,width*.61)
    frame(left,-1,width,near,-near*.165,near*.12,horizon)
    frame(right,1,width,near*.74,-near*.134,near*.143,horizon)
    right.rotation.z=.12
  }
  // Bake band-limited noise once. Thin overlapping banks live on both
  // sides of the parapet and drift past one another in camera space.
  const map=document.createElement('canvas')
  map.width=512;map.height=192
  const ctx=map.getContext('2d')
  const pixels=ctx.createImageData(512,192)
  let seed=414735
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const data=Float32Array.from({length:65536},random)
  function noise(x,y){
    const a=Math.floor(x),b=Math.floor(y),p=a+b*256
    x-=a;y-=b
    x=x*x*(3-2*x);y=y*y*(3-2*y)
    return (data[p]*(1-x)+data[p+1]*x)*(1-y)+(data[p+256]*(1-x)+data[p+257]*x)*y
  }
  for(let i=0;i<512*192;i++){
    const u=(i%512)/512,v=(i>>9)/192
    let x=u*5,y=v*3,d=0
    for(let k=0;k<6;k++){
      d+=(noise(x,y)-.5)*Math.pow(.58,k)
      x=x*2+1.5;y=y*2+2
    }
    const edge=Math.max(0,1-(u*2-1)**2-(v*2-1)**2)
    pixels.data.set([145,169,196,255*edge**1.6*Math.max(0,.36+d*1.14)],i*4)
  }
  ctx.putImageData(pixels,0,0)
  const texture=new T.CanvasTexture(map)
  texture.colorSpace=T.SRGBColorSpace
  // All mist banks share one back-to-front pass. The shader advects each layer in world space.
  const mist=new T.ShaderMaterial({
    side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    uniforms:{bank:{value:texture},seconds:{value:0}},
    vertexShader:`
      uniform float seconds;
      varying vec2 st;
      varying float strength;
      varying float altitude;
      void main(){
        vec3 centre=instanceMatrix[3].xyz;
        vec2 size=vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        float z=cameraPosition.z;
        float phase=centre.z*sign(centre.x)*2.15;
        vec2 drift=vec2(.105*sin(phase+seconds*.13),.085*sin(phase+seconds*.17));
        vec3 p=centre+vec3(position.xy*size+abs(size)*drift,0.);
        p.y+=.13*(p.x-centre.x)*sin(phase)+.095*size.y*sin(7.*uv.x+seconds*.19+phase);
        strength=instanceColor.r*smoothstep(.2,max(1.,abs(size.x)*.15),z-centre.z);
        altitude=smoothstep(4.,20.,centre.y);
        st=uv+.045*sin(uv.yx*6.+seconds*.22+phase)*uv*(1.-uv)*4.;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D bank;
      uniform float seconds;
      varying vec2 st;
      varying float strength;
      varying float altitude;
      void main(){
        vec4 cloud=texture2D(bank,st);
        vec3 tint=mix(cloud.rgb,vec3(.16,.236,.34),altitude);
        gl_FragColor=vec4(tint,cloud.a*strength);
        #include <colorspace_fragment>
      }`
  })
  const layers=[[-26,31,34,65,21,.39],[-9,21,24,49,12,.41],
    [-2,21,15,36,14,.23],[4,19,5.6,33,12,.27],[14,12,1.1,26,6,.23],
    [26,10,1.4,22,4,.19],[37,6,.65,15,3,.23],[46,3,.66,9,1.7,.26],[51,1.6,.73,5.6,1.25,.18]]
  const banks=new T.InstancedMesh(plane,mist,layers.length*2)
  banks.frustumCulled=false
  banks.renderOrder=2
  group.add(banks)
  layers.forEach(([z,x,y,w,h,opacity],j)=>{
    for(const s of [-1,1]){
      const i=j*2+(s+1)/2
      banks.setMatrixAt(i,new T.Matrix4().makeScale(w*s,h*s,1).setPosition(s*x,y,z+s*.24))
      banks.setColorAt(i,new T.Color(opacity,0,0))
    }
  })
  function update(z,time){
    group.visible=z>2
    if(!group.visible)return
    fly(time)
    mist.uniforms.seconds.value=time
    banks.count=layers.length*2
    while(banks.count && layers[banks.count/2-1][0]>z+.04)banks.count-=2
  }
  return {resize,update}
}

// A single dynamic mesh keeps the flock to one draw call. Each wing has
// separate shoulder, wrist, and primary feathers with a delayed upstroke.
window.buildRooks=function(parent){
  const T=THREE
  const birds=[
    [-1.9,.3,2,.71],[-.5,.15,-1,.89],[.1,.86,0,.66],[1.1,-.14,-3,.82],
    [2,.67,-2,.59],[2.8,-.36,1,.77],[4.2,.18,-2,.61],[5.3,-.45,0,.5]
  ]
  const shape=new T.BufferGeometry()
  const positions=new T.BufferAttribute(new Float32Array(birds.length*2*8*9),3)
  positions.setUsage(T.DynamicDrawUsage)
  shape.setAttribute('position',positions)
  const flock=new T.Mesh(shape,new T.MeshBasicMaterial({color:0x080c12,side:T.DoubleSide,fog:false}))
  flock.frustumCulled=false
  parent.add(flock)
  return function fly(seconds){
    let vertex=0
    for(const [offset,height,depth,scale] of birds){
      const size=scale*1.38
      const phase=seconds*4.4+offset*2.7
      const arc=seconds*.174+offset*.048
      const x=30*Math.sin(arc-1.04)+offset
      const z=depth+5*Math.cos(arc)
      const y=24.6+height+2.6*Math.sin(arc*2)+.11*Math.cos(phase)
      const glide=.58+.42*Math.cos(arc*4)
      const wrist=.05+glide*.25*Math.sin(phase)
      const tip=wrist+glide*.32*Math.sin(phase-.9)
      for(const side of [-1,1]){
        function point(span,lift,sweep){
          positions.setXYZ(vertex++,x+size*(side*span*.76+sweep*.62),
            y+size*(lift+.19*span*side*Math.sin(arc)),z+size*(sweep*.76-side*span*.62))
        }
        point(0,.07,.21);point(.098,-.025,-.08);point(0,-.09,-.45)
        point(0,0,.08);point(.34,wrist,.085);point(.31,wrist,-.23)
        point(0,0,.08);point(.31,wrist,-.23);point(0,-.055,-.19)
        for(let feather=0;feather<5;feather++){
          const sweep=.09-feather*.07
          point(.31,wrist,sweep)
          point(.71-feather*.045,tip-feather*.02,sweep-.19)
          point(.31,wrist,sweep-.115)
        }
      }
    }
    positions.needsUpdate=true
  }
}
