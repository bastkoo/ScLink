import {createServer,request} from 'node:http'
import {request as secureRequest} from 'node:https'
import sirv from 'sirv'
import {attachChat,refreshActivity} from './chatServer.ts'

const origin=new URL(process.env.SCHOLINK_API_ORIGIN||'http://api')
if(!['http:','https:'].includes(origin.protocol)||origin.pathname!=='/'||origin.search||origin.hash||origin.username||origin.password){
  throw Error('SCHOLINK_API_ORIGIN must be an HTTP(S) origin without credentials or path')
}
const send=origin.protocol==='https:'?secureRequest:request
const assets=process.env.SCHOLINK_SERVE_WEB==='true'?sirv('dist',{single:true,etag:true}):null
if(assets&&!process.env.SCHOLINK_API_ORIGIN)throw Error('Set SCHOLINK_API_ORIGIN')

const server=createServer((req,res)=>{
  if(req.url==='/healthz'){res.end('ok');return}
  if(!req.url.startsWith('/api/')){
    if(assets&&['GET','HEAD'].includes(req.method))return assets(req,res)
    res.writeHead(404).end();return
  }
  const headers={...req.headers,host:origin.host}
  delete headers['x-live-session']
  delete headers['x-activity-key']
  const upstream=send(origin,{path:req.url,method:req.method,headers},response=>{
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
attachChat(server,origin.origin+'/api/v1/',true)
server.listen(Number(process.env.PORT||8080),'0.0.0.0')
