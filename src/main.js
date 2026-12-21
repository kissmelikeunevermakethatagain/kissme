(() => {
  const {smooth,stops,rooms}=Journey
  const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
  const root=document.documentElement
  const canvas=$('#world'),poster=$('#poster')
  const rail=$('.rail')
  const sections=all('.destination'),links=all('[data-go]')
  const exhibits=setupExhibits()
  const last=stops.length-1, duration=stops[last]
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const pause=$('.pause'), advance=$('.advance')
  let paused=reduce.matches
  let current=-1,world,unit,progress=0,sceneTime=0,target=0
  let lastFrame=performance.now(),lastDraw=-1,lastDust=-1,trip=null,lastMove=0
  let flat=false, motionLimited=reduce.matches
  const shortRoute=()=>motionLimited||flat
  const readScroll=()=>shortRoute()
    ? stops[Math.min(last,Math.max(0,Math.round(scrollY/unit)))]
    : Math.max(0,Math.min(duration,Journey.fromScroll(scrollY/unit)))
  const dust=$('#embers'),ctx=dust.getContext('2d')
  const rain=Array.from({length:5},()=>Array.from({length:38},()=>[Math.random(),Math.random()]))
  const particles=Array.from({length:94},()=>Array.from({length:5},()=>Math.random()))
  let pointerX=0,pointerY=0,driftX=0,driftY=0
  addEventListener('pointermove',ev=>{
    if(ev.pointerType==='touch')return
    pointerX=ev.clientX/innerWidth*2-1
    pointerY=1-ev.clientY/innerHeight*2
  },{passive:true})
  document.addEventListener('pointerleave',()=>{pointerX=pointerY=0})
  // Small backlit motes float above the model, with the brightest around the fires.
  function atmosphere(t,seconds){
    const w=dust.width,h=dust.height
    ctx.clearRect(0,0,w,h)
    ctx.globalCompositeOperation='lighter'

    if(t<2.35){
      const wind=.14+.055*Math.sin(seconds*.67)
      ctx.strokeStyle='#bcd6ef'
      ctx.lineWidth=.8
      // Share a path between raindrops on the same depth plane.
      for(let i=0;i<rain.length;i++){
        const depth=(i+.5)/rain.length
        const fall=seconds*(.29+.53*depth)+.16*t
        const streak=(.006+.018*depth)*h
        ctx.globalAlpha=(.05+.16*depth)*(1-smooth(1.45,2.35,t))
        ctx.beginPath()
        for(const [u,v] of rain[i]){
          const y=(v+fall)%1
          const x=(u+2-(fall*.13)%1-wind*y*.26)%1
          ctx.moveTo(x*w,y*h)
          ctx.lineTo(x*w-wind*streak,y*h+streak)
        }
        ctx.stroke()
      }
    }
    const count=Math.min(particles.length,Math.ceil(w*h/8400))
    for(let i=0;i<count;i++){
      const [a,b,c,d,e]=particles[i]
      const breeze=.014*(1-smooth(.3,1.5,t))*e*driftX
      const x=w*(a+.028*Math.sin(seconds*.23+c*17)+breeze)
      const y=(b-seconds*(.008+d*.013)-.018*t+20)%1
      const power=(.52+.46*Math.sin(e*10+seconds*1.6))*Math.min(1,y*4,(1-y)*6)
      const glow=c>.38
      ctx.globalAlpha=power*(t>1?.43:glow?.68:.35)
      const cold=t>6.6 && t<14
      ctx.fillStyle=glow && !cold?'#ffc18a':'#d9eaff'
      const radius=.45+1.3*e
      ctx.beginPath();ctx.ellipse(x,y*h,radius*.7,radius,e*1.6,0,Math.PI*2);ctx.fill()
      if(glow){
        ctx.globalAlpha*=.14
        ctx.beginPath();ctx.arc(x,y*h,radius*2.4,0,Math.PI*2);ctx.fill()
      }
    }
  }
  function resize(){
    const routeChanged=root.classList.contains('compact')!==shortRoute()
    root.classList.toggle('compact',shortRoute())
    const priorUnit=unit
    unit=(root.scrollHeight-innerHeight)/(shortRoute()?last:Journey.toScroll(duration))
    if(priorUnit && (routeChanged||Math.abs(unit-priorUnit)>1))scrollTarget(target)
    else target=readScroll()
    const scale=Math.min(1,Math.sqrt(850000/(innerWidth*innerHeight)))
    dust.width=innerWidth*scale;dust.height=innerHeight*scale
    world?.resize()
    lastDraw=lastDust=-1
  }
  for(const stop of all('.rail a')){
    const name=document.createElement('span')
    name.className='stop-name'
    name.textContent=stop.getAttribute('aria-label')
    stop.append(name)
  }
  function changeStop(index){
    if(index===current)return
    current=index
    exhibits.locate(index)
    document.body.dataset.current=index
    for(const link of links){
      const i=+link.dataset.go
      const active=link.closest('.navigation')&&i===1?index>0&&index<4:i===index
      if(active)link.setAttribute('aria-current','location')
      else link.removeAttribute('aria-current')
    }
    const back=index===last
    advance.classList.toggle('back',back)
    const directions=['Листайте вниз','Ко второй работе','К третьей работе','В мастерскую','К трону','К началу']
    advance.querySelector('span').textContent=directions[index]
    advance.title=directions[index]
    if(!touring)tourLabel()
    advance.setAttribute('aria-label',back?'Вернуться к воротам':index===4?'К контактам':index===3?'К услугам':'К следующему проекту')
  }
  function update(t){
    const index=t>=duration-.48?last:t>=14.28?4:t>=10.53?3:t>=6.78?2:t>=2.95?1:0
    changeStop(index)
    const intro=1-smooth(.19,.78,t)
    const end=smooth(duration-.64,duration-.16,t)
    const alpha=[intro,...rooms.map(({start:s},i)=>i===3
      ?smooth(15.59,15.60,t)*(1-smooth(16.44,16.45,t))
      :smooth(s-.46,s-.02,t)*(1-smooth(s+.88,s+1.30,t))),end]
    $('#view').style.setProperty('--hero',intro)
    const segment=stops.findIndex(stop=>stop>Math.max(0,t))
    const fraction=segment<0?1:(segment-1+(t-stops[segment-1])/(stops[segment]-stops[segment-1]))/last
    rail.style.setProperty('--journey',fraction)
    sections.forEach((section,i)=>{
      const show=alpha[i]>.002,interactive=alpha[i]>.76
      section.style.opacity=alpha[i]
      section.classList.toggle('on',show)
      section.classList.toggle('active',interactive)
      section.inert=!interactive
    })
    if(flat){
      const image=index===0?'castle':index===last?'throne':index===4?'library':'wall'
      poster.style.backgroundImage='url("'+(window.baked?.[image]||'public/media/'+image+'.webp')+'")'
    }
  }
  function updateMotion(){
    root.classList.toggle('paused',paused)
    pause.setAttribute('aria-pressed',String(paused))
    pause.title=paused?'Включить эффекты':'Остановить эффекты'
    pause.setAttribute('aria-label',pause.title)
    pause.querySelector('path').setAttribute('d',paused?'M3 3l18 18M4 10l-2 2 7 3 3 7 2-5M10 6l2-4 3 7 7 3-4 2':'M8 5v14M16 5v14')
    lastDust=lastDraw=-1
  }
  function nearest(t){
    return stops.reduce((a,b)=>Math.abs(a-t)<Math.abs(b-t)?a:b)
  }
  function scrollTarget(t){
    target=shortRoute()?nearest(t):t
    window.scrollTo(0,(shortRoute()?stops.indexOf(target):Journey.toScroll(target))*unit)
  }
  function go(i,instant=false){
    $('dialog[open]')?.close()
    const stop=stops[i]
    if(stop===undefined)return
    if(shortRoute()||instant||Math.abs(stop-progress)<.02){
      trip=null
      scrollTarget(stop);progress=stop;lastDraw=-1
    }else if(i===4 && progress<14.94){
      trip={from:progress,to:stop,start:performance.now(),duration:progress<11?4700:5700,study:true}
    }else if(Math.abs(stop-progress)>5.25){
      // Distant map destinations skip intermediate rooms.
      trip={from:progress,to:stop,start:performance.now(),duration:820,skip:true}
    }else{
      trip={from:progress,to:stop,start:performance.now(),duration:Math.min(4100,850+Math.abs(stop-progress)*510)}
    }
    try {history.replaceState(null,'','#'+sections[i].id)}catch{}
  }
  const tour=$('.tour')
  let touring=false,remaining=0
  function tourLabel(){
    const replay=current===last
    tour.title=touring?'Остановить экскурсию':replay?'Повторить экскурсию':'Начать экскурсию'
    tour.setAttribute('aria-label',tour.title)
    tour.querySelector('span').textContent=touring?'Остановить':replay?'Повторить':'Экскурсия'
  }
  function setTour(active){
    if(!active)$('main').style.removeProperty('opacity')
    touring=active
    tour.setAttribute('aria-pressed',String(active))
    tourLabel()
    tour.querySelector('path').setAttribute('d',active?'M13 13H23V23H13Z':'M15 11.5 24 18 15 24.5Z')
    tour.style.setProperty('--remaining',0)
    remaining=0
  }
  function nextLeg(){
    const next=stops.findIndex(stop=>stop>progress+.015)
    if(next<0){setTour(false);return}
    go(next)
    remaining=next===4?11:6
  }
  tour.onclick=()=>{
    if(touring){
      trip=null
      setTour(false)
      return
    }
    if(current===last)go(0,true)
    setTour(true)
    nextLeg()
  }
  let modalOpen=false
  function frame(now){
    const elapsed=(now-lastFrame)/1000,dt=Math.min(.09,elapsed)
    lastFrame=now
    if(!paused && !modalOpen){
      sceneTime+=dt
      const follow=1-Math.exp(-dt*3.4)
      driftX+=(pointerX-driftX)*follow
      driftY+=(pointerY-driftY)*follow
    }
    if(touring && !trip && !modalOpen && (!world || world.interiorReady)){
      if(progress>=duration-.015)setTour(false)
      else{
        remaining=Math.max(0,remaining-elapsed)
        tour.style.setProperty('--remaining',remaining/(current===4?11:6))
        if(!remaining)nextLeg()
      }
    }
    if(trip){
      const k=Math.min(1,(now-trip.start)/trip.duration)
      if(trip.study){
        const lead=trip.from<11?.18:.34
        if(trip.from<11 && k<lead){
          progress=k<lead/2?trip.from:14.94
          $('main').style.opacity=1-Math.sin(Math.PI*k/lead)
        }else{
          $('main').style.removeProperty('opacity')
          progress=k<lead?trip.from+(14.94-trip.from)*smooth(0,lead,k)
            :14.94+(15.61-14.94)*smooth(lead,1,k)
          if(k>=1)progress=trip.to
        }
      }else if(trip.skip){
        progress=k<.5?trip.from:trip.to
        $('main').style.opacity=1-Math.sin(Math.PI*k)
        if(k>=1)$('main').style.removeProperty('opacity')
      }else progress=trip.from+(trip.to-trip.from)*smooth(0,1,k)
      scrollTarget(progress)
      if(k>=1)trip=null
    }else if(shortRoute()){
      progress=nearest(target)
    }else{
      const distance=target-progress
      progress+=distance*(1-Math.exp(-dt*9))
      if(Math.abs(distance)<.00025)progress=target
    }
    // Keep the bridge in view on a slow connection until the halls are textured.
    if(world && !world.interiorReady && progress>1.3){
      if(trip && !trip.skip)trip.start+=dt*1000
      progress=1.3
    }
    // Once inside a room, both the camera and doors hold still for reading.
    const still=rooms.find(r=>progress>=r.start && progress<=r.start+.84)
    const shown=still ? still.start+.42 : progress
    const changed=shown!==lastDraw
    if(changed){
      update(progress)
      lastMove=now
    }
    if(lastMove>0 && now-lastMove>220){
      world?.settle(progress,sceneTime)
      lastMove=0
    }
    const followPointer=(progress>17.76 || (still && still!==rooms[3])) &&
      Math.abs(pointerX-driftX)+Math.abs(pointerY-driftY)>.002
    const animate=!paused && !modalOpen && now-lastDust>=40
    if(world && (changed || (animate && (progress<1.6 || followPointer || (lastMove&&!still))))){
      world.draw(progress,sceneTime,dt,changed,driftX,driftY)
      if(!root.classList.contains('ready'))root.classList.add('ready')
    }
    if(lastDust<0 || animate || (changed&&paused)){
      atmosphere(progress,sceneTime)
      lastDust=now
    }
    lastDraw=shown
    requestAnimationFrame(frame)
  }
  // Native wheel and touch scrolling always take priority over a menu journey.
  addEventListener('scroll',()=>{
    if(!trip)target=readScroll()
  },{passive:true})
  for(const event of ['touchstart','wheel','pointerdown','keydown']){
    addEventListener(event,e=>{
      if(event!=='wheel' && e.target.closest?.('.tour') && (event!=='keydown'||['Enter',' '].includes(e.key)))return
      if(touring)setTour(false)
      if(trip?.skip||trip?.study)$('main').style.removeProperty('opacity')
      trip=null
    },{passive:true})
  }
  $('.codex').addEventListener('pagechange',()=>{lastDraw=-1})
  addEventListener('resize',resize)
  for(const link of links)link.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey)return
    event.preventDefault()
    go(+link.dataset.go)
  })
  advance.onclick=()=>{
    const next=stops.findIndex((t,i)=>i>0&&progress<t-(i===last?.48:.58))
    go(next<0?0:next)
  }
  pause.onclick=()=>{
    paused=!paused
    if(reduce.matches){motionLimited=paused;resize()}
    updateMotion()
  }
  reduce.addEventListener('change',()=>{paused=motionLimited=reduce.matches;resize();updateMotion()})
  addEventListener('keydown',event=>{
    if($('dialog[open]')||event.altKey||event.ctrlKey||event.metaKey)return
    if(['ArrowRight','ArrowLeft','Home','End'].includes(event.key)){
      event.preventDefault()
      const i=event.key==='Home'?0:event.key==='End'?last:current+(event.key==='ArrowRight'?1:-1)
      go(Math.min(last,Math.max(0,i)))
    }
  })
  for(const link of all('.projection')){
    for(const event of ['pointerenter','pointerleave','focus','blur']){
      link.addEventListener(event,()=>{lastDraw=-1})
    }
  }
  for(const b of all('[data-dialog]')){
    b.setAttribute('aria-haspopup','dialog')
    b.onclick=()=>{
      $('dialog[open]')?.close()
      const dialog=$('#'+b.dataset.dialog)
      modalOpen=true
      if(dialog.id==='viewer')exhibits.view(b.closest('.room'))
      if(dialog.id==='map')exhibits.locate(current)
      if(b.dataset.service!==undefined){
        const item=dialog.querySelectorAll('details')[+b.dataset.service]
        item.open=true
        dialog.showModal()
        item.querySelector('summary').focus({preventScroll:true})
        dialog.scrollTop=0
        if(item.getBoundingClientRect().bottom>dialog.getBoundingClientRect().bottom)
          item.scrollIntoView({block:'nearest'})
      }else dialog.showModal()
    }
  }
  for(const panel of all('dialog')){
    panel.addEventListener('close',()=>{modalOpen=!!$('dialog[open]')})
    panel.querySelector('.close').onclick=()=>panel.close()
    panel.addEventListener('click',e=>{
      if(e.target!==panel)return
      const r=panel.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()
    })
  }
  const fs=$('.fullscreen')
  if(!(document.fullscreenEnabled||document.webkitFullscreenEnabled))fs.hidden=true
  function full(){return document.fullscreenElement||document.webkitFullscreenElement}
  fs.onclick=async()=>{
    try{
      if(full())await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
      else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
    }catch{fs.hidden=true}
  }
  for(const e of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(e,()=>{
    fs.title=full()?'Свернуть':'Во весь экран'
    fs.setAttribute('aria-label',fs.title)
    fs.querySelector('path').setAttribute('d',full()?'M9 3v6H3m12-6v6h6m-6 12v-6h6M9 21v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6')
  })
  let clearCopy
  const copyIcon=$('.copy svg').innerHTML
  for(const button of document.querySelectorAll('.copy'))button.onclick=async()=>{
    clearTimeout(clearCopy)
    const contact=button.previousElementSibling
    for(const icon of document.querySelectorAll('.copy svg'))icon.innerHTML=copyIcon
    try{
      await navigator.clipboard.writeText(contact.textContent)
      $('#feedback').textContent=contact.matches('.telegram')?'Ник скопирован':'Почта скопирована'
      button.querySelector('svg').innerHTML='<path d="M4 12l5 5L20 6"/>'
    }catch{
      const range=document.createRange()
      range.selectNodeContents(contact)
      getSelection().removeAllRanges();getSelection().addRange(range)
      $('#feedback').textContent='Выделено для копирования'
    }
    clearCopy=setTimeout(()=>{
      $('#feedback').textContent=''
      button.querySelector('svg').innerHTML=copyIcon
    },2400)
  }
  const fromHash=()=>sections.findIndex(el=>location.hash==='#'+el.id)
  function readLocation(instant=false){
    if(fromHash()>=0)go(fromHash(),instant)
  }
  addEventListener('hashchange',()=>{setTour(false);readLocation()})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && touring){trip=null;setTour(false)}
  })
  resize()
  progress=target
  readLocation(true)
  updateMotion()
  requestAnimationFrame(frame)
  function fallback(){
    canvas.style.opacity=0
    $('.hero .wrap').style.removeProperty('transform')
    for(const link of all('.projection'))link.removeAttribute('style')
    $('.turn-leaf').hidden=true
    for(const b of all('.codex a,.codex button')){b.hidden=false;b.removeAttribute('style')}
    for(const room of all('.room')){
      room.style.removeProperty('--corner-x')
      room.style.removeProperty('--corner-y')
    }
    flat=true
    world=null
    root.classList.remove('ready')
    root.classList.add('flat')
    resize()
    lastDraw=-1
  }
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();fallback()})
  function prepare(){
    prepareWorld(canvas,progress,fallback).then(w=>{
      if(!w)return fallback()
      flat=false;world=w;lastDraw=-1
    }).catch(error=>{console.warn('Статичная галерея kissme',error);fallback()})
  }
  if(location.protocol==='file:'&&!window.baked) fallback()
  else prepare()
})()
