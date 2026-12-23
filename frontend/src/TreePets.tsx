import './treePets.css'

export function Owl({level}:{level:number}){
 const coat=['','#b598d3','#8872bc','#584a92'][level]
 return <g stroke="#382e56" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
   <path className="birdFeet" d="M84 152q-19 22 0 17l6-5q10 14 12-12m22 0q-10 22 6 16l6-5q13 14 12-11" fill="#ffc04b"/>
   <g className="birdBody">
     <ellipse cx="112" cy="114" rx="57" ry="47" fill={coat}/>
     <ellipse cx="113" cy="121" rx="38" ry="37" fill="#fff2de" stroke="none"/>
     <path d="m98 128 5 5 5-5m10 0 5 5 5-5m-20 11 5 5 5-5" fill="none" stroke={coat}/>
     <path className="birdWing" d="M76 96Q39 88 44 145Q84 137 76 96" fill={coat}/>
     <path className="owlWing" d="M148 96Q185 88 180 145Q140 137 148 96" fill={coat}/>
     {level>1&&<path d="M77 102Q114 118 148 102L144 117Q113 128 80 116Z" fill="#41c4bc"/>}
     <g className="birdHead">
       <path d="M53 58L47 19L79 36Q113 22 145 36L176 19L170 58Q195 115 112 113Q30 115 53 58Z" fill={coat}/>
       {[84,140].map(x=><g key={x}>
         <circle cx={x} cy="74" r="28" fill="#fff9ec" stroke="none"/>
         <g className="birdEye" style={{transformOrigin:x+'px 74px'}}>
           <circle cx={x} cy="74" r="18" fill="#35294f" stroke="#f6b33f"/>
           <path transform={'translate('+x+' 74)'} d="M-4-12L-1-5L6-2L-1 1L-4 8L-7 1L-14-2L-7-5Z" fill="white" stroke="none"/>
         </g>
         <ellipse cx={x} cy="97" rx="9" ry="4" fill="#ffabac" stroke="none"/>
       </g>)}
       <path d="M103 88L112 82L121 88L112 99Z" fill="#ffad38"/>
       {level===3&&<path d="M88 34L82 10L102 21L112 3L124 21L142 10L136 34Z" fill="#ffd75a"/>}
     </g>
   </g>
 </g>
}

export function Vine(){
 const stem='M190 -194 C174 -144 208 -128 188 -81 S198 -4 190 31 Q184 54 198 73'
 return <g className="vine" strokeLinecap="round" fill="none">
   <path d={stem} stroke="#285838" strokeWidth="12"/>
   <path d={stem} stroke="#83bb44" strokeWidth="6"/>
   <path d="M188 -191c-29 37 33 59 3 90s-3 75 10 80q18 8 8-5q-6-4-4 3" stroke="#518839" strokeWidth="4"/>
   {[[190,-190,1],[186,-163,-.79],[194,-118,.78],[186,-75,-.7],[185,-42,.57],[192,2,-.46],[195,68,.44]].map(([x,y,k])=>
     <g key={y} transform={'translate('+x+' '+y+') scale('+k+' '+Math.abs(k)+')'}>
       <g className="vineLeaf">
         <path d="M0 0 Q-36 -16 -56 24 Q-15 34 0 0Z" fill="#59b766" stroke="#285838" strokeWidth="4"/>
         <path d="M-2 1 Q-25 3 -48 21 L-23 16Z" fill="#a9dc58"/>
         <path d="M0 0 Q-24 4 -46 20 M-22 7l-11 0" stroke="#326e3d" strokeWidth="3"/>
       </g>
     </g>)}
 </g>
}

