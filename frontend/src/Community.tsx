import {useQuery} from '@tanstack/react-query'
import {client,invalidate} from './queries'
import {Season} from './Season'
import TagBoard from './TagBoard'
import Hot,{type Ranks} from './HotBoard'
import {useStickyOffset} from './useStickyOffset'
import type {User} from './Account'
import {useEffect,useState,useRef} from 'react'
import {Search,Menu,X} from 'lucide-react'
import {sections, icons, paths} from './navigation'
import {usePortal} from './usePortal'
import {Daily,Contest} from './Portal'
import {PageHeader} from './Shared'
import Editor from './LazyEditor'
import Feed from './Feed'
import {api,types} from './feedApi'
import './feed.css'

const channelOrder=[2,1] // Bảng tin, Hỏi đáp
const channels=[
 {name:'Hỏi đáp',intro:'Cùng nhau giải bài, hiểu sâu hơn.'},
 {name:'Bảng tin',intro:'Tin tức, bài viết và chia sẻ từ cộng đồng SchoLink.'}
]

type Tag={tag:string;total:number}
type Board={rankings:Omit<Ranks,'tags'>;year:number;rank:Tag[];related:Tag[];channels:Record<string,number>}

export default function Community({page}:{page:number}){
 const [user,setUser]=useState<User|null>(null)
 const [query,setQuery]=useState(()=>new URLSearchParams(location.search).get('tag')?'#'+new URLSearchParams(location.search).get('tag'):new URLSearchParams(location.search).get('q')??'')
 const tag=query.trim().match(/^#([\p{L}\p{M}\p{N}_]{1,64})$/u)?.[1]?.toLowerCase()??''
 const layout=useRef<HTMLDivElement>(null)
 useStickyOffset(layout)
 const [menu,setMenu]=useState(false)
 const [version,setVersion]=useState(0)
 const [term,searchRank]=useState(tag)
 useEffect(()=>{
   const timer=setTimeout(()=>searchRank(tag),tag?180:0)
   return ()=>clearTimeout(timer)
 },[tag])
 const {data:board,isError:failed,refetch}=useQuery({
   queryKey:['ranks',term],staleTime:60_000,
   queryFn:({signal})=>api<Board>('hashtags?hot=1&tag='+encodeURIComponent(term),'GET',undefined,signal)
 },client)
 function refresh(){
   invalidate(['feed'])
   void refetch()
   setVersion(v=>v+1)
 }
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
 async function publish(body:FormData){
   await api('posts','POST',body)
   search('')
   refresh()
 }
 const hot=board?.rankings&&<Hot rankings={board.rankings}/>
 return <>
 <Season effect={data?.effect}/>
 <PageHeader onUser={setUser}>
 <button className="burger" aria-label="Danh mục" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
 <label className="search"><Search size={19}/><input aria-label="Tìm kiếm bài viết" type="search" maxLength={150} placeholder={`Tìm trong ${channel.name}…`} value={query} onChange={e=>search(e.target.value)}/></label>
 </PageHeader>
 <div className="layout communityLayout" ref={layout}>
 <aside className={menu?'left open':'left'}><nav>{[...channelOrder,...sections.map((_,i)=>i).slice(4)].map(i=>{
 const label=sections[i]
 const Icon=icons[i];return <a href={paths[i]} key={label} aria-current={tab===i?'page':undefined}><Icon/>{label}</a>})}</nav>
 <TagBoard year={board?.year} tags={board?.rank} active={tag} select={selectTag} retry={failed?()=>void refetch():undefined}/>
 <div className="compactHot">{hot}</div>
 </aside>
 <main>
 <section className={'banner channel channel'+page}><h1>{channel.name}</h1><p>{channel.intro}</p></section>
 <div className="tabs channels">{channelOrder.map(i=><a key={i} aria-current={page===i?'page':undefined} href={paths[i]}>{channels[i-1].name}</a>)}</div>
 <Editor loginRequired={!user} page={page} onSend={publish}/>

 {tag&&<section id="tagResults" className="panel relatedTags">
   <header><h2>#{tag}</h2><button aria-label="Bỏ lọc hashtag" onClick={()=>search('')}><X size={18}/></button></header>
   <div>{channelOrder.map(i=><a key={i} aria-current={page===i?'page':undefined} href={paths[i]+'?tag='+encodeURIComponent(tag)}>{channels[i-1].name} · {board?.channels[types[i]]??0}</a>)}</div>
   <h3>Hashtag tương tự</h3>
   {board?.related.length?<div>{board.related.map(t=><button key={t.tag} onClick={()=>selectTag(t.tag)}>#{t.tag}</button>)}</div>:<p>Chưa có hashtag tương tự trong năm nay.</p>}
 </section>}
 <div className="heading"><h2>{query?'Kết quả trong '+channel.name:page===1?'Câu hỏi mới nhất':'Bài đăng mới nhất'}</h2>
 <button onClick={refresh}>Làm mới</button></div>
 {location.search.includes('post=')&&<a className="returnLink" href={paths[page]}>Xem tất cả bài trong {channel.name}</a>}
 <Feed key={version} query={query} tab={tab}/>
 <div className="mobileExtras">{data?<><Daily data={data}/><Contest data={data}/></>:state}</div>
 </main>
 <aside className="right">{data?<><Daily data={data}/><Contest data={data}/></>:state}
 {hot}</aside>
 </div></>
}
