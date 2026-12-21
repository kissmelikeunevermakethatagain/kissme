import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read, existsSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const code=path=>read(new URL('../'+path,import.meta.url),'utf8')
const window={}
runInNewContext(code('src/path.js'),{window})
const {rooms,stops,pose,smooth}=window.Journey
const html=code('index.html')

test('Camera remains within the open span of every doorway',()=>{
  let intersections=new Set()
  for(let i=0;i<=18750;i++){
    const t=i*.001
    const [x,y,z,turn]=pose(t)
    assert.ok([x,y,z,turn].every(Number.isFinite))
    assert.ok(y>1&&y<4)
    if(Math.abs(z)<.12){
      assert.ok(Math.abs(x)<.1&&smooth(1.46,2.25,t)===1)
      intersections.add('gate')
    }
    if(Math.abs(Math.abs(x)-5.2)<.1){
      const index=rooms.findIndex(r=>Math.abs(r.z-z)<.55&&Math.sign(x)===-r.side)
      assert.ok(index>=0,'camera exits through a wall at '+t)
      const {start,side}=rooms[index]
      const open=smooth(start-1.03,start-.46,t)*(1-smooth(start+1.30,start+1.87,t))
      assert.ok(open>.9)
      assert.ok(Math.abs(turn-side)<.05)
      intersections.add(index+(t<start?'in':'out'))
    }
  }
  assert.equal(intersections.size,9)
})

test('All four stops look straight into the right room and hold still',()=>{
  assert.equal(stops.length,6)
  assert.equal(rooms[0].side,1)
  rooms.forEach(({side,z},i)=>{
    const t=stops[i+1]
    const [px,,pz,yaw]=pose(t)
    assert.equal(px,-side*11.1)
    assert.equal(pz,z)
    assert.equal(yaw,side)
    assert.deepEqual(pose(t-.4),pose(t+.4))
  })
  assert.equal(pose(18.75)[3],0)
})

test('Page assets and links are present, including all three original projects',()=>{
  for(const [,path] of html.matchAll(/(?:src|href)="((?:public|src|assets)\/[^"]+)"/g)){
    assert.ok(existsSync(new URL('../'+path,import.meta.url)),path)
  }
  const projects=[...html.matchAll(/class="projection" href="([^"]+)"/g)].map(m=>m[1])
  assert.deepEqual(projects,["https://kissmelikeunevermakethatagain.github.io/EvilWig/v2/#top","https://stathamricher-creator.github.io/buh-innovacia/?utm_source=chatgpt.com","https://stathamricher-creator.github.io/made-by-chopa/review/0.80/preview/?utm_source=chatgpt.com"])
  assert.ok(html.includes('mailto:myalovatski@gmail.com')&&html.includes('https://t.me/opm_boy'))
  const bundle=code('kissme.html')
  assert.ok(!bundle.includes('id="local-entry"'))
  // Exclude the contents of inline scripts, including comments with example markup.
  const markup=bundle.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/g,'$1</script>')
  assert.ok(!/(href|src)="(assets|public|src)\//.test(markup))
  assert.ok(bundle.includes('window.baked=')&&bundle.includes('img.src=baked'))
})

test('The welcome screen uses the new name and loads its depth layers',()=>{
  assert.match(html,/<title>kissme —/)
  assert.match(html,/alt="kissme"/)
  assert.ok(!html.includes('class="monogram"'))
  assert.match(html,/src="src\/forest.js"/)
  assert.ok(!code('kissme.html').includes('valley.webp'))
  assert.ok(!code('kissme.html').includes('"valley":"data:image/'))
  for(const name of ['boughs','storm','ashlar','orders','archivolt','slate','recess','castle','kissme']){
    assert.ok(existsSync(new URL('../public/media/'+name+'.webp',import.meta.url)))
    assert.ok(code('kissme.html').includes('"'+name+'":"data:image/webp;base64,'))
  }
})

