import {Monkey,Owl} from './TreePets'
import {Sparrow} from './Sparrow'
import './pets.css'
import type {Species} from './petTypes'

export function Bean(){
 return <svg className="beanIcon" viewBox="0 0 40 40" aria-hidden="true">
   <path d="M21 4C8 3 1 15 5 27c4 13 24 12 30 2 5-9-2-14-10-12-5 1-5-2-2-5 3-3 2-7-2-8Z" fill="#8bd055" stroke="#32652c" strokeWidth="2.4"/>
   <path d="M6 23c4 10 22 9 29-3 6 16-25 25-29 3" fill="#55aa46"/>
   <path d="M10 17q1-7 8-8" fill="none" stroke="#efffc4" strokeWidth="4" strokeLinecap="round"/>
   <path d="M16 15q-2 11 11 7" stroke="#427530" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
 </svg>
}

export function PetArt({kind,level=1,mini=false}:{kind:Species;level?:number;mini?:boolean}){
 const cat=kind==='cat',dog=kind==='dog',ham=kind==='hamster',cap=kind==='capybara'
 const fur={owl:'',monkey:'',sparrow:'#ce8749',cat:'#ffac54',dog:'#edb16e',hamster:'#e9a759',capybara:'#b77a51'}[kind]
 const ink=cap?'#4d3026':'#593425'
 const cream=cap?'#d49a67':'#fff4de'
 const scale=mini?1:[0,.67,.84,1][level]
 const face=level===1?1.08:level===2?1:.94
 return <svg className={mini?'petArt miniPet':'petArt'} width={mini?64:240} height={mini?56:208} style={{height:"auto"}} viewBox="0 0 240 208" aria-hidden="true">
   {!mini&&<>
     <ellipse cx="120" cy="170" rx="115" ry="33" fill="#9bb8eb"/>
     <ellipse cx="120" cy="165" rx="115" ry="33" fill="#dae9ff"/>
     <ellipse cx="120" cy="165" rx="104" ry="26" fill="#bcd8ff" stroke="#fff" strokeDasharray="5 5"/>
     <ellipse cx="120" cy="168" rx={63*scale} ry="12" fill="#6186c5" opacity=".35"/>
   </>}
   {kind==='sparrow'||kind==='owl'||kind==='monkey'?<g transform={'translate(120 171) scale('+scale+') translate(-120 -171)'}>{kind==='owl'?<Owl level={level}/>:kind==='monkey'?<Monkey level={level}/>:<Sparrow level={level}/>}</g>:<g transform={'translate(120 171) scale('+scale+') translate(-120 -171)'} stroke={ink} strokeWidth="3.4" fill={fur} strokeLinecap="round" strokeLinejoin="round">
     {(cat||dog)&&<g className="petTail" fill="none">
       <path d="M148 154Q207 163 186 115" strokeWidth="23"/>
       <path d="M148 154Q207 163 186 115" stroke={fur} strokeWidth="16"/>
       <path d="m187 117 3 11" stroke={cream} strokeWidth="15"/>
     </g>}
     <path d="M78 157Q56 143 88 100H152Q185 145 162 157Q125 178 78 157Z"/>
     <ellipse cx="120" cy="141" rx="26" ry="24" fill={cream} stroke="none"/>
     {[88,152].map(x=><ellipse key={x} cx={x} cy="160" rx="19" ry="11" fill={cream}/>)}
     {level>=2&&<path d="M83 105Q120 120 157 105L122 143Z" fill={level===2?'#58bdc4':'#3462bf'}/>}
     {level===3&&<g><circle cx="121" cy="128" r="10" fill="#ffcb4f"/><path d="M121 122v11m-5-6h10" stroke="#fff3a3" strokeWidth="3"/></g>}
     <g className="petSway">
       <g transform={'translate(120 111) scale('+face+') translate(-120 -111)'}>
         {cat&&<path d="M68 66 67 17Q70 12 99 39H141Q170 12 173 17L172 66Z"/>}
         {cat&&<path d="M76 30 92 44 76 50ZM164 30 148 44 164 50Z" fill="#fa8171" stroke="none"/>}
         {(ham||cap)&&[76,164].map(x=><g key={x}><circle cx={x} cy="44" r={ham?22:13}/><circle cx={x} cy="44" r={ham?13:7} stroke="none" fill={ham?'#ffb1a0':'#724632'}/></g>)}
         <path d={cap?'M65 82Q63 30 118 31T175 82Q178 121 120 121T65 82Z':'M61 82Q60 34 120 34T179 82Q185 119 120 119T61 82Z'}/>
         {dog&&<path d="M85 45Q64 21 47 68T72 97ZM155 45Q176 21 193 68T168 97Z" fill="#995228"/>}
         {cat&&<path d="m99 38 7 15 4-17m4 0 6 21 6-21m4 0 4 17 7-15" fill="#c96c31" stroke="none"/>}
         {ham&&<path d="M64 84Q80 97 100 76L116 36H124L140 76Q160 97 176 84Q181 117 120 117T64 84" fill={cream} stroke="none"/>}
         {dog&&<ellipse cx="92" cy="74" rx="20" ry="24" fill="#fff4de" stroke="none"/>}
         <ellipse cx="120" cy={cap?94:98} rx={cap?36:23} ry={cap?24:18} stroke="none" fill={cap?'#835039':cream}/>
         {[92,148].map(x=><g key={x}>
           <g className="petEyes" fill="#382523" stroke="none">
             <ellipse cx={x} cy="76" rx={cap?5:7} ry={cap?6:9}/>
             <circle cx={x-2} cy="73" r="2.7" fill="white"/>
           </g>
           <ellipse cx={x<120?81:159} cy="90" rx="8" ry="4" fill="#ff937f" opacity=".75" stroke="none"/>
         </g>)}
         {cap?<path d="M109 88l4 4m18-4-4 4m-17 11q10 4 20 0" fill="none" strokeWidth="4"/>:<>
           <path d="M114 88q6-3 12 0l-6 6Z" fill={dog?'#402822':'#e57f72'} strokeWidth="2"/>
           {ham&&<rect x="114" y="98" width="12" height="10" rx="3" fill="white" strokeWidth="2"/>}
           <path d="M108 98q6 7 12-4 6 11 12 4" fill="none" strokeWidth="2.8"/>
         </>}
         {(cat||ham)&&<path d="m81 96-26-3m26 8-21 6m99-11 26-3m-26 8 21 6" strokeWidth="2"/>}
         {level===3&&<g transform="rotate(-7 123 32)">
           <path d="M99 35 94 10l16 10 12-16 11 16 17-10-5 25Z" fill="#ffcc4f"/>
           <path d="M122 19l5 6-5 6-5-6Z" stroke="none" fill="#ff785d"/>
         </g>}
       </g>
     </g>
     <g className="petPaw"><path d="M104 150q2-17-10-19-19 0-11 24" fill={fur}/><ellipse cx="93" cy="150" rx="12" ry="11" fill={cream}/></g>
     <ellipse cx="147" cy="149" rx="12" ry="13" fill={cream}/>
   </g>}
 </svg>
}
