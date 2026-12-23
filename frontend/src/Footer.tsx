import {BookOpen,ArrowUpRight} from 'lucide-react'
import './footer.css'

export default function Footer(){
 return <footer className="appFooter">
   <div>
     <a className="footerBrand" href="/"><BookOpen size={24}/>SchoLink</a>
     <p>Phát triển bởi <strong>Nguyễn Quốc Đạt</strong></p>
     <nav aria-label="Liên kết của Nguyễn Quốc Đạt">
       <a href="https://www.facebook.com/qdat.11/" target="_blank" rel="noopener noreferrer">Facebook <ArrowUpRight size={15}/></a>
       <a href="https://github.com/bastkoo" target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight size={15}/></a>
     </nav>
   </div>
 </footer>
}
