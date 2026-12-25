import TagBoard from './TagBoard'
import Hot,{type Ranks} from './HotBoard'
import {useQuery} from '@tanstack/react-query'
import {client} from './queries'
import {ArrowRight,Newspaper} from 'lucide-react'
import {Thread} from './Feed'
import {api,message,type Post} from './feedApi'
import Loading from './Loading'
import './homeBoard.css'

type Result={items:Post[];rankings:Ranks}
export default function HomeBoard(){
 const {data,error,refetch}=useQuery({
   queryKey:['home'],queryFn:({signal})=>api<Result>('home-board','GET',undefined,signal)
 },client)
 if(error&&!data)return <p role="alert">{message(error)} <button onClick={()=>void refetch()}>Thử lại</button></p>
 if(!data)return <Loading/>
 const {items,rankings}=data
 return <div className="homeColumns">
   <h2><Newspaper size={21}/>Bảng tin</h2>
   <TagBoard year={rankings.year} tags={rankings.tags}/>
   <div className="homeStream">
     {!items.length&&<p className="listState">Chưa có bài viết.</p>}
     {items.slice(0,10).map(post=><Thread key={post.id} post={post}/>)}
     <a className="goBoard" href="/bang-tin">Chuyển sang Bảng tin <ArrowRight size={17}/></a>
   </div>
   <Hot rankings={rankings}/>
 </div>
}
