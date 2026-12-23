import {lazy,Suspense,useState} from 'react'
import {ArrowRight,Search} from 'lucide-react'
import {PageHeader} from './Shared'
import type {User} from './Account'
import Loading from './Loading'
import {PartyHat} from './Birthday'
import './dashboard.css'

const Portal=lazy(()=>import('./Portal'))

export default function Home(){
 const [user,setUser]=useState<User|null>()
 return <>
   <PageHeader onUser={setUser}/>
   <main className="dashboard">
     <section className="studyWelcome">
       {user?.birthdayToday&&<div className="studyDate"><span className="profileIcon"><PartyHat/>{user.avatar?<img src={user.avatar} alt=""/>:user.username[0]}</span>Chúc mừng sinh nhật, {user.name||user.username}!</div>}
       <h1>Hôm nay bạn muốn hỏi gì?</h1>
       <form role="search" action="/hoi-dap" className="studySearch">
         <Search size={21}/>
         <input aria-label="Tìm câu hỏi" name="q" placeholder="Tìm câu hỏi, #hashtag…" maxLength={100}/>
         <button>Tìm kiếm</button>
       </form>
       <a href="/hoi-dap">Khám phá Hỏi đáp <ArrowRight size={16}/></a>
     </section>
     <Suspense fallback={<Loading/>}><Portal key={user?.username??'guest'}/></Suspense>
   </main>
 </>
}
