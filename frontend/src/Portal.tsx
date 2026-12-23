import PageNav from './PageNav'
import {FinalBoard} from './Quiz'
import MailHeart from './MailHeart'
import {useEffect,useRef,useState} from 'react'
import ChatFriends from './ChatFriends'
import {X,Flame,Megaphone,Trophy,MessageCircle,ArrowUpRight} from 'lucide-react'
import {api,message} from './feedApi'
import Editor from './LazyEditor'
import RichText from './RichText'
import Attachments from './Attachments'
import './feed.css'
import './portal.css'

import {local,usePortal,type Data} from './usePortal'
export function Daily({data}:{data:Data}){
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function check(){
   setBusy(true);setError('')
   try{await api('checkin','POST');window.dispatchEvent(new Event('daily-refresh'))}
   catch(e){setError(message(e))}
   finally{setBusy(false)}
 }
 const completed=data.tasks.filter(t=>t.progress>=t.target).length
 const remaining=data.tasks.length-completed
 return <section className="panel portalBox">
   <h2><Flame color="#da5107" fill="#ffba45"/> Streak · {data.streak} ngày</h2>
   <h3>Nhiệm vụ hôm nay {data.signedIn&&data.tasks.length>0&&' · '+completed+'/'+data.tasks.length}</h3>
   {data.tasks.map((t,i)=><div className="taskLine" key={i}>
     <b>{t.title}</b> · {t.progress}/{t.target}
     <progress value={t.progress} max={t.target}/>
     {data.signedIn&&t.action==='daily_checkin'&&!t.progress&&<button className="primary" disabled={busy} onClick={check}>Điểm danh</button>}
   </div>)}
   <p>{!data.tasks.length?'Hôm nay chưa có nhiệm vụ.':!data.signedIn?'Đăng nhập để giữ streak.':remaining===0?'Đã hoàn thành tất cả nhiệm vụ và giữ streak hôm nay!':'Còn '+remaining+' nhiệm vụ cần hoàn thành để giữ streak hôm nay.'}</p>
   {error&&<p role="alert">{error}</p>}
 </section>
}
function Countdown({label,until,now}:{label:string;until:number;now:number}){
 const seconds=Math.max(0,Math.ceil((until-now)/1000))
 const values=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
 return <div className="raceClock">
   <b>{label}</b><time>{new Date(until).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'})}</time>
   <div role="timer">{['Ngày','Giờ','Phút','Giây'].map((unit,i)=><span key={unit}><strong>{String(values[i]).padStart(2,'0')}</strong>{unit}</span>)}</div>
 </div>
}
type Race=Data['contests'][number]
function RaceCard({race,now,signedIn}:{race:Race;now:number;signedIn:boolean}){
 const [busy,setBusy]=useState(false)
 const [saved,setSaved]=useState(false)
 const [error,setError]=useState('')
 const start=Date.parse(race.start_at.replace(' ','T')+'Z')
 const end=Date.parse(race.end_at.replace(' ','T')+'Z')
 const ended=race.status==='finished'||now>=end
 const started=now>=start||race.status==='ongoing'
 const registered=race.registered||saved
 const full=race.occupied>=race.max_participants
 async function register(){
   if(!signedIn){window.dispatchEvent(new Event('scholink-login'));return}
   setBusy(true);setError('')
   try{
     await api('competitions/'+race.id+'/register','POST')
     setSaved(true)
     window.dispatchEvent(new Event('daily-refresh'))
   }catch(e){setError(message(e));window.dispatchEvent(new Event('daily-refresh'))}
   finally{setBusy(false)}
 }
 if(ended)return <article className="pastRace">
   <div> <span>Đã kết thúc</span><h3><a className="raceDetailLink" href={'/cuoc-thi/'+race.id}>{race.title}</a></h3>
     <p>{local(race.start_at)} – {local(race.end_at)}</p>
     <p>{race.questions} câu · {race.duration_minutes} phút · {race.occupied} lượt đăng ký</p>
     
   </div>
   <FinalBoard id={race.id}/>
 </article>
 return <article className={started?'raceCard live':'raceCard'}>
   <div>
     <div className="raceFlag"><Trophy size={17}/>{started?'Đang diễn ra':'Sắp diễn ra'}</div>
     <h3><a className="raceDetailLink" href={'/cuoc-thi/'+race.id}>{race.title}</a></h3>
     {race.description&&<p>{race.description}</p>}
     <p>{race.questions} câu · {race.duration_minutes} phút · {race.occupied}/{race.max_participants} đã đăng ký</p>
     <div className="prizeLine">{Object.entries({gold:'Vàng',silver:'Bạc',bronze:'Đồng'}).map(([k,label],i)=>{
       const prize=race.prizes?.[i]
       if(!race.medals?.[k]&&!prize?.beans&&!prize?.sch)return null
       return <div key={k}>{race.medals?.[k]&&<img alt={'Huy hiệu '+label} src={race.medals[k]} loading="lazy"/>}{label}
         {!!prize?.beans&&<small>{prize.beans} Đậu</small>}{!!prize?.sch&&<small>{prize.sch} Sch</small>}</div>
     })}</div>
     {started?<div>
       {!signedIn?<button className="primary" onClick={()=>window.dispatchEvent(new Event('scholink-login'))}>Đăng nhập để thi</button>
       :registered&&race.attempt!=='graded'?<a className="primary" href={'/cuoc-thi/'+race.id+'/thi'}>{race.attempt==='in_progress'?'Tiếp tục thi':'Vào thi'}</a>
       :<span>{race.attempt==='graded'?'Đã hoàn thành':'Đã đóng đăng ký'}</span>}
     </div>:registered?<b className="raceJoined">✓ Đã đăng ký</b>:!started&&<button disabled={busy||full} className="primary" onClick={register}>
       {busy?'Đang đăng ký…':full?'Đã đủ người':'Đăng ký ngay'}</button>}
     {error&&<p role="alert">{error}</p>}
   </div>
   <div className="clocks">
     {!started&&<Countdown label="Bắt đầu sau" until={start} now={now}/>}
     <Countdown label="Kết thúc sau" until={end} now={now}/>
   </div>
 </article>
}
export function Contest({data,home=false,history=false}:{data:Data;home?:boolean;history?:boolean}){
 const [filter,setFilter]=useState('all')
 const [requested,setRequested]=useState(1)
 const section=useRef<HTMLElement>(null)
 const [clock,setClock]=useState(()=>Date.now())
 useEffect(()=>{
   if(!data.contests.length)return
   const timer=setInterval(()=>setClock(Date.now()),1000)
   return ()=>clearInterval(timer)
 },[data.contests.length])
 const now=clock+data.clockOffset
 function phase(c:Race){
   if(c.status==='finished'||Date.parse(c.end_at.replace(' ','T')+'Z')<=now)return 'past'
   return c.status==='ongoing'||Date.parse(c.start_at.replace(' ','T')+'Z')<=now?'live':'soon'
 }
 const groups=[
   {key:'live',label:'Đang diễn ra',items:data.contests.filter(c=>phase(c)==='live')},
   {key:'soon',label:'Sắp diễn ra',items:data.contests.filter(c=>phase(c)==='soon')},
   ...(history?[{key:'past',label:'Đã kết thúc',items:data.contests.filter(c=>phase(c)==='past').sort((a,b)=>b.end_at.localeCompare(a.end_at))}]:[])
 ]
 const visible=groups.filter(g=>g.items.length&&(filter==='all'||filter===g.key))
 const ordered=visible.flatMap(g=>g.items)
 const max=Math.max(1,Math.ceil(ordered.length/5))
 const page=Math.min(requested,max)
 const subset=new Set(ordered.slice((page-1)*5,page*5))
 const shown=history?visible.map(g=>({...g,items:g.items.filter(c=>subset.has(c))})).filter(g=>g.items.length):visible
 if(!visible.length&&home)return null
 return <section className="raceSection" ref={section}>
   <h2><Trophy size={22}/> Cuộc thi vui</h2>
   {history&&<div className="raceFilters" role="group" aria-label="Trạng thái cuộc thi">
     {[{key:'all',label:'Tất cả',items:data.contests},...groups].map(g=>
       <button key={g.key} aria-pressed={filter===g.key} onClick={()=>{setRequested(1);setFilter(g.key)}}>{g.label} · {g.items.length}</button>)}
   </div>}
   {!visible.length&&<p>{history?'Chưa có cuộc thi phù hợp.':'Chưa có cuộc thi đang mở.'}</p>}
   {shown.map(g=><div key={g.key}>
     {history&&filter==='all'&&<h3 className="raceGroup">{g.label}</h3>}
     {g.items.map(c=><RaceCard key={c.id} race={c} now={now} signedIn={data.signedIn}/>)}
   </div>)}
   {history&&<PageNav page={page} max={max} change={n=>{setRequested(n);section.current?.scrollIntoView({block:'start'})}}/>}
 </section>
}
export function Feature({page}:{page:number}){
 const {data,state}=usePortal(page===5)
 return data?page===5?<Contest data={data} history/>:<Daily data={data}/>:state
}
function ConfessionDialog({close,sent}:{close:()=>void;sent:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [sending,setSending]=useState(false)
 useEffect(()=>{
   const el=dialog.current!
   el.showModal()
   return ()=>el.close()
 },[])
 return <dialog className="confessionDialog" aria-label="Gửi Confession" ref={dialog}
   onCancel={e=>{e.preventDefault();if(!sending)close()}}>
   <button type="button" className="closeLetter" aria-label="Đóng" disabled={sending} onClick={close}><X size={20}/></button>
   <Editor page={3} onSend={async body=>{
     setSending(true)
     try{await api('confessions','POST',body);sent()}
     finally{setSending(false)}
   }}/>
 </dialog>
}

function Confession({data}:{data:Data}){
 const [open,setOpen]=useState(false)
 const [sent,setSent]=useState(false)
 const latest=data.latest
 useEffect(()=>{if(location.hash==='#confession')document.getElementById('confession')?.scrollIntoView()},[])
 return <section className="letterBox" id="confession">
   <div className="letterTop">
     <h2><span><MailHeart size={30}/></span>Confession</h2>
     <button aria-haspopup="dialog" onClick={()=>{if(!data.signedIn){window.dispatchEvent(new Event('scholink-login'));return}setOpen(true);setSent(false)}}>Gửi Confession</button>
   </div>
   {sent&&<p role="status">Đã gửi đến quản trị viên. Bài chỉ hiển thị sau khi được duyệt.</p>}
   {open&&<ConfessionDialog close={()=>setOpen(false)} sent={()=>{setSent(true);setOpen(false)}}/>}
   {latest?<div className="letterPaper">
     <a href={'/confession/'+latest.id+'?reply=1'} className="letterLink">
       <b className="confessionSender">SchoLink CONFESSTIONS</b>
       <RichText text={latest.content}/>
       <span><MessageCircle size={18}/>{latest.comments?latest.comments+' bình luận':'Viết bình luận'} <ArrowUpRight size={17}/></span>
     </a>
     <Attachments images={latest.images}/>
   </div>:<p>Chưa có Confession được duyệt.</p>}
 </section>
}
function TomatoClock(){
 return <svg className="tomatoClock" viewBox="0 0 84 82" aria-hidden="true">
   <ellipse cx="42" cy="75" rx="25" ry="4" fill="#db8167" opacity=".25"/>
   <g className="tomatoBody">
     <path d="M42 19C12 9 3 40 15 60Q25 76 42 71Q60 76 70 59C81 32 66 11 42 19" fill="#f26353" stroke="#b63d35" strokeWidth="2.5"/>
     <path d="M14 43Q16 18 35 24" fill="none" stroke="#ffad8d" strokeWidth="5" strokeLinecap="round"/>
     <path d="M42 18Q34 7 22 10L32 19L25 24Q37 25 42 20Q47 26 59 23L53 18L62 10Q51 8 44 16L46 5" fill="#66b96a" stroke="#286a4b" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
     <circle cx="42" cy="46" r="21" fill="#fffcf1" stroke="#a5312d" strokeWidth="2.5"/>
     <path d="M42 29v3m17 14h-3M42 63v-3M25 46h3" stroke="#ac5246" strokeWidth="2.5" strokeLinecap="round"/>
     <path d="M42 46l-7-6" stroke="#773034" strokeWidth="3.5" strokeLinecap="round"/>
     <path className="tomatoHand" d="M42 46V34" stroke="#eb493c" strokeWidth="3" strokeLinecap="round"/>
     <circle cx="42" cy="46" r="3" fill="#773034"/>
   </g>
   <path className="tomatoSpark" d="M7 20v9m-4-5h8m63-10v11m-5-6h10" stroke="#df8423" strokeWidth="3" strokeLinecap="round"/>
 </svg>
}

export default function Portal(){
 const {data,state}=usePortal()
 if(!data)return state
 return <div className="homeSections">
   <a className="clubBanner" href="/clb">
     <svg viewBox="0 0 140 92" aria-hidden="true">
       <path d="M14 86L33 21L98 4L131 80Z" fill="#ffffff24"/>
       <g transform="rotate(-12 70 45)">
         <path d="M31 78V19" stroke="white" strokeWidth="5" strokeLinecap="round"/>
         <path d="M33 18Q53 5 78 17T121 16L110 38L121 53Q100 66 76 54T33 55Z" fill="#ffd66c"/>
         <path d="M61 22L66 31L77 32L69 40L70 50L61 45L51 49L53 38L45 31L56 30Z" fill="#e87940"/>
       </g>
       <circle cx="23" cy="12" r="4" fill="#8af1dd"/><path d="M103 72h15m-8-7v15" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>
     </svg>
     <div><strong>Câu lạc bộ</strong><small>Tìm bạn cùng sở thích và cùng nhau chinh phục Top 20.</small></div>
     <span>Khám phá <ArrowUpRight size={18}/></span>
   </a>
   <div className="homeShortcuts">
   <a href="/nhan-tin?connect" className="connectBanner">
     <ChatFriends/>
     <div>
       <strong>Kết nối bạn bè ngẫu nhiên</strong>
       <small>Gặp bạn mới, nhắn tin hoặc trò chuyện qua mic.</small>
       {data.tasks.filter(task=>task.action==='connect_friend').map((task,i)=>
         <span className="connectChallenge" key={i}>{task.title} · {task.progress}/{task.target} người {task.progress>=task.target?'✓':''}</span>)}
     </div>
     <span className="connectGo">Kết nối <ArrowUpRight size={18}/></span>
   </a>
   <a className="pomodoroLink" href="/pomodoro"><TomatoClock/><span>Pomodoro<small>Hẹn giờ học</small></span><ArrowUpRight size={17}/></a>
   </div>
   <Contest data={data} home/>
   <Confession data={data}/>
   <section className="schoolNotices">
     <h2><Megaphone size={22}/> Thông báo</h2>
     {!data.announcements.length&&<p>Chưa có thông báo từ quản trị viên.</p>}
     {data.announcements.map(a=><a key={a.id} href={'/thong-bao/'+a.id}>
       <h3>{a.title}</h3><p>{a.content}</p>
     </a>)}
   </section>
 </div>
}
