import {useEffect,useLayoutEffect,useState} from 'react'
import {client} from './queries'

const internal=/^\/(?:(?:hoi-dap|bang-tin|thong-bao|clb|trang-ca-nhan)(?:\/\d+)?|confession\/\d+|cuoc-thi|nhiem-vu|thu-cung)?$/
const positions=new Map<string,number>()
function savePosition(){
  if(positions.size>50)positions.delete(positions.keys().next().value!)
  positions.set(location.href,window.scrollY)
}
export function useNavigation(){
  const [route,show]=useState({id:0,top:0})
  useEffect(()=>{
    function move(top:number){
      client.removeQueries({predicate:q=>q.state.isInvalidated&&q.state.fetchStatus!=='fetching'})
      show(old=>({id:old.id+1,top}))
    }
    function click(event:MouseEvent){
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
      const link=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[href]'):null
      if(!link||link.target||link.hasAttribute('download')||link.origin!==location.origin||link.hash)return
      if(!internal.test(location.pathname)||!internal.test(link.pathname)||link.href===location.href)return
      event.preventDefault()
      savePosition()
      history.pushState(null,'',link.href)
      move(0)
    }
    function back(){
      if(internal.test(location.pathname))move(positions.get(location.href)??0)
    }
    function reset(){
      client.clear()
      positions.clear()
      if(internal.test(location.pathname))move(0)
    }
    function account(){
      reset()
      try{localStorage.setItem('scholink:session-change',String(Date.now()))}catch{/* disabled storage */}
    }
    function storage(e:StorageEvent){
      if(e.key==='scholink:session-change'){client.clear();location.reload()}
    }
    function restore(e:PageTransitionEvent){if(e.persisted&&internal.test(location.pathname))location.reload()}
    window.addEventListener('account-change',account)
    window.addEventListener('storage',storage)
    window.addEventListener('pageshow',restore)
    const enabled=internal.test(location.pathname)
    if(enabled){
      history.scrollRestoration='manual'
      document.addEventListener('click',click)
      window.addEventListener('popstate',back)
    }
    return ()=>{
      window.removeEventListener('account-change',account)
      window.removeEventListener('storage',storage)
      window.removeEventListener('pageshow',restore)
      document.removeEventListener('click',click)
      window.removeEventListener('popstate',back)
    }
  },[])
  useLayoutEffect(()=>{
    if(!route.id)return
    window.scrollTo(0,route.top)
    if(!route.top||!window.ResizeObserver)return
    const observer=new ResizeObserver(()=>{
      window.scrollTo(0,route.top)
      if(Math.abs(window.scrollY-route.top)<2)stop()
    })
    const timer=setTimeout(stop,2000)
    function stop(){
      observer.disconnect()
      clearTimeout(timer)
      window.removeEventListener('wheel',stop)
      window.removeEventListener('touchstart',stop)
    }
    observer.observe(document.body)
    window.addEventListener('wheel',stop)
    window.addEventListener('touchstart',stop)
    return stop
  },[route])
  return route.id
}
