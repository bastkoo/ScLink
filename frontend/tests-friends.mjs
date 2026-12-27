import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('friend requests, list, messages and removal',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/tai-khoan',pretendToBeVisual:true})
 const {document}=window
 class Socket {close(){}}
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:Socket})
 for(const key of ['FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent','DOMParser','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])globalThis[key]=window[key]
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 const {default:Friends}=await vite.ssrLoadModule('/src/Friends.tsx')
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 window.confirm=()=>true
 const actions=[]
 globalThis.fetch=async(url,init)=>{
   if(url.includes('/auth/session'))return Response.json({csrf:'token'})
   if(init.method==='POST'){
     actions.push(JSON.parse(init.body).action)
     return Response.json({ok:true})
   }
   return Response.json({me:1,pages:1,data:[{id:2,full_name:'Nguyễn An',username:'an'}]})
 }
 const one=s=>document.querySelector(s)
 async function click(s){
   await act(async()=>one(s).click())
   await act(async()=>new Promise(resolve=>setTimeout(resolve,20)))
 }
 const render=(own,state)=>act(async()=>root.render(createElement(Friends,{key:String(own),signedIn:true,own,info:{owner:own?1:2,total:1,incoming:1,state}})))
 await render(false,'none')
 assert.equal(one('.peerActions .profileChat').search,'?to=2')
 await click('.peerActions .friendBlue')
 await render(false,'friends')
 assert.equal(one('.peerActions .unfriend'),null)
 assert.ok(one('.peerActions .profileChat'))
 await render(true,'none')
 assert.match(one('.friendActions button').textContent,/1 bạn bè/)
 await click('.friendActions button:last-child')
 await click('.friendItem .friendBlue')
 await click('.friendsTabs button')
 assert.equal(one('.friendItem a').pathname,'/trang-ca-nhan/2')
 assert.equal(one('.friendItem div a').search,'?to=2')
 await click('.friendItem .unfriend')
 assert.deepEqual(actions,['request','accept','remove'])
})
