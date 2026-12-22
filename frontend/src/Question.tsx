import {useEffect,useState} from 'react'
import {ArrowLeft,ChevronRight} from 'lucide-react'
import {PageHeader} from './Shared'
import {Thread} from './Feed'
import {paths,sections} from './navigation'
import {api,message,types,type Post} from './feedApi'
import RichText from './RichText'
import Loading from './Loading'
import './feed.css'

type Detail={question:Post;related:{id:number;excerpt:string}[]}

export default function Question({id,channel}:{id:string;channel:number}){
  const [data,setData]=useState<Detail>()
  const [error,setError]=useState('')
  const [version,setVersion]=useState(0)
  useEffect(()=>{
    const request=new AbortController()
    const refresh=()=>setVersion(n=>n+1)
    window.addEventListener('account-change',refresh)
    const timer=setTimeout(()=>{
      const load=channel===1?api<Detail>('questions/'+id,'GET',undefined,request.signal):
        api<{items:Post[]}>('posts?type='+types[channel]+'&post='+id,'GET',undefined,request.signal)
          .then(({items})=>{
            if(!items.length)throw new Error('Bài viết không còn hiển thị.')
            return {question:items[0],related:[]}
          })
      load
        .then(result=>{if(!request.signal.aborted){setData(result);setError('')}})
        .catch(e=>{if(!request.signal.aborted)setError(message(e))})
    },0)
    return ()=>{
      window.removeEventListener('account-change',refresh)
      clearTimeout(timer)
      request.abort()
    }
  },[id,version,channel])
  return <>
    <PageHeader/>
    <main className="questionPage">
      <a className="returnLink" href={paths[channel===3?2:channel]}><ArrowLeft size={17}/>{sections[channel===3?2:channel]}</a>
      <h1>Chi tiết {channel===1?'câu hỏi':'bài viết'}</h1>
      {error?<p role="alert" className="panel">{error}<button onClick={()=>setVersion(n=>n+1)}>Thử lại</button></p>:!data?<Loading/>:<>
        <Thread key={version} post={data.question} detail/>
        {channel===1&&<section className="suggestions">
          <h2>Câu hỏi liên quan</h2>
          {!data.related.length?<p className="listState">Chưa có câu hỏi nào đủ tương đồng.</p>:
          <ol>{data.related.map(item=><li key={item.id}>
            <a href={'/hoi-dap/'+item.id}><RichText text={item.excerpt}/><ChevronRight size={19}/></a>
          </li>)}</ol>}
        </section>}
      </>}
    </main>
  </>
}
