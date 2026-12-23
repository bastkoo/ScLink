import RoleLabel from './RoleLabel'
import {useEffect,useRef,useState} from 'react'
import {UserRound,EyeOff,X,ArrowLeft,Mic,MicOff,Shuffle,SkipForward,Send,Volume2,VolumeX} from 'lucide-react'
import {csrf} from './feedApi'

function voice(){
 let context:AudioContext|undefined,loaded:Promise<void>|undefined
 let stream:MediaStream|undefined,node:AudioWorkletNode|undefined
 let input:MediaStreamAudioSourceNode|undefined
 let generation=0,until=0
 const sources=new Set<AudioBufferSourceNode>()
 function stop(){
   generation++
   stream?.getTracks().forEach(track=>track.stop())
   stream=undefined
   input?.disconnect();input=undefined
   if(node){node.port.onmessage=null;node.port.close();node.disconnect();node=undefined}
 }
 function reset(){
   stop()
   for(const source of sources){source.onended=null;source.stop();source.disconnect()}
   sources.clear();until=0
 }
 function unlock(){
   context??=new AudioContext()
   return context.resume()
 }
 return {stop,reset,unlock,
   close(){reset();void context?.close()},
   async record(send:(frame:ArrayBuffer)=>void){
     stop()
     const request=generation
     await unlock()
     const audio=context!
     loaded??=audio.audioWorklet.addModule('/voice-processor.js')
     await loaded
     if(request!==generation)return false
     const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false})
     if(request!==generation){media.getTracks().forEach(track=>track.stop());return false}
     stream=media
     node=new AudioWorkletNode(audio,'scholink-voice')
     node.port.onmessage=e=>{if(request===generation)send(e.data)}
     input=audio.createMediaStreamSource(media)
     input.connect(node).connect(audio.destination)
     return true
   },
   play(data:ArrayBuffer){
     const audio=context
     if(!audio||audio.state!=='running'||until>audio.currentTime+.35)return
     const pcm=new Int16Array(data)
     const buffer=audio.createBuffer(1,pcm.length,16000)
     const samples=buffer.getChannelData(0)
     for(let i=0;i<pcm.length;i++)samples[i]=pcm[i]/32768
     const source=audio.createBufferSource()
     source.buffer=buffer;source.connect(audio.destination)
     sources.add(source);source.onended=()=>{source.disconnect();sources.delete(source)}
     if(until<audio.currentTime)until=audio.currentTime+.065
     source.start(until);until+=buffer.duration
   }}
}

