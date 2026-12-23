import {successToast,errorToast} from './feedback'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Flag,X} from 'lucide-react'
import {api,message} from './feedApi'
import './reports.css'

export default function ReportButton({post,comment}:{post:number;comment?:number}){
 const ref=useRef<HTMLDialogElement>(null)
 const [busy,lock]=useState(false)
 const [open,show]=useState(false)

 useEffect(()=>{if(open)ref.current?.showModal()},[open])
 return <>
   <button onClick={e=>{
     e.currentTarget.closest('details')!.open=false
     show(true)
   }}><Flag size={16}/>Báo cáo</button>
   {open&&createPortal(<dialog onClose={()=>show(false)} ref={ref} className="reportDialog" aria-label="Gửi báo cáo" onCancel={e=>{if(busy)e.preventDefault()}}>
     <div><strong>Báo cáo {comment?'bình luận':'bài viết'}</strong>
       <button disabled={busy} aria-label="Đóng báo cáo" onClick={()=>ref.current?.close()}><X size={18}/></button></div>
     <form onSubmit={async e=>{
       e.preventDefault()
       const form=e.currentTarget
       lock(true)
       try{
         await api('reports','POST',{post_id:post,comment_id:comment,reason:new FormData(form).get('reason')})
         ref.current?.close();show(false);successToast('Đã gửi báo cáo đến ban kiểm duyệt.')
       }catch(e){errorToast(message(e))}finally{lock(false)}
     }}>
       <label>Lý do báo cáo<textarea name="reason" rows={5} required maxLength={1000} placeholder="Mô tả vấn đề bạn gặp phải…"/></label>

       <button disabled={busy} className="primary">{busy?'Đang gửi…':'Gửi báo cáo'}</button>
     </form>
   </dialog>,document.body)}
 </>
}
