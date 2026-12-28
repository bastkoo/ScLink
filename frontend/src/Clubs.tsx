import {cachedRead,client} from './queries'
import {thumbnail} from './thumbnail'
import {successToast,errorToast,redirectWithSuccess} from './feedback'
import ClubRewards from './ClubRewards'
import ClubMeeting from './ClubMeeting'
import Editor from './LazyEditor'
import RichText from './RichText'
import Attachments from './Attachments'
import './feed.css'
import './composer.css'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Paperclip,UserPlus,Send,ArrowLeft,Ellipsis,Newspaper,PenLine,UserRound,UsersRound,Settings2,CircleAlert,X,Crown,Flame,Users,Plus,Search,ShieldCheck,ImagePlus,Gift,Trophy} from 'lucide-react'
import {api,message} from './feedApi'
import Loading from './Loading'
import PageNav from './PageNav'
import SchIcon from './SchIcon'
import './clubs.css'
import './clubDetail.css'

export type Club={id:number;name:string;logo:string|null;description:string;members:number;score:number;approval:boolean}
type Member={id:number;username:string;full_name:string|null;avatar:string|null;seat:number;deputy:number|null}
type Page<T>={data:T[];last_page:number}
export type Data={year:number;beans:number[];rewards_sch:number[];manage:boolean;me:number|null;mine:number|null;threshold:number;sch:number;settings:boolean;gift:boolean;
 top:Club[];directory:Page<Club>;club:Club;members:Member[];pending:string|null;
 queue?:{kind:string;user_id:number;username:string}[]
 posts:Page<{edited_at?:string|null;comments?:{id:number;user_id:number;username:string;full_name:string|null;content:string}[];images:string[];id:number;content:string;username:string;user_id:number;created_at:string}>}
const fmt=(n:number)=>Number(n).toLocaleString('vi-VN')
const login=()=>window.dispatchEvent(new Event('scholink-login'))
const url=(id:number)=>'/clb/'+id
const username=(m:Member)=>m.full_name||m.username
export function ClubLogo({club}:{club:Club}){
 return club.logo?<img className="clubPhoto" src={club.logo} alt=""/>:<span className="clubPhoto" title="Chưa có logo"><Users size={24}/></span>
}

function Portrait({m}:{m:Member}){
 return m.avatar?<img className="clubPhoto" alt="" src={thumbnail(m.avatar)}/>:<span className="clubPhoto">{username(m)[0].toUpperCase()}</span>
}

function LogoPicker(){
 const [photo,setPhoto]=useState('')
 const [name,setName]=useState('')
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo)},[photo])
 return <label className="clubUpload">
   {photo?<img className="clubPhoto" src={photo} alt="Logo đã chọn"/>:<ImagePlus/>}
   <span><strong><Paperclip size={16}/>{photo?'Đổi tệp':'Đính kèm logo'}</strong>
     <small>{name||'JPG, PNG hoặc WebP · Tối đa 2 MB'}</small>
   </span>
   <input type="file" name="logo" accept="image/jpeg,image/png,image/webp" required onChange={e=>{
     const file=e.target.files?.[0]
     const invalid=file&&file.size>2*1024*1024
     e.target.setCustomValidity(invalid?'Chọn ảnh có dung lượng tối đa 2 MB.':'')
     setName(invalid?'Ảnh vượt quá 2 MB. Hãy chọn lại.':file?.name??'')
     setPhoto(file&&!invalid?URL.createObjectURL(file):'')
   }}/>
 </label>
}

