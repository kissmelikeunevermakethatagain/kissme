// Offline only. Run after changing the keep or porch geometry (requires sharp).
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createRequire} from 'node:module'
const sharp=createRequire(import.meta.url)('sharp')
const env={window:{},buildBridge:()=>()=>{},innerWidth:1280,innerHeight:800}
env.document={createElement:()=>({getContext:()=>({createLinearGradient:()=>({addColorStop(){}}),fillRect(){}})})}
for(const file of ['public/vendor/three.min.js','src/path.js','src/windows.js','src/architecture.js']){
  runInNewContext(readFileSync(file,'utf8'),env)
  Object.assign(env,env.window)
}
const scene=new env.THREE.Scene()
env.buildCastle(scene,{}, {value:0},[],()=>{})
const meshes=['fortress','entrance-porch'].map(name=>scene.getObjectByName(name).geometry)
const W=1152,H=864,scale=W/92
// Front projection in world metres. Keep the nearest surface at each texel.
const depth=new Float32Array(W*H).fill(-100)
for(const g of meshes){
  const pos=g.attributes.position
  const screen=i=>[W/2+scale*pos.getX(i),H-scale*(pos.getY(i)+3),pos.getZ(i)]
  const ids=g.index.array
  for(let i=0;i<ids.length;i+=3){
    const [x,y,z]=screen(ids[i]),[a,b,c]=screen(ids[i+1]),[l,m,n]=screen(ids[i+2])
    const det=(a-x)*(m-y)-(b-y)*(l-x)
    if(Math.abs(det)<1e-6)continue
    for(let v=Math.max(0,Math.ceil(Math.min(y,b,m)));v<=Math.min(H-1,Math.max(y,b,m));v++){
      for(let u=Math.max(0,Math.ceil(Math.min(x,a,l)));u<=Math.min(W-1,Math.max(x,a,l));u++){
        const s=((u-x)*(m-y)-(v-y)*(l-x))/det,t=((v-y)*(a-x)-(u-x)*(b-y))/det
        if(s<0||t<0||s+t>1)continue
        depth[v*W+u]=Math.max(depth[v*W+u],z+s*(c-z)+t*(n-z))
      }
    }
  }
}
// Estimate the visible sky from the horizon in each direction.
const pixels=Buffer.alloc(W*H)
const rays=Array.from({length:24},(_,j)=>{
  const a=j*Math.PI/12
  return [2,4,7,12,20,34,56,90,144].map(r=>[Math.round(r*Math.cos(a)),Math.round(r*Math.sin(a)),r])
})
for(let i=0;i<depth.length;i++){
  const z=depth[i],x=i%W,y=(i/W)|0
  if(z===-100){pixels[i]=255;continue}
  let shade=0
  for(const ray of rays){
    let horizon=0
    for(const [dx,dy,r] of ray){
      if(x+dx<0||x+dx>=W||y+dy<0||y+dy>=H)break
      const dz=(depth[i+dx+dy*W]-z)*scale-1
      if(dz>0)horizon=Math.max(horizon,dz/Math.sqrt(dz*dz+r*r)/(1+r*.011))
    }
    shade+=horizon
  }
  pixels[i]=255*Math.max(.18,1-1.42*shade/rays.length)
}
await sharp(pixels,{raw:{width:W,height:H,channels:1}}).blur(1.05).resize(768).webp({quality:86}).toFile('public/media/recess.webp')
