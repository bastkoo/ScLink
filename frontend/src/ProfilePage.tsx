import {useEffect,useState,type FormEvent} from 'react'
import {Award,Camera,Coins,Heart,MessageCircle,ChevronLeft,ChevronRight,Flame,Settings,UserRound} from 'lucide-react'
import {api,message,type Post} from './feedApi'
import {PageHeader} from './Shared'
import type {User} from './Account'
import {PartyHat,BirthdayConfetti} from './Birthday'
import {Thread} from './Feed'
import Activity from './Activity'
import Chat from './Chat'
import './showcase.css'
import Loading from './Loading'
import './feed.css'

type Details={
 full_name:string;avatar:string|null;cover_image:string|null;birthday:string|null;gender:string|null;
 bio:string|null;school_id:number|null;class_id:number|null
}
type School={id:number;name:string}
type Profile={birthdayToday:boolean;title:string|null;self?:boolean;
 username:string;email:string;profile:Details|null;school:string|null;class_name:string|null;sch:number;hearts:number;activity:Record<string,number>;
 questions:number;answers:number;streak:number;longest:number;badges:{id:number;image:string|null;name:string;earned:string}[];
 schools:School[];classes:(School&{school_id:number})[]
}
type Pagination<T>={data:T[];current_page:number;last_page:number;total:number}
function useData<T>(path:string){
 const [result,setResult]=useState<{path:string;data?:T;error?:string}>()
 const [attempt,setAttempt]=useState(0)
 useEffect(()=>{
   const ctrl=new AbortController()
   api<T>(path,'GET',undefined,ctrl.signal).then(data=>{
     if(!ctrl.signal.aborted)setResult({path,data})
   }).catch(e=>{if(!ctrl.signal.aborted)setResult({path,error:message(e)})})
   return ()=>ctrl.abort()
 },[path,attempt])
 const retry=()=>setAttempt(n=>n+1)
 return {data:result?.path===path?result.data:undefined,retry,
   state:result?.path===path&&result.error?<p role="alert">{result.error}<button onClick={retry}>Thử lại</button></p>:<Loading/>}
}

function Pages({page,max,change}:{page:number;max:number;change:(n:number)=>void}){
 if(max<=1)return null
 return <div className="pageNumbers">
   <button disabled={page===1} onClick={()=>change(page-1)}><ChevronLeft size={18}/>Trước</button>
   <span>Trang {page} / {max}</span>
   <button disabled={page>=max} onClick={()=>change(page+1)}>Sau<ChevronRight size={18}/></button>
 </div>
}

function History({member}:{member?:string}){
 const [page,setPage]=useState(1)
 const {data,state}=useData<Pagination<Post>>((member?'profiles/'+member:'me')+'/posts?page='+page)
 return <section id="my-posts">
   <h2>Bài đăng{!member&&' của tôi'}</h2>
   {!data?state:<>
     {data.data.length?data.data.map(post=><Thread key={post.id} post={post}/>):<p className="listState">Chưa có bài đăng nào.</p>}
     <Pages page={page} max={data.last_page} change={n=>{setPage(n);document.getElementById('my-posts')?.scrollIntoView()}}/>
   </>}
 </section>
}

