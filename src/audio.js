// A quiet D minor organ stop and filtered wind, built locally on the first click.
window.soundscape = (() => {
  let context, master, air, room, enabled=false
  const control=document.querySelector('#audio')
  if(!(window.AudioContext||window.webkitAudioContext))control.hidden=true
  function create(){
    context = new (window.AudioContext||window.webkitAudioContext)()
    const c=context
    master=c.createGain();master.gain.value=0;master.connect(c.destination)
    function channel(){
      let node=c.createGain()
      node.gain.value=0
      node.connect(master)
      return node
    }
    room=channel()
    air=channel()
    const wind=c.createBuffer(1,c.sampleRate*6,c.sampleRate)
    let samples=wind.getChannelData(0)
    for(let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)
    const source=c.createBufferSource(), low=c.createBiquadFilter()
    source.buffer=wind;source.loop=true;low.type='lowpass';low.frequency.value=400
    source.connect(low).connect(air);source.start()
    function sway(param,rate,depth){
      const o=c.createOscillator(),v=c.createGain()
      o.frequency.value=rate;v.gain.value=depth
      o.connect(v).connect(param);o.start()
    }
    sway(low.frequency,.074,172)
    const notes=[73.42,110,146.83,147.2,220,293.66,349.23,440,587.33]
    notes.forEach((f,i)=>{
      const o=c.createOscillator(),gain=c.createGain()
      o.frequency.value=f
      gain.gain.value=.062/(i+1)
      sway(gain.gain,.033+i*.008,gain.gain.value*.86)
      o.connect(gain).connect(i<3?master:room)
      o.start()
    })
  }
  function volume(){
    if(!context)return
    master.gain.setTargetAtTime(enabled && !document.hidden ? .8 : 0,context.currentTime,.25)
  }
  control.addEventListener('click',async ()=>{
    if(!context) create()
    await context.resume()
    enabled=!enabled
    control.setAttribute('aria-pressed',String(enabled))
    document.querySelector('#audio-state').textContent=enabled?'вкл.':'выкл.'
    volume()
  })
  document.addEventListener('visibilitychange',volume)
  let previous=-1
  return t=>{
    if(!context)return
    const inside=Journey.smooth(1.48,2.82,t)+Journey.smooth(13.9,15,t)*.7
    if(Math.abs(previous-inside)<.01)return
    air.gain.setTargetAtTime(.42-inside*.19,context.currentTime,.22)
    room.gain.setTargetAtTime(.35+inside*2,context.currentTime,.38)
    previous=inside
  }
})()
