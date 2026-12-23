import {successToast,errorToast} from './feedback'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Trophy,Crown} from 'lucide-react'
import {api,message} from './feedApi'
import './quiz.css'

type Row={user_id:number;avatar:string|null;name:string;score:number;seconds:number;mine:boolean}
type Paper={number:number;total:number;seconds:number;question:{id:number;text:string;points:number;options:{id:number;label:string}[]}}
type Result={score:number}
const clock=(s:number)=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0')

type Board={upcoming:boolean;registered:boolean;start:string;description:string|null;rows:Row[];title:string;ended:boolean}
function useBoard(id:number,refresh=false,once=false){
 const [data,setData]=useState<Board>()
 const [error,setError]=useState('')
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
   const ctrl=new AbortController()
   let timer:number
   let loading=false
   async function update(){
     if(loading||ctrl.signal.aborted)return
     window.clearTimeout(timer)
     loading=true
     try{
       const next=await api<Board>('competitions/'+id+'/board','GET',undefined,ctrl.signal)
       if(ctrl.signal.aborted)return
       setData(next);setError('')
       if(once||next.ended)return
     }catch(e){
       if(ctrl.signal.aborted)return
       setError(message(e))
       if(once)return
     }finally{loading=false}
     timer=window.setTimeout(update,5000)
   }
   void update()
   return ()=>{ctrl.abort();window.clearTimeout(timer)}
 },[id,refresh,once,retry])
 return {data,warning:error&&<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Thử lại</button></p>}
}

function PlayerAvatar({row}:{row:Row}){
 const [failed,setFailed]=useState(false)
 const label=row.name+(row.mine?' (bạn)':'')
 return <a className="playerAvatar" href={'/trang-ca-nhan/'+row.user_id} aria-label={label} title={label}>
   <span className="playerPhoto" aria-hidden="true">{row.avatar&&!failed?<img src={row.avatar} alt="" onError={()=>setFailed(true)}/>:row.name.slice(0,1).toUpperCase()}</span>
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

export default function Quiz({id,board}:{id:number;board:boolean}){
 const [score,setScore]=useState<number>()
 const [paper,setPaper]=useState<Paper>()
 const [value,setValue]=useState('')
 const [left,setLeft]=useState(0)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [reload,setReload]=useState(0)
 const {data,warning}=useBoard(id,score!==undefined)
 const endpoint='competitions/'+id+'/play'
 function accept(result:Paper|Result){
   if('score' in result){
     setScore(result.score);setPaper(undefined)
     window.dispatchEvent(new Event('daily-refresh'))
   }else{
     setPaper(result);setLeft(result.seconds);setValue('')
   }
 }
 useEffect(()=>{
   if(board)return
   const ctrl=new AbortController()
   api<Paper|Result>(endpoint,'POST',{action:'start'},ctrl.signal).then(result=>{
     if(!ctrl.signal.aborted)accept(result)
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[endpoint,board,reload])
 useEffect(()=>{
   if(!paper)return
   const deadline=Date.now()+paper.seconds*1000
   const timer=window.setInterval(()=>{
     const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000))
     setLeft(seconds)
     if(!seconds)window.clearInterval(timer)
   },200)
   return ()=>window.clearInterval(timer)
 },[paper])
 useEffect(()=>{
   if(!paper||left||busy||error)return
   const ctrl=new AbortController()
   api<Paper|Result>(endpoint,'POST',{action:'start'},ctrl.signal).then(result=>{
     if(!ctrl.signal.aborted)accept(result)
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[paper,left,busy,error,endpoint])
 async function answer(input:string){
   if(!paper||busy||!left)return
   setBusy(true);setError('')
   try{
     const result=await api<Paper|Result>(endpoint,'POST',{action:'answer',question_id:paper.question.id,value:input})
     accept(result)
     successToast('score' in result?'Đã nộp bài.':'Đã ghi nhận câu trả lời.')
   }
   catch(e){errorToast(message(e))}
   finally{setBusy(false)}
 }
 if(board||data?.ended)return <main className="quizResults">
   <article className="quizBoard">
     <h1>{data?.title||'Chi tiết cuộc thi'}</h1>
     {warning}
     {!data?!warning&&<p>Đang tải…</p>:data.upcoming?<section>
       <p>{data.description}</p>
       <p>Bắt đầu lúc {new Date(data.start).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</p>
       {data.registered?<strong>Đã đăng ký</strong>:<a href="/cuoc-thi">Xem danh sách để đăng ký</a>}
     </section>:<>
       {!data.ended&&data.registered&&<a className="primary" href={'/cuoc-thi/'+id+'/thi'}>{data.rows.some(r=>r.mine)?'Tiếp tục thi':'Vào thi'}</a>}
       {data.ended&&<Podium rows={data.rows}/>}
       {(!data.ended||data.rows.length>0)&&<h2><Trophy size={21}/> {data.ended?'Bảng xếp hạng TOP 15':'Bảng xếp hạng'}</h2>}
       {!data.ended&&<small>Cập nhật mỗi 5 giây</small>}
       {data.rows.length?<Ranking rows={data.ended?data.rows.slice(0,15):data.rows}/>:!data.ended&&<p>Chưa có người vào thi.</p>}
     </>}
   </article>
 </main>
 const q=paper?.question
 return <main className="quizLayout">
   <article className="quizRoom">
     <header><h1>{data?.title||'Phòng thi'}</h1><a href="/cuoc-thi">Cuộc thi vui</a></header>
     {error&&<p role="alert">{error} <button onClick={()=>{setError('');setPaper(undefined);setReload(n=>n+1)}}>Thử lại</button></p>}
     {score!==undefined?<p className="quizScore">Đã hoàn thành · {score} điểm</p>:paper&&q?<section>
       <div className="quizProgress"><b>Câu {paper.number}/{paper.total}</b><b role="timer">{left} giây</b></div>
       <progress max={paper.seconds} value={left}/>
       <fieldset disabled={busy||!left} key={q.id}>
         <legend>{q.points} điểm</legend><p>{q.text}</p>
         {q.options.length?<><small>Chọn một phương án để chuyển câu ngay.</small>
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
       <small>Cập nhật mỗi 5 giây</small>
       {data?data.rows.length?<Ranking rows={data.rows}/>:<p>Chưa có người vào thi.</p>:!warning&&'Đang tải…'}
     </>
   </aside>
 </main>
}
