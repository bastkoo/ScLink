import {memo,type CSSProperties} from 'react'
import {createPortal} from 'react-dom'
import './season.css'

const labels={
 sakura:'Cánh hoa anh đào',
 apricot:'Cánh hoa mai',
 autumn:'Lá mùa thu',
 snow:'Bông tuyết',
}
type Kind=keyof typeof labels
export type Effect=Kind|'off'

function Shape({kind,full=false}:{kind:Kind;full?:boolean}){
 const cherry=kind==='sakura'
 const flower=cherry||kind==='apricot'
 return <svg viewBox="0 0 40 40" aria-hidden="true" fill="none">
   {kind==='snow'?<g strokeLinecap="round" strokeLinejoin="round">
     {[0,60,120,180,240,300].map(angle=><g key={angle} transform={'rotate('+angle+' 20 20)'}>
       <path d="M20 20V3M14 8l6 5 6-5M17 4l3 3 3-3" stroke="#6bb7ef" strokeWidth="3.6"/>
       <path d="M20 20V3M14 8l6 5 6-5M17 4l3 3 3-3" stroke="#fff" strokeWidth="2"/>
     </g>)}
     <circle cx="20" cy="20" r="4" fill="#d9f5ff" stroke="white" strokeWidth="2"/>
   </g>:flower?<g transform={full?undefined:'translate(-20 0) scale(2)'}>
     {(full?[0,72,144,216,288]:[0]).map(angle=><g key={angle} transform={'rotate('+angle+' 20 20)'}>
       <path d={cherry?'M20 20C13 16 9 4 17 2L20 5 23 2C31 4 27 16 20 20Z':'M20 20C10 17 10 3 19 2C30 1 30 16 20 20Z'} fill={cherry?'#ff8cb2':'#ffbd20'}/>
       <path d="M20 20Q21 9 15 5Q10 12 20 20" fill={cherry?'#ffc6da':'#fff19b'}/>
       <path d="M20 20Q25 15 25 8Q29 14 20 20" fill={cherry?'#ef5589':'#ff8a05'}/>
     </g>)}
     {full&&<circle cx="20" cy="20" r="4" fill={cherry?'#ffe376':'#f78212'}/>}
   </g>:<g strokeLinejoin="round">
     <path d="M20 34L8 31L11 28L2 19L8 18L6 11L15 16L14 6L18 8L22 1L25 9L29 7L26 17L36 12L34 19L39 20L29 28L31 31Z" fill="#f78224"/>
     <path d="M20 34L8 31L11 28L2 19L20 27L14 6L18 8L22 1Z" fill="#ffc341"/>
     <path d="M20 34L29 28L39 20L31 30L31 31Z" fill="#dc4623"/>
     <path d="M18 39L22 8M9 20L20 28L32 20" stroke="#b84c24" strokeWidth="1.4"/>
   </g>}
 </svg>
}

export function SeasonSettings({active,change}:{active:Effect;change:(value:Effect,label:string)=>void}){
 return <div className="seasonSettings">
   <p>Áp dụng trên Trang chủ, Bảng tin và Hỏi đáp. Bật một hiệu ứng sẽ tự tắt hiệu ứng trước.</p>
   {(Object.keys(labels) as Kind[]).map(kind=><label key={kind} data-season={kind}>
     <span><Shape kind={kind} full/></span>
     <strong>{labels[kind]} rơi</strong>
     <input type="checkbox" role="switch" checked={active===kind} onChange={e=>change(e.target.checked?kind:'off',labels[kind])}/>
   </label>)}
 </div>
}

const particles=Array.from({length:36},(_,i)=>{
 const depth=(i*17%29)/29
 const x=i%4===0?18+i*53%65:i%2===0?1+i*7%17:81+i*11%18
 return {
   left:x+'%',width:10+depth*17+'px',opacity:(.44+depth*.48)*(i%4===0?.58:1),
   '--drift':(i%3===0?-1:1)*(15+i*23%54)+'px',
   '--fall':(21-depth*10)+'s','--delay':-(i*5.417%21)+'s',
   '--sway':(3+i*11%17/5)+'s','--spin':(4+i*7%11)+'s',
 } as CSSProperties
})

export const Season=memo(function Season({effect}:{effect?:Effect}){
 if(!effect||effect==='off'||!(effect in labels))return null
 return createPortal(<div key={effect} className="seasonSky" data-season={effect} aria-hidden="true">
   {particles.map((style,i)=><div key={i} style={style}><div>
     <Shape kind={effect} full={i%11===0}/>
   </div></div>)}
 </div>,document.body)
})
