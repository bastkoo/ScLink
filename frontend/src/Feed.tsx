import {useBoardRead} from './useBoardRead'
import {successToast,errorToast} from './feedback'
import ReportButton from './ReportButton'
import RoleLabel from './RoleLabel'
import PageNav from './PageNav'
import MailHeart from './MailHeart'
import {PartyHat} from './Birthday'
import Attachments from './Attachments'
import Loading from './Loading'
import {useEffect, useRef, useState, type ReactNode} from 'react'
import {Ellipsis,Pencil,Trash2,Heart, MessageCircle, UserRound, ArrowUpRight} from 'lucide-react'
import {api, message, types, type Entry, type CommentItem, type Post, type Page} from './feedApi'
import './composer.css'
import {paths} from './navigation'
import Editor from './LazyEditor'
import RichText from './RichText'

function Like({item,comment=false}:{item:Entry;comment?:boolean}){
 const [state,setState]=useState({likes:item.likes,liked:item.liked})
 const [busy,setBusy]=useState(false)
 async function toggle(){
   setBusy(true)
   const previous=state
   setState({liked:!previous.liked,likes:previous.likes+(previous.liked?-1:1)})
   try{
     const path=(comment?'comments/':'posts/')+item.id+'/like'
     setState(await api<typeof state>(path,state.liked?'DELETE':'PUT'))
     successToast(state.liked?'Đã bỏ thích.':'Đã thích.')
   }catch(e){setState(previous);errorToast(message(e))}
   finally{setBusy(false)}
 }
 return <><button className="like" type="button" disabled={busy||!item.can_like} title={item.can_like?undefined:"Cần đăng nhập và chỉ được thích nội dung của người khác"} aria-pressed={state.liked} onClick={toggle}
   aria-label={(state.liked?'Bỏ thích ':'Thích ')+(comment?'bình luận':'bài viết')+', '+state.likes+' lượt thích'}>
   <Heart size={18} fill={state.liked?'currentColor':'none'}/>{state.likes}</button>
   </>
}

function By({item}:{item:Entry}){
 const Icon=item.author==='SchoLink CONFESSTIONS'||item.author==='Ẩn danh'?MailHeart:UserRound
 return <div className="by"><span className="portrait">{item.avatar?<img src={item.avatar.startsWith('/api/v1/media/cloud/')?item.avatar+'?thumb=1':item.avatar} loading="lazy" decoding="async" alt=""/>:<Icon size={20}/>}{item.birthdayToday&&<PartyHat/>}</span>
 <div><b className={item.author==='SchoLink CONFESSTIONS'?'confessionName':undefined}>{item.profile_id?<a href={'/trang-ca-nhan/'+item.profile_id}>{item.author}</a>:item.author}{item.club?.logo&&<a className="clubPin" href={'/clb/'+item.club.id} title={item.club.name}><img src={item.club.logo} alt={item.club.name}/></a>}<RoleLabel role={item.role_label}/></b><small>{new Date(item.created_at).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'})}</small></div>
</div>
}

export function List<T extends Entry>({url,render,empty,numbered=false}:{url:string;numbered?:boolean;render:(item:T)=>ReactNode;empty:string}){
 const [page,setPage]=useState(1)
 const [max,setMax]=useState(1)
 const start=useRef<HTMLDivElement>(null)
 const sentinel=useRef<HTMLButtonElement>(null)
 const [rows,setRows]=useState<T[]>([])
 const [more,setMore]=useState(false)
 const [error,setError]=useState('')
 const [pending,setPending]=useState(true)
 const [cursor,setCursor]=useState('')
 const nextCursor=useRef('')
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
   const control=new AbortController()
   const timer=setTimeout(()=>{
     const suffix=numbered&&page>1?'&page='+page:cursor?(url.includes('?')?'&':'?')+cursor:''
     api<Page<T>&{last_page?:number;cursor?:string}>(url+suffix,'GET',undefined,control.signal).then(data=>{
       if(control.signal.aborted)return
       nextCursor.current=data.cursor?'cursor='+encodeURIComponent(data.cursor):''
       setRows(prev=>cursor?[...prev,...data.items]:data.items)
       setMax(data.last_page??1)
       setMore(data.more)
     }).catch(e=>{if(!control.signal.aborted)setError(message(e))})
       .finally(()=>{if(!control.signal.aborted)setPending(false)})
   },url.includes('q=')?250:0)
   return ()=>{clearTimeout(timer);control.abort()}
 },[url,cursor,retry,page,numbered])
 useEffect(()=>{
   const button=sentinel.current
   if(!button||!window.IntersectionObserver)return
   const observer=new IntersectionObserver(entries=>{
     if(entries.some(entry=>entry.isIntersecting))button.click()
   })
   observer.observe(button)
   return ()=>observer.disconnect()
 },[more,pending,error,rows])
 function change(n:number){
   if(page===n)return
   start.current?.scrollIntoView({block:'start'})
   setPending(true);setPage(n);setRows([])
 }
 return <>
   {numbered&&<div className="pageStart" ref={start}/>}
   {rows.map(render)}
   {error?<div role="alert">{error}<button onClick={()=>{setPending(true);setError('');setRetry(retry+1)}}>Thử lại</button></div>
    :pending?<div className="listState"><Loading/></div>
    :!rows.length?<p className="listState">{empty}</p>
    :numbered?<PageNav page={page} max={max} change={change}/>
    :more&&<button ref={sentinel} className="more" onClick={()=>{setPending(true);setCursor(nextCursor.current||'before='+rows[rows.length-1].id)}}>Xem thêm</button>}
 </>
}

