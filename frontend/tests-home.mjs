import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('birthday, home layout, countdown and contest registration',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/',pretendToBeVisual:true})
 const {document}=window
 class Socket {close(){}}
 globalThis.Audio=class {pause(){} load(){} removeAttribute(){} play(){return Promise.resolve()}}
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,WebSocket:Socket})
 for(const key of ['FormData','location','localStorage','HTMLElement','Node','Event','CustomEvent','DOMParser','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])globalThis[key]=window[key]
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 const {default:Home}=await vite.ssrLoadModule('/src/Home.tsx')
 await vite.ssrLoadModule('/src/Portal.tsx')
 const data={effect:"snow",signedIn:false,tasks:[{action:'connect_friend',title:'Kết nối',progress:1,target:3}],contests:[],announcements:[{id:3,title:'Tin',content:'Nội dung'}],latest:{id:1,comments:0,images:[],content:'Confession #confestion #học_tập'}}
 let registered=false
 globalThis.fetch=async url=>{
   if(url.endsWith('competitions/7/register'))registered=true
   if(url.includes('/auth/session'))return Response.json({user:{username:'student',birthdayToday:true},csrf:'token'})
   if(url.endsWith('/announcements/active'))return Response.json([{id:9,title:'Thông báo mới',display_until:'2099-12-31'},{id:10,title:'Tin tiếp theo',display_until:'2099-12-31'}])
   if(url.endsWith('/home-board')){
     const items=Array.from({length:10},(_,i)=>({id:20-i,type:'chat',content:'Bài '+i,author:'Test',created_at:'2026-12-24 10:00:00',images:[],likes:0,comments:0,roots:0,preview:[]}))
     return Response.json({items,rankings:{year:2026,month:12,tags:[{tag:'toan',total:7}],monthly:[{id:1,username:'An',total:2}],overall:[{id:2,username:'Vy',total:32}]}})
   }
   if(url.endsWith('/community'))return Response.json({...data,serverTime:Date.now()})
   return Response.json({unread:0,notifications:[],registered})
 }
 const wait=()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,80))})
 await act(()=>root.render(createElement(Home)))
 await wait();await wait();await wait()
 const one=s=>document.querySelector(s)
 for(let i=0;i<10&&!one('.goBoard');i++)await wait()
 assert.equal(one('.goBoard').pathname,'/bang-tin')
 assert.equal(document.querySelectorAll('.homeBoard .thread').length,10)
 assert.equal(one('.homeBoard .more'),null)
 assert.equal(one('.tagBoard a').search,'?tag=toan')
 assert.equal(one('.hotBoard a').pathname,'/trang-ca-nhan/1')
 await act(()=>one('.rankPeriods button:last-child').click())
 assert.equal(one('.hotBoard a').pathname,'/trang-ca-nhan/2')
 assert.ok(one('.profileIcon .partyHat'))
 assert.equal(one('.noticeStrip a').pathname,'/thong-bao/9')
 assert.equal(one('.studySearch').getAttribute('action'),'/hoi-dap')
 assert.equal(one('.noticeStrip button'),null)
 await act(async()=>new Promise(resolve=>setTimeout(resolve,5100)))
 assert.equal(one('.noticeStrip a').pathname,'/thong-bao/10')
 assert.equal(one('.noticeStrip span').textContent,'Tin tiếp theo')
 assert.ok(one('.topRoutes a[href="/bang-tin"]'))
 assert.ok(one('.topRoutes a[href="/cuoc-thi"]'))
 assert.equal(one('.topRoutes a[href="/clb"]').textContent,'Câu lạc bộ')
 assert.ok(!one('.raceSection,.quickLinks,.portalMain,.liveFire,.taskLine'))
 assert.equal(one('.homeShortcuts > :first-child').getAttribute('href'),'/nhan-tin?connect')
 assert.equal(one('.clubBanner').pathname,'/clb')
 assert.ok(one('.pomodoroLink .tomatoHand'))
 assert.equal(one('.homeShortcuts .pomodoroLink').pathname,'/pomodoro')
 assert.equal(document.querySelectorAll('.connectBanner .chatFriends .friendHead').length,2)
 assert.match(one('.connectChallenge').textContent,/1\/3 người/)
 assert.equal(one('.confessionSender').textContent,'SchoLink CONFESSTIONS')
 assert.deepEqual([...document.querySelectorAll('.letterLink .postHashtag')].map(n=>n.textContent),['#confestion','#học_tập'])
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 window.HTMLDialogElement.prototype.close=function(){this.open=false}
 await vite.ssrLoadModule('/src/Editor.tsx')
 await act(async()=>one('.letterTop button').click())
 await wait()
 assert.ok(one('dialog.confessionDialog[open] .editor'))
 await act(async()=>one('.closeLetter').click())
 assert.equal(one('.confessionDialog'),null)
 assert.equal(one('.letterLink').getAttribute('href'),'/confession/1?reply=1')
 assert.equal(one('.schoolNotices a').getAttribute('href'),'/thong-bao/3')
 const date=ms=>new Date(Date.now()+ms).toISOString().slice(0,19).replace('T',' ')
 data.signedIn=true
 data.contests=[{id:7,title:'Quiz',occupied:0,max_participants:2,start_at:date(90000000),end_at:date(93000000),questions:2,duration_minutes:15}]
 await act(async()=>window.dispatchEvent(new Event('daily-refresh')))
 await wait()
 assert.ok(one('.seasonSky[data-season=snow]'))
 assert.ok(one('.homeShortcuts + .raceSection + .letterBox'))
 assert.equal(document.querySelectorAll('.raceClock strong').length,4)
 assert.equal(one('.raceClock b').textContent,'Bắt đầu sau')
 await act(async()=>one('.raceCard button.primary').click())
 assert.ok(registered)
 assert.ok(one('.raceJoined'))
 const {Contest,Feature}=await vite.ssrLoadModule('/src/Portal.tsx')
 const races={...data,clockOffset:0,contests:[data.contests[0],
   {...data.contests[0],id:8,registered:true,start_at:date(-10000),end_at:date(90000)},
   {...data.contests[0],id:9,start_at:date(-100000),end_at:date(-9000)}]}
 window.confirm=()=>true
 let auto=false,answered=false
 const previous=globalThis.fetch
 globalThis.fetch=async(url,init)=>{
   if(url.split('?')[0].endsWith('/board'))return Response.json({registered:auto,ended:url.includes('/9/'),title:'Quiz',rows:[{user_id:1,avatar:'/lan.png',name:'Lan',mine:true,score:5,seconds:25},{user_id:2,name:'An',score:4,seconds:30},{user_id:3,name:'Vy',score:3,seconds:20}]})
   if(url.endsWith('/play')){
     const {action,value}=JSON.parse(init.body)
     if(auto&&action==='answer'){
       answered=true
       return Response.json({waiting:true,seconds:1,remaining_ms:100,duration:30,number:1,total:2})
     }
     if(auto&&answered)return Response.json({seconds:20,duration:20,number:2,total:2,question:{id:2,text:'Next',points:2,options:[]}})
     if(action==='start')return Response.json({seconds:24,duration:80,number:1,total:1,question:{id:1,text:'Chọn A',points:5,options:[{id:4,label:'A'}]}})
     assert.equal(value,'4')
     return Response.json({score:5})
   }
   return previous(url,init)
 }
 await act(()=>root.render(createElement(Contest,{data:races})))
 assert.equal(document.querySelectorAll('.briefRaces>a').length,2)
 assert.equal(one('.briefRaces button'),null)
 await act(()=>root.render(createElement(Contest,{data:races,home:true})))
 assert.equal(document.querySelectorAll('.raceClock').length,2)
 assert.equal(one('.raceCard.live .raceClock b').textContent,'Kết thúc sau')
 assert.equal(document.querySelectorAll('.raceCard').length,2)
 assert.equal(one('.pastRace'),null)
 assert.equal(one('.live .raceDetailLink').getAttribute('href'),'/cuoc-thi/8')
 assert.equal(one('.live .quizLink'),null)
 assert.equal(one('.live .primary').getAttribute('href'),'/cuoc-thi/8/thi')
 const soon={...races,contests:[{...races.contests[0],start_at:date(45000)}]}
 await act(()=>root.render(createElement(Contest,{data:soon,home:true})))
 assert.equal(one('.seasonSky'),null)
 assert.ok(one('.startRing'))
 assert.equal(one('.raceClock'),null)
 const cup={...races.contests[0],format:'cup',id:43,season:'1',trophy:4,cup_minutes:60,cup_sch:30,cup_beans:10,start_at:date(-1000),end_at:date(60000)}
 await act(()=>root.render(createElement(Contest,{data:{...races,signedIn:true,contests:[cup]},home:true})))
 assert.equal(one('.arenaGo').getAttribute('href'),'/dau-truong/43')
 assert.equal(one('.arenaBanner .cupArt b').textContent,'S1')
 assert.ok(one('.arenaBanner .cupInfo'))
 await act(()=>root.render(createElement(Contest,{data:{...races,contests:[{...cup,start_at:date(60000),end_at:date(120000)}]},home:true})))
 assert.match(one('.arenaBanner').textContent,/Mời bạn bè tham gia ngay!/)
 const {default:Quiz}=await vite.ssrLoadModule('/src/Quiz.tsx')
 await act(async()=>root.render(createElement(Quiz,{id:8,board:false})))
 assert.ok(one('.rankCards'))
 assert.match(one('.quizLow').textContent,/24/)
 await act(async()=>one('.quizOption').click())

 assert.match(one('.quizScore').textContent,/Chúc mừng.*5/)
 assert.match(one('.quizMine .playerAvatar').getAttribute('aria-label'),/Lan/)
 await act(async()=>root.render(createElement(Quiz,{key:'watch',id:8,board:true})))
 assert.ok(one('.quizResults .rankCards'))
 assert.equal(one('.quizRoom'),null)
 assert.equal(one('.quizResults .primary'),null)

 auto=true
 await act(async()=>root.render(createElement(Quiz,{key:'auto',id:8,board:true})))
 assert.ok(one('.quizOption'))
 await act(async()=>one('.quizOption').click())
 assert.ok(one('.quizPause'))
 assert.equal(one('.quizOption'),null)
 await act(async()=>new Promise(resolve=>setTimeout(resolve,400)))
 assert.match(one('.quizProgress').textContent,/2\/2/)
 auto=false
 window.HTMLElement.prototype.scrollIntoView=()=>{}
 const many={...races,contests:Array.from({length:7},(_,i)=>({...races.contests[0],id:100+i}))}
 const mockQuiz=globalThis.fetch
 let historyRows=many.contests
 globalThis.fetch=async(url,init)=>{
   if(!url.includes('community?history=1'))return mockQuiz(url,init)
   const params=new URL(url,location.href).searchParams
   const page=Number(params.get('page')),phase=params.get('phase')
   const past=historyRows.filter(row=>Date.parse(row.end_at+'Z')<Date.now())
   const rows=phase==='past'?past:historyRows
   return Response.json({...races,serverTime:Date.now(),phase,page,counts:{all:historyRows.length,past:past.length},contests:rows.slice((page-1)*5,page*5)})
 }
 await act(()=>root.render(createElement(Feature,{page:5})))
 await wait()
 assert.equal(document.querySelectorAll('.raceDetailLink').length,5)
 await act(()=>one('.pageNav [aria-label="Trang 2"]').click())
 await wait()
 assert.equal(document.querySelectorAll('.raceDetailLink').length,2)
 historyRows=races.contests
 await act(async()=>window.dispatchEvent(new Event('daily-refresh')))
 await act(()=>one('.pageNav [aria-label="Trang 1"]').click())
 await wait()
 assert.ok(one('.pastRace'))
 await act(()=>one('.raceFilters button:last-child').click())
 await wait()
 assert.equal(one('.raceCard'),null)
 assert.ok(one('.pastRace'))
 assert.equal(one('.raceClock'),null)
 assert.equal(one('.pastRace .raceDetailLink').getAttribute('href'),'/cuoc-thi/9')
 await act(async()=>root.render(createElement(Quiz,{id:9,board:true})))
 assert.match(one('.quizResults h2').textContent,/TOP 15/)
 assert.equal(document.querySelectorAll('.rankCards > div').length,3)
 assert.deepEqual([...document.querySelectorAll('.place .playerAvatar')].map(el=>el.pathname),['/trang-ca-nhan/2','/trang-ca-nhan/1','/trang-ca-nhan/3'])
 assert.deepEqual([...document.querySelectorAll('.place .playerName')].map(el=>el.textContent),['An','Lan (bạn)','Vy'])
 assert.equal(one('.rankCards .playerName').textContent,'Lan (bạn)')
 assert.equal(one('.place1 img').getAttribute('src'),'/lan.png')
 assert.equal(one('.rankCards .playerAvatar').pathname,'/trang-ca-nhan/1')
})
