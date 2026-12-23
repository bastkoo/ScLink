import SchIcon from './SchIcon'
import {BeanBalance} from './Pets'
import {lazy,Suspense,useState} from 'react'
import {ArrowUpRight, Award, GraduationCap, Heart} from 'lucide-react'
import {PageHeader} from './Shared'
import type {User} from './Account'
import Loading from './Loading'
import {PartyHat} from './Birthday'
import './dashboard.css'

function Welcome(){
 return <section className="welcomeSky">
   <div>
     <span><GraduationCap size={21}/> Cộng đồng học sinh</span>
     <h1>Chào mừng đến với <strong>SchoLink!</strong></h1>
     <p>Cùng gỡ bài khó, kể chuyện lớp và tìm thêm bạn mới.</p>
     <a href="/hoi-dap">Khám phá Hỏi đáp <ArrowUpRight size={18}/></a>
   </div>
   <svg aria-hidden="true" viewBox="0 0 480 320">
     <defs>
       <linearGradient id="skyCloud" x2="0" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#a8ddff"/></linearGradient>
       <path id="gleam" d="M0-15 Q2-2 12 0 Q2 2 0 15 Q-2 2-12 0 Q-2-2 0-15"/>
     </defs>
     <circle cx="320" cy="138" r="121" fill="#fff" opacity=".09"/>
     <circle cx="320" cy="138" r="98" fill="#fff" opacity=".12"/>
     <path d="M20 299C222 294 191 164 117 203S137 323 258 149" stroke="#fff" strokeWidth="3" strokeDasharray="6 9" fill="none" strokeLinecap="round"/>
     <g className="skyPlane">
       <path fill="#93c4ff" d="M236 146L253 212 412 48Z"/>
       <path fill="#1749af" d="M253 212L267 155 307 169Z"/>
       <path fill="#fff" d="M159 121L412 48 236 146Z"/>
       <path fill="url(#skyCloud)" d="M267 155L412 48 349 204Z"/>
     </g>
     <g fill="#fff4a4">
       <use href="#gleam" x="137" y="85"/><use href="#gleam" x="403" y="191"/>
       <use href="#gleam" x="248" y="43"/><use href="#gleam" x="76" y="153"/>
     </g>
     <path fill="url(#skyCloud)" d="M88 336Q125 304 206 304Q219 263 274 274C290 211 380 203 408 256Q428 228 451 234Q479 163 551 202V336Z"/>
   </svg>
 </section>
}

function Profile({user}:{user:User|null|undefined}){
 if(user===null)return <Welcome/>
 if(!user)return <section className="profileCard"><Loading label="Đang tải hồ sơ"/></section>
 const name=user?.name||user?.username||'bạn'
 const initials=name.trim().split(/\s+/).slice(-2).map(s=>Array.from(s)[0]).join('').slice(0,2).toUpperCase()
 const school=[user?.className,user?.school].filter(Boolean).join(' · ')
 return <section className="profileCard">

     <div className="identity">
       <div className="profileIcon">{user.birthdayToday&&<PartyHat/>}{user?.avatar?<img src={user.avatar} alt=""/>:initials}</div>
       <div><h1>{user.birthdayToday?'Chúc mừng sinh nhật':'Chào'} {name}!</h1>
       <p>@{user.username}</p>{school&&<p>{school}</p> }</div>
     </div>
     <dl>
       <div><dt><Award/>Danh hiệu</dt><dd>{user.title||'Chưa có danh hiệu'}</dd></div>
       <div><dt><SchIcon/>Điểm Sch</dt><dd>{(user.sch??0).toLocaleString('vi-VN')}</dd></div>
       <div><dt><Heart/>Lượt thích</dt><dd>{(user.hearts??0).toLocaleString('vi-VN')}</dd></div>
       <BeanBalance key={user.username}/>
     </dl>
 </section>
}

const Portal=lazy(()=>import('./Portal'))

export default function Home(){
 const [user,setUser]=useState<User|null>()
 return <>
   <PageHeader onUser={setUser}/>
   <main className="dashboard">
     <Profile user={user}/>
     <Suspense fallback={<Loading/>}><Portal key={user?.username??'guest'}/></Suspense>
   </main>
 </>
}
