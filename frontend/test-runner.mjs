import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const files = readdirSync('.').filter(file => /^tests-.*\.mjs$/.test(file))
const relay = ['tests-wolf.mjs','tests-wolf-voice.mjs','tests-chat.mjs','tests-random.mjs','tests-gateway.mjs']
for (const suite of [relay, ['--test-force-exit', ...files.filter(file=>!relay.includes(file))]]) {
  const result = spawnSync(process.execPath, ['--test','--test-concurrency=1',...suite], {stdio:'inherit'})
  if (result.status !== 0) process.exit(result.status ?? 1)
}
