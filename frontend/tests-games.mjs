import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {JSDOM} from 'jsdom'
import {createElement,act} from 'react'

test('accept a game, choose legal chess move and wait for opponent',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
 t.after(()=>vite.close())
 const {window}=new JSDOM('<div id="root"></div>',{url:'http://localhost/giai-tri/5',pretendToBeVisual:true})
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
 window.HTMLDialogElement.prototype.close=function(){this.open=false}
 const {document}=window
 Object.assign(globalThis,{window,document,IS_REACT_ACT_ENVIRONMENT:true,location:window.location,Event:window.Event})
 const {createRoot}=await import('react-dom/client')
 const root=createRoot(document.getElementById('root'))
 t.after(async()=>{await act(()=>root.unmount());window.close()})
 const game={minutes:5,host_ms:300000,guest_ms:300000,id:5,kind:'chess',me:2,guest_id:2,host_id:1,host:'An',guest:'Bình',status:'waiting',moves:[],legal:['e7e5'],fen:'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR'}
 const tabs=[]
 globalThis.fetch=async(url,init)=>{
   if(url.includes('/room-presence/')){tabs.push({...JSON.parse(init.body),keepalive:init.keepalive});return Response.json({active:true})}
   if(url.endsWith('/me/games'))return Response.json({me:2,items:[]})
   if(url.endsWith('/me/game-queue'))return Response.json({game_id:null})
   if(url.includes('/me/friends/2?tab=friends'))return Response.json({pages:1,data:[{id:3,username:'lan'}]})
   if(url.endsWith('auth/session'))return Response.json({csrf:'token'})
   if(init.method==='POST'){
     const body=JSON.parse(init.body)
     if(body.action==='ready')game.ready_by=2
     else if(body.action==='unready'){game.ready_by=null;game.remaining=15000}
     else if(url.endsWith('/comments'))game.comments=[{id:1,user_id:2,content:body.content,created_at:new Date().toISOString()}]
     else if(body.action==='accept')Object.assign(game,{status:'playing',moves:['e2e4']})
     else game.moves.push(body.move)
   }
   return Response.json(game)
 }
 const {default:Games}=await vite.ssrLoadModule('/src/Games.tsx')
 const one=s=>document.querySelector(s)
 const click=s=>act(async()=>one(s).click())
 await act(async()=>root.render(createElement(Games,{id:5})))
 assert.equal(tabs.at(-1).leave,false)
 const tab=tabs.at(-1).tab
 await act(async()=>window.dispatchEvent(new window.Event('pagehide')))
 assert.deepEqual(tabs.at(-1),{tab,leave:true,keepalive:true})
 await act(async()=>window.dispatchEvent(new window.Event('pageshow')))
 assert.equal(tabs.at(-1).leave,false)
 assert.equal(one('.gamePlayer time').textContent,'05:00')
 await click('.waitingGame .primary')
 assert.equal(document.querySelectorAll('.chessGrid button').length,64)
 await click('[aria-label^="e7"]')
 assert.ok(one('.fullMatch .boardTalk'))
 await click('.matchTop .talkSwitch')
 assert.ok(one('.talkOpen'))
 const input=one('.boardTalk input')
 await act(async()=>{
   Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'Nước hay!')
   input.dispatchEvent(new window.Event('input',{bubbles:true}))
 })
 await click('.boardTalk .primary')
 assert.equal(one('.myNote p').textContent,'Nước hay!')
 await click('.boardTalk .talkSwitch')
 await click('.target')
 assert.equal(game.moves[1],'e7e5')
 assert.equal(one('.playGrid button:enabled'),null)
 Object.assign(game,{kind:'caro',moves:['0']})
 await act(async()=>root.render(createElement(Games,{id:5,key:'caro'})))
 assert.equal(document.querySelectorAll('.caroGrid button').length,225)
 assert.equal(one('.caroGrid button').disabled,true)
 await click('.caroGrid button:enabled')
 assert.equal(game.moves[1],'1')
 Object.assign(game,{status:'won',remaining:15000,winner_id:2,host_score:1,guest_score:2,round_no:3})
 await act(async()=>root.render(createElement(Games,{id:5,key:'finished'})))
 await click('.rematch button.primary')
 assert.match(one('.rematch button.primary').textContent,/Hủy sẵn sàng/)
 await click('.rematch button.primary')
 assert.match(one('.rematch button.primary').textContent,/Sẵn sàng chơi lại/)
 assert.equal(one('.seriesScore').textContent,'1 – 2')
 await act(async()=>root.render(createElement(Games,{id:0,key:'lobby'})))
 assert.equal(one('.matchSummary a').getAttribute('href'),'/nhan-tin')
 assert.equal(one('.matchSummary p a'),null)
 await click('.gameTiles .caro')
 assert.ok(one('.gamePick').open)
 await act(async()=>{
   const select=one('.gameTime select')
   select.value='5'
   select.dispatchEvent(new window.Event('change',{bubbles:true}))
 })
 await click('.pickModes button')
 await act(async()=>new Promise(resolve=>setTimeout(resolve,25)))
 assert.match(one('.pickList').textContent,/@lan/)
 await click('.pickHead button')
 await click('.pickModes button:last-child')
 assert.match(one('.searchRoom h2').textContent,/5 phút/)
 assert.equal(document.querySelectorAll('.queueBoard .caroGrid button:disabled').length,225)
 await click('.searchRoom button')
 assert.equal(one('.gamePick').open,false)
 await click('.gameTiles .chess')
 await click('.pickModes button:last-child')
 assert.equal(document.querySelectorAll('.queueBoard .chessGrid button:disabled').length,64)
 await click('.searchRoom button')

 let prompts=0
 window.addEventListener('scholink-login',()=>prompts++)
 await act(async()=>root.render(createElement(Games,{id:0,guest:true})))
 for(const selector of ['.gameTiles .chess','.gameTiles .caro','.wolfTile'])await click(selector)
 assert.equal(prompts,3)
 assert.equal(one('.gamePick').open,false)
 assert.equal(one('.gamesPage [role="alert"]'),null)
 assert.equal(one('.gamesPage section'),null)
})
