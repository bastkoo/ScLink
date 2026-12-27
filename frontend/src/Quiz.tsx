import {Rules} from './CupArt'
import {thumbnail} from './thumbnail'
import { useExamProtection } from './useExamProtection'
import {errorToast} from './feedback'
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Trophy,Crown,Clock3,Music2,Volume2,VolumeX} from 'lucide-react'
import {api,message} from './feedApi'
import {celebrate,useQuizSound} from './quizEffects'
import './quiz.css'

type Row={user_id:number;avatar:string|null;name:string;score:number;seconds:number;mine:boolean}
type Paper={duration:number;number:number;total:number;seconds:number;remaining_ms?:number;waiting?:boolean;question?:{id:number;text:string;points:number;options:{id:number;label:string}[]}}
type Result={score:number}
const clock=(s:number)=>{
 const ms=Math.round(s*1000)
 return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}

const boardInterval=60_000
type Player=Pick<Row,"user_id"|"name"|"avatar"|"mine">
type Board={rules_text?:string|null;players?:Player[];occupied:number;capacity:number;signedIn:boolean;open:boolean;end:string;serverTime:number;upcoming:boolean;registered:boolean;start:string;description:string|null;rows:Row[];title:string;ended:boolean}
function useBoard(id:number,refresh=false,once=false){
 const [data,setData]=useState<Board>()
 const [error,setError]=useState('')
 const [retry,setRetry]=useState(0)
 const [limit,setLimit]=useState(24)
 const refreshBoard=useCallback(()=>setRetry(n=>n+1),[])
 useEffect(()=>{
   if(once)return
   window.addEventListener('account-change',refreshBoard)
   return ()=>window.removeEventListener('account-change',refreshBoard)
 },[once,refreshBoard])
 useEffect(()=>{
   const ctrl=new AbortController()
   let timer:number
   let loading=false
   async function update(){
     if(loading||ctrl.signal.aborted)return
     window.clearTimeout(timer)
     loading=true
     try{
       const next=await api<Board>('competitions/'+id+'/board?limit='+limit,'GET',undefined,ctrl.signal)
       if(ctrl.signal.aborted)return
       setData(next);setError('')
       if(once||next.ended)return
       const remaining=Date.parse(next.upcoming?next.start:next.end)-next.serverTime
       if(remaining>0&&remaining<boardInterval){
         timer=window.setTimeout(update,remaining+80)
         return
       }
     }catch(e){
       if(ctrl.signal.aborted)return
       setError(message(e))
       if(once)return
     }finally{loading=false}
     timer=window.setTimeout(update,boardInterval)
   }
   void update()
   return ()=>{ctrl.abort();window.clearTimeout(timer)}
 },[id,refresh,once,retry,limit])
 return {data,refreshBoard,more:()=>setLimit(n=>n+24),warning:error&&<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Thử lại</button></p>}
}

function PlayerAvatar({row}:{row:Player}){
 const [failed,setFailed]=useState(false)
 const label=row.name+(row.mine?' (bạn)':'')
 return <a className="playerAvatar" href={'/trang-ca-nhan/'+row.user_id} aria-label={label} title={label}>
   <span className="playerPhoto" aria-hidden="true">{row.avatar&&!failed?<img loading="lazy" src={thumbnail(row.avatar)} alt="" onError={()=>setFailed(true)}/>:row.name.slice(0,1).toUpperCase()}</span>
   <strong className="playerName">{label}</strong>
 </a>
}

function Podium({rows}:{rows:Row[]}){
 if(!rows.length)return <p>Chưa có bài nộp để xếp hạng.</p>
 return <div className="podium" aria-label="Top 3 cuộc thi">
   {[2,1,3].map(rank=>{
     const r=rows[rank-1]
     return <div key={rank} className={'place place'+rank}>
       {rank===1&&r&&<Crown size={26} aria-hidden="true"/>}
       {r?<PlayerAvatar key={r.user_id} row={r}/>:<strong>—</strong>}
       <small>{r?r.score+' điểm':'Trống'}</small>
       <b aria-label={'Hạng '+rank}>{rank}</b>
     </div>
   })}
 </div>
}

