import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('admin tabs, forms and staged publishing',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/quan-ly'})
 const {window}=dom
 const {document}=window
 class Socket {close(){}}
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:Socket})
 for(const key of ['FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent'])globalThis[key]=window[key]
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());dom.window.close()})
 const {default:Admin}=await vite.ssrLoadModule('/src/Admin.tsx')
 const rights=['appearance.manage','users.lock','roles.manage','announcements.publish','competition.create','competition.manage','missions.manage','confessions.publish']
 const data={next_cup_season:7,self:1,root:true,rights,totals:{active:1},accounts:{total:1,current_page:1,last_page:1,data:[{id:2,username:'Test',user_roles:[],status:'active'}]},roles:[],permissions:[],missions:[],reviews:[1,2].map(id=>({id,images:[],content:'Post '+id})),competitions:[]}
 let settingsReads=0
 const sent=[]
 globalThis.fetch=async (url,{method,body})=>{
   const path=url.split('/api/v1/')[1]
   if(path.startsWith('admin/announcements?page=')){
     const id=path.endsWith('2')?1:11
     return Response.json({data:[{id,title:'Tin '+id,content:'Test',created_at:'2026-12-24 00:00:00'}],total:11,last_page:2})
   }
   if(method==='POST'){
     if(path==='admin/effect')data.effect=JSON.parse(body).effect
     sent.push([path,typeof body==='string'?JSON.parse(body):Object.fromEntries(body)])
     if(path==='admin/competitions')data.competitions=[{id:1,title:'Test',status:'draft',start_at:'2027-01-01 01:00:00',end_at:'2027-01-02 01:00:00',question_count:0}]
     return Response.json({ok:true})
   }
   if(path==='admin/competitions/1')settingsReads++
   return Response.json(path.startsWith('auth/session')?{user:{username:'TestAdmin',rights},csrf:'token'}:path==='admin'?data:path==='admin/competitions/1'?{contest:data.competitions[0],questions:sent.some(([path])=>path==='admin/competitions/1/questions')?[{id:1,question_type:'text',time_seconds:20,points:1,question_text:'Question',options:[],answers:[]}]:[],medals:{}}:{unread:0,notifications:[]})
 }
 const wait=()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,35))})
 const one=selector=>{const el=document.querySelector(selector);assert.ok(el,selector);return el}
 const click=async el=>{await act(async()=>el.click());await wait()}
 const tab=i=>click(one('.manageGrid nav button:nth-child('+i+')'))
 const submit=async (form,path)=>{
   await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})))
   await wait()
   assert.equal(sent.at(-1)?.[0],'admin/'+path)
 }
 await act(()=>root.render(createElement(Admin)))
 await wait();await wait()
 assert.equal(document.querySelectorAll('.accountCounts button').length,4)
 await click(one('.accountEntry button'))
 await submit(one('.accountEdit'),'accounts/2')
 await tab(2)
 one('input[name=name]').value='news'
 await submit(one('.manageGrid form'),'roles')
 await tab(3)
 one('input[name=title]').value='News'
 one('textarea').value='Test'
 await submit(one('.manageGrid form'),'announcements')
 await click(one('.noticeArchive [aria-label="Trang 2"]'))
 assert.equal(one('.archiveEntry a').pathname,'/thong-bao/1')
 await click(one('.archiveEntry button'))
 assert.equal(one('input[name=title]').value,'Tin 1')
 await submit(one('.manageGrid form'),'announcements/1')
 assert.equal(sent.at(-1)[1]._method,'PUT')
 await tab(4)
 assert.equal(document.querySelectorAll('.quizFields').length,0)
 assert.equal(document.querySelectorAll('input[type=file]').length,3)
 const format=one('select[name=format]')
 const chooseFormat=async value=>act(()=>{format.value=value;format.dispatchEvent(new window.Event('change',{bubbles:true}))})
 assert.match(one('[name=rules_text]').value,/Đăng ký trước/)
 await chooseFormat('cup')
 assert.equal(document.querySelector('[name=max_participants]'),null)
 assert.equal(one('[name=season]').value,'7')
 assert.match(one('[name=rules_text]').value,/Nhấn Sẵn sàng/)
 assert.equal(document.querySelectorAll('[name=trophy]').length,10)
 assert.equal(one('[name=cup_minutes]').value,'60')
 assert.equal(document.querySelectorAll('.cupSizes input').length,3)
 assert.equal(document.querySelectorAll('input[type=file]').length,0)
 await chooseFormat('quiz')
 assert.equal(document.querySelector('[name=end_at]'),null)
 assert.equal(document.querySelector('[name=duration_minutes]'),null)
 await submit(one('.manageGrid form'),'competitions')
 assert.equal(one('.adminItem a').getAttribute('href'),'/quan-ly/cuoc-thi/1/cai-dat')
 assert.equal(document.querySelectorAll('.quizFields').length,0)
 await act(()=>root.render(createElement(Admin,{contestId:1})))
 await wait();await wait()
 const prior=sent.length
 await click(one('#newQuestions .discardQuestion'))
 assert.equal(document.querySelectorAll('#newQuestions .quizFields').length,0)
 assert.equal(sent.length,prior)
 await click(one('#newQuestions .adminRow button'))
 one('.quizFields textarea').value='Question'
 document.querySelectorAll('[name=option]').forEach((el,i)=>el.value='Answer '+i)
 await submit(one('.quizFields').closest('form'),'competitions/1/questions')
 assert.equal(sent.at(-1)[1].questions[0].answer,'Answer 0')
 await wait()
 globalThis.confirm=()=>true
 const before=settingsReads
 await click(one('.publishContest button'))
 assert.equal(settingsReads,before)
 assert.equal(one('.examEditor .examReturn').getAttribute('href'),'/cuoc-thi/1')
 data.competitions[0].format='cup'
 await act(()=>root.render(createElement(Admin,{key:'cup',contestId:1})))
 await wait();await wait()
 const draft=one('#newQuestions textarea')
 draft.value='Unsent'
 await click(one('.stageTabs button:nth-child(2)'))
 assert.equal(one('#newQuestions textarea').value,'')
 await click(one('#newQuestions .adminRow button'))
 assert.equal(document.querySelectorAll('#newQuestions .quizFields').length,2)
 assert.equal(document.querySelectorAll('#newQuestions [name=stage]').length,0)
 await submit(one('#newQuestions'),'competitions/1/questions')
 assert.equal(sent.at(-1)[1].stage,2)
 assert.equal(sent.at(-1)[1].questions.length,2)
 await click(one('.stageTabs button'))
 assert.equal(one('#newQuestions textarea').value,'Unsent')
 await act(()=>root.render(createElement(Admin)))
 await wait();await wait()
 await tab(5)
 await submit(one('.manageGrid form'),'missions')
 await tab(6)
 await click(one('.reviewActions input'))
 await click(one('.reviewActions .primary'))
 assert.deepEqual(sent.at(-1),['admin/reviews',{ids:[1,2],approve:true}])
 await click([...document.querySelectorAll('.manageGrid nav button')].find(b=>b.textContent.includes('Hiệu ứng mùa')))
 const switches=document.querySelectorAll('.seasonSettings [role=switch]')
 assert.equal(switches.length,4)
 await click(switches[0])
 assert.equal(switches[0].checked,true)
 await click(switches[3])
 assert.equal(switches[0].checked,false)
 assert.equal(switches[3].checked,true)
 await click(switches[3])
 assert.equal(data.effect,'off')
})
