import SchIcon from './SchIcon'
import {useEffect,useRef,useState} from 'react'
import {Eye,EyeOff,PawPrint,LockKeyhole,Check} from 'lucide-react'
import {api,message} from './feedApi'
import {Bean,PetArt} from './PetArt'
import {stages,type PetState} from './petTypes'

function usePet(){
 const [data,setData]=useState<PetState>()
 const [failure,setFailure]=useState('')
 const [version,reload]=useState(0)
 useEffect(()=>{
   const ctrl=new AbortController()
   function refresh(e:Event){
     ctrl.abort()
     setData((e as CustomEvent<PetState>).detail)
     setFailure('')
   }
   window.addEventListener('pet-change',refresh)
   api<PetState>('me/pet','GET',undefined,ctrl.signal).then(result=>{
     if(!ctrl.signal.aborted){setData(result);setFailure('')}
   }).catch(err=>{if(!ctrl.signal.aborted)setFailure(message(err))})
   return ()=>{ctrl.abort();window.removeEventListener('pet-change',refresh)}
 },[version])
 const state=failure?<p role="alert">{failure} <button onClick={()=>reload(n=>n+1)}>Thử lại</button></p>:!data?'Đang tải…':null
 return {data,state}
}

export function BeanBalance(){
 const {data,state}=usePet()
 return <div className="beanBalance"><dt><Bean/>Điểm Đậu</dt>
   <dd>{state??data?.beans?.toLocaleString('vi-VN')}</dd>
   {data&&<a href="/thu-cung">{data.pet?'Chăm sóc thú':data.sch>=data.unlock?'Đổi thú cưng':'Xem thú cưng'}</a>}
 </div>
}

