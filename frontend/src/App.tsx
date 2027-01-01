import {useNavigation} from './useNavigation'
import './clubLinks.css'
import Home from './Home'
import Footer from './Footer'
import Loading from './Loading'
import {lazy, Suspense,useState,useEffect} from 'react'
import {sections, paths} from './navigation'
import {PageHeader} from './Shared'
import './home.css'

const Wolf=lazy(()=>import('./Wolf'))
const Games=lazy(()=>import('./Games'))
const Arena=lazy(()=>import('./Arena'))
const Quiz=lazy(()=>import('./Quiz'))
const ClubAdmin=lazy(()=>import('./ClubAdmin'))
const Clubs=lazy(()=>import('./Clubs'))
const Pomodoro=lazy(()=>import('./Pomodoro'))
const Announcement=lazy(()=>import('./Announcement'))
const Admin=lazy(()=>import('./Admin'))
const Feature=lazy(()=>import('./Portal').then(m=>({default:m.Feature})))
const Question=lazy(()=>import('./Question'))
const ProfilePage=lazy(()=>import('./ProfilePage'))
const Community = lazy(() => import('./Community'))
export default function App(){
 const route=useNavigation()
 return <><Page key={route}/>{!/^\/giai-tri\/(?:ma-soi\/)?\d+\/?$/.test(location.pathname)&&<Footer/>}</>
}

function GamePage({wolf,id}:{wolf:boolean;id:number}){
 const [user,setUser]=useState<import('./Account').User|null>()
 useEffect(()=>{
   if(user===null&&(wolf||id))window.dispatchEvent(new Event('scholink-login'))
 },[user,wolf,id])
 return <>
   {(!id||!user)&&<PageHeader onUser={setUser}/>}
   <Suspense fallback={<Loading/>}>
     {user===undefined?<Loading/>:!user?<Games id={0} guest/>:wolf?<Wolf id={id}/>:<Games id={id}/>}
   </Suspense>
 </>
}

function Page(){
const path=window.location.pathname.replace(/^\/tam-chuyen(?=\/|$)/,'/bang-tin').replace(/\/+$/,'') || '/'
const arena=path.match(/^\/dau-truong\/([1-9]\d{0,15})$/)?.[1]
const exam=path.match(/^\/cuoc-thi\/([1-9]\d{0,15})(?:\/(thi|bxh))?$/)
const contestSettings=path.match(/^\/quan-ly\/cuoc-thi\/([1-9]\d{0,15})\/cai-dat$/)?.[1]
const announcement=path.match(/^\/thong-bao\/([1-9]\d{0,17})$/)?.[1]
const member=path.match(/^\/trang-ca-nhan\/([1-9]\d{0,17})$/)?.[1]
const channel=paths.indexOf('/'+path.split('/')[1])
const questionId=channel>=1&&channel<=3?(path.slice(paths[channel].length).match(/^\/([1-9]\d{0,17})$/)?.[1] ??
 (path===paths[channel]?new URLSearchParams(location.search).get('post')?.match(/^[1-9]\d{0,17}$/)?.[0]:undefined)):undefined
const page=(path==='/cong-dong') ? 2 : paths.indexOf(path)
const club=path.match(/^\/clb(?:\/([1-9]\d*))?$/)
const game=path.match(/^\/giai-tri(?:\/([1-9]\d*))?$/)
const wolf=path.match(/^\/giai-tri\/ma-soi(?:\/([1-9]\d*))?$/)
const personal=wolf?'Ma Sói':game?'Giải trí':arena?'Đấu trường Tri thức':path==='/quan-ly/clb'?'Quản lý CLB':club?'Câu lạc bộ':path==='/pomodoro'?'Pomodoro':path==='/thu-cung'?'Thú cưng':exam?(exam[2]==='thi'?'Phòng thi':'Chi tiết cuộc thi'):contestSettings?'Cài đặt cuộc thi':path==='/thong-bao'?'Tất cả thông báo':announcement?'Thông báo':path==='/quan-ly'?'Quản lý':path==='/tai-khoan'?'Thông tin tài khoản':path==='/trang-ca-nhan'||member?'Trang cá nhân':null
const title=(questionId?(channel===1?'Chi tiết câu hỏi':'Chi tiết bài viết'):personal ?? sections[page] ?? (path==='/'?'Trang chủ':'Không tìm thấy trang'))+' · SchoLink'
useEffect(()=>{document.title=title},[title])



 if(path==='/quan-ly/clb')return <><PageHeader/><Suspense fallback={<Loading/>}><ClubAdmin/></Suspense></>
 if(wolf||game)return <GamePage wolf={!!wolf} id={Number((wolf||game)?.[1]||0)}/>
 if(club)return <><PageHeader/><Suspense fallback={<Loading/>}><Clubs id={Number(club[1])||undefined}/></Suspense></>
 if(path==='/pomodoro')return <><PageHeader/><Suspense fallback={<Loading/>}><Pomodoro/></Suspense></>
 if(arena)return <><PageHeader/><Suspense fallback={<Loading/>}><Arena id={Number(arena)}/></Suspense></>
 if(exam)return <><PageHeader/><Suspense fallback={<Loading/>}><Quiz id={Number(exam[1])} board={exam[2]!=='thi'}/></Suspense></>
 if(announcement||path==='/thong-bao')return <Suspense fallback={<Loading/>}><Announcement id={announcement}/></Suspense>
 if(contestSettings||path==='/quan-ly')return <Suspense fallback={<Loading/>}><Admin contestId={contestSettings?Number(contestSettings):undefined}/></Suspense>
 if(questionId)return <Suspense fallback={<Loading/>}><Question channel={channel} id={questionId}/></Suspense>
 if(personal||page===4)return <Suspense fallback={<Loading/>}><ProfilePage member={member} path={path}/></Suspense>
 if(page===3){location.replace('/#confession');return <Loading/>}
 if(page===0)return <Home/>
 if(page>=1 && page<=3)return <Suspense fallback={<Loading label="Đang tải bảng tin"/>}><Community page={page}/></Suspense>
 return <>
   <PageHeader/>
   <main className={page===5?'feature competitionPage':'feature'}>
    {page!==5&&<h1>{sections[page] ?? 'Không tìm thấy trang'}</h1>}
    {page>=5&&<Suspense fallback={<Loading/>}><Feature page={page}/></Suspense>}
   </main>
 </>
}
