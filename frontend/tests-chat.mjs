import {createServer} from 'node:http'
import {once} from 'node:events'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {WebSocket} from 'ws'
import {createHmac} from 'node:crypto'
import {attachChat,refreshActivity} from './chatServer.ts'

test('WebSocket routes only committed messages to the two participants',{timeout:6000},async t=>{
 const saved=[]
 const server=createServer(async(req,res)=>{
   const id=Number(req.headers.cookie?.split('=')[1])
   if(req.url==='/auth/session'){
     res.setHeader('X-Activity-Key','channel-'+id)
     return res.end(JSON.stringify({user:{id}}))
   }
   if(req.headers['x-csrf-token']!=='ok'){res.writeHead(422);res.end();return}
   let body=''
   for await(const chunk of req)body+=chunk
   saved.push([id,req.url,JSON.parse(body).content])
   res.writeHead(201);res.end()
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const host='127.0.0.1:'+server.address().port
 attachChat(server,'http://'+host+'/')
 const clients=[]
 t.after(()=>{clients.forEach(ws=>ws.terminate());server.close()})
 const received=[[],[],[]]
 for(let id=1;id<=3;id++){
   const ws=new WebSocket('ws://'+host+'/scholink-chat',{origin:'http://'+host,headers:{Cookie:'session='+id}})
   clients.push(ws)
   ws.on('message',raw=>received[id-1].push(JSON.parse(raw.toString())))
   await once(ws,'open')
 }
 async function send(from,to,content,csrf='ok'){
   const ws=clients[from-1]
   const ack=new Promise(resolve=>{
     function handle(raw){
       if(JSON.parse(raw.toString()).status){ws.off('message',handle);resolve()}
     }
     ws.on('message',handle)
   })
   ws.send(JSON.stringify({to,content,csrf}))
   await ack
 }
 await send(1,2,'Xin chào 👋')
 await send(2,1,'[scholink:sticker:1]')
 await send(1,2,'fail','invalid')
 assert.deepEqual(saved,[[1,'/me/messages/to/2','Xin chào 👋'],[2,'/me/messages/to/1','[scholink:sticker:1]']])
 assert.deepEqual(received,[[{peer:2},{status:201},{peer:2},{status:422}],[{peer:1},{peer:1},{status:201}],[]])
 const signal=(id)=>'test.'+createHmac('sha256','channel-'+id).update('test').digest('hex')
 const notice=once(clients[1],'message')
 refreshActivity(signal(2))
 await notice
 const read=once(clients[0],'message')
 refreshActivity(signal(1),true)
 await read
 assert.deepEqual(received[0].slice(4),[{read:true}])
 assert.deepEqual(received[1].slice(3),[{activity:true}])
 assert.deepEqual(received[2],[])
})
