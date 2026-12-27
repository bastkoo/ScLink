import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('chat block controls and named waiting room',async t=>{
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
 let heartbeat=false
 let blocked=false,game
 window.confirm=()=>true
 globalThis.fetch=async(url,init)=>{
   if(url.endsWith('auth/session'))return Response.json({csrf:'token'})
   if(url.endsWith('/messages/to/3')){
     game=JSON.parse(init.body).game
     return Response.json({game_id:7,sent:true})
   }
   if(url.endsWith('/block')){
     blocked=init.method==='PUT'
     return Response.json({blocked})
   }
   if(url.includes('/me/presence?ids=3')){
     heartbeat=init.headers['X-Presence-Heartbeat']==='1'
     return Response.json(blocked?[]:[3])
   }
   if(url.endsWith('/chats/3'))return Response.json({peer:{id:3,username:'Test',blocked,restricted:blocked},items:game?[{id:1,game_id:7,kind:game,game_status:'waiting',created_at:new Date().toISOString(),sender_id:1,content:'Cờ vua'}]:[],more:false})
   return Response.json([])
 }
 const {default:Chat}=await vite.ssrLoadModule('/src/Chat.tsx')
 const one=s=>document.querySelector(s)
 const click=s=>act(async()=>one(s).click())
 await act(async()=>root.render(createElement(Chat)))
 const {connectChat}=await vite.ssrLoadModule('/src/live.ts')
 const disconnect=connectChat()
 ws.readyState=3
 // Wait for the actual presence response and React render on busy CI runners.
 const deadline=Date.now()+3000
 while(!one('.chatRoom header .activeDot')&&Date.now()<deadline){
   await act(async()=>new Promise(resolve=>setTimeout(resolve,25)))
 }
 assert.equal(heartbeat,true)
 assert.ok(one('.chatRoom header .activeDot'),'Presence must work while the socket is closed')
 ws.readyState=1
 assert.equal(one('.chatRoom header .activeLabel').textContent,'Đang hoạt động')
 await click('[aria-label="Mời bạn chơi game"]')
 await click('.chatTray.games button')
 assert.equal(game,'chess')
 assert.equal(one('.matchInvite').pathname,'/giai-tri/7')
 assert.equal(one('.peerMenu').open,false)
 await click('.peerMenu summary')
 assert.ok(one('.peerMenu').open)
 await click('.blockPeer')
 assert.ok(!one('.peerMenu').open)
 assert.ok(blocked)
 assert.equal(one('.chatRoom header .activeDot'),null)
 disconnect();ws=undefined
 assert.ok(one('.blockedNotice'))
 assert.equal(one('.chatWrite'),null)
 await click('.peerMenu summary')
 await click('.blockPeer')
 assert.ok(one('.chatWrite'))
 await click('.randomTab')
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 window.HTMLDialogElement.prototype.close=function(){this.open=false}
 await click('.startRandom')
 assert.ok(one('.identityChoice').open)
 assert.equal(ws,undefined)
 await click('.closeChoice')
 assert.equal(ws,undefined)
 await click('.startRandom')
 await click('.anonymousChoice')
 await act(async()=>ws.onopen())
 assert.equal(ws.sent[0].csrf,'token')
 assert.equal(ws.sent[0].named,false)
 assert.ok(one('.searchPulse'))
 await act(()=>ws.emit({state:'paired',turn:1,username:'Mai'}))
 assert.equal(one('.randomRoom header b').textContent,'@Mai')
 assert.equal(one('.randomActions button').getAttribute('aria-pressed'),'false')
 await act(()=>ws.emit({text:'Hello'}))
 assert.equal(one('.balloon').textContent,'Hello')
 await click('.randomActions button:last-child')
 assert.equal(ws.sent.at(-1).action,'skip')
 assert.equal(one('.balloon'),null)
 assert.ok(!one('.randomRoom').textContent.includes('Mai'))
 await act(()=>ws.emit({state:'paired',turn:2,username:null}))
 assert.equal(one('.randomRoom header b').textContent,'Ẩn danh')
 await act(()=>ws.emit({text:'Second message'}))
 await click('.blockPeer')
 assert.equal(ws.readyState,3)
 assert.equal(one('.balloon'),null)
 assert.ok(!one('.randomRoom').textContent.includes('@An'))
 assert.ok(one('.startRandom'))
 await click('.startRandom')
 await click('.namedChoice')
 await act(async()=>ws.onopen())
 assert.equal(ws.sent[0].named,true)
})