test('The portfolio has no sound controls or playback',()=>{
  for(const file of ['index.html','kissme.html','src/main.js']){
    assert.doesNotMatch(code(file),/id="audio"|src\/audio\.js|window\.soundscape|new AudioContext\(/)
  }
})

test('All five services are accessible from the hero and both menus',()=>{
  const section=html.split('<dialog id="catalog"')[1].split('</dialog>')[0]
  assert.equal(html.match(/data-go="4"/g).length,4)
  assert.deepEqual([...section.matchAll(/class="service-title">([^<]+)/g)].map(m=>m[1]),
    ['Сайт-визитка','Лендинг','Веб-сервис','3D и анимация','Своя идея'])
  assert.equal(section.match(/По запросу/g).length,5)
  assert.deepEqual([...html.matchAll(/data-service="(\d)"/g)].map(m=>Number(m[1])),[0,1,2,3,4])
  assert.deepEqual([...html.matchAll(/<section [^>]*id="([^"]+)"/g)].map(m=>m[1]),['castle','evil-wig','buh-innovacia','made-by-chopa','services','contact'])
  assert.equal(section.split('href="https://t.me/opm_boy"').length,6)
})

test('Gallery paintings use local textures and keep the project links',()=>{
  const bundle=code('kissme.html')
  assert.equal(html.split('class="projection"').length-1,3)
  assert.ok(!html.includes('class="projection glass"'))
  for(const id of ['frame','evil-wig','buh','chopa']){
    assert.ok(bundle.includes('"'+id+'":"data:image/webp;base64,'))
  }
})

test('Corridor textures ship offline and the camera clears every pier and lantern',()=>{
  const bundle=code('kissme.html')
  for(const id of ['limestone','runner']){
    assert.ok(bundle.includes('"'+id+'":"data:image/webp;base64,'))
  }
  for(let k=2400;k<18750;k++){
    const [x,y,z]=pose(k/1000)
    for(let bay=1;bay<9;bay++){
      const dz=z+10.4*bay
      assert.ok(Math.hypot(Math.abs(x)-4.94,dz)>1.05)
      assert.ok(Math.hypot(Math.abs(x)-3.38,y-4.93,dz)>1.25)
    }
  }
})

test('Study scroll is reversible and the camera arrives perpendicular to the desk',()=>{
  const {toScroll,fromScroll,studyTime,desk}=window.Journey
  for(let k=0;k<=18750;k++){
    const t=k/1000
    assert.ok(Math.abs(fromScroll(toScroll(t))-t)<1e-10)
    if(k)assert.ok(toScroll(t)>toScroll(t-.001))
  }
  const stop=stops[4]
  for(const d of [.04,.34,.42])assert.deepEqual(pose(stop-d),pose(stop))
  for(const d of [.52,.72,.91])assert.ok(Math.abs(studyTime(stop-d)-studyTime(stop+d))<1e-10)
  const [x,y]=pose(stop)
  assert.ok(Math.abs(Math.atan2(y-desk.level,5.2+desk.depth-x)-desk.pitch)<1e-8)
  assert.ok(pose(15.42)[0]<9.5)
})

function castleFixture(fullRoute=false,maps={}){
  const env={window:{},Journey:window.Journey,buildBridge:()=>()=>{},
    buildNave(){},buildBook(){},buildGallery(){},Regalia:{install(){}},
    innerWidth:1200,innerHeight:750,
    document:{createElement:()=>({getContext:()=>({
      createLinearGradient:()=>({addColorStop(){}}),fillRect(){}
    })})}}
  runInNewContext(code('public/vendor/three.min.js'),env)
  if(fullRoute){
    for(const name of ['nave','bridge'])runInNewContext(code('src/'+name+'.js'),env)
    Object.assign(env,env.window)
  }
  runInNewContext(code('src/windows.js'),env)
  runInNewContext(code('src/architecture.js'),env)
  const T=env.THREE,scene=new T.Scene()
  const castle=env.window.buildCastle(scene,maps, {value:0},[],()=>{})
  return {T,scene,castle}
}

test('Entry leaves clear the arch, centre seam and grille throughout their swing',()=>{
  const {T,scene,castle}=castleFixture()
  const gate=scene.children.find(g=>g.children.some(c=>c.children.some(m=>m.userData.live)))
  const leaves=gate.children.filter(c=>c.children.some(m=>m.userData.live))
  const grille=gate.children.find(c=>c.isGroup&&!leaves.includes(c))
  assert.equal(leaves.length,2)
  const bounds=obj=>new T.Box3().setFromObject(obj,true)
  for(let frame=0;frame<=240;frame++){
    castle.update(1.46+.79*frame/240,5,0)
    const front=bounds(grille).max.z
    for(const leaf of leaves){
      const box=bounds(leaf)
      assert.ok(box.min.z-front>.2)
      assert.ok(box.max.z<-.54)
      assert.ok(leaf.position.x>0?box.min.x>-.00001:box.max.x<.00001)
    }
  }
})

test('The bridge has no standards and shares fire geometry in both directions',()=>{
  const {scene,castle}=castleFixture(true)
  const flags=[],fires=[],wings=[]
  scene.traverse(node=>{
    if(node.material?.uniforms?.cloth)flags.push(node)
    if(node.isInstancedMesh)fires.push(node)
    if(node.material?.uniforms?.glass && node.material.transparent)wings.push(node)
  })
  assert.equal(flags.length,0)
  assert.doesNotMatch(code("src/bridge.js"),/Regalia|standards|damask/)
  assert.equal(fires.length,1)
  assert.equal(wings.length,0)
  const {flow}=fires[0].material.uniforms
  assert.equal(flow.value.image.data.length,64*64*4)
  assert.equal(flow.value.wrapS,flow.value.wrapT)
  for(const z of [54,39,2,54]){
    castle.update(z===54?0:1,z,0)
    assert.equal(fires[0].count,2*Array.from({length:8},(_,i)=>48.5-i*6.65).filter(d=>d<z+1).length)
  }
})

test('Both manuscript faces are embedded in the standalone build',()=>{
  const bundle=code('kissme.html')
  for(const font of ['marckscript','ponomar']){
    const file=read(new URL('../public/fonts/'+font+'.ttf',import.meta.url))
    assert.ok(bundle.includes('data:font/ttf;base64,'+file.toString('base64')))
  }
})

test('Each stone tread has a single surface and the folded runner clears it',()=>{
  const {T,scene,castle}=castleFixture()
  castle.buildInterior()
  scene.updateMatrixWorld(true)
  const stairs=[]
  scene.traverse(obj=>{
    if(obj.material?.uniforms?.pools)stairs.push(obj)
    if(obj.material?.userData.surface){
      const a=obj.geometry.attributes
      assert.equal(a.normal.count,a.position.count)
    }
  })
  assert.equal(stairs.length,2)
  const stone=stairs.find(obj=>!obj.material.defines.CARPET)
  const cloth=stairs.find(obj=>obj!==stone)
  assert.deepEqual(stone.material.uniforms.pools.value,cloth.material.uniforms.pools.value)
  for(let i=0;i<9;i++){
    const y=(i+1)*.234
    const ray=new T.Raycaster(new T.Vector3(.73,y+.1,-93.6-6.94-i*.45-.17),new T.Vector3(0,-1,0),0,.2)
    const hits=ray.intersectObjects(stairs,false)
    assert.equal(hits.length,2)
    assert.equal(hits[0].object,cloth)
    assert.ok(Math.abs(hits[1].point.y-y)<.0001)
    assert.ok(hits[0].point.y-hits[1].point.y>.007)
  }
})

test('Library has two continuous rows, a clear aisle and a collision-free book flight',()=>{
  const {T}=castleFixture()
  const paint=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(obj,k)=>obj[k]||(()=>{})})
  const env={window:{},THREE:T,Journey:window.Journey,document:{
    querySelector:()=>({querySelectorAll:()=>[]}),
    createElement:()=>({getContext:()=>paint})
  }}
  runInNewContext(code('src/book.js'),env)
  const room=new T.Group(),material=()=>new T.MeshBasicMaterial()
  const library=env.window.buildBook(room,{limestone:{},folio:{}},()=>{},material,material())
  const origin=library.fly(0)
  const moving=room.children.find(child=>child.position===origin)
  const volumes=[],counts=new Map(),matrix=new T.Matrix4()
  for(const batch of room.children.filter(c=>c.isInstancedMesh&&c.geometry.type==='BoxGeometry')){
    batch.geometry.computeBoundingBox()
    for(let i=0;i<batch.count;i++){
      batch.getMatrixAt(i,matrix)
      const x=matrix.elements[12],z=matrix.elements[14]
      const key=Math.sign(x)+':'+(Math.abs(x)>3.7?'near'+Math.round((-z-2.03)/2.3):z< -8.5?'rear'+Math.round((-z-9.64)/2.3):'front')
      counts.set(key,(counts.get(key)||0)+1)
      volumes.push(batch.geometry.boundingBox.clone().applyMatrix4(matrix))
    }
  }
  for(const side of [-1,1]){
    for(const bay of ['near0','near1','near2','front','rear0','rear1','rear2','rear3']){
      assert.ok(counts.get(side+':'+bay)>70,bay)
    }
  }
  const aisle=new T.Box3(new T.Vector3(-1.04,.01,-17.9),new T.Vector3(1.04,2.55,-7.2))
  assert.ok(!volumes.some(box=>box.intersectsBox(aisle)))
  room.updateMatrixWorld(true)
  room.traverse(obj=>{
    if(obj.isMesh&&!obj.isInstancedMesh)assert.ok(!new T.Box3().setFromObject(obj).intersectsBox(aisle))
  })
  for(let j=0;j<=24;j++){
    library.fly(15.04+j*.01)
    const envelope=new T.Box3().setFromObject(moving,true)
    assert.ok(!volumes.some(box=>box.intersectsBox(envelope)),`Binding touches its neighbour at frame ${j}`)
  }
})

