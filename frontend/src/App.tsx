import Loading from './Loading'
import {lazy, Suspense} from 'react'
import {MessageCircle, ArrowLeft} from 'lucide-react'
import {sections, paths} from './navigation'
import {PageHeader, Weekly, Contest} from './Shared'
import './home.css'

const Community = lazy(() => import('./Community'))
const path=window.location.pathname.replace(/\/+$/,'') || '/'
const page=path==='/cong-dong' ? 0 : paths.indexOf(path)
document.title=(sections[page] ?? (path==='/'?'Trang chủ':'Không tìm thấy trang'))+' · SchoLink'

export default function App(){

 if(page>=0 && page<=3)return <Suspense fallback={<Loading label="Đang tải bảng tin"/>}><Community page={page}/></Suspense>
 return <>
   <PageHeader/>
   <main className="feature">
    <a href="/"><ArrowLeft size={18}/> Trang chủ</a>
    <h1>{sections[page] ?? 'Không tìm thấy trang'}</h1>
    {page===4&&<section className="panel"><MessageCircle/><p>Nhắn tin cá nhân và nhóm đang được phát triển.</p></section>}
    {page===5&&<Contest/>}
    {page===6&&<Weekly/>}
    {page>=5&&<p>Dữ liệu minh họa · Tính năng đang phát triển</p>}
   </main>
 </>
}
