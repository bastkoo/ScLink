import Loading from './Loading'
import {useEffect, useState, useRef, type ReactNode} from 'react'
import {Heart, MessageCircle, VenetianMask, UserRound, X} from 'lucide-react'
import {api, message, types, type Entry, type CommentItem, type Post, type Page} from './feedApi'
import {sections} from './navigation'
import Editor from './Editor'
import RichText from './RichText'

function Like({item,comment=false}:{item:Entry;comment?:boolean}){
 const [state,setState]=useState({likes:item.likes,liked:item.liked})
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function toggle(){
   setBusy(true);setError('')
   try{
     const path=(comment?'comments/':'posts/')+item.id+'/like'
     setState(await api<typeof state>(path,state.liked?'DELETE':'PUT'))
   }catch(e){setError(message(e))}
   finally{setBusy(false)}
 }
 return <><button className="like" type="button" disabled={busy} aria-pressed={state.liked} onClick={toggle}
   aria-label={(state.liked?'Bỏ thích ':'Thích ')+(comment?'bình luận':'bài viết')+', '+state.likes+' lượt thích'}>
   <Heart size={18} fill={state.liked?'currentColor':'none'}/>{state.likes}</button>
   {error&&<small role="alert">{error}</small>}</>
}

function By({item,kind}:{item:Entry;kind?:number}){
 const Icon=item.author==='Ẩn danh'?VenetianMask:UserRound
 return <div className="by"><span className="portrait"><Icon size={20}/></span>
 <div><b>{item.author}</b><small>{new Date(item.created_at).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'})}</small></div>
 {kind&&<span className={'badge b'+kind}>{sections[kind]}</span>}</div>
}

function List<T extends Entry>({url,render,empty}:{url:string;render:(item:T)=>ReactNode;empty:string}){
 const [rows,setRows]=useState<T[]>([])
 const [more,setMore]=useState(false)
 const [error,setError]=useState('')
 const [pending,setPending]=useState(true)
 const [cursor,setCursor]=useState(0)
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
   const control=new AbortController()
   const timer=setTimeout(()=>{
     const suffix=cursor?(url.includes('?')?'&':'?')+'before='+cursor:''
     api<Page<T>>(url+suffix,'GET',undefined,control.signal).then(data=>{
       if(control.signal.aborted)return
       setRows(prev=>cursor?[...prev,...data.items]:data.items)
       setMore(data.more)
     }).catch(e=>{if(!control.signal.aborted)setError(message(e))})
       .finally(()=>{if(!control.signal.aborted)setPending(false)})
   },url.includes('q=')?250:0)
   return ()=>{clearTimeout(timer);control.abort()}
 },[url,cursor,retry])
 return <>
   {rows.map(render)}
   {error?<div role="alert">{error}<button onClick={()=>{setPending(true);setError('');setRetry(retry+1)}}>Thử lại</button></div>
    :pending?<div className="listState"><Loading/></div>
    :!rows.length?<p className="listState">{empty}</p>
    :more&&<button className="more" onClick={()=>{setPending(true);setCursor(rows[rows.length-1].id)}}>Xem thêm</button>}
 </>
}

function Discussion({url,initial=[],count,parent,onAdded,depth=0,composer=false}:{
 url:string;initial?:CommentItem[];count:number;parent?:CommentItem;onAdded:()=>void;depth?:number;composer?:boolean
}){
 const [items,setItems]=useState(initial)
 const [total,setTotal]=useState(count)
 const [shown,setShown]=useState(parent?0:2)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [responding,setResponding]=useState(false)
 const remaining=Math.max(0,total-Math.min(shown,items.length))
 async function expand(){
   if(items.length>shown){
     setShown(items.length)
     return
   }
   setBusy(true);setError('')
   try{
     const params=new URLSearchParams()
     if(parent)params.set('parent_id',String(parent.id))
     if(items.length)params.set('before',String(items[items.length-1].id))
     const result=await api<Page<CommentItem>>(url+'?'+params)
     setItems(prev=>[...prev,...result.items])
     setShown(prev=>prev+result.items.length)
     if(!result.more)setTotal(items.length+result.items.length)
   }catch(e){setError(message(e))}
   finally{setBusy(false)}
 }
 async function send(body:FormData){
   if(parent)body.set('parent_id',String(parent.id))
   const item=await api<CommentItem>(url,'POST',body)
   setItems(prev=>[item,...prev])
   setTotal(n=>n+1)
   setShown(n=>parent||n>2?n+1:2)
   setResponding(false)
   onAdded()
 }
 return <>
   {parent&&<div className="commentTools">
     <Like item={parent} comment/>
     <button aria-expanded={responding} onClick={()=>setResponding(!responding)}>{responding?'Hủy':'Trả lời'}</button>
   </div>}
   {(composer||responding)&&<div className="commentBox">
     {parent&&<small>Đang trả lời <b>{parent.author}</b></small>}
     <Editor comment onSend={send}/>
   </div>}
   {items.slice(0,shown).map(item=><div key={item.id} className={'comment'+(parent?' nested':'')+(depth>2?' compact':'')}>
     <By item={item}/>
     <RichText text={item.content}/>
     <Discussion url={url} count={item.replies} parent={item} depth={depth+1} onAdded={onAdded}/>
   </div>)}
   {error&&<p role="alert">{error}</p>}
   {remaining>0&&<button className="showComments" disabled={busy} onClick={expand}>
     {busy?<Loading/>:parent?'Xem thêm phản hồi ('+remaining+')':'Xem thêm bình luận ('+remaining+')'}
   </button>}
   {shown>(parent?0:2)&&items.length>0&&<button className="showComments" onClick={()=>setShown(parent?0:2)}>Thu gọn</button>}
 </>
}

function Thread({post}:{post:Post}){
 const [open,setOpen]=useState(false)
 const [added,setAdded]=useState(0)
 const [photo,setPhoto]=useState('')
 const viewer=useRef<HTMLDialogElement>(null)
 const url='posts/'+post.id+'/comments'
 return <article>
   <By item={post} kind={types.indexOf(post.type)}/>
   {post.title&&<p>{post.title}</p>}
   <RichText text={post.content} images={post.images} zoom={src=>{setPhoto(src);viewer.current?.showModal()}}/>
   {post.images.length>0&&<dialog className="viewer" ref={viewer}><button aria-label="Đóng ảnh" onClick={()=>viewer.current?.close()}><X/></button>
     {photo&&<img src={photo} alt="Ảnh phóng to"/>}</dialog>}
   <div className="actions"><Like item={post}/><button aria-expanded={open} onClick={()=>setOpen(!open)}>
     <MessageCircle size={18}/>{post.comments+added} bình luận</button></div>
   <Discussion url={url} count={post.roots} initial={post.preview} composer={open} onAdded={()=>setAdded(n=>n+1)}/>
 </article>
}

export default function Feed({query,tab}:{query:string;tab:number}){
 const params=new URLSearchParams()
 if(query.trim())params.set('q',query.trim())
 if(tab)params.set('type',types[tab])
 const url='posts?'+params.toString()
 return <List<Post> key={url} url={url} render={post=><Thread key={post.id} post={post}/>}
   empty={query?'Không có bài viết phù hợp.':'Chưa có bài viết. Hãy là người đầu tiên chia sẻ!'}/>
}