export function Monkey({level}:{level:number}){
 const fur=['','#d78547','#bc6338','#984124'][level]
 const skin='#ffe2b0'
 const tail='M131 138C183 189 221 106 185 105C159 104 170 136 185 121'
 return <g stroke="#50291f" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill={fur}>
   <g className="monkeyTail" fill="none">
     <path d={tail} strokeWidth="17"/>
     <path d={tail} stroke={fur} strokeWidth="10"/>
     <path d="M148 146Q164 154 177 143" stroke="#ffb66e" strokeWidth="3"/>
   </g>
   <g className="gripArm">
     <path d="M123 110Q171 93 180 37L197 39Q190 112 137 130"/>
     <rect x="178" y="15" width="25" height="30" rx="11" fill={skin}/>
     <path d="M201 25h-11m11 8h-11" strokeWidth="3"/>
     <path d="M179 37q-8-14 8-14q8 2-1 10" fill={skin}/>
   </g>
   <g className="monkeyLegs">
     {[false,true].map(right=><g key={String(right)} transform={right?'translate(207 0) scale(-1 1)':undefined}>
       <g className={right?'monkeyFootR':'monkeyFootL'}>
         <path d="M88 123Q55 129 66 159L84 163L100 143"/>
         <ellipse cx="76" cy="157" rx="17" ry="14" fill={skin}/>
         <path d="M65 153l4 3m2-7 3 4" strokeWidth="2.5"/>
       </g>
     </g>)}
   </g>
   <ellipse cx="104" cy="122" rx="37" ry="35"/>
   <ellipse cx="102" cy="136" rx="23" ry="18" fill={skin} stroke="none"/>
   <g className="restArm">
     <path d="M135 107Q168 119 142 143L126 131"/>
     <ellipse cx="135" cy="140" rx="13" ry="11" fill={skin}/>
   </g>
   {level>1&&<g fill="#23b4a4">
     <path d="M80 102L47 126L68 128L66 139L95 111Z"/>
     <path d="M68 99Q100 115 141 96L135 115L104 129L75 116Z"/>
     <path d="M88 116l16 7 19-10" fill="none" stroke="#a4fae2" strokeWidth="3"/>
   </g>}
   <g className="monkeyHead">
     {[47,157].map(x=><g key={x}>
       <circle cx={x} cy="66" r="23"/>
       <circle cx={x} cy="67" r="14" fill="#fd9a79" stroke="#9d492c" strokeWidth="3"/>
     </g>)}
     <path d="M44 66Q44 27 85 21Q77 15 78 9Q96 9 103 18Q109 5 125 8L119 21Q161 26 161 69Q161 112 103 113Q44 112 44 66Z"/>
     <path d="M102 49C68 14 27 84 78 102Q101 113 127 102C177 84 139 14 102 49Z" fill={skin} stroke="none"/>
     <ellipse cx="102" cy="88" rx="29" ry="19" fill="#fff1cf" stroke="none"/>
     {[76,128].map(x=><g key={x} stroke="none">
       <g className="monkeyEye" style={{transformOrigin:x+'px 68px'}}>
         <ellipse cx={x} cy="68" rx="10" ry="12" fill="#351e21"/>
         <ellipse cx={x} cy="75" rx="6" ry="3" fill="#995336"/>
         <circle cx={x-3} cy="63" r="4.3" fill="white"/>
         <circle cx={x+4} cy="71" r="2" fill="white"/>
       </g>
       <ellipse cx={x<100?67:137} cy="83" rx="10" ry="5" fill="#ff967f"/>
     </g>)}
     <path d="M98 79q4-3 8 0q-4 6-8 0" fill="#663029" strokeWidth="2"/>
     <path d="M91 88q12 5 22-1q-10 22-22 1Z" fill="#f57471" strokeWidth="3"/>
     {level===3&&<g><path d="M81 30L72 8L94 18L104 3L117 17L137 8L128 30Z" fill="#ffcd36"/><path d="M104 14l6 7-6 6-6-6Z" fill="#33cab6" strokeWidth="2"/></g>}
   </g>
   <g className="bananaHand">
     <path d="M74 110Q44 119 65 145L81 137"/>
     <g className="banana" strokeWidth="3">
       <path d="M72 136Q100 133 97 91Q115 127 80 146Z" fill="#fff2ac"/>
       <path className="peel" d="M81 135Q89 117 97 89Q111 125 81 135" fill="#ffca24"/>
       <path d="M84 125Q62 111 55 128Q69 121 78 141L90 135Q117 146 115 129Q105 133 99 120Z" fill="#ffd32d"/>
     </g>
     <ellipse cx="74" cy="140" rx="13" ry="11" fill="#ffdaa2"/>
   </g>
 </g>
}
