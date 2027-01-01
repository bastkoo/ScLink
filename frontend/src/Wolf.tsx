import {useRoomPresence} from './useRoomPresence'
import WolfVoice from './WolfVoice'
import {wolfMin} from './wolfConfig'
import {useState,useEffect,useRef} from 'react'
import {Eye,UserMinus,ArrowRight,CheckCircle2,RotateCcw,MoonStar,Crown,ArrowLeft,UsersRound,Volume2,VolumeX,Send,BookOpen} from 'lucide-react'
import {api,message} from './feedApi'
import {errorToast} from './feedback'
import Loading from './Loading'
import './wolf.css'

type Player={ready?:boolean;votes?:number;id:number;name:string;avatar:string|null;role?:string;dead:boolean}
type Room={observer?:boolean;voice?:boolean;hunterNight?:boolean;id:number;host:number;club?:number;me:number;phase:string;day:number;left:number;serial:number;winner:string|null
 players:Player[];roles:Record<string,[string,string]>;deck:Record<string,number>;selected?:[string,number,number]
 choices:Record<string,number[]>;channel:string|null;messages:[number,string][];intel:[string,number,number?][]
 logs:{phase:string;day:number;lost:number[]}[];victim?:number}
type Directory={monitor?:boolean;mine?:number;club?:number;rooms:{phase?:string;id:number;username:string;club_id?:number;total:number}[]}
type Preview={preview:true;phase:string;total:number}
const root='/giai-tri/ma-soi'
const endpoint='me/wolf'
const icons:Record<string,string>={medium:'🕯️',mayor:'⚖️',oracle:'🪬',knight:'⚔️',medic:'🩺',watcher:'🏮',scout:'🧭',wolf:'🐺',seer:'🔮',guard:'🛡️',witch:'🧪',hunter:'🏹',villager:'🌾',cupid:'💘',elder:'🌳',fool:'🃏',tracker:'🐾'}
const phases:Record<string,string>={lobby:'Sảnh chờ',reveal:'Nhận vai',pair:'Kết đôi',night:'Đêm xuống',witch:'Lượt Phù thủy',day:'Thảo luận',vote:'Bỏ phiếu',hunter:'Phát súng cuối',end:'Kết quả'}
const actions:Record<string,string>={oracle:'Xem vai',medic:'Giải độc',watcher:'Canh gác',scout:'Trinh sát',bite:'Cắn',tracker:'Theo dấu',guard:'Bảo vệ',seer:'Soi vai',pair:'Ghép đôi',poison:'Dùng độc',heal:'Cứu',vote:'Bỏ phiếu loại',shoot:'Bắn'}
const intel:Record<string,string>={visited:'Có người chọn',alone:'Không ai khác chọn',plain:'Sói hoặc Dân làng',gifted:'Có năng lực phe Làng',wolf:'Thuộc phe Sói',human:'Không phải Sói',pair:'Người yêu của bạn',active:'Đã hành động',idle:'Không hành động'}
const result:Record<string,string>={wolf:'Bầy sói chiến thắng',village:'Dân làng chiến thắng',pair:'Đôi tình nhân chiến thắng',draw:'Hòa'}
const sound=(phase:string)=>['lobby','reveal'].includes(phase)?'lobby':['night','pair','witch'].includes(phase)?'night':'day'

function Music({track,phase}:{track:string;phase:string}){
 const cue=useRef<HTMLAudioElement>(null)
 const previous=useRef(phase)
 const audio=useRef<HTMLAudioElement>(null)
 const [on,setOn]=useState(()=>localStorage.getItem('wolfMuted')!=='1')
 useEffect(()=>{
   const a=audio.current!
   a.volume=.23
   let active=true
   if(on)void a.play().catch(()=>{if(active)setOn(false)})
   return ()=>{active=false;a.pause()}
 },[on,track])
 useEffect(()=>{
   const fx=cue.current!
   const before=previous.current
   previous.current=phase
   if(!on){fx.pause();return}
   if(before===phase)return
   const name=phase==='day'?'rooster':phase==='night'?'howl':null
   if(!name)return
   fx.volume=name==='howl'?.55:.38
   fx.src='/audio/wolf/'+name+'.mp3'
   void fx.play().catch(()=>{})
 },[phase,on])
 return <><audio ref={audio} src={'/audio/wolf/'+track+'.mp3'} preload="none" loop/><audio ref={cue} preload="none"/>
   <button className="wolfQuiet" aria-label={on?'Tắt nhạc':'Bật nhạc'} aria-pressed={on} onClick={()=>{localStorage.setItem('wolfMuted',on?'1':'0');setOn(!on)}}>
     {on?<Volume2 size={18}/>:<VolumeX size={18}/>} {on?'Tắt nhạc':'Bật nhạc'}</button></>
}

