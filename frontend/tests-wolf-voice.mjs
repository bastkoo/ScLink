import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {wolfRelay} from './wolfRelay.ts'

test('wolf voice accepts authorized speakers only and expires at phase change',{timeout:8000},async t=>{
 const server=createServer((req,res)=>{
   const me=Number(req.headers.cookie.split('=')[1])
   if(me===4){res.end(JSON.stringify({id:3,me,serial:0,voice:true,channel:'public',phase:'lobby',left:0}));return}
   res.end(JSON.stringify({id:3,me,serial:4,voice:me!==3,channel:'wolves',left:1500}))
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const host='127.0.0.1:'+server.address().port
 server.on('upgrade',wolfRelay('http://'+host+'/'))
 const clients=[]
 t.after(()=>{for(const c of clients)c.terminate();server.closeAllConnections();server.close()})
 function connect(n,serial=4){
   const ws=new WebSocket('ws://'+host+'/wolf-voice/3/'+serial,{origin:'http://'+host,headers:{Cookie:'user='+n}})
   clients.push(ws)
   return ws
 }
 const lobby=connect(4,0)
 await once(lobby,'open')
 lobby.close()
 await assert.rejects(once(connect(3),'open'))
 await assert.rejects(once(connect(1,2),'open'))
 const a=connect(1),b=connect(2)
 await Promise.all([once(a,'open'),once(b,'open')])
 const received=once(b,'message')
 a.send(Buffer.alloc(120,1))
 const [data]=await received
 assert.equal(data.readDoubleLE(),1)
 assert.equal(data.length,128)
 await once(a,'close')
})