test('Bridge and nave restore their draw ranges on reverse scroll and the throne switches inside room III',()=>{
  const {scene,castle}=castleFixture(true)
  castle.buildInterior()
  let throne
  scene.traverse(obj=>{if(obj.material?.uniforms?.carving)throne=obj})
  function frame(t){
    const [x,,z]=pose(t)
    castle.update(t,z,x)
    const spans=[]
    scene.traverse(obj=>{
      const g=obj.geometry
      if(!g||!Number.isFinite(g.drawRange.count))return
      const {start,count}=g.drawRange
      assert.equal(start%3,0)
      assert.equal(start+count,g.index.count)
      spans.push(start)
    })
    return spans
  }
  const bridge=frame(.01)
  assert.notDeepEqual(frame(1.9),bridge)
  const entry=frame(2.85)
  const low=throne.geometry
  frame(12.26)
  assert.equal(throne.geometry,low)
  assert.ok(Math.abs(pose(12.27)[0])>5.8)
  frame(12.28)
  assert.ok(throne.geometry.index.count>low.index.count)
  assert.notDeepEqual(frame(13.95),entry)
  frame(18.75)
  assert.deepEqual(frame(2.85),entry)
  assert.equal(throne.geometry,low)
  assert.deepEqual(frame(.01),bridge)
})

