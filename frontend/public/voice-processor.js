// Average native microphone samples into 40 ms frames of mono 16 kHz PCM.
class VoiceProcessor extends AudioWorkletProcessor {
  constructor(){
    super()
    this.phase=0
    this.sum=0
    this.count=0
    this.frame=new Int16Array(640)
    this.position=0
  }
  process(inputs){
    const channel=inputs[0]?.[0]
    if(!channel)return true
    for(const value of channel){
      this.sum+=value
      this.count++
      this.phase+=16000
      if(this.phase>=sampleRate){
        this.frame[this.position++]=Math.max(-1,Math.min(1,this.sum/this.count))*32767
        this.phase-=sampleRate
        this.sum=this.count=0
        if(this.position===640){
          this.port.postMessage(this.frame.buffer,[this.frame.buffer])
          this.frame=new Int16Array(640)
          this.position=0
        }
      }
    }
    return true
  }
}
registerProcessor('scholink-voice',VoiceProcessor)
