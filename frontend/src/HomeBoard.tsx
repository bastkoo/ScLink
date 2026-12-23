import TagBoard from './TagBoard'
import Hot,{type Ranks} from './HotBoard'
import {useEffect,useState} from 'react'
import {ArrowRight,Newspaper} from 'lucide-react'
import {Thread} from './Feed'
import {api,message,type Post} from './feedApi'
import Loading from './Loading'
import './homeBoard.css'

type Result={items:Post[];rankings:Ranks}
export default function HomeBoard(){
 const [data,setData]=useState<Result>()
 const [error,fail]=useState('')
 const [version,reload]=useState(0)
 useEffect(()=>{
   const ctrl=new AbortController()
   const timer=setTimeout(()=>{
     api<Result>('home-board','GET',undefined,ctrl.signal)
       .then(result=>{if(!ctrl.signal.aborted)setData(result)})
       .catch(e=>{if(!ctrl.signal.aborted)fail(message(e))})
   },0)
   return ()=>{clearTimeout(timer);ctrl.abort()}
 },[version])
 if(error)return <p role="alert">{error} <button onClick={()=>{fail('');reload(v=>v+1)}}>Thử lại</button></p>
 if(!data)return <Loading/>
 const {items,rankings}=data
 return <div className="homeColumns">
   <TagBoard year={rankings.year} tags={rankings.tags}/>
   <div className="homeStream">
     <h2><Newspaper size={21}/>Bảng tin</h2>
     {!items.length&&<p className="listState">Chưa có bài viết.</p>}
     {items.slice(0,10).map(post=><Thread key={post.id} post={post}/>)}
     <a className="goBoard" href="/bang-tin">Chuyển sang Bảng tin <ArrowRight size={17}/></a>
   </div>
   <Hot rankings={rankings}/>
 </div>
}
