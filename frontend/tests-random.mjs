import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {attachChat} from './chatServer.ts'

test('random relay isolates rooms, strips identifiers and discards old voice frames',{timeout:9500},async t=>{
 let skipped=false,confirmed=0
 const server=createServer(async(req,res)=>{
   let raw=''
   for await(const piece of req)raw+=piece
   const client=req.headers.cookie
   if(req.url!=='/me/connections'||req.headers['x-csrf-token']!=='token'){res.writeHead(403);res.end();return}
   const {action}=JSON.parse(raw)
   if(action==='paired')confirmed++
   if(action==='skip')skipped=true
   const room=skipped?(client==='client=2'?null:'room-two'):(client==='client=3'?null:'room-one')
   res.end(JSON.stringify({room,username:'student'+client.at(-1)}))
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const host='127.0.0.1:'+server.address().port
 attachChat(server,'http://'+host+'/')
 const clients=[],inbox=[[],[],[]]
 t.after(()=>{for(const ws of clients)ws.terminate();server.close()})
 const wait=async check=>{
   for(let i=0;i<150;i++){
     if(check())return
     await new Promise(r=>setTimeout(r,25))
   }
   assert.fail('Timed out waiting for relay')
 }
 for(let i=0;i<3;i++){
   const ws=new WebSocket('ws://'+host+'/scholink-random',{origin:'http://'+host,headers:{Cookie:'client='+(i+1)}})
   clients.push(ws)
   ws.on('message',(raw,binary)=>inbox[i].push(binary?raw:JSON.parse(raw.toString())))
   await once(ws,'open')
   ws.send(JSON.stringify({csrf:'token',named:i!==0}))
 }
 await wait(()=>inbox[1].some(m=>m.state==='paired'))
 assert.deepEqual(inbox[0].at(-1),{state:'paired',turn:1,username:'student2'})
 assert.deepEqual(inbox[1].at(-1),{state:'paired',turn:1,username:null})
 clients[0].send(JSON.stringify({turn:1,text:'Xin chào',username:'private',id:55}))
 clients[0].send(JSON.stringify({turn:1,action:'mic',enabled:true}))
 const pcm=Buffer.alloc(1284,7)
 pcm.writeUInt32LE(1)
 clients[0].send(pcm)
 await wait(()=>Buffer.isBuffer(inbox[1].at(-1)))
 assert.deepEqual(inbox[1].slice(-3),[{text:'Xin chào'},{mic:true},pcm.subarray(4)])
 assert.deepEqual(inbox[2],[{state:'waiting'}])
 clients[0].send(JSON.stringify({action:'skip',turn:1}))
 await wait(()=>inbox[0].some(m=>m.turn===2))
 assert.equal(inbox[0].at(-1).username,'student3')
 assert.equal(inbox[2].at(-1).username,null)
 clients[0].send(pcm)
 clients[0].send(JSON.stringify({turn:1,text:'old'}))
 clients[0].send(JSON.stringify({turn:2,text:'new'}))
 await wait(()=>inbox[2].some(m=>m.text==='new'))
 assert.ok(!inbox[2].some(m=>Buffer.isBuffer(m)||m.text==='old'))
 assert.equal(inbox[1].at(-1).state,'waiting')
 await wait(()=>confirmed===2)
})

test('voice processor produces 40 ms mono packets from browser audio',async()=>{
 const {readFile}=await import('node:fs/promises')
 const {runInNewContext}=await import('node:vm')
 const source=await readFile(new URL('./public/voice-processor.js',import.meta.url),'utf8')
 for(const sampleRate of [44100,48000]){
   const frames=[]
   let processor
   runInNewContext(source,{
     sampleRate,
     AudioWorkletProcessor:class {port={postMessage:frame=>frames.push(new Int16Array(frame))}},
     registerProcessor(name,Processor){
       assert.equal(name,'scholink-voice')
       processor=new Processor()
     }
   })
   processor.process([[new Float32Array(sampleRate).fill(.5)]])
   assert.equal(frames.length,25)
   assert.equal(frames[0].byteLength,1280)
   assert.equal(frames[0][0],16383)
 }
})
