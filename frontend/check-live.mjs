import { liveRedis } from './liveRedis.ts'
import { execFileSync } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'

const id = 1500000000 + Math.floor(Math.random()*400000000)
const received = [[],[]]
const sockets = new Map(received.map((list,i)=>[
  {readyState:1, send(raw){list.push(JSON.parse(raw))}},id+i
]))
const bridge = liveRedis(sockets)
try {
  for(let i=0;i<50&&!received[0].some(x=>x.realtime);i++)await wait(100)
  assert.ok(received[0].some(x=>x.realtime))
  bridge.heartbeat()
  await wait(150)
  execFileSync('php',['tests/realtime-smoke.php',String(id)],{cwd:'../backend',stdio:'inherit'})
  await wait(350)
  assert.deepEqual(received[0].filter(x=>x.arena),[{arena:id}])
  assert.deepEqual(received[1].filter(x=>x.arena),[])
  console.log('OK: targeted updates after commit only')
} finally { bridge.close() }