function PlayerSeats({room,busy,send}:{room:Room;busy:boolean;send:(body:Record<string,unknown>)=>Promise<boolean>}){
 const [first,setFirst]=useState<number>()
 const {phase,choices,selected,serial}=room
 const voting=phase==='vote'
 const types=Object.keys(choices)
 const name=(id:number)=>room.players.find(p=>p.id===id)?.name
 const hint=first?'Đã chọn '+name(first)+' · Chọn người thứ hai hoặc chạm lại để bỏ chọn':
   selected?'✓ '+actions[selected[0]]+' · '+name(selected[1])+(selected[2]?' và '+name(selected[2]):'')+' · Có thể đổi trước khi hết giờ':
   !types.length?(voting?'Bạn đang theo dõi bỏ phiếu':''):
   phase==='witch'?(room.victim?'Người bị cắn: '+name(room.victim)+'. ':'')+'Chạm vào bình trên thẻ để dùng. Bỏ lượt để giữ bình.':
   choices.pair?'Chọn hai thẻ khác nhau để ghép đôi.':
   'Chạm vào thẻ người chơi để '+actions[types[0]].toLowerCase()+'.'
 async function choose(type:string,id:number){
   if(busy)return
   if(type==='pair'){
     if(!first||first===id){setFirst(first===id?undefined:id);return}
     if(await send({action:'act',type,target:first,second:id,serial}))setFirst(undefined)
   }else await send({action:'act',type,target:id,serial})
 }
 return <>
   {hint&&<p className="voteHelp" role="status">{hint}</p>}
   <div className="wolfSeats">{Array.from({length:15},(_,i)=>{
     const p=room.players[i]
     if(!p)return <div className="emptySeat" key={'s'+i}>Ghế {i+1}</div>
     const allowed=types.filter(t=>choices[t].includes(p.id))
     const picked=first?first===p.id:selected?.[1]===p.id||selected?.[2]===p.id
     const style=[phase==='end'?(p.ready?'readySeat':'waitingSeat'):p.dead?'fallen':'',p.id===room.me?'mySeat':'',picked?'pickedSeat':''].join(' ')
     const card=<>
       <span className="wolfAvatar" data-speaker={p.id}>{p.avatar?<img alt="" src={p.avatar}/>:<b>{p.name[0]}</b>}</span><strong title={p.name}>{p.name}</strong>
       {voting&&!p.dead?<span className="voteTotal">{picked?'✓ ':''}{p.votes??0} phiếu</span>:
         !allowed.length&&<small>{phase==='end'?<span aria-label={p.ready?'Sẵn sàng':'Chưa sẵn sàng'}>{p.ready?'✓ ':'○ '}</span>:p.dead?'Đã loại · ':''}{phase==='reveal'?'Đang nhận vai':p.role?room.roles[p.role][0]:p.id===room.host?'Chủ phòng':'Người chơi'}</small>}
     </>
     if(room.observer)return <div key={p.id} className={style+' wolfObserved'}>
       <a href={'/trang-ca-nhan/'+p.id} target="_blank" rel="noopener noreferrer" aria-label={'Xem trang cá nhân '+p.name+' trong tab mới'}>{card}</a>
       <button disabled={busy} aria-label={'Mời '+p.name+' ra khỏi phòng'} title="Mời ra khỏi phòng" onClick={()=>{
         if(window.confirm('Mời '+p.name+' ra khỏi phòng #'+room.id+'?'))void send({action:'kick',target:p.id,serial})
       }}><UserMinus size={16}/></button>
     </div>
     if(!allowed.length)return <div key={p.id} className={style}>{card}</div>
     if(allowed.length>1)return <div key={p.id} className={style+' potions'}>{card}
       <div>{allowed.map(t=><button key={t} disabled={busy} className={t} aria-pressed={picked&&selected?.[0]===t} aria-label={actions[t]+' · '+p.name} onClick={()=>choose(t,p.id)}>
         {picked&&selected?.[0]===t?'✓ ':''}{actions[t]}
     </button>)}</div>
     </div>
     const type=allowed[0]
     return <button key={p.id} disabled={busy} className={style+' '+type} aria-pressed={!!picked}
       aria-label={actions[type]+' · '+p.name+(voting?', '+(p.votes??0)+' phiếu':'')} onClick={()=>choose(type,p.id)}>
       {card}{!voting&&<span className="skillLabel">{picked?'✓ ':''}{actions[type]}</span>}
     </button>
   })}</div>
 </>
}

