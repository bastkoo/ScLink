import {useState} from 'react'
import {Flame,Heart} from 'lucide-react'
import './homeBoard.css'

type Person={id:number;username:string;avatar:string|null;total:number}
export type Ranks={year:number;month:number;tags:{tag:string;total:number}[];monthly:Person[];overall:Person[]}
const format=(value:number)=>Number(value).toLocaleString('vi-VN')

export default function Hot({rankings}:{rankings:Omit<Ranks,'tags'>}){
 const [monthly,select]=useState(true)
 const people=monthly?rankings.monthly:rankings.overall
 return <aside className="homeRanking hotBoard">
   <h2><Flame size={19}/> TOP 10 độ hot</h2>
   <div className="rankPeriods">
     <button aria-pressed={monthly} onClick={()=>select(true)}>Tháng {rankings.month}</button>
     <button aria-pressed={!monthly} onClick={()=>select(false)}>Tổng</button>
   </div>
   {!people.length&&<p>Chưa có lượt thích.</p>}
   {people.map((p,i)=><a key={p.id} href={'/trang-ca-nhan/'+p.id} title={p.username+' · '+format(p.total)+' lượt thích'}>
     <i>{i+1}</i>
     {p.avatar?<img width="26" height="26" loading="lazy" decoding="async" alt="" src={p.avatar.startsWith('/api/v1/media/cloud/')?p.avatar+'?thumb=1':p.avatar}/>:<span>{p.username[0].toUpperCase()}</span>}
     <strong>{p.username}</strong><small><Heart size={12}/>{format(p.total)}</small>
   </a>)}
 </aside>
}
