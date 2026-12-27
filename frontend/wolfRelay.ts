import {WebSocket,WebSocketServer} from 'ws'
import type {IncomingMessage} from 'node:http'
import type {Duplex} from 'node:stream'

export function wolfRelay(api:string){
 const hub=new WebSocketServer({noServer:true,maxPayload:120})
 const groups=new Map<string,Map<number,WebSocket>>()
 return async function upgrade(req:IncomingMessage,socket:Duplex,head:Buffer){
   const match=req.url?.match(/^\/wolf-voice\/(\d+)\/(\d+)$/)
   const cookie=req.headers.cookie
   if(!match||!cookie||!['https://'+req.headers.host,'http://'+req.headers.host].includes(req.headers.origin??'')){
     socket.destroy();return
   }
   const start=Date.now()
   try{
     async function authorize(){
     const res=await fetch(api+'me/wolf/'+match![1]+'?voice_check=1',{headers:{Cookie:cookie!,Accept:'application/json'},signal:AbortSignal.timeout(5000),redirect:'error'})
     if(!res.ok)throw Error()
     return await res.json() as {phase:string;id:number;me:number;serial:number;voice:boolean;channel:string;left:number}
     }
     const {id,me,serial,voice,channel,left,phase}=await authorize()
     const lobby=phase==='lobby'&&channel==='public'
     let end=lobby?start+10000:start+Number(left)
     if(voice!==true||!Number.isSafeInteger(me)||String(id)!==match[1]||String(serial)!==match[2]||
        !['public','wolves'].includes(channel)||!Number.isFinite(end)||end<=Date.now())throw Error()
     const key=[id,serial,channel].join(':')
     hub.handleUpgrade(req,socket,head,ws=>{
       const group=groups.get(key)??new Map<number,WebSocket>()
       groups.set(key,group)
       group.get(me)?.close()
       group.set(me,ws)
       let timer=setTimeout(expire,Math.min(5000,end-Date.now()))
       async function expire(){
         if(Date.now()<end&&ws.readyState===WebSocket.OPEN){
           try{
             const check=await authorize()
             if(ws.readyState===WebSocket.OPEN&&check.voice===true&&check.me===me&&check.id===id&&
               check.serial===serial&&check.phase===phase&&check.channel===channel){
               if(lobby)end=Date.now()+10000
               timer=setTimeout(expire,Math.min(5000,end-Date.now()))
               return
             }
           }catch{ws.close(1011);return}
         }
         ws.close(1000)
       }
       ws.on('error',()=>ws.terminate())
       ws.on('close',()=>{
         clearTimeout(timer)
         if(group.get(me)===ws)group.delete(me)
         if(!group.size)groups.delete(key)
       })
       let last=0
       ws.on('message',(chunk,binary)=>{
         const now=Date.now()
         if(!binary||!Buffer.isBuffer(chunk)||chunk.length!==120||group.get(me)!==ws||now>=end||now-last<20)return
         last=now
         const packet=Buffer.alloc(128)
         packet.writeDoubleLE(me)
         chunk.copy(packet,8)
         for(const peer of group.values()){
           if(peer!==ws&&peer.readyState===WebSocket.OPEN&&peer.bufferedAmount<1536)peer.send(packet)
         }
       })
     })
   }catch{socket.destroy()}
 }
}
