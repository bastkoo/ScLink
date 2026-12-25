import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('club room displays three avatars, overflow and reader names',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/nhan-tin?club=7',pretendToBeVisual:true})
 const {document}=window
 class Socket {close(){}}
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:Socket})
 for(const key of ['FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent','DOMParser','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])globalThis[key]=window[key]
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})

 const {default:Chat}=await vite.ssrLoadModule('/src/Chat.tsx')
 const peer={id:-8,club_id:7,me:1,username:'Nhóm CLB',full_name:'Sách'}
 const members=[1,2,3,4,5].map(id=>({id,username:'reader'+id,avatar:'/face'+id,chat_read:42}))
 const items=[{id:42,sender_id:1,content:'Xin chào',created_at:'2026-12-10 00:00:00'}]
 globalThis.fetch=async url=>Response.json(url.includes('club-chat/7')?{peer,members,items,more:false}:[peer])
 await act(()=>root.render(createElement(Chat)))
 await act(()=>new Promise(resolve=>setTimeout(resolve,35)))
 assert.equal(document.querySelectorAll('.clubReaders img').length,3)
 assert.equal(document.querySelector('.clubReaders b').textContent,'+1')
 assert.equal(document.querySelector('.clubReaders [role=tooltip]').textContent,'Đã xem (4) · reader2, reader3, reader4, reader5')
 assert.equal(document.querySelector('.chatRoom header a').pathname,'/clb/7')
 assert.ok(document.querySelector('.chatWrite textarea'))
})
