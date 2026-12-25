import './sparrow.css'

export function Sparrow({level}:{level:number}){
 const adult=level===3
 const coat=adult?'#ac603b':level===2?'#d98c51':'#efb56f'
 return <g stroke="#563529" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
   <g className="birdFeet" fill="none">
     <path d="M104 146v22l-10 3m10-3 12 3m23-25v22l-9 3m9-3 12 3"/>
   </g>
   <g className="birdBody">
     <path d="M89 120L29 99Q14 100 39 120Q20 128 77 142" fill="#975032"/>
     <path d="M58 110Q64 66 92 58Q151 26 178 82Q202 155 123 159Q61 161 58 110Z" fill={coat}/>
     <path d="M83 134Q117 111 120 82L171 80Q199 150 127 156Q95 157 83 134" fill="#fff3d5" stroke="none"/>
     {level>1&&<path d="M97 92Q136 114 177 92L167 104L180 118L154 112Q117 110 97 92Z" fill={adult?'#169f9c':'#4faef0'} strokeWidth="3"/>}
     <g className="birdHead">
       <path d="M84 76Q82 42 118 35L110 24Q126 22 137 33Q184 31 189 67Q194 104 141 104Q86 104 84 76Z" fill={coat}/>
       <path d="M96 74Q106 50 139 60Q165 68 182 57Q200 98 145 102Q107 104 96 74" fill="#fff4da" stroke="none"/>
       <ellipse cx="128" cy="83" rx="12" ry="6" fill="#fc9b91" stroke="none"/>
       <g className="birdEye" stroke="none"><circle cx="157" cy="73" r="10" fill="#392826"/><circle cx="160" cy="69" r="3.7" fill="white"/></g>
       <path d="M185 68L207 78L185 85Q179 78 185 68Z" fill="#ffb83e" strokeWidth="3"/>
       {adult&&<g><path d="M113 35L103 11L122 20L134 4L145 20L164 11L155 36Z" fill="#ffda58"/><circle cx="134" cy="25" r="5" fill="#fa6963" stroke="none"/></g>}
     </g>
     <g className="birdWing">
       <path d="M111 103Q82 89 44 119Q43 127 62 128Q57 140 78 137Q100 147 116 124Q124 111 111 103Z" fill={adult?'#824634':'#ba7144'}/>
       <path d="M65 115Q86 115 98 108M82 125L98 119" stroke="#ffdaa0" fill="none" strokeWidth="6"/>
     </g>
   </g>
 </g>
}