export function FinalBoard({id}:{id:number}){
 const {data,warning}=useBoard(id,false,true)
 return <div className="finalBoard">{warning|| (data?<Podium rows={data.rows}/>:'Đang tải kết quả…')}</div>
}

function Ranking({rows}:{rows:Row[]}){
 const list=useRef<HTMLDivElement>(null)
 const last=useRef(new Map<string,number>())
 useLayoutEffect(()=>{
   const next=new Map<string,number>()
   for(const item of list.current?.querySelectorAll<HTMLElement>('[data-player]')??[]){
     const name=item.dataset.player!
     const top=item.offsetTop
     const previous=last.current.get(name)
     next.set(name,top)
     if(previous!==top&&item.animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
       item.animate(previous===undefined?[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}]:
         [{transform:'translateY('+(previous-top)+'px)'},{transform:'translateY(0)'}],
         {duration:650,easing:'cubic-bezier(.22,.74,.28,1)'})
     }
   }
   last.current=next
 },[rows])
 return <div className="rankCards" ref={list}>{rows.map((r,i)=>
   <div key={r.user_id} data-player={r.user_id} className={r.mine?'quizMine':''}>
     <b>{i+1}</b><PlayerAvatar row={r}/><small>{clock(r.seconds)}</small><b>{r.score} đ</b>
   </div>)}</div>
}

export function StartRing({seconds}:{seconds:number}){
 if(seconds>60||seconds<=0)return null
 return <div className="startRing" role="timer" aria-label={'Bắt đầu sau '+seconds+' giây'}>
   <svg viewBox="0 0 100 100" aria-hidden="true">
     <circle cx="50" cy="50" r="45"/>
     <circle cx="50" cy="50" r="45" pathLength="60" strokeDasharray="60" strokeDashoffset={60-seconds}/>
   </svg>
   <b key={seconds}>{seconds}</b><small>giây</small>
 </div>
}

