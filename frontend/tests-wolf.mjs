import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('wolf room seats, reveal, night controls and music',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/giai-tri/ma-soi/4',pretendToBeVisual:true})
 const {document}=window
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,location:window.location,localStorage:window.localStorage,Event:window.Event})
 const played=[]
 window.HTMLMediaElement.prototype.play=async function(){played.push(this.src)}
 window.HTMLMediaElement.prototype.pause=()=>{}
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 const room={phase:'lobby',id:4,host:1,me:1,day:0,choices:{},deck:{seer:1},roles:Object.fromEntries(['seer','wolf','guard','witch','hunter','villager','cupid','elder','fool','tracker'].map(k=>[k,[k,'Mô tả']])),logs:[],intel:[],channel:'public',messages:[],players:Array.from({length:3},(_,i)=>({id:i+1,name:'P'+i}))}
 globalThis.fetch=async(url,init)=>{
   if(url.includes('/room-presence/'))return Response.json({active:true})
   if(url.endsWith('auth/session'))return Response.json({csrf:'x'})
   if(init.method==='POST'){
     const body=JSON.parse(init.body)
     assert.ok(room.choices[body.type].includes(body.target))
     room.selected=[body.type,body.target,body.second||0]
     room.players.forEach(p=>{p.votes=Number(p.id===body.target)})
   }
   return Response.json(room)
 }
 const {default:Wolf}=await vite.ssrLoadModule('/src/Wolf.tsx')
 const one=s=>document.querySelector(s)
 const refresh=()=>act(async()=>document.dispatchEvent(new window.Event('visibilitychange')))
 await act(async()=>root.render(createElement(Wolf,{id:4})))
 assert.equal(document.querySelectorAll('.wolfSeats>div').length,15)
 assert.equal(one('section .wolfTop button').disabled,true)
 room.players.push({id:4,name:'Test'})
 await refresh()
 assert.equal(one('section .wolfTop button').disabled,false)
 room.phase='reveal'
 room.players[0].role='seer'
 await refresh()
 assert.ok(one('.wolfIdentity.rolling'))
 assert.equal(document.querySelectorAll('.roleReel>div').length,11)
 assert.equal(one('.roleReel>div:last-child').textContent,'🔮seer')
 assert.equal(one('.mySeat small').textContent,'Đang nhận vai')
 room.phase='night'
 room.choices={seer:[2,3]}
 await refresh()
 assert.ok(one('audio').src.endsWith('/night.mp3'))
 assert.equal(one('.wolfSeats select'),null)
 assert.equal(document.querySelectorAll('.wolfSeats button.seer').length,2)
 await act(async()=>one('.wolfSeats .seer').click())
 assert.deepEqual(room.selected,['seer',2,0])
 room.selected=null
 room.phase='day'
 room.choices={}
 await refresh()
 assert.ok(one('audio').src.endsWith('/day.mp3'))
 await refresh()
 assert.equal(played.filter(src=>src.endsWith('/howl.mp3')).length,1)
 assert.equal(played.filter(src=>src.endsWith('/rooster.mp3')).length,1)
 room.phase='vote'
 room.choices={vote:[2,3]}
 await refresh()
 assert.equal(one('.wolfAct select'),null)
 assert.equal(document.querySelectorAll('.wolfSeats button').length,2)
 await act(async()=>one('.wolfSeats button').click())
 assert.match(one('.pickedSeat .voteTotal').textContent,/1 phiếu/)
 await act(async()=>document.querySelectorAll('.wolfSeats button')[1].click())
 assert.equal(one('.wolfSeats button .voteTotal').textContent,'0 phiếu')
 assert.equal(one('.pickedSeat strong').textContent,'P2')
 for(const type of ['bite','guard','tracker','shoot']){
   room.serial=(room.serial||0)+1
   room.phase=type==='shoot'?'hunter':'night'
   room.selected=null
   room.choices={[type]:[type==='guard'?1:3]}
   await refresh()
   assert.equal(document.querySelectorAll('.wolfSeats button').length,1)
   await act(async()=>one('.wolfSeats .'+type).click())
   assert.deepEqual(room.selected,[type,type==='guard'?1:3,0])
   assert.ok(one('.pickedSeat'))
 }
 room.phase='witch';room.selected=null;room.choices={heal:[2],poison:[2,3]};room.victim=2
 await refresh()
 await act(async()=>one('.potions .heal').click())
 assert.deepEqual(room.selected,['heal',2,0])
 await act(async()=>one('.wolfSeats>button.poison').click())
 assert.deepEqual(room.selected,['poison',3,0])
 room.phase='pair';room.selected=null;room.choices={pair:[1,2,3,4]}
 await refresh()
 await act(async()=>one('.wolfSeats button.pair').click())
 assert.equal(room.selected,null)
 await act(async()=>document.querySelectorAll('.wolfSeats button.pair')[1].click())
 assert.deepEqual(room.selected,['pair',1,2])
 assert.equal(document.querySelectorAll('.pickedSeat').length,2)

 room.observer=true
 room.phase='night'
 room.choices={}
 await refresh()
 assert.equal(one('.wolfObserved a').getAttribute('href'),'/trang-ca-nhan/1')
 assert.equal(one('.wolfObserved a').target,'_blank')
 assert.equal(document.querySelectorAll('.wolfObserved button').length,4)
 room.observer=false
 window.matchMedia=()=>({matches:true})
 room.phase='end';room.choices={};room.selected=null;room.players[0].dead=true
 for(const [winner,role,celebrate] of [['village','seer',true],['wolf','seer',false],['wolf','wolf',true],['village','wolf',false],['draw','wolf',false],['pair','seer',false]]){
   room.winner=winner
   room.players[0].role=role
   await refresh()
   assert.equal(one('.wolfHero p').textContent.includes('Chúc mừng!'),celebrate)
 }
 const {default:Voice}=await vite.ssrLoadModule('/src/WolfVoice.tsx')
 const track={enabled:true,stop(){this.stopped=true}}
 let socket,port,requests=0
 globalThis.sessionStorage=window.sessionStorage
 globalThis.WebSocket=class {
   static OPEN=1
   constructor(){socket=this;this.readyState=1;this.bufferedAmount=0;this.sent=0}
   send(frame){assert.equal(frame.byteLength,120);this.sent++}
   close(){this.readyState=3}
 }
 globalThis.AudioContext=class {
   audioWorklet={addModule:async()=>{}}
   async resume(){}
   close(){}
   createMediaStreamSource(){return {connect:n=>n,disconnect(){}}}
 }
 globalThis.AudioWorkletNode=class {
   constructor(){port=this.port={close(){}}}
   connect(){}
   disconnect(){}
 }
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{
   requests++
   return {getTracks:()=>[track]}
 }}})
 async function turn(serial,allowed){
   await act(async()=>root.render(createElement(Voice,{serial,allowed,id:4,me:1})))
   if(allowed)await act(async()=>socket.onopen())
 }
 await turn(0,true)
 assert.ok(one('button[aria-label="Nghe trò chuyện"] .lucide-volume-off'))
 await act(async()=>one('button[aria-label="Nghe trò chuyện"]').click())
 assert.ok(one('button[aria-label="Tắt nghe trò chuyện"] .lucide-volume-2'))
 await act(async()=>one('button[aria-label="Tắt nghe trò chuyện"]').click())
 assert.ok(one('button[aria-label="Nghe trò chuyện"] .lucide-volume-off'))
 await act(async()=>{
   one('button[aria-label="Bật mic"]').click()
   for(let i=0;i<200&&!port;i++)await new Promise(resolve=>setTimeout(resolve,10))
   assert.ok(port)
 })
 for(const serial of [1,2,3,4]){
   const allowed=serial!==1
   await turn(serial,allowed)
   assert.equal(track.enabled,allowed)
   port.onmessage({data:new Int16Array(640).fill(0).buffer})
   assert.equal(socket.sent,0)
   port.onmessage({data:new Int16Array(640).fill(1200).buffer})
   assert.equal(socket.sent,Number(allowed))
   if(allowed){
     for(let i=0;i<50;i++)port.onmessage({data:new Int16Array(640).fill(20).buffer})
     assert.equal(socket.sent,7)
   }
 }
 assert.equal(requests,1)
 await act(async()=>one('button[aria-label="Tắt mic"]').click())
 assert.equal(track.stopped,true)
})
