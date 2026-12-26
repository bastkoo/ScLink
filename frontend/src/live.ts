import {statusError,UserError} from './uiError'
import {api,csrf} from './feedApi'

let realtime=false
export const arenaLive=()=>realtime&&connected()
let socket:WebSocket|undefined
let pending:((status:number)=>void)|undefined
export const connected=()=>socket?.readyState===WebSocket.OPEN
function update(peer?:number){
 window.dispatchEvent(new CustomEvent('chat-update',{detail:peer}))
 window.dispatchEvent(new Event('inbox-update'))
}

let owners=0
export const chatActive=()=>owners>0
let closeChat:(()=>void)|undefined
export function connectChat(){
 if(++owners===1){
   closeChat=startChat()
   window.dispatchEvent(new Event('presence-refresh'))
 }
 return ()=>{
   if(--owners===0){closeChat?.();closeChat=undefined;window.dispatchEvent(new Event('presence-refresh'))}
 }
}
function startChat(){
 let stopped=false
 let retry=1000
 let timer:number
 function start(){
   const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/scholink-chat')
   socket=ws
   ws.onopen=()=>{if(stopped)return;retry=1000;update()}
   ws.onmessage=event=>{
     const data=JSON.parse(event.data)
     if(typeof data.realtime==='boolean'){realtime=data.realtime;window.dispatchEvent(new Event('arena-connection'))}
     else if(data.arena)window.dispatchEvent(new CustomEvent('arena-update',{detail:data.arena}))
     else if(data.read)window.dispatchEvent(new Event('chat-seen'))
     else if(data.activity)window.dispatchEvent(new Event('social-update'))
     else if(data.status)pending?.(data.status)
     else if(data.peer)update(data.peer)
   }
   ws.onclose=()=>{
     if(stopped)return
     realtime=false
     window.dispatchEvent(new Event('arena-connection'))
     pending?.(0)
     window.dispatchEvent(new Event('chat-offline'))
     timer=window.setTimeout(start,retry)
     retry=Math.min(15000,retry*2)
   }
 }
 start()
 return ()=>{
   realtime=false;stopped=true;clearTimeout(timer);pending?.(0)
   if(socket){socket.onmessage=null;socket.close();socket=undefined}
 }
}

export async function sendChat(to:number,content:string){
 const token=await csrf()
 const ws=socket
 if(!ws||ws.readyState!==WebSocket.OPEN){
   const form=new FormData();form.set('content',content)
   await api('me/messages/to/'+to,'POST',form)
   update(to);return
 }
 if(pending)throw new UserError('Đang gửi tin nhắn trước. Hãy đợi một chút.')
 const status=await new Promise<number>(resolve=>{
   const timer=setTimeout(()=>{pending?.(0);ws.close()},13000)
   pending=code=>{clearTimeout(timer);pending=undefined;resolve(code)}
   ws.send(JSON.stringify({to,content,csrf:token}))
 })
 if(!status)throw new UserError('Mất kết nối. Kiểm tra lịch sử trước khi gửi lại.')
 if(status!==201)throw statusError(status,'me/messages/to/'+to)
}
