import {useEffect,useRef} from 'react'
import {Monkey,Vine} from './TreePets'

export default function ProfileMonkey({level}:{level:number}){
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   const el=ref.current!
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
   let last=window.scrollY, direction=1,rest=0,meal=0,finish=0
   let current:Element|undefined,jump:Animation|undefined
   function stopMeal(){
     window.clearTimeout(meal)
     window.clearTimeout(finish)
     el.dataset.eating='false'
   }
   function eat(){
     el.dataset.eating='true'
     finish=window.setTimeout(()=>{el.dataset.eating='false'},2000)
     meal=window.setTimeout(eat,6000)
   }
   function land(change:boolean){
     stopMeal()
     const bottom=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2
     const size=el.offsetWidth
     const footer=document.querySelector('.appFooter')?.getBoundingClientRect().top??window.innerHeight
     const cards=Array.from(document.querySelectorAll('.memberPage :is(.personalCard,.profileClub,.cupShelf,.showcase,.activityBoard,.thread)'))
       .map(card=>({card,r:card.getBoundingClientRect()}))
       .filter(({r})=>r.width>=size&&r.bottom>90+size&&r.top<window.innerHeight-size*1.7)
     const index=cards.findIndex(c=>c.card===current)
     const next=index>=0?cards[index+(change?direction:0)]??cards[index]:direction>0?cards[0]:cards.at(-1)
     const from=el.getBoundingClientRect()
     const x=Math.max(0,Math.min(window.innerWidth-size*1.22,(next?.r.right??window.innerWidth)-size*.86))
     const y=bottom?Math.min(footer,window.innerHeight)-size*.78:Math.min(window.innerHeight-size*.85,Math.max(85,next?.r.top??85)+size*194/220)
     const dest='translate3d('+x+'px,'+y+'px,0)'
     const animate=change&&!reduced.matches&&dest!==el.style.transform
     current=next?.card
     jump?.cancel()
     el.style.transform=dest
     el.dataset.seated=String(bottom)
     el.dataset.jumping=String(animate)
     if(animate){
       jump=el.animate([
         {transform:'translate3d('+from.left+'px,'+from.top+'px,0)'},
         {transform:'translate3d('+Math.max(0,x-size*.75)+'px,'+Math.max(76,(from.top+y)/2-85)+'px,0)'},
         {transform:dest}
       ],{duration:600,easing:'ease-in-out'})
       jump.onfinish=()=>{el.dataset.jumping='false'}
     }
     if(bottom)meal=window.setTimeout(eat,animate?610:0)
     else meal=window.setTimeout(eat,6000)
   }
   function scroll(){
     stopMeal()
     if(window.scrollY!==last)direction=window.scrollY>last?1:-1
     last=window.scrollY
     window.clearTimeout(rest)
     rest=window.setTimeout(()=>land(true),120)
   }
   function reset(){land(false)}
   reset()
   window.addEventListener('scroll',scroll,{passive:true})
   window.addEventListener('resize',reset)
   return ()=>{
     stopMeal()
     jump?.cancel()
     window.clearTimeout(rest)
     window.removeEventListener('scroll',scroll)
     window.removeEventListener('resize',reset)
   }
 },[level])
 return <div className="profileMonkey" data-level={level} ref={ref} aria-hidden="true">
   <svg viewBox="0 0 220 176">
     <g className="swing">
       <Vine/>
       <Monkey level={level}/>
     </g>
   </svg>
 </div>
}
