// The same engraved dies appear on the chamber standards and the floor plan.
window.Regalia=(()=>{
  const houses=[
    {cloth:'#78182b',metal:'#efbd7a',name:'Роза'},
    {cloth:'#144556',metal:'#d4d9bf',name:'Весы'},
    {cloth:'#3e2965',metal:'#e5cbfd',name:'Звезда'},
    {cloth:'#663613',metal:'#fbd594',name:'Перо'}
  ]
  const tau=Math.PI*2
  function engrave(ctx,index){
    const line=(path,solid=false)=>{
      const d=new Path2D(path)
      if(solid)ctx.fill(d)
      else ctx.stroke(d)
    }
    function circle(r){
      ctx.beginPath()
      ctx.arc(0,0,r,0,tau)
      ctx.stroke()
    }
    ctx.save()
    ctx.fillStyle=ctx.strokeStyle=houses[index].metal
    ctx.lineWidth=2
    circle(91)
    circle(96)
    for(let i=0;i<24;i++){
      ctx.rotate(tau/24)
      line(i%3?'M-2 86L0 81L2 86Z':'M-4 87L0 74L4 87Z',true)
    }
    ctx.lineWidth=3
    if(index===0){
      for(let i=0;i<5;i++){
        ctx.rotate(tau/5)
        line('M0 -54 Q-19 -78 -34 -48 Q-43 -24 -13 -13 L0 -23 L13 -13 Q43 -24 34 -48 Q19 -78 0 -54Z')
        line('M0 -35 Q-10 -53 -22 -48 Q-31 -35 -6 -20Z',true)
        line('M29 -40L44 -60L41 -27Z',true)
      }
      circle(13)
      circle(6)
    }else if(index===1){
      line('M0 -66L6 -41L0 31L-6 -41ZM0 18L-10 44L-34 51H34L10 44Z',true)
      for(const side of [-1,1]){
        ctx.save()
        ctx.scale(side,1)
        line('M0 -34Q14 -47 44 -23L52 -27M44 -23L23 15H65Z')
        line('M20 15Q44 51 68 15Z',true)
        ctx.restore()
      }
    }else if(index===2){
      circle(44)
      circle(29)
      for(let i=0;i<8;i++){
        ctx.rotate(tau/8)
        const tip=i%2?70:48
        line('M0 -'+tip+'L-9 -20L0 -7Z',true)
        line('M0 -'+tip+'L9 -20L0 -7Z')
      }
    }else{
      line('M-49 58Q-15 6 47 -57M-32 35Q-40 -34 54 -64Q53 -39 43 -24L25 -20L39 -18L25 -1L13 1L22 5Q5 20 -28 27')
      for(let i=0;i<5;i++)line('M'+(-23+i*11)+' '+(16-i*12)+'l4 -21')
      line('M-10 45L0 29H28L40 45V58H-10ZM1 23H28V28H1Z',true)
    }
    ctx.restore()
  }
  function textile(index){
    const canvas=document.createElement('canvas')
    canvas.width=256
    canvas.height=1024
    const ctx=canvas.getContext('2d')
    const house=houses[index]
    ctx.fillStyle=house.cloth
    ctx.fillRect(0,0,256,1024)
    ctx.fillStyle=ctx.strokeStyle=house.metal
    for(let y=0;y<960;y+=64){
      for(let x=0;x<260;x+=64){
        ctx.globalAlpha=.086
        ctx.fill(new Path2D('M'+x+' '+y+'q3 28 32 32q-29 3 -32 32q-3 -29 -32 -32q29 -4 32 -32'))
      }
      ctx.globalAlpha=.74
      for(const x of [15,241]){
        ctx.fill(new Path2D('M'+x+' '+y+'l5 26 -5 20 -5 -20Z'))
      }
    }
    ctx.globalAlpha=.94
    for(const gap of [6,23,28]){
      ctx.lineWidth=gap===23?3:1
      ctx.stroke(new Path2D('M'+gap+' 0V'+(885-gap)+'L128 '+(1017-gap*2)+'L'+(256-gap)+' '+(885-gap)+'V0'))
    }
    ctx.fillStyle='#080505'
    ctx.globalAlpha=.16
    for(let line=0;line<1024;line+=3)ctx.fillRect(0,line,256,1)
    ctx.globalAlpha=.094
    for(let line=1;line<256;line+=2)ctx.fillRect(line,0,1,1024)
    ctx.fillStyle=house.metal;ctx.globalAlpha=.94
    ctx.translate(128,466)
    engrave(ctx,index)
    for(const side of [1,-1]){
      ctx.save()
      ctx.scale(1,side)
      ctx.lineWidth=2
      ctx.stroke(new Path2D('M-85 36Q-73 92 0 139Q73 92 85 36M0 96V348M-8 180L0 306L8 180L0 139Z'))
      ctx.fill(new Path2D('M0 96L-11 125L0 169L11 125ZM0 306L-6 334L0 373L6 334Z'))
      for(let j=0;j<4;j++){
        ctx.translate(0,50)
        ctx.stroke(new Path2D('M0 145Q-11 123 -38 114Q-82 103 -65 80Q-50 70 -49 92M0 145Q11 123 38 114Q82 103 65 80Q50 70 49 92'))
      }
      ctx.restore()
    }
    const texture=new THREE.CanvasTexture(canvas)
    texture.colorSpace=THREE.SRGBColorSpace
    texture.anisotropy=4
    return texture
  }
  function install(halls,chapels,rooms,maps,mesh,batch,metal){
    const T=THREE
    const cloth=new T.PlaneGeometry(1,1,44,18)
    const {position,uv}=cloth.attributes
    const colors=[]
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      const phase=u*tau*3.5+Math.sin(5*v+u*3)*.4+.32*(1-v)*Math.sin(9*u+4*v)
      const fold=Math.sin(phase)+.37*Math.sin(phase*2.1)+.14*Math.sin(phase*3.9+v*5.)
      const hem=(Math.abs(u-.5)*.32+.007*Math.sin(u*59))*(1-v)**5
      const gather=.011*(1.-Math.cos(u*tau*5))*v**9
      const curl=.042*Math.sin(u*12+v*2)*(1-v)**4
      position.setXYZ(i,u-.5+.009*Math.sin(v*9)*(1-v),v-1+hem-gather,.074*fold*(1-.83*v**8)+.07*(1-v)+curl)
      const light=(.42+.26*Math.cos(phase)+.12*Math.sin(phase*2))*(.58+.55*Math.sin(v*3.14))
      const edge=Math.abs(u-.5)**12*4096
      const shade=light*(1-.34*v**11)
      colors.push(shade+.068*edge,shade*.93+.046*edge,shade*.87+.026*edge)
    }
    cloth.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const fittings=new T.Group()
    halls.add(fittings)
    rooms.forEach(({side,z},index)=>{
      const fabric=new T.MeshBasicMaterial({map:textile(index),vertexColors:true,side:T.DoubleSide})
      function hang(parent,hardware,x,y,depth,angle,size){
        const banner=mesh(parent,cloth,fabric,x,y,depth,angle)
        banner.scale.set(size,size*3.94,size)
        const rod=new T.Group()
        hardware.add(rod)
        rod.position.set(x,y,depth)
        rod.rotation.y=angle
        rod.scale.setScalar(size)
        mesh(rod,new T.CylinderGeometry(.033,.033,1.38,8),metal).rotation.z=Math.PI/2
        for(let i=0;i<=5;i++){
          const hoop=mesh(rod,new T.TorusGeometry(.048,.008,4,10),metal,i*.2-.5,-.019,0)
          hoop.rotation.y=Math.PI/2
        }
        for(const s of [-1,1]){
          mesh(rod,new T.OctahedronGeometry(.096),metal,s*.72,0,0)
          mesh(rod,new T.CylinderGeometry(.047,.047,.095,8),metal,s*.58,0,0).rotation.z=Math.PI/2
          mesh(rod,new T.CylinderGeometry(.012,.012,2.7,5),metal,s*.5,1.33,0)
        }
        mesh(rod,new T.OctahedronGeometry(.055),metal,0,-3.95,.1)
        mesh(rod,new T.CylinderGeometry(.019,.052,.18,8),metal,0,-4.065,.1)
      }
      hang(halls,fittings,-side*4.04,6.44,z-3.38,side*.45,1.02)
      const trim=new T.Group()
      chapels[index].add(trim)
      for(const s of [-1,1])hang(chapels[index],trim,s*4.43,5.86,-11.23,-s*.42,1.08)
      batch(trim)
    })
    batch(fittings)
  }
  return {houses,engrave,install}
})()
