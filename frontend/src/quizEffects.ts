import {useCallback,useEffect,useRef,useState} from 'react'

type Cue='answer'|'reminder'|'finish'
type Voice='bell'|'bass'|'pluck'|'horn'
const hz=(key:number)=>440*2**((key-69)/12)

function instrument(ctx:AudioContext){
 const wave=ctx.createPeriodicWave(new Float32Array(10),Float32Array.of(0,1,.84,.68,.51,.34,.22,.14,.09,.04))
 const backing=ctx.createGain()
 backing.gain.value=0
 backing.connect(ctx.destination)
 function note(voice:Voice,key:number,time:number,length:number,volume:number,out:AudioNode=ctx.destination){
   const osc=ctx.createOscillator()
   const env=ctx.createGain()
   const pitch=hz(key)
   const end=time+length
   osc.frequency.value=pitch
   if(voice==='horn'){
     osc.setPeriodicWave(wave)
     osc.frequency.setValueAtTime(pitch*.982,time)
     osc.frequency.exponentialRampToValueAtTime(pitch,time+.04)
     const filter=ctx.createBiquadFilter()
     filter.type='lowpass'
     filter.Q.value=.55
     filter.frequency.setValueAtTime(950,time)
     filter.frequency.linearRampToValueAtTime(3600,time+.045)
     filter.frequency.exponentialRampToValueAtTime(2450,end)
     osc.connect(filter).connect(env)
     if(length>.5){
       const vibrato=ctx.createOscillator()
       const depth=ctx.createGain()
       vibrato.frequency.value=5.4
       depth.gain.setValueAtTime(0,time)
       depth.gain.linearRampToValueAtTime(9,time+.38)
       vibrato.connect(depth).connect(osc.detune)
       vibrato.start(time);vibrato.stop(end)
     }
   }else{
     osc.type=voice==='pluck'?'triangle':'sine'
     osc.connect(env)
     if(voice==='bell'){
       const overtone=ctx.createOscillator()
       const partial=ctx.createGain()
       overtone.frequency.value=pitch*2.01
       partial.gain.value=.18
       overtone.connect(partial).connect(env)
       overtone.start(time);overtone.stop(end)
     }
   }
   env.gain.setValueAtTime(0,time)
   env.gain.linearRampToValueAtTime(volume,time+(voice==='bell'?.009:.026))
   if(voice==='horn')env.gain.linearRampToValueAtTime(volume*.72,end-.065)
   env.gain.exponentialRampToValueAtTime(.0001,end)
   env.connect(out)
   osc.start(time);osc.stop(end)
 }

 // Short filtered handclaps, with a double attack for the final cadence.
 const noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.14),ctx.sampleRate)
 const samples=noise.getChannelData(0)
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
 function clap(at:number,level:number,out:AudioNode){
   const source=ctx.createBufferSource()
   source.buffer=noise
   const band=ctx.createBiquadFilter()
   band.type='bandpass'
   band.frequency.value=1850
   const gain=ctx.createGain()
   gain.gain.setValueAtTime(level,at)
   gain.gain.exponentialRampToValueAtTime(level*.3,at+.012)
   gain.gain.linearRampToValueAtTime(level*.85,at+.02)
   gain.gain.exponentialRampToValueAtTime(.0001,at+.135)
   source.connect(band).connect(gain).connect(out)
   source.start(at)
 }
 // Two answering phrases in C major. Leave space between the bell motifs.
 const beat=60/116
 const chords=[
   [48,60,64,67],[41,60,65,69],[48,60,64,67],[43,59,62,67],
   [41,60,65,69],[48,60,64,67],[43,59,62,67],[48,60,64,67],
 ]
 const motifs=[
   [72,76,79],[81,79],[76,79,84],[83],
   [77,81,84],[79,76],[74,79,83],[84,79],
 ]
 let bar=0
 let next=0
 let timer:number|undefined
 function schedule(){
   if(ctx.state!=='running'||next>ctx.currentTime+.18)return
   next=Math.max(next,ctx.currentTime+.03)
   const index=bar%chords.length
   const [root,a,b,c]=chords[index]
   const at=(step:number)=>next+step*beat
   note('bass',root,next,.47,.055,backing)
   note('bass',root+7,at(2),.37,.041,backing)
   if(bar%2===0)note('bass',root+12,at(3.5),.22,.025,backing)
   for(const step of [.55,1.55,2.55,3.55]){
     for(const key of [a,b,c])note('pluck',key,at(step),.25,.014,backing)
   }
   for(const step of [1,3])clap(at(step),.032,backing)
   motifs[index].forEach((key,i)=>note('bell',key,at([0, .55, 1.5][i]),.41,.021,backing))
   next+=4*beat
   bar++
 }
 function music(on:boolean,soft:boolean){
   backing.gain.setTargetAtTime(on?(soft?.22:.68):0,ctx.currentTime,.075)
   if(on&&timer===undefined){
     schedule()
     timer=window.setInterval(schedule,120)
   }else if(!on){
     window.clearInterval(timer)
     timer=undefined
   }
 }
 function play(cue:Cue,second=0){
   if(ctx.state!=='running')return
   const t=ctx.currentTime+.01
   if(cue==='reminder'){
     const melody=[76,72,69,67,72,76,79,74]
     const key=melody[second%melody.length]
     note('pluck',key-12,t,.36,.072)
     note('bell',key,t,.58,.068)
     note('bell',second%2?key+7:key+5,t+.17,.39,.032)
   }else if(cue==='answer'){
     note('pluck',60,t,.32,.074)
     ;[72,76,79,84].forEach((key,i)=>note('bell',key,t+i*.063,.34,.072))
   }else{
     music(false,false)
     // Rising brass calls in C, F and G resolve to a high C with a bell run.
     for(const [offset,length,lead,harmony,base] of [
       [0,.16,72,67,48],[.19,.16,76,72,48],[.38,.33,79,76,48],
       [.76,.16,77,72,41],[.95,.16,81,77,41],[1.14,.33,84,81,41],
       [1.52,.16,79,74,43],[1.71,.16,79,74,43],[1.90,.32,83,79,43],
       [2.28,.16,84,79,48],[2.48,.76,84,76,48],
     ]){
       note('horn',lead,t+offset,length,.124)
       note('horn',harmony,t+offset+.009,length,.093)
       note('horn',base+12,t+offset,length,.09)
       note('bass',base,t+offset,length,.108)
     }
     for(const offset of [.38,1.14,1.9,2.28,2.48])clap(t+offset,.115,ctx.destination)
     const sparkle=[72,76,79,84,88,91,96]
     sparkle.forEach((key,i)=>note('bell',key,t+2.46+i*.074,.62,.048))
   }
 }
 return {music,play}
}

