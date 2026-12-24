import {createServer,request} from 'node:http'
import {attachChat,refreshActivity} from './chatServer.ts'

// Fixed internal upstream. Preserve independent Set-Cookie headers and stream uploads.
const server=createServer((req,res)=>{
  if(req.url==='/healthz'){res.end('ok');return}
  if(!req.url.startsWith('/api/')){res.writeHead(404).end();return}
  const upstream=request({hostname:'api',path:req.url,method:req.method,headers:req.headers},response=>{
    const headers=response.headers
    const tags=headers['x-activity']
    delete headers['x-activity']
    delete headers['x-activity-key']
    if(typeof tags==='string'&&response.statusCode<300){
      refreshActivity(tags,req.url.includes('/chats/')&&req.url.endsWith('/read'))
    }
    res.writeHead(response.statusCode,headers)
    response.on('error',()=>res.destroy()).pipe(res)
  })
  upstream.setTimeout(60000,()=>upstream.destroy())
  upstream.on('error',()=>res.headersSent?res.destroy():res.writeHead(502).end())
  req.on('aborted',()=>upstream.destroy()).pipe(upstream)
})
attachChat(server,'http://api/api/v1/',true)
server.listen(8080,'0.0.0.0')
