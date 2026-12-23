import type {User} from './Account'
import {useEffect,useState} from 'react'
import {Search,TrendingUp,Menu,X,PencilLine} from 'lucide-react'
import {sections, icons, paths} from './navigation'
import {usePortal} from './usePortal'
import {Daily,Contest} from './Portal'
import {PageHeader} from './Shared'
import Editor from './LazyEditor'
import Feed from './Feed'
import {api,types} from './feedApi'
import './feed.css'

const channels=[
 {name:'Hỏi đáp',intro:'Cùng nhau giải bài, hiểu sâu hơn.'},
 {name:'Bảng tin',intro:'Tin tức, bài viết và chia sẻ từ cộng đồng SchoLink.'}
]

type Tag={tag:string;total:number}
type Board={year:number;rank:Tag[];related:Tag[];channels:Record<string,number>}

export default function Community({page}:{page:number}){
 const [user,setUser]=useState<User|null>(null)
 const [query,setQuery]=useState(()=>new URLSearchParams(location.search).get('tag')?'#'+new URLSearchParams(location.search).get('tag'):new URLSearchParams(location.search).get('q')??'')
 const tag=query.trim().match(/^#([\p{L}\p{M}\p{N}_]{1,64})$/u)?.[1]?.toLowerCase()??''
 const [board,setBoard]=useState<Board>()
 const [failed,setFailed]=useState(false)
 const [menu,setMenu]=useState(false)
 const [version,setVersion]=useState(0)
 const [notice,setNotice]=useState('')
 useEffect(()=>{
   const ctrl=new AbortController()
   const timer=setTimeout(()=>{
     api<Board>('hashtags?tag='+encodeURIComponent(tag),'GET',undefined,ctrl.signal)
       .then(data=>{if(!ctrl.signal.aborted){setBoard(data);setFailed(false)}})
       .catch(()=>{if(!ctrl.signal.aborted)setFailed(true)})
   },tag?180:0)
   return ()=>{clearTimeout(timer);ctrl.abort()}
 },[version,tag])
 const {data,state}=usePortal()
 const tab=page
 const channel=channels[page-1]
 function search(text:string){
   setQuery(text);setMenu(false)
   const url=new URL(location.href)
   url.searchParams.delete('tag')
   url.searchParams.delete('q')
   if(text.startsWith('#')&&text.length>1)url.searchParams.set('tag',text.slice(1))
   history.replaceState(null,'',url)
 }
 function selectTag(value:string){
   search('#'+value)
   requestAnimationFrame(()=>document.getElementById('tagResults')?.scrollIntoView({block:'start'}))
 }
 useEffect(()=>{
   function changed(){setVersion(v=>v+1)}
   window.addEventListener('account-change',changed)
   return ()=>window.removeEventListener('account-change',changed)
 },[])
 useEffect(()=>{
   if(!notice)return
   const timer=setTimeout(()=>setNotice(''),3500)
   return ()=>clearTimeout(timer)
 },[notice])
 async function publish(body:FormData){
   await api('posts','POST',body)
   search('')
   setVersion(v=>v+1)
   setNotice('Đã đăng bài thành công.')
 }
 return <>
 <PageHeader onUser={setUser}>
 <button className="burger" aria-label="Danh mục" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
 <label className="search"><Search size={19}/><input aria-label="Tìm kiếm bài viết" type="search" maxLength={150} placeholder={`Tìm trong ${channel.name}…`} value={query} onChange={e=>search(e.target.value)}/></label>
 </PageHeader>
 <div className="layout">
 <aside className={menu?'left open':'left'}><nav>{sections.map((label,i)=>{
 if(i===0||i===3)return null
 const Icon=icons[i];return <a href={paths[i]} key={label} aria-current={tab===i?'page':undefined}><Icon/>{label}</a>})}</nav>
 <div className="topics yearly"><h3><TrendingUp size={18}/> BXH hashtag {board?.year}</h3>
 <small>Số bài đăng toàn hệ thống</small>
 {failed?<button onClick={()=>setVersion(v=>v+1)}>Thử lại</button>:!board?<p>Đang tải…</p>:board.rank.length?board.rank.map((t,i)=>
   <button key={t.tag} aria-pressed={tag===t.tag} onClick={()=>selectTag(t.tag)}>
     <i>{i+1}</i><span>#{t.tag}</span><b>{t.total.toLocaleString('vi-VN')}</b>
   </button>):<p>Chưa có hashtag trong năm nay.</p>}
 </div>
 </aside>
 <main>
 <section className={'banner channel channel'+page}><h1>{channel.name}</h1><p>{channel.intro}</p></section>
 <div className="tabs channels">{channels.map((c,i)=><a key={c.name} aria-current={page===i+1?'page':undefined} href={paths[i+1]}>{c.name}</a>)}</div>
 <Editor loginRequired={!user} page={page} onSend={publish}/>
 {notice&&<div className="toast" role="status">{notice}</div>}
 {tag&&<section id="tagResults" className="panel relatedTags">
   <header><h2>#{tag}</h2><button aria-label="Bỏ lọc hashtag" onClick={()=>search('')}><X size={18}/></button></header>
   <div>{channels.map((c,i)=><a key={c.name} aria-current={page===i+1?'page':undefined} href={paths[i+1]+'?tag='+encodeURIComponent(tag)}>{c.name} · {board?.channels[types[i+1]]??0}</a>)}</div>
   <h3>Hashtag tương tự</h3>
   {board?.related.length?<div>{board.related.map(t=><button key={t.tag} onClick={()=>selectTag(t.tag)}>#{t.tag}</button>)}</div>:<p>Chưa có hashtag tương tự trong năm nay.</p>}
 </section>}
 <div className="heading"><h2>{query?'Kết quả trong '+channel.name:page===1?'Câu hỏi mới nhất':'Bài đăng mới nhất'}</h2>
 <button onClick={()=>setVersion(v=>v+1)}>Làm mới</button></div>
 {location.search.includes('post=')&&<a className="returnLink" href={paths[page]}>Xem tất cả bài trong {channel.name}</a>}
 <Feed key={version} query={query} tab={tab}/>
 <div className="mobileExtras">{data?<><Daily data={data}/><Contest data={data}/></>:state}</div>
 </main>
 <aside className="right">{data?<><Daily data={data}/><Contest data={data}/></>:state}
 <section className="panel preview"><h2><PencilLine/>Góc chia sẻ</h2><p>{page===1?'Nhấn LaTeX để chèn công thức vào câu hỏi.':'Chia sẻ bài viết, tin tức hoặc gắn hashtag để mọi người dễ tìm thấy.'}</p></section></aside>
 </div></>
}
