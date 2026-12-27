import {Presence} from './Presence'
import {thumbnail} from './thumbnail'
import {errorToast} from './feedback'
import {useEffect,useRef,useState} from 'react'
import {PawPrint,LayoutDashboard,Bell,ChevronDown,LogOut,MessageCircle,Settings,UserRound} from 'lucide-react'
import type {User} from './Account'
import {api,message,types} from './feedApi'
import {paths,sections} from './navigation'
import {connectChat,connected} from './live'
import {PartyHat} from './Birthday'
import Loading from './Loading'

const events={
  friend_request:'đã gửi lời mời kết bạn',
  friend_accept:'đã chấp nhận lời mời kết bạn của bạn',
  club_invite:'đã mời bạn tham gia CLB',
  mention:'đã nhắc đến bạn',
  reply:'đã trả lời bình luận của bạn',
  comment:'đã bình luận bài viết của bạn',
  post_like:'đã thích bài viết của bạn',
  comment_like:'đã thích bình luận của bạn',
  warning:'Hệ thống phát hiện bạn đã vi phạm quy tắc cộng đồng vui lòng không tái phạm!',
  badge:'Bạn nhận được huy hiệu'
}
type Notice={friend_id?:number;club_id?:number;is_read:boolean;event:number;actor:string;comment_id:number|null;kind:keyof typeof events;happened:string;channel:string;post_id:number;badge:string}
type Inbox={notificationUnread:number;more:boolean;unread:number;notifications:Notice[]}

