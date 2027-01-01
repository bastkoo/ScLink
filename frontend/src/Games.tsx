import {useRoomPresence} from './useRoomPresence'
import {wolfMin} from './wolfConfig'
import GameTime from './GameTime'
import {useState,useEffect,useRef} from 'react'
import {ArrowLeft,ArrowRight,UsersRound,Shuffle,X,Gamepad2,Search,MessageCircle} from 'lucide-react'
import {api,csrf,message} from './feedApi'
import {errorToast} from './feedback'
import Loading from './Loading'
import './games.css'

const titles={chess:'Cờ vua',caro:'Caro'}
type Kind=keyof typeof titles
type Game={minutes?:number;id:number;host_id:number;guest_id:number;host:string;guest:string;winner_id:number|null;status:string;kind:Kind}
type Match=Game&{host_ms?:number;guest_ms?:number;deadline_ms?:number|null;server_ms?:number;received?:number;timed_out?:boolean;ready_by?:number|null;remaining?:number|null;round_no?:number;host_score?:number;guest_score?:number;comments?:Note[];moves:string[];me:number;fen:string;legal:string[];check:boolean}
type Peer={id:number;username:string;full_name?:string;avatar?:string|null}
const path='me/games'
const href=(id:number)=>'/giai-tri/'+id
const pieces:Record<string,string>={k:'♚',q:'♛',b:'♝',n:'♞',r:'♜',p:'♟'}
const names:Record<string,string>={k:'Vua',q:'Hậu',b:'Tượng',n:'Mã',r:'Xe',p:'Tốt'}

function login(){window.dispatchEvent(new Event('scholink-login'))}

