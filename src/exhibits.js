window.setupExhibits=function(){
  const plan=document.querySelector('.plan')
  const links=Array.from(document.querySelectorAll('.stops a'))
  const ctx=plan.querySelector('canvas').getContext('2d')
  const rooms=Array.from(document.querySelectorAll('.room'))
  const points=[[160,398],[65,328],[255,254],[65,180],[255,106],[160,41]]
  const labels=['Главный вход','Парики ручной работы','Бухгалтерские услуги','Портфолио студии','Услуги и сроки','Контакты']
  const pins=[]
  let current=0
  ctx.scale(2,2)
  function stroke(d,width=1,color='#a98c58'){
    ctx.lineWidth=width
    ctx.strokeStyle=color
    ctx.stroke(new Path2D(d))
  }
  function tower(x,y){
    ctx.save()
    ctx.translate(x,y)
    ctx.fillStyle='#191611'
    for(const r of [10,6]){
      ctx.beginPath()
      ctx.arc(0,0,r,0,Math.PI*2)
      ctx.fill()
      ctx.stroke()
    }
    stroke('M-3 0H3M0 -3V3')
    ctx.restore()
  }
  function draw(destination){
    ctx.fillStyle='#b39a6c'
    ctx.clearRect(0,0,320,440)
    ctx.save()
    ctx.translate(52,58)
    for(const radius of [20,24]){
      ctx.beginPath()
      ctx.arc(0,0,radius,0,2*Math.PI)
      ctx.strokeStyle='#87683d'
      ctx.lineWidth=.8
      ctx.stroke()
    }
    for(let j=0;j<8;j++){
      const tip=j%2?15:31
      stroke('M-4 0L0 -'+tip+'L4 0Z',.9,'#cfab70')
      ctx.fill(new Path2D('M-4 0L0 -'+tip+'V0Z'))
      ctx.rotate(Math.PI/4)
    }
    ctx.restore()
    stroke('M130 376V75L113 57V25L137 7H183L207 25V57L190 75V376',3)
    stroke('M136 380V72L119 54V28L140 13H180L201 28V54L184 72V380')
    for(let y=73;y<370;y+=37){
      stroke('M136 '+y+'l48 37h-48l48 -37',.55,'#785d38')
      for(const x of [135,185])ctx.fillRect(x-3,y-3,6,6)
    }
    for(let i=1;i<=4;i++){
      const [x,y]=points[i]
      const sign=x>160?1:-1
      const house=Regalia.houses[i-1]
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(-sign,1)
      const outline='M65 -12H44V-29H-30L-46 -14V14L-30 29H44V12H65'
      ctx.fillStyle=destination===i?house.cloth:'#1d1916'
      ctx.fill(new Path2D(outline))
      stroke(outline,2.4)
      stroke('M64 -8H39V-24H-28L-41 -11V11L-28 24H39V8H64')
      tower(43,-29)
      tower(43,29)
      ctx.restore()
    }
    for(let i=0;i<8;i++)stroke('M134 '+(374+i*6)+'h52',1,'#896e48')
    tower(125,382)
    tower(195,382)
    const [fromX,fromY]=points[current]
    const [toX,toY]=points[destination]
    if(destination!==current){
      ctx.setLineDash([3,4])
      stroke('M'+fromX+' '+fromY+'H160V'+toY+'H'+toX,2,'#efcb83')
      ctx.setLineDash([])
    }
    for(const [i,pin] of pins.entries()){
      pin.classList.toggle('here',i===current)
      pin.setAttribute('aria-current',i===current?'location':'false')
      pin.classList.toggle('chosen',i===destination)
      links[i].classList.toggle('chosen',i===destination && i!==current)
    }
  }
  for(const [i,link] of links.entries()){
    const name=link.textContent.trim()
    link.dataset.name=name
    const caption=document.createElement('span')
    caption.textContent=name
    const detail=document.createElement('small')
    detail.textContent=labels[i]
    caption.append(detail)
    link.lastChild.replaceWith(caption)
    const pin=document.createElement('button')
    pin.type='button'
    pin.className='pin'
    pin.style.left=points[i][0]/3.2+'%'
    pin.style.top=points[i][1]/4.4+'%'
    pin.setAttribute('aria-label',name)
    pin.tabIndex=-1
    pin.onclick=()=>link.click()
    if(i>0&&i<5){
      const die=document.createElement('canvas')
      die.width=die.height=200
      const ink=die.getContext('2d')
      ink.translate(100,100)
      Regalia.engrave(ink,i-1)
      pin.title=name+' · '+Regalia.houses[i-1].name
      pin.style.backgroundColor=Regalia.houses[i-1].cloth
      pin.append(die)
      if(i<=rooms.length){
        const seal=document.createElement('canvas')
        seal.width=seal.height=200
        seal.setAttribute('aria-hidden','true')
        seal.className='seal'
        seal.style.backgroundColor=Regalia.houses[i-1].cloth
        seal.getContext('2d').drawImage(die,0,0)
        rooms[i-1].querySelector('.caption').append(seal)
      }
    }else{
      pin.textContent=i===0?'♜':'♛'
      pin.title=name
    }
    pins.push(pin)
    plan.append(pin)
    for(const el of [pin,link]){
      el.addEventListener('pointerenter',()=>draw(i))
      el.addEventListener('focus',()=>draw(i))
      el.addEventListener('pointerleave',()=>draw(current))
      el.addEventListener('blur',()=>draw(current))
    }
  }
  function locate(index){
    current=index
    document.querySelector('#map .location').textContent='Вы здесь · '+links[index].dataset.name
    draw(index)
  }

  const dialog=document.querySelector('#viewer')
  const port=dialog.querySelector('.view-port')
  const photo=port.querySelector('img')
  const zoom=dialog.querySelector('.zoom')
  const plates=rooms.map((room,i)=>{
    const button=document.createElement('button')
    button.setAttribute('aria-label',room.querySelector('h2').textContent)
    button.title=button.getAttribute('aria-label')
    const thumb=room.querySelector('img').cloneNode()
    thumb.alt=''
    button.append(thumb)
    button.onclick=()=>show(i)
    dialog.querySelector('.plates').append(button)
    return button
  })
  let index=0
  function magnify(enlarge,x=.5,y=.5){
    port.classList.toggle('enlarged',enlarge)
    port.setAttribute('aria-label',enlarge?'Увеличенное изображение. Прокрутите, чтобы рассмотреть детали':'Изображение проекта')
    zoom.setAttribute('aria-pressed',String(enlarge))
    zoom.textContent=enlarge?'Целиком':'Увеличить'
    port.scrollLeft=x*port.scrollWidth-port.clientWidth/2
    port.scrollTop=y*port.scrollHeight-port.clientHeight/2
  }
  function show(i){
    drag=null
    index=(i+rooms.length)%rooms.length
    const room=rooms[index]
    plates.forEach((plate,n)=>plate.setAttribute('aria-pressed',String(n===index)))
    dialog.style.setProperty('--cloth',Regalia.houses[index].cloth)
    dialog.style.setProperty('--thread',Regalia.houses[index].metal)
    const original=room.querySelector('img')
    photo.alt=original.alt
    photo.src=original.src
    dialog.querySelector('h2').textContent=room.querySelector('h2').textContent
    dialog.querySelector('p').textContent=original.alt
    dialog.querySelector('a').href=room.querySelector('.projection').href
    magnify(false)
    photo.animate?.([{opacity:.45},{opacity:1}],matchMedia('(prefers-reduced-motion: reduce)').matches?0:230)
  }
  dialog.querySelector('.prev').onclick=()=>show(index-1)
  dialog.querySelector('.next').onclick=()=>show(index+1)
  zoom.onclick=()=>magnify(!port.classList.contains('enlarged'))
  photo.draggable=false
  let drag
  port.onpointerdown=e=>{
    if(e.pointerType!=='mouse'||!port.classList.contains('enlarged'))return
    drag={x:e.clientX,y:e.clientY,left:port.scrollLeft,top:port.scrollTop}
    photo.setPointerCapture(e.pointerId)
  }
  port.onpointermove=e=>{
    if(!drag)return
    port.scrollLeft=drag.left+drag.x-e.clientX
    port.scrollTop=drag.top+drag.y-e.clientY
  }
  port.onpointercancel=()=>{drag=null}
  photo.onclick=e=>{
    const moved=drag && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4
    drag=null
    if(moved)return
    const rect=photo.getBoundingClientRect()
    magnify(!port.classList.contains('enlarged'),(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height)
  }
  let swipe
  port.addEventListener('touchstart',e=>{
    swipe=e.touches.length===1 && !port.classList.contains('enlarged')?e.touches[0]:null
  },{passive:true})
  port.addEventListener('touchend',e=>{
    if(!swipe)return
    const dx=e.changedTouches[0].clientX-swipe.clientX
    const dy=e.changedTouches[0].clientY-swipe.clientY
    swipe=null
    if(Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(dy)){
      e.preventDefault()
      show(index+(dx<0?1:-1))
    }
  },{passive:false})
  dialog.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||port.classList.contains('enlarged'))return
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      show(index+(e.key==='ArrowLeft'?-1:1))
    }
  }
  return {locate,view:room=>show(rooms.indexOf(room))}
}
