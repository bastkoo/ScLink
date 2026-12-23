import type {Species} from './petTypes'

export function WalkingPet({kind,level}:{kind:Exclude<Species,'cat'>;level:number}){
 const dog=kind==='dog', ham=kind==='hamster'
 const fur=dog?'#edb16e':ham?'#e9a759':'#b77a51'
 const shade=dog?'#bb7042':ham?'#c98043':'#885539'
 const belly=dog||ham?'#fff4de':'#d89964'
 const paw=ham?'#ffbcaa':dog?belly:'#704536'
 const ink='#4d3026'
 return <svg className="walkingPet" data-kind={kind} viewBox="0 0 112 80" fill={fur} stroke={ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
   {dog&&<g className="catTail">
     <path d="M36 50Q7 54 8 23Q9 19 14 25Q20 39 38 38Z"/>
     <path d="M10 32Q7 17 14 27L19 33Z" stroke="none" fill={belly}/>
   </g>}
   {ham&&<circle cx="24" cy="56" r="6" fill="#ffd2bb"/>}
   <g fill={shade}>
     <path className="catLeg rearFar" d="M40 54H51L50 68Q60 70 54 76H42Z"/>
     <path className="catLeg frontFar" d="M69 54H79L80 68Q90 71 84 76H71Z"/>
   </g>
   <g className="catBody">
     <path d={dog?'M29 52Q29 35 47 36L72 35Q91 42 81 60Q74 69 55 65Q27 69 29 52Z':ham?'M24 55Q24 29 56 29Q85 27 87 54Q91 72 55 71Q23 73 24 55Z':'M17 54Q17 30 43 30L72 32Q94 37 83 62Q79 71 44 69Q17 70 17 54Z'}/>
     <path d="M32 59Q54 68 79 53Q79 68 55 66Q37 68 32 59" fill={belly} stroke="none"/>
     {dog&&<path d="M37 41Q42 35 54 38Q56 53 46 51Q39 50 37 41" fill={shade} stroke="none"/>}
     {level>=2&&<path d="M69 35Q62 55 83 63L72 66L61 48Z" fill="#369cd2" strokeWidth="1.5"/>}
   </g>
   <g className="catLeg rearNear">
     <path d="M34 49Q25 59 35 74Q36 77 48 76Q53 71 44 68L49 58"/>
     <path d="M34 69H44Q51 72 47 75H37Z" fill={paw} stroke="none"/>
   </g>
   <g className="catHead">
     {!dog&&<circle cx="87" cy="26" r={ham?8:5} fill={shade}/>}
     <path d={dog?'M64 42Q60 19 82 19Q97 18 100 35L109 39Q112 58 87 56Q65 58 64 42Z':ham?'M61 45Q59 23 82 23Q99 22 104 42Q114 55 95 61Q61 69 61 45Z':'M61 40Q60 22 77 23L101 31Q110 34 109 51Q107 59 83 58Q60 58 61 40Z'}/>
     {dog?<path className="floppyEar" d="M78 23Q59 15 56 47Q58 57 70 51Q78 44 78 23Z" fill="#995635"/>:<g>
       <circle cx="68" cy="27" r={ham?10:6} fill={fur}/>
       <circle cx="68" cy="27" r={ham?6:3.5} fill={ham?'#ffaf9c':ink} stroke="none"/>
     </g>}
     <path d={ham?'M66 49Q74 42 87 48Q99 46 103 44Q113 59 88 61Q68 62 66 49':'M85 50Q90 36 107 40Q113 56 92 55Z'} fill={dog||ham?belly:'#805037'} stroke="none"/>
     <g className="catEyes" fill="#302025" stroke="none">
       <ellipse cx="87" cy="36" rx={ham?4:3} ry={ham?5:3.6}/>
       <circle cx="88" cy="34.5" r="1.2" fill="white"/>
     </g>
     <ellipse cx={ham?104:106} cy={ham?45:40} rx="4" ry="3" fill={ham?'#fc908a':ink} strokeWidth="1"/>
     <path d="M96 48q4 4 8-1" strokeWidth="1.6" fill="none"/>
     {ham&&<path d="M94 50l-10-2m10 5-10 2" strokeWidth="1.2"/>}
     {dog&&<path d="M97 50q0 12 6 0" fill="#ff8991" strokeWidth="1.5"/>}
     {level===3&&<path d="M74 22L69 9L79 14L84 4L90 14L99 10L95 24Z" fill="#ffdb56"/>}
   </g>
   <g className="catLeg frontNear">
     <path d="M61 57L62 73Q63 78 76 76Q80 71 72 68V58"/>
     <path d="M63 69H72Q78 72 75 75H65Z" fill={paw} stroke="none"/>
   </g>
   <g className="scratchPaw">
     <path d="M61 58Q62 49 75 45L80 52Q75 63 68 64"/>
     <ellipse cx="77" cy="48" rx="6" ry="7" fill={paw}/>
   </g>
 </svg>
}
