function Classmate({right=false}:{right?:boolean}){
 const skin=right?'#e9a577':'#ffca96'
 const sweater=right?'#398881':'#e89253'
 return <g transform={right?'translate(360 0) scale(-1 1)':undefined}>
   <rect x="36" y="116" width="50" height="68" rx="16" fill="#7694c4"/>
   <path d="M54 178Q50 103 87 104Q112 104 122 177Z" fill={sweater}/>
   <path d="M75 103L94 123L102 105" fill="#fff8eb"/>
   <g className={right?'meetingListen':'meetingSpeak'}>
     {!right&&<path d="M65 70Q35 55 35 94Q34 115 18 121Q55 142 64 99Z" fill="#433957"/>}
     <circle cx="65" cy="79" r="10" fill="#f7c154"/>
     <path d="M78 89H98L94 111Q82 117 78 102Z" fill={skin}/>
     <path d="M59 74Q61 46 91 47Q115 47 118 75L123 83L117 86Q116 106 91 103Q65 99 59 74" fill={skin}/>
     <path d={right?'M67 96Q47 75 58 55L52 48L68 49Q86 29 102 43L111 38L110 47Q131 52 115 70L91 62L79 82L70 80Z':'M68 99Q43 84 59 55Q79 29 110 47Q123 52 122 69Q105 70 94 58L79 82L74 81Z'} fill={right?'#233b5a':'#433957'}/>
     <circle cx="74" cy="83" r="7" fill={skin}/>
     <ellipse cx="105" cy="76" rx="2.8" ry="3.6" fill="#273650"/>
     <ellipse cx="98" cy="85" rx="6" ry="3" fill="#ed886b"/>
     <path d="M105 91q5 4 10-1" stroke="#994d43" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
     {right&&<g stroke="#243654" strokeWidth="2.5" fill="none"><circle cx="106" cy="76" r="11"/><path d="M95 76L78 75"/></g>}
   </g>
   <g className={right?'meetingWrite':'meetingPoint'}>
     <path d="M75 127Q78 151 95 155L125 151" fill="none" stroke={sweater} strokeWidth="21" strokeLinecap="round"/>
     <path d="M126 144L143 141L157 134Q163 134 158 141L150 146Q156 158 129 157Z" fill={skin}/>
     {right&&<path d="M141 124L154 159" stroke="#244977" strokeWidth="5" strokeLinecap="round"/>}
   </g>
 </g>
}

export default function ClubMeeting(){
 return <svg className="clubMeeting" viewBox="0 0 360 204" aria-hidden="true">
   <path d="M34 177C-10 92 100 10 158 30C269 -6 371 89 322 178Z" fill="#cddff3"/>
   <ellipse cx="180" cy="184" rx="155" ry="10" fill="#bfd6ec"/>
   <g className="meetingIdea">
     <path fill="white" d="M219 9h49q12 0 12 12v10q0 12-12 12h-36l-16 10 2-10q-11-1-11-12V21Q207 9 219 9Z"/>
     {[228,243,258].map(x=><circle key={x} cx={x} cy="26" r="4" fill="#5186b6"/>)}
   </g>
   <path d="M136 150Q139 93 179 91Q219 95 224 150" fill="#4864a4"/>
   <path d="M156 93L180 119L202 93" fill="#fff"/>
   <g className="meetingCenter">
     <circle cx="166" cy="31" r="17" fill="#49344a"/>
     <path d="M145 87Q127 29 180 29Q229 29 214 84Z" fill="#49344a"/>
     <rect x="171" y="84" width="18" height="20" rx="7" fill="#edaa7c"/>
     <ellipse cx="180" cy="65" rx="31" ry="30" fill="#ffcb9d"/>
     <path d="M146 63Q183 53 186 42Q194 54 214 60Q215 31 182 31Q147 30 146 63" fill="#49344a"/>
     {[167,193].map(x=><g key={x}><circle cx={x} cy="68" r="3" fill="#413349"/><ellipse cx={x} cy="76" rx="6" ry="3" fill="#f79d85"/></g>)}
     <path d="M173 80q7 7 14 0" fill="none" stroke="#ad594f" strokeWidth="2.5" strokeLinecap="round"/>
   </g>
   <path d="M92 132H268L303 174H57Z" fill="#f6d3a6"/>
   <rect x="57" y="172" width="246" height="12" rx="5" fill="#c68c68"/>
   <path d="M125 144Q152 135 180 144Q208 135 235 144L245 165Q204 157 180 168Q156 157 115 165Z" fill="#fffaf1"/>
   <path d="M180 144V167M143 149h24m-28 6h27m28-6h20m-20 6h24" stroke="#adc2e2" strokeWidth="2"/>
   <Classmate/><Classmate right/>
   <path d="M131 98H211L203 142H139Z" fill="#dfeaf9" stroke="#97b3d7" strokeWidth="2"/>
   <circle cx="171" cy="120" r="5" fill="white"/>
   <path d="M134 142H218" stroke="#7994b7" strokeWidth="5" strokeLinecap="round"/>
 </svg>
}
