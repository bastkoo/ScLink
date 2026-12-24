import {Owl} from './TreePets'
import {useEffect,useRef} from 'react'
import {Sparrow} from './Sparrow'

export default function ProfileBird({level,kind='sparrow'}:{level:number;kind?:'sparrow'|'owl'}){
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   const bird=ref.current!
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
   let timer=0,scrollTimer=0,flight:Animation|undefined
   let perch:Element|undefined
   let right=true
   function move(change:boolean){
     window.clearTimeout(timer)
     bird.dataset.pecking='false'
     const size=bird.offsetWidth
     const minTop=size*.8+78
     const cards=Array.from(document.querySelectorAll('.memberPage :is(.personalCard,.profileClub,.cupShelf,.showcase,.activityBoard,#my-posts,.thread)'))
       .map(card=>({card,rect:card.getBoundingClientRect()}))
       .filter(({rect})=>rect.width>=size&&rect.bottom>minTop&&rect.top<window.innerHeight-8)
     const edges=cards.filter(({rect})=>rect.top>=minTop)
     const list=edges.length?edges:cards
     const current=list.findIndex(item=>item.card===perch)
     const goal=list[current<0?0:(current+Number(change))%list.length]
     if(!goal){
       bird.style.visibility='hidden'
       perch=undefined
     }else{
       const from=bird.getBoundingClientRect()
       const fly=change&&!!perch&&!reduced.matches
       if(change)right=!right
       perch=goal.card
       const {rect}=goal
       const x=Math.min(window.innerWidth-size,Math.max(0,rect.left+(rect.width-size)*(right ? .88 : .12)))
       const edge=rect.top>=minTop?rect.top:Math.min(rect.bottom,window.innerHeight-8)
       const y=edge-size*.78
       flight?.cancel()
       bird.style.visibility='visible'
       bird.style.transform='translate3d('+x+'px,'+y+'px,0)'
       bird.dataset.left=String(right)
       bird.dataset.flying='false'
       if(fly){
         bird.dataset.flying='true'
         bird.dataset.left=String(x<from.left)
         const arc=Math.max(74,(y+from.top)/2-115)
         flight=bird.animate([
           {transform:'translate3d('+from.left+'px,'+from.top+'px,0)'},
           {transform:'translate3d('+(x+from.left)/2+'px,'+arc+'px,0)'},
           {transform:bird.style.transform}
         ],{duration:1350,easing:'ease-in-out'})
         flight.onfinish=()=>{
           bird.dataset.flying='false'
           bird.dataset.left=String(right)
         }
       }
     }
     if(!reduced.matches)timer=window.setTimeout(()=>{
       if(kind==='owl'||!perch){move(true);return}
       bird.dataset.pecking='true'
       timer=window.setTimeout(()=>move(true),2000)
     },kind==='sparrow'&&bird.dataset.flying==='true'?6350:5000)
   }
   function scroll(){
     bird.dataset.pecking='false'
     window.clearTimeout(timer)
     window.clearTimeout(scrollTimer)
     scrollTimer=window.setTimeout(()=>move(true),120)
   }
   function reset(){move(false)}
   reset()
   window.addEventListener('scroll',scroll,{passive:true})
   window.addEventListener('resize',reset)
   reduced.addEventListener('change',reset)
   return ()=>{
     flight?.cancel()
     window.clearTimeout(timer)
     window.clearTimeout(scrollTimer)
     window.removeEventListener('scroll',scroll)
     window.removeEventListener('resize',reset)
     reduced.removeEventListener('change',reset)
   }
 },[level,kind])
 return <div className="profileBird" data-level={level} ref={ref} aria-hidden="true">
   <svg viewBox="0 0 220 176">{kind==='owl'?<Owl level={level}/>:<><Sparrow level={level}/><g className="seeds" fill="#db952d"><ellipse cx="227" cy="170" rx="5" ry="3"/><ellipse cx="237" cy="168" rx="4" ry="3"/></g></>}</svg>
 </div>
}
