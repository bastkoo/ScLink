import Friends,{type Summary} from './Friends'
import Devices from './Devices'
import {Presence} from './Presence'
import {useQuery} from '@tanstack/react-query'
import {client} from './queries'
import {CupArt,type PrizeCup} from './CupArt'
import {errorToast,redirectWithSuccess} from './feedback'
import ClubChampion from './ClubChampion'
import SchIcon from './SchIcon'
import RoleLabel from './RoleLabel'
import ProfileMonkey from './ProfileMonkey'
import ProfileBird from './ProfileBird'
import {PetPage} from './Pets'
import type {Companion,PetState} from './petTypes'
import {useEffect,useState,useRef,type FormEvent} from 'react'
import {ChevronLeft,ChevronRight,Award,CircleHelp,Camera,Paperclip,Image as ImageIcon,LockKeyhole,Save,Heart,MessageCircle,Flame,Settings,UserRound} from 'lucide-react'
import {api,message,type Post} from './feedApi'
import {PageHeader} from './Shared'
import type {User} from './Account'
import {PartyHat,BirthdayConfetti} from './Birthday'
import {List,Thread} from './Feed'
import Activity from './Activity'
import ProfileCat from './ProfileCat'
import Chat from './Chat'
import './showcase.css'
import Loading from './Loading'
import './feed.css'

type Details={
 full_name:string;avatar:string|null;cover_image:string|null;birthday:string|null;gender:string|null;
 bio:string|null;school_id:number|null;class_id:number|null
}
type School={id:number;name:string}
type Profile={friends?:Summary;birthday_locked_until?:string|null;club?:{id:number;name:string;logo:string|null;description:string}|null;role_label?:string|null;pet?:Companion|null;birthdayToday:boolean;title:string|null;self?:boolean;
 username:string;email:string;profile:Details|null;school:string|null;class_name:string|null;sch:number;hearts:number;activity:Record<string,number>;
 cups?:PrizeCup[];club_years?:number[];questions:number;answers:number;streak:number;longest:number;badges:{medal:'gold'|'silver'|'bronze';competition_id:number;competition_title:string;id:number;image:string|null;name:string;earned:string}[];
 schools:School[];classes:(School&{school_id:number})[]
}
function useData<T>(path:string){
 const {data,error,refetch}=useQuery({
   queryKey:['profile',path],staleTime:0,
   gcTime:path.startsWith('profiles/')?300_000:0,
   queryFn:({signal})=>api<T>(path,'GET',undefined,signal)
 },client)
 return {data:error?undefined:data,retry:refetch,state:error?<p role="alert">{message(error)}<button onClick={()=>void refetch()}>Thử lại</button></p>:<Loading/>}
}

function History({member}:{member?:string}){
 const url=(member?'profiles/'+member:'me')+'/posts?stream=1'
 return <section id="my-posts">
   <h2>Bài đăng{!member&&' của tôi'}</h2>
   <List<Post> key={url} url={url} empty="Chưa có bài đăng nào." render={post=><Thread key={post.id} post={post}/>}/>
 </section>
}

function alignMedal({currentTarget}:{currentTarget:HTMLAnchorElement}){
 const left=currentTarget.getBoundingClientRect().left
 currentTarget.style.setProperty('--tip-offset',Math.min(0,window.innerWidth-left-256)+'px')
}

function MedalShelf({years,medals}:{years:number[];medals:Profile['badges']}){
 const shelf=useRef<HTMLElement>(null)
 const [count,setCount]=useState(1)
 const [page,setPage]=useState(0)
 const total=years.length+medals.length
 useEffect(()=>{
   const el=shelf.current
   if(!el)return
   const measure=()=>setCount(Math.max(1,Math.floor((el.clientWidth-52)/84)))
   measure()
   if(typeof ResizeObserver==='undefined'){
     window.addEventListener('resize',measure)
     return ()=>window.removeEventListener('resize',measure)
   }
   const observer=new ResizeObserver(measure)
   observer.observe(el)
   return ()=>observer.disconnect()
 },[total])
 if(!total)return null
 const current=Math.min(page,Math.ceil(total/count)-1)
 const entries=[
   ...years.map(year=><ClubChampion year={year} key={'club'+year}/>),
   ...medals.map(b=>{
       const label='Huy chương '+({gold:'Vàng',silver:'Bạc',bronze:'Đồng'}[b.medal])+' - '+b.competition_title
       return <a key={b.id} href={'/cuoc-thi/'+b.competition_id} aria-label={label} className={'prize '+b.medal} onMouseEnter={alignMedal} onFocus={alignMedal}>
         {b.image?<img src={b.image} alt="" loading="lazy"/>:<Award size={34}/>}
         <span aria-hidden="true">{label}</span>
       </a>
   })
 ]
 return <section ref={shelf} className="showcase" aria-label="Tủ huy hiệu">
   <h2 className="medalCaption">Tủ huy hiệu</h2>
   {current>0&&<button className="medalPrev" aria-label="Huy hiệu trước" onClick={()=>setPage(current-1)}><ChevronLeft/></button>}
   {entries.slice(current*count,(current+1)*count)}
   {(current+1)*count<total&&<button className="medalNext" aria-label="Huy hiệu tiếp theo" onClick={()=>setPage(current+1)}><ChevronRight/></button>}
 </section>
}