function replyLevel(level:number,participants:string[],author:string){
 const next=participants.includes(author)||participants.length>=3?participants:[...participants,author]
 const indent=level<3&&(level===1||next.length>participants.length)
 return {participants:next,level:indent?level+1:level}
}

function CommentBody({item,post,parent,onRemoved}:{onRemoved:(p:Post)=>void;item:CommentItem;post:number;parent?:CommentItem}){
 const [editing,edit]=useState(false)
 const [content,save]=useState(item.content)
 const [busy,lock]=useState(false)

 const path='comments/'+item.id
 async function remove(){
   if(!window.confirm('Xóa bình luận này? Các phản hồi sẽ được giữ lại.'))return
   lock(true)
   try{
     onRemoved(await api<Post>(path,'DELETE'))
     successToast('Đã xóa bình luận.')
     window.dispatchEvent(new Event('daily-refresh'))
   }catch(e){errorToast(message(e));lock(false)}
 }
 return <>
   <div className="postHeading">
     <By item={item}/>
     {!editing&&<details className="postTools" onBlur={e=>{
       if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false
     }} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.open=false}}>
       <summary aria-label="Tùy chọn bình luận"><Ellipsis size={20}/></summary>
       <div>
         {item.can_manage&&<button onClick={()=>{edit(true)}}><Pencil size={16}/>Chỉnh sửa</button>}
         <ReportButton post={post} comment={item.id}/>
         {item.can_manage&&<button disabled={busy} onClick={remove}><Trash2 size={16}/>Xóa bình luận</button>}
       </div>
     </details>}
   </div>
   {parent&&<small className="replyTarget">Trả lời {parent.author}</small>}

   {editing?<div className="postEdit">
     <Editor comment initial={{content,images:[]}} onSend={async body=>{
       const result=await api<{content:string}>(path,'PATCH',{content:body.get('content')})
       save(result.content);edit(false);successToast('Đã sửa bình luận.')
     }}/>
     <button onClick={()=>edit(false)}>Hủy chỉnh sửa</button>
   </div>:<RichText text={content}/>}
 </>
}

