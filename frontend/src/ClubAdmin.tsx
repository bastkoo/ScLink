import ClubRewards from './ClubRewards'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Search,ShieldCheck} from 'lucide-react'
import {ClubLogo,type Club,type Data} from './Clubs'
import {api,message} from './feedApi'
import Loading from './Loading'
import PageNav from './PageNav'

type Choice={club:Club;action:'remove_logo'|'dissolve'|'gift'}
const labels={remove_logo:'Gỡ logo',dissolve:'Giải tán CLB',gift:'Tặng điểm'}

export default function ClubAdmin(){
 const [data,setData]=useState<Data>()
 const [page,setPage]=useState(1)
 const [query,setQuery]=useState('')
 const [version,reload]=useState(0)
 const [choice,setChoice]=useState<Choice>()
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [busy,setBusy]=useState(false)
 const modal=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
   function refresh(){setData(undefined);setChoice(undefined);reload(v=>v+1)}
   window.addEventListener('account-change',refresh)
   return ()=>window.removeEventListener('account-change',refresh)
 },[])
 useEffect(()=>{
   const ctrl=new AbortController()
   api<Data>('clubs?page='+page+'&q='+encodeURIComponent(query),'GET',undefined,ctrl.signal)
    .then(next=>{
      if(ctrl.signal.aborted)return
      if(page>next.directory.last_page){setPage(next.directory.last_page);return}
      setData(next)
    }).catch(e=>{if(!ctrl.signal.aborted)setError(message(e))})
   return ()=>ctrl.abort()
 },[query,page,version])
 useEffect(()=>{if(choice)modal.current?.showModal()},[choice])
 function open(club:Club,action:Choice['action']){
   setError('');setNotice('');setChoice({club,action})
 }
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(busy)return
   setBusy(true);setError('');setNotice('')
   const body=new FormData(e.currentTarget)
   if(choice){
     body.set('action',choice.action)
     if(choice.action==='remove_logo')body.set('logo',choice.club.logo??'')
   }
   try{
     await api(choice?'clubs/'+choice.club.id:'clubs/settings','POST',body)
     setNotice(choice?labels[choice.action]+' thành công · '+choice.club.name:'Đã lưu cấu hình CLB.')
     modal.current?.close()
     setChoice(undefined)
     reload(v=>v+1)
   }catch(e){setError(message(e))}
   finally{setBusy(false)}
 }
 return <main className="clubs clubAdmin">
   <div className="clubHeading"><h1><ShieldCheck/> Quản lý CLB</h1><a href="/quan-ly">Quản lý SchoLink</a></div>
   <div className="clubFeedback">{notice&&<p role="status">{notice}</p>}{error&&!choice&&<p role="alert">{error}</p>}</div>
   {!data?!error&&<Loading/>:!data.manage&&!data.settings&&!data.gift?<p className="clubBox">Bạn cần quyền quản lý CLB để truy cập trang này.</p>:<>
     {data.settings&&<form className="clubBox clubSearch" onSubmit={save}>
       <label htmlFor="minSch">Điểm Sch tối thiểu để tạo CLB</label>
       <input id="minSch" name="threshold" type="number" required min={0} max={1000000000} defaultValue={data.threshold}/>
       <button disabled={busy} className="clubPrimary">Lưu ngưỡng</button>
     </form>}
     {data.settings&&<form className="clubBox annualConfig" onSubmit={save}>
       <h2>Thưởng cuối năm {data.year}</h2>
       <p>Mức thưởng cho mỗi thành viên khi chốt năm. Nhập 0 nếu không tặng loại điểm đó.</p>
       <ClubRewards data={data} edit/>
       <button disabled={busy} className="clubPrimary">Lưu mức thưởng</button>
     </form>}
     <section className="clubBox">
       <form className="clubSearch" onSubmit={e=>{e.preventDefault();setPage(1);setQuery(String(new FormData(e.currentTarget).get('q')).trim())}}>
         <input name="q" aria-label="Tên CLB" placeholder="Tìm câu lạc bộ…" maxLength={60}/><button aria-label="Tìm"><Search size={18}/></button>
       </form>
       {data.directory.data.map(c=><div key={c.id} className="clubRow">
         <ClubLogo club={c}/><div><a href={'/clb/'+c.id}><strong>{c.name}</strong></a><small>{c.members}/15 thành viên · {Number(c.score).toLocaleString('vi-VN')} điểm</small></div>
         <div className="clubTools">
           {data.gift&&<button onClick={()=>open(c,'gift')}>Tặng điểm</button>}
           {data.manage&&<><button disabled={!c.logo} onClick={()=>open(c,'remove_logo')}>Gỡ logo</button><button className="clubDanger" onClick={()=>open(c,'dissolve')}>Giải tán</button></>}
         </div>
       </div>)}
       {!data.directory.data.length&&<p>Chưa có CLB phù hợp.</p>}
       <PageNav page={page} max={data.directory.last_page} change={setPage}/>
     </section>
     {choice&&<dialog ref={modal} className="clubRules" aria-labelledby="clubAction" onCancel={e=>{if(busy)e.preventDefault();else{setChoice(undefined);setError('')}}}>
       <div><h2 id="clubAction">{labels[choice.action]} · {choice.club.name}</h2>
       <form className="clubForm" onSubmit={save}>
         {choice.action==='gift'?<>
           <label>Điểm CLB<input name="amount" type="number" required min={1} max={1000000}/></label>
           <label>Lý do<input name="reason" required maxLength={200}/></label>
         </>:choice.action==='remove_logo'?<p>Logo hiện tại sẽ bị xóa. Ban chủ nhiệm có thể tải ảnh mới sau khi gỡ.</p>:<>
           <p>Thao tác này không thể hoàn tác. Toàn bộ thành viên sẽ rời CLB. Bài viết, hình ảnh, lời mời và điểm CLB sẽ bị xóa. Tài khoản và điểm cá nhân vẫn được giữ.</p>
           <label>Nhập chính xác tên CLB để xác nhận<input name="confirm" required autoComplete="off"/></label>
         </>}
         {error&&<p role="alert">{error}</p>}
         <div className="clubTools"><button type="button" disabled={busy} onClick={()=>{setChoice(undefined);setError('')}}>Hủy</button>
           <button disabled={busy} className={choice.action==='gift'?'clubPrimary':'clubDanger'}>{busy?'Đang xử lý…':labels[choice.action]}</button></div>
       </form></div>
     </dialog>}
   </>}
 </main>
}