function Personal({info,member,signedIn}:{info:Profile;member?:string;signedIn:boolean}){
 const profile=info.profile
 const medals=info.badges.filter(b=>b.competition_id&&b.medal&&b.competition_title)
 const stats=[
   {label:'Điểm Sch',value:info.sch,Icon:SchIcon,style:'sch'},
   {label:'Lượt thích',value:info.hearts,Icon:Heart,style:'hearts'},
   {label:'Streak',value:info.streak,Icon:Flame,style:'streak'},
   {label:'Câu hỏi',value:info.questions,Icon:CircleHelp,style:'questions'},
   {label:'Câu trả lời',value:info.answers,Icon:MessageCircle,style:'answers'}
 ]
 return <>
   {info.birthdayToday&&<BirthdayConfetti/>}
   <section className="personalCard">
     <div className="cover">{profile?.cover_image&&<img src={profile.cover_image} alt=""/>}</div>
     <div className="profileIntro">
       <div className="face"><Presence id={Number(member||0)}/>{info.birthdayToday&&<PartyHat/>}{profile?.avatar?<img alt="" src={profile.avatar}/>:<UserRound size={44}/>}</div>
       <div className="profileName">
         <h1>{profile?.full_name||info.username}<RoleLabel role={info.role_label}/></h1>
         <p>@{info.username}</p>
         {info.friends&&<Friends info={info.friends} signedIn={signedIn} own={!member||!!info.self}/>}
         {(info.class_name||info.school)&&<p>{[info.class_name,info.school].filter(Boolean).join(' · ')}</p>}
       </div>
       {(!member||info.self)?<a href="/tai-khoan"><Settings size={17}/> Chỉnh sửa</a>:signedIn&&info.friends?null:
         <a className="profileChat" href={'/nhan-tin?to='+member}><MessageCircle size={18}/>{signedIn?'Nhắn tin':'Đăng nhập để nhắn tin'}</a>}
       {profile?.bio&&<p className="bio">{profile.bio}</p>}
     </div>
     <dl className="profileStats" aria-label="Điểm và hoạt động">
       {stats.map(({label,value,Icon,style})=><div key={style} className={style}>
         <dt><Icon size={16} aria-hidden="true"/>{label}</dt>
         <dd>{value.toLocaleString('vi-VN')}</dd>
         {style==='streak'&&<dd className="bestStreak">Kỷ lục {info.longest}</dd>}
       </div>)}
     </dl>
   </section>
   {info.club&&<a className="profileClub" href={'/clb/'+info.club.id}>
     {info.club.logo&&<img src={info.club.logo} alt=""/>}<div><small>Câu lạc bộ</small><strong>{info.club.name}</strong></div><span>Đến CLB →</span>
   </a>}
   {!!info.cups?.length&&<section className="cupShelf"><h2>Tủ cúp Đấu trường Tri thức</h2>
     <div>{info.cups.map(c=><a href={c.gift?undefined:'/dau-truong/'+c.id} key={(c.gift?'gift':'cup')+c.id} aria-label={c.gift?'Cúp S'+c.season:c.title+' · S'+c.season}><CupArt type={c.trophy} season={c.season}/></a>)}</div>
   </section>}
   <MedalShelf years={info.club_years??[]} medals={medals}/>
   <Activity days={info.activity}/>
   <History member={member}/>
   <VisiblePet info={info} own={!member||!!info.self}/>
 </>
}

function VisiblePet({info,own}:{info:Profile;own:boolean}){
 const [pet,setPet]=useState(info.pet)
 useEffect(()=>{
   if(!own)return
   const change=(e:Event)=>{
     const value=(e as CustomEvent<PetState>).detail.pet
     setPet(value?.visible?value:null)
   }
   window.addEventListener('pet-change',change)
   return ()=>window.removeEventListener('pet-change',change)
 },[own])
 if(pet?.species==='monkey')return <ProfileMonkey level={pet.level}/>
 if(pet?.species==='sparrow'||pet?.species==='owl')return <ProfileBird kind={pet.species} level={pet.level}/>
 return pet?<ProfileCat key={pet.species+pet.level} kind={pet.species} level={pet.level}/>:null
}

function PhotoField({name,title,initial}:{name:string;title:string;initial?:string|null}){
 const [src,setSrc]=useState(initial)
 const [filename,setFilename]=useState('')
 useEffect(()=>()=>{if(src?.startsWith('blob:'))URL.revokeObjectURL(src)},[src])
 return <label className="pictureField">
   <span className="photoTitle">{title}</span>
   <span className={'photoPreview '+name}>
     {src?<img alt={title} src={src}/>:name==='avatar'?<UserRound size={38}/>:<ImageIcon size={32}/>}
   </span>
   <span className="pickPhoto"><Paperclip size={16}/>Chọn tệp</span>
   {filename&&<span className="photoName" title={filename}>{filename}</span>}
   <input aria-label={title} type="file" name={name} accept="image/jpeg,image/png,image/webp" onChange={e=>{
     const f=e.target.files?.[0];setFilename(f?.name??'');setSrc(f?URL.createObjectURL(f):initial)
   }}/>
 </label>
}

