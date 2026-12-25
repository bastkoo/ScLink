import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {mkdtemp,writeFile,rm,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

test('Render gateway serves SPA and preserves login cookies without leaking routing headers',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'scholink-web-'))

  await mkdir(join(dir,'dist'))
  await writeFile(join(dir,'dist','index.html'),'SchoLink test')
  const api=createServer((req,res)=>{
    res.setHeader('Set-Cookie',['session=demo; HttpOnly','csrf=test'])
    res.setHeader('X-Activity-Key','internal')
    res.end(req.url)
  }).listen(0,'127.0.0.1')
  await once(api,'listening')
  t.after(()=>api.close())
  const portProbe=createServer().listen(0,'127.0.0.1')
  await once(portProbe,'listening')
  const port=portProbe.address().port
  portProbe.close()
  const child=spawn(process.execPath,[fileURLToPath(new URL('gateway.mjs',import.meta.url))],{
    cwd:dir,env:{...process.env,PORT:String(port),SCHOLINK_SERVE_WEB:'true',
      SCHOLINK_API_ORIGIN:'http://127.0.0.1:'+api.address().port,SCHOLINK_REDIS_URL:'redis://127.0.0.1:1'}
  })
  t.after(async()=>{
    if(child.exitCode===null&&child.signalCode===null){
      const closed=once(child,'close')
      child.kill()
      await closed
    }
    await rm(dir,{recursive:true,force:true})
  })
  const origin='http://127.0.0.1:'+port
  for(let n=0;n<50;n++){
    if(await fetch(origin+'/healthz').catch(()=>null))break
    await wait(100)
  }
  assert.equal(await (await fetch(origin+'/nhan-tin')).text(),'SchoLink test')
  const res=await fetch(origin+'/api/v1/auth/session?q=1')
  assert.equal(await res.text(),'/api/v1/auth/session?q=1')
  assert.equal(res.headers.getSetCookie().length,2)
  assert.equal(res.headers.has('x-activity-key'),false)
})
