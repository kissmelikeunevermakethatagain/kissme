import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const here=fileURLToPath(new URL('.',import.meta.url))
const types={webp:'image/webp',jpg:'image/jpeg',ttf:'font/ttf',woff2:'font/woff2',svg:'image/svg+xml',css:'text/css',html:'text/html',js:'text/javascript'}
const port=Number(process.argv[2]||4173)
createServer(async(req,res)=>{
  try{
    let path=new URL(req.url,'http://127.0.0.1').pathname
    if(path==='/')path='/index.html'
    if(!/^\/(index.html|share.jpg|kissme.html|(?:assets|public|src)\/[a-zA-Z0-9._/-]+)$/.test(path)||path.includes('..'))throw new Error('Invalid path')
    const data=await readFile(here+path.slice(1))
    res.writeHead(200,{'Content-Type':types[path.split('.').pop()]||'text/plain','Cache-Control':'no-cache'})
    res.end(data)
  }catch{res.writeHead(404);res.end('Not found')}
}).listen(port,'127.0.0.1',()=>console.log('kissme — http://127.0.0.1:'+port+'/'))