function Edit({info}:{info:Profile}){
 const profile=info.profile
 const [school,setSchool]=useState(profile?.school_id?.toString()||'')
 const [busy,setBusy]=useState(false)
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const body=new FormData(e.currentTarget)
   for(const key of ['avatar','cover_image']){
     const file=body.get(key) as File
     if(!file?.size)body.delete(key)
     else if(file.size>2097152){errorToast('Mỗi ảnh tối đa 2 MB.');return}
   }
   setBusy(true)
   try{await api('me','POST',body);if(body.get('password')){redirectWithSuccess('/','Đã đổi mật khẩu. Hãy đăng nhập lại.');return}redirectWithSuccess('/trang-ca-nhan','Đã cập nhật thông tin tài khoản.')}
   catch(err){errorToast(message(err));setBusy(false)}
 }
 return <form className="settings profileSettings" onSubmit={save}>
   <h1>Thông tin tài khoản</h1>
   <section className="settingsPanel settingsPictures">
     <h2><Camera/>Ảnh hồ sơ</h2>
     <p>JPG, PNG hoặc WebP · Tối đa 2 MB mỗi ảnh</p>
     <PhotoField name="avatar" title="Ảnh đại diện" initial={profile?.avatar}/>
     <PhotoField name="cover_image" title="Ảnh bìa" initial={profile?.cover_image}/>
   </section>
   <section className="settingsPanel settingsPersonal">
   <h2><UserRound/>Thông tin cá nhân</h2>
   <label>Họ và tên<input name="full_name" autoComplete="name" placeholder="Nhập họ và tên" defaultValue={profile?.full_name||''} required maxLength={100}/></label>
   <div className="pair">
     <label>Ngày sinh<input name="birthday" type="date" disabled={!!info.birthday_locked_until} required={!!profile?.birthday} defaultValue={profile?.birthday?.slice(0,10)||''}/>
       <small>{info.birthday_locked_until?'Có thể đổi từ '+info.birthday_locked_until.split('-').reverse().join('/')+'.':'Sau khi lưu ngày sinh mới, bạn cần đợi một năm để đổi lại.'}</small></label>
     <label>Giới tính<select name="gender" defaultValue={profile?.gender||''}>
       <option value="">Chưa chọn</option>
       <option value="Nam">Nam</option>
       <option value="Nữ">Nữ</option>
     </select></label>
     <label>Trường<select name="school_id" value={school} onChange={e=>setSchool(e.target.value)}>
       <option value="">Chưa chọn trường</option>{info.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
     </select></label>
     <label>Lớp<select key={school} name="class_id" defaultValue={school===String(profile?.school_id)?profile?.class_id??'':''}>
       <option value="">Chưa chọn lớp</option>{info.classes.filter(c=>String(c.school_id)===school).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
     </select></label>
   </div>
   <label>Giới thiệu<textarea name="bio" rows={3} defaultValue={profile?.bio||''} maxLength={1000}/></label>
   </section>
   <section className="settingsPanel settingsLogin">
   <h2><LockKeyhole/>Thông tin đăng nhập</h2>
   <p>Nhập mật khẩu hiện tại khi đổi email hoặc mật khẩu.</p>
   <div className="pair">
    <label>Tên đăng nhập<input autoComplete="username" readOnly value={info.username}/><small>Không thể đổi tên đăng nhập.</small></label>
    <label>Email<input type="email" name="email" autoComplete="email" required defaultValue={info.email}/></label>
   </div>
   <label>Mật khẩu hiện tại<input name="current_password" type="password" autoComplete="current-password"/></label>
   <div className="pair">
    <label>Mật khẩu mới<input name="password" type="password" autoComplete="new-password" minLength={8}/></label>
    <label>Nhập lại mật khẩu mới<input name="password_confirmation" type="password" autoComplete="new-password"/></label>
   </div>
   </section>
   <Devices/>
   <div className="settingsActions">

     <button className="primary" disabled={busy}>{busy?<Loading label="Đang lưu"/>:<><Save size={17}/>Lưu thay đổi</>}</button>
   </div>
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
   <main className={path==='/nhan-tin'?'memberPage chatPage':path==='/tai-khoan'?'memberPage settingsPage':'memberPage'}>
     {user===undefined?<Loading/>:!user&&!member?<section className="panel">Hãy đăng nhập để xem {path==='/nhan-tin'?'tin nhắn':path==='/thu-cung'?'thú cưng':'tài khoản'} của bạn.</section>:
     <div key={user?.username??'guest'}>
       {path==='/thu-cung'?<PetPage/>:path==='/nhan-tin'?<Chat/>:<DetailsPage signedIn={!!user} member={member} edit={path==='/tai-khoan'}/>}
     </div>}
   </main>
 </>
}