export default function RandomRoom({back}:{back:()=>void}){
 const [state,setState]=useState<'idle'|'waiting'|'paired'>('idle')
 const choice=useRef<HTMLDialogElement>(null)
 const [anonymous,setAnonymous]=useState(false)
 const [role,setRole]=useState<string|null>(null)
 const [username,setUsername]=useState('')
 const [lines,setLines]=useState<{text:string;mine:boolean}[]>([])
 const [text,setText]=useState('')
 const [error,setError]=useState('')
 const [mic,setMic]=useState(false)
 const [asking,setAsking]=useState(false)
 const [remote,setRemote]=useState(false)
 const [muted,setMuted]=useState(false)
 const mutedRef=useRef(false)
 const log=useRef<HTMLDivElement>(null)
 const socket=useRef<WebSocket|null>(null)
 const audio=useRef<ReturnType<typeof voice>|null>(null)
 const turn=useRef(0)
 useEffect(()=>{
   function cleanup(){
     socket.current?.close();socket.current=null
     audio.current?.close();audio.current=null
   }
   function hide(){
     cleanup()
     turn.current=0
     setText('');setLines([]);setUsername('');setState('idle');setMic(false);setRemote(false);setAsking(false)
   }
   window.addEventListener('pagehide',hide)
   return ()=>{window.removeEventListener('pagehide',hide);cleanup()}
 },[])
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[lines])
 function clearRoom(){
   turn.current=0;audio.current?.reset()
   setLines([]);setUsername('');setText('');setMic(false);setRemote(false);setAsking(false);setError('')
 }
 function leave(){
   clearRoom()
   socket.current?.close();socket.current=null
   audio.current?.close();audio.current=null;setState('idle')
 }
 function start(hideName:boolean){
   choice.current?.close()
   setAnonymous(hideName)
   clearRoom();setState('waiting')
   const sound=voice()
   audio.current=sound
   if(window.AudioContext)void sound.unlock().catch(()=>{})
   const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/scholink-random')
   socket.current=ws;ws.binaryType='arraybuffer'
   ws.onopen=async()=>{
     try{
       const token=await csrf()
       if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({csrf:token,named:!hideName}))
     }catch{ws.close()}
   }
   ws.onclose=e=>{
     if(socket.current!==ws)return
     leave()
     setError(e.code===4009?'Bạn đã mở kết nối ở nơi khác. Đóng phiên đó hoặc thử lại sau 22 giây.':'Kết nối đã ngắt. Hãy thử lại.')
   }
   ws.onmessage=e=>{
     if(socket.current!==ws)return
     if(e.data instanceof ArrayBuffer){
       if(turn.current&&!mutedRef.current)sound.play(e.data)
       return
     }
     const data=JSON.parse(e.data)
     if(data.state){
       clearRoom()
       turn.current=data.turn??0
       setRole(data.state==='paired'&&data.username?data.role_label:null)
       setUsername(data.state==='paired'?(data.username?'@'+data.username:'Ẩn danh'):'')
       setState(data.state)
     }else if(turn.current){
       if(typeof data.mic==='boolean')setRemote(data.mic)
       if(data.text)setLines(old=>[...old.slice(-199),{text:data.text,mine:!!data.mine}])
     }
   }
 }
 function send(body:object){
   const ws=socket.current
   if(!turn.current||ws?.readyState!==WebSocket.OPEN)return
   ws.send(JSON.stringify({...body,turn:turn.current}))
 }
 async function toggleMic(){
   const sound=audio.current
   if(!sound)return
   if(mic){sound.stop();setMic(false);send({action:'mic',enabled:false});return}
   const round=turn.current
   setAsking(true);setError('')
   try{
     const enabled=await sound.record(frame=>{
       const ws=socket.current
       if(round!==turn.current||ws?.readyState!==WebSocket.OPEN||ws.bufferedAmount>16000)return
       const packet=new Uint8Array(frame.byteLength+4)
       new DataView(packet.buffer).setUint32(0,round,true)
       packet.set(new Uint8Array(frame),4);ws.send(packet)
     })
     if(enabled&&round===turn.current){setMic(true);send({action:'mic',enabled:true})}
   }catch{
     if(sound===audio.current&&round===turn.current){
       sound.stop();setError('Không mở được micro. Hãy dùng localhost hoặc HTTPS và cho phép truy cập micro.')
     }
   }finally{if(sound===audio.current&&round===turn.current)setAsking(false)}
 }
 return <section className="chatRoom randomRoom">
   <header><button aria-label="Danh sách trò chuyện" onClick={back}><ArrowLeft/></button>
     <div><b>{username||'Kết nối ngẫu nhiên'}{username&&<RoleLabel role={role}/>}</b><small>{state==='paired'?remote?'Đang bật mic':'Đã ghép đôi':'Trò chuyện một đối một'}</small></div>
     {state!=='idle'&&anonymous&&<span className="ownPrivacy"><EyeOff size={14}/> Bạn đang ẩn danh</span>}
     {state!=='idle'&&<button className="blockPeer" onClick={leave}>Dừng kết nối</button>}
   </header>
   <dialog className="identityChoice" ref={choice} aria-labelledby="identityTitle">
     <button className="closeChoice" aria-label="Đóng" onClick={()=>choice.current?.close()}><X size={19}/></button>
     <h2 id="identityTitle">Bạn muốn kết nối ẩn danh không?</h2>
     <p>Lựa chọn này áp dụng cả khi đổi người, đến khi bạn dừng kết nối.</p>
     <button className="anonymousChoice" onClick={()=>start(true)}><EyeOff size={21}/>Kết nối ẩn danh</button>
     <button className="namedChoice" onClick={()=>start(false)}><UserRound size={21}/>Hiện tên người dùng</button>
     <small>Giọng nói có thể khiến người khác nhận ra bạn.</small>
   </dialog>
   {error&&<p role="alert">{error}</p>}
   {state!=='paired'?<div className="randomLobby">
     <div className={state==='waiting'?'searchPulse':''}><Shuffle size={34}/></div>
     <h2>{state==='waiting'?'Đang tìm người trò chuyện…':'Gặp một người bạn mới'}</h2>
     <p>{state==='waiting'?'Bạn đang trong hàng chờ. Nếu chưa có người phù hợp, bạn có thể tiếp tục chờ hoặc dừng bất cứ lúc nào.':'Bạn có thể dùng tên tài khoản hoặc ẩn danh. Tin nhắn được xóa khi đổi người hoặc dừng kết nối. Micro mặc định tắt.'}</p>
     <small>Đừng chia sẻ trường lớp, số điện thoại hay địa chỉ.</small>
     {state==='idle'&&<button className="startRandom" onClick={()=>choice.current?.showModal()}>Bật kết nối</button>}
   </div>:<>
     <div className="chatLog" role="log" ref={log}>
       <p className="chatDay">Đã kết nối với <strong>{username}</strong>. Hãy bắt đầu bằng một lời chào!</p>
       {lines.map((m,i)=><div className={'chatLine'+(m.mine?' mine':'')} key={i}><div className="balloon">{m.text}</div></div>)}
     </div>
     <div className="randomActions">
       <button disabled={asking} aria-pressed={mic} onClick={toggleMic}>{mic?<Mic size={18}/>:<MicOff size={18}/>}{asking?'Đang mở…':mic?'Tắt mic':'Bật mic'}</button>
       <button onClick={()=>{
         mutedRef.current=!muted;setMuted(!muted)
         if(muted)void audio.current?.unlock().catch(()=>{})
       }} aria-label={muted?'Bật âm thanh':'Tắt âm thanh'}>{muted?<VolumeX size={18}/>:<Volume2 size={18}/>}</button>
       <button onClick={()=>{send({action:'skip'});clearRoom();setState('waiting')}}><SkipForward size={17}/>Đổi người</button>
     </div>
     <form className="chatWrite" onSubmit={e=>{e.preventDefault();if(text.trim()){send({text});setText('')}}}>
       <div><input aria-label="Tin nhắn kết nối" maxLength={1000} autoComplete="off" placeholder={'Nhắn cho '+username+'…'} value={text} onChange={e=>setText(e.target.value)}/>
       <button className="sendChat" disabled={!text.trim()} aria-label="Gửi"><Send size={18}/></button></div>
     </form>
   </>}
 </section>
}