export default function Toolbar({user,logout,pending}:{user:User;logout:()=>void;pending:boolean}){
 const [menu,setMenu]=useState<'profile'|'alerts'|null>(null)
 const [inbox,setInbox]=useState<Inbox>()
 const [older,setOlder]=useState(false)
 const [moreError,setMoreError]=useState('')
 const key=(n:Notice)=>n.kind+'-'+n.event
 const unread=inbox?.notificationUnread??0
 const [reading,setReading]=useState(false)

 async function markRead(notice?:Notice,href?:string){
   if(reading)return
   setReading(true)
   const body=new FormData()
   if(notice){body.set('kind',notice.kind);body.set('event',String(notice.event))}
   else body.set('all','1')
   try{
     await api('me/notifications/read','POST',body)
     setInbox(prev=>prev&&({...prev,notificationUnread:notice?Math.max(0,prev.notificationUnread-1):0,
       notifications:prev.notifications.map(n=>!notice||key(n)===key(notice)?{...n,is_read:true}:n)}))
     if(href)location.assign(href)
     else window.dispatchEvent(new Event('show-notifications'))
   }catch(e){errorToast(message(e))}
   finally{setReading(false)}
 }
 async function more(){
   if(older||!inbox?.more)return
   const last=inbox.notifications.at(-1)
   if(!last)return
   setOlder(true);setMoreError('')
   const q=new URLSearchParams({before:last.happened,kind:last.kind,event:String(last.event)})
   try{
     const data=await api<Inbox>('me/inbox?'+q)
     setInbox(prev=>prev&&({...prev,more:data.more,notifications:[...prev.notifications,...data.notifications.filter(n=>!prev.notifications.some(p=>key(p)===key(n)))]}))
   }catch(e){setMoreError(message(e))}
   finally{setOlder(false)}
 }
 const [error,setError]=useState('')
 useEffect(()=>connectChat(),[user.username])
 const root=useRef<HTMLDivElement>(null)
 const button=useRef<HTMLButtonElement|null>(null)
 useEffect(()=>{
   const ctrl=new AbortController()
   let busy=false
   let queued:Event|undefined
   async function update(event?:Event){
     if(document.hidden)return
     if(busy){
       if(!queued||event?.type!=='inbox-update')queued=event??new Event('social-update')
       return
     }
     busy=true
     try{
       const full=event?.type!=='inbox-update'
       const data=await api<Inbox>(full?'me/inbox':'me/inbox?count_only=1','GET',undefined,ctrl.signal)
       setInbox(prev=>{
         if(!full&&prev)return {...prev,unread:data.unread}
         if(!full)return prev
         if(!prev||prev.notifications.length<=15||!root.current?.querySelector('.alerts'))return data
         const overlap=prev.notifications.findIndex(p=>data.notifications.some(n=>key(n)===key(p)))
         if(overlap<0)return data
         const tail=prev.notifications.slice(overlap).filter(p=>!data.notifications.some(n=>key(n)===key(p)))
         return {...data,notifications:[...data.notifications,...tail],more:prev.more}
       })
       setError('')
     }catch(e){if(!ctrl.signal.aborted)setError(message(e))}
     finally{
       busy=false
       if(queued&&!ctrl.signal.aborted){const next=queued;queued=undefined;void update(next)}
     }
   }
   let debounce=0
   function social(){clearTimeout(debounce);debounce=window.setTimeout(()=>update(new Event('social-update')),120)}
   window.addEventListener('social-update',social)
   const initial=setTimeout(()=>update(new Event('initial')),0)
   window.addEventListener('show-notifications',update)
   let last=Date.now()
   const timer=setInterval(()=>{
     if(Date.now()-last>=(connected()?90000:30000)){last=Date.now();void update()}
   },30000)
   window.addEventListener('inbox-update',update)
   document.addEventListener('visibilitychange',update)
   return ()=>{
     clearTimeout(debounce);window.removeEventListener('social-update',social)
     ctrl.abort();clearInterval(timer);clearTimeout(initial)
     window.removeEventListener('show-notifications',update)
     window.removeEventListener('inbox-update',update)
     document.removeEventListener('visibilitychange',update)
   }
 },[])
 useEffect(()=>{
   if(!menu)return
   function outside(e:Event){if(!root.current?.contains(e.target as Node))setMenu(null)}
   function key(e:KeyboardEvent){if(e.key==='Escape'){setMenu(null);button.current?.focus()}}
   document.addEventListener('pointerdown',outside)
   document.addEventListener('focusin',outside)
   document.addEventListener('keydown',key)
   return ()=>{
     document.removeEventListener('pointerdown',outside)
     document.removeEventListener('focusin',outside)
     document.removeEventListener('keydown',key)
   }
 },[menu])
 const count=inbox?.unread??0
 return <div className="toolbar" ref={root}>
   <button className="utility" title="Thông báo" aria-label={'Thông báo, '+unread+' chưa đọc'} aria-expanded={menu==='alerts'} onClick={e=>{
     button.current=e.currentTarget;setMenu(menu==='alerts'?null:'alerts')
     if(menu!=='alerts')window.dispatchEvent(new Event('show-notifications'))
   }}><Bell size={21}/>{unread>0&&<span>{unread}</span>}</button>
   <a className="utility" href="/nhan-tin" title="Tin nhắn" aria-label={'Tin nhắn, '+count+' chưa đọc'}>
     <MessageCircle size={22}/>{count>0&&<span>{count>99?'99+':count}</span>}
   </a>
   <button className="accountTrigger" aria-label={'Tài khoản '+user.username} aria-expanded={menu==='profile'} onClick={e=>{
     button.current=e.currentTarget;setMenu(menu==='profile'?null:'profile')
   }}>
     {user.birthdayToday&&<PartyHat/>}
     {user.avatar?<img src={thumbnail(user.avatar)} alt=""/>:<span>{user.username.slice(0,2).toUpperCase()}</span>}
     <Presence id={0}/><ChevronDown size={15}/>
   </button>
   {menu==='profile'&&<div className="popover userMenu">
     <strong>@{user.username}</strong>
     <a href="/trang-ca-nhan"><UserRound/>Trang cá nhân</a>
     <a href="/tai-khoan"><Settings/>Thay đổi thông tin tài khoản</a>
     <a className="openPet" href="/thu-cung"><PawPrint/>Thú cưng</a>
     {!!user.rights?.length&&<a href="/quan-ly"><LayoutDashboard/>Quản lý</a>}
     <button onClick={logout} disabled={pending}><LogOut/>Đăng xuất</button>
   </div>}
   {menu==='alerts'&&<section className="popover alerts" onScroll={e=>{
     const node=e.currentTarget
     if(node.scrollHeight-node.scrollTop-node.clientHeight<60&&!moreError)void more()
   }}>
     <div className="bellHead"><h2>Thông báo {unread>0&&'('+unread+')'}</h2>
       {unread>0&&<button disabled={reading} onClick={()=>markRead()}>Đọc tất cả</button>}
     </div>

     {error?<p role="alert">{error}</p>:!inbox?<Loading/>:!inbox.notifications.length?<p>Chưa có thông báo mới.</p>:
     inbox.notifications.map(notice=>{
       const tab=types.indexOf(notice.channel)
       const href=notice.friend_id?'/trang-ca-nhan/'+notice.friend_id:notice.club_id?'/clb/'+notice.club_id:notice.post_id?paths[tab]+'/'+notice.post_id+(notice.comment_id?'?comment='+notice.comment_id:''):'/trang-ca-nhan'
       return <a key={key(notice)} href={href} className={(notice.is_read?'':'newNotice')+(notice.kind==='warning'?' systemWarning':'')} onClick={e=>{
           if(!notice.is_read&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();void markRead(notice,href)}
         }}>
         {notice.kind==='warning'?<><b>Cảnh cáo lần {notice.badge}</b><br/>{events.warning}</>:<>{notice.kind!=='badge'&&<b>{notice.actor} </b>}{events[notice.kind]}{notice.kind==='mention'&&(notice.comment_id?' trong bình luận':' trong bài viết')}{!notice.friend_id&&' · '+(notice.badge||sections[tab])}</>}
         <small>{new Date(notice.happened.replace(' ','T')+'Z').toLocaleString('vi-VN')}</small>
       </a>
     })}
     {older?<Loading/>:inbox?.more&&<button onClick={more}>{moreError?'Thử lại':'Xem thêm thông báo'}</button>}
   </section>}
 </div>
}
