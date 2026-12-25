import {successToast,errorToast} from './feedback'
import {useEffect,useState} from 'react'
import {TriangleAlert,X} from 'lucide-react'
import PageNav from './PageNav'
import Loading from './Loading'
import RichText from './RichText'
import Attachments from './Attachments'
import {api,message} from './feedApi'
import {local} from './usePortal'
import './reports.css'

const decisions={valid:'Hợp lệ',removed:'Đã gỡ',duplicate:'Nội dung đã được gỡ',warn:'Đã cảnh cáo'}
type Row={id:number;post_id:number;comment_id:number|null;author_id:number|null;author:string|null;reporter_id:number|null;reporter:string|null;warning_count:number;warning_number:number|null;created_at:string;reason:string;content:string;current_content:string;images:string[];title:string;removed:boolean;decision:keyof typeof decisions|null;reviewer:string;reviewed_at:string;post_type:string}
type Result={data:Row[];last_page:number;total:number}
function person(id:number|null,name:string|null){
 return id?<a href={'/trang-ca-nhan/'+id}>@{name}</a>:'Khách'
}
export default function Reports({version}:{version:number}){
 const [history,toggle]=useState(false)
 const [page,change]=useState(1)
 const [data,setData]=useState<Result>()
 const [busy,lock]=useState(false)
 const [error,fail]=useState('')

 const [retry,refresh]=useState(0)
 useEffect(()=>{
   const ctrl=new AbortController()
   api<Result>('admin/reports?history='+Number(history)+'&page='+page,'GET',undefined,ctrl.signal).then(d=>{
     if(ctrl.signal.aborted)return
     if(page>d.last_page){change(d.last_page);return}
     setData(d)
   }).catch(e=>{if(!ctrl.signal.aborted)fail(message(e))})
   return ()=>ctrl.abort()
 },[history,page,version,retry])
 async function decide(r:Row,decision:'warn'|'valid'){
   if(busy)return
   if(decision==='warn'&&!window.confirm(r.author?'Gỡ nội dung và gửi cảnh cáo đến @'+r.author+'?':'Gỡ nội dung của khách? Không có tài khoản để nhận cảnh cáo.'))return
   lock(true);fail('')
   try{
     const result=await api<{warning_count:number|null}>('admin/reports/'+r.id,'POST',{decision})
     successToast(decision==='valid'?'Đã xác nhận nội dung hợp lệ.':result.warning_count?'Đã gửi cảnh cáo thành công.':'Đã gỡ nội dung của khách.')
     setData(undefined)
   }catch(e){errorToast(message(e))}
   finally{lock(false);refresh(v=>v+1)}
 }
 return <section className="reports">
   <div className="reportTabs">{['Chờ xử lý','Đã xử lý'].map((title,i)=><button key={title} disabled={busy} aria-pressed={history===!!i} onClick={()=>{
     if(history===!!i)return
     toggle(!!i);change(1);setData(undefined);fail('')
   }}>{title}{history===!!i&&data?' ('+data.total+')':''}</button>)}</div>

   {error&&<p role="alert">{error}</p>}
   {!data?!error&&<Loading/>:<>
     {!data.data.length&&<p>Không có báo cáo.</p>}
     {data.data.map(r=><article key={r.id}>
       <small>#{r.id} · {local(r.created_at)} · {r.comment_id?'Bình luận #'+r.comment_id+' · ':''}Bài #{r.post_id}</small>
       <p>Người báo cáo {person(r.reporter_id,r.reporter)}</p>
       <p className="reportReason">{r.reason}</p>
       <div className="reportContent">
         <b>{r.comment_id?'Bình luận':r.post_type==='qa'?'Câu hỏi':'Bài viết'} của {person(r.author_id,r.author)}</b>
         {r.title&&<h4>{r.title}</h4>}
         <RichText text={r.content}/>
         <Attachments images={r.images}/>
         {r.current_content!==r.content&&<><b>Nội dung sau chỉnh sửa</b><RichText text={r.current_content}/></>}
       </div>
       <div className="reportActions">
         {r.author_id&&<strong>{r.warning_count} lần cảnh cáo</strong>}
         {r.decision?<small>{decisions[r.decision]} {r.warning_number?'lần '+r.warning_number:''} · @{r.reviewer} · {local(r.reviewed_at)}</small>:<>
           {r.removed?<small>Đã gỡ nội dung</small>:<button className="warnAuthor" disabled={busy} onClick={()=>decide(r,'warn')}><TriangleAlert size={17}/>{r.author?'Gửi cảnh cáo':'Gỡ nội dung'}</button>}
           <button disabled={busy} onClick={()=>decide(r,'valid')}><X size={17}/>{r.removed?'Đóng báo cáo':'Hợp lệ'}</button>
         </>}
       </div>
     </article>)}
     <PageNav page={page} max={data.last_page} change={change}/>
   </>}
 </section>
}
