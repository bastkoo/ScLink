export default function SchIcon({size=18}:{size?:number}){
 return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{verticalAlign:'middle',flexShrink:0}}>
   <circle cx="12" cy="12" r="11" fill="#e79516" stroke="#a85c05" strokeWidth="1.2"/>
   <circle cx="12" cy="11" r="9.6" fill="#ffd449" stroke="#fff1a5" strokeWidth="1.4"/>
   <path d="M15 7.6C13 5.7 8.7 6.4 8.7 9c0 3.5 6.5 1.2 6.5 5 0 2.7-4.6 3.3-6.7 1.3" fill="none" stroke="#854208" strokeWidth="2.4" strokeLinecap="round"/>
 </svg>
}
