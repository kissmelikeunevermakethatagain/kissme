// Create a standalone edition with embedded textures. No packages or server required.
import {readFileSync as read, writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const types={webp:'image/webp',jpg:'image/jpeg',ttf:'font/ttf',woff2:'font/woff2',svg:'image/svg+xml'}
const data=file=>'data:'+types[file.split('.').pop()]+';base64,'+read(file).toString('base64')
const media=['castle','storm','ashlar','orders','archivolt','slate','recess','boughs','bridge','gate','wall','throne','floor','vault','library','folio','limestone','runner','frame','kissme','evil-wig','buh','chopa']
const baked=Object.fromEntries(media.map(n=>[n,data('public/media/'+n+'.webp')]))
baked.lancet=data('public/media/lancet.svg')
const html=read('index.html','utf8')
  .replace(/<script id="local-entry">.*?<\/script>/,'')
  .replace(/<script type="module">if\(location\.protocol[^<]+<\/script>/,'<script type="module" src="assets/motion/motion.js"></script>')
  .replace(/  <link rel="preload"[^>]+>\n/g,'')
  .replace(/<link rel="stylesheet" href="(.+?)">/g,(_,src)=>'<style>'+read(src,'utf8').replaceAll('../public/','public/')+'</style>')
  .replace(/public\/(?:fonts|media)\/[\w.-]+\.(?:svg|woff2|ttf)/g,file=>data(file))
  .replace(/url\(public\/media\/([\w-]+).webp\)/g,'var(--$1)')
  .replace(/src="public\/media\/([\w-]+).webp"/g,'data-source="$1"')
  .replace(/<script (type="module" |defer )src="(.*?)"><\/script>/g,(_,type,src)=>'<script '+(type.startsWith('type')?type:'')+'>'+read(src,'utf8').replaceAll('</script>','<\\/script>')+'</script>')
  .replace('<body>',()=>'<body><script>window.baked='+JSON.stringify(baked)+
    ';for(const name of ["castle","kissme","frame","folio"])document.documentElement.style.setProperty("--"+name,"url("+baked[name]+")")</script>')
  .replace('</dialog>\n  <script type="module"',()=>'</dialog>\n  <script>for(const img of document.querySelectorAll("img[data-source]"))img.src=baked[img.dataset.source]</script>\n  <script type="module"')
if(!html.includes('img.src=baked'))throw new Error('Missing image initialisation')
writeFileSync(resolve(process.argv[2]||'kissme.html'),html)
