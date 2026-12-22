import {useState} from 'react'
import {MessageCircle, VenetianMask, Search, Heart, Bookmark, Send,  TrendingUp, Menu, X, ChevronRight, PencilLine, Sparkles} from 'lucide-react'
import {sections, icons, paths} from './navigation'
import {PageHeader, Weekly, Contest} from './Shared'
const topics=['Toán học','Góc học tập','Chuyện trường lớp','Ôn thi THPT','Tiếng Anh']
const posts=[
 {type:1,author:'Minh Anh',time:'12 phút trước',title:'Có cách nào học thuộc công thức lượng giác dễ hơn không?',text:'Mình cứ nhầm công thức cộng với công thức nhân đôi. Mọi người có mẹo ghi nhớ hay cách suy luận nào dễ hiểu không, chỉ mình với!',tags:[0,3],likes:24,comments:12},
 {type:2,author:'Hoàng Nam',time:'28 phút trước',title:'Góc học tập của mọi người trông thế nào?',text:'Vừa dọn lại bàn học để lấy động lực cho tuần mới. Mình thích ngồi cạnh cửa sổ, nhất là những hôm trời mưa. Còn bạn thì sao?',tags:[1,2],likes:46,comments:18},
 {type:3,author:'Ẩn danh',time:'45 phút trước',title:'Gửi bạn ngồi cùng bàn',text:'Cảm ơn cậu vì đã để dành bộ đề tiếng Anh cho mình hôm nghỉ học. Mai mình mời cậu một ly trà đào nhé!',tags:[2,4],likes:38,comments:6},
]

export default function Community({page}:{page:number}){
 const [query,setQuery]=useState('')
 const [menu,setMenu]=useState(false)
 const tab=query ? 0 : page
 function search(text:string){setQuery(text);setMenu(false)}
 const visible=posts.filter(p=>(tab===0||p.type===tab)&&[p.title,p.text,p.author,...p.tags.map(i=>topics[i])].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 return <>
 <PageHeader>
 <button className="burger" aria-label="Danh mục" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>

 <label className="search"><Search size={19}/><input aria-label="Tìm kiếm bài viết" type="search" placeholder="Tìm kiếm trên SchoLink…" value={query} onChange={e=>search(e.target.value)}/></label>
 </PageHeader>
 <div className="layout">
 <aside className={menu?'left open':'left'}><nav>{sections.map((label,i)=>{
 const Icon=icons[i];return <a href={paths[i]} key={label} aria-current={tab===i?'page':undefined} ><Icon/>{label}</a>})}</nav>
 <div className="topics"><h3><TrendingUp size={18}/> Chủ đề nổi bật</h3>{topics.map(t=><button key={t} onClick={()=>search(t)}><span>#</span>{t}</button>)}</div>
 <small className="sample">SchoLink · Bản xem trước</small></aside>
 <main>
 <section className="banner"><h1>Chào bạn đến với <br/><em>SchoLink!</em></h1><p>Cùng học, cùng chơi, cùng lớn lên.</p></section>

 <div className="heading"><h2>{query?'Kết quả tìm kiếm':tab?sections[tab]:'Bảng tin'}</h2><span><Sparkles size={16}/> Bài viết mẫu</span></div>
 <div className="tabs">{['Tất cả',...sections.slice(1,4)].map((s,i)=><a key={s} aria-current={tab===i?"page":undefined} href={paths[i]}>{s}</a>)}</div>
 {!visible.length&&<section className="panel">Không tìm thấy bài viết. <button onClick={()=>search("")}>Xóa tìm kiếm</button></section>}
 {visible.map(p=><article key={p.title}>
 <div className="by">{p.type===3?<VenetianMask size={38}/>:<img alt="" src={'/avatar'+p.type+'.svg'}/>}<div><b>{p.author}</b><small>{p.time}</small></div>
 <span className={'badge b'+p.type}>{sections[p.type]}</span></div>
 <h3>{p.title}</h3><p>{p.text}</p>
 <div className="tags">{p.tags.map(i=><button key={i} onClick={()=>search(topics[i])}># {topics[i]}</button>)}</div>
 <footer><Heart/>{p.likes}<MessageCircle/>{p.comments}<Send/><Bookmark/></footer></article>)}
 <div className="mobileExtras"><Weekly/><Contest/></div>
 </main>
 <aside className="right"><Weekly/><Contest/>
 <section className="panel preview"><h2><PencilLine/>Góc trải nghiệm</h2><p>Bài viết và tiến độ là dữ liệu mẫu. Bạn đã có thể đăng ký và đăng nhập.</p><a href={paths[3]}>Xem Confession <ChevronRight size={17}/></a></section></aside>
 </div></>
}
