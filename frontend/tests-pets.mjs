import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('pet wallet, paid adoption, feeding and visibility',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/',pretendToBeVisual:true})
 const {document}=window
 class Socket {close(){}}
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:Socket})
 for(const key of ['FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent','DOMParser','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])globalThis[key]=window[key]
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 window.HTMLDialogElement.prototype.close=function(){this.open=false}
 window.confirm=()=>true
 const {default:Home}=await vite.ssrLoadModule('/src/Home.tsx')
 await vite.ssrLoadModule('/src/Portal.tsx')
 await vite.ssrLoadModule('/src/HomeBoard.tsx')
 const pet={id:1,name:'Mèo',species:'cat',level_two:200,level_three:500}
 const dog={...pet,id:2,species:'dog',name:'Chó'}
 let data={owned:[],sch:999,unlock:1000,beans:10000,pet:null,choices:[pet,dog]}
 globalThis.fetch=async(url,init)=>{
   if(url.includes('/auth/session'))return Response.json({user:{username:'test',sch:1000},csrf:'token'})
   if(url.endsWith('home-board'))return Response.json({items:[],rankings:{year:2026,month:12,tags:[],monthly:[],overall:[]}})
   if(url.endsWith('me/pet')){
     if(init.method==='POST'){
       const body=JSON.parse(init.body)
       if(body.action==='adopt'){
         const item={...data.choices.find(p=>p.id===body.pet_id),visible:true,level:1,fed:0}
         data={...data,sch:data.sch-1000,choices:data.choices.filter(p=>p.id!==item.id),owned:[...data.owned,item],pet:data.pet??item}
       }
       if(body.action==='select')data.pet=data.owned.find(p=>p.id===body.pet_id)
       if(body.action==='feed'){
         assert.equal(body.amount,200)
         data={...data,beans:9800,pet:{...data.pet,level:2,fed:200}}
       }
       if(body.action==='visibility')data.pet.visible=body.visible
     }
     return Response.json(data)
   }
   return Response.json({unread:0,notifications:[],tasks:[],contests:[],announcements:[]})
 }
 const one=s=>document.querySelector(s)
 const click=s=>act(async()=>one(s).click())
 await act(async()=>root.render(createElement(Home)))
 for(let i=0;i<12&&!one('.goBoard');i++)await act(async()=>new Promise(r=>setTimeout(r,60)))
 assert.equal(one('.beanBalance'),null)
 await click('.accountTrigger')
 assert.equal(one('.openPet').pathname,'/thu-cung')
 const {default:ProfilePage}=await vite.ssrLoadModule('/src/ProfilePage.tsx')
 const renderPet=async()=>{
   await act(async()=>root.render(createElement(ProfilePage,{path:'/thu-cung',key:data.sch})))
   for(let i=0;i<12&&!one('.adoptGrid button');i++)await act(async()=>new Promise(r=>setTimeout(r,60)))
 }
 await renderPet()
 assert.ok(one('.adoptGrid button').disabled)
 data.sch=3000
 await renderPet()
 assert.match(one('.beanPill').textContent,/10.000/)
 await click('.adoptGrid button')
 await click('.petPage .primary')
 assert.ok(one('.petStage'))
 assert.equal(data.sch,2000)
 await click('.petPage form button[type=button]')
 await click('.petPage form .primary')
 assert.equal(one('.petPage progress').max,500)
 assert.match(one('.beanPill').textContent,/9.800/)
 await click('.petVisibility')
 assert.equal(data.pet.visible,false)
 assert.equal(one('.petUnlock'),null)
 await click('.petSwitch button:last-child')
 assert.equal(one('.petStage'),null)
 assert.equal(one('.ownedPets'),null)
 await click('.petSwitch button:first-child')
 assert.ok(one('.petStage'))
 await click('.petSwitch button:last-child')
 await click('.adoptGrid:not(.ownedPets) button')
 await click('.petPage > .primary')
 assert.equal(data.sch,1000)
 await click('.ownedPets button:last-child')
 assert.equal(data.pet.id,2)
 await click('.petSwitch button:last-child')
 assert.match(one('.petPage').textContent,/đã sở hữu/)
})
