import {wolfMin} from './wolfConfig'
import GameTime from './GameTime'
import {Presence} from './Presence'
import {thumbnail} from './thumbnail'
import {successToast,errorToast} from './feedback'
import RoleLabel from './RoleLabel'
import {useEffect,useLayoutEffect,useRef,useState,type FormEvent} from 'react'
import {Gamepad2,Ellipsis,ArrowLeft,MessageCircle,Search,Send,Smile,Sticker,X} from 'lucide-react'
import {api,message} from './feedApi'
import {connected,sendChat} from './live'
import RandomRoom from './RandomRoom'
import Loading from './Loading'
import './chat.css'

type Peer={online?:boolean;club_id?:number;me?:number;chat_read?:number;role_label?:string|null;blocked?:boolean;restricted?:boolean;id:number;username:string;full_name:string|null;avatar:string|null;unread?:number;content?:string;created_at?:string;sender_id?:number}
type Line={wolf_id?:number;minutes?:number;game_id?:number;game_status?:string;kind?:string;author?:string;seen:boolean;id:number;sender_id:number;content:string|null;created_at:string}
type History={members?:Peer[];peer:Peer;items:Line[];more:boolean}
const stickers=[
 ['Đỉnh quá!','#ffdb72','★'],['Cố lên!','#ffac91','⚡'],['Cảm ơn nha','#f6acd1','♥'],
 ['Học thôi!','#93d7ff','✎'],['Chuẩn luôn','#90e4cf','✓'],['Ngủ ngon','#c6b5ff','☾']
]
const emoji=Array.from('😀😄😂🥹😍🥰😎🤔😭😅🤣🥳😴🤩😇😆😮🥲😋🤗👍👏🙌🙏🤝💪💙💖🔥✨🎉🏆📚🎓💯🌟')
const code=(i:number)=>'[scholink:sticker:'+i+']'
const indexOfSticker=(text:string)=>stickers.findIndex((_,i)=>code(i)===text)
function Badge({i}:{i:number}){
 const [label,color,mark]=stickers[i]
 return <span className="schoolSticker" role="img" aria-label={label}>
  <svg viewBox="0 0 110 88" aria-hidden="true">
    <path d="M16 56 Q9 24 36 17 Q48 14 52 5 Q60 7 64 16 Q95 16 95 53 Q96 78 57 78 Q20 80 16 56Z" fill={color} stroke="#233457" strokeWidth="3"/>
    <g fill="#233457"><ellipse cx="40" cy="44" rx="4" ry="6"/><ellipse cx="69" cy="44" rx="4" ry="6"/></g>
    <path d="M46 54Q55 67 64 54Z" fill="#ef6689" stroke="#233457" strokeWidth="2.8"/>
    <g fill="#f27982"><ellipse cx="30" cy="54" rx="7" ry="4"/><ellipse cx="80" cy="54" rx="7" ry="4"/></g>
    <text x="78" y="29" fontSize="29" fill="#253567">{mark}</text>
  </svg><b style={{background:color}}>{label}</b>
 </span>
}
const name=(p:Peer)=>p.full_name||p.username
function Avatar({peer}:{peer:Peer}){
 return <span className="chatFace">{!peer.club_id&&!peer.restricted&&peer.id>0&&<Presence id={peer.id}/>}{peer.avatar?<img src={thumbnail(peer.avatar)} alt=""/>:name(peer).slice(0,1).toUpperCase()}</span>
}
function localDate(date:string){
 return new Date(date.includes('T')?date:date.replace(' ','T')+'Z')
}
function timeGroups(lines:Line[]){
 let start=0
 return lines.map((m,i)=>{
   const at=localDate(m.created_at)
   const stamp=!i||lines[i-1].sender_id!==m.sender_id||at.getTime()-start>=600000||localDate(lines[i-1].created_at).toDateString()!==at.toDateString()
   if(stamp)start=at.getTime()
   return stamp
 })
}
const time=(date:string)=>localDate(date).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})
function Composer({to}:{to:number}){
 const [draft,setDraft]=useState('')
 const [minutes,setMinutes]=useState(10)
 const [tray,setTray]=useState('')
 const [busy,setBusy]=useState(false)
 const input=useRef<HTMLTextAreaElement>(null)
 async function inviteClub(){
   if(busy||!window.confirm('Tạo phòng Ma Sói và gửi lời mời vào nhóm CLB?'))return
   setBusy(true)
   try{
     const room=await api<{id:number}>('me/wolf','POST',{action:'create',club:true})
     location.assign('/giai-tri/ma-soi/'+room.id)
   }catch(e){errorToast(message(e))}
   finally{setBusy(false)}
 }
 async function invite(game:string){
   if(busy)return
   setBusy(true)
   try{
     await api('me/messages/to/'+to,'POST',{game,minutes})
     setTray('')
     window.dispatchEvent(new Event('chat-update'))
   }catch(e){errorToast(message(e))}
   finally{setBusy(false)}
 }
 async function send(text:string,sticker=false){
   if(!text.trim()||busy)return
   setBusy(true)
   try{
     if(to<-1){
       const body=new FormData();body.set('content',text.trim())
       await api('me/club-chat/'+(-to-1),'POST',body)
       window.dispatchEvent(new Event('chat-update'))
     }else await sendChat(to,text.trim())
     if(!sticker)setDraft('')
     setTray('')
     requestAnimationFrame(()=>input.current?.focus())
   }catch(e){errorToast(message(e))}
   finally{setBusy(false)}
 }
 function submit(e:FormEvent){e.preventDefault();void send(draft)}
 return <form className="chatWrite" onSubmit={submit} onKeyDown={e=>{if(e.key==='Escape')setTray('')}}>

   {tray&&<div className={'chatTray '+tray}>
     {tray==='games'?<><GameTime minutes={minutes} onChange={setMinutes} disabled={busy}/><button type="button" disabled={busy} onClick={()=>invite('chess')}>♞ Cờ vua</button><button type="button" disabled={busy} onClick={()=>invite('caro')}>×○ Caro</button></>:tray==='emoji'?emoji.map(icon=><button type="button" disabled={busy} key={icon} onClick={()=>{
       const el=input.current
       if(!el)return
       const start=el.selectionStart
       const next=draft.slice(0,start)+icon+draft.slice(el.selectionEnd)
       if(next.length>3000)return
       setDraft(next);el.focus()
       requestAnimationFrame(()=>el.setSelectionRange(start+icon.length,start+icon.length))
     }}>{icon}</button>):stickers.map(([label],i)=><button key={label} disabled={busy} type="button" onClick={()=>send(code(i),true)}><Badge i={i}/></button>)}
   </div>}
   <div>
     <button type="button" aria-label="Biểu tượng cảm xúc" aria-expanded={tray==='emoji'} onClick={()=>setTray(tray==='emoji'?'':'emoji')}><Smile/></button>
     {to< -1&&<button type="button" title="Mời CLB chơi Ma Sói" aria-label="Mời CLB chơi Ma Sói" disabled={busy} onClick={inviteClub}><Gamepad2/></button>}
     {to>0&&<button type="button" title="Mời bạn chơi game" aria-label="Mời bạn chơi game" aria-expanded={tray==='games'} onClick={()=>setTray(tray==='games'?'':'games')}><Gamepad2/></button>}
     <button type="button" aria-label="Nhãn dán" aria-expanded={tray==='stickers'} onClick={()=>setTray(tray==='stickers'?'':'stickers')}><Sticker/></button>
     <textarea ref={input} rows={1} aria-label="Tin nhắn" placeholder="Viết tin nhắn…" value={draft} disabled={busy} maxLength={3000} onChange={e=>setDraft(e.target.value)}
       onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send(draft)}}}/>
     <button className="sendChat" aria-label="Gửi tin" disabled={!draft.trim()||busy}>{busy?<Loading/>:<Send size={19}/>}</button>
   </div>
 </form>
}

