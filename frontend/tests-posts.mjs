import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('post controls, rich content, save and delete',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/',pretendToBeVisual:true})
 const {document}=window
 class Socket {close(){}}
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:Socket})
 for(const key of ['FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent','MutationObserver','getComputedStyle','DOMParser','requestAnimationFrame','cancelAnimationFrame'])globalThis[key]=window[key]
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 const {Thread}=await vite.ssrLoadModule('/src/Feed.tsx')
 const {pack,editableDocument,unpack}=await vite.ssrLoadModule('/src/content.ts')
 const rich='SL1:'+JSON.stringify([['t','abc',7],['m','x^2'],['t','\n',0],['t','def',0]])
 assert.deepEqual(unpack(pack(editableDocument(rich)).content),unpack(rich))
 const post={id:12,author:'Test',created_at:new Date().toISOString(),content:'Test content',type:'chat',images:['/photo'],likes:0,comments:0,preview:[],roots:0}
 const one=s=>document.querySelector(s)
 const render=can_manage=>act(()=>root.render(createElement(Thread,{post:{...post,can_manage}})))
 await render(false)
 assert.equal(one('.postTools'),null)
 await render(true)
 const sent=[]
 globalThis.fetch=async(url,init)=>{
   if(url.endsWith('auth/session'))return Response.json({csrf:'token'})
   sent.push(init)
   return Response.json({...post,content:'Saved',can_manage:true})
 }
 await vite.ssrLoadModule('/src/Editor.tsx')
 await act(async()=>one('.postTools button').click())
 for(let i=0;i<8&&!one('.ProseMirror');i++)await act(async()=>new Promise(resolve=>setTimeout(resolve,60)))
 assert.equal(one('.ProseMirror').textContent,'Test content')
 assert.equal(one('.draftPhotos img').getAttribute('src'),'/photo')
 await act(async()=>one('.postEdit form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})))
 assert.equal(sent[0].body.get('_method'),'PATCH')
 assert.match(one('.questionLink').textContent,/Saved/)
 window.confirm=()=>true
 await act(async()=>one('.postTools button:last-child').click())
 assert.equal(sent[1].method,'DELETE')
 assert.equal(one('.thread'),null)
})
