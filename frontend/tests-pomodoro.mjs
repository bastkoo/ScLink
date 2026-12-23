import {test} from 'node:test'
import assert from 'node:assert/strict'
import {phaseAt} from './src/focusTimer.ts'
import {compose,tracks,StudyAudio} from './src/focusMusic.ts'

test('study, break, next round, final bell and delayed tab updates',()=>{
 const phase=t=>phaseAt(t,1200,300,3)
 assert.equal(phase(1199.5).left,1)
 assert.deepEqual(phase(1200),{left:300,duration:300,round:1,resting:true,done:false})
 assert.deepEqual(phase(1500),{left:1200,duration:1200,round:2,resting:false,done:false})
 assert.equal(phase(2900).resting,true)
 assert.equal(phase(3000).round,3)
 assert.equal(phase(4200).done,true)
 assert.equal(phase(9000).left,0)
 assert.equal(phaseAt(2400,2400,300,1).done,true)
})

test('ten stereo pieces have audible levels, no clipping and distinct lengths',()=>{
 const lengths=new Set()
 for(const [i,track] of tracks.entries()){
   const [left,right]=compose(i)
   let peak=0,sum=0
   for(const channel of [left,right])for(const v of channel){
     peak=Math.max(peak,Math.abs(v))
     sum+=v*v
   }
   const rms=Math.sqrt(sum/(2*left.length))
   assert.ok(peak<1&&rms>.02,track.name+' peak '+peak+' rms '+rms)
   assert.notDeepEqual(left,right)
   lengths.add(left.length)
 }
 assert.equal(lengths.size,10)
})

test('scheduled audio leaves breaks silent, including resume during rest',async t=>{
 const music=[],bells=[]
 class Node {
   gain={setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}
   frequency={}
   connect(other){return other}
   disconnect(){}
   start(at){this.at=at}
   stop(at){this.end=at}
 }
 globalThis.AudioContext=class {
   currentTime=0
   createGain(){return new Node()}
   createBuffer(){return {duration:50,copyToChannel(){}}}
   createBufferSource(){const n=new Node();music.push(n);return n}
   createOscillator(){const n=new Node();bells.push(n);return n}
   resume(){}
   close(){}
 }
 t.after(()=>{delete globalThis.AudioContext})
 const audio=new StudyAudio()
 await audio.enable()
 audio.schedule(0,1200,300,2,0)
 assert.deepEqual(music.map(n=>[n.at,n.end]),[[0,1200],[1500,2700]])
 assert.deepEqual(bells.map(n=>n.at),[1200,1200.22,2700,2700.22])
 audio.schedule(1,1200,300,2,1300)
 assert.equal(music.length,3)
 assert.equal(music[2].at,200)
 assert.equal(music[2].end,1400)
 audio.close()
})

test('setup first, then only the selected timer and audio, pause and reset',async t=>{
 const {JSDOM}=await import('jsdom')
 const {createServer}=await import('vite')
 const {createElement,act}=await import('react')
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/pomodoro'})
 const {document}=window
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true})
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close();await vite.close()})
 const {default:Pomodoro}=await vite.ssrLoadModule('/src/Pomodoro.tsx')
 const {StudyAudio:Audio}=await vite.ssrLoadModule('/src/focusMusic.ts')
 globalThis.AudioContext=class{createGain(){return {connect(){}}}resume(){}close(){}}
 t.after(()=>{delete globalThis.AudioContext})
 const preview=t.mock.method(Audio.prototype,'preview',()=>{})
 const schedule=t.mock.method(Audio.prototype,'schedule',()=>{})
 t.mock.method(Audio.prototype,'volume',()=>{})
 const one=s=>document.querySelector(s)
 const click=s=>act(async()=>one(s).click())
 await act(()=>root.render(createElement(Pomodoro)))
 assert.equal(one('.focusClock'),null)
 assert.equal(document.querySelectorAll('.focusTracks button').length,10)
 await click('.focusModes button:first-child')
 await click('.sessionCount button:last-child')
 assert.equal(one('#roundCount').value,'5')
 await click('.sessionCount button:first-child')
 await click('.focusTracks button:nth-child(6)')
 assert.equal(preview.mock.calls[0].arguments[0],5)
 assert.equal(schedule.mock.calls.length,0)
 assert.match(one('.focusTracks button:nth-child(6)').textContent,/Đang nghe thử/)
 await click('.focusTracks button:nth-child(6)')
 assert.doesNotMatch(one('.focusTracks button:nth-child(6)').textContent,/Đang nghe thử/)
 await click('.focusTracks button:nth-child(7)')
 await click('.focusTracks button:nth-child(6)')
 await click('.startFocus')
 assert.equal(one('.focusSettings'),null)
 assert.equal(one('[role=timer]').textContent,'20:00')
 assert.match(one('.focusDial span').textContent,/Ca 1/)
 assert.match(one('[role=status]').textContent,/Mưa rơi/)
 assert.deepEqual(schedule.mock.calls[0].arguments,[5,1200,300,4,0])
 await click('.startFocus')
 assert.equal(one('.startFocus').textContent,'Tiếp tục')
 await click('.sessionActions button:last-child')
 assert.ok(one('.focusSetup'))
 assert.equal(one('.focusClock'),null)
})
