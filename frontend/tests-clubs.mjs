import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('club discovery, points requirement, invitation and board',async t=>{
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
 const {default:Clubs}=await vite.ssrLoadModule('/src/Clubs.tsx')
 const club={id:1,name:'Hội họa',logo:'/art.png',members:3,approval:true,score:450}
 const members=[1,2,3].map(id=>({id,username:'member'+id,seat:id,deputy:id===1?null:id-1}))
 let data={year:2026,beans:[200,150,100,80,50],rewards_sch:[100,70,0,50,50],me:8,sch:99,threshold:100,top:[club],directory:{data:[club],last_page:1},club,members,pending:'invite',posts:{data:[],last_page:1}}
 const actions=[]
 globalThis.fetch=async(url,init)=>{
   if(url.includes('auth/session'))return Response.json({csrf:'token'})
   if(init.method==='POST')actions.push(JSON.parse(init.body))
   return Response.json(data)
 }
 const find=selector=>document.querySelector(selector)
 const render=(key,id)=>act(async()=>root.render(createElement(Clubs,{key,id})))
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 window.HTMLDialogElement.prototype.close=function(){this.open=false}
 await render(1)
 assert.equal(find('.clubRules').open,false)
 assert.equal(find('.clubIntro'),null)
 assert.doesNotMatch(find('.clubRank').textContent,/Sch/)
 await act(()=>find('.clubInfo').click())
 assert.ok(find('.clubRules').open)
 assert.match(find('.clubRules').textContent,/100 Sch/)
 assert.match(find('.clubRules').textContent,/10 điểm CLB/)
 assert.equal(find('.rewardTable'),null)
 await act(()=>find('.closeRules').click())
 await act(()=>find('.openRewards').click())
 assert.ok(find('.clubRules').open)
 assert.equal(find('.clubChampion b').textContent,'2026')
 assert.equal(find('.rewardTable tbody td').textContent,'200')
 assert.equal(find('.clubChampion g').getAttribute('fill'),'url(#'+find('.clubChampion linearGradient').id+')')
 await act(()=>find('.clubRules').click())
 assert.equal(find('.clubRules').open,false)
 assert.ok(find('.clubHeading .clubPrimary').disabled)
 assert.equal(find('.clubRank a').pathname,'/clb/1')
 data.sch=100
 await render(2)
 await act(()=>find('.clubHeading .clubPrimary').click())
 assert.ok(find('input[name=logo]').required)
 await render(3,1)
 assert.deepEqual([...document.querySelectorAll('.clubLeaders a')].map(a=>a.pathname),['/trang-ca-nhan/2','/trang-ca-nhan/1','/trang-ca-nhan/3'])
 assert.equal(find('.clubs textarea'),null)
 await act(async()=>find('.clubJoin button').click())
 assert.equal(actions[0].action,'join')
 data={...data,mine:7}
 await render(7,1)
 assert.ok(find('.clubMeeting'))
 assert.equal(find('.clubJoin').textContent.trim(),'')
 assert.equal(find('.clubJoin button'),null)
 data={...data,me:1,mine:1,gift:true,manage:true,settings:true,queue:[],club:{...club,logo:null}}
 await vite.ssrLoadModule('/src/Editor.tsx')
 await render(4,1)
 assert.equal(find('form.editor'),null)
 assert.equal(find('input[name=invites]'),null)
 await act(async()=>{find('.clubComposer').open=true;find('.clubComposer').dispatchEvent(new window.Event('toggle'))})
 for(let i=0;i<10&&!find('form.editor');i++)await act(async()=>new Promise(r=>setTimeout(r,60)))
 assert.ok(find('form.editor'))
 await act(()=>find('.clubTabs button:nth-child(2)').click())
 assert.equal(find('#clubRows').hidden,true)
 assert.equal(document.querySelectorAll('.clubMemberTools').length,2)
 await act(()=>find('.clubTabs button:last-child').click())
 assert.ok(find('input[name=logo]'))
 assert.equal(find('input[name=amount]'),null)
 assert.ok(find('input[name=invites]'))
 assert.ok(find('.clubUpload strong svg'))
 assert.equal(find('[role=switch]').getAttribute('aria-checked'),'true')
 await act(async()=>find('[role=switch]').click())
 assert.deepEqual(actions.at(-1),{action:'approval',approval:false})
 const {default:ClubAdmin}=await vite.ssrLoadModule('/src/ClubAdmin.tsx')
 await act(async()=>root.render(createElement(ClubAdmin)))
 assert.ok(find('#minSch'))
 assert.equal(document.querySelectorAll('.annualConfig input').length,10)
 assert.equal(find('input[name="rewards_sch[]"]').value,'100')
 await act(()=>find('.clubTools button').click())
 assert.ok(find('input[name=amount]'))
 await act(()=>find('.clubRules button').click())
 await act(()=>find('.clubTools .clubDanger').click())
 assert.ok(find('input[name=confirm]').required)
})