function Discussion({url,onRemoved,postId,initial=[],count,parent,onAdded,participants=[],level=0,composer=false,focus=[]}:{
 onRemoved:(p:Post)=>void;postId:number;url:string;focus?:CommentItem[];initial?:CommentItem[];count:number;parent?:CommentItem;onAdded:()=>void;participants?:string[];level?:number;composer?:boolean
}){
 const pinned=focus[0]
 const [items,setItems]=useState(initial)
 const [total,setTotal]=useState(count)
 const [shown,setShown]=useState(parent?0:2)
 const [busy,setBusy]=useState(false)
 const [responding,setResponding]=useState(false)
 const visible=items.slice(0,shown)
 const extra=pinned&&!visible.some(item=>item.id===pinned.id)
 const remaining=Math.max(0,total-visible.length-(extra?1:0))
 async function expand(){
   if(items.length>shown){
     setShown(items.length)
     return
   }
   setBusy(true)
   try{
     const params=new URLSearchParams()
     if(parent)params.set('parent_id',String(parent.id))
     if(items.length)params.set('before',String(items[items.length-1].id))
     const result=await api<Page<CommentItem>>(url+'?'+params)
     setItems(prev=>[...prev,...result.items])
     setShown(prev=>prev+result.items.length)
     if(!result.more)setTotal(items.length+result.items.length)
   }catch(e){errorToast(message(e))}
   finally{setBusy(false)}
 }
 async function send(body:FormData){
   if(parent)body.set('parent_id',String(parent.id))
   const item=await api<CommentItem>(url,'POST',body)
   setItems(prev=>[item,...prev])
   setTotal(n=>n+1)
   setShown(n=>parent||n>2?n+1:2)
   setResponding(false)
   successToast(parent?'Đã gửi phản hồi.':'Đã gửi bình luận.')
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
   {(extra?[pinned,...visible]:visible).map(item=>{
     const branch=replyLevel(level,participants,item.participant)
     const indent=level>0&&branch.level>level
     return <div key={item.id} id={'comment-'+item.id} className={'comment'+(pinned?.id===item.id&&focus.length===1?' focused':'')+(indent?' nested':'')}>
     <CommentBody item={item} parent={parent} post={postId} onRemoved={onRemoved}/>
     <Discussion postId={postId} onRemoved={onRemoved} url={url} count={item.replies} parent={item} focus={pinned?.id===item.id?focus.slice(1):[]} {...branch} onAdded={onAdded}/>
   </div>})}

   {remaining>0&&<button className="showComments" disabled={busy} onClick={expand}>
     {busy?<Loading/>:parent?'Xem thêm phản hồi ('+remaining+')':'Xem thêm bình luận ('+remaining+')'}
   </button>}
   {shown>(parent?0:2)&&items.length>0&&<button className="showComments" onClick={()=>setShown(parent?0:2)}>Thu gọn</button>}
 </>
}

export function Thread({post:original,detail=false}:{post:Post;detail?:boolean}){
 const [revision,setRevision]=useState<Post>()
 const post=revision??original
 const bodyRef=useBoardRead(original.track_read?post.id:null)
 const [editing,setEditing]=useState(false)
 const [deleted,setDeleted]=useState(false)
 const [deleting,setDeleting]=useState(false)

 async function remove(){
   if(!window.confirm('Xóa bài viết này? Bài viết và toàn bộ bình luận sẽ không còn hiển thị.'))return
   setDeleting(true)
   try{
     await api('posts/'+post.id,'DELETE')
     setDeleted(true);successToast('Đã xóa bài viết.')
     window.dispatchEvent(new Event('daily-refresh'))
   }catch(e){errorToast(message(e))}
   finally{setDeleting(false)}
 }
 const [open,setOpen]=useState(()=>detail&&new URLSearchParams(location.search).has('reply'))
 const [added,setAdded]=useState(0)
 const [discussionVersion,reset]=useState(0)
 const url='posts/'+post.id+'/comments'
 const target=detail?new URLSearchParams(location.search).get('comment'):null
 const [focus,setFocus]=useState<CommentItem[]>([])
 const [missing,setMissing]=useState(false)
 useEffect(()=>{
   if(!target||!/^\d+$/.test(target))return
   const ctrl=new AbortController()
   api<CommentItem[]>(url+'/'+target+'/context','GET',undefined,ctrl.signal)
     .then(data=>{if(!ctrl.signal.aborted)setFocus(data)})
     .catch(()=>{if(!ctrl.signal.aborted)setMissing(true)})
   return ()=>ctrl.abort()
 },[url,target])
 useEffect(()=>{
   if(focus.length)document.getElementById('comment-'+target)?.scrollIntoView({block:'center'})
 },[focus,target])
 if(deleted)return null
 return <article className="thread">
   <div ref={bodyRef} className="postBody">
   <div className="postHeading">
     <By item={post}/>
     {!editing&&<details className="postTools" onBlur={e=>{
       if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false
     }} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.open=false}}>
       <summary aria-label="Tùy chọn bài viết"><Ellipsis size={21}/></summary>
       <div>
         {original.can_manage&&<button disabled={deleting} onClick={()=>{setEditing(true)}}><Pencil size={16}/>Chỉnh sửa</button>}
         <ReportButton post={post.id}/>
         {original.can_manage&&<button disabled={deleting} onClick={remove}><Trash2 size={16}/>Xóa bài viết</button>}
       </div>
     </details>}
   </div>

   {editing?<div className="postEdit">
     <Editor initial={post} page={types.indexOf(post.type)} onSend={async body=>{
       const saved=await api<Post>('posts/'+post.id,'POST',body)
       setRevision(saved);setEditing(false);successToast('Đã cập nhật bài viết.')
       window.dispatchEvent(new Event('daily-refresh'))
     }}/>
     <button type="button" onClick={()=>setEditing(false)}>Hủy chỉnh sửa</button>
   </div>:<>
   {!detail?
     <a href={paths[types.indexOf(post.type)]+'/'+post.id} className="questionLink">
       {post.title&&<p>{post.title}</p>}
       <RichText text={post.content}/>
     </a>:<>
       {post.title&&<p>{post.title}</p>}
       <RichText text={post.content}/>
     </>}
   <Attachments images={post.images}/>
   {post.type==='qa'&&post.grade&&post.subject&&<div className="questionTags">
     <span>Lớp {post.grade}</span><span>{post.subject}</span>
   </div>}
   {!detail&&<a className="questionLink postReadMore" href={paths[types.indexOf(post.type)]+'/'+post.id}>
       <span>Xem chi tiết {post.type==='qa'?'câu hỏi':'bài viết'} <ArrowUpRight size={16}/></span>
   </a>}
   </>}
   <div className="actions"><Like item={post}/><button aria-expanded={open} onClick={()=>setOpen(!open)}>
     <MessageCircle size={18}/>{open?'Đóng ô nhập':'Bình luận'}</button></div>
   </div>
   {missing&&<p role="alert">Không tìm thấy bình luận này.</p>}
   {(post.comments+added>0||open||focus.length>0)&&<section className="discussion" aria-label="Bình luận">
   <h3><MessageCircle size={16}/> Bình luận <span>{post.comments+added}</span></h3>
   <Discussion key={discussionVersion} postId={post.id} onRemoved={updated=>{
     setRevision(updated);setAdded(0);setFocus([]);reset(n=>n+1)
   }} url={url} count={post.roots} initial={post.preview} focus={focus} composer={open} onAdded={()=>setAdded(n=>n+1)}/>
   </section>}
 </article>
}

export default function Feed({query,tab}:{query:string;tab:number}){
 const params=new URLSearchParams()
 const post=location.pathname==='/'?null:new URLSearchParams(location.search).get('post')
 if(query.trim())params.set('q',query.trim())
 else if(post)params.set('post',post)
 if(tab===2)params.set('board','1')
 params.set('type',types[tab]||'qa')
 const url='posts?'+params.toString()
 return <List<Post> numbered={params.get('type')==='qa'} key={url} url={url} render={post=><Thread key={post.id} post={post}/>}
   empty={query?'Không có bài viết phù hợp.':'Chưa có bài viết. Hãy là người đầu tiên chia sẻ!'}/>
}
