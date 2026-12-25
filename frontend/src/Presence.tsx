import {useCallback,useSyncExternalStore} from 'react'
import {chatActive} from './live'
import './presence.css'

const watchers=new Map<()=>void,number>()
let online=new Set<number>()
let timer:number
let request:AbortController|undefined

let queued=false
function schedule(){
 if(request&&chatActive()&&!document.hidden){queued=true;return}
 request?.abort()
 request=undefined
 clearTimeout(timer)
 if(!watchers.size)return
 timer=window.setTimeout(refresh,150)
}
async function refresh(){
 queued=false
 const ctrl=request=new AbortController()
 const timeout=window.setTimeout(()=>ctrl.abort(),12000)
 const next=new Set<number>()
 const ids=[...new Set(watchers.values())]
 if(chatActive()&&!document.hidden){
   try{
     for(let i=0;i<ids.length;i+=100){
       const res=await fetch('/api/v1/me/presence?ids='+ids.slice(i,i+100).join(','),{signal:ctrl.signal,cache:'no-store',headers:{Accept:'application/json',...(i===0?{'X-Presence-Heartbeat':'1'}:{})}})
       if(!res.ok)break
       for(const id of await res.json())next.add(id)
     }
   }catch{/* Never show stale status on network failure. */}
 }
 clearTimeout(timeout)
 if(request!==ctrl)return
 request=undefined
 online=next
 for(const notify of watchers.keys())notify()
 if(chatActive()&&!document.hidden&&watchers.size)timer=window.setTimeout(refresh,queued?150:15000)
}
function subscribe(id:number,notify:()=>void){
 if(watchers.size===0){
   for(const event of ['account-change','presence-refresh'])window.addEventListener(event,schedule)
   document.addEventListener('visibilitychange',schedule)
 }
 watchers.set(notify,id)
 schedule()
 return ()=>{
   watchers.delete(notify)
   if(!watchers.size){
     clearTimeout(timer)
     request?.abort()
     request=undefined
     online.clear()
     for(const event of ['account-change','presence-refresh'])window.removeEventListener(event,schedule)
     document.removeEventListener('visibilitychange',schedule)
   }
 }
}
export function Presence({id,label=false}:{id:number;label?:boolean}){
 const active=useSyncExternalStore(useCallback((notify:()=>void)=>subscribe(id,notify),[id]),()=>online.has(id))
 if(!active)return null
 return label?<strong className="activeLabel">Đang hoạt động</strong>:<i className="activeDot" role="img" aria-label="Đang hoạt động" title="Đang hoạt động"/>
}
