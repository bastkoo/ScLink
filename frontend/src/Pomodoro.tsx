import {phaseAt} from './focusTimer'
import {useEffect,useRef,useState} from 'react'
import {Minus, Plus, Check, Coffee, Headphones, Pause, Play, RotateCcw, Timer, Volume2} from 'lucide-react'
import {StudyAudio,tracks} from './focusMusic'
import './pomodoro.css'

const tips=['Uống một cốc nước và thả lỏng vai nhé.','Đứng lên đi lại một vòng, hít thở thật chậm.','Nhìn ra xa cửa sổ để mắt được nghỉ ngơi.','Duỗi nhẹ lưng, xoay vai rồi thư giãn đôi tay.']
const presets=[[20,5],[25,5],[40,5],[50,10]]
const clock=(seconds:number)=>[Math.floor(seconds/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':')

export default function Pomodoro(){
 const [study,setStudy]=useState(25)
 const [rest,setRest]=useState(5)
 const [count,setCount]=useState(4)
 const [track,setTrack]=useState(0)
 const [preview,setPreview]=useState<number|null>(null)
 const request=useRef(0)
 const [volume,setVolume]=useState(45)
 const [running,setRunning]=useState(false)
 const [elapsed,setElapsed]=useState(0)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const audio=useRef<StudyAudio|null>(null)
 const origin=useRef(0)
 const phase=phaseAt(elapsed,study*60,rest*60,count)
 const {round,done,resting,left,duration}=phase
 const [started,setStarted]=useState(false)
 const [controls,setControls]=useState(false)
 useEffect(()=>{
   if(!running)return
   let timeout=0
   function reveal(){
     setControls(true)
     window.clearTimeout(timeout)
     timeout=window.setTimeout(()=>setControls(false),2400)
   }
   window.addEventListener('pointermove',reveal)
   window.addEventListener('pointerdown',reveal)
   return ()=>{
     window.clearTimeout(timeout)
     window.removeEventListener('pointermove',reveal)
     window.removeEventListener('pointerdown',reveal)
   }
 },[running])
 const label=done?'Đã hoàn thành':resting?'Đến giờ nghỉ':'Tập trung'
 useEffect(()=>()=>{request.current++;audio.current?.close();audio.current=null},[])
 useEffect(()=>{
   if(!running)return
   const tick=()=>{
     const time=(Date.now()-origin.current)/1000
     setElapsed(time)
     if(time>=60*(count*study+(count-1)*rest))setRunning(false)
   }
   const id=window.setInterval(tick,250)
   document.addEventListener('visibilitychange',tick)
   return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick)}
 },[running,count,study,rest])
 useEffect(()=>{
   document.title=started?clock(left)+' · '+label+' · SchoLink':'Pomodoro · SchoLink'
 },[left,label,started])
 function reset(){
   audio.current?.stop()
   setStarted(false);setRunning(false);setElapsed(0);setError('')
 }
 async function listen(i:number){
   const token=++request.current
   setTrack(i);setError('')
   audio.current?.stop()
   if(preview===i){setPreview(null);return}
   setPreview(i)
   try{
     const player=audio.current??=new StudyAudio()
     player.volume(volume)
     await player.enable()
     if(token!==request.current)return
     player.preview(i,()=>{if(token===request.current)setPreview(null)})
   }catch{
     if(token!==request.current)return
     setPreview(null)
     setError('Không thể nghe thử. Hãy kiểm tra quyền phát âm thanh của trình duyệt.')
   }
 }
 async function toggle(){
   if(preview!==null){
     request.current++
     audio.current?.stop()
     setPreview(null)
   }
   if(running){
     setElapsed((Date.now()-origin.current)/1000)
     audio.current?.stop()
     setRunning(false)
     return
   }
   const offset=done?0:elapsed
   setBusy(true);setError('')
   try{
     const player=audio.current??=new StudyAudio()
     await player.enable()
     player.volume(volume)
     player.schedule(track,study*60,rest*60,count,offset)
   }catch{
     audio.current?.stop()
     setError('Không thể phát âm thanh. Đồng hồ vẫn chạy. Hãy cho phép âm thanh rồi tạm dừng và tiếp tục.')
   }finally{
     origin.current=Date.now()-offset*1000
     setStarted(true);setElapsed(offset);setRunning(true);setBusy(false)
   }
 }
 if(started)return <main className="focusPage focusSession">
     <section className="focusClock" data-rest={resting||done} aria-label="Đồng hồ học tập">
       <div className="focusPhase">{done?<Check/>:resting?<Coffee/>:<Headphones/>}{label}</div>
       <div className="focusDial">
         <svg viewBox="0 0 240 240" aria-hidden="true">
           <circle cx="120" cy="120" r="111" stroke="#deebf7"/>
           <circle cx="120" cy="120" r="111" pathLength="1" stroke="currentColor" strokeDasharray="1" strokeDashoffset={1-left/duration}/>
         </svg>
         <strong role="timer">{clock(left)}</strong>
         <span>Ca {round} / {count}</span>
       </div>
       <div className="focusRounds" aria-hidden="true">{Array.from({length:count},(_,i)=><i key={i} className={i<round-1||done||resting?'complete':i===round-1?'current':''}/>)}</div>
       <p role="status">{done?'Bạn đã hoàn thành '+count+' ca học. Nghỉ ngơi một chút nhé!':!running?'Đã tạm dừng':resting?tips[(round-1)%tips.length]:<><Headphones size={18}/>{tracks[track].name}</>}</p>
       <div className="focusActions sessionActions" data-visible={!running||controls}>
         <button className="startFocus" disabled={busy} onClick={toggle}>{running?<Pause/>:<Play/>}{running?'Tạm dừng':done?'Học lại':'Tiếp tục'}</button>
         <button disabled={busy} onClick={reset}><RotateCcw/>Thiết lập</button>
       </div>
       {error&&<p role="alert">{error}</p>}
     </section>
 </main>
 return <main className="focusPage focusSetup">
   <h1><Timer/> Thiết lập Pomodoro</h1>
   <div className="focusLayout">
     <section className="focusSettings">
       <fieldset disabled={busy}>
         <legend>Thời gian học / nghỉ <small>(phút)</small></legend>
         <div className="focusModes">{presets.map(([work,pause])=><button key={work} aria-pressed={study===work&&pause===rest} onClick={()=>{setStudy(work);setRest(pause)}}>{work} / {pause}</button>)}</div>
         <div className="sessionCount">
           <label htmlFor="roundCount">Số ca học</label>
           <div>
             <button aria-label="Giảm số ca" disabled={count===1} onClick={()=>setCount(count-1)}><Minus size={17}/></button>
             <select id="roundCount" value={count} onChange={e=>setCount(Number(e.target.value))}>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} ca</option>)}</select>
             <button aria-label="Tăng số ca" disabled={count===12} onClick={()=>setCount(count+1)}><Plus size={17}/></button>
           </div>
         </div>
       </fieldset>
       <p>{study*count} phút học · {rest*(count-1)} phút nghỉ</p>
       <div className="focusSummary"><strong>{count} ca học</strong><span>{study} phút tập trung · {rest} phút nghỉ giữa hai ca</span></div>
       <label><Volume2 size={19}/><input type="range" aria-label="Âm lượng nhạc" min="0" max="100" value={volume} onChange={e=>{const v=Number(e.target.value);setVolume(v);audio.current?.volume(v)}}/>{volume}%</label>
     </section>
     <section className="focusSettings focusPlaylist">
       <h2><Headphones size={20}/> Nhạc tập trung</h2>
       <p className="previewHint">Chọn bài để nghe thử 20 giây. Bấm lần nữa để dừng.</p>
       {error&&<p role="alert">{error}</p>}
       <div className="focusTracks">{tracks.map((song,i)=><button key={song.name} disabled={busy} onClick={()=>listen(i)} aria-label={(preview===i?'Dừng nghe thử ':'Nghe thử ')+song.name} aria-pressed={i===track}>
         <i className="sampleIcon">{preview===i?<Pause size={14}/>:<Play size={14}/>}</i><div>{song.name}<small>{preview===i?'Đang nghe thử':song.tone}</small></div>{i===track&&<Check size={17}/>}
       </button>)}</div>
     </section>
   </div>
   <div className="focusActions"><button className="startFocus" disabled={busy} onClick={toggle}><Play/>{busy?'Đang mở…':'Bắt đầu học'}</button></div>
   <p className="focusHint">Giữ tab này mở để nghe chuông hết ca. Nhạc tự tắt khi nghỉ và phát lại khi bắt đầu ca tiếp theo.</p>
 </main>
}
