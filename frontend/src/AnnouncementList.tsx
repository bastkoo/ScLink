import {cachedRead} from './queries'
import {successToast,errorToast} from './feedback'
import {useEffect,useRef,useState} from 'react'
import {ChevronRight,Pencil,Trash2} from 'lucide-react'
import {api,message} from './feedApi'
import {local} from './usePortal'
import PageNav from './PageNav'
import Loading from './Loading'
import './announcementList.css'

type Notice={id:number;title:string;content:string;created_at:string;display_until?:string|null}
type Page={data:Notice[];last_page:number;total:number}
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})
export default function AnnouncementList({admin=false,version=0}:{admin?:boolean;version?:number}){
 const [page,change]=useState(()=>admin?1:Math.max(1,Number.parseInt(new URLSearchParams(location.search).get('page')||'1',10)||1))
 const [result,setResult]=useState<Page>()
 const [editing,edit]=useState<Notice>()
 const [error,fail]=useState('')

 const [busy,lock]=useState(false)
 const [retry,refresh]=useState(0)
 const top=useRef<HTMLDivElement>(null)
 const form=useRef<HTMLFormElement>(null)
 useEffect(()=>{
   if(editing){
     form.current?.scrollIntoView?.({block:'start'})
     form.current?.querySelector('input')?.focus({preventScroll:true})
   }
 },[editing])
 const base=admin?'admin/announcements':'announcements'
 useEffect(()=>{
   const ctrl=new AbortController()
   const url=base+'?page='+page
   const task=admin?api<Page>(url,'GET',undefined,ctrl.signal):cachedRead('news',url,300_000,signal=>api<Page>(url,'GET',undefined,signal))
   task.then(d=>{
     if(ctrl.signal.aborted)return
     if(page>d.last_page){change(d.last_page);return}
     setResult(d)
     if(!admin)window.history.replaceState(null,'','/thong-bao?page='+page)
   }).catch(e=>{if(!ctrl.signal.aborted)fail(message(e))})
   return ()=>ctrl.abort()
 },[page,version,retry,base,admin])
 function jump(n:number){
   if(n===page)return
   setResult(undefined);change(n);fail('')
   top.current?.scrollIntoView?.({block:'start'})
 }
 async function update(method:string,id?:number,body?:FormData){
   if(busy)return
   lock(true);fail('')
   try{
     await api(base+(id?'/'+id:''),method,body)
     if(method!=='DELETE'||editing?.id===id){edit(undefined);form.current?.reset()}
     successToast(method==='DELETE'?'Đã xóa thông báo.':id?'Đã cập nhật thông báo.':'Đã đăng thông báo.')
     if(method==='POST'&&!id)change(1)
     refresh(n=>n+1)
     window.dispatchEvent(new Event('announcements-change'))
   }catch(e){errorToast(message(e))}
   finally{lock(false)}
 }
 return <div className="noticeArchive">
   {admin&&<form key={editing?.id??0} ref={form} onSubmit={e=>{
     e.preventDefault()
     const body=new FormData(e.currentTarget)
     if(editing)body.set('_method','PUT')
     void update('POST',editing?.id,body)
   }}>
     <h3>{editing?'Chỉnh sửa thông báo':'Thông báo mới'}</h3>
     <label>Tiêu đề<input required name="title" maxLength={255} defaultValue={editing?.title}/></label>
     <label>Nội dung<textarea required rows={5} name="content" maxLength={5000} defaultValue={editing?.content}/></label>
     <label>Ngày kết thúc hiển thị (không bắt buộc)<input type="date" name="display_until" min={editing?undefined:today()} defaultValue={editing?.display_until??''}/></label>
     <small>Chọn ngày để ghim đến hết ngày đó theo giờ Việt Nam. Để trống để chỉ hiển thị trong danh sách.</small>
     <div className="noticeTools"><button disabled={busy} className="primary">{editing?'Lưu thay đổi':'Đăng thông báo'}</button>
       {editing&&<button type="button" disabled={busy} onClick={()=>{edit(undefined);fail('')}}>Hủy sửa</button>}</div>
   </form>}

   {error&&<p role="alert">{error} <button onClick={()=>{fail('');refresh(n=>n+1)}}>Tải lại</button></p>}
   <div ref={top} className="archiveHead"><h2>{admin?'Thông báo đã đăng':'Tất cả thông báo'}</h2><small>{result?.total}</small></div>
   {!result?!error&&<Loading/>:<>
     {!result.data?.length&&<p>Chưa có thông báo.</p>}
     {result.data?.map(n=><div key={n.id} className="archiveEntry">
       <a href={'/thong-bao/'+n.id}>
         <small>{local(n.created_at)}{admin&&n.display_until&&(n.display_until<today()?' · Đã hết hạn':' · Ghim đến '+n.display_until.split('-').reverse().join('/'))}</small>
         <strong>{n.title}</strong><p>{n.content}</p>
       </a>
       {admin?<div className="noticeTools">
         <button disabled={busy} onClick={()=>{edit(n);fail('')}}><Pencil size={15}/> Sửa</button>
         <button className="removeNotice" disabled={busy} onClick={()=>{if(window.confirm('Xóa thông báo “'+n.title+'”? Thao tác này không thể hoàn tác.'))void update('DELETE',n.id)}}><Trash2 size={15}/> Xóa</button>
       </div>:<ChevronRight size={18}/>}
     </div>)}
     <PageNav page={page} max={result.last_page} change={jump}/>
   </>}
 </div>
}