function Lobby({guest}:{guest:boolean}){
 const modal=useRef<HTMLDialogElement>(null)
 const [friends,setFriends]=useState(false)
 const [problem,setProblem]=useState('')
 const [page,setPage]=useState(1)
 const [kind,choose]=useState<Kind>()
 const [term,search]=useState('')
 const [people,setPeople]=useState<{data:Peer[];pages:number}>()
 const [list,setList]=useState<{me:number;items:Game[]}>()
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [minutes,setMinutes]=useState(10)
 const [queue,join]=useState<Kind>()
 const [stopping,stop]=useState(false)
 function dismiss(){
   if(busy)return
   if(queue){stop(true);return}
   modal.current?.close()
   choose(undefined);setFriends(false);search('');setPage(1);setProblem('');setPeople(undefined)
 }
 useEffect(()=>{
   if(!queue)return
   let active=true
   let timer:number
   async function match(){
     try{
       const result=await api<{game_id:number|null}>('me/game-queue','POST',{kind:queue,minutes,cancel:stopping})
       if(!active)return
       if(result.game_id){location.assign(href(result.game_id));return}
       if(stopping){join(undefined);stop(false);modal.current?.close();choose(undefined);return}
       timer=window.setTimeout(match,2200)
     }catch(e){if(active){setProblem(message(e));join(undefined);stop(false)}}
   }
   function cancelOnExit(){
     if(stopping)return
     void csrf().then(token=>fetch('/api/v1/me/game-queue',{
       method:'POST',keepalive:true,headers:{'Content-Type':'application/json',Accept:'application/json','X-CSRF-TOKEN':token},
       body:JSON.stringify({kind:queue,minutes,cancel:true})
     })).catch(()=>{})
   }
   void match()
   window.addEventListener('pagehide',cancelOnExit)
   return ()=>{active=false;clearTimeout(timer);window.removeEventListener('pagehide',cancelOnExit)}
 },[queue,stopping,minutes])
 useEffect(()=>{
   if(guest)return
   const ctrl=new AbortController()
   async function load(){
     try{setList(await api<{me:number;items:Game[]}>(path,'GET',undefined,ctrl.signal));setError('')}
     catch(e){if(!ctrl.signal.aborted)setError(message(e))}
   }
   void load()
   const timer=setInterval(()=>{if(!document.hidden)void load()},10000)
   window.addEventListener('account-change',load)
   window.addEventListener('social-update',load)
   return ()=>{clearInterval(timer);ctrl.abort();window.removeEventListener('account-change',load);window.removeEventListener('social-update',load)}
 },[guest])
 useEffect(()=>{
   if(!friends||!list?.me)return
   const ctrl=new AbortController()
   const timer=setTimeout(()=>{
     api<{data:Peer[];pages:number}>('me/friends/'+list.me+'?'+new URLSearchParams({tab:'friends',q:term.trim(),page:String(page)}),'GET',undefined,ctrl.signal)
       .then(rows=>{if(!ctrl.signal.aborted)setPeople(rows)})
       .catch(e=>{if(!ctrl.signal.aborted)setProblem(message(e))})
   },term?220:0)
   return ()=>{clearTimeout(timer);ctrl.abort()}
 },[term,friends,page,list?.me])
 function changePage(n:number){
   setProblem('');setPeople(undefined);setPage(n)
 }
 async function invite(id:number){
   setBusy(true)
   try{
     const result=await api<{game_id:number}>('me/messages/to/'+id,'POST',{game:kind,minutes,friend_invite:true})
     location.assign(href(result.game_id))
   }catch(e){setProblem(message(e));setBusy(false)}
 }
 return <main className="gamesPage">
   <h1><Gamepad2/> Giải trí</h1>
   <div className="gameTiles">{(['chess','caro'] as const).map(k=>
     <button key={k} className={k} aria-haspopup="dialog" disabled={!guest&&!list&&!error} onClick={()=>{
       if(guest){login();return}
       choose(k);modal.current?.showModal()
     }}>
       <small>2 NGƯỜI CHƠI</small><strong>{titles[k]}</strong>
       <span>{k==='chess'?'Điều quân, chiếu hết vua đối phương.':'Nối 5 quân liên tiếp để chiến thắng.'}</span>
       <b>Chọn trò chơi <ArrowRight size={17}/></b>
       <i aria-hidden="true">{k==='chess'?'♞':'×○×'}</i>
     </button>)}</div>
   <a className="wolfTile" aria-haspopup={guest?"dialog":undefined} onClick={e=>{if(guest){e.preventDefault();login()}}} href="/giai-tri/ma-soi"><span aria-hidden="true">🐺</span><div><small>{wolfMin}–15 NGƯỜI CHƠI</small><strong>Ma Sói</strong>Suy luận, thảo luận và tìm ra bầy sói.</div><ArrowRight/></a>
   {error&&<p role="alert">{error}</p>}
   <dialog className={'gamePick'+(queue?' queueBoard':'')} ref={modal} aria-labelledby="pickTitle"
     onCancel={e=>{e.preventDefault();dismiss()}}
     onClick={e=>{if(e.target===modal.current&&!queue)dismiss()}}>
     {queue?<div className="searchRoom">
       <div><h2 id="pickTitle">{titles[queue]} · {minutes} phút/người</h2><button disabled={stopping} onClick={dismiss}>Hủy tìm</button></div>
       <div role="status"><i/>{stopping?'Đang hủy…':'Đang tìm đối thủ…'}</div>
       <div className="boardSpace">
         <Board disabled game={{kind:queue,host_id:0,me:0,moves:[],legal:[],fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'}} move={()=>{}}/>
       </div>
       <small>Ván đấu sẽ tự bắt đầu khi tìm thấy người chơi.</small>
     </div>:<div className="pickBody">
       <div className="pickHead">
         {friends&&<button aria-label="Quay lại" disabled={busy} onClick={()=>{setFriends(false);search('');changePage(1)}}><ArrowLeft size={20}/></button>}
         <h2 id="pickTitle">{kind&&titles[kind]} · {friends?'Mời bạn chơi':'Chọn cách chơi'}</h2>
         <button aria-label="Đóng" disabled={busy} onClick={dismiss}><X size={20}/></button>
       </div>
       <GameTime minutes={minutes} onChange={setMinutes} disabled={busy}/>
       {problem&&<p role="alert">{problem}</p>}
       {!friends?<div className="pickModes">
         <button onClick={()=>{setProblem('');setFriends(true)}}><UsersRound/><span><strong>Chơi với bạn</strong>Gửi lời mời đến một người bạn</span><ArrowRight/></button>
         <button onClick={()=>{setProblem('');join(kind)}}><Shuffle/><span><strong>Chơi tự ghép</strong>Vào bàn và chờ đối thủ ngẫu nhiên</span><ArrowRight/></button>
       </div>:<>
         <label><Search size={18}/><input aria-label="Tìm bạn" placeholder="Tìm trong danh sách bạn bè" maxLength={60} value={term} onChange={e=>{search(e.target.value);changePage(1)}}/></label>
         <div className="pickList">
           {!people&&!problem&&<Loading/>}
           {people&&!people.data.length&&<p>{term?'Không tìm thấy bạn phù hợp.':'Bạn chưa có bạn bè. Hãy thử chơi tự ghép.'}</p>}
           {people?.data.map(p=><div className="gameRow" key={p.id}>
             {p.avatar?<img src={p.avatar} alt=""/>:<b>{(p.full_name||p.username)[0].toUpperCase()}</b>}
             <span>{p.full_name||p.username}<small>@{p.username}</small></span>
             <button disabled={busy} className="primary" onClick={()=>invite(p.id)}>Gửi lời mời</button>
           </div>)}
         </div>
         {people&&people.pages>1&&<div className="gameRow"><button disabled={page===1} onClick={()=>changePage(page-1)}>Trước</button>{page} / {people.pages}<button disabled={page===people.pages} onClick={()=>changePage(page+1)}>Sau</button></div>}
       </>}
     </div>}
   </dialog>
   {!guest&&<section className="myMatches" aria-labelledby="myMatchesTitle">
     <div className="matchSummary">
       <span className="matchIcon" aria-hidden="true"><Gamepad2 size={26}/></span>
       <div>
         <h2 id="myMatchesTitle">Ván của bạn</h2>
         {list&&!list.items.length&&<p>Chọn trò chơi ở trên hoặc mời bạn bè qua tin nhắn.</p>}
       </div>
       {list&&!list.items.length&&<a href="/nhan-tin"><MessageCircle size={18}/>Mở tin nhắn<ArrowRight size={16}/></a>}
     </div>
     {list?.items.map(g=><a className="gameRow" key={g.id} href={href(g.id)}>
       <strong>{titles[g.kind]} · {g.minutes??10} phút · {g.host_id===list.me?g.guest:g.host}</strong>
       <span>{g.status==='playing'?'Tiếp tục chơi':g.host_id===list.me?'Đang chờ':'Lời mời mới'} →</span>
     </a>)}
   </section>}
 </main>
}

function Board({game,move,disabled}:{game:Pick<Match,'kind'|'moves'|'me'|'host_id'|'fen'|'legal'>;move:(m:string)=>void;disabled:boolean}){
 const [from,select]=useState('')
 const [promote,setPromote]=useState('')
 const last=game.moves.at(-1)
 if(game.kind==='caro'){
   const cells=new Map(game.moves.map((m,i)=>[Number(m),i%2?'O':'X']))
   return <div className="playGrid caroGrid">{Array.from({length:225},(_,i)=>
     <button key={i} disabled={disabled||cells.has(i)} aria-label={`Hàng ${Math.floor(i/15)+1} cột ${i%15+1} ${cells.get(i)||'trống'}`}
       className={(cells.get(i)||'')+(String(i)===last?' recent':'')} onClick={()=>move(String(i))}>{cells.get(i)}</button>)}</div>
 }
 const board=game.fen.split(' ')[0].replaceAll('/','').replace(/[1-8]/g,n=>' '.repeat(Number(n)))
 const flip=game.me!==game.host_id
 function click(pos:string){
   const routes=game.legal.filter(m=>m.startsWith(from+pos))
   if(from&&routes.length>1)setPromote(from+pos)
   else if(from&&routes.length)move(routes[0])
   else select(game.legal.some(m=>m.startsWith(pos))?pos:'')
 }
 return <>
   {promote&&<div className="promotion">Phong cấp {Object.keys(names).filter(k=>game.legal.includes(promote+k)).map(k=>
     <button disabled={disabled} key={k} onClick={()=>move(promote+k)}>{names[k]}</button>)}<button onClick={()=>setPromote('')}>Hủy</button></div>}
   <div className="playGrid chessGrid">{Array.from({length:64},(_,n)=>{
     const i=flip?63-n:n,x=i%8,y=Math.floor(i/8),pos='abcdefgh'[x]+(8-y)
     const piece=board[i],key=piece.toLowerCase(),white=key!==piece
     const active=from===pos?'picked':from&&game.legal.some(m=>m.startsWith(from+pos))?'target':last?.includes(pos)?'recent':''
     return <button key={pos} className={[(x+y)%2?'dark':'light',active,white?'white':'black'].join(' ')}
       disabled={disabled||!!promote} onClick={()=>click(pos)} aria-label={pos+(names[key]?' '+names[key]+(white?' trắng':' đen'):'')}>
       {pieces[key]}{n%8===0&&<small>{8-y}</small>}{n>=56&&<sub>{pos[0]}</sub>}</button>
   })}</div>
 </>
}

type Note={id:number;user_id:number;content:string;created_at:string}
const stamp=(g:Match)=>g.status+'-'+g.moves.length+'-'+(g.comments?.at(-1)?.id??0)+'-'+(g.ready_by??0)+'-'+(g.round_no??1)

function Discussion({game,onClose,onSent}:{game:Match;onClose:()=>void;onSent:()=>void}){
 const [text,write]=useState('')
 const [sending,setSending]=useState(false)
 const feed=useRef<HTMLDivElement>(null)
 const follow=useRef(true)
 const latest=game.comments?.at(-1)?.id
 useEffect(()=>{
   const box=feed.current
   if(box&&follow.current)box.scrollTop=box.scrollHeight
 },[latest])
 return <aside className="boardTalk" aria-label="Bình luận trong ván">
   <div><MessageCircle size={19}/> Bình luận<button className="talkSwitch" onClick={onClose}>Đóng</button></div>
   <div ref={feed} className="talkLog" role="log" onScroll={e=>{
     const box=e.currentTarget
     follow.current=box.scrollHeight-box.scrollTop-box.clientHeight<48
   }}>
     {!latest&&<p>Chỉ hai người chơi xem được bình luận trong ván này.</p>}
     {game.comments?.map(c=><div key={c.id} className={c.user_id===game.me?'myNote':''}>
       <small>{c.user_id===game.me?'Bạn':c.user_id===game.host_id?game.host:game.guest} · {new Date(c.created_at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</small>
       <p>{c.content}</p>
     </div>)}
   </div>
   {game.status==='playing'?<form onSubmit={async e=>{
     e.preventDefault()
     if(sending||!text.trim())return
     setSending(true)
     try{
       await api(path+'/'+game.id+'/comments','POST',{content:text.trim(),round:game.round_no??1})
       write('');follow.current=true;onSent()
     }catch(e){errorToast(message(e))}
     finally{setSending(false)}
   }}>
     <input aria-label="Bình luận" value={text} readOnly={sending} onChange={e=>write(e.target.value)} placeholder="Viết bình luận…" maxLength={600}/>
     <button className="primary" disabled={sending||!text.trim()}>Gửi</button>
   </form>:<small>Ván đã kết thúc</small>}
 </aside>
}

function Rematch({game,busy,act}:{game:Match;busy:boolean;act:(a:string)=>void}){
 const [seconds,tick]=useState(15)
 const mine=game.ready_by===game.me
 useEffect(()=>{
   if(game.remaining==null)return
   const deadline=Date.now()+game.remaining
   const update=()=>tick(Math.max(0,Math.ceil((deadline-Date.now())/1000)))
   update()
   const timer=setInterval(update,200)
   return ()=>clearInterval(timer)
 },[game.remaining])
 if(!game.ready_by&&!game.remaining)return null
 return <div className="rematch">
   <button disabled={busy} onClick={()=>act('finish')}>Kết thúc</button>
   <span>{mine?'Đang chờ đối thủ':game.ready_by?'Đối thủ đã sẵn sàng':seconds+'s'}</span>
   <button className="primary" disabled={busy||(!game.ready_by&&!seconds)} onClick={()=>act(mine?'unready':'ready')}>
     {mine?'Hủy sẵn sàng':'Sẵn sàng chơi lại'}
   </button>
 </div>
}

function Players({game}:{game:Match}){
 const [now,tick]=useState(Date.now)
 useEffect(()=>{
   if(!game.deadline_ms)return
   const timer=setInterval(()=>tick(Date.now()),200)
   return ()=>clearInterval(timer)
 },[game.deadline_ms])
 const chess=game.kind==='chess'
 function player(host:boolean){
   const active=!!game.deadline_ms&&host===(game.moves.length%2===0)
   const ms=active?game.deadline_ms!-(game.server_ms??0)-Math.max(0,now-(game.received??now)):host?game.host_ms:game.guest_ms
   const seconds=Math.max(0,Math.ceil((ms??600000)/1000))
   return <b className="gamePlayer"><span>{chess?(host?'♔':'♚'):(host?'X':'O')} {host?game.host:game.guest}</span>
     {ms!=null&&<time role="timer" aria-label={'Thời gian của '+(host?game.host:game.guest)} className={active?(seconds<=30?'running urgent':'running'):''}>
       {String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}
     </time>}
   </b>
 }
 return <div className="players">{player(true)}<small className="seriesScore" aria-label="Tỉ số">{game.host_score??0} – {game.guest_score??0}</small>{player(false)}</div>
}

function Room({id}:{id:number}){
 const [talk,openTalk]=useState(false)
 const [revision,reload]=useState(0)
 const url=path+'/'+id
 const [game,setGame]=useState<Match>()
 const [error,setError]=useState('')
 const [busy,pending]=useState(false)
 const version=useRef(0)
 const known=useRef('')
 useRoomPresence('board',id,game?.me)
 const status=game?.status
 const endsAt=game?.deadline_ms&&game.server_ms&&game.received
   ?game.received+game.deadline_ms-game.server_ms:undefined
 useEffect(()=>{
   if(!endsAt)return
   const timeout=setTimeout(()=>reload(v=>v+1),Math.max(0,endsAt-Date.now())+40)
   return ()=>clearTimeout(timeout)
 },[endsAt])
 const archived=!!game&&(status==='won'||status==='draw')&&!game.ready_by&&!game.remaining
 useEffect(()=>{
   if(status==='declined'||status==='cancelled'||busy||archived)return
   const receive=(value:Match)=>{
     known.current=stamp(value)
     setGame({...value,received:Date.now()})
   }
   const ctrl=new AbortController()
   let fetching=false
   async function refresh(){
     if(fetching||document.hidden||busy)return
     fetching=true
     const at=version.current
     try{
       const value=await api<Match|{unchanged:true}|{closed:true}>(url+'?known='+known.current,'GET',undefined,ctrl.signal)
       if(at===version.current&&!ctrl.signal.aborted){
         if('closed' in value){location.replace('/giai-tri');return}
         if(!('unchanged' in value)){
           receive(value)
         }
         setError('')
       }
     }catch(e){if(!ctrl.signal.aborted)setError(message(e))}
     finally{fetching=false}
   }
   void refresh()
   const timer=setInterval(refresh,status==='waiting'?3000:status==='won'||status==='draw'?1000:1800)
   document.addEventListener('visibilitychange',refresh)
   return ()=>{ctrl.abort();clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
 },[url,status,busy,revision,archived])
 async function act(action:string,move?:string){
   if(busy)return
   version.current++
   pending(true)
   try{
     const next=await api<Match|{closed:true}>(url,'POST',{action,move,ply:game?.moves.length,round:game?.round_no??1})
     if('closed' in next){location.replace('/giai-tri');return}
     known.current=stamp(next)
     setGame({...next,received:Date.now()});setError('')
   }
   catch(e){errorToast(message(e))}
   finally{pending(false)}
 }
 if(!game)return error?<main className="gamesPage"><p role="alert">{error}</p><a href="/giai-tri">Giải trí</a></main>:<Loading/>
 const host=game.me===game.host_id
 const other=host?game.guest:game.host
 const mine=host===(game.moves.length%2===0)
 const playing=status==='playing',waiting=status==='waiting'
 const chess=game.kind==='chess'
 const label=waiting?(host?'Đang chờ '+other+' nhận lời':other+' mời bạn chơi'):playing?(mine?'Đến lượt bạn':'Đến lượt '+other)+(game.check?' · Chiếu!':''):status==='won'?(game.winner_id===game.me?'Bạn đã thắng!':other+' đã thắng'):status==='draw'?'Hòa cờ':status==='declined'?'Lời mời đã bị từ chối':'Lời mời đã hủy'
 const boardVisible=playing||status==='won'||status==='draw'
 return <main className={'gamesPage gameRoom'+(boardVisible?' fullMatch':'')+(talk?' talkOpen':'')}>
   <div className="matchTop"><a href="/giai-tri"><ArrowLeft size={18}/> Giải trí</a>
     <h1>{titles[game.kind]}</h1>
     {boardVisible&&<button className="talkSwitch" aria-expanded={talk} onClick={()=>openTalk(!talk)}>Bình luận</button>}
   </div>
   <section>
     <Players game={game}/>
     <h2 role="status">{boardVisible&&<>Ván {game.round_no??1} · </>}{label}{game.timed_out?' · Hết giờ':''}</h2>
     {error&&<p role="alert">{error}</p>}
     {waiting?<div className="waitingGame">
       <div aria-hidden="true">{chess?'♞':'×○'}</div>
       <p>{game.minutes??10} phút mỗi người · {chess?'Người mời cầm quân trắng và đi trước.':'Người mời đi X trước. Nối 5 quân ngang, dọc hoặc chéo để thắng.'}</p>
       {host?<button disabled={busy} onClick={()=>act('cancel')}>Hủy lời mời</button>:<>
         <button className="primary" disabled={busy} onClick={()=>act('accept')}>Chấp nhận và chơi</button>
         <button disabled={busy} onClick={()=>act('decline')}>Từ chối</button></>}
     </div>:status!=='declined'&&status!=='cancelled'&&<div className="boardSpace"><Board key={game.round_no+'-'+game.moves.length} game={game} move={m=>act('move',m)} disabled={busy||!mine||!playing}/></div>}
     <div className="gameRow"><a href={'/nhan-tin?to='+(host?game.guest_id:game.host_id)}><MessageCircle size={18}/> Nhắn tin</a>
       {(status==='won'||status==='draw')&&<Rematch game={game} act={act} busy={busy}/>}
       {playing&&<button disabled={busy} onClick={()=>{if(confirm('Bạn muốn nhận thua và kết thúc ván này?'))void act('resign')}}>Nhận thua</button>}</div>
   </section>
   {boardVisible&&<Discussion key={game.round_no} game={game} onClose={()=>openTalk(false)} onSent={()=>reload(v=>v+1)}/>}
 </main>
}
export default function Games({id,guest=false}:{id:number;guest?:boolean}){
 return id?<Room id={id}/>:<Lobby guest={guest} key={String(guest)}/>
}
