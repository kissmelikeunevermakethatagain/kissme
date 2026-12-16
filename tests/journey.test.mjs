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
  for(const name of ['boughs','valley','castle','kissme']){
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
