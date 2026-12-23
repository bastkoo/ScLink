import {TrendingUp} from 'lucide-react'
import type {Ranks} from './HotBoard'

type Props={year?:number;tags?:Ranks['tags'];active?:string;select?:(tag:string)=>void;retry?:()=>void}

export default function TagBoard({year,tags,active,select,retry}:Props){
 return <aside className="homeRanking tagBoard">
   <h3><TrendingUp size={18}/> BXH hashtag {year}</h3>
   <small>Số bài đăng toàn hệ thống</small>
   {retry?<button onClick={retry}>Thử lại</button>:!tags?<p>Đang tải…</p>:tags.length?tags.map((t,i)=>
     <a key={t.tag} href={(select?location.pathname:'/bang-tin')+'?tag='+encodeURIComponent(t.tag)}
       aria-current={active===t.tag?'true':undefined}
       onClick={e=>{if(select&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();select(t.tag)}}}>
       <i>{i+1}</i><strong>#{t.tag}</strong><b>{t.total.toLocaleString('vi-VN')}</b>
     </a>):<p>Chưa có hashtag trong năm nay.</p>}
 </aside>
}