export function useQuizSound(enabled:boolean,active:boolean,low:boolean){
 const synth=useRef<ReturnType<typeof instrument>|null>(null)
 const [muted,setMuted]=useState(false)
 const [musicOn,setMusicOn]=useState(true)
 useEffect(()=>{
   if(!enabled||muted||!window.AudioContext)return
   let ctx:AudioContext
   try{
     ctx=new AudioContext()
     synth.current=instrument(ctx)
   }catch{return}
   function unlock(){
     if(ctx.state==='suspended')void ctx.resume().catch(()=>{})
   }
   window.addEventListener('pointerdown',unlock)
   window.addEventListener('keydown',unlock)
   window.addEventListener('click',unlock)
   return ()=>{
     window.removeEventListener('pointerdown',unlock)
     window.removeEventListener('keydown',unlock)
     window.removeEventListener('click',unlock)
     synth.current?.music(false,false)
     synth.current=null
     void ctx.close().catch(()=>{})
   }
 },[enabled,muted])
 useEffect(()=>{
   synth.current?.music(active&&musicOn,low)
 },[active,musicOn,low,enabled,muted])
 const play=useCallback((cue:Cue,second?:number)=>synth.current?.play(cue,second),[])
 return {muted,setMuted,musicOn,setMusicOn,play}
}

export async function celebrate(signal:AbortSignal){
 if(!window.CanvasRenderingContext2D||!window.matchMedia||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const {default:confetti}=await import('canvas-confetti')
 for(const x of [0,1]){
   if(signal.aborted)return
   void confetti({origin:{x,y:.72},angle:x?125:55,spread:70,particleCount:105,
     startVelocity:54,ticks:210,disableForReducedMotion:true,colors:['#2877ff','#ffbf30','#ff477d','#38d4ad','#9365fe']})
 }
}
