// The trees frame the original camera frustum. Their world positions remain
// fixed throughout the dolly so that the viewer can actually pass them.
window.buildForest=function(scene, maps) {
  const T=THREE
  const group=new T.Group()
  scene.add(group)
  const fly=buildRooks(group)
  const plane=new T.PlaneGeometry(1,1)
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
  const left=branch(43,0x878891),right=branch(37,0x7d7e87)
  function frame(tree,side,width,height,top,margin,horizon){
    const u=(54-tree.position.z)/900
    tree.scale.set(-side*height*u,height*u,1)
    tree.position.x=side*(width*.5+margin-height*.5)*u
    tree.position.y=1.2+(horizon-top-height*.5)*u
  }
  function resize(aspect){
    const height=Math.min(941,1672/aspect), width=height*aspect
    const horizon=height/2+270
    const near=Math.min(height*1.22,width*.49)
    frame(left,-1,width,near,-near*.069,near*.12,horizon)
    frame(right,1,width,near*.74,-near*.082,near*.143,horizon)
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
    pixels.data.set([156,181,209,255*edge**1.7*Math.max(0,.39+d*.96)],i*4)
  }
  ctx.putImageData(pixels,0,0)
  const texture=new T.CanvasTexture(map)
  texture.colorSpace=T.SRGBColorSpace
  const layers=[]
  for(const s of [-1,1]){
    for(const [z,x,y,w,h,opacity] of [[2,25,5,50,14,.32],[13,13,1.3,30,8,.35],[24,14,2,27,6.2,.36],[34,7,.6,19,4.6,.33],[43,5,1.05,12,2.4,.31],[48,2.4,.62,9,1.7,.32],[51,1.6,.73,5.6,1.25,.25]]){
      const mat=new T.MeshBasicMaterial({map:texture,forceSinglePass:true,fog:false,transparent:true,depthWrite:false})
      const bank=new T.Mesh(plane,mat)
      bank.scale.set(w*s,h*(s===1?1:-1),1)
      bank.position.set(s*x,y,z+s*.24)
      bank.rotation.z=.1*Math.sin(z*s)
      bank.material.side=T.DoubleSide
      bank.renderOrder=2
      group.add(bank)
      layers.push({bank,x:s*x,y,w,h,opacity,phase:z*s*2.15})
    }
  }
  function update(z,time){
    group.visible=z>2
    if(!group.visible)return
    fly(time)
    for(const {bank,x,y,w,h,opacity,phase} of layers){
      const distance=z-bank.position.z
      bank.visible=distance>.2
      if(!bank.visible)continue
      bank.position.x=x+w*.125*Math.sin(phase+time*(.095+.002*z))
      bank.position.y=y+h*.085*Math.sin(phase+time*.17)
      bank.material.opacity=opacity*Journey.smooth(.2,Math.max(1,w*.15),distance)
    }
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
