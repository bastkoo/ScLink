import {Redis} from 'ioredis'
import type {WebSocket} from 'ws'

export function liveRedis(sockets:Map<WebSocket,number>){
  const prefix=process.env.SCHOLINK_REDIS_PREFIX??'scholink:local:'
  const channel=prefix+'events'
  const options={host:process.env.SCHOLINK_REDIS_HOST??'127.0.0.1',
    port:Number(process.env.SCHOLINK_REDIS_PORT??6381),db:1,
    password:process.env.SCHOLINK_REDIS_PASSWORD||undefined,
    maxRetriesPerRequest:0,enableOfflineQueue:false,connectTimeout:1000,
    retryStrategy:(n:number)=>Math.min(15000,1000*n)}
  const url=process.env.SCHOLINK_REDIS_URL
  const redis=url?new Redis(url,{
    maxRetriesPerRequest:0,enableOfflineQueue:false,connectTimeout:5000,
    retryStrategy:options.retryStrategy,
  }):new Redis(options)
  const sub=redis.duplicate()
  let ready=false
  function presence(ids:Iterable<number>){
    if(redis.status!=='ready')return
    const pipeline=redis.pipeline()
    for(const id of new Set(ids))pipeline.set(prefix+'presence:'+id,'1','EX',55)
    if(pipeline.length)void pipeline.exec().catch(()=>{})
  }
  function status(value:boolean){
    if(value===ready)return
    ready=value
    for(const ws of sockets.keys())if(ws.readyState===1)ws.send(JSON.stringify({realtime:ready}))
  }
  redis.on('error',()=>{})
  redis.on('ready',()=>presence(sockets.values()))
  sub.on('error',()=>status(false))
  sub.on('close',()=>status(false))
  sub.on('ready',()=>{void sub.subscribe(channel).then(()=>status(true)).catch(()=>status(false))})
  sub.on('message',(name,payload)=>{
    if(name!==channel)return
    try{
      const {arena,users}=JSON.parse(payload)
      if(!Number.isSafeInteger(arena)||!Array.isArray(users))return
      const participants=new Set(users)
      for(const [ws,id] of sockets){
        if(participants.has(id)&&ws.readyState===1)ws.send(JSON.stringify({arena}))
      }
    }catch{/* Ignore malformed hints. */}
  })
  return {
    join(ws:WebSocket,id:number){
      presence([id])
      ws.send(JSON.stringify({realtime:ready}))
    },
    heartbeat(){presence(sockets.values())},
    close(){redis.disconnect();sub.disconnect()}
  }
}
