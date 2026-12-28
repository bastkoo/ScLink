import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {UsersRound,UserPlus,UserCheck,MessageCircle,Search,X} from 'lucide-react'
import {api,message} from './feedApi'
import {errorToast,successToast} from './feedback'
import {client} from './queries'
import './friends.css'

const labels={friends:'Bạn bè',received:'Lời mời đã nhận',sent:'Đã gửi'}
type Tab=keyof typeof labels
export type Summary={owner:number;total:number;incoming:number;state:Tab|'none'}
type List={me:number;pages:number;data:{id:number;full_name:string|null;avatar:string|null;username:string}[]}
const done={request:'Đã gửi lời mời kết bạn.',accept:'Hai bạn đã trở thành bạn bè.',cancel:'Đã thu hồi lời mời.',decline:'Đã từ chối lời mời.',remove:'Đã hủy kết bạn.'}

export default function Friends({info,own,signedIn}:{info:Summary;own:boolean;signedIn:boolean}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [tab,setTab]=useState<Tab>()
 const [page,setPage]=useState(1)
 const [term,search]=useState('')
 const [list,show]=useState<List>()
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [revision,refresh]=useState(0)
 const owner=info.owner
 useEffect(()=>{
   function sync(){
     refresh(v=>v+1)
     void client.invalidateQueries({queryKey:['profile',own?'me':'profiles/'+owner]})
     if(own)void client.invalidateQueries({queryKey:['profile','profiles/'+owner]})
   }
   window.addEventListener('social-update',sync)
   return ()=>window.removeEventListener('social-update',sync)
 },[own,owner])
 useEffect(()=>{
   if(!tab)return
   const ctrl=new AbortController()
   const timer=setTimeout(async()=>{
     try{
       const result=await api<List>('me/friends/'+owner+'?'+new URLSearchParams({tab,q:term.trim(),page:String(page)}),'GET',undefined,ctrl.signal)
       if(ctrl.signal.aborted)return
       if(page>result.pages){setPage(result.pages);return}
       show(result);setError('')
     }catch(e){if(!ctrl.signal.aborted)setError(message(e))}
   },term?250:0)
   return ()=>{clearTimeout(timer);ctrl.abort()}
 },[page,term,tab,revision,owner])
 function open(next:Tab){
   if(!signedIn){window.dispatchEvent(new Event('scholink-login'));return}
   setPage(1);search('');show(undefined);setError('');setTab(next)
   if(!dialog.current?.open)dialog.current?.showModal()
 }
 async function change(action:keyof typeof done,id=owner){
   if(busy||action==='remove'&&!window.confirm('Bạn có chắc muốn hủy kết bạn với người này?'))return
   setBusy(true)
   try{
     await api('me/friends/'+id,'POST',{action})
     successToast(done[action])
     await client.invalidateQueries({queryKey:['profile']})
     refresh(v=>v+1)
     window.dispatchEvent(new Event('inbox-update'))
   }catch(e){errorToast(message(e));void client.invalidateQueries({queryKey:['profile']})}
   finally{setBusy(false)}
 }
 function controls(state:Summary['state'],id=owner){
   if(state==='friends')return <button className="unfriend" disabled={busy} onClick={()=>change('remove',id)}>Hủy kết bạn</button>
   if(state==='sent')return <button disabled={busy} onClick={()=>change('cancel',id)}>Thu hồi lời mời</button>
   if(state==='received')return <>
     <button className="friendBlue" disabled={busy} onClick={()=>change('accept',id)}><UserCheck size={16}/>Chấp nhận</button>
     <button disabled={busy} onClick={()=>change('decline',id)}>Từ chối</button></>
   return <button className="friendBlue" disabled={busy} onClick={()=>change('request',id)}><UserPlus size={16}/>Kết bạn</button>
 }
 return <>
  <div className="friendActions">
   <button onClick={()=>open('friends')}><UsersRound size={16}/>{info.total} bạn bè</button>
   {own&&info.incoming>0&&<button onClick={()=>open('received')}>{info.incoming} lời mời</button>}
  </div>
  {!own&&signedIn&&<div className="friendActions peerActions">
    {info.state!=='friends'&&controls(info.state)}
    <a className="profileChat" href={'/nhan-tin?to='+owner}><MessageCircle size={18}/>Nhắn tin</a>
  </div>}
   {createPortal(<dialog className="friendsDialog" ref={dialog} aria-labelledby="friendsTitle" onClose={()=>setTab(undefined)}
     onClick={e=>{if(e.target===dialog.current)dialog.current?.close()}}>
     <div>
       <div className="friendsTitle"><h2 id="friendsTitle">Bạn bè · {info.total}</h2><button aria-label="Đóng" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
       {own&&<div className="friendsTabs">{(Object.keys(labels) as Tab[]).map(t=>
         <button key={t} aria-pressed={t===tab} onClick={()=>open(t)}>{labels[t]}{t==='received'&&info.incoming>0?' · '+info.incoming:''}</button>)}</div>}
       <label><Search size={17}/><input type="search" value={term} maxLength={60} placeholder="Tìm theo họ tên hoặc tên đăng nhập" aria-label="Tìm bạn" onChange={e=>{search(e.target.value);show(undefined);setPage(1)}}/></label>
       <div className="friendRows">
         {error?<p role="alert">{error}</p>:!list?<p>Đang tải…</p>:!list.data.length?<p>{term?'Không tìm thấy người phù hợp.':tab==='friends'?'Chưa có bạn bè.':'Không có lời mời nào.'}</p>:list.data.map(p=>
           <div className="friendItem" key={p.id}>
             <a href={'/trang-ca-nhan/'+p.id}>{p.avatar?<img alt="" src={p.avatar}/>:<b>{(p.full_name||p.username)[0].toUpperCase()}</b>}
               <span>{p.full_name||p.username}<small>@{p.username}</small></span></a>
             {list.me!==p.id&&<div>
               <a href={'/nhan-tin?to='+p.id} aria-label={'Nhắn tin cho '+p.username} title="Nhắn tin"><MessageCircle size={18}/></a>
               {own&&tab&&controls(tab,p.id)}
             </div>}
           </div>)}
       </div>
       {list&&list.pages>1&&<div className="friendsTabs"><button disabled={page===1} onClick={()=>{show(undefined);setPage(page-1)}}>Trước</button>
         {page} / {list.pages}<button disabled={page===list.pages} onClick={()=>{show(undefined);setPage(page+1)}}>Sau</button></div>}
     </div>
   </dialog>,document.body)}
 </>
}