function Personal({info,member,signedIn}:{info:Profile;member?:string;signedIn:boolean}){
 const profile=info.profile
 const stats=[['Câu hỏi',info.questions],['Câu trả lời',info.answers]]
 return <>
   {info.birthdayToday&&<BirthdayConfetti/>}
   <section className="personalCard">
     <div className="cover">{profile?.cover_image&&<img src={profile.cover_image} alt=""/>}</div>
     <div className="profileIntro">
       <div className="face">{info.birthdayToday&&<PartyHat/>}{profile?.avatar?<img alt="" src={profile.avatar}/>:<UserRound size={44}/>}</div>
       {(!member||info.self)&&<a href="/tai-khoan"><Settings size={17}/> Chỉnh sửa</a>}
       <h1>{profile?.full_name||info.username}</h1>
       <p>@{info.username}</p>
       <p>{[info.class_name,info.school].filter(Boolean).join(' · ')}</p>
       {member&&!info.self&&<div className="profileChat"><a href={'/nhan-tin?to='+member}><MessageCircle size={18}/>{signedIn?'Nhắn tin':'Đăng nhập để nhắn tin'}</a></div>}
       {profile?.bio&&<p className="bio">{profile.bio}</p>}
     </div>
     <dl>{stats.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
   </section>
   <section className="showcase" aria-label="Thành tích">
     <header><span><Award size={32}/></span><div><small>Danh hiệu hiện tại</small>
       <h2>{info.title||'Chưa có danh hiệu'}</h2></div></header>
     <div className="scoreLine">
       <div><Coins/><span>Điểm Sch</span><strong>{Number(info.sch).toLocaleString('vi-VN')}</strong></div>
       <div><Heart/><span>Lượt thích</span><strong>{Number(info.hearts).toLocaleString('vi-VN')}</strong></div>
       <div><Flame/><span>Streak</span><strong>{info.streak}</strong><small>Kỷ lục {info.longest}</small></div>
     </div>
     <h3>Bộ sưu tập huy hiệu · {info.badges.length}</h3>
     {info.badges.length?<ul>{info.badges.map(b=><li key={b.id}>{b.image?<img className="earnedMedal" src={b.image} alt={b.name} loading="lazy"/>:<Award/>}<div>{b.name}<small>{new Date(b.earned).toLocaleDateString('vi-VN')}</small></div></li>)}</ul>:<p>Chưa nhận được huy hiệu nào.</p>}
   </section>
   <Activity days={info.activity}/>
   <History member={member}/>
 </>
}

function PhotoField({name,title,initial}:{name:string;title:string;initial?:string|null}){
 const [src,setSrc]=useState(initial)
 useEffect(()=>()=>{if(src?.startsWith('blob:'))URL.revokeObjectURL(src)},[src])
 return <label className="pictureField">
   <span><Camera size={16}/>{title}</span>
   {src&&<img className={name} alt={title} src={src}/>}
   <input type="file" name={name} accept="image/jpeg,image/png,image/webp" onChange={e=>{
     const f=e.target.files?.[0];setSrc(f?URL.createObjectURL(f):initial)
   }}/>
 </label>
}

function Edit({info}:{info:Profile}){
 const profile=info.profile
 const [school,setSchool]=useState(profile?.school_id?.toString()||'')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const body=new FormData(e.currentTarget)
   for(const key of ['avatar','cover_image']){
     const file=body.get(key) as File
     if(!file?.size)body.delete(key)
     else if(file.size>2097152){setError('Mỗi ảnh tối đa 2 MB.');return}
   }
   setBusy(true);setError('')
   try{await api('me','POST',body);location.assign('/trang-ca-nhan')}
   catch(err){setError(message(err));setBusy(false)}
 }
 return <form className="panel settings" onSubmit={save}>
   <h1>Thông tin tài khoản</h1>
   <p>Chọn ảnh JPG, PNG hoặc WebP, tối đa 2 MB mỗi ảnh.</p>
   <div className="pair">
     <PhotoField name="avatar" title="Ảnh đại diện" initial={profile?.avatar}/>
     <PhotoField name="cover_image" title="Ảnh bìa" initial={profile?.cover_image}/>
   </div>
   <label>Họ và tên<input name="full_name" autoComplete="name" defaultValue={profile?.full_name||info.username} required maxLength={100}/></label>
   <div className="pair">
     <label>Ngày sinh<input name="birthday" type="date" defaultValue={profile?.birthday?.slice(0,10)||''}/></label>
     <label>Giới tính<input name="gender" maxLength={20} defaultValue={profile?.gender||''} placeholder="Không bắt buộc"/></label>
     <label>Trường<select name="school_id" value={school} onChange={e=>setSchool(e.target.value)}>
       <option value="">Chưa chọn trường</option>{info.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
     </select></label>
     <label>Lớp<select key={school} name="class_id" defaultValue={school===String(profile?.school_id)?profile?.class_id??'':''}>
       <option value="">Chưa chọn lớp</option>{info.classes.filter(c=>String(c.school_id)===school).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
     </select></label>
   </div>
   <label>Giới thiệu<textarea name="bio" rows={3} defaultValue={profile?.bio||''} maxLength={1000}/></label>
   <h2>Thông tin đăng nhập</h2>
   <p>Nhập mật khẩu hiện tại khi đổi tên đăng nhập, email hoặc mật khẩu.</p>
   <div className="pair">
    <label>Tên đăng nhập<input name="username" autoComplete="username" required defaultValue={info.username} maxLength={50}/></label>
    <label>Email<input type="email" name="email" autoComplete="email" required defaultValue={info.email}/></label>
   </div>
   <label>Mật khẩu hiện tại<input name="current_password" type="password" autoComplete="current-password"/></label>
   <div className="pair">
    <label>Mật khẩu mới<input name="password" type="password" autoComplete="new-password" minLength={8}/></label>
    <label>Nhập lại mật khẩu mới<input name="password_confirmation" type="password" autoComplete="new-password"/></label>
   </div>
   {error&&<p role="alert">{error}</p>}
   <button className="primary" disabled={busy}>{busy?<Loading label="Đang lưu"/>:'Lưu thay đổi'}</button>
 </form>
}
function DetailsPage({edit,member,signedIn}:{edit:boolean;member?:string;signedIn:boolean}){
 const {data,state}=useData<Profile>(member?'profiles/'+member:edit?'me?edit=1':'me')
 if(!data)return state
 return edit?<Edit info={data}/>:<Personal info={data} member={member} signedIn={signedIn}/>
}

export default function ProfilePage({path,member}:{path:string;member?:string}){
 const [user,setUser]=useState<User|null>()
 return <>
   <PageHeader onUser={setUser}/>
   <main className={path==='/nhan-tin'?'memberPage chatPage':'memberPage'}>
     {user===undefined?<Loading/>:!user&&!member?<section className="panel">Hãy đăng nhập để xem {path==='/nhan-tin'?'tin nhắn':'tài khoản'} của bạn.</section>:
     <div key={user?.username??'guest'}>
       {path==='/nhan-tin'?<Chat/>:<DetailsPage signedIn={!!user} member={member} edit={path==='/tai-khoan'}/>}
     </div>}
   </main>
 </>
}