function Waiting({data}:{data:Board}){
 const remaining=Date.parse(data.start)-data.serverTime
 const [seconds,setSeconds]=useState(()=>Math.ceil(remaining/1000))
 useEffect(()=>{
   const deadline=performance.now()+remaining
   let timer:number
   function tick(){
     const ms=deadline-performance.now()
     const left=Math.max(0,Math.ceil(ms/1000))
     setSeconds(left)
     if(left)timer=window.setTimeout(tick,ms-(left-1)*1000+5)
   }
   tick()
   return ()=>window.clearTimeout(timer)
 },[remaining])
 const units=[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
 return <div className="quizStart">
   {seconds>0?<><div className="startCaption"><Clock3 size={18}/> Bắt đầu sau</div>
     {seconds<=60?<StartRing seconds={seconds}/>:<div className="startUnits" role="timer">
       {units.map((value,i)=><div key={i}><b>{String(value).padStart(2,'0')}</b><span>{['Ngày','Giờ','Phút','Giây'][i]}</span></div>)}
     </div>}
   </>:<strong>Đang mở cuộc thi…</strong>}
 </div>
}

function Registration({id,data,refresh,more}:{id:number;data:Board;refresh:()=>void;more:()=>void}){
 const [saving,setSaving]=useState(false)
 const players=data.players??[]
 async function register(){
   if(!data.signedIn){window.dispatchEvent(new Event('scholink-login'));return}
   if(saving)return
   setSaving(true)
   try{
     await api('competitions/'+id+'/register','POST')
     window.dispatchEvent(new Event('daily-refresh'))
   }catch(e){errorToast(message(e))}
   finally{refresh();setSaving(false)}
 }
 return <div className="quizLobby">
   <header className="quizWelcome">
     <div className="quizIntro">
       <div className="quizKind"><Trophy size={17}/> Cuộc thi vui</div>
       <h1>{data.title} <Rules quiz={data}/></h1>
       {data.description&&<p>{data.description}</p>}
     </div>
     <Waiting data={data}/>
     <div className="quizJoin">
   {data.registered?<strong role="status">Bạn đã đăng ký</strong>:!data.open?'Đã đóng đăng ký':data.occupied>=data.capacity?'Đã đủ người tham gia':
     <button className="joinQuiz" disabled={saving} onClick={register}>{saving?'Đang đăng ký…':'Đăng ký ngay'}</button>}
     </div>
   </header>
   <section aria-label="Người đã đăng ký">
     <h2>Đã đăng ký <span>{data.occupied} / {data.capacity}</span></h2>
     {players.length?<div className="quizRoster">{players.map(row=><PlayerAvatar key={row.user_id} row={row}/>)}</div>:<p>Chưa có người đăng ký.</p>}
     {players.length<data.occupied&&<button className="morePlayers" onClick={more}>Xem thêm</button>}
   </section>
 </div>
}

export default function Quiz({id,board}:{id:number;board:boolean}){
 useExamProtection()
 const [score,setScore]=useState<number>()
 const [paper,setPaper]=useState<Paper>()
 const [value,setValue]=useState('')
 const [left,setLeft]=useState(0)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [reload,setReload]=useState(0)
 const {data,warning,refreshBoard,more}=useBoard(id,score!==undefined)
 const warned=useRef('')
 const finished=useRef(false)
 const duration=paper?.duration??paper?.seconds??0
 const playing=!!data&&!data.upcoming&&!data.ended&&(!board||data.registered)
 const low=!!paper&&!paper.waiting&&left<=duration*.3
 const {muted,setMuted,musicOn,setMusicOn,play}=useQuizSound(playing||score!==undefined,!!paper&&!data?.ended&&!error,low)
 useEffect(()=>{
   const beat=paper?.question?.id+'-'+left
   if(low&&left>0&&paper&&!busy&&!error&&!data?.ended&&warned.current!==beat){
     warned.current=beat
     play('reminder',left)
   }
 },[low,left,paper,busy,play,error,data?.ended])
 useEffect(()=>{
   if(score===undefined||!finished.current)return
   const ctrl=new AbortController()
   void celebrate(ctrl.signal).catch(()=>{})
   return ()=>ctrl.abort()
 },[score])
 const endpoint='competitions/'+id+'/play'
 const accept=useCallback((result:Paper|Result,completed=false)=>{
   if('score' in result){
     if(completed){finished.current=true;play('finish')}
     setScore(result.score);setPaper(undefined)
     window.dispatchEvent(new Event('daily-refresh'))
   }else{
     setPaper(result);setLeft(result.seconds);setValue('')
   }
 },[play])
 useEffect(()=>{
   if(!playing||score!==undefined)return
   const ctrl=new AbortController()
   api<Paper|Result>(endpoint,'POST',{action:'start'},ctrl.signal).then(result=>{
     if(!ctrl.signal.aborted)accept(result)
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[endpoint,playing,reload,accept,score])
 useEffect(()=>{
   if(!paper)return
   const deadline=Date.now()+(paper.remaining_ms??paper.seconds*1000)
   let timer:number
   function tick(){
     const ms=Math.max(0,deadline-Date.now())
     const seconds=Math.ceil(ms/1000)
     setLeft(seconds)
     if(seconds)timer=window.setTimeout(tick,ms-(seconds-1)*1000)
   }
   tick()
   return ()=>window.clearTimeout(timer)
 },[paper])
 useEffect(()=>{
   if(!paper||left||busy||error)return
   const ctrl=new AbortController()
   api<Paper|Result>(endpoint,'POST',{action:'start'},ctrl.signal).then(result=>{
     if(!ctrl.signal.aborted)accept(result,true)
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[paper,left,busy,error,endpoint,accept])
 async function answer(input:string){
   if(!paper?.question||busy||!left)return
   setBusy(true);setError('')
   try{
     const result=await api<Paper|Result>(endpoint,'POST',{action:'answer',question_id:paper.question.id,value:input})
     if('waiting' in result&&result.waiting)play('answer')
     accept(result,true)
     if(!('score' in result)&&!result.waiting)errorToast('Câu trước đã hết giờ. Đã chuyển sang câu hiện tại.')
   }
   catch(e){errorToast(message(e))}
   finally{setBusy(false)}
 }
 if(data?.ended||(!playing&&score===undefined))return <main className={data?.upcoming?"quizResults upcomingQuiz":"quizResults"}>
   <article className="quizBoard">
     {!data?.upcoming&&<h1>{data?.title||'Chi tiết cuộc thi'}</h1>}
     {score!==undefined&&<p className="quizScore">Chúc mừng bạn đã hoàn thành cuộc thi! · {score} điểm</p>}
     {warning}
     {!data?!warning&&<p>Đang tải…</p>:data.upcoming?<Registration id={id} data={data} refresh={refreshBoard} more={more}/>:<>
       {data.ended&&<Podium rows={data.rows}/>}
       {(!data.ended||data.rows.length>0)&&<h2><Trophy size={21}/> {data.ended?'Bảng xếp hạng TOP 15':'Bảng xếp hạng'}</h2>}
       {data.rows.length?<Ranking rows={data.ended?data.rows.slice(0,15):data.rows}/>:!data.ended&&<p>Chưa có người vào thi.</p>}
     </>}
   </article>
 </main>
 const q=paper?.question
 return <main className="quizLayout">
   <article className="quizRoom">
     <header><h1>{data?.title||'Phòng thi'}</h1>
       <div className="quizAudioControls">
         {paper&&<button className="quizAudio" disabled={muted} aria-pressed={musicOn} aria-label="Nhạc nền" title={musicOn?'Tắt nhạc nền':'Bật nhạc nền'} onClick={()=>setMusicOn(v=>!v)}><Music2 size={18}/></button>}
         <button className="quizAudio" aria-label={muted?"Bật âm thanh":"Tắt âm thanh"} title={muted?"Bật âm thanh":"Tắt âm thanh"} onClick={()=>setMuted(!muted)}>{muted?<VolumeX size={19}/>:<Volume2 size={19}/>}</button>
       </div><a href="/cuoc-thi">Cuộc thi vui</a></header>
     {error&&<p role="alert">{error} <button onClick={()=>{setError('');setPaper(undefined);setReload(n=>n+1)}}>Thử lại</button></p>}
     {score!==undefined?<p className="quizScore">Chúc mừng bạn đã hoàn thành cuộc thi! · {score} điểm</p>:paper?.waiting?<section className="quizPause">
       <h2>Đã ghi nhận câu trả lời</h2>
       <p>Câu {paper.number}/{paper.total} · Thời gian chờ không tính vào kết quả.</p>
       <b role="timer">{left?'Câu tiếp theo sau '+left+' giây':'Đang mở câu tiếp theo…'}</b>
       <progress max={duration} value={left}/>
     </section>:paper&&q?<section>
       <div className="quizProgress"><b>Câu {paper.number}/{paper.total}</b><b className={low?"quizLow":undefined} role="timer">{left} giây</b></div>
       <progress max={duration} value={left}/>
       <fieldset data-exam="" disabled={busy||!left} key={q.id}>
         <legend>{q.points} điểm</legend><p>{q.text}</p>
         {q.options.length?<><small>Chọn một phương án. Câu tiếp theo mở cùng lúc cho cả phòng.</small>
           {q.options.map(o=><button key={o.id} className="quizOption" onClick={()=>void answer(String(o.id))}>{o.label}</button>)}</>:
           <form onSubmit={e=>{e.preventDefault();void answer(value)}}>
             <textarea required maxLength={4000} aria-label="Câu trả lời" placeholder="Nhập câu trả lời" value={value} onChange={e=>setValue(e.target.value)}/>
             <button className="primary" disabled={!value.trim()}>Gửi câu trả lời</button>
           </form>}
       </fieldset>
       <small>{busy?'Đang gửi…':'Hết giờ sẽ tự chuyển câu. Không thể quay lại câu trước.'}</small>
     </section>:!error&&'Đang mở đề…'}
   </article>
   <aside className="quizBoard">
     <h2><Trophy size={21}/> Bảng xếp hạng</h2>
     {warning}
     <>
       {data?data.rows.length?<Ranking rows={data.rows}/>:<p>Chưa có người vào thi.</p>:!warning&&'Đang tải…'}
     </>
   </aside>
 </main>
}