test('Entrance archivolt projects from the wall and meets the door cut at zero depth',()=>{
  const {scene}=castleFixture()
  let count=0,peak=0,rim=0
  scene.traverse(node=>{
    const uniforms=node.material?.uniforms
    if(!uniforms?.plate||!uniforms.gate)return
    const p=node.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const depth=p.getZ(i)
      assert.ok(depth>=0 && depth<1)
      if(depth>.15)count++
      peak=Math.max(peak,depth)
      if(Math.abs(Math.abs(p.getX(i))-.179*10.4)<1e-5 && p.getY(i)<4.51){
        assert.equal(depth,0)
        rim++
      }
    }
  })
  assert.ok(peak>.45 && count>200 && rim>20)
})

test('All five portals have inset panels and recessed leaves that swing clear in both directions',()=>{
  const {scene,castle}=castleFixture(true)
  castle.buildInterior()
  const leaves=[]
  scene.traverse(node=>{
    if(node.userData.live && node.material?.uniforms?.gate){
      const p=node.geometry.attributes.position
      const depths=Array.from({length:p.count},(_,i)=>p.getZ(i))
      assert.ok(Math.min(...depths)<-.2 && Math.max(...depths)===0)
      assert.ok(depths.some(z=>z<-.07 && z>-.1))
      assert.ok(node.parent.position.z<-.7)
      leaves.push(node.parent)
    }
  })
  assert.equal(leaves.length,10)
  for(const {start,z} of rooms){
    const pair=leaves.filter(leaf=>Math.abs(leaf.parent.position.z-z)<.01)
    assert.equal(pair.length,2)
    for(const dt of [-1.1,-.46,1.3,1.9,-.46,-1.1]){
      castle.update(start+dt,z,0)
      for(const leaf of pair){
        const swing=-Math.sign(leaf.position.x)*leaf.rotation.y
        assert.ok(Math.abs(swing-(dt>=-.46&&dt<=1.3?1.53:0))<1e-6)
      }
    }
  }
})

