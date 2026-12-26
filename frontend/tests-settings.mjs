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
   if(url.endsWith('/auth/devices'))return Response.json({devices:[{id:'one',label:'Chrome',current:true,seen:'2026-12-25T00:00:00Z',expires:'2027-01-01T00:00:00Z'}]})
   if(url.includes('/auth/session'))return Response.json({user,csrf:'token'})
   if(url.endsWith('/me'))return Response.json({...user,profile:{full_name:'Lan'},role_label:'CTV',club:{id:5,name:'CLB',logo:'/club.png'},title:'TestTitle',sch:3100,hearts:120,questions:12,answers:30,streak:5,longest:7,cups:[{id:1,gift:true,trophy:10,season:'1',title:'Cúp Hoàng gia'}],badges:[{id:3,competition_id:12,medal:'gold',image:'/gold.png',competition_title:'Năm mới'},{id:4,competition_id:13,medal:'silver',image:'/silver.png',competition_title:'Mùa hè'}],activity:{}})
   if(url.includes('posts?stream'))return Response.json({items:[],more:false})
   if(url.includes('me?edit'))return Response.json({...user,email:'abc@example.org',birthday_locked_until:'2027-02-28',profile:{full_name:'Lan',birthday:'2007-03-02',avatar:'/photo.png'},classes:[],schools:[]})
   return Response.json({unread:0,notifications:[]})
 }
 await act(async()=>root.render(createElement(ProfilePage,{path:'/tai-khoan'})))
 for(let i=0;i<10&&!one('.accountTrigger');i++)await act(async()=>new Promise(resolve=>setTimeout(resolve,60)))
 await act(async()=>one('.accountTrigger').click())
 const links=[...document.querySelectorAll('.toolbar a')].map(a=>a.getAttribute('href')).filter(h=>['/quan-ly','/trang-ca-nhan','/tai-khoan'].includes(h))
 assert.deepEqual(links,['/trang-ca-nhan','/tai-khoan','/quan-ly'])
 assert.equal(document.querySelectorAll('.settingsPanel').length,4)
 assert.equal(one('.deviceRow span').textContent,'Thiết bị này')
 assert.equal(one('.deviceAll').type,'button')
 assert.equal(document.querySelectorAll('.pickPhoto svg').length,2)
 assert.equal(one('.photoPreview.avatar img').getAttribute('src'),'/photo.png')
 assert.equal(one('input[name=full_name]').value,'Lan')
 assert.equal(one('.settingsLogin input[autocomplete=username]').readOnly,true)
 assert.equal(one('input[name=birthday]').disabled,true)
 assert.deepEqual([...one('select[name=gender]').options].map(option=>option.value),['','Nam','Nữ'])
 assert.match(one('.settingsPersonal').textContent,/28\/02\/2027/)
 assert.equal(one('.profileCat'),null)
 assert.equal(one('.settingsLogin input[name=email]').value,'abc@example.org')
 await act(async()=>root.render(createElement(ProfilePage,{path:'/trang-ca-nhan'})))
 for(let i=0;i<10&&!one('.profileStats');i++)await act(async()=>new Promise(resolve=>setTimeout(resolve,60)))
 assert.equal(one('.cupShelf .cupArt b').textContent,'S1')
 assert.ok(!one('.cupShelf').textContent.includes('Hoàng gia'))
 assert.equal(one('.showcase h2').textContent,'Tủ huy hiệu')
 assert.equal(one('.profileClub').pathname,'/clb/5')
 assert.equal(one('.profileName .roleLabel').textContent,'CTV')
 assert.equal(one('.personalCard .sch dd').textContent,'3.100')
 assert.equal(one('.personalCard .hearts dd').textContent,'120')
 assert.equal(one('.profileStats .questions dd').textContent,'12')
 assert.equal(one('.profileStats .answers dd').textContent,'30')
 assert.equal(one('.showcase a').pathname,'/cuoc-thi/12')
 assert.equal(one('.showcase a').getAttribute('aria-label'),'Huy chương Vàng - Năm mới')
 await act(()=>one('.medalNext').click())
 assert.equal(one('.showcase a').getAttribute('href'),'/cuoc-thi/13')
 await act(()=>one('.medalPrev').click())
 assert.equal(one('.showcase a').getAttribute('href'),'/cuoc-thi/12')
 assert.equal(one('.showcase img').getAttribute('src'),'/gold.png')
 assert.ok(!one('.memberPage').textContent.includes('TestTitle'))
})
