import {Clock3} from 'lucide-react'
export default function GameTime({minutes,onChange,disabled}:{minutes:number;onChange:(n:number)=>void;disabled:boolean}){
 return <label className="gameTime"><Clock3 size={17}/> Mỗi người
   <select value={minutes} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}>
     {[3,5,10,15,30].map(n=><option key={n} value={n}>{n} phút</option>)}
   </select>
 </label>
}
