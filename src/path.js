/* A single timeline in viewport units. Camera yaw is positive to the left.
   Keeping the same timeline on the way back also reverses every hinge. */
(() => {
  const smooth = (a,b,t) => {
    const k = Math.min(1,Math.max(0,(t-a)/(b-a)))
    return k*k*(3-2*k)
  }
  const rooms = [
    {start:4.35, side: 1, z:-15.6},
    {start:8.10, side:-1, z:-36.4},
    {start:11.85,side: 1, z:-57.2},
    {start:15.60,side:-1, z:-78.0}
  ]
  const stops = [0,...rooms.map(r=>r.start+.42),18.75]
  // Shape-preserving Hermite splines keep the camera inside the apertures,
  // with zero speed at stops and continuous velocity between waypoints.
  function curve(knots) {
    const slopes = knots.slice(1).map(([time,v],i)=>(v-knots[i][1])/(time-knots[i][0]))
    const tangents = knots.map((_,i) => {
      let a=slopes[i-1],b=slopes[i]
      return a*b>0 ? 2*a*b/(a+b) : 0
    })
    return t => {
      let i=0
      while (i+2<knots.length && t>knots[i+1][0]) i++
      const [a,x]=knots[i], [b,y]=knots[i+1]
      const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
      return x+(y-x)*u*u*(3-2*u)+(b-a)*u*(1-u)*((1-u)*tangents[i]-u*tangents[i+1])
    }
  }
  const x=[[0,0]], z=[[0,46.6],[.6,28],[1.28,13.2],[1.9,6.6],[2.43,0],[2.97,-9.6]]
  const yaw=[[0,0]], height=[[0,1.2],[1.05,1.75],[1.9,2.52],[2.6,2.3],[3,2.64]]
  rooms.forEach(({start:t,z:cz,side:s},i)=>{
    x.push([t-1.11,0],[t-.84,-s*.78],[t-.51,-s*5.2],[t,-s*11.1],[t+.84,-s*11.1],[t+1.35,-s*5.2],[t+1.68,-s*.78],[t+1.96,0])
    z.push([t-1.04,cz+1.7],[t-.7,cz+.14],[t-.46,cz],[t+1.30,cz],[t+1.54,cz-.14],[t+1.88,cz-1.7])
    yaw.push([t-1.37,0],[t-1.04,s*.47],[t-.74,s*.94],[t-.5,s],[t+1.34,s],[t+1.58,s*.94],[t+1.88,s*.47],[t+2.21,0])
    height.push([t-.53,2.44],[t,3.05],[t+.84,3.05],[t+1.35,2.44],[t+2.0,2.62])
    if (i<rooms.length-1) z.push([t+2.3,cz-10.4])
  })
  z.push([18.07,-85.9],[18.68,-94.6],[18.75,-94.6])
  height.push([17.90,2.55],[18.65,3.04])
  const coords=[x,height,z,yaw].map(curve)
  // Pause short of the desk until the book clears the shelf.
  const studyTime=t=>{
    const u=stops[4]-Math.abs(t-stops[4])
    return u+Math.max(0,u-15.09)*(.30/.51)
  }
  // Reserve more wheel travel for the flight without moving any doorway.
  const toScroll=t=>t+Math.max(0,Math.min(1.86,t-15.09))
  const fromScroll=v=>v-.5*Math.max(0,Math.min(3.72,v-15.09))
  const walk=curve([[15.09,5.2],[15.31,7.58],[15.58,8.88],[15.73,9.65],[15.9,11.1]])
  const pitch=.96,level=1.17,depth=6.38
  const distance=(depth-5.9)/Math.cos(pitch)
  function pose(t){
    const p=coords.map(f=>f(t)),u=studyTime(t)
    if(u>=15.09)p[0]=walk(u)
    const enter=smooth(14.8,15.155,u)
    if(enter){
      const reading=smooth(15.58,15.9,u)
      p[1]+=(1.72-p[1])*enter
      p[1]+=(level+distance*Math.sin(pitch)-p[1])*reading
    }
    return p
  }
  window.Journey = {smooth,stops,rooms,pose,studyTime,toScroll,fromScroll,desk:{pitch,level,depth,distance}}
})()
