import {useEffect} from 'react'
import {csrf} from './feedApi'

export function useRoomPresence(kind:'wolf'|'board',id:number,player?:number){
 useEffect(()=>{
   if(!id||!player)return
   const tab=crypto.randomUUID?.()??'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,()=>crypto.getRandomValues(new Uint8Array(1))[0].toString(16).slice(-1))
   let away=false,disposed=false
   const path='/api/v1/me/room-presence/'+kind+'/'+id
   async function update(leave:boolean){
     try{
       const token=await csrf()
       if(away!==leave||(!leave&&disposed))return
       const response=await fetch(path,{method:'POST',keepalive:leave,
         headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':token},
         body:JSON.stringify({tab,leave})})
       if(!leave&&response.ok){
         const state=await response.json()
         if(!disposed&&!away&&state.active===false)location.replace(kind==='wolf'?'/giai-tri/ma-soi':'/giai-tri')
       }
     }catch{/* The next heartbeat retries. */}
   }
   function exit(){
     if(away)return
     away=true
     void update(true)
   }
   function resume(){
     away=false
     void update(false)
   }
   resume()
   const timer=setInterval(()=>{if(!away)void update(false)},30000)
   window.addEventListener('pagehide',exit)
   window.addEventListener('pageshow',resume)
   return ()=>{
     disposed=true
     clearInterval(timer)
     window.removeEventListener('pagehide',exit)
     window.removeEventListener('pageshow',resume)
     exit()
   }
 },[kind,id,player])
}
