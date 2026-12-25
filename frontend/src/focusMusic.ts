// Original 16-bar pieces. Each progression uses its own voicings, rhythm and melody.
export const tracks=[
 {name:'Nắng bên ô cửa',tone:'Piano êm',bpm:68,key:60,chords:[0,4,5,3,0,2,3,4],pattern:[0,2,1,3,2,1,2,3],melody:[9,8,7,4,5,7,8,9,11,9,8,5,4,6,8,7]},
 {name:'Mưa trên hiên',tone:'Guitar mộc',bpm:74,key:62,chords:[5,3,0,4,5,1,3,4],pattern:[0,1,2,3,1,2,3,2],melody:[7,9,11,9,8,7,6,4,5,7,8,6,7,5,4,2]},
 {name:'Mây trôi chậm',tone:'Âm nền ấm',bpm:56,key:58,chords:[3,0,1,5,3,2,1,0],pattern:[0,2,3,1],melody:[9,11,12,11,9,8,7,5,4,5,7,8,6,4,5,7]},
 {name:'Đom đóm',tone:'Hộp nhạc',bpm:80,key:65,chords:[0,3,2,5,1,4,0,4],pattern:[0,2,3,2,1,2],melody:[7,11,9,8,6,8,7,4,5,9,8,6,4,8,9,7]},
 {name:'Cuối ngày',tone:'Piano điện',bpm:62,key:59,chords:[1,4,0,5,3,4,2,5],pattern:[0,3,1,2,3,1],melody:[8,6,4,7,9,8,7,5,4,5,8,9,11,9,8,5]},
 {name:'Mưa rơi',tone:'Mưa nhẹ và giọt nước',bpm:60,key:60,chords:[],pattern:[],melody:[]},
 {name:'Êm đềm',tone:'Piano dịu',bpm:54,key:61,chords:[0,2,3,0,5,1,4,0],pattern:[0,1,3,2],melody:[9,7,6,7,5,4,2,4,7,9,11,8,6,5,4,7]},
 {name:'Gió qua rừng',tone:'Sáo và âm nền',bpm:64,key:62,chords:[5,0,3,1,5,2,3,4],pattern:[0,2,1,3],melody:[4,7,9,11,12,9,7,5,7,9,8,6,7,4,2,4]},
 {name:'Ánh trăng',tone:'Đàn hạc',bpm:72,key:57,chords:[3,4,2,5,1,4,0,0],pattern:[0,1,2,3,2,1,3,2],melody:[11,8,9,7,6,4,2,4,5,7,9,8,7,5,4,7]},
 {name:'Biển lặng',tone:'Sóng vỗ và phím đàn',bpm:58,key:63,chords:[0,3,0,5,2,3,4,0],pattern:[0,2,1,3],melody:[7,9,7,4,6,5,4,2,4,7,8,11,9,7,6,7]},
]
const rate=22050
const scale=[0,2,4,5,7,9,11]
const colors=[[.34,.11,.04],[.43,.23,.1],[.15,.04,.01],[.08,.24,.05],[.23,.05,.09],[],[.24,.09,.025],[.09,.03,.02],[.38,.2,.07],[.18,.06,.02]]

