import {wolfRelay} from './wolfRelay.ts'
import {liveRedis} from './liveRedis.ts'
import {randomRelay} from './randomServer.ts'
import {createHmac} from 'node:crypto'
import {WebSocket,WebSocketServer} from 'ws'
import type {IncomingMessage} from 'node:http'
import type {Duplex} from 'node:stream'

type ChatHost={
 on(event:'upgrade',listener:(req:IncomingMessage,socket:Duplex,head:Buffer)=>void):unknown
 once(event:'close',listener:()=>void):unknown
}

const listeners=new Set<(tags:string,read:boolean)=>void>()
export function refreshActivity(tags:string,read=false){
 for(const listener of listeners)listener(tags,read)
}
export function attachChat(server:ChatHost,api='http://127.0.0.1:8000/api/v1/',useRedis=false){
 const voice=wolfRelay(api)
 const relay=randomRelay(api)
 const sockets=new WebSocketServer({noServer:true,maxPayload:24576})
 const users=new Map<WebSocket,number>()
 const bridge=useRedis?liveRedis(users):undefined
 const keys=new WeakMap<WebSocket,string>()
 const waiting=new WeakSet<WebSocket>()
 const notify=(id:number,peer:number)=>{
   for(const [socket,user] of users){
     if(user===id&&socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({peer}))
   }
 }
 server.on('upgrade',async(req,socket,head)=>{
   if(req.url?.startsWith('/wolf-voice/'))return voice(req,socket,head)
   if(req.url==='/scholink-random')return relay.upgrade(req,socket,head)
   if(req.url!=='/scholink-chat')return
   const origin=req.headers.origin
   if(!origin||!['http://'+req.headers.host,'https://'+req.headers.host].includes(origin)||!req.headers.cookie){
     socket.destroy();return
   }
   const headers={Cookie:req.headers.cookie,Accept:'application/json'}
   try{
     const res=await fetch(api+'auth/session',{headers:{...headers,'X-Live-Session':'1'},signal:AbortSignal.timeout(7000)})
     const {user}=await res.json() as {user?:{id:number}}
     if(!user?.id||socket.destroyed){socket.destroy();return}
     sockets.handleUpgrade(req,socket,head,ws=>{
       users.set(ws,user.id)
       bridge?.join(ws,user.id)
       keys.set(ws,res.headers.get('x-activity-key')??'')
       ws.on('pong',()=>waiting.delete(ws))
       ws.on('close',()=>users.delete(ws))
       ws.on('error',()=>ws.terminate())
       let sending=false
       ws.on('message',async raw=>{
         if(sending){ws.close(1008);return}
         sending=true
         try{
           const {to,content,csrf}=JSON.parse(raw.toString())
           if(!Number.isSafeInteger(to)||to<1||typeof content!=='string'||typeof csrf!=='string'){
             ws.close(1008);return
           }
           const result=await fetch(api+'me/messages/to/'+to,{
             method:'POST',headers:{...headers,'Content-Type':'application/json','X-CSRF-TOKEN':csrf},
             body:JSON.stringify({content}),signal:AbortSignal.timeout(10000)
           })
           if(result.status===201){
             notify(to,user.id);notify(user.id,to)
           }
           ws.send(JSON.stringify({status:result.status}))
           if([401,403,419].includes(result.status))ws.close()
         }catch{ws.close(1011)}
         finally{sending=false}
       })
     })
   }catch{socket.destroy()}
 })
 const refresh=(tags:string,read:boolean)=>{
   const [salt,...list]=tags.split('.')
   const lookup=new Set(list)
   for(const ws of users.keys()){
     const key=keys.get(ws)
     if(key&&ws.readyState===WebSocket.OPEN&&lookup.has(createHmac('sha256',key).update(salt).digest('hex'))){
       ws.send(JSON.stringify(read?{read:true}:{activity:true}))
     }
   }
 }
 listeners.add(refresh)
 const heartbeat=setInterval(()=>{
   bridge?.heartbeat()
   for(const ws of users.keys()){
     if(waiting.has(ws))ws.terminate()
     else if(ws.readyState===WebSocket.OPEN){waiting.add(ws);ws.ping()}
   }
 },25000)
 server.once('close',()=>{bridge?.close();relay.close();listeners.delete(refresh);clearInterval(heartbeat);for(const ws of users.keys())ws.terminate();sockets.close()})
}
