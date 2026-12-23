import AnnouncementList from './AnnouncementList'
import {useEffect,useState} from 'react'
import {Megaphone,ChevronRight} from 'lucide-react'
import {PageHeader} from './Shared'
import Loading from './Loading'
import {api,message} from './feedApi'
import {local} from './usePortal'

type Notice={id:number;title:string}
type Detail={item:Notice&{content:string;created_at:string};recent:Notice[]}
export default function Announcement({id}:{id?:string}){
 if(id)return <DetailView id={id}/>
 return <><PageHeader/><main className="allNotices"><AnnouncementList/></main></>
}
function DetailView({id}:{id:string}){
 const [data,setData]=useState<Detail>()
 const [error,setError]=useState('')
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
   const ctrl=new AbortController()
   api<Detail>('announcements/'+id,'GET',undefined,ctrl.signal).then(d=>{
     if(ctrl.signal.aborted)return
     setData(d);setError('');document.title=d.item.title+' · SchoLink'
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[id,retry])
 return <><PageHeader/><main className="noticeDetail">
   {error?<p role="alert">{error}<button onClick={()=>setRetry(n=>n+1)}>Thử lại</button></p>:!data?<Loading/>:<>
     <article><small><Megaphone size={17}/> Thông báo · {local(data.item.created_at)}</small>
       <h1>{data.item.title}</h1><p>{data.item.content}</p>
     </article>
     <aside className="panel"><h2>Thông báo gần đây</h2>
       {!data.recent.length&&<p>Chưa có thông báo khác.</p>}
       {data.recent.map(n=><a key={n.id} href={'/thong-bao/'+n.id}>{n.title}<ChevronRight size={16}/></a>)}
       <a className="allNoticeLink" href="/thong-bao">Xem tất cả thông báo <ChevronRight size={16}/></a>
     </aside>
   </>}
 </main></>
}