export function PetPage(){
 const {data,state}=usePet()
 const [amount,setAmount]=useState('1')
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [busy,setBusy]=useState(false)
 const [selection,setSelection]=useState<number>()
 const pending=useRef<{token:string;amount:number}|null>(null)
 const [view,setView]=useState<"care"|"shop">()
 const pet=data?.pet
 const shopping=view?view==="shop":!pet
 function switchView(next:"care"|"shop"){
   setView(next);setNotice("");setError("");setSelection(undefined)
 }
 const eligible=!!data&&data.sch>=data.unlock
 const selected=data?.choices?.find(p=>p.id===selection)
 const target=pet?(pet.level===1?pet.level_two:pet.level_three):0
 const progress=pet?pet.fed-(pet.level>1?pet.level_two:0):0
 const max=Math.min(data?.beans??0,Math.max(0,target-progress))
 async function perform(action:'adopt'|'feed'|'visibility'|'select',id?:number){
   if(busy)return
   setBusy(true);setNotice('');setError('')
   try{
     const count=Number(amount)
     if(action==='adopt'&&!window.confirm('Đổi '+selected?.name+' với giá 1.000 Sch? Sau khi đổi, bạn còn '+((data?.sch??0)-1000).toLocaleString('vi-VN')+' Sch.'))return
     if(action==='feed'&&pending.current?.amount!==count){
       pending.current={token:crypto.randomUUID(),amount:count}
     }
     const payload=action==='feed'?pending.current:{visible:!pet?.visible}
     const next=await api<PetState>('me/pet','POST',{action,...payload,pet_id:action==='select'?id:action==='adopt'?selection:pet?.id})
     pending.current=null
     setAmount('1')
     window.dispatchEvent(new CustomEvent('pet-change',{detail:next}))
     if(action==='adopt'){setView('care');setNotice('Đã đổi '+selected?.name+' với 1.000 Sch.');setSelection(undefined)}
     if(action==='select')setNotice('Đang hiển thị '+next.pet?.name+' trên trang cá nhân.')
     if(action==='feed')setNotice(next.pet?.level!==pet?.level?'Lên cấp! '+stages[next.pet!.level]:'Đã cho ăn '+count.toLocaleString('vi-VN')+' Đậu.')
     if(action==='visibility')setNotice(next.pet?.visible?'Đã hiện trên trang cá nhân.':'Đã ẩn trên trang cá nhân.')
   }catch(e){setError(message(e))}
   finally{setBusy(false)}
 }
 return <section className="petPage" aria-labelledby="petTitle">
   <div className="petTop">
     <h1 id="petTitle"><PawPrint size={26}/>Thú cưng</h1>
     {data&&<div className="beanPill"><Bean/>Ví Đậu <strong>{data.beans.toLocaleString('vi-VN')}</strong></div>}
   </div>
   {state}
   {data&&<div className="petSwitch" role="group" aria-label="Chuyển mục thú cưng">
     <button disabled={busy} aria-pressed={!shopping} onClick={()=>switchView('care')}>Vật nuôi hiện tại</button>
     <button disabled={busy} aria-pressed={shopping} onClick={()=>switchView('shop')}>Đổi thú cưng</button>
   </div>}
   {data&&!shopping&&!pet&&<p>Bạn chưa nuôi thú nào. Chọn “Đổi thú cưng” để tìm bạn đồng hành.</p>}
   {data&&!shopping&&pet&&<>
     <h2>Thú cưng của bạn · {data.owned.length}</h2>
     <div className="adoptGrid ownedPets">{data.owned.map(p=><button key={p.id} aria-pressed={pet.id===p.id} disabled={busy||pet.id===p.id} onClick={()=>perform('select',p.id)}>
       <PetArt kind={p.species} level={p.level}/>
       <strong>{p.name} · Cấp {p.level}</strong>
       <small>{pet.id===p.id?(pet.visible?'Đang hiển thị':'Đang ẩn'):'Chọn hiển thị'}</small>
     </button>)}</div>
   </>}
   {!shopping&&pet&&<div className="petCare">
     <div className="petStage"><PetArt kind={pet.species} level={pet.level}/></div>
     <h3>{pet.name}</h3><p>Cấp {pet.level} · {stages[pet.level]}</p>
     <div className="growthLabel"><span>{pet.level===3?'Đã trưởng thành':'Đến cấp '+(pet.level+1)}</span><strong>{Math.min(progress,target)} / {target} Đậu</strong></div>
     <progress aria-label="Mức độ trưởng thành" value={Math.min(progress,target)} max={target}/>
     {pet.level<3&&<form onSubmit={e=>{e.preventDefault();void perform('feed')}}>
       <label>Số Đậu<input type="number" min={1} max={max} value={amount} required disabled={!max||busy} onChange={e=>setAmount(e.target.value)}/></label>
       <button type="button" disabled={!max||busy} onClick={()=>setAmount(String(max))}>Tối đa</button>
       <button className="primary" disabled={!max||busy}>Cho ăn</button>
     </form>}
     {pet.level<3&&!max&&<p>Bạn đã hết Đậu.</p>}
     <button className="petVisibility" disabled={busy} onClick={()=>perform('visibility')}>{pet.visible?<EyeOff size={17}/>:<Eye size={17}/>}{pet.visible?'Ẩn thú cưng':'Hiện thú cưng'}</button>
   </div>}
   {notice&&<p role="status">{notice}</p>}
   {error&&<p role="alert">{error}</p>}
   {data&&shopping&&!data.choices.length&&<p>Bạn đã sở hữu tất cả các mẫu thú cưng hiện có.</p>}
   {data&&shopping&&data.choices.length>0&&<>
     <section className="petUnlock">
       <h2>Đổi thú cưng</h2>
       <p>Mỗi thú cưng có giá <SchIcon size={16}/> 1.000 Sch. {eligible?'Mỗi mẫu chỉ đổi được một lần.':'Bạn còn thiếu '+(data.unlock-data.sch).toLocaleString('vi-VN')+' Sch.'}</p>
       <div className="growthLabel"><span><SchIcon/> Điểm Sch của bạn</span><strong>{data.sch.toLocaleString('vi-VN')} Sch</strong></div>
       <progress aria-label="Tiến độ mở khóa" value={Math.min(data.sch,data.unlock)} max={data.unlock}/>
     </section>
     <div className="adoptGrid">{data.choices.map(p=><button key={p.id} aria-pressed={selection===p.id} disabled={busy||!eligible} onClick={()=>setSelection(p.id)}>
       <PetArt kind={p.species} level={1}/>
       <strong>{p.name}</strong>
       <small>{!eligible?<><LockKeyhole size={15}/> Chưa mở khóa</>:selection===p.id?<><Check size={16}/> Đã chọn</>:'Chọn nuôi'}</small>
     </button>)}</div>
     {selected&&<p>Cấp 2 cần {selected.level_two} Đậu. Cấp 3 cần thêm {selected.level_three} Đậu.</p>}
     {eligible&&<button className="primary" disabled={busy||!selected} onClick={()=>perform('adopt')}>{selected?<>Đổi {selected.name} · <SchIcon/> 1.000 Sch</>:'Chọn một thú cưng'}</button>}
   </>}
 </section>
}
