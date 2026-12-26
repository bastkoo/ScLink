import WebSocket from 'ws'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'

const session=await fetch('http://web/api/v1/auth/session')
const {csrf}=await session.json()
const cookie=r=>r.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ')
const username='ci_'+randomBytes(6).toString('hex')
const password=randomBytes(20).toString('hex')+'Q2'
const registered=await fetch('http://web/api/v1/auth/register',{
  method:'POST',headers:{cookie:cookie(session),'x-csrf-token':csrf,accept:'application/json','content-type':'application/json'},
  body:JSON.stringify({username,full_name:'CI Student',birthday:'2007-05-12',email:username+'@example.org',password,password_confirmation:password})
})
assert.equal(registered.status,201)
const ws=new WebSocket('ws://web/scholink-chat',{origin:'http://web',headers:{cookie:cookie(registered)}})
const timeout=setTimeout(()=>{throw Error('Redis socket timeout')},10000)
ws.on('message',data=>{
  if(JSON.parse(data).realtime===true){
    clearTimeout(timeout)
    console.log('Passed: registration and authenticated WebSocket')
    ws.close()
  }
})
