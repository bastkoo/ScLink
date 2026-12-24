import {useQuery} from '@tanstack/react-query'
import {client} from './queries'
import AnnouncementList from './AnnouncementList'
import {useEffect} from 'react'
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
 const {data,error,refetch}=useQuery({
   queryKey:['news','item',id],staleTime:300_000,
   queryFn:({signal})=>api<Detail>('announcements/'+id,'GET',undefined,signal)
 },client)
 useEffect(()=>{if(data)document.title=data.item.title+' · SchoLink'},[data])
 return <><PageHeader/><main className="noticeDetail">
   {error?<p role="alert">{message(error)}<button onClick={()=>void refetch()}>Thử lại</button></p>:!data?<Loading/>:<>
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
