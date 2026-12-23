import {useEffect,type RefObject} from 'react'

export function useStickyOffset(section:RefObject<HTMLElement|null>){
 useEffect(()=>{
   const header=document.querySelector('#root>header')
   const el=section.current
   if(!header||!el||!window.ResizeObserver)return
   const observer=new ResizeObserver(()=>el.style.setProperty('--home-sticky',header.getBoundingClientRect().height+14+'px'))
   observer.observe(header)
   return ()=>observer.disconnect()
 },[section])
}
