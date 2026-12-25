export default function ChatFriends(){
 return <svg className="chatFriends" viewBox="0 0 184 100" fill="none" aria-hidden="true">
   <ellipse cx="92" cy="91" rx="79" ry="6" fill="#9cc7ee" opacity=".42"/>
   <path d="M9 48h9m-4.5-4.5v9M161 23h10m-5-5v10" stroke="#5599dc" strokeWidth="3" strokeLinecap="round"/>
   <g stroke="#20395e" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
     <path d="M24 90q0-25 23-25t25 25Z" fill="#ffc956"/>
     <path d="m37 68 10 13 10-13" fill="white"/>
     <path d="M34 81v9m26-9v9"/>
     <g className="friendHead">
       <path d="M28 57Q17 27 42 28q11-8 21 2l9-2-4 10-3 19Z" fill="#294570"/>
       <path d="M32 51c-10-6-12 11 1 10 8 19 36 10 34-7l-1-11-8-7q-6 9-17 8l2-5q-9 2-11 12Z" fill="#ffd4a9"/>
       <path d="M47 51v3m13-3v3m-9 5q3 4 7 0" strokeWidth="3"/>
       <path d="M39 58h4" stroke="#f2927e" strokeWidth="4"/>
     </g>
     <path d="M119 56q-18-38 20-32 17-13 21 7 1 6-6 10 15 28-5 41h-31Z" fill="#4a3047"/>
     <path d="M111 90q2-25 23-25 23 0 25 25Z" fill="#5795fb"/>
     <path d="M122 69q9 21 22 0" fill="white"/>
     <path d="M129 80v5m9-5v5" stroke="white"/>
     <g className="friendHead second">
       <path d="M149 51c10-6 11 11-1 10-8 18-35 11-34-7V42q11 1 19-10 1 11 16 13Z" fill="#ffbd94"/>
       <path d="M121 52v3m12-3v3m-10 5q3 4 7 0" strokeWidth="3"/>
       <path d="M138 58h4" stroke="#ed8278" strokeWidth="4"/>
       <path d="m145 36 4-5m0 8 4-5" stroke="#ffcb60"/>
     </g>
     <g className="chatBubble">
       <path d="M69 4h28a11 11 0 0 1 0 22H81l-10 8 1-8h-3a11 11 0 0 1 0-22Z" fill="#2975df" stroke="#2463bc"/>
       <g fill="white" stroke="none">
         {[74,83,92].map(x=><circle key={x} cx={x} cy="15" r="2.5"/>)}
       </g>
     </g>
     <g className="chatBubble second">
       <path d="M85 39h12a10 10 0 0 1 10 10v4l4 10-10-4H85a10 10 0 0 1 0-20Z" fill="white" stroke="#7db4eb"/>
       <path d="M91 56q-12-8-6-12 3-2 6 2 3-4 6-2 6 4-6 12Z" fill="#f36c86" stroke="none"/>
     </g>
   </g>
 </svg>
}