test('Raised gold follows the ten hinges and the lower window strip is modelled stone and wax',()=>{
  const {scene,castle}=castleFixture(true)
  castle.buildInterior()
  const trim=[],walls=[],ledges=[],candles=[]
  scene.traverse(node=>{
    const m=node.material
    if(m?.defines?.CHASED)trim.push(node)
    if(m?.uniforms?.wall)walls.push(node)
    if(m?.defines?.ARCADE)ledges.push(node)
    if(m?.defines?.WAX)candles.push(node)
  })
  assert.equal(trim.length,10)
  assert.equal(new Set(trim.map(t=>t.geometry)).size,1)
  assert.equal(new Set(trim.map(t=>t.parent)).size,10)
  trim[0].geometry.computeBoundingBox()
  const {min,max}=trim[0].geometry.boundingBox
  assert.ok(max.z>.035 && min.z<-.08 && max.y-min.y>6)
  assert.ok(walls.length && ledges.length)
  for(const wall of walls){
    const uv=wall.geometry.attributes.uv
    for(let i=0;i<uv.count;i++)assert.ok(uv.getY(i)*14.2>2.64)
  }
  assert.ok(candles.some(node=>{
    const p=node.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getY(i)-1.07)<.0001 && Math.abs(p.getX(i))>4.6 && p.getZ(i)<-5)return true
    }
    return false
  }))
  for(const [z,visible] of [[54,false],[10,true],[54,false]]){
    castle.update(z===54?0:1.4,z,0)
    assert.equal(trim.filter(t=>t.visible).length,visible?2:0)
  }
})

test('Each hinge carries one raised knocker, clear of the carving and behind the reveal',()=>{
  const {scene,castle}=castleFixture(true)
  castle.buildInterior()
  const fittings=[]
  scene.traverse(node=>{
    if(node.material?.defines?.HARDWARE)fittings.push(node)
  })
  assert.equal(new Set(fittings.map(mesh=>mesh.parent)).size,10)
  for(const fitting of fittings){
    fitting.geometry.computeBoundingBox()
    const {min,max}=fitting.geometry.boundingBox
    assert.ok(max.z>.17 && max.z<.20 && min.z<0)
    const {position:p}=fitting.geometry.attributes
    const centre=-Math.sign(fitting.parent.position.x)*.086*10.4
    let radiusCount=0
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)-centre,y=p.getY(i)-.251*10.4
      if(Math.abs(x)<.06 && y<-.19 && p.getZ(i)>.09){
        radiusCount++
        assert.ok(Math.abs(Math.hypot(x,y)-.229)<.038)
      }
    }
    assert.ok(radiusCount>0)
  }
})

