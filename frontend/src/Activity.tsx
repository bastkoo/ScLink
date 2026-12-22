import {useEffect,useMemo,useRef,useState} from 'react'
import './activity.css'

const day=86400000
const shade=(n:number)=>n>50?5:n>=31?4:n>=16?3:n>=6?2:n?1:0
export default function Activity({days}:{days:Record<string,number>}){
 const viewport=useRef<HTMLDivElement>(null)
 const [detail,setDetail]=useState('')
 const [today]=useState(()=>new Date(new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})+'T00:00:00Z'))
 const offset=(today.getUTCDay()+6)%7
 const cells=useMemo(()=>Array.from({length:365+offset},(_,i)=>{
   const date=new Date(today.getTime()-(364+offset-i)*day)
   const key=date.toISOString().slice(0,10)
   const value=Number(days[key]||0)
   const label=date.toLocaleDateString('vi-VN',{timeZone:'UTC'})+' · '+value+' bình luận'
   return {date,key,value,label}
 }),[days,offset,today])
 useEffect(()=>{if(viewport.current)viewport.current.scrollLeft=viewport.current.scrollWidth},[])
 return <section className="activityBoard">
   <h2>Hoạt động bình luận</h2>
   <p>{cells.reduce((sum,c)=>sum+c.value,0).toLocaleString('vi-VN')} bình luận và câu trả lời trong 53 tuần</p>
   <div className="calendarWindow" ref={viewport}>
     <div className="calendarGrid">
       {['T2','T4','T6','CN'].map((d,i)=><small key={d} style={{gridColumn:1,gridRow:2+i*2}}>{d}</small>)}
       {cells.map(({date,key,value,label},i)=>{
         const col=2+Math.floor(i/7)
         return <div key={key} style={{display:'contents'}}>
           {i%7===0&&date.getUTCDate()<8&&col<54&&<small style={{gridColumn:col,gridRow:1}}>T{date.getUTCMonth()+1}</small>}
           <button style={{gridColumn:col,gridRow:2+i%7}} title={label} aria-label={label} data-shade={shade(value)}
             onFocus={()=>setDetail(label)} onMouseEnter={()=>setDetail(label)} onClick={()=>setDetail(label)}>{value>50?'S':''}</button>
         </div>
       })}
     </div>
   </div>
   <footer><span>{detail||'S · Hơn 50 lượt trong ngày'}</span><div>Ít {[0,1,2,3,4,5].map(n=><i key={n} data-shade={n}>{n===5?'S':''}</i>)} Nhiều</div></footer>
 </section>
}
