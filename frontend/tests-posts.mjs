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
 const {message}=await vite.ssrLoadModule('/src/feedApi.ts')
 assert.equal(message(new Error('HTTP 500 private details')),'Lỗi trong quá trình thực hiện, vui lòng thử lại sau!')
 const {pack,editableDocument,unpack}=await vite.ssrLoadModule('/src/content.ts')
 const rich='SL1:'+JSON.stringify([['t','abc',7],['m','x^2'],['t','\n',0],['t','def',0]])
 assert.deepEqual(unpack(pack(editableDocument(rich)).content),unpack(rich))
 const post={id:12,author:'Test',role_label:'Manager',club:{id:5,logo:'/club.png',name:'CLB'},created_at:new Date().toISOString(),content:'Test content',type:'chat',images:['/photo'],likes:0,comments:0,preview:[],roots:0}
 const one=s=>document.querySelector(s)
 const render=can_manage=>act(()=>root.render(createElement(Thread,{post:{...post,can_manage}})))
 window.HTMLDialogElement.prototype.close=function(){this.open=false}
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 const comment={...post,id:14,replies:0,participant:'member',can_manage:true}
 await act(()=>root.render(createElement(Thread,{key:'reports',post:{...post,comments:1,roots:1,preview:[comment]}})))
 const calls=[]
 globalThis.fetch=async(url,init)=>{
   if(url.endsWith('auth/session'))return Response.json({csrf:'token'})
   calls.push(JSON.parse(init.body))
   return Response.json({ok:true})
 }
 let prompts=0
 window.addEventListener('scholink-login',()=>prompts++)
 await act(()=>one('.actions button[aria-expanded]').click())
 await act(()=>one('.commentTools button[aria-expanded]').click())
 assert.equal(prompts,2)
 assert.equal(one('.commentBox'),null)
 assert.equal(document.querySelectorAll('.comment .postTools button').length,3)
 await act(()=>one('.comment .postTools button:nth-child(2)').click())
 one('.reportDialog textarea').value='Spam'
 await act(async()=>one('.reportDialog form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})))
 assert.deepEqual(calls[0],{post_id:12,comment_id:14,reason:'Spam'})
 assert.match(one('#actionFeedback').textContent,/Đã gửi báo cáo/)
 assert.equal(one('.reportDialog'),null)
 const {successToast,errorToast}=await vite.ssrLoadModule('/src/feedback.ts')
 const timers=[]
 const original=window.setTimeout
 window.setTimeout=(fn,ms)=>{timers.push({fn,ms});return timers.length}
 try{
   successToast('Thành công')
   assert.equal(one('#actionFeedback').getAttribute('role'),'status')
   errorToast('Thất bại')
   assert.equal(document.querySelectorAll('#actionFeedback').length,1)
   assert.deepEqual(timers.map(t=>t.ms),[3000,3000])
   timers[0].fn()
   assert.equal(one('#actionFeedback').getAttribute('role'),'alert')
   timers[1].fn()
   assert.equal(one('#actionFeedback'),null)
 }finally{window.setTimeout=original}
 await render(false)
 assert.equal(document.querySelector('.clubPin').pathname,'/clb/5')
 assert.equal(document.querySelector('.roleLabel')?.textContent,'Manager')
 assert.equal(document.querySelector('.badge.b2'),null)
 assert.equal(one('.postTools button').textContent,'Báo cáo')
 assert.equal(document.querySelectorAll('.postTools button').length,1)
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
 globalThis.fetch=async()=>Response.json([
   {grade:9,name:'Lớp 9',subjects:[{code:'natural_science',name:'Khoa học tự nhiên'}]},
   {grade:10,name:'Lớp 10',subjects:[{code:'physics',name:'Vật lí'}]}
 ])
 const {default:Editor}=await vite.ssrLoadModule('/src/Editor.tsx')
 let submitted
 let prompted=false
 window.addEventListener('scholink-login',()=>{prompted=true},{once:true})
 await act(async()=>root.render(createElement(Editor,{key:'guest',page:2,loginRequired:true,onSend:async body=>{submitted=body}})))
 await act(async()=>one('.editor .primary').click())
 assert.ok(prompted)
 assert.equal(submitted,undefined)
 await act(async()=>root.render(createElement(Editor,{page:1,initial:{...post,grade:9,subject_code:'natural_science'},onSend:async body=>{submitted=body}})))
 const grade=one('select[name=grade]')
 const subject=one('select[name=subject_code]')
 assert.equal(subject.value,'natural_science')
 await act(async()=>{grade.value='10';grade.dispatchEvent(new Event('change',{bubbles:true}))})
 assert.equal(subject.value,'')
 assert.equal(one('option[value=natural_science]'),null)
 assert.ok(one('.editor .primary').disabled)
 await act(async()=>{subject.value='physics';subject.dispatchEvent(new Event('change',{bubbles:true}))})
 await act(async()=>one('form.editor').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})))
 assert.equal(submitted.get('grade'),'10')
 assert.equal(submitted.get('subject_code'),'physics')
})