test('Each window and blind niche is recessed without a second wall across the opening',()=>{
  const env={window:{}}
  runInNewContext(code('public/vendor/three.min.js'),env)
  runInNewContext(code('src/windows.js'),env)
  const T=env.THREE
  const {bay,glazing}=env.window.buildWindows({},'')
  const panel=new T.Mesh(bay,glazing())
  const ray=new T.Raycaster()
  function depth(x,y){
    ray.set(new T.Vector3(x,y,1),new T.Vector3(0,0,-1))
    const hits=ray.intersectObject(panel)
    assert.equal(hits.length,1,'unexpected surface count at '+x+', '+y)
    return hits[0].point.z
  }
  for(const x of [-1.41,0,1.41]){
    assert.ok(Math.abs(depth(x+.041,6.1)-.055)<1e-5)
    assert.ok(depth(x+.65,6.1)>.2)
  }
  assert.ok(Math.abs(depth(.061,11.31)-.055)<1e-5)
  for(const x of [-3.5,3.5]){
    assert.ok(depth(x+.032,7.37)<-.3)
    assert.ok(Math.abs(depth(x+.032,4.2)-.18)<1e-5)
  }
  assert.ok(code('kissme.html').includes('"lancet":"data:image/svg+xml;base64,'))
  for(const file of ['architecture','nave','gallery','windows'])assert.doesNotMatch(code('src/'+file+'.js'),/maps\.wall\b/)
})

test('The keep has solid towers, connected walls and a clear portal on both passes',()=>{
  const {T,scene,castle}=castleFixture()
  const keep=scene.getObjectByName('fortress')
  const sky=scene.getObjectByName('distant-skyline')
  assert.ok(sky.position.z<-100)
  assert.ok(keep.geometry.index.count/3<14000)
  const ray=new T.Raycaster()
  function hits(x,y){
    ray.set(new T.Vector3(x,y,54),new T.Vector3(0,0,-1))
    return ray.intersectObject(keep).map(h=>h.point.z)
  }
  for(const [x,y,diameter] of [[-15.6,24,12],[16.2,21,12],[-29.1,16,14],[29.3,16,12],
    [-12.5,35,10],[10.3,36,10],[.1,32,20]]){
    const depths=hits(x,y)
    assert.ok(depths.length>=2)
    assert.ok(depths[0]-depths.at(-1)>diameter)
  }
  // The parapet ends below the opposite spire.
  assert.equal(hits(-29.1,36).length,0)
  assert.ok(hits(29.3,36).length)
  // Two lancets on the octagonal tower, three on the square tower.
  for(const [jamb,glass,y] of [[-15.6,-15.6-.19*2*7.3*.94*Math.sin(Math.PI/8),32],[17.47,16.2,25]]){
    const inset=hits(jamb,y)[0]-hits(glass,y)[0]
    assert.ok(inset>.3 && inset<.4)
  }
  for(const s of [-1,1]){
    assert.ok(hits(s*19,8)[0]>15)
    assert.ok(hits(s*11.3,11)[0]>10)
    assert.ok(hits(s*5.21,6)[0]>-.02)
    assert.ok(hits(s*3,10.41)[0]>=0)
  }
  for(const [t,z,visible] of [[0,54,true],[1.1,17,true],[1.4,12,true],[2.43,0,false],[.6,32,true]]){
    castle.update(t,z,0)
    assert.equal(keep.parent.visible,visible)
    for(const x of [-4,0,4])assert.equal(hits(x,3).length,0)
  }
})