export function compose(index:number){
 const song=tracks[index]
 const beat=60/song.bpm
 const length=Math.round(64*beat*rate)
 const left=new Float32Array(length),right=new Float32Array(length)
 // Filtered noise and short resonant droplets, generated locally in stereo.
 if(index===5||index===9){
   let seed=731
   const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
   for(const channel of [left,right]){
     let low=0,mid=0
     for(let i=0;i<length;i++){
       const noise=rand()-.5
       low+=.045*(noise-low)
       mid+=.48*(noise-mid)
       const swell=Math.sin(2*Math.PI*8*i/length)
       channel[i]=index===5?(low*.88+mid*.27)*(.86+.1*swell):(low*.39+mid*.085)*(.65+.34*swell)
     }
     if(index===5)for(let drop=0;drop<1400;drop++){
       const start=Math.floor(rand()*length),pitch=500+rand()*2100,amp=.012+.075*rand()**3
       for(let j=0;j<1800;j++){
         const t=j/rate
         channel[(start+j)%length]+=amp*Math.min(1,j/20)*Math.exp(-81*t)*Math.sin(2*Math.PI*pitch*t*(1+2*t))
       }
     }
     for(let i=0;i<400;i++){
       channel[i]*=i/400
       channel[length-1-i]*=i/400
     }
   }
   if(index===5)return [left,right]
 }
 const samples=new Map<number,Float32Array>()
 function note(step:number,at:number,volume:number,pan:number){
   let sample=samples.get(step)
   if(!sample){
     const midi=song.key+12*Math.floor(step/7)+scale[(step%7+7)%7]
     const omega=2*Math.PI*440*2**((midi-69)/12)/rate
     const [a,b,c]=colors[index]
     const decay=[.81,.54,1.35,.72,.92,0,1.14,1.22,.67,1.35][index]
     sample=new Float32Array(Math.floor(rate*decay*6))
     for(let i=0;i<sample.length;i++){
       const t=i/rate,x=i*omega
       const env=Math.min(1,t/(index===2||index===7||index===9 ? .32 : .018))*Math.exp(-t/decay)*Math.min(1,(sample.length-i)/440)
       const harmonics=a*Math.sin(2*x)+b*Math.sin((index===3?4.01:3)*x)+c*Math.sin(5*x)
       sample[i]=env*(Math.sin(x)+harmonics*Math.exp(-3*t)+.12*Math.sin(1.002*x))
     }
     samples.set(step,sample)
   }
   const start=Math.round(at*beat*rate)
   for(let i=0;i<sample.length;i++){
     const slot=(start+i)%length
     left[slot]+=sample[i]*volume*(1-pan)
     right[slot]+=sample[i]*volume*(1+pan)
   }
 }
 for(let bar=0;bar<16;bar++){
   const root=song.chords[bar%8],at=4*bar
   const chord=[root-7,root-3,root,root+2]
   note(root-14,at,.125,0)
   song.pattern.forEach((n,j)=>note(chord[n],at+4*j/song.pattern.length,j%2 ? .072 : .09,(j%3-1)*.25))
   note(song.melody[bar],at+(bar%2 ? .5 : 0),.115,.08)
   if(bar%4!==3)note(song.melody[bar+1],at+2.5,.07,-.16)
   if(bar>=8)note(root+4,at+1.5,.052,.2)
 }
 // Cross-channel reflections wrap into the next loop.
 for(const delay of [.117,.209,.351]){
   const shift=Math.round(rate*delay)
   for(let i=0;i<length;i++){
     const j=(i+shift)%length
     left[j]+=right[i]*.12
     right[j]+=left[i]*.12
   }
 }
 return [left,right]
}

export class StudyAudio{
 private ctx=new AudioContext()
 private gain=this.ctx.createGain()
 private sources:AudioScheduledSourceNode[]=[]
 private track=-1
 private buffer?:AudioBuffer
 constructor(){
   this.gain.connect(this.ctx.destination)
 }
 volume(value:number){this.gain.gain.setTargetAtTime(value/100,this.ctx.currentTime,.03)}
 stop(){
   this.sources.forEach(s=>{s.onended=null;s.stop();s.disconnect()})
   this.sources=[]
 }
 close(){this.stop();void this.ctx.close()}
 async enable(){await this.ctx.resume()}
 private prepare(track:number){
   this.stop()
   if(track!==this.track){
     const channels=compose(track)
     this.buffer=this.ctx.createBuffer(2,channels[0].length,rate)
     channels.forEach((channel,i)=>this.buffer!.copyToChannel(channel,i))
     this.track=track
   }
   return this.buffer!
 }
 preview(track:number,finished:()=>void){
   const buffer=this.prepare(track)
   const source=this.ctx.createBufferSource(),fade=this.ctx.createGain()
   const now=this.ctx.currentTime
   source.buffer=buffer
   source.connect(fade).connect(this.gain)
   fade.gain.setValueAtTime(0,now)
   fade.gain.linearRampToValueAtTime(1,now+.2)
   fade.gain.setValueAtTime(1,now+19)
   fade.gain.linearRampToValueAtTime(0,now+20)
   source.onended=finished
   source.start(now,0,20)
   this.sources.push(source)
 }
 schedule(track:number,study:number,rest:number,count:number,elapsed:number){
   const buffer=this.prepare(track)
   const now=this.ctx.currentTime
   for(let i=0;i<count;i++){
     const from=i*(study+rest)-elapsed,end=from+study
     if(end<=0)continue
     const start=now+Math.max(0,from)
     const source=this.ctx.createBufferSource(),fade=this.ctx.createGain()
     source.buffer=buffer
     source.loop=true
     source.connect(fade).connect(this.gain)
     fade.gain.setValueAtTime(0,start)
     fade.gain.linearRampToValueAtTime(1,Math.min(start+.4,(start+now+end)/2))
     fade.gain.setValueAtTime(1,Math.max(now+end-1.5,(start+now+end)/2))
     fade.gain.linearRampToValueAtTime(0,now+end)
     source.start(start,Math.max(0,-from)%source.buffer.duration)
     source.stop(now+end)
     this.sources.push(source)
     this.chime(now+end)
   }
 }
 private chime(time:number){
   for(const [i,freq] of [659.25,987.77].entries()){
     const tone=this.ctx.createOscillator(),gain=this.ctx.createGain()
     const at=time+i*.22
     tone.frequency.value=freq
     tone.connect(gain).connect(this.ctx.destination)
     gain.gain.setValueAtTime(0,at)
     gain.gain.linearRampToValueAtTime(.18,at+.02)
     gain.gain.exponentialRampToValueAtTime(.0001,at+1.8)
     tone.start(at);tone.stop(at+1.85)
     this.sources.push(tone)
   }
 }
}
