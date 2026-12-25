import test from 'node:test'
import assert from 'node:assert/strict'
import {welcomeScene} from './src/welcomeScene.ts'

test('Vietnam welcome banner transitions',()=>{
  for(const [time,expected] of Object.entries({
    '00:00':'evening','04:59':'evening','05:00':'morning','12:59':'morning',
    '13:00':'afternoon','17:59':'afternoon','18:00':'evening','23:59':'evening',
  })) assert.equal(welcomeScene(new Date('2026-12-25T'+time+':00+07:00')),expected,time)
})
