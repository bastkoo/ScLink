import Brand from './Brand'
import './footer.css'

export default function Footer(){
 return <footer className="appFooter">
   <div>
     <a className="footerBrand" href="/" aria-label="SchoLink – Trang chủ"><Brand/></a>
     <p>Phát triển bởi <strong>Nguyễn Quốc Đạt</strong></p>
     <nav aria-label="Liên kết của Nguyễn Quốc Đạt">
       <a href="https://www.facebook.com/qdat.11/" target="_blank" rel="noopener noreferrer" aria-label="Facebook" title="Facebook">
         <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12a12 12 0 1 0-13.875 11.855V15.47H7.078V12h3.047V9.356c0-3.008 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.49 0-1.955.925-1.955 1.874V12h3.328l-.532 3.47h-2.796v8.385A12 12 0 0 0 24 12Z"/></svg>
       </a>
       <a href="https://github.com/bastkoo" target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub">
         <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.24c-3.34.73-4.04-1.41-4.04-1.41-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.21.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49.99.11-.78.42-1.31.76-1.61-2.66-.3-5.46-1.33-5.46-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.62-5.47 5.92.43.37.81 1.1.81 2.22v3.31c0 .32.22.7.83.58A12 12 0 0 0 12 .3Z"/></svg>
       </a>
     </nav>
   </div>
 </footer>
}