function ClubForm({submit}:{submit:(e:FormEvent<HTMLFormElement>)=>void}){
 return <form className="clubForm newClub" onSubmit={submit}>
   <LogoPicker/>
   <label>Tên câu lạc bộ<input name="name" required maxLength={60} placeholder="Ví dụ: CLB Thiên văn"/></label>
   <label>Giới thiệu<textarea name="description" rows={3} maxLength={500} placeholder="CLB của bạn cùng nhau làm gì?"/></label>
   <label>Mời thành viên (không bắt buộc)<input name="invites" maxLength={800} placeholder="Tên đăng nhập, cách nhau bằng dấu phẩy"/></label>
   <fieldset className="clubPolicy"><legend>Cách tham gia</legend>
     <label><input type="radio" name="approval" value="1" defaultChecked/><ShieldCheck size={18}/>Cần duyệt</label>
     <label><input type="radio" name="approval" value="0"/><Users size={18}/>Tham gia ngay</label>
   </fieldset>
   <button className="clubPrimary">Tạo CLB và gửi lời mời</button>
 </form>
}

export default function Clubs({id}:{id?:number}){
 const path=id?'clubs/'+id:'clubs'
 // Show the directory immediately, but always recheck points and membership.
 const [data,setData]=useState<Data|undefined>(()=>id?undefined:client.getQueryData<Data>(['clubs','clubs?page=1&q=']))
 const [page,setPage]=useState(1)
 const [query,setQuery]=useState('')
 const [create,setCreate]=useState(false)
 const [panel,setPanel]=useState<'posts'|'members'|'manage'>('posts')
 const [editing,setEditing]=useState<number|null>(null)
 const [writing,setWriting]=useState(false)
 const [editorReady,setEditorReady]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [revision,refresh]=useState(0)
 const [showRewards,setShowRewards]=useState(false)
 const rules=useRef<HTMLDialogElement>(null)

 useEffect(()=>{
   function changed(){setEditing(null);setData(undefined);setCreate(false);setPanel('posts');setWriting(false);setEditorReady(false);refresh(n=>n+1)}
   window.addEventListener('account-change',changed)
   return ()=>window.removeEventListener('account-change',changed)
 },[])
 useEffect(()=>{
   const ctrl=new AbortController()
   const url=path+'?page='+page+'&q='+encodeURIComponent(query)
   cachedRead('clubs',url,0,signal=>api<Data>(url,'GET',undefined,signal))
     .then(d=>{
       if(ctrl.signal.aborted)return
       setData(d);setError('')
       if(id&&!d.members.some(m=>m.id===d.me&&(m.seat===1||m.deputy))){
         setPanel(prev=>prev==='manage'?'posts':prev)
         setEditorReady(false);setWriting(false)
       }
     })
     .catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[id,path,page,query,revision])
 async function run(action:string,values:Record<string,unknown>|FormData={},success?:string){
   if(busy)return false
   setBusy(true);setError('')
   try{
     const result=await api<{id?:number}>(path,'POST',values instanceof FormData?values:{...values,action})
     if(result.id){redirectWithSuccess(url(result.id),'Đã tạo câu lạc bộ.');return true}

     if(success)successToast(success)
     refresh(n=>n+1)
     return true
   }catch(e){
     errorToast(message(e))
     return false
   }finally{setBusy(false)}
 }
 function submit(action:string,success:string){
   return async(e:FormEvent<HTMLFormElement>)=>{
     e.preventDefault()
     const form=e.currentTarget,body=new FormData(form)
     body.set('action',action)
     if(await run(action,body,success))form.reset()
   }
 }
 function jump(n:number){
   setPage(n)
   document.getElementById('clubRows')?.scrollIntoView({block:'start'})
 }
 const section=data?.club
 const self=data?.members?.find(m=>m.id===data.me)
 const chief=self?.seat===1
 const board=chief||!!self?.deputy
 const canCreate=data&&!data.mine&&data.sch>=data.threshold
 const managing=board&&panel==='manage'
 const pendingCount=data?.queue?.filter(e=>e.kind==='request').length??0
 return <main className={id?'clubs clubDetail':'clubs'}>
   <div className="clubHeading">
     <div className="clubTitle">
       {id?<a href="/clb" className="clubDirectoryLink"><ArrowLeft size={17}/> Tất cả câu lạc bộ</a>:<h1><a href="/clb"><Users/> Câu lạc bộ</a></h1>}
       {data&&<button className="clubInfo" title="Quy định CLB và cách tính điểm" aria-label="Quy định CLB và cách tính điểm" aria-haspopup="dialog" onClick={()=>{setShowRewards(false);rules.current?.showModal()}}><CircleAlert size={27}/></button>}
     </div>
     {data?.mine&&data.mine!==id&&<a className="clubPrimary" href={url(data.mine)}>CLB của tôi</a>}
     {!id&&data&&!data.mine&&<button className="clubPrimary" aria-expanded={create} disabled={!!data.me&&!canCreate} onClick={()=>data.me?setCreate(!create):login()}><Plus size={17}/>{create?'Đóng biểu mẫu':'Tạo CLB'}</button>}
   </div>
   {data&&<dialog className="clubRules clubGuide" ref={rules} aria-labelledby="clubRulesTitle" onClick={e=>{if(e.target===e.currentTarget)rules.current?.close()}}>
     <div>
       <div className="guideHead"><h2 id="clubRulesTitle">{showRewards?'Giải thưởng TOP 20 CLB '+data.year:'Quy định CLB'}</h2>
       <button className="closeRules" aria-label="Đóng" onClick={()=>rules.current?.close()}><X size={19}/></button>
       </div>
       {showRewards?<ClubRewards data={data}/>:<>
       <h3>Tạo và tham gia</h3>
       <p><SchIcon/> Cần ít nhất <strong>{fmt(data.threshold)} Sch</strong> để tạo CLB. Điểm của bạn được giữ nguyên.</p>
       {!!data.me&&<p>Bạn đang có <strong>{fmt(data.sch)} Sch</strong>.</p>}
       <p>Mỗi người chỉ được tham gia một CLB tại một thời điểm. Mỗi CLB có từ 1 đến 15 thành viên.</p>
       <p>Người tạo là chủ nhiệm và có thể bổ nhiệm tối đa 2 phó chủ nhiệm. Chỉ ban chủ nhiệm được đăng bài.</p>
       <h3>Cách xếp hạng Top 20</h3>
       <p>20 CLB có tổng điểm cao nhất được xếp hạng. Chỉ tính điểm phát sinh khi bạn là thành viên.</p>
       <ul>
         <li>Tim từ người ngoài CLB trên bài viết hoặc bình luận cộng <strong>1 điểm CLB</strong>. Mỗi thiết bị đóng góp tối đa 10 điểm mỗi ngày cho mỗi CLB, kể cả Sch từ lượt tim. Tim nội bộ không cộng điểm. Bỏ tim không thu hồi điểm, tim lại không nhận thêm.</li>
         <li>Mỗi Sch nhận được cộng <strong>10 điểm CLB</strong>.</li>
         <li>Điểm được tặng trực tiếp được cộng vào tổng điểm CLB.</li>
       </ul></>}
     </div>
   </dialog>}
   <div className="clubFeedback">{error?<p role="alert">{error} <button onClick={()=>refresh(n=>n+1)}>Tải lại</button></p>:null}</div>
   {!data?!error&&<Loading/>:<fieldset disabled={busy} className="clubContent">
   {!id?<div className="clubGrid">
     <div>
       {create&&canCreate&&<section className="clubBox"><h2><Users size={22}/> Tạo câu lạc bộ</h2><ClubForm submit={submit('create','')}/></section>}
       <section className="clubBox" id="clubRows">
         <h2>Khám phá CLB</h2>
         <form className="clubSearch" onSubmit={e=>{e.preventDefault();setPage(1);setQuery(String(new FormData(e.currentTarget).get('q')).trim())}}>
           <input name="q" aria-label="Tên CLB" maxLength={60} placeholder="Tìm theo tên CLB"/><button aria-label="Tìm CLB"><Search size={18}/></button>
         </form>
         {data.directory.data.map(c=><a className="clubRow" key={c.id} href={url(c.id)}><ClubLogo club={c}/><div><strong>{c.name}</strong><small>{c.members}/15 thành viên · {c.approval?'Cần duyệt':'Tham gia ngay'}</small></div><b><Flame size={16}/>{fmt(c.score)}</b></a>)}
         {!data.directory.data.length&&<p>{query?'Không tìm thấy CLB phù hợp.':'Chưa có câu lạc bộ nào.'}</p>}
         <PageNav page={page} max={data.directory.last_page} change={jump}/>
       </section>
     </div>
     <aside className="clubBox clubRank"><h2><button className="openRewards" aria-haspopup="dialog" onClick={()=>{setShowRewards(true);rules.current?.showModal()}}><Trophy size={22}/> TOP 20 CLB {data.year}<Gift size={18}/></button></h2>
       {data.top.map((c,i)=><a className="clubRow" key={c.id} href={url(c.id)}><em>{i+1}</em><ClubLogo club={c}/><strong>{c.name}</strong><b>{fmt(c.score)}</b></a>)}
       {!data.top.length&&<p>Chưa có CLB xếp hạng.</p>}
     </aside>
   </div>:section&&<>
     <section className="clubIdentity">
       <div className="clubCover">
         <ClubMeeting/>
         <ClubLogo club={section}/>
         <div className="clubHeadingText">
           <h1>{section.name}</h1>
           {section.description&&<p>{section.description}</p>}
           <div className="clubFacts">
             <strong><Flame size={17}/>{fmt(section.score)} điểm CLB</strong>
             <span><Users size={16}/>{section.members}/15 thành viên</span>
             {!data.mine&&<span className="joinPolicy">{section.approval?'Cần duyệt':'Tham gia tự do'}</span>}
           </div>
           <div className="clubJoin">
         {!data.me?<button onClick={login}>Đăng nhập để tham gia</button>:self?!chief&&<button onClick={()=>{if(confirm('Rời CLB này?'))void run('leave',{},'Đã rời CLB.')}}>Rời CLB</button>:data.mine?null:<>
           {data.pending!=='request'&&<button disabled={section.members>=15} onClick={()=>run('join',{},section.approval&&!data.pending?'Đã gửi yêu cầu tham gia.':'Bạn đã gia nhập CLB.')}>{section.members>=15?'Đã đủ thành viên':data.pending?'Chấp nhận lời mời':section.approval?'Xin tham gia':'Tham gia ngay'}</button>}
           {data.pending&&<button onClick={()=>run('decline')}>{data.pending==='invite'?'Từ chối':'Hủy yêu cầu đang chờ'}</button>}
         </>}
           </div>
         </div>
       </div>
       <section className="clubLeaders" aria-label="Ban chủ nhiệm">
         {[1,0,2].map(slot=>{
           const m=data.members.find(m=>slot?m.deputy===slot:m.seat===1)
           const role=slot?'Phó chủ nhiệm':'Chủ nhiệm'
           return <div key={slot} className={slot?'clubDeputy':'clubChair'}>
             {m?<a href={'/trang-ca-nhan/'+m.id}>
               <Portrait m={m}/>
               <div><small>{slot?<ShieldCheck size={15}/>:<Crown size={16}/>}{role}</small><strong>{username(m)}</strong></div>
             </a>:<div className="vacantRole"><span><UserRound size={21}/></span><div><small>{role}</small>Chưa bổ nhiệm</div></div>}
           </div>
         })}
       </section>
     </section>
     <div className="clubTabs" role="group" aria-label="Nội dung CLB">
       <button aria-pressed={panel==='posts'} onClick={()=>setPanel('posts')}><Newspaper size={17}/> Bài viết</button>
       <button aria-pressed={panel==='members'} onClick={()=>setPanel('members')}><UsersRound size={17}/> Thành viên</button>
       {board&&<button aria-pressed={managing} onClick={()=>setPanel('manage')}><Settings2 size={17}/> Quản lý{pendingCount>0&&<b>{pendingCount}</b>}</button>}
     </div>
     <div className="clubGrid" data-panel={panel}>
       <div id="clubRows" hidden={panel!=='posts'}>
         {board&&<details className="clubComposer" open={writing} onToggle={e=>{setWriting(e.currentTarget.open);if(e.currentTarget.open)setEditorReady(true)}}>
           <summary><Portrait m={self!}/><span>Chia sẻ hoạt động của CLB…</span><b>{writing?<><X size={16}/> Thu gọn</>:<><PenLine size={16}/> Viết bài</>}</b></summary>
           {editorReady&&<Editor page={2} club onSend={async body=>{
             body.set('action','post')
             await api(path,'POST',body)
             setPage(1);setWriting(false);refresh(n=>n+1)
           }}/>}
         </details>}
         {data.posts.data.map(post=>{
           const author=data.members.find(m=>m.id===post.user_id)
           return <article className="clubBox clubStory" key={post.id}>
             <a href={'/trang-ca-nhan/'+post.user_id}>
               {author?<Portrait m={author}/>:<span className="clubPhoto">{post.username[0].toUpperCase()}</span>}
               <div><strong>{author?username(author):post.username}</strong>
                 <small>{new Date(post.created_at).toLocaleString('vi-VN',{dateStyle:'medium',timeStyle:'short'})}</small>
               </div>
             </a>
             {editing===post.id?<Editor club page={2} initial={post} onSend={async body=>{
               body.delete('_method')
               body.set('action','edit_post')
               body.set('post_id',String(post.id))
               await api(path,'POST',body)
               setEditing(null);refresh(n=>n+1)
             }}/>:<><RichText text={post.content}/><Attachments images={post.images??[]}/></>}
             <div className="storyTools">
               <strong>Bình luận ({post.comments?.length??0})</strong>
               {post.edited_at&&<small>Đã chỉnh sửa</small>}
               {(board||data.me===post.user_id)&&<>
                 <button type="button" onClick={()=>setEditing(editing===post.id?null:post.id)}>{editing===post.id?'Hủy sửa':'Chỉnh sửa'}</button>
                 <button type="button" disabled={busy} onClick={async()=>{
                   if(window.confirm('Xóa bài viết này và ẩn tất cả bình luận đi kèm?')&&await run('delete_post',{post_id:post.id},'Đã xóa bài viết.')){
                     setEditing(null)
                     if(page>1&&data.posts.data.length===1)setPage(page-1)
                   }
                 }}>Xóa bài</button>
               </>}
             </div>
             {post.comments?.map(c=><div key={c.id} className="storyReply">
               <a href={'/trang-ca-nhan/'+c.user_id}>{c.full_name||c.username}</a>
               <div>{c.content}</div>
             </div>)}
             {self&&<form className="storyResponse" onSubmit={submit('comment','')}>
               <input type="hidden" name="post_id" value={post.id}/>
               <textarea required maxLength={2000} name="content" rows={2} aria-label="Viết bình luận" placeholder="Viết bình luận…"/>
               <button className="primary" disabled={busy}>Gửi</button>
             </form>}
           </article>
         })}
         {!data.posts.data.length&&<section className="clubBox noClubPosts">
           <Newspaper size={28}/><h2>Chưa có bài viết</h2><p>{board?'Hãy viết lời chào đầu tiên đến các thành viên.':'Bài viết của ban chủ nhiệm sẽ xuất hiện tại đây.'}</p>
         </section>}
         <PageNav page={page} max={data.posts.last_page} change={jump}/>
       </div>
       {managing&&<div className="clubControls">
         {chief&&<section className="clubBox clubApproval">
           <div><h2><ShieldCheck size={20}/> Duyệt yêu cầu tham gia</h2>
             <p id="approvalHelp">{section.approval?'Ban chủ nhiệm xét duyệt từng yêu cầu mới.':'Thành viên mới có thể tham gia ngay.'}</p>
           </div>
           <button type="button" className="approvalSwitch" role="switch" aria-label="Duyệt yêu cầu tham gia"
             aria-describedby="approvalHelp" aria-checked={section.approval} onClick={async()=>{
               const approval=!section.approval
               if(await run('approval',{approval})){
                 setData(prev=>prev?{...prev,club:{...prev.club,approval}}:prev)
               }
             }}><span/></button>
         </section>}
         {!section.logo&&<section className="clubBox">
           <h2><ImagePlus size={20}/> Logo câu lạc bộ</h2>
           <p>Ban quản lý đã gỡ logo cũ. Hãy chọn ảnh mới cho CLB.</p>
           <form className="clubForm" onSubmit={submit('logo','Đã cập nhật logo CLB.')}>
             <LogoPicker/><button className="clubPrimary">Cập nhật logo</button>
           </form>
         </section>}
         <section className="clubBox">
           <h2><UserPlus size={20}/> Mời thành viên</h2>
           <form className="clubForm clubInvitation" onSubmit={submit('invite','Đã gửi lời mời đến chuông thông báo.')}>
             <label>Tên đăng nhập<input required name="invites" placeholder="Ví dụ: minhan, ngochan" maxLength={800}/></label>
             <button className="clubPrimary" disabled={section.members>=15}><Send size={16}/>Gửi lời mời</button>
           </form>
           <small>{section.members>=15?'CLB đã đủ 15 thành viên.':'Phân cách các tên bằng dấu phẩy. Lời mời sẽ được gửi qua chuông thông báo.'}</small>
         </section>
         {(['request','invite'] as const).map(kind=>{
           const entries=data.queue?.filter(e=>e.kind===kind)??[]
           if(!entries.length)return null
           return <section className="clubBox clubQueue" key={kind}>
             <h2>{kind==='request'?'Yêu cầu chờ duyệt':'Lời mời đã gửi'} · {entries.length}</h2>
             {entries.map(entry=><div className="memberRow" key={entry.user_id}>
               <a href={'/trang-ca-nhan/'+entry.user_id}>@{entry.username}</a>
               {kind==='request'&&<button className="clubPrimary" onClick={()=>run('approve',{target:entry.user_id})}>Duyệt</button>}
               <button onClick={()=>run('reject',{target:entry.user_id})}>{kind==='invite'?'Thu hồi':'Từ chối'}</button>
             </div>)}
           </section>
         })}
       </div>}
       <aside className="clubBox clubRoster">
         <h2>Thành viên <span>{data.members.length}/15</span></h2>
         {(panel==='posts'?data.members.slice(0,5):data.members).map(m=><div className="memberRow" key={m.id}>
           <a href={'/trang-ca-nhan/'+m.id}><Portrait m={m}/>
             <div><strong>{username(m)}</strong><small>@{m.username}</small></div>
           </a>
           {m.seat===1?<Crown size={17}/>:m.deputy?<ShieldCheck size={17}/>:null}
           {chief&&m.seat!==1&&panel!=='posts'&&<details className="clubMemberTools">
             <summary aria-label={'Quản lý '+m.username}><Ellipsis size={18}/></summary>
             <div>
             <button onClick={e=>{e.currentTarget.closest('details')!.open=false;void run(m.deputy?'demote':'promote',{target:m.id})}}>{m.deputy?'Thu hồi chức phó':'Bổ nhiệm phó'}</button>
             <button className="clubDanger" onClick={()=>{if(confirm('Mời '+m.username+' ra khỏi CLB?'))void run('remove',{target:m.id},'Đã xóa thành viên khỏi CLB.')}}>Mời ra khỏi CLB</button>
             </div>
           </details>}
         </div>)}
         {panel==='posts'&&data.members.length>5&&<button className="expandRoster" onClick={()=>setPanel('members')}>Xem tất cả thành viên</button>}
       </aside>
     </div>
   </>}
   </fieldset>}
 </main>
}
