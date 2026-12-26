import {UserError} from './uiError'
import {useQuery} from '@tanstack/react-query'
import {client} from './queries'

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
  const {data,error,refetch}=useQuery({
    queryKey:['detail',channel,id],
    queryFn:async({signal}):Promise<Detail>=>{
      if(channel===1)return api<Detail>('questions/'+id,'GET',undefined,signal)
      const {items}=await api<{items:Post[]}>('posts?type='+types[channel]+'&post='+id,'GET',undefined,signal)
      if(!items.length)throw new UserError('Bài viết không còn hiển thị.')
      return {question:items[0],related:[]}
    }
  },client)
  return <>
    <PageHeader/>
    <main className="questionPage">
      <a className="returnLink" href={paths[channel===3?2:channel]}><ArrowLeft size={17}/>{sections[channel===3?2:channel]}</a>
      <h1>Chi tiết {channel===1?'câu hỏi':'bài viết'}</h1>
      {error?<p role="alert" className="panel">{message(error)}<button onClick={()=>void refetch()}>Thử lại</button></p>:!data?<Loading/>:<>
        <Thread key={id} post={data.question} detail/>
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
