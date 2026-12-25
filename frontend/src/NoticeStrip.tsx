import {useQuery} from '@tanstack/react-query'
import {client} from './queries'
import {useEffect,useState} from 'react'
import {Megaphone} from 'lucide-react'
import {api} from './feedApi'
import './noticeStrip.css'

type Notice={id:number;title:string;display_until:string}
export default function NoticeStrip(){

 const [index,select]=useState(0)
 const [paused,pause]=useState(false)
 const {data,refetch}=useQuery({
   queryKey:['news','active'],staleTime:60_000,refetchInterval:60_000,refetchOnWindowFocus:true,
   queryFn:({signal})=>api<Notice[]>('announcements/active','GET',undefined,signal)
 },client)
 const [today,day]=useState(()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}))
 useEffect(()=>{
   const timer=setInterval(()=>day(new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})),60000)
   return ()=>clearInterval(timer)
 },[])
 const items=Array.isArray(data)?data.filter(n=>n.display_until>=today):[]
 useEffect(()=>{
   const refresh=()=>void refetch()
   window.addEventListener('announcements-change',refresh)
   return ()=>window.removeEventListener('announcements-change',refresh)
 },[refetch])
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
