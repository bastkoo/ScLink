import {welcomeScene} from './welcomeScene'
import {useStickyOffset} from './useStickyOffset'
import {lazy,Suspense,useState,useEffect,useRef} from 'react'
import {ArrowRight,Search} from 'lucide-react'
import {PageHeader} from './Shared'
import type {User} from './Account'
import Loading from './Loading'
import {PartyHat} from './Birthday'
import './dashboard.css'

const Portal=lazy(()=>import('./Portal'))

const Board=lazy(()=>import('./HomeBoard'))

function HomeBoard(){
 const section=useRef<HTMLElement>(null)
 const [ready,setReady]=useState(false)
 useEffect(()=>{
   if(!section.current)return
   if(!window.IntersectionObserver){
     const timer=setTimeout(()=>setReady(true),0)
     return ()=>clearTimeout(timer)
   }
   const observer=new IntersectionObserver(entries=>{
     if(entries.some(e=>e.isIntersecting)){setReady(true);observer.disconnect()}
   },{rootMargin:'0px 0px 240px'})
   observer.observe(section.current)
   return ()=>observer.disconnect()
 },[])
 useStickyOffset(section)
 return <section ref={section} className="homeBoard" aria-label="Bảng tin">
   {ready&&<Suspense fallback={<Loading/>}><Board/></Suspense>}
 </section>
}

function useWelcomeScene(){
  const [scene,setScene] = useState(()=>welcomeScene())
  useEffect(()=>{
    let timer:number
    function sync(){
      window.clearTimeout(timer)
      const now = new Date()
      setScene(welcomeScene(now))
      timer = window.setTimeout(sync,3600000 - now.getTime() % 3600000)
    }
    sync()
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('pageshow',sync)
    return ()=>{
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange',sync)
      window.removeEventListener('pageshow',sync)
    }
  },[])
  return scene
}

export default function Home(){
 const scene=useWelcomeScene()
 const [user,setUser]=useState<User|null>()
 return <>
   <PageHeader onUser={setUser}/>
   <main className="dashboard">
     <section className="studyWelcome" data-scene={scene}>
       {user?.birthdayToday&&<div className="studyDate"><span className="profileIcon"><PartyHat/>{user.avatar?<img src={user.avatar} alt=""/>:user.username[0]}</span>Chúc mừng sinh nhật, {user.name||user.username}!</div>}
       <h1>Hôm nay bạn muốn hỏi gì?</h1>
       <form role="search" action="/hoi-dap" className="studySearch">
         <Search size={21}/>
         <input aria-label="Tìm câu hỏi" name="q" placeholder="Tìm câu hỏi, #hashtag…" maxLength={100}/>
         <button>Tìm kiếm</button>
       </form>
       <a href="/hoi-dap">Khám phá Hỏi đáp <ArrowRight size={16}/></a>
     </section>
     <Suspense fallback={<Loading/>}>
       <Portal>{user!==undefined&&<HomeBoard key={user?.username??'guest'}/>}</Portal>
     </Suspense>
   </main>
 </>
}