function Room({id,back,live}:{id:number;back:()=>void;live:boolean}){
 const [peer,setPeer]=useState<Peer>()
 const [lines,setLines]=useState<Line[]>([])
 const [more,setMore]=useState(false)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const latest=useRef(0)
 const scroll=useRef<HTMLDivElement>(null)
 const loadingOlder=useRef(false)
 const previousTop=useRef(0)
 const oldHeight=useRef<number|null>(null)
 useLayoutEffect(()=>{
   const box=scroll.current
   if(box&&oldHeight.current!==null){
     box.scrollTop+=box.scrollHeight-oldHeight.current
     previousTop.current=box.scrollTop
     oldHeight.current=null
   }
 },[lines])
 const group=id<-1
 const [members,setMembers]=useState<Peer[]>([])
 const path=group?'me/club-chat/'+(-id-1):'me/chats/'+id
 useEffect(()=>{
   const ctrl=new AbortController()
   let version=0,lastRead=0,waiting=false
   async function refresh(event?:Event){
     if(event instanceof CustomEvent&&event.detail&&event.detail!==id)return
     if(document.hidden)return
     const current=++version
     try{
       const data=await api<History>(path,'GET',undefined,ctrl.signal)
       if(ctrl.signal.aborted||current!==version)return
       setPeer(data.peer);setMembers(data.members??[]);setError('')
       const box=scroll.current
       const newest=data.items.at(-1)
       const follow=!box||box.scrollHeight-box.scrollTop-box.clientHeight<100||((group?newest?.sender_id===data.peer.me:newest?.sender_id!==id)&&newest?.id!==latest.current)
       if(!latest.current||!data.items.some(m=>m.id===latest.current))setMore(data.more)
       latest.current=newest?.id??0
       setLines(prev=>{
         if(!prev.length||!data.items.some(m=>m.id===prev.at(-1)?.id))return data.items
         const seen=data.items.filter(m=>m.sender_id!==id&&m.seen).at(-1)
         const updated=seen?prev.map(m=>m.sender_id!==id&&m.id<=seen.id?{...m,seen:true}:m):prev
         return [...updated.map(m=>m.game_id?data.items.find(v=>v.id===m.id)??m:m),...data.items.filter(m=>m.id>prev.at(-1)!.id)]
       })
       if(follow)requestAnimationFrame(()=>{const el=scroll.current;if(el)el.scrollTop=el.scrollHeight})
       const incoming=data.items.filter(m=>group?m.sender_id!==data.peer.me:m.sender_id===id).at(-1)
       waiting=!!incoming&&incoming.id>lastRead&&!follow
       if(incoming&&incoming.id>lastRead&&!document.hidden&&follow){
         const body=new FormData();body.set('message',String(incoming.id))
         await api(path+'/read','POST',body,ctrl.signal)
         lastRead=incoming.id
         window.dispatchEvent(new Event('inbox-update'))
         window.dispatchEvent(new Event('chat-list'))
       }
     }catch(e){if(!ctrl.signal.aborted)setError(message(e))}
   }
   function bottom(){
     const box=scroll.current
     if(waiting&&box&&box.scrollHeight-box.scrollTop-box.clientHeight<8)void refresh()
   }
   function seen(){
     if(group)return
     if(document.hidden||!latest.current)return
     void api<History>(path,'GET',undefined,ctrl.signal).then(data=>{
       if(ctrl.signal.aborted)return
       const last=data.items.filter(m=>m.sender_id!==id&&m.seen).at(-1)
       if(last)setLines(prev=>prev.map(m=>m.id<=last.id&&m.sender_id!==id?{...m,seen:true}:m))
     }).catch(()=>{})
   }
   window.addEventListener('social-update',refresh)
   window.addEventListener('chat-seen',seen)
   window.addEventListener('chat-bottom',bottom)
   void refresh()
   window.addEventListener('chat-update',refresh)
   document.addEventListener('visibilitychange',refresh)
   const timer=setInterval(refresh,live?60000:4000)
   return ()=>{ctrl.abort();clearInterval(timer);window.removeEventListener('chat-bottom',bottom);window.removeEventListener('social-update',refresh);window.removeEventListener('chat-seen',seen);window.removeEventListener('chat-update',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[path,id,live,group])
 async function older(){
   if(busy||loadingOlder.current||!more||!lines.length)return
   loadingOlder.current=true
   setBusy(true)
   try{
     const data=await api<History>(path+'?before='+lines[0].id)
     const box=scroll.current
     oldHeight.current=box?.scrollHeight??null
     setMore(data.more);setLines(prev=>[...data.items.filter(m=>m.id<(prev[0]?.id??Infinity)),...prev])
   }catch(e){setError(message(e))}
   finally{loadingOlder.current=false;setBusy(false)}
 }
 const read=!group&&lines.filter(m=>m.sender_id!==id&&m.seen).at(-1)?.id
 const stamps=timeGroups(lines)
 return <section className="chatRoom">
   <header><button aria-label="Danh sách trò chuyện" onClick={back}><ArrowLeft/></button>
     {peer&&<a href={group?'/clb/'+peer.club_id:'/trang-ca-nhan/'+id}><Avatar peer={peer}/><div><b>{name(peer)}<RoleLabel role={peer.role_label}/></b><small>{group?'Nhóm CLB · '+members.length+' thành viên':<>{!peer.restricted&&<Presence id={peer.id} label/>}@{peer.username}</>}</small></div></a>}
     {peer&&!group&&<details className="peerMenu" onBlur={e=>{
       if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false
     }} onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
       <summary aria-label="Tùy chọn cuộc trò chuyện"><Ellipsis size={22}/></summary>
       <button className="blockPeer" disabled={busy} onClick={async e=>{
       e.currentTarget.closest('details')!.open=false
       if(!peer.blocked&&!window.confirm('Chặn tin nhắn với '+name(peer)+'? Hai bên sẽ không thể nhắn tin cho nhau.'))return
       setBusy(true)
       try{
         await api(path+'/block',peer.blocked?'DELETE':'PUT')
         window.dispatchEvent(new Event('presence-refresh'))
         successToast(peer.blocked?'Đã bỏ chặn tin nhắn.':'Đã chặn tin nhắn.')
         window.dispatchEvent(new Event('chat-update'))
       }catch(e){errorToast(message(e))}
       finally{setBusy(false)}
     }}>{peer.blocked?'Bỏ chặn':'Chặn tin nhắn'}</button></details>}
   </header>
   {error&&<div role="alert">{error}<button onClick={()=>window.dispatchEvent(new Event('chat-update'))}>Thử lại</button></div>}
   {peer?<><div className="chatLog" onScroll={e=>{
     const box=e.currentTarget
     if(box.scrollTop<previousTop.current&&box.scrollTop<=70)void older()
     previousTop.current=box.scrollTop
     if(box.scrollHeight-box.scrollTop-box.clientHeight<8&&e.nativeEvent.isTrusted)window.dispatchEvent(new Event('chat-bottom'))
   }} ref={scroll} role="log" aria-label="Lịch sử trò chuyện">
     {more&&<button disabled={busy} onClick={older}>{busy?'Đang tải…':'Xem tin trước'}</button>}
     {!lines.length&&<div className="chatHint"><Avatar peer={peer}/><b>{name(peer)}<RoleLabel role={peer.role_label}/></b>Gửi lời chào đầu tiên nhé!</div>}
     {lines.map((m,i)=>{
       const own=group?m.sender_id===peer.me:m.sender_id!==id
       const viewers=members.filter(p=>p.chat_read===m.id&&p.id!==peer.me&&p.id!==m.sender_id)
       const tooltip='Đã xem ('+viewers.length+') · '+viewers.map(name).join(', ')
       const text=m.content??'Tệp đính kèm'
       const sticker=indexOfSticker(text)
       const at=localDate(m.created_at)
       const day=at.toLocaleDateString('vi-VN')
       const stamp=stamps[i]
       return <div key={m.id}>
         {(!i||day!==localDate(lines[i-1].created_at).toLocaleDateString('vi-VN'))&&<div className="chatDay">{day}</div>}
         <div title={at.toLocaleString('vi-VN')} className={'chatLine'+(own?' mine':'')}>
           {stamp&&group&&!own&&<strong className="clubSender">{m.author}</strong>}
           {stamp&&<time dateTime={m.created_at}>{time(m.created_at)}</time>}
           {m.wolf_id?<a className="matchInvite" href={'/giai-tri/ma-soi/'+m.wolf_id}><small>Phòng CLB · {wolfMin}–15 người</small><strong>🐺 Ma Sói #{m.wolf_id}</strong><span>Vào phòng →</span></a>:m.game_id?<a className="matchInvite" href={'/giai-tri/'+m.game_id}>
             <small><Gamepad2 size={17}/> Lời mời chơi cùng</small>
             <strong>{m.kind==='chess'?'♞ Cờ vua':'×○ Caro'}</strong>
             <small>{m.minutes??10} phút mỗi người</small>
             <span>{m.game_status==='waiting'?(own?'Đang chờ phản hồi':'Xem lời mời'):m.game_status==='playing'?'Vào ván':'Đã kết thúc'} →</span>
           </a>:sticker>=0?<Badge i={sticker}/>:<div className="balloon">{text}</div>}
           {!!viewers.length&&<span className="clubReaders" tabIndex={0} aria-label={tooltip}>
             {viewers.slice(0,3).map(p=><Avatar key={p.id} peer={p}/>)}
             {viewers.length>3&&<b>+{viewers.length-3}</b>}<span role="tooltip">{tooltip}</span>
           </span>}
           {read===m.id&&<small className="seen">Đã xem</small>}
         </div>
       </div>
     })}
   </div>{peer.restricted?<p className="blockedNotice">{peer.blocked?'Bạn đã chặn tin nhắn với người này.':'Không thể gửi tin nhắn trong cuộc trò chuyện này.'}</p>:<Composer to={id}/>}</>:!error&&<Loading/>}
 </section>
}

function selected(){
 const club=Number(new URLSearchParams(location.search).get('club'))
 if(Number.isSafeInteger(club)&&club>0)return -1-club
 if(new URLSearchParams(location.search).has('connect'))return -1
 const value=Number(new URLSearchParams(location.search).get('to'))
 return Number.isSafeInteger(value)&&value>0?value:0
}
export default function Chat(){
 const [id,setId]=useState(selected)
 useEffect(()=>{
   const header=document.querySelector('#root>header')
   if(!header)return
   const observer=new ResizeObserver(()=>document.documentElement.style.setProperty('--chat-header',header.getBoundingClientRect().height+'px'))
   observer.observe(header)
   return ()=>observer.disconnect()
 },[])
 const [query,setQuery]=useState('')
 const [peers,setPeers]=useState<Peer[]>()
 const [live,setLive]=useState(connected)
 const [error,setError]=useState('')
 function choose(next:number){
   history.pushState(null,'',next<-1?'/nhan-tin?club='+(-next-1):next===-1?'/nhan-tin?connect':next?'/nhan-tin?to='+next:'/nhan-tin')
   setId(next);setQuery('')
 }
 useEffect(()=>{
   const ctrl=new AbortController()
   let version=0
   async function load(){
     const current=++version
     setLive(connected())
     if(document.hidden)return
     try{
       const data=await api<Peer[]>('me/chats?q='+encodeURIComponent(query.trim()),'GET',undefined,ctrl.signal)
       if(current===version&&!ctrl.signal.aborted){setPeers(data);setError('')}
     }catch(e){if(!ctrl.signal.aborted)setError(message(e))}
   }
   function pop(){setId(selected())}
   const first=setTimeout(load,query?220:0)
   const timer=setInterval(load,live?60000:4000)
   const events=['social-update','chat-update','chat-list','chat-offline']
   events.forEach(evt=>window.addEventListener(evt,load))
   window.addEventListener('popstate',pop)
   document.addEventListener('visibilitychange',load)
   return ()=>{
     ctrl.abort();clearTimeout(first);clearInterval(timer)
     events.forEach(evt=>window.removeEventListener(evt,load))
     window.removeEventListener('popstate',pop);document.removeEventListener('visibilitychange',load)
   }
 },[query,live])
 return <div className={'chatShell'+(id?' selected':'')}>
   <aside>
     <h1>Tin nhắn</h1>
     <small className={live?'isLive':''}>{live?'Đã kết nối':'Đang kết nối lại…'}</small>
     <button className="randomTab" aria-pressed={id===-1} onClick={()=>choose(-1)}>Kết nối ngẫu nhiên</button>
     <label><Search size={18}/><input value={query} maxLength={50} onChange={e=>setQuery(e.target.value)} placeholder="Tìm bạn học…" aria-label="Tìm bạn học"/>
       {query&&<button aria-label="Xóa tìm kiếm" onClick={()=>setQuery('')}><X size={16}/></button>}</label>
     <div className="chatList">
       {error?<p role="alert">{error}<button onClick={()=>window.dispatchEvent(new Event('chat-list'))}>Thử lại</button></p>:!peers?<Loading/>:!peers.length?<p>{query?'Không tìm thấy bạn học.':'Chưa có cuộc trò chuyện. Tìm tên bạn học để bắt đầu.'}</p>:
         peers.map(p=>{
           const sticker=indexOfSticker(p.content||'')
           return <button key={p.id} aria-pressed={p.id===id} onClick={()=>choose(p.id)}>
             <Avatar peer={p}/><span><b>{name(p)}<RoleLabel role={p.role_label}/></b><small>{!p.club_id&&<Presence id={p.id} label/>}{p.created_at?((p.club_id?p.sender_id===p.me:p.sender_id!==p.id)?'Bạn: ':'')+(sticker>=0?stickers[sticker][0]:p.content||'Tệp đính kèm'):p.club_id?p.username:'@'+p.username}</small></span>
             <span>{p.created_at&&<time>{time(p.created_at)}</time>}{!!p.unread&&<em>{p.unread}</em>}</span>
           </button>
         })}
     </div>
   </aside>
   {id===-1?<RandomRoom back={()=>choose(0)}/>:id?<Room key={id} id={id} live={live} back={()=>choose(0)}/>:<div className="chatHint"><MessageCircle size={44}/><b>Trò chuyện cùng bạn học</b>Chọn một cuộc trò chuyện hoặc tìm bạn mới.</div>}
 </div>
}
