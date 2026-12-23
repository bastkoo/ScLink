import {WalkingPet} from './WalkingPet'
import type {Species} from './petTypes'
import {useEffect,useRef} from 'react'
import './profileCat.css'

type Pose='walk'|'scratch'|'run'|'watch'|'jump'

export default function ProfileCat({kind='cat',level=1}:{kind?:Exclude<Species,'sparrow'|'owl'|'monkey'>;level?:number}){
 const pet=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   const el=pet.current!
   const footer=document.querySelector('.appFooter')
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
   let x=0,edge=0,floor=0,size=0,dir=1
   let frame=0,last=0,elapsed=0,walked=0,scratchUntil=0
   let jumpStart=-10,peak=0,flight=0
   let pointer:{x:number;y:number;time:number}|undefined
   function measure(){
     size=el.offsetWidth
     edge=Math.max(0,document.documentElement.clientWidth-size)
     x=Math.min(edge,x)
     floor=Math.min(window.innerHeight,footer?.getBoundingClientRect().top??Infinity)
     el.style.bottom=Math.max(0,window.innerHeight-floor)+'px'
   }
   function point(e:PointerEvent){
     if(e.pointerType==='mouse')pointer={x:e.clientX,y:e.clientY,time:performance.now()}
   }
   function forget(){pointer=undefined}
   function draw(pose:Pose,height:number){
     if(el.dataset.pose!==pose)el.dataset.pose=pose
     el.style.transform='translate3d('+x+'px,0,0)'
     el.style.setProperty('--cat-dir',String(dir))
     el.style.setProperty('--lift',-height+'px')
     el.style.setProperty('--shadow-scale',String(1-Math.min(.55,height/240)))
   }
   function tick(now:number){
     const dt=last?Math.min(.06,(now-last)/1000):0
     last=now;elapsed+=dt
     const mouse=pointer&&now-pointer.time<1600?pointer:null
     const above=mouse?floor-mouse.y:Infinity
     const chasing=mouse&&above>=0&&above<=size*1.85
     const airborne=elapsed-jumpStart<flight
     let pose:Pose='walk'
     if(chasing){
       if(scratchUntil>elapsed){scratchUntil=0;walked=0}
       const delta=mouse.x-(x+size/2)
       if(Math.abs(delta)>size*.24)dir=Math.sign(delta)
       const distance=Math.abs(delta)<size*.24?0:delta-dir*size*.22
       const step=Math.min(Math.abs(distance),dt*310)
       if(Math.abs(distance)>3){
         x+=Math.sign(distance)*step
         pose='run'
       }else pose='watch'
       if(!airborne&&above>size*.69&&Math.abs(distance)<size*.5&&elapsed-jumpStart>1.1){
         peak=Math.min(128,Math.max(36,above-size*.42))
         flight=2*Math.sqrt(2*peak/1450)
         jumpStart=elapsed
       }
     }else if(!airborne){
       if(walked>=5){scratchUntil=elapsed+3;walked=0}
       if(elapsed<scratchUntil)pose='scratch'
       else{
         walked+=dt
         x+=dir*dt*65
         if(x>=edge)dir=-1
         if(x<=0)dir=1
       }
     }
     x=Math.max(0,Math.min(edge,x))
     const t=flight?(elapsed-jumpStart)/flight:1
     const jumping=t>=0&&t<1
     draw(jumping?'jump':pose,jumping?4*peak*t*(1-t):0)
     frame=requestAnimationFrame(tick)
   }
   function restart(){
     cancelAnimationFrame(frame)
     last=0;forget();measure()
     if(reduced.matches)draw('watch',0)
     else if(!document.hidden)frame=requestAnimationFrame(tick)
   }
   measure();x=edge*.14;draw('walk',0)
   const observer=new ResizeObserver(measure)
   observer.observe(document.body)
   if(footer)observer.observe(footer)
   window.addEventListener('scroll',measure,{passive:true})
   window.addEventListener('resize',measure)
   window.addEventListener('pointermove',point,{passive:true})
   window.addEventListener('blur',forget)
   document.documentElement.addEventListener('pointerleave',forget)
   document.addEventListener('visibilitychange',restart)
   reduced.addEventListener('change',restart)
   restart()
   return ()=>{
     cancelAnimationFrame(frame);observer.disconnect()
     window.removeEventListener('scroll',measure)
     window.removeEventListener('resize',measure)
     window.removeEventListener('pointermove',point)
     window.removeEventListener('blur',forget)
     document.documentElement.removeEventListener('pointerleave',forget)
     document.removeEventListener('visibilitychange',restart)
     reduced.removeEventListener('change',restart)
   }
 },[])
 return <div className="profileCat" data-level={level} ref={pet} aria-hidden="true">
   <div className="catShadow"/>
   {kind!=='cat'?<WalkingPet kind={kind} level={level}/>:<svg viewBox="0 0 112 80" fill="#ffa84e" stroke="#603923" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
     <g className="catTail" fill="none">
       <path d="M40 53C10 58 24 12 10 24" strokeWidth="13"/>
       <path d="M40 53C10 58 24 12 10 24" stroke="#f49b3e" strokeWidth="8.5"/>
       <path d="M15 23Q13 21 10 24" stroke="#fff2d6" strokeWidth="8.5"/>
       <path d="m15 33 7-2m-5 10 7-2" stroke="#be5e2d" strokeWidth="3"/>
     </g>
     <g className="catLeg rearFar" fill="#dc7634"><path d="M40 53h11l-1 14q9 5 3 9H41Z"/></g>
     <g className="catLeg frontFar" fill="#dc7634"><path d="M69 52h10l1 15q9 5 3 9H71Z"/></g>
     <g className="catBody">
       <path d="M30 57Q28 36 50 37L76 39Q90 43 83 59T50 68Q31 70 30 57Z"/>
       <path d="M47 62Q62 63 74 52L80 59Q76 69 55 67Z" stroke="none" fill="#fff4d8"/>
       <path d="m43 39 5 10 2-11m6 1 4 8 2-8" stroke="none" fill="#cb6328"/>
       <path d="M69 42q-4 13 11 18" fill="none" stroke="#176fa9" strokeWidth="5"/>
       <circle cx="78" cy="60" r="4" fill="#ffe477"/>
     </g>
     <g className="catLeg rearNear">
       <path d="M35 50q-9 12 0 24 2 4 14 2 4-5-5-8l4-9" />
       <path d="M34 69q6-3 11 0 6 3 3 6H37Z" fill="#fff4dc" stroke="none"/>
     </g>
     <g className="catHead">
       <path d="M64 32 62 12q1-4 16 7 7-2 14 1l11-9q3 3 0 22 9 22-17 24-33 1-22-25Z"/>
       <path d="m66 17 2 11 6-6Zm34 0-6 6 6 5Z" fill="#fa9080" stroke="none"/>
       <path d="m78 20 4 9 1-10m3 0 1 8 4-6" fill="#ce632b" stroke="none"/>
       <path d="M72 46Q77 41 86 42T102 46Q99 55 86 55T72 46Z" fill="#fff7e4" stroke="none"/>
       <g className="catEyes" fill="#382b2c" stroke="none">
         <ellipse cx="79" cy="36" rx="3.3" ry="4.3"/><ellipse cx="97" cy="36" rx="3.3" ry="4.3"/>
         <circle cx="80" cy="34.5" r="1.2" fill="white"/><circle cx="98" cy="34.5" r="1.2" fill="white"/>
       </g>
       <path d="M85 41h5l-2.5 3Z" fill="#b45645" strokeWidth="1.4"/>
       <path d="M82 46q3 3 5.5-2 2 5 5.5 2M72 42l-11-2m11 5-11 2m40-5 8-2m-8 5 8 2" strokeWidth="1.35" fill="none"/>
       <path d="M72 39h3m25 0h2" stroke="#f0876e" strokeWidth="3"/>
     </g>
     <g className="catLeg frontNear">
       <path d="M61 57l2 17q2 4 14 2 4-5-5-8V57"/>
       <path d="M64 69h8q7 2 4 6H65Z" fill="#fff5dc" stroke="none"/>
     </g>
     <g className="scratchPaw">
       <path d="M61 58q-2-8 9-17l7 6q-1 11-9 15" />
       <ellipse cx="74" cy="43" rx="6" ry="7" fill="#fff3de"/>
       <path d="m72 38 1 3m3-3v3" strokeWidth="1.2"/>
     </g>
     {level===3&&<path d="M73 19 68 6l10 5 5-9 7 9 9-5-5 13Z" fill="#ffdb56"/>}
   </svg>}
 </div>
}
