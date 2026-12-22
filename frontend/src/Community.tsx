import {useEffect,useState} from 'react'
import {Search,TrendingUp,Menu,X,PencilLine} from 'lucide-react'
import {sections, icons, paths} from './navigation'
import {PageHeader, Weekly, Contest} from './Shared'
import Editor from './Editor'
import Feed from './Feed'
import {api,types,type Post} from './feedApi'
import './feed.css'

const topics=['Toán học','Góc học tập','Chuyện trường lớp','Ôn thi THPT','Tiếng Anh']

export default function Community({page}:{page:number}){
 const [query,setQuery]=useState('')
 const [menu,setMenu]=useState(false)
 const [version,setVersion]=useState(0)
 const [notice,setNotice]=useState('')
 const tab=query ? 0 : page
 function search(text:string){setQuery(text);setMenu(false)}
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
   const post=await api<Post>('posts','POST',body)
   const kind=types.indexOf(post.type)
   if(page && kind!==page){window.location.assign(paths[kind]);return}
   search('')
   setVersion(v=>v+1)
   setNotice('Đã đăng bài thành công.')
 }
 return <>
 <PageHeader>
 <button className="burger" aria-label="Danh mục" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
 <label className="search"><Search size={19}/><input aria-label="Tìm kiếm bài viết" type="search" maxLength={150} placeholder="Tìm kiếm trên SchoLink…" value={query} onChange={e=>search(e.target.value)}/></label>
 </PageHeader>
 <div className="layout">
 <aside className={menu?'left open':'left'}><nav>{sections.map((label,i)=>{
 const Icon=icons[i];return <a href={paths[i]} key={label} aria-current={tab===i?'page':undefined}><Icon/>{label}</a>})}</nav>
 <div className="topics"><h3><TrendingUp size={18}/> Gợi ý tìm kiếm</h3>{topics.map(t=><button key={t} onClick={()=>search(t)}><span>#</span>{t}</button>)}</div>
 </aside>
 <main>
 <section className="banner"><h1>Chào bạn đến với <br/><em>SchoLink!</em></h1><p>Cùng học, cùng chơi, cùng lớn lên.</p></section>
 <Editor page={page} onSend={publish}/>
 {notice&&<div className="toast" role="status">{notice}</div>}
 <div className="heading"><h2>{query?'Kết quả tìm kiếm':tab?sections[tab]:'Bảng tin'}</h2>
 <button onClick={()=>setVersion(v=>v+1)}>Làm mới</button></div>
 <div className="tabs">{['Tất cả',...sections.slice(1,4)].map((s,i)=><a key={s} aria-current={tab===i?'page':undefined} href={paths[i]}>{s}</a>)}</div>
 <Feed key={version} query={query} tab={tab}/>
 <div className="mobileExtras"><Weekly/><Contest/></div>
 </main>
 <aside className="right"><Weekly/><Contest/>
 <section className="panel preview"><h2><PencilLine/>Góc chia sẻ</h2><p>Bạn có thể đăng bài với tư cách khách. Nhấn LaTeX để soạn công thức hoặc nhập trực tiếp giữa hai dấu $.</p><p>Streak và cuộc thi hiện là dữ liệu mẫu.</p></section></aside>
 </div></>
}
