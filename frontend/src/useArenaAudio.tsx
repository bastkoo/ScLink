import {arenaAudio} from './arenaAudio'
import {useContestMusic,examTheme,lobbyTheme} from './useContestMusic'
import {useEffect,useRef,useState} from 'react'
import {Volume2,VolumeX} from 'lucide-react'

const files={
 join:'open_001.wav', arrival:'drop_002.wav', matched:'maximize_006.wav', countdown:'glass_001.wav',
 question:'select_003.wav', answer:'pluck_001.wav', passed:'confirmation_002.wav', victory:'confirmation_004.wav',
}
type Clip=keyof typeof files
type Snapshot={
 room?:{id:number;number:number;opens:number;until:number}
 stages:{stage:number;status:string;top_one?:boolean}[]
 queued?:number;question?:{id:number};ended:boolean
}

function mixer(ctx:AudioContext){
 const buffers=new Map<Clip,Promise<AudioBuffer>>()
 const ctrl=new AbortController()
 function load(key:Clip){
   let task=buffers.get(key)
   if(!task){
     task=fetch(arenaAudio(files[key]),{signal:ctrl.signal}).then(r=>{
       if(!r.ok)throw new Error('Audio '+r.status)
       return r.arrayBuffer()
     }).then(bytes=>ctx.decodeAudioData(bytes))
     buffers.set(key,task)
     void task.catch(()=>buffers.delete(key))
   }
   return task
 }
 const master=ctx.createGain()
 master.connect(ctx.destination)
 async function play(key:Clip,volume:number){
   const time=ctx.currentTime
   const buffer=await load(key)
   if(ctrl.signal.aborted||ctx.state!=='running'||ctx.currentTime-time>.65)return
   const source=ctx.createBufferSource()
   const gain=ctx.createGain()
   source.buffer=buffer
   gain.gain.value=volume
   source.connect(gain).connect(master)
   source.start()
 }
 function cue(key:Clip){
   if(ctx.state==='running'&&!document.hidden)void play(key, key==='countdown' ? .2 : key==='victory'||key==='matched' ? .21 : .31).catch(()=>{})
 }
 function close(){
   ctrl.abort()
   master.disconnect()
   void ctx.close().catch(()=>{})
 }
 function prepare(){
   for(const key of Object.keys(files) as Clip[]){
     if(files[key].endsWith('.wav'))void load(key).catch(()=>{})
   }
 }
 return {ctx,cue,close,prepare}
}

export function useArenaAudio(data:Snapshot|undefined,now:number){
 const audio=useRef<ReturnType<typeof mixer>|null>(null)
 const [muted,mute]=useState(()=>localStorage.getItem('arenaMuted')==='1')
 const [ready,setReady]=useState(false)
 const stage=data?.stages.at(-1)
 const current=data?.room
 const playing=!!data&&!data.ended&&!['lost','winner','expired'].includes(stage?.status??'')
 useContestMusic(current ? examTheme : lobbyTheme,playing&&ready&&!muted)
 const digit=current?Math.ceil((current.opens-now)/1000):0
 const previous=useRef<Snapshot|undefined>(undefined)
 useEffect(()=>{
   if(muted||!window.AudioContext)return
   let m:ReturnType<typeof mixer>
   try{m=mixer(new AudioContext())}catch{return}
   audio.current=m
   const sync=()=>setReady(m.ctx.state==='running')
   const unlock=()=>{
     if(m.ctx.state==='suspended'&&!document.hidden)void m.ctx.resume().catch(()=>{})
   }
   const visibility=()=>{
     if(document.hidden)void m.ctx.suspend().catch(()=>{})
     else unlock()
   }
   sync()
   if(navigator.userActivation?.isActive)unlock()
   m.ctx.onstatechange=sync
   m.prepare()
   window.addEventListener('pointerdown',unlock)
   window.addEventListener('keydown',unlock)
   document.addEventListener('visibilitychange',visibility)
   return ()=>{
     audio.current=null
     m.ctx.onstatechange=null
     window.removeEventListener('pointerdown',unlock)
     window.removeEventListener('keydown',unlock)
     document.removeEventListener('visibilitychange',visibility)
     m.close()
   }
 },[muted])
 useEffect(()=>{
   const old=previous.current
   previous.current=data
   if(!data||!audio.current)return
   const {cue}=audio.current
   if(old?.room&&old.room.id!==current?.id){
     const result=data.stages[old.stages.length-1]
     if(result?.top_one)cue('victory')
     else if(result?.status==='passed')cue('passed')
   }else if(current&&old?.room?.id!==current.id)cue('matched')
   else if(data.question&&data.question.id!==old?.question?.id)cue('question')
   else if(stage?.status==='waiting'&&old?.stages.at(-1)?.status!=='waiting')cue('join')
   else if(data.queued&&old?.queued&&data.queued>old.queued)cue('arrival')
 },[data,current,stage])
 useEffect(()=>{
   if(digit===3||digit===2||digit===1)audio.current?.cue('countdown')
 },[digit])
 const enable=()=>{
   if(muted){
     localStorage.removeItem('arenaMuted')
     mute(false)
   }else if(ready&&audio.current?.ctx.state==='running'){
     localStorage.setItem('arenaMuted','1')
     setReady(false);mute(true)
   }else void audio.current?.ctx.resume().then(()=>audio.current?.cue('join')).catch(()=>{})
 }
 const label=muted||!ready?'Bật âm thanh':'Tắt âm thanh'
 const control=<button type="button" onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()} className="arenaAudio" onClick={enable} title={label} aria-label={label}>
   {!muted&&ready?<Volume2 size={19}/>:<><VolumeX size={19}/>Bật âm thanh</>}
 </button>
 return {control,answer:()=>audio.current?.cue('answer')}
}
