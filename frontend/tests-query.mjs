import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('reuse reads on navigation, refresh after mutations and isolate sessions',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/',pretendToBeVisual:true})
 Object.assign(globalThis,{window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:class{close(){}}})
 for(const key of ['history','Element','FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent','DOMParser','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])globalThis[key]=window[key]
 window.scrollTo=()=>{}
 window.HTMLElement.prototype.scrollIntoView=()=>{}
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 const {default:App}=await vite.ssrLoadModule('/src/App.tsx')
 const {client,cachedRead,written}=await vite.ssrLoadModule('/src/queries.ts')
 t.after(async()=>{await act(()=>root.unmount());client.clear();window.close()})
 let count=0
 const load=async()=>++count
 assert.deepEqual(await Promise.all([cachedRead('clubs','clubs',30000,load),cachedRead('clubs','clubs',30000,load)]),[1,1])
 written('clubs/1')
 assert.equal(await cachedRead('clubs','clubs',30000,load),2)
 const calls={}
 let visitor='one'
 globalThis.fetch=async url=>{
   const path=url.slice('/api/v1/'.length)
   calls[path]=(calls[path]||0)+1
   if(path==='auth/session')return Response.json({csrf:'fixture',user:null})
   if(path==='announcements/active')return Response.json([])
   if(path==='community')return Response.json({serverTime:Date.now(),counts:{all:0},page:1,phase:'all',tasks:[],contests:[],announcements:[]})
   const ranks={year:2026,month:12,tags:[],monthly:[],overall:[]}
   if(path.startsWith('hashtags'))return Response.json({rankings:ranks,rank:[],year:2026})
   if(path==='home-board')return Response.json({items:[],rankings:ranks})
   if(path.startsWith('posts?'))return Response.json({items:[{type:'chat',id:path.includes('cursor=')?4:5,author:visitor,content:'Demo',images:[],preview:[],created_at:'2026-01-01',likes:0,comments:0}],more:!path.includes('cursor='),cursor:'next'})
   return Response.json({})
 }
 const wait=async selector=>{
   for(let i=0;i<60;i++){
     await act(async()=>new Promise(r=>setTimeout(r,35)))
     if(document.querySelector(selector))return
   }
   assert.fail('Missing '+selector)
 }
 const click=selector=>act(async()=>document.querySelector(selector).click())
 await act(async()=>root.render(createElement(App)))
 await wait('.goBoard')
 await click('.goBoard')
 await wait('.thread')
 assert.equal(location.pathname,'/bang-tin')
 assert.match(document.querySelector('.by').textContent,/one/)
 await click('.more')
 await wait('.thread + .thread')
 assert.equal(document.querySelectorAll('.thread').length,2)
 await click('.questionLink')
 await wait('.questionPage .thread')
 await act(async()=>window.history.back())
 await wait('.communityLayout .thread')
 assert.equal(calls['posts?board=1&type=chat'],1)
 assert.equal(calls['posts?board=1&type=chat&cursor=next'],1)
 assert.equal(document.querySelectorAll('.thread').length,2)
 assert.equal(calls.community,1)
 assert.equal(calls['announcements/active'],1)
 visitor='two'
 await act(async()=>window.dispatchEvent(new Event('account-change')))
 await wait('.communityLayout .thread')
 assert.match(document.querySelector('.by').textContent,/two/)
 assert.equal(calls['posts?board=1&type=chat'],2)
 assert.equal(document.querySelectorAll('.thread').length,1)
 await click('.heading button')
 await wait('.thread')
 assert.equal(calls['posts?board=1&type=chat'],3)
})
