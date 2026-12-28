import type {OpusEncoderHandle,OpusDecoderHandle} from 'libopus-wasm'
export function voice(){
 let context:AudioContext|undefined,loaded:Promise<void>|undefined
 let stream:MediaStream|undefined,node:AudioWorkletNode|undefined
 let input:MediaStreamAudioSourceNode|undefined
 let generation=0,epoch=0
 let encoder:OpusEncoderHandle|undefined
 const decoders=new Map<number,Promise<OpusDecoderHandle>>()
 let tail=0,noise=55
 const format={channels:1,sampleRate:16000,frameSize:640} as const
 // 40 ms frames. Keep quiet syllables for 240 ms after speech.
 function audible(pcm:Int16Array){
   let energy=0
   for(const sample of pcm)energy+=sample*sample
   const rms=Math.sqrt(energy/pcm.length)
   const threshold=Math.max(145,noise*2.6)
   if(rms>noise&&noise<150)noise+=Math.min(1.5,(rms-noise)*.01)
   if(rms>=threshold)tail=6
   else if(tail>0)tail--
   else{
     noise=.94*noise+.06*rms
     return false
   }
   return true
 }
 let muted=false,enabled=true
 const times=new Map<number,number>()
 const sources=new Set<AudioBufferSourceNode>()
 function stop(){
   generation++
   encoder?.free();encoder=undefined;tail=0;noise=55
   stream?.getTracks().forEach(track=>track.stop())
   stream=undefined
   input?.disconnect();input=undefined
   if(node){node.port.onmessage=null;node.port.close();node.disconnect();node=undefined}
 }
 function flush(){
   epoch++
   decoders.forEach(handle=>{void handle.then(d=>d.free(),()=>{})})
   decoders.clear()
   encoder?.reset()
   tail=0
   for(const source of sources){source.onended=null;source.stop();source.disconnect()}
   sources.clear();times.clear()
 }
 function reset(){stop();flush()}
 function enable(value:boolean){
   enabled=value
   stream?.getTracks().forEach(track=>{track.enabled=value})
   if(!value)flush()
 }
 function unlock(){
   muted=false
   context??=new AudioContext()
   return context.resume()
 }
 return {stop,reset,enable,unlock,mute(){muted=true},
   close(){reset();void context?.close()},
   async record(send:(frame:ArrayBuffer)=>void){
     stop()
     const request=generation
     await unlock()
     const audio=context!
     loaded??=audio.audioWorklet.addModule('/voice-processor.js')
     const [opus]=await Promise.all([import('libopus-wasm'),loaded])
     if(request!==generation)return false
     const media=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false})
     if(request!==generation){media.getTracks().forEach(track=>track.stop());return false}
     try{
       const codec=await opus.createEncoder({...format,application:opus.Application.Voip,bitrate:24000,vbr:false,complexity:5})
       if(request!==generation){codec.free();media.getTracks().forEach(track=>track.stop());return false}
       encoder=codec
     }catch(error){media.getTracks().forEach(track=>track.stop());throw error}
     stream=media
     enable(enabled)
     node=new AudioWorkletNode(audio,'scholink-voice')
     node.port.onmessage=e=>{
       if(!enabled||request!==generation||!encoder||e.data.byteLength!==1280)return
       const pcm=new Int16Array(e.data)
       if(!audible(pcm))return
       const packet=encoder.encode(pcm)
       send(packet.slice().buffer)
     }
     input=audio.createMediaStreamSource(media)
     input.connect(node).connect(audio.destination)
     return true
   },
   async play(data:ArrayBuffer,peer=0){
     const audio=context
     if(data.byteLength!==120||muted||!audio||audio.state!=='running')return
     const current=epoch
     let handle=decoders.get(peer)
     if(!handle){
       handle=import('libopus-wasm').then(opus=>opus.createDecoder(format))
       decoders.set(peer,handle)
     }
     let pcm:Int16Array
     try{
       const decoder=await handle
       if(current!==epoch||muted)return
       pcm=decoder.decode(new Uint8Array(data))
     }catch{return}
     let until=times.get(peer)??0
     if(pcm.length!==640||until>audio.currentTime+.35)return
     const buffer=audio.createBuffer(1,pcm.length,16000)
     const samples=buffer.getChannelData(0)
     for(let i=0;i<pcm.length;i++)samples[i]=pcm[i]/32768
     const source=audio.createBufferSource()
     source.buffer=buffer;source.connect(audio.destination)
     sources.add(source);source.onended=()=>{source.disconnect();sources.delete(source)}
     if(until<audio.currentTime)until=audio.currentTime+.065
     source.start(until);times.set(peer,until+buffer.duration)
   }}
}
