import {useEffect,useState} from 'react'
import {Megaphone} from 'lucide-react'
import {api} from './feedApi'
import './noticeStrip.css'

type Notice={id:number;title:string;display_until:string}
export default function NoticeStrip(){
 const [items,setItems]=useState<Notice[]>([])
 const [index,select]=useState(0)
 const [paused,pause]=useState(false)
 useEffect(()=>{
   let request:AbortController|undefined
   async function refresh(){
     if(document.hidden)return
     request?.abort()
     const ctrl=new AbortController()
     request=ctrl
     const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})
     setItems(old=>old.filter(n=>n.display_until>=today))
     try{
       const result=await api<Notice[]>('announcements/active','GET',undefined,ctrl.signal)
       if(!ctrl.signal.aborted&&Array.isArray(result))setItems(result)
     }catch{/* Keep unexpired titles while offline. */}
   }
   void refresh()
   const poll=setInterval(refresh,60000)
   document.addEventListener('visibilitychange',refresh)
   window.addEventListener('announcements-change',refresh)
   return ()=>{request?.abort();clearInterval(poll);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('announcements-change',refresh)}
 },[])
 useEffect(()=>{
   if(paused||items.length<2)return
   const timer=setInterval(()=>select(i=>(i+1)%items.length),5000)
   return ()=>clearInterval(timer)
 },[items.length,paused])
 const item=items[index%items.length]
 if(!item)return null
 return <aside className="noticeStrip" aria-label="Thông báo nổi bật" onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)} onFocus={()=>pause(true)} onBlur={()=>pause(false)}>
   <a key={item.id} className={items.length>1?'rotatingNotice':undefined} href={'/thong-bao/'+item.id} title={item.title}><Megaphone size={17}/><strong>Thông báo:</strong><span>{item.title}</span></a>
 </aside>
}