test('Watchtower galleries recede under the eaves and roofs narrow above them',()=>{
  const {T,scene}=castleFixture()
  const keep=scene.getObjectByName('fortress')
  const ray=new T.Raycaster()
  for(const [x,h] of [[-22.2,19.1],[22.2,27.6]]){
    const depth=y=>{
      ray.set(new T.Vector3(x,y,54),new T.Vector3(0,0,-1))
      return ray.intersectObject(keep)[0].point.z
    }
    assert.ok(depth(h+.1)>depth(h-3)+1)
    assert.ok(depth(h+4)>depth(h+8)+1)
  }
  const sections=keep.geometry.attributes.section.array
  assert.ok(sections.includes(12)&&sections.includes(13))
})

test('The sculpted gateway clears the moving doors and the camera path',()=>{
  const {T,scene,castle}=castleFixture()
  const porch=scene.getObjectByName('entrance-porch')
  const ray=new T.Raycaster()
  function depth(x,y){
    ray.set(new T.Vector3(x,y,54),new T.Vector3(0,0,-1))
    return ray.intersectObject(porch)[0]?.point.z
  }
  for(const t of [0,1.31,1.9,2.38,.45]){
    castle.update(t,pose(t)[2],0)
    assert.ok(porch.parent.visible)
    for(const s of [-1,1]){
      for(const x of [0,1.9,3.2])assert.equal(depth(s*x,3),undefined)
      assert.ok(depth(4.36*s,3)>2)
      assert.ok(depth(4.36*s,5.15)>depth(4.36*s,3)+.25)
      assert.ok(depth(4.36*s,3)>depth(5.55*s,3)+.65)
      assert.ok(depth(6.99*s,5.9)>depth(6.99*s,8)+.22)
    }
    assert.equal(depth(0,9),undefined)
    assert.ok(depth(.01,10.85)>2.7)
    assert.ok(depth(.01,13)>1.2)
  }
})

test('Gateway relief stays within the atlas and shares the keep occlusion map',()=>{
  const maps={recess:{},slate:{},orders:{},archivolt:{}}
  const {scene}=castleFixture(false,maps)
  const porch=scene.getObjectByName('entrance-porch')
  const keep=scene.getObjectByName('fortress')
  const {zone,position,uv}=porch.geometry.attributes
  assert.equal(zone.count,position.count)
  assert.deepEqual([...new Set(zone.array)].sort(),[0,1,2,3])
  assert.ok(uv.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
  assert.ok(position.array.every(Number.isFinite))
  assert.ok(porch.geometry.index.count/3<10000)
  for(const name of ['orders','recess']){
    assert.equal(porch.material.uniforms[name].value,maps[name])
    assert.equal(keep.material.uniforms[name].value,maps[name])
  }
  assert.equal(porch.material.uniforms.archivolt.value,maps.archivolt)
  assert.equal(keep.material.uniforms.slate.value,maps.slate)
})

test('Approach skips only offscreen upper tiers and restores them on return',()=>{
  const {T,scene,castle}=castleFixture()
  const keep=scene.getObjectByName('fortress')
  const g=keep.geometry
  const porch=scene.getObjectByName('entrance-porch').geometry
  const camera=new T.PerspectiveCamera(54,1.6,.055,640)
  function frame(t,tilt){
    const [x,y,z]=pose(t)
    camera.position.set(x,y,z)
    camera.rotation.x=tilt
    camera.updateMatrixWorld()
    castle.update(t,z,x,camera)
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const pt=new T.Vector3()
    for(const part of [g,porch])for(let i=0;i<part.drawRange.start;i++){
      pt.fromBufferAttribute(part.attributes.position,part.index.getX(i))
      assert.ok(!frustum.containsPoint(pt))
    }
    return g.drawRange.start
  }
  assert.equal(frame(0,.39),0)
  assert.ok(frame(1.7,0)>0)
  frame(2.1,0)
  assert.ok(porch.drawRange.start>0)
  assert.equal(frame(0,.39),0)
  assert.equal(porch.drawRange.start,0)
  assert.ok(g.attributes.section.array.includes(9))
  g.computeBoundingBox()
  assert.ok(g.boundingBox.max.y>=64)
})
