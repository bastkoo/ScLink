import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('account menu order and profile photo controls',async t=>{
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
 const {default:ProfilePage}=await vite.ssrLoadModule('/src/ProfilePage.tsx')
 const one=s=>document.querySelector(s)
 const user={username:'student',rights:['users.lock']}
 globalThis.fetch=async url=>{
   if(url.includes('/auth/session'))return Response.json({user,csrf:'token'})
   if(url.includes('me?edit'))return Response.json({...user,email:'abc@example.org',profile:{full_name:'Lan',avatar:'/photo.png'},classes:[],schools:[]})
   return Response.json({unread:0,notifications:[]})
 }
 await act(async()=>root.render(createElement(ProfilePage,{path:'/tai-khoan'})))
 for(let i=0;i<10&&!one('.accountTrigger');i++)await act(async()=>new Promise(resolve=>setTimeout(resolve,60)))
 await act(async()=>one('.accountTrigger').click())
 const links=[...document.querySelectorAll('.toolbar a')].map(a=>a.getAttribute('href')).filter(h=>['/quan-ly','/trang-ca-nhan','/tai-khoan'].includes(h))
 assert.deepEqual(links,['/trang-ca-nhan','/tai-khoan','/quan-ly'])
 assert.equal(document.querySelectorAll('.settingsPanel').length,3)
 assert.equal(document.querySelectorAll('.pickPhoto svg').length,2)
 assert.equal(one('.photoPreview.avatar img').getAttribute('src'),'/photo.png')
 assert.equal(one('input[name=full_name]').value,'Lan')
 assert.equal(one('.profileCat'),null)
 assert.equal(one('.settingsLogin input[name=email]').value,'abc@example.org')
})
