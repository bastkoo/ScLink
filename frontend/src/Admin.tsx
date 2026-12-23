import {PetArt} from './PetArt'
import {species,type PetType,type Species} from './petTypes'
import MailHeart from './MailHeart'
import {useEffect,useState,type FormEvent} from 'react'
import {PawPrint,Users,UserCheck,LockKeyhole,Ban,Search,ChevronDown,ShieldCheck,Megaphone,Trophy,Flame} from 'lucide-react'
import {PageHeader} from './Shared'
import type {User} from './Account'
import {api,message} from './feedApi'
import Editor from './LazyEditor'
import Attachments from './Attachments'
import RichText from './RichText'
import Loading from './Loading'
import {local} from './usePortal'
import './feed.css'
import './portal.css'
import './admin.css'

type Named={id:number;name:string}
type Member={id:number;username:string;email:string;profile?:{full_name:string|null;avatar:string|null}|null;status:keyof typeof userStatus;user_roles:{role_id:number}[]}
type Data={
 self:number;root:boolean;rights:string[];roles:(Named&{permissions:Named[]})[];permissions:Named[]
 totals:Record<string,number>
 accounts:{total:number;data:Member[];current_page:number;last_page:number}
 reviews:{id:number;content:string;images:string[]}[]
 pets:PetType[]
 missions:{id:number;title:string;action_type:string;target_count:number;is_active:boolean}[]
 competitions:{question_count:number;id:number;title:string;status:string;duration_minutes:number;start_at:string;end_at:string}[]
}
type Save=(path:string,body:Record<string,unknown>|FormData,notice?:string)=>Promise<boolean>
const panels=[
 ['users.lock','Tài khoản',Users],['roles.manage','Vai trò và quyền',ShieldCheck],
 ['announcements.publish','Thông báo',Megaphone],['competition.create','Cuộc thi vui',Trophy],
 ['pets.manage','Thú cưng',PawPrint],['missions.manage','Thử thách ngày',Flame],['confessions.publish','Confession',MailHeart]
] as const
const rights:Record<string,string>={'clubs.manage':'Gỡ logo và giải tán CLB','clubs.settings':'Đặt ngưỡng tạo CLB','clubs.gift':'Tặng điểm CLB','posts.moderate':'Sửa và xóa bài viết','users.lock':'Khóa và mở tài khoản','competition.create':'Tạo cuộc thi','competition.manage':'Mở và hủy cuộc thi','announcements.publish':'Đăng thông báo','missions.manage':'Cấu hình nhiệm vụ ngày'}
const actions:Record<string,string>={daily_checkin:'Điểm danh',login:'Đăng nhập',create_post:'Đăng bài công khai',create_qa:'Đặt câu hỏi',create_comment:'Viết bình luận',like_post:'Thích bài viết',connect_friend:'Kết nối với bạn khác nhau'}
const statuses:Record<string,string>={draft:'Bản nháp',open:'Đã mở',ongoing:'Đang diễn ra',finished:'Kết thúc',cancelled:'Đã hủy'}
const isAdmin=(name:string)=>['admin','super_admin'].includes(name)
const vietnamDay=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})
const fields=(form:HTMLFormElement)=>Object.fromEntries(new FormData(form))
const userStatus={active:'Hoạt động',locked:'Đã khóa',banned:'Đã cấm'}
const roleLabels:Record<string,string>={super_admin:'Quản trị cao nhất',admin:'Quản trị viên',student:'Học sinh',moderator:'Kiểm duyệt viên',competition_creator:'Tạo cuộc thi',sch_manager:'Quản lý Sch'}
function Accounts({data,save,search}:{data:Data;save:Save;search:(params:string)=>void}){
 const [q,setQ]=useState('')
 const [status,setStatus]=useState('')
 const [role,setRole]=useState('')
 const [editing,setEditing]=useState(0)
 const page=data.accounts.current_page
 const totals=data.totals??{}
 const all=Object.values(totals).reduce((a,b)=>a+Number(b),0)
 const options=[
   {key:'',label:'Tất cả',value:all,Icon:Users},
   {key:'active',label:userStatus.active,value:totals.active,Icon:UserCheck},
   {key:'locked',label:userStatus.locked,value:totals.locked,Icon:LockKeyhole},
   {key:'banned',label:userStatus.banned,value:totals.banned,Icon:Ban},
 ]
 function filter(state=status,group=role,text=q,next=1){
   setEditing(0);setStatus(state);setRole(group);setQ(text)
   search('?'+new URLSearchParams({status:state,role:group,q:text.trim(),page:String(next)}))
 }
 return <div className="directory">
   <div className="accountCounts">
    {options.map(({key,label,value,Icon})=><button key={key} data-state={key} aria-pressed={status===key} onClick={()=>filter(key)}>
      <Icon size={22}/><span>{label}</span><b>{Number(value??0).toLocaleString('vi-VN')}</b>
    </button>)}
   </div>
   <form className="findMember" onSubmit={e=>{e.preventDefault();filter()}}>
    <label><Search size={18}/><input type="search" aria-label="Tìm tài khoản" maxLength={100} placeholder="Họ tên, tài khoản hoặc email" value={q} onChange={e=>setQ(e.target.value)}/></label>
    <select aria-label="Lọc theo vai trò" value={role} onChange={e=>filter(status,e.target.value)}>
      <option value="">Tất cả vai trò</option>
      {data.roles.map(r=><option key={r.id} value={r.id}>{roleLabels[r.name]??r.name}</option>)}
    </select>
    <button type="submit" className="primary">Tìm kiếm</button>
    {(q||status||role)&&<button type="button" onClick={()=>filter('','','')}>Xóa lọc</button>}
   </form>
   <p>{data.accounts.total} tài khoản · Trang {page}/{data.accounts.last_page}</p>
   <div className="memberGrid directoryHead"><span>Thành viên</span><span>Vai trò</span><span>Trạng thái</span><span>Thao tác</span></div>
   {!data.accounts.data.length&&<p>Không có tài khoản phù hợp.</p>}
   {data.accounts.data.map(m=>{
     const assigned=data.roles.filter(r=>m.user_roles.some(link=>r.id===link.role_id))
     const locked=m.id===data.self||(!data.root&&assigned.some(r=>isAdmin(r.name)))
     const name=m.profile?.full_name||m.username
     const edit=editing===m.id
     return <section className="accountEntry" key={m.id}>
      <div className="memberGrid">
        <div className="memberInfo">
          <span className="memberFace">{m.profile?.avatar?<img alt="" loading="lazy" src={m.profile.avatar}/>:name.slice(0,1).toUpperCase()}</span>
          <div><strong>{name}</strong>{m.id===data.self&&<em>Bạn</em>}
          <span>@{m.username} · ID {m.id}</span><span>{m.email}</span></div>
        </div>
        <div className="rolePills">{assigned.length?assigned.map(r=><span key={r.id}>{roleLabels[r.name]??r.name}</span>):<span>Chưa cấp vai trò</span>}</div>
        <span className="memberState" data-state={m.status}>{userStatus[m.status]}</span>
        <button aria-expanded={edit} onClick={()=>setEditing(edit?0:m.id)}>{edit?'Đóng':locked?'Chi tiết':'Quản lý'}<ChevronDown size={15}/></button>
      </div>
      {edit&&<form className="accountEdit" onSubmit={async e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        const next=form.get('status')
        if(next!==m.status&&next!=='active'&&!confirm((next==='banned'?'Cấm':'Khóa')+' tài khoản @'+m.username+'?'))return
        if(await save('accounts/'+m.id,{status:next,...(data.rights.includes('roles.manage')?{roles:form.getAll('role').map(Number)}:{})},'Đã cập nhật @'+m.username+'.'))setEditing(0)
      }}>
       {m.status==='active'&&<a href={'/trang-ca-nhan/'+m.id}>Xem trang cá nhân ↗</a>}
       {locked?<p>{m.id===data.self?'Bạn không thể tự đổi vai trò hoặc trạng thái của mình.':'Chỉ quản trị viên cao nhất có thể thay đổi tài khoản này.'}</p>:<>
        <label>Trạng thái tài khoản<select name="status" defaultValue={m.status}><option value="active">Hoạt động</option><option value="locked">Khóa</option><option value="banned">Cấm</option></select></label>
        {data.rights.includes('roles.manage')&&<fieldset><legend>Vai trò được cấp</legend><div className="grants">{data.roles.map(r=><label key={r.id}>
          <input type="checkbox" name="role" defaultChecked={assigned.includes(r)} disabled={!data.root&&isAdmin(r.name)} value={r.id}/>{roleLabels[r.name]??r.name}
        </label>)}</div></fieldset>}
        <div className="adminRow"><button className="primary">Lưu thay đổi</button><button type="button" onClick={()=>setEditing(0)}>Hủy</button></div>
       </>}
      </form>}
     </section>
   })}
   {data.accounts.last_page>1&&<div className="adminRow"><button disabled={page===1} onClick={()=>filter(status,role,q,page-1)}>Trước</button>{page} / {data.accounts.last_page}<button disabled={page>=data.accounts.last_page} onClick={()=>filter(status,role,q,page+1)}>Sau</button></div>}
 </div>
}
function Roles({data,save}:{data:Data;save:Save}){
 const [selected,setSelected]=useState('')
 const role=data.roles.find(r=>r.name===selected)
 return <form onSubmit={e=>{
   e.preventDefault()
   const f=new FormData(e.currentTarget)
   const name=selected||String(f.get('name'))
   void save('roles',{name,permissions:f.getAll('permission').map(Number)}).then(ok=>{if(ok)setSelected(name)})
 }}>
  <p>Chỉ admin và super_admin được đăng, duyệt Confession và quản lý vai trò. Chỉ super_admin được cấp hai vai trò này.</p>
  <label>Vai trò<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Tạo vai trò mới</option>
    {data.roles.filter(r=>!isAdmin(r.name)).map(r=><option key={r.id}>{r.name}</option>)}</select></label>
  {!role&&<label>Tên vai trò<input name="name" required pattern="[a-zA-Z0-9_]+" maxLength={50} placeholder="Ví dụ: bien_tap_vien"/></label>}
  <div className="grants" key={selected+JSON.stringify(role?.permissions)}>{data.permissions.map(p=><label key={p.id}>
   <input type="checkbox" name="permission" value={p.id} defaultChecked={role?.permissions.some(v=>v.id===p.id)}/>{rights[p.name]}
  </label>)}</div>
  <button className="primary">Lưu quyền</button>
 </form>
}
function QuestionFields({n,remove,q}:{n:number;remove?:()=>void;q?:Exam['questions'][number]}){
 const [type,setType]=useState(q?.question_type??'choice')
 const letters=['A','B','C','D','E','F'].slice(0,Math.max(4,q?.options.length??0))
 return <fieldset className="quizFields"><legend>Câu {n}</legend>
   <textarea name="text" defaultValue={q?.question_text} aria-label="Nội dung câu hỏi" placeholder="Nhập câu hỏi" required/>
   <div className="adminCols"><label>Loại câu hỏi<select name="type" value={type} onChange={e=>setType(e.target.value)}><option value="choice">Trắc nghiệm</option><option value="text">Trả lời ngắn</option></select></label>
   <label>Điểm<input type="number" name="points" defaultValue={q?.points??1} min="1" max="1000" required/></label><label>Thời gian (giây)<input type="number" name="seconds" min="1" max="86400" required defaultValue={q?.time_seconds??30}/></label></div>
   {type==='choice'?<>
     <div className="adminCols">{letters.map((letter,i)=><label key={letter}>{letter}<input name="option" defaultValue={q?.options[i]?.option_text} required={i<2} placeholder={i<2?'Đáp án':'Không bắt buộc'}/></label>)}</div>
     <label>Đáp án đúng<select name="correct" defaultValue={Math.max(0,q?.options.findIndex(o=>o.is_correct)??0)}>{letters.map((s,i)=><option key={s} value={i}>{s}</option>)}</select></label>
   </>:<label>Đáp án đúng<input required name="answer" defaultValue={q?.answers[0]?.correct_answer}/></label>}
   {remove&&<button type="button" onClick={remove}>Bỏ câu hỏi</button>}
 </fieldset>
}
const medalNames={gold:'Vàng',silver:'Bạc',bronze:'Đồng'}
type Exam={
 medals:Record<string,string>
 contest:{prizes?:Prize[];prizes_locked?:boolean;title:string;description:string|null;max_participants:number;status:string;start_at:string;end_at:string;duration_minutes:number}
 questions:{id:number;question_type:string;time_seconds:number;question_text:string;points:number;options:{option_text:string;option_label:string;is_correct:boolean}[];answers:{correct_answer:string}[]}[]
}
function Medal({name,title,url,editable}:{name:string;title:string;url?:string;editable:boolean}){
 const [preview,setPreview]=useState('')
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview])
 return <label className={'medalSlot '+name}>
   {preview||url?<img alt={title} src={preview||url}/>:<Trophy size={44}/>}
   Huy hiệu {title}
   {editable&&<input type="file" accept="image/jpeg,image/png,image/webp" name={name} onChange={e=>{
     const file=e.target.files?.[0]
     setPreview(file?URL.createObjectURL(file):'')
   }}/>}
 </label>
}
type Prize={beans:number;sch:number}
function ContestPrizes({values,locked}:{values?:Prize[];locked?:boolean}){
 return <fieldset className="contestPrizes" disabled={locked}>
   <legend>Thưởng theo thứ hạng</legend>
   {['Vàng','Bạc','Đồng'].map((label,i)=><div key={label}>
     <strong>TOP {i+1}</strong>
     <label>Đậu<input type="number" required min={0} max={1000000} name={'prizes['+i+'][beans]'} defaultValue={values?.[i]?.beans??0}/></label>
     <label>Sch<input type="number" required min={0} max={1000000} name={'prizes['+i+'][sch]'} defaultValue={values?.[i]?.sch??0}/></label>
   </div>)}
   <small>{locked?'Đã khóa mức thưởng.':'Nhập 0 nếu không tặng loại điểm đó. Hệ thống tự trao khi cuộc thi kết thúc.'}</small>
 </fieldset>
}
function Medals({urls={},editable=true}:{urls?:Record<string,string>;editable?:boolean}){
 return <><div className="medalSlots">{Object.entries(medalNames).map(([name,title])=>
  <Medal key={name} name={name} title={title} url={urls[name]} editable={editable}/>
 )}</div>{editable&&<small>Ảnh JPG, PNG hoặc WebP, tối đa 2 MB mỗi huy hiệu. Có thể bổ sung sau trong Cài đặt.</small>}</>
}
function upload(form:HTMLFormElement){
 const body=new FormData(form)
 for(const name of Object.keys(medalNames))if(!(body.get(name) as File)?.size)body.delete(name)
 return body
}
function Settings({id,canPublish}:{id:number;canPublish:boolean}){
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [failure,setFailure]=useState('')
 const save:Save=async(endpoint,body,success)=>{
   if(busy)return false
   setBusy(true);setNotice('');setFailure('')
   try{
     await api('admin/'+endpoint,'POST',body)
     setNotice(success??'Đã lưu thay đổi.')
     return true
   }catch(e){setFailure(message(e));return false}
   finally{setBusy(false)}
 }
 const [exam,setExam]=useState<Exam>()
 const [error,setError]=useState('')
 const [version,reload]=useState(0)
 const [editing,setEditing]=useState<number>()
 const [keys,setKeys]=useState([1])
 const path='competitions/'+id
 useEffect(()=>{
   const ctrl=new AbortController()
   api<Exam>('admin/'+path,'GET',undefined,ctrl.signal).then(d=>{
     if(!ctrl.signal.aborted){setEditing(undefined);setExam(d);setError('')}
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[path,version])
 async function add(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const questions=Array.from(e.currentTarget.querySelectorAll('.quizFields')).map(group=>{
     const value=(name:string)=>group.querySelector<HTMLInputElement>('[name="'+name+'"]')?.value.trim()
     const options=Array.from(group.querySelectorAll<HTMLInputElement>('[name=option]')).map(i=>i.value.trim())
     return {seconds:value('seconds'),text:value('text'),points:value('points'),type:value('type'),options:options.filter(Boolean),answer:value('answer')??options[Number(value('correct'))]}
   })
   const edit=e.currentTarget.dataset.edit
   if(await save(path+'/questions',{questions,edit},edit?'Đã sửa câu hỏi.':'Đã thêm câu hỏi vào đề.')){
     setEditing(undefined)
     setKeys([1]);reload(v=>v+1)
   }
 }
 if(error)return <p role="alert">{error}<button onClick={()=>reload(v=>v+1)}>Thử lại</button></p>
 if(!exam)return <Loading/>

 const dateValue=(v:string)=>new Date(Date.parse(v.replace(' ','T')+'Z')+7*3600000).toISOString().slice(0,16)
 const contest=exam.contest
 const points=exam.questions.reduce((sum,q)=>sum+q.points,0)
 return <div className="manageGrid examLayout">
  <aside className="examSummary panel">
    <span>{statuses[contest.status]}</span>
    <h1>{contest.title}</h1>
    <p>{contest.description}</p>
    <dl>
      <div><dt>Số câu đã lưu</dt><dd>{exam.questions.length} / 100</dd></div>
      <div><dt>Tổng điểm</dt><dd>{points}</dd></div>
      <div><dt>Thời lượng</dt><dd>{contest.duration_minutes} phút</dd></div>
      <div><dt>Số người tối đa</dt><dd>{contest.max_participants}</dd></div>
    </dl>
    <p>Bắt đầu · {local(contest.start_at)}<br/>Kết thúc · {local(contest.end_at)}</p>
    <h3>Đi đến câu hỏi</h3>
    <div className="questionIndex">{exam.questions.map((q,i)=><a key={q.id} href={'#saved-'+q.id}>{i+1}</a>)}</div>
    {exam.questions.length<100&&<a className="newQuestionLink" href="#newQuestions">+ Soạn câu hỏi</a>}
  </aside>
  <section className="panel examEditor">
   <h2>Cài đặt cuộc thi</h2>
   {contest.status==='draft'?<div className="publishContest">
     <div><strong>Bản nháp · Chưa hiển thị công khai</strong>
       <p>{!exam.questions.length?'Lưu ít nhất một câu hỏi trước khi mở cuộc thi.':canPublish?'Sau khi công khai, đề thi sẽ được khóa và hiển thị theo lịch.':'Người có quyền quản lý cuộc thi cần mở cuộc thi này.'}</p>
     </div>
     {canPublish&&<button className="primary" disabled={busy||!exam.questions.length} onClick={async()=>{
       if(!confirm('Công khai '+exam.questions.length+' câu đã lưu? Nội dung chưa lưu sẽ bị bỏ qua và đề thi sẽ được khóa.'))return
       if(await save(path,{status:'open'},'Đã công khai cuộc thi.'))reload(v=>v+1)
     }}>Công khai cuộc thi</button>}
   </div>:contest.status!=='cancelled'&&<a className="examReturn" href="/cuoc-thi">Xem trong danh sách cuộc thi ↗</a>}
   {failure&&<p role="alert">{failure}</p>}
   {notice&&<p role="status">{notice}</p>}
   <fieldset disabled={busy}>
   {contest.status!=='draft'&&<p>Chỉ quản trị viên cấp cao nhất được sửa đề đã công khai. Thay đổi không chấm lại các câu đã trả lời.</p>}
   <details><summary>Thông tin và lịch thi</summary>
     <form key={'settings'+version} onSubmit={async e=>{
       e.preventDefault()
       if(await save(path+'/settings',new FormData(e.currentTarget),'Đã cập nhật lịch và thông tin.'))reload(n=>n+1)
     }}>
       <label>Tên cuộc thi<input name="title" required maxLength={255} defaultValue={contest.title}/></label>
       <label>Mô tả<textarea name="description" defaultValue={contest.description??''}/></label>
       <div className="adminCols">
         <label>Bắt đầu<input type="datetime-local" required name="start_at" defaultValue={dateValue(contest.start_at)}/></label>
         <label>Kết thúc<input type="datetime-local" required name="end_at" defaultValue={dateValue(contest.end_at)}/></label>
         <label>Thời lượng tối đa (phút)<input type="number" min="1" max="1440" name="duration_minutes" required defaultValue={contest.duration_minutes}/></label>
         <label>Số người tối đa<input type="number" min="1" max="100000" name="max_participants" required defaultValue={contest.max_participants}/></label>
       </div>
       <button className="primary">Lưu thông tin</button>
     </form>
   </details>
   <details><summary>Huy hiệu và giải thưởng TOP 3</summary>
   <form key={'medals'+version} onSubmit={async e=>{
     e.preventDefault()
     if(await save(path+'/medals',upload(e.currentTarget),'Đã cập nhật giải thưởng.'))reload(v=>v+1)
   }}>
     <Medals urls={exam.medals}/><ContestPrizes values={exam.contest.prizes} locked={exam.contest.prizes_locked}/>
     <button>Lưu giải thưởng</button>
   </form>
   </details>
   <h3>Đề thi · {exam.questions.length} câu</h3>
   {!exam.questions.length&&<p>Chưa có câu hỏi. Soạn câu đầu tiên bên dưới.</p>}
   <ol className="examSaved">{exam.questions.map((q,i)=><li key={q.id} id={'saved-'+q.id}>
     {editing===q.id?<form onSubmit={add} data-edit={q.id}>
       <QuestionFields n={i+1} q={q}/>
       <button className="primary">Lưu câu hỏi</button>
       <button type="button" onClick={()=>setEditing(undefined)}>Đóng</button>
     </form>:<><strong>{q.question_text}</strong> · {q.points} điểm · {q.time_seconds} giây
       <button type="button" onClick={async()=>{
         setBusy(true);setFailure('')
         try{
           const details=await api<Exam>('admin/'+path+'?edit='+q.id)
           if(!details.questions.some(item=>item.id===q.id))throw new Error('Câu hỏi đã thay đổi. Hãy tải lại trang.')
           setExam(details);setEditing(q.id)
         }catch(e){setFailure(message(e))}
         finally{setBusy(false)}
       }}>Sửa câu hỏi và đáp án</button></>}
   </li>)}</ol>
   {exam.questions.length<100&&<form id="newQuestions" key={exam.questions.length} onSubmit={add}>
     {keys.map((k,i)=><QuestionFields key={k} n={exam.questions.length+i+1} remove={keys.length>1?()=>setKeys(keys.filter(id=>id!==k)):undefined}/>)}
     <div className="adminRow"><button type="button" disabled={exam.questions.length+keys.length>=100}  onClick={()=>setKeys([...keys,Math.max(...keys)+1])}>+ Thêm câu hỏi</button>
     <button className="primary">{busy?'Đang lưu…':'Lưu câu hỏi'}</button></div>
   </form>}
   </fieldset>
  </section>
 </div>
}
function Competitions({data,save}:{data:Data;save:Save}){
 const [version,setVersion]=useState(0)
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(await save('competitions',upload(e.currentTarget),'Đã tạo bản nháp. Vào Cài đặt cuộc thi để thêm câu hỏi và công khai.')){
     setVersion(v=>v+1)
   }
 }
 return <>
 {data.rights.includes('competition.create')&&<details key={'create-'+version} open={!data.competitions.length}><summary>+ Tạo cuộc thi</summary>
 <form onSubmit={submit}>
   <label>Tên cuộc thi<input name="title" maxLength={255} required/></label>
   <label>Mô tả<textarea name="description"/></label>
   <div className="adminCols">
    <label>Bắt đầu (giờ Việt Nam)<input required type="datetime-local" name="start_at"/></label>
    <label>Kết thúc (giờ Việt Nam)<input required type="datetime-local" name="end_at"/></label>
    <label>Số người tối đa<input name="max_participants" type="number" required min="1" defaultValue="100"/></label>
    <label>Thời lượng (phút)<input name="duration_minutes" type="number" required min="1" max="1440" defaultValue="15"/></label>
   </div>
   <Medals/><ContestPrizes/>
   <button className="primary">Tạo cuộc thi</button>
 </form></details>}
 <h3>Danh sách cuộc thi</h3>
 {!data.competitions.length&&<p>Chưa có cuộc thi nào.</p>}
 {data.competitions.map(c=><div className="adminItem" key={c.id}><b>{c.title} · {statuses[c.status]}</b>
   <p>{local(c.start_at)} – {local(c.end_at)} · {c.duration_minutes} phút · {c.question_count} câu</p>
   <div className="adminRow">{c.status==='draft'||data.root?<a className="configLink" href={'/quan-ly/cuoc-thi/'+c.id+'/cai-dat'}>Cài đặt cuộc thi</a>:<span>Đã khóa đề</span>}
   {data.rights.includes('competition.manage')&&<>
    {c.status==='draft'&&<button disabled={!c.question_count} title={!c.question_count?'Cần thêm câu hỏi trước khi mở':undefined} onClick={()=>save('competitions/'+c.id,{status:'open'})}>Mở cuộc thi</button>}
    {(c.status==='draft'||(data.root&&['open','ongoing'].includes(c.status)))&&<button onClick={()=>{if(confirm('Hủy cuộc thi này?'))void save('competitions/'+c.id,{status:'cancelled'})}}>Hủy cuộc thi</button>}
   </>}</div>
 </div>)}
 </>
}
function ManagePets({pets,save}:{pets:PetType[];save:Save}){
 const [editing,edit]=useState<PetType>()
 const [kind,setKind]=useState<Species>('cat')
 const [version,reset]=useState(0)
 function choose(pet?:PetType){
   edit(pet);setKind(pet?.species??'cat');reset(v=>v+1)
 }
 return <>
   <h3>{editing?'Chỉnh sửa '+editing.name:'Thêm thú cưng'}</h3>
   <form key={version} onSubmit={async e=>{
     e.preventDefault()
     if(await save('pets',{...fields(e.currentTarget),id:editing?.id}))choose()
   }}>
     <div className="adminCols">
       <label>Tên thú cưng<input required name="name" maxLength={60} defaultValue={editing?.name}/></label>
       <label>Mẫu hình ảnh<select name="species" value={kind} onChange={e=>setKind(e.target.value as Species)}>{Object.entries(species).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>
       <label>Đậu để lên cấp 2<input required name="level_two" min="1" max="1000000" type="number" defaultValue={editing?.level_two??200}/></label>
       <label>Đậu thêm để lên cấp 3<input required name="level_three" min="1" max="1000000" type="number" defaultValue={editing?.level_three??500}/></label>
     </div>
     <div className="petPreviews">{[1,2,3].map(level=><PetArt key={level} kind={kind} level={level}/>)}</div>
     {editing&&<p>Thay đổi áp dụng cho cả người đang nuôi. Tổng số Đậu đã cho ăn được giữ nguyên.</p>}
     <div className="adminRow"><button className="primary">{editing?'Lưu thay đổi':'Thêm thú cưng'}</button>
       {editing&&<button type="button" onClick={()=>choose()}>Hủy</button>}</div>
   </form>
   {pets.map(p=><div className="adminItem petItem" key={p.id}>
     <PetArt kind={p.species} mini/><div><b>{p.name}</b><p>Cấp 2 · {p.level_two} Đậu — Cấp 3 · thêm {p.level_three} Đậu</p></div>
     <button onClick={()=>{choose(p);document.querySelector('.petPreviews')?.closest('form')?.scrollIntoView({block:'center'})}}>Chỉnh sửa</button>
   </div>)}
 </>
}

function Missions({data,save}:{data:Data;save:Save}){
 const [action,setAction]=useState('daily_checkin')
 const once=['daily_checkin','login'].includes(action)
 return <>
  <form onSubmit={async e=>{
    e.preventDefault();const form=e.currentTarget
    if(await save('missions',fields(form))){form.reset();setAction('daily_checkin')}
  }}>
   <p>Cần hoàn thành tất cả nhiệm vụ đang bật để giữ streak. Thay đổi sẽ áp dụng ngay cho hôm nay. Ngày mới bắt đầu lúc 00:00 giờ Việt Nam.</p>
   <label>Tên thử thách<input required name="title" maxLength={255}/></label>
   <div className="adminCols">
    <label>Hoạt động<select name="action_type" value={action} onChange={e=>setAction(e.target.value)}>{Object.entries(actions).map(([key,v])=><option key={key} value={key}>{v}</option>)}</select></label>
    <label>{action==='connect_friend'?'Số người khác nhau':'Số lần'}<input key={action} type="number" min="1" max="1000" name="target_count" required defaultValue={action==='connect_friend'?3:1} readOnly={once}/></label>
   </div>
   {action==='connect_friend'&&<small>Mỗi bạn ghép thành công chỉ được tính một lần trong ngày cho cả hai bên.</small>}
   <button className="primary">Thêm thử thách</button>
  </form>
  {data.missions.map(m=><div key={m.id} className="adminItem"><b>{m.title}</b><p>{actions[m.action_type]} · {m.target_count} {m.action_type==='connect_friend'?'người':'lần'} mỗi ngày</p>
   <button onClick={()=>save('missions/'+m.id,{active:!m.is_active})}>{m.is_active?'Tạm dừng':'Kích hoạt'}</button></div>)}
 </>
}
function Reviews({data,save}:{data:Data;save:Save}){
 const [selected,setSelected]=useState<number[]>([])
 const [page,setPage]=useState(0)
 const last=Math.max(0,Math.ceil(data.reviews.length/20)-1)
 const current=Math.min(page,last)
 const rows=data.reviews.slice(current*20,current*20+20)
 const ids=selected.filter(id=>data.reviews.some(r=>r.id===id))
 const all=rows.every(r=>ids.includes(r.id))
 async function review(approve:boolean,list:number[]){
   if(!list.length)return
   if(!approve&&!confirm('Đánh dấu không duyệt '+list.length+' bài đã chọn?'))return
   if(await save('reviews',{ids:list,approve},approve?'Đã đăng một bài tổng hợp.':'Đã đánh dấu không duyệt.')){
     setSelected(prev=>prev.filter(id=>!list.includes(id)))
   }
 }
 return <>
   <details><summary>Đăng trực tiếp với quyền quản trị</summary>
     <Editor page={3} onSend={async body=>{if(!await save('posts',body,'Đã đăng Confession.'))throw new Error('Chưa thể đăng Confession.')}}/>
   </details>
   <h3>Danh sách chờ duyệt · {data.reviews.length}</h3>
   {!rows.length?<p>Không có Confession chờ duyệt.</p>:<>
    <div className="adminRow reviewActions">
      <label><input type="checkbox" checked={all} onChange={()=>setSelected(all?ids.filter(id=>!rows.some(r=>r.id===id)):[...new Set([...ids,...rows.map(r=>r.id)])].slice(0,50))}/>Chọn trang này</label>
      <button className="primary" disabled={!ids.length} onClick={()=>review(true,ids)}>Đăng chung ({ids.length})</button>
      <button disabled={!ids.length} onClick={()=>review(false,ids)}>Không duyệt</button>
      {!!ids.length&&<button onClick={()=>setSelected([])}>Bỏ chọn</button>}
    </div>
    <p>Mỗi lần đăng tạo một số mới, tối đa 50 CFS, sắp theo mã tăng dần.</p>
    {rows.map(r=><article className="reviewLine" key={r.id}>
      <label><input type="checkbox" checked={ids.includes(r.id)} disabled={ids.length>=50&&!ids.includes(r.id)}
       onChange={e=>setSelected(e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>#CFS{r.id}</label>
      <div><RichText text={r.content}/><Attachments images={r.images}/></div>
      <button onClick={()=>review(false,[r.id])}>Không duyệt</button>
    </article>)}
    {last>0&&<div className="adminRow"><button disabled={!current} onClick={()=>setPage(current-1)}>Trước</button>{current+1} / {last+1}<button disabled={current===last} onClick={()=>setPage(current+1)}>Sau</button></div>}
   </>}
 </>
}
function Workspace(){
 const [data,setData]=useState<Data>()
 const [panel,setPanel]=useState(()=>location.hash==='#cuoc-thi'?'competition.create':'')
 const [query,setQuery]=useState('')
 const [version,setVersion]=useState(0)
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [error,setError]=useState('')
 useEffect(()=>{
   const ctrl=new AbortController()
   api<Data>('admin'+query,'GET',undefined,ctrl.signal).then(d=>{
     if(!ctrl.signal.aborted)setData(d)
   }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[query,version])
 const save:Save=async(path,body,notice='Đã lưu thay đổi.')=>{
   if(busy)return false
   setBusy(true);setNotice('');setError('')
   try{
     const result=await api<{number?:number}>(path==='posts'?path:'admin/'+path,'POST',body)
     setNotice(result.number?notice+' CONFESTION #'+result.number:notice);setVersion(v=>v+1);return true
   }catch(e){setError(message(e));return false}
   finally{setBusy(false)}
 }
 const available=panels.filter(([key])=>data?.rights.includes(key)||key==='competition.create'&&data?.rights.includes('competition.manage'))
 const current=available.find(([k])=>k===panel)??available[0]
 return <div className="manageGrid">
  <nav aria-label="Quản lý">{available.map(([key,label,Icon])=><button key={key} aria-current={key===current?.[0]?'page':undefined}
    onClick={()=>{setPanel(key);setQuery('');setNotice('');setError('');setVersion(v=>v+1)}}><Icon size={19}/>{label}{key==='confessions.publish'?' ('+data?.reviews.length+')':''}</button>)}{data?.rights.some(r=>r.startsWith('clubs.'))&&<button onClick={()=>location.assign('/quan-ly/clb')}><Users size={19}/>Câu lạc bộ</button>}</nav>
  <section className="panel">
   <div className="workspaceHead"><h2>{current?.[1]??'Quản lý'}</h2><button disabled={busy} onClick={()=>{setVersion(v=>v+1);setError('');setNotice('')}}>Làm mới</button></div>
   {error&&<p role="alert">{error}<button onClick={()=>{setError('');setVersion(v=>v+1)}}>Tải lại</button></p>}
   {notice&&<p role="status">{notice}</p>}
   {!data&&!error&&<Loading/>}
   {data&&!current&&<a href="/quan-ly/clb">Mở quản lý CLB</a>}
   {data&&current&&<fieldset disabled={busy}>
     {current[0]==='users.lock'&&<Accounts data={data} save={save} search={setQuery}/>}
     {current[0]==='roles.manage'&&<Roles data={data} save={save}/>}
     {current[0]==='announcements.publish'&&<form onSubmit={async e=>{
       e.preventDefault();const form=e.currentTarget
       if(await save('announcements',fields(form),'Đã đăng thông báo lên trang chủ.')){
         form.reset()
         window.dispatchEvent(new Event('announcements-change'))
       }
     }}><label>Tiêu đề<input required name="title" maxLength={255}/></label>
     <label>Nội dung<textarea required rows={7} name="content" maxLength={5000}/></label>
     <label>Ngày kết thúc hiển thị (không bắt buộc)<input type="date" name="display_until" min={vietnamDay()}/></label>
     <small>Chọn ngày để ghim dưới thanh điều hướng đến hết ngày đó theo giờ Việt Nam. Để trống để chỉ đăng trong danh sách thông báo.</small>
     <button className="primary">Đăng thông báo</button></form>}
     {current[0]==='competition.create'&&<Competitions data={data} save={save}/>}
     {current[0]==='pets.manage'&&<ManagePets pets={data.pets} save={save}/>}
     {current[0]==='missions.manage'&&<Missions data={data} save={save}/>}
     {current[0]==='confessions.publish'&&<Reviews data={data} save={save}/>}
   </fieldset>}
  </section>
 </div>
}
export default function Admin({contestId}:{contestId?:number}){
 const [user,setUser]=useState<User|null>()
 return <><PageHeader onUser={setUser}/><main className="manage">
  {contestId?<a className="examReturn" href="/quan-ly#cuoc-thi">← Danh sách cuộc thi</a>:<h1>Quản lý SchoLink</h1>}
  {user===undefined?<Loading/>:user?.rights?.length?contestId?<Settings canPublish={user.rights.includes('competition.manage')} key={user.username+':'+contestId} id={contestId}/>:<Workspace key={user.username}/>:<p className="panel">{user?'Tài khoản chưa có quyền quản lý.':'Đăng nhập bằng tài khoản quản trị để tiếp tục.'}</p>}
 </main></>
}
