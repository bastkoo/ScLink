import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('chat block controls and anonymous waiting room',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/nhan-tin?to=3',pretendToBeVisual:true})
 const {document}=window
 let ws
 class Socket {
   static OPEN=1
   readyState=1
   sent=[]
   constructor(){ws=this}
   send(data){this.sent.push(JSON.parse(data))}
   close(){this.readyState=3}
   emit(data){this.onmessage({data:JSON.stringify(data)})}
 }
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:Socket})
 for(const key of ['history','FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent','MutationObserver','getComputedStyle','DOMParser','requestAnimationFrame','cancelAnimationFrame'])globalThis[key]=window[key]
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 let blocked=false
 window.confirm=()=>true
 globalThis.fetch=async(url,init)=>{
   if(url.endsWith('auth/session'))return Response.json({csrf:'token'})
   if(url.endsWith('/block')){
     blocked=init.method==='PUT'
     return Response.json({blocked})
   }
   if(url.endsWith('/chats/3'))return Response.json({peer:{id:3,username:'Test',blocked,restricted:blocked},items:[],more:false})
   return Response.json([])
 }
 const {default:Chat}=await vite.ssrLoadModule('/src/Chat.tsx')
 const one=s=>document.querySelector(s)
 const click=s=>act(async()=>one(s).click())
 await act(async()=>root.render(createElement(Chat)))
 await click('.blockPeer')
 assert.ok(blocked)
 assert.ok(one('.blockedNotice'))
 assert.equal(one('.chatWrite'),null)
 await click('.blockPeer')
 assert.ok(one('.chatWrite'))
 await click('.randomTab')
 await click('.startRandom')
 await act(async()=>ws.onopen())
 assert.equal(ws.sent[0].csrf,'token')
 assert.ok(one('.searchPulse'))
 await act(()=>ws.emit({state:'paired',turn:1}))
 assert.equal(one('.randomActions button').getAttribute('aria-pressed'),'false')
 await act(()=>ws.emit({text:'Hello'}))
 assert.equal(one('.balloon').textContent,'Hello')
 await click('.randomActions button:last-child')
 assert.equal(ws.sent.at(-1).action,'skip')
 assert.equal(one('.balloon'),null)
 await act(()=>ws.emit({state:'paired',turn:2}))
 await click('.blockPeer')
 assert.equal(ws.readyState,3)
 assert.ok(one('.startRandom'))
})
