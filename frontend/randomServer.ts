import {randomUUID} from 'node:crypto'
import {WebSocket,WebSocketServer} from 'ws'
import type {IncomingMessage} from 'node:http'
import type {Duplex} from 'node:stream'

type Participant={
 socket:WebSocket
 username:string
 role_label?:string|null
 room:string|null
 peer?:Participant
 turn:number
 wake:()=>void
}
function emit(client:Participant,data:object){
 if(client.socket.readyState===WebSocket.OPEN)client.socket.send(JSON.stringify(data))
}
export function randomRelay(api:string){
 const hub=new WebSocketServer({noServer:true,maxPayload:8192})
 const rooms=new Map<string,Participant>()
 const heartbeat=setInterval(()=>{
   for(const socket of hub.clients){
     if(!alive.delete(socket))socket.terminate()
     else socket.ping()
   }
 },10000)
 const alive=new WeakSet<WebSocket>()
 function detach(client:Participant){
   if(client.room)rooms.delete(client.room)
   const other=client.peer
   client.peer=undefined
   client.room=null
   if(other){
     other.peer=undefined
     other.room=null
     emit(other,{state:'waiting'})
     other.wake()
   }
 }
 function enter(client:Participant,room:string|null){
   if(room===client.room)return
   detach(client)
   if(!room){emit(client,{state:'waiting'});return}
   client.room=room
   const other=rooms.get(room)
   if(!other){rooms.set(room,client);return}
   if(other.peer||other===client){client.socket.close();return}
   client.peer=other;other.peer=client
   emit(client,{state:'paired',turn:++client.turn,username:other.username||null,role_label:other.role_label})
   emit(other,{state:'paired',turn:++other.turn,username:client.username||null,role_label:client.role_label})
   return true
 }
 function upgrade(req:IncomingMessage,socket:Duplex,head:Buffer){
   const cookie=req.headers.cookie
   if(!cookie||!['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin??'')){
     socket.destroy();return
   }
   hub.handleUpgrade(req,socket,head,ws=>{
     alive.add(ws)
     ws.on('pong',()=>alive.add(ws))
     ws.on('error',()=>ws.terminate())
     const ticket=randomUUID()
     let named=false,csrf='',joined=false,closed=false,busy=false,skip=false
     let timer=setTimeout(()=>ws.close(),8000)
     const client:Participant={socket:ws,username:'',room:null,turn:0,wake:()=>{clearTimeout(timer);timer=setTimeout(sync,100)}}
     async function request(action:string,room?:string|null){
       const response=await fetch(api+'me/connections',{
         method:'POST',headers:{Cookie:cookie!,Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':csrf},
         body:JSON.stringify({ticket,action,room}),signal:AbortSignal.timeout(7000)
       })
       if(!response.ok)throw new Error(String(response.status))
       const result=await response.json() as {room:string|null;username:string;role_label?:string|null}
       if(!result.username)throw new Error('Missing username')
       client.username=named?result.username:''
       client.role_label=named?result.role_label:undefined
       return result.room
     }
     async function sync(){
       if(busy||closed)return
       busy=true;clearTimeout(timer)
       try{
         const action=!joined?'join':skip?'skip':'pulse'
         const previous=client.room
         if(action==='skip')skip=false
         const room=await request(action,action==='skip'?previous:null)
         joined=true
         if(closed)return
         if(action==='join')emit(client,{state:'waiting'})
         if(!skip&&enter(client,room))await request('paired',room)
         timer=setTimeout(sync,skip?0:client.peer?4000:1500)
       }catch(e){
         if(!closed)ws.close(e instanceof Error&&e.message==='409'?4009:4010)
       }finally{
         busy=false
         if(closed&&joined)void request('leave').catch(()=>{})
       }
     }
     ws.on('close',()=>{
       closed=true;clearTimeout(timer)
       detach(client)
       if(joined&&!busy)void request('leave').catch(()=>{})
     })
     let windowStart=Date.now(),packets=0,texts=0
     ws.on('message',(raw,binary)=>{
       if(Date.now()-windowStart>=1000){windowStart=Date.now();packets=0;texts=0}
       if(++packets>90){ws.close(1008);return}
       const other=client.peer
       if(binary){
         if(!skip&&other&&Buffer.isBuffer(raw)&&raw.length===1284&&raw.readUInt32LE(0)===client.turn&&other.socket.bufferedAmount<16000){
           other.socket.send(raw.subarray(4))
         }
         return
       }
       try{
         const msg=JSON.parse(raw.toString())
         // An older tab may still promise anonymity. Require the updated lobby.
         if(!csrf&&typeof msg.named!=='boolean'){ws.close(4011);return}
         if(!csrf&&typeof msg.csrf==='string'&&msg.csrf){named=msg.named;csrf=msg.csrf;void sync();return}
         if(!other||skip||msg.turn!==client.turn)return
         if(msg.action==='skip'){
           skip=true
           emit(client,{state:'waiting'})
           void sync()
         }else if(msg.action==='mic'&&typeof msg.enabled==='boolean'){
           emit(other,{mic:msg.enabled})
         }else if(typeof msg.text==='string'&&msg.text.trim()&&msg.text.length<=1000&&++texts<=6){
           emit(other,{text:msg.text.trim()})
           emit(client,{text:msg.text.trim(),mine:true})
         }
       }catch{ws.close(1008)}
     })
   })
 }
 return {upgrade,close(){
   clearInterval(heartbeat)
   for(const ws of hub.clients)ws.terminate()
   hub.close()
 }}
}
