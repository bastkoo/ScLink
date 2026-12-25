import {useEffect,useRef} from 'react'
import {api} from './feedApi'

const pending=new Map<number,()=>void>()
let batch:number|undefined
function record(id:number,onFailure:()=>void){
 pending.set(id,onFailure)
 if(batch!==undefined)return
 batch=window.setTimeout(()=>{
   batch=undefined
   const reads=new Map(pending)
   pending.clear()
   if(!reads.size)return
   void api('board/reads','POST',{ids:[...reads.keys()]}).catch(()=>reads.forEach(reset=>reset()))
 },250)
}
export function useBoardRead(id:number|null){
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   const el=ref.current
   if(!el||!id||!window.IntersectionObserver)return
   let timer=0
   let visible=false
   let recorded=false
   function schedule(){
     window.clearTimeout(timer)
     if(!visible||document.hidden||recorded)return
     timer=window.setTimeout(()=>{
       if(document.hidden||!visible)return
       recorded=true
       record(id!,()=>{recorded=false})
     },2000)
   }
   const observer=new IntersectionObserver(([entry])=>{
     const height=entry.boundingClientRect.height
     const next=entry.isIntersecting&&entry.intersectionRect.height>=Math.min(height*.5,220)
     if(next!==visible){visible=next;schedule()}
   },{rootMargin:'-100px 0px 0px',threshold:[0,.05,.1,.15,.2,.25,.3,.35,.4,.45,.5]})
   observer.observe(el)
   document.addEventListener('visibilitychange',schedule)
   window.addEventListener('account-change',cancel)
   function cancel(){pending.clear();window.clearTimeout(timer)}
   return ()=>{
     window.removeEventListener('account-change',cancel)
     observer.disconnect()
     window.clearTimeout(timer)
     document.removeEventListener('visibilitychange',schedule)
   }
 },[id])
 return ref
}
