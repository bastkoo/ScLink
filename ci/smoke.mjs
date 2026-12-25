import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

assert.equal(process.env.COMPOSE_PROJECT_NAME,'scholink-ci','CI stack only')
const compose=(...args)=>execFileSync('docker',['compose',...args],{encoding:'utf8',timeout:60000})
const url='http://127.0.0.1:'+(process.env.STACK_PORT||8180)
async function check(path){
  for(let retry=0;retry<30;retry++){
    const r=await fetch(url+path,{signal:AbortSignal.timeout(4000)}).catch(()=>null)
    if(r?.ok)return r
    await wait(1000)
  }
  throw Error('Unavailable: '+path)
}
assert.deepEqual(await (await check('/api/v1/health')).json(),{database:'ok'})
assert.match(await (await check('/nhan-tin')).text(),/id="root"/)
assert.match((await check('/brand/scholink-blue-orange.png')).headers.get('content-type'),/image\/png/)
const session=await check('/api/v1/auth/session')
assert.equal(session.headers.has('x-activity-key'),false)
assert.equal((await session.json()).user,null)
assert.equal((await fetch(url+'/api/v1/me/inbox')).status,401)
for(const service of ['redis','jobs'])assert.equal(compose('exec','-T',service,'redis-cli','ping').trim(),'PONG')
const php=(...args)=>compose('exec','-T','-u','www-data','api','php',...args)
php('artisan','db:seed','--force')
execFileSync('docker',['compose','exec','-T','live','node','--input-type=module'],{
  input:readFileSync(new URL('./socket.mjs',import.meta.url)),stdio:['pipe','inherit','inherit'],timeout:20000
})
const job=php('-r',String.raw`
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
app('events')->listen(\Illuminate\Queue\Events\JobQueued::class, fn ($event) => print($event->id));
app('queue')->connection('redis')->push(new App\Jobs\WarmCommunity(), '', 'scholink-warm');
`).trim()
assert.match(job,/^[a-zA-Z0-9-]+$/)
for(let n=0;n<20;n++){
  const log=compose('logs','--no-color','worker')
  if(log.split('\n').some(line=>line.includes(job)&&line.includes('DONE'))){
    assert.match(compose('ps','--services','--status','running'),/scheduler/)
    console.log('Passed: SPA, API, sessions, Redis, queue and scheduler')
    process.exit(0)
  }
  await wait(1000)
}
throw Error('Worker did not complete the job')
