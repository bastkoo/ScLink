import {arenaLive,connectChat} from './live'
import {thumbnail} from './thumbnail'
import { useExamProtection } from './useExamProtection'
import {useArenaAudio} from './useArenaAudio'
import {roomSizes} from './roomSizes'
import {useCallback,useEffect,useRef,useState} from 'react'
import {Check,Clock3,UserRound,Radio,X} from 'lucide-react'
import {api,message} from './feedApi'
import {errorToast} from './feedback'
import {CupArt,Rules,type CupInfo} from './CupArt'
import Loading from './Loading'
import {celebrate} from './quizEffects'

const stages=['Khởi động','Bứt phá','Chung kết']
const labels={waiting:'Đã sẵn sàng',playing:'Đang thi',passed:'Đã vượt qua',lost:'Dừng bước',winner:'Vô địch',expired:'Hết giờ'}
type Player={id:number;username:string;avatar:string|null}
function PlayerChip({player,ready=false}:{player:Player;ready?:boolean}){
 const [failed,fail]=useState(false)
 return <div className={'arenaPlayer'+(ready?' ready':'')} title={player.username}>
   <div className="arenaFace">
     {player.avatar&&!failed?<img alt="" src={thumbnail(player.avatar)} onError={()=>fail(true)}/>:player.username.slice(0,1).toUpperCase()}
     {ready&&<i aria-label="Đã trả lời" role="img"><Check strokeWidth={3.5} size={14}/></i>}
   </div>
   <strong>{player.username}</strong>
 </div>
}
function Lobby({players,size}:{players:Player[];size:number}){
 return <div className="cupLobby">
   <div className="arenaRadar" aria-hidden="true"><div/><Radio size={32}/></div>
   <h2>Đang tìm đối thủ<span>…</span></h2>
   <p>{players.length}/{size} người đã kết nối · Giữ trang này mở để tự động vào phòng.</p>
   <div className="arenaMembers">
     {players.map(m=><PlayerChip player={m} key={m.id}/>)}
     {Array.from({length:Math.min(8,Math.max(0,size-players.length))},(_,i)=>
       <div className="arenaPlayer empty" key={'slot'+i} aria-hidden="true">
         <div className="arenaFace"><UserRound size={22}/></div>
       </div>)}
   </div>
 </div>
}
type State={
 lobby?:Player[]
 race:CupInfo;start:number;end:number;now:number;ended:boolean;signedIn:boolean;queued?:number
 stages:{top_one?:boolean;stage:number;status:keyof typeof labels;score:number;spent_ms:number}[]
 room?:{id:number;number:number;total:number;opens:number;until:number;members:Player[];answered:number[]}
 question?:{id:number;text:string;points:number;options:{id:number;option_label:string;option_text:string}[]}
 winners?:{user_id:number;username:string;score:number;spent_ms:number}[]
}
function timer(ms:number){
 const s=Math.max(0,Math.ceil(ms/1000))
 return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')
}
type Standings={me:number;rows:(Player&{score:number;spent_ms:number;status:keyof typeof labels;top_one:boolean})[]}
function RoundBoard({id,stage,close}:{id:number;stage:number;close?:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [board,setBoard]=useState<Standings>()
 const [error,fail]=useState('')
 const [version,retry]=useState(0)
 useEffect(()=>{
   const el=dialog.current
   if(!el)return
   el.showModal()
   return ()=>el.close()
 },[])
 useEffect(()=>{
   const ctrl=new AbortController()
   api<Standings>('cups/'+id+'/rounds/'+stage,'GET',undefined,ctrl.signal)
     .then(result=>{if(!ctrl.signal.aborted)setBoard(result)})
     .catch(e=>{if(!ctrl.signal.aborted)fail(message(e))})
   return ()=>ctrl.abort()
 },[id,stage,version])
 const content=<section>
     <header><div><small>Bảng xếp hạng cuối vòng {stage}</small><h2 id={close?'roundTitle':undefined}>{stages[stage-1]}</h2></div>
       {close&&<button type="button" onClick={close} aria-label="Đóng"><X/></button>}
     </header>
     {board?<ol>{board.rows.map((row,i)=><li key={row.id} className={board.me===row.id?'mine':''}>
       <b>#{i+1}</b><PlayerChip player={row}/>
       <div><strong>{row.username}{board.me===row.id?' (bạn)':''}</strong><small>{labels[row.status]}</small></div>
       <div><strong>{row.score} điểm</strong><small>{(row.spent_ms/1000).toFixed(3)} giây</small></div>
     </li>)}</ol>:error?<p role="alert">{error} <button onClick={()=>{fail('');retry(n=>n+1)}}>Thử lại</button></p>:<Loading/>}
   </section>
 if(!close)return <div className="roundBoard roundSummary">{content}</div>
 return <dialog className="roundBoard" aria-labelledby="roundTitle" ref={dialog} onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
   {content}
 </dialog>
}
function QuestionIntro({room,now}:{room:NonNullable<State['room']>;now:number}){
 const digit=Math.max(0,Math.ceil((room.opens-now)/1000))
 return <div className="questionIntro">
   <p>Câu {room.number} / {room.total}</p>
   <div className="introDial" role="timer">
     <svg viewBox="0 0 240 240" aria-hidden="true">
       <circle cx="120" cy="120" r="108"/>
       <circle cx="120" cy="120" r="108" pathLength="3000" strokeDasharray="3000" strokeDashoffset={3000-Math.max(0,room.opens-now)}/>
     </svg>
     <strong key={digit}>{digit||'Go!'}</strong>
   </div>
 </div>
}
export default function Arena({id}:{id:number}){
 useExamProtection()
 const [data,setData]=useState<State>()
 const [error,fail]=useState('')
 const [historyStage,viewStage]=useState<number>()
 const [busy,setBusy]=useState(false)
 const [now,setNow]=useState(Date.now)
 const offset=useRef(0)
 const active=useRef<AbortController|null>(null)
 const next=useRef<number>(undefined)
 const [version,retry]=useState(0)
 const load=useCallback(async function sync(body?:Record<string,unknown>){
   clearTimeout(next.current)
   active.current?.abort()
   const ctrl=new AbortController()
   active.current=ctrl
   setBusy(!!body)
   try{
     const d=await api<State>('cups/'+id,body?'POST':'GET',body,ctrl.signal)
     if(ctrl.signal.aborted)return
     offset.current=d.now-Date.now()
     setNow(d.now);setData(d);fail('')
     if(d.room)viewStage(undefined)
     const status=d.stages.at(-1)?.status
     if(!d.ended){
       const delay=d.now<d.start?Math.min(30000,d.start-d.now+50):
         status==='waiting'?(arenaLive()?3500:700):status==='playing'?(arenaLive()?4000:d.question?1300:650):30000
       const boundary=d.room?(d.room.opens>d.now?d.room.opens:d.room.until):d.end
       next.current=window.setTimeout(()=>void sync(),Math.max(100,Math.min(delay,boundary-d.now+40)))
     }
   }catch(e){
     if(ctrl.signal.aborted)return
     if(body)errorToast(message(e))
     else fail(message(e))
     next.current=window.setTimeout(()=>void sync(),3000)
   }finally{if(!ctrl.signal.aborted){active.current=null;setBusy(false)}}
 },[id])
 useEffect(()=>{
   let hint=0
   function wake(event?:Event){
     if(event instanceof CustomEvent&&event.detail!==id)return
     clearTimeout(hint)
     hint=window.setTimeout(()=>{
       if(active.current){wake();return}
       void load()
     },100)
   }
   window.addEventListener('arena-update',wake)
   window.addEventListener('arena-connection',wake)
   const init=window.setTimeout(()=>void load(),0)
   const timer=window.setInterval(()=>setNow(Date.now()+offset.current),100)
   const refresh=()=>{if(!document.hidden)retry(n=>n+1)}
   window.addEventListener('account-change',refresh)
   return ()=>{window.removeEventListener('arena-update',wake);window.removeEventListener('arena-connection',wake);clearTimeout(hint);window.removeEventListener('account-change',refresh);clearTimeout(init);clearTimeout(next.current);clearInterval(timer);active.current?.abort()}
 },[load,version,id])
 useEffect(()=>data?.signedIn?connectChat():undefined,[data?.signedIn])
 const sound=useArenaAudio(data,now)
 const current=data?.stages.at(-1)
 const won=current?.status==='winner'
 const stage=current?.status==='passed'?current.stage+1:current?.stage??1
 const steps=useRef<HTMLOListElement>(null)
 useEffect(()=>{
   const list=steps.current
   if(list)list.scrollLeft=(stage-1)*(list.scrollWidth-list.clientWidth)/2
 },[stage])
 const previous=useRef<number|undefined>(undefined)
 const activeStage=data?.room?current?.stage:undefined
 const first=data?.stages.findLast(s=>s.top_one)?.stage
 useEffect(()=>{
   const justWon=first!==undefined&&previous.current===first&&first!==activeStage
   previous.current=activeStage
   if(!justWon)return
   const ctrl=new AbortController()
   void celebrate(ctrl.signal).catch(()=>{})
   return ()=>ctrl.abort()
 },[first,activeStage])
 if(!data)return error?<p role="alert">{error} <button onClick={()=>retry(n=>n+1)}>Thử lại</button></p>:<Loading/>
 const {race,room,question:q}=data
 const soon=now<data.start
 const closed=data.ended||now>=data.end
 const answering=room&&q&&now<room.until&&data.now>=room.opens
 const submit=(value:string)=>{if(answering&&!busy&&value.trim()){sound.answer();void load({action:'answer',question_id:q.id,value})}}
 if(room&&!closed){
   const preparing=room.opens>data.now
   return <main className="arenaPage focusArena" data-round={stage}>
     {sound.control}
     <section className="focusInner">
       {error&&<p role="alert">{error} · Đang kết nối lại…</p>}
       {preparing?<QuestionIntro room={room} now={now}/>:<>
         <div className="arenaQuestion"><b>Câu {room.number} / {room.total}</b><time>{timer(room.until-now)}</time></div>
         {answering?<form data-exam="" className="arenaPrompt" key={q.id} onSubmit={e=>{e.preventDefault();submit(String(new FormData(e.currentTarget).get('answer')??''))}}>
           <h2>{q.text}</h2><p>{q.points} điểm</p>
           {q.options.length?<div className="arenaOptions">{q.options.map(o=><button type="button" key={o.id} disabled={busy} onClick={()=>submit(String(o.id))}><b>{o.option_label}</b> {o.option_text}</button>)}</div>:
             <><input name="answer" required maxLength={4000} placeholder="Nhập câu trả lời ngắn" aria-label="Câu trả lời"/><button className="arenaGo" disabled={busy}>Gửi câu trả lời</button></>}
         </form>:<div className="afterAnswer">
           <h2>{now>=room.until?'Đang chuyển câu…':'Đã gửi câu trả lời'}</h2>
           <p>Đang chờ cả phòng · {room.answered.length}/{room.members.length} đã trả lời</p>
           <div className="arenaMembers">{room.members.map(m=><PlayerChip key={m.id} player={m} ready={room.answered.includes(m.id)}/>)}</div>
         </div>}
       </>}
     </section>
   </main>
 }
 const waiting=current?.status==='waiting'&&!closed
 const completed=current&&['passed','winner','lost'].includes(current.status)
 return <main className={waiting?'arenaPage isQueued':'arenaPage'} data-round={stage}>
   <header className="arenaBanner">
     <CupArt type={race.trophy} season={race.season}/>
     <div>{!waiting&&<div className="arenaLabel">Đấu trường Tri thức <Rules race={race}/>{sound.control}</div>}
       <h1>{race.title}</h1>{!waiting&&<p>{race.cup_sch} Sch · {race.cup_beans} Đậu cho mỗi nhà vô địch</p>}
     </div>
     <div className="arenaTime"><Clock3 size={17}/> {closed?'Đã kết thúc':soon?'Bắt đầu sau':'Kết thúc sau'}
       {!closed&&<b>{timer((soon?data.start:data.end)-now)}</b>}
     </div>
   </header>
   <ol className="arenaSteps" ref={steps}>{stages.map((name,i)=>{
     const entry=data.stages[i]
     const done=entry?.status==='passed'||entry?.status==='winner'
     const lost=entry?.status==='lost'||entry?.status==='expired'
     return <li key={name} className={done?'passed':lost?'lost':entry||(!closed&&stage===i+1)?'active':''}>
       {i===2?<CupArt type={race.trophy}/>:<span>{done?<Check/>:lost?<X/>:i+1}</span>}
       <div><b>{name}</b><small>{entry?(entry.top_one?'TOP 1 · ':'')+labels[entry.status]:roomSizes(race)[i]+' người/phòng'}</small></div>
       {entry&&['passed','lost','winner'].includes(entry.status)&&<button className="roundHit" title={"Xem bảng xếp hạng · "+name} aria-label={'Xem bảng xếp hạng vòng '+(i+1)} onClick={()=>viewStage(i+1)}/>}
     </li>
   })}</ol>
   {historyStage&&<RoundBoard id={id} stage={historyStage} close={()=>viewStage(undefined)}/>}
   {error&&<p role="alert">{error} · Đang kết nối lại…</p>}
   <section className="arenaPanel">
     {won?<><CupArt type={race.trophy} season={race.season}/><h2>Chúc mừng nhà vô địch!</h2><p>Cúp đã được thêm vào trang cá nhân của bạn.</p></>:
       current?.status==='lost'?<><h2>Bạn đã hoàn thành vòng {current.stage}</h2><p>{current.score} điểm · {(current.spent_ms/1000).toFixed(3)} giây. Bạn dừng bước tại đây.</p></>:
       closed?<><h2>Mùa S{race.season} đã khép lại</h2>{current?.status==='expired'&&<p>Lượt chờ hoặc vòng thi đã hết thời gian.</p>}</>:
       soon?<><h2>Sẵn sàng cho ba vòng đấu</h2><p>{race.description||'Không cần đăng ký. Quay lại khi đồng hồ đếm ngược kết thúc để ghép nhóm.'}</p></>:
       current?.status==='waiting'?<><div className="queueAudio">{sound.control}</div><Lobby players={data.lobby??[]} size={roomSizes(race)[stage-1]}/>
         <button className="arenaCancel" disabled={busy} onClick={()=>void load({action:'cancel',stage})}>Hủy sẵn sàng</button></>:
       <><h2>{current?.status==='passed'?'Chúc mừng bạn đã vượt qua vòng '+current.stage+'!':'Vòng '+stage+' · '+stages[stage-1]}</h2>
         <p>{current?.status==='passed'?'Tiếp theo: '+stages[stage-1]:race.description} · Phòng {roomSizes(race)[stage-1]} người</p>
         <button className="arenaGo" disabled={busy} onClick={()=>data.signedIn?void load({action:'join',stage}):window.dispatchEvent(new Event('scholink-login'))}>{data.signedIn?'Sẵn sàng':'Đăng nhập để thi'}</button></>}
     {completed&&<RoundBoard key={current.stage} id={id} stage={current.stage}/>}
     {!waiting&&!!data.winners?.length&&<div className="arenaWinners"><h3>Nhà vô địch {closed?'mùa S'+race.season:'của phòng'}</h3>
       {data.winners.map(w=><a key={w.user_id} href={'/trang-ca-nhan/'+w.user_id}>{w.username} · {w.score} điểm · {(w.spent_ms/1000).toFixed(3)} giây</a>)}
     </div>}
   </section>
 </main>
}
