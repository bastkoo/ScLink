import {useEffect,useRef} from 'react'
import './birthday.css'

export function PartyHat(){
 return <svg className="partyHat" role="img" aria-label="Sinh nhật hôm nay" viewBox="0 0 64 68">
   <path d="M6 56 31 9 58 56Q34 66 6 56" fill="#ff5779" stroke="white" strokeWidth="3" strokeLinejoin="round"/>
   <path d="M22 29 27 19 40 28 47 40ZM11 50 16 40 56 51 58 57 47 60Z" fill="#ffde64"/>
   <path d="M6 55Q32 63 58 55" fill="none" stroke="#684ac4" strokeWidth="7" strokeLinecap="round"/>
   <circle cx="31" cy="10" r="8" fill="#ffd548" stroke="white" strokeWidth="3"/>
 </svg>
}
export function BirthdayConfetti(){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
   const canvas=ref.current
   if(!canvas)return
   const reduced=matchMedia('(prefers-reduced-motion: reduce)')
   let stopped=false
   let timer:number
   let reset:(()=>void)|undefined
   void import('canvas-confetti').then(({default:confetti})=>{
     if(stopped)return
     const launch=confetti.create(canvas,{resize:true})
     reset=()=>launch.reset()
     function fire(){
       if(document.hidden||reduced.matches)return
       const small=window.innerWidth<700
       for(const side of [0,1])void launch({
         particleCount:small?12:22,angle:side?116:64,startVelocity:small?34:46,
         spread:36,gravity:.85,scalar:small?.65:.85,ticks:145,
         origin:{x:side,y:.82},colors:['#ff5c89','#ffce32','#6e55e5','#32cbae','#3988ff']
       })
     }
     fire();timer=window.setInterval(fire,1750)
   }).catch(()=>{})
   return ()=>{stopped=true;clearInterval(timer);reset?.()}
 },[])
 return <canvas ref={ref} aria-hidden="true" className="birthdayPaper"/>
}
