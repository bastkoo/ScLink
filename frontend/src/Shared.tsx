import type {ReactNode} from 'react'
import {BookOpen, Trophy, Flame, Clock3, Check} from 'lucide-react'
import Account from './Account'

export function PageHeader({children}:{children?:ReactNode}){
 return <header><div className={children?'bar':'homeBar'}>
   <a className="brand" href="/" aria-label="SchoLink – Trang chủ"><BookOpen size={32}/>SchoLink</a>
   {children}
   <Account/>
 </div></header>
}
export function Weekly(){
 return <section className="panel weekly"><h2><Flame fill="#ff922c" color="#f8791d"/>Streak tuần</h2>
 <div className="score"><strong>3</strong> tuần liên tiếp</div>
 <div className="weeks">{[1,2,3,4,5].map(i=><div key={i}><span>{i<4?<Check size={15}/>:i===5?<Trophy size={15}/>:i}</span>Tuần {i}</div>)}</div>
 <hr/><h3>Nhiệm vụ tuần này <small>2/3</small></h3>
 <progress aria-label="Nhiệm vụ đã hoàn thành" value={2} max={3}/>
 <p>Hoàn thành thêm 1 nhiệm vụ để giữ streak!</p></section>
}
export function Contest(){
 return <section className="panel contest"><h2><Trophy color="#b87506"/>Cuộc thi vui</h2><div className="poster"><Trophy size={66} strokeWidth={1.6} fill="#ffca56" color="#b36a08"/><small>THỬ THÁCH</small><h3>Đố vui<br/>kiến thức</h3></div><p><Clock3 size={16}/> 10 phút · 15 câu hỏi</p></section>
}
