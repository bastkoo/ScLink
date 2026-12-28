import {useEffect,useRef,useState} from 'react'
import {Mic,MicOff,Volume2,VolumeOff} from 'lucide-react'
import {voice} from './voice'
import {errorToast} from './feedback'

export default function WolfVoice({id,serial,me,allowed}:{allowed:boolean;id:number;serial:number;me:number}){
 const [audio]=useState(voice)
 const [mic,setMic]=useState(false)
 const [listen,setListen]=useState(false)
 const [active,connect]=useState<number|null>(null)
 const connected=allowed&&active===serial
 const [retry,reload]=useState(0)
 const [failure,fail]=useState<number|null>(null)
 const failed=allowed&&failure===serial
 const session=useRef<{audio:ReturnType<typeof voice>;ws:WebSocket;send:(data:ArrayBuffer)=>void}|null>(null)
 useEffect(()=>{
   function leave(){audio.close()}
   window.addEventListener('pagehide',leave)
   return ()=>{window.removeEventListener('pagehide',leave);leave()}
 },[audio])
 useEffect(()=>{
   if(!allowed)return
   const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/wolf-voice/'+id+'/'+serial)

   const timers=new Map<number,number>()
   function pulse(uid:number){
     const seat=document.querySelector('[data-speaker="'+uid+'"]')
     if(!seat)return
     seat.classList.add('speaking')
     clearTimeout(timers.get(uid))
     timers.set(uid,window.setTimeout(()=>seat.classList.remove('speaking'),300))
   }
   function send(data:ArrayBuffer){
     if(ws.readyState!==WebSocket.OPEN||ws.bufferedAmount>1440)return
     pulse(me)
     ws.send(data)
   }
   session.current={audio,ws,send}
   ws.binaryType='arraybuffer'

   ws.onopen=()=>{
     connect(serial)
     audio.enable(true)
     if(sessionStorage.getItem('wolf-listen-'+id)==='yes'){
       void audio.unlock().then(()=>{if(session.current?.ws===ws)setListen(true)}).catch(()=>{})
     }
   }
   ws.onmessage=e=>{
     const uid=new DataView(e.data).getFloat64(0,true)
     const data=e.data.slice(8)
     audio.play(data,uid)
     pulse(uid)
   }
   function stop(){
     if(session.current?.ws!==ws)return
     audio.enable(false)
     session.current=null

     timers.forEach((timer,uid)=>{
       clearTimeout(timer)
       document.querySelector('[data-speaker="'+uid+'"]')?.classList.remove('speaking')
     })
     ws.close()
   }
   ws.onclose=e=>{stop();connect(null);fail(e.code!==1000?serial:null)}

   return ()=>{ws.onopen=null;ws.onmessage=null;ws.onclose=null;stop()}
 },[id,serial,me,retry,allowed,audio])
 async function toggle(record:boolean){
   const current=session.current
   if(record&&mic){audio.stop();setMic(false);return}
   if(!current)return
   try{
     await current.audio.unlock()
     if(current!==session.current)return
     sessionStorage.setItem('wolf-listen-'+id,'yes')
     setListen(true)
     if(record&&await current.audio.record(frame=>session.current?.send(frame)))setMic(true)
   }catch{current.audio.stop();errorToast('Không mở được âm thanh. Hãy kiểm tra quyền micro của trình duyệt.')}
 }
 return <>
   {failed&&<button onClick={()=>{fail(null);reload(n=>n+1)}}>Nối lại mic</button>}
   {allowed&&<button disabled={!connected} aria-pressed={listen} onClick={()=>{
     if(!listen){void toggle(false);return}
     sessionStorage.removeItem('wolf-listen-'+id)
     session.current?.audio.mute()
     setListen(false)
   }} aria-label={listen?'Tắt nghe trò chuyện':'Nghe trò chuyện'}>{listen?<Volume2 size={16}/>:<VolumeOff size={16}/>}Nghe</button>}
   <button className={connected?undefined:"voicePaused"} title={!allowed?"Mic tạm ngưng trong lượt này":mic?"Tắt mic":"Bật mic"} disabled={!connected&&!mic} aria-pressed={mic} aria-label={mic?'Tắt mic':'Bật mic'} onClick={()=>toggle(true)}>{mic&&connected?<Mic size={17}/>:<MicOff size={17}/>}{mic&&!connected&&"Tạm ngưng"}</button>
 </>
}