function Talk({room,send,busy}:{room:Room;send:(data:Record<string,unknown>)=>Promise<boolean>;busy:boolean}){
 const [draft,write]=useState('')
 const box=useRef<HTMLDivElement>(null)
 const latest=JSON.stringify(room.messages.at(-1))
 useEffect(()=>{if(box.current)box.current.scrollTop=box.current.scrollHeight},[latest])
 return <div className="wolfTalk">
   <h3>{room.channel==='spirits'?'Thầy đồng và linh hồn':room.channel==='wolves'?'Kênh riêng của Sói':'Trò chuyện trong làng'}</h3>
   <div ref={box} role="log">{room.messages.map(([id,text],i)=><p key={i}><strong>{room.players.find(p=>p.id===id)?.name||'Người đã rời phòng'}</strong> {text}</p>)}</div>
   {room.channel?<form onSubmit={async e=>{e.preventDefault();if(draft.trim()&&await send({action:'chat',content:draft.trim(),serial:room.serial}))write('')}}>
     <input aria-label="Nhắn trong phòng" placeholder="Viết tin nhắn…" maxLength={400} readOnly={busy} value={draft} onChange={e=>write(e.target.value)}/>
     <button disabled={busy||!draft.trim()} aria-label="Gửi"><Send size={18}/></button></form>:<small>Không thể gửi tin trong lượt này.</small>}
 </div>
}

