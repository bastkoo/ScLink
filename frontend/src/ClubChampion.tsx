import {useId} from 'react'
import './clubChampion.css'

export default function ClubChampion({year}:{year:number}){
 const gradient=useId()
 return <div className="clubChampion" title={'Vô địch CLB năm '+year} role="img" aria-label={'Vô địch CLB năm '+year}>
       <svg viewBox="0 0 80 76" aria-hidden="true">
         <defs><linearGradient id={gradient} x2=".65" y2="1"><stop stopColor="#fff9b2"/><stop offset=".34" stopColor="#ffbd32"/><stop offset=".55" stopColor="#fff6a3"/><stop offset="1" stopColor="#e9850c"/></linearGradient></defs>
         <path fill="#285ada" d="M24 43 14 75l13-6 7 7 6-26 6 26 7-7 13 6-10-32"/>
         <g fill={'url(#'+gradient+')'} stroke="#b9690b" strokeLinejoin="round">
           <circle cx="40" cy="36" r="28" strokeWidth="2"/>
           <circle cx="40" cy="36" r="22" fill="#203b80"/>
           <path d="M24 17 20 3l12 7 8-9 8 9 12-7-4 14Z"/>
           <path d="M40 16 46 29 61 31 50 41 53 56 40 49 27 56 30 41 19 31 34 29Z"/>
         </g>
         <path fill="#723800" d="m35 35 5-4h3v12h-5v-7l-3 2Z"/>
         <path fill="#ffba19" d="M6 9l2 6 6 2-6 2-2 6-2-6-4-2 4-2ZM73 38l2 6 5 2-5 2-2 6-2-6-5-2 5-2Z"/>
       </svg><b>{year}</b>
     </div>
}
