import Brand from './Brand'
import NoticeStrip from './NoticeStrip'
import type {ReactNode} from 'react'
import {Gamepad2,Newspaper,Trophy,UsersRound} from 'lucide-react'
import Account, {type AccountProps} from './Account'

export function PageHeader({children,onUser}:{children?:ReactNode}&AccountProps){
 return <header><div className={children?'bar':'homeBar'}>
   <a className="brand" href="/" aria-label="SchoLink – Trang chủ"><Brand/></a>
   <nav className="topRoutes" aria-label="Điều hướng chính">
     <a href="/bang-tin" aria-current={location.pathname.startsWith('/bang-tin')?'page':undefined}><Newspaper size={18}/>Bảng tin</a>
     <a href="/cuoc-thi" aria-current={location.pathname==='/cuoc-thi'?'page':undefined}><Trophy size={18}/>Cuộc thi vui</a>
     <a href="/clb" aria-current={location.pathname==='/clb'||location.pathname.startsWith('/clb/')?'page':undefined}><UsersRound size={18}/>Câu lạc bộ</a>
     <a href="/giai-tri" aria-current={location.pathname.startsWith('/giai-tri')?'page':undefined}><Gamepad2 size={18}/>Giải trí</a>
   </nav>
   {children}
   <Account onUser={onUser}/>
 </div><NoticeStrip/></header>
}