export default function Wolf({id}:{id:number}){
 const rules=useRef<HTMLDialogElement>(null)
 const [side,panel]=useState(false)
 const [data,update]=useState<Directory|Room|Preview>()
 const [error,fail]=useState('')
 const [busy,pending]=useState(false)
 const watching=useRef<number>(0)
 const seq=useRef(0)
 const observe=!!id&&new URLSearchParams(location.search).get('observe')==='1'
 const path=id?endpoint+'/'+id:endpoint
 useEffect(()=>{
   const ctrl=new AbortController()
   let loading=false
   async function load(){
     if(loading||document.hidden||busy)return
     loading=true
     const n=++seq.current
     try{
       const next=await api<Directory|Room|Preview|{leftRoom:true}>(observe?path+'?observe=1&watch=1':id&&watching.current===id?path+'?watch=1':path,'GET',undefined,ctrl.signal)
       if(n===seq.current&&!ctrl.signal.aborted){
         if('leftRoom' in next){location.replace(root);return}
         if('players' in next)watching.current=next.id
         update(next);fail('')
       }
     }catch(e){if(!ctrl.signal.aborted){if(observe)update(undefined);fail(message(e))}}
     finally{loading=false}
   }
   void load()
   const interval=setInterval(load,id?1500:6000)
   document.addEventListener('visibilitychange',load)
   window.addEventListener('account-change',load)
   return ()=>{clearInterval(interval);ctrl.abort();document.removeEventListener('visibilitychange',load);window.removeEventListener('account-change',load)}
 },[id,path,busy,observe])
 async function send(body:Record<string,unknown>,target?:number){
   if(busy)return false
   pending(true);seq.current++
   try{
     const next=await api<Room&{leftRoom?:boolean}>(target?endpoint+'/'+target:path,'POST',body)
     if(next.leftRoom)location.assign(root)
     else if(!id)location.assign(root+'/'+next.id)
     else update(next)
     return true
   }catch(e){errorToast(message(e));return false}
   finally{pending(false)}
 }
 const room=data&&'players' in data?data:null
 useRoomPresence('wolf',id,room?.observer?undefined:room?.me)
 const directory=data&&'rooms' in data?data:null
 const role=room?.players.find(p=>p.id===room.me)?.role
 const phase=room?.phase||'lobby'
 const victory=phase==='end'&&role&&room?.winner===(role==='wolf'?'wolf':'village')?room.winner:null
 useEffect(()=>{
   if(!victory||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return
   let cancelled=false
   void import('canvas-confetti').then(({default:confetti})=>{
     if(cancelled)return
     const colors=victory==='wolf'?['#fb4765','#b295ff','#ffd369','#ffffff']:['#16c699','#52afff','#ffd369','#ffffff']
     for(const x of [0,1])void confetti({
       particleCount:115,angle:x?125:55,spread:76,startVelocity:56,
       origin:{x,y:.76},colors,disableForReducedMotion:true
     })
   }).catch(()=>{})
   return ()=>{cancelled=true}
 },[victory,room?.id,room?.serial])
 const track=sound(phase==='hunter'&&room?.hunterNight?'night':phase)
 const name=(n:number)=>room?.players.find(p=>p.id===n)?.name
 return <main className={'wolfPage wolf-'+track+(room?' wolfLive':'')+(side?' showSide':'')}>
   <div className="wolfTop"><a href={id?root:'/giai-tri'}><ArrowLeft size={17}/>{id?'Danh sách phòng':'Giải trí'}</a>{room&&<><button className="openTalk" onClick={()=>panel(!side)} aria-expanded={side}>{side?'Bàn chơi':'Chat & nhật ký'}</button><button className="wolfQuiet" aria-label="Luật chơi" onClick={()=>rules.current?.showModal()}><BookOpen size={17}/></button></>}{room&&!room.observer&&<WolfVoice allowed={!!room.voice} key={room.id+'-'+room.me} id={room.id} me={room.me} serial={room.serial}/>}<Music track={track} phase={phase}/></div>
   <div className="wolfHero"><div><small>{room?(room.observer?'GIÁM SÁT · ':'')+'PHÒNG #'+id+(room.club?' · CLB':''):'SUY LUẬN · '+wolfMin+'–15 NGƯỜI'}</small><h1>Ma Sói</h1>
     <p role="status">{victory&&'Chúc mừng! '}{room?(room.winner?result[room.winner]:phases[phase]+(room.day?' · Ngày '+room.day:'')):'Khi màn đêm buông xuống, ai sẽ còn thức?'}</p></div>
     {room&&room.left>0?<strong>{Math.ceil(room.left/1000)}s</strong>:<span aria-hidden="true">🐺</span>}
   </div>
   {error&&<p role="alert">{error}</p>}
   {!error&&!data&&<Loading/>}
   {directory&&<section>
     {directory.mine?<a className="wolfLink" href={root+'/'+directory.mine}>Về phòng của bạn →</a>:<div className="wolfCreate">
       <button disabled={busy} onClick={()=>send({action:'create'})}>Tạo phòng công khai</button>
       {directory.club&&<button disabled={busy} onClick={()=>send({action:'create',club:true})}>Tạo phòng và mời CLB</button>}
     </div>}
     <h2>{directory.monitor?'Danh sách phòng':'Phòng đang chờ'}</h2>
     {!directory.rooms.length&&<p>Chưa có phòng chờ. Hãy tạo phòng đầu tiên.</p>}
     <div className="wolfDirectory">{directory.rooms.map(r=>{
       const viewOnly=directory.monitor&&directory.mine!==r.id&&(r.phase!=='lobby'||!!r.club_id&&r.club_id!==directory.club)
       return <div className="wolfRoomEntry" key={r.id}><button className="wolfRow" disabled={busy||!!viewOnly||!!directory.mine&&directory.mine!==r.id||!directory.mine&&r.total>=15} onClick={()=>directory.mine===r.id?location.assign(root+'/'+r.id):send({action:'join'},r.id)}>
       <span className="roomSky"><MoonStar size={22}/>Phòng #{r.id}<small>{r.club_id?'CLB':'Công khai'}</small></span>
       <span className="roomHost"><Crown size={17}/><strong>{r.username}</strong></span>
       <span className="roomCount"><UsersRound size={16}/>{r.total}/15
         <span className="roomMeter" aria-hidden="true">{Array.from({length:15},(_,i)=><i key={i} className={i<r.total?'occupied':''}/>)}</span>
       </span>
       <span className="roomEnter">{viewOnly?(phases[r.phase!]||'Chỉ xem'):directory.mine===r.id?'Về phòng':r.total>=15?'Đã đầy':directory.mine?'Đang ở phòng khác':'Vào phòng'}{!viewOnly&&(directory.mine===r.id||!directory.mine&&r.total<15)&&<ArrowRight size={17}/>}</span>
       </button>{directory.monitor&&directory.mine!==r.id&&<a className="wolfObserveLink" href={root+'/'+r.id+'?observe=1'}><Eye size={17}/>Xem phòng #{r.id}</a>}</div>})}</div>
   </section>}
   {data&&'preview' in data&&<section>
     <h2>Phòng #{id} · {data.total}/15</h2>
     {data.phase==='lobby'&&data.total<15?<button disabled={busy} onClick={()=>send({action:'join'})}>Tham gia phòng</button>:<p>Phòng đã đầy hoặc đã bắt đầu.</p>}
   </section>}
   {room&&<div className="wolfLayout">
     <section>
       {room.observer&&<p>Đang giám sát · Chọn ảnh để mở hồ sơ, chọn biểu tượng bên cạnh để mời ra.</p>}
       {!room.observer&&phase==='end'&&<div className="wolfReady">
         <div><strong>{room.players.filter(p=>p.ready).length}/{room.players.length} sẵn sàng</strong>
         <span>Chọn ở lại trong {Math.ceil(room.left/1000)} giây</span></div>
         {room.players.find(p=>p.id===room.me)?.ready
           ?<button className="confirmed" disabled={busy||!room.left} onClick={()=>send({action:'unready',serial:room.serial})}><CheckCircle2/>Đã sẵn sàng · Hủy</button>
           :<button disabled={busy||!room.left} onClick={()=>send({action:'ready',serial:room.serial})}><RotateCcw/>Sẵn sàng</button>}
       </div>}
       {role&&phase!=='end'&&<div className={'wolfIdentity '+(phase==='reveal'?'rolling':'')}>
         {phase==='reveal'&&<div className="roleWindow" aria-hidden="true">
           <div className="roleReel">
             {[...Object.keys(room.roles),role].map((key,i)=><div key={i}><span>{icons[key]}</span>{room.roles[key][0]}</div>)}
           </div>
         </div>}
         <div className="roleResult" role="status">
           <span>{icons[role]}</span>
           <div><strong>Bạn là {room.roles[role][0]}</strong><p>{room.roles[role][1]}</p></div>
         </div>
       </div>}
       <div className="wolfTop"><h2><UsersRound size={18}/> {room.players.filter(p=>phase==='end'||!p.dead).length} / 15</h2>

         {phase==='lobby'&&room.host===room.me&&<button disabled={busy||room.players.length<wolfMin} onClick={()=>send({action:'start'})}>Bắt đầu</button>}
         {!room.observer&&['lobby','end'].includes(phase)&&<button className="wolfQuiet" disabled={busy} onClick={()=>send({action:'leave'})}>Rời phòng</button>}
       </div>
       {!room.observer&&phase==='lobby'&&<p>{room.players.length<wolfMin?'Cần thêm '+(wolfMin-room.players.length)+' người để bắt đầu.':'Chờ chủ phòng bắt đầu.'}</p>}
       <PlayerSeats key={room.serial} room={room} send={send} busy={busy}/>
       <dialog className="wolfRules" ref={rules} aria-label="Luật chơi và vai trò">
         <div className="wolfTop"><h2>Luật chơi và vai trò</h2><button onClick={()=>rules.current?.close()}>Đóng</button></div>
         <p>Chọn Nghe để nghe thoại hoặc bật mic để nói. Mic tự tạm ngưng khi bạn không có quyền nói và hoạt động lại khi được phép. Ban đêm chỉ Sói được thoại với nhau. Thầy đồng còn sống có thể nhắn riêng với những người đã khuất. Đêm đến, từng vai chọn mục tiêu. Có thể đổi lựa chọn trước khi hết giờ. Không chọn là bỏ lượt. Ban ngày cả làng thảo luận rồi bỏ phiếu. Sói cắn hoặc làng loại người có nhiều phiếu nhất. Nếu hòa phiếu, không ai bị chọn. Sau 15 ngày chưa phân thắng bại, ván hòa.</p>
         {Object.entries(room.roles).map(([key,[title,desc]])=><p key={key}><strong>{icons[key]} {title}{phase!=='lobby'&&' × '+(room.deck[key]||0)}</strong> · {desc}</p>)}
       </dialog>
     </section>
     <aside><button className="openTalk" onClick={()=>panel(false)}>Về bàn chơi</button>
       <Talk room={room} send={send} busy={busy} key={room.channel}/>
       {!!room.intel.length&&<div><h3>Thông tin riêng</h3>{room.intel.slice().reverse().map(([type,target,day],i)=><p key={i}>{day?'Đêm '+day+' · ':''}{type.startsWith('role:')?room.roles[type.slice(5)]?.[0]:intel[type]} · {name(target)}</p>)}</div>}
       <div><h3>Nhật ký làng</h3>{room.logs.length===0&&<p>Chưa có ai bị loại.</p>}
         {room.logs.slice().reverse().map((l,i)=><p key={i}>{l.phase==='vote'?'Bỏ phiếu':l.phase==='hunter'?'Thợ săn':'Đêm'} {l.day} · {l.lost.map(name).join(', ')||'Không ai bị loại'}</p>)}</div>
     </aside>
   </div>}
 </main>
}
