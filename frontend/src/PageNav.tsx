import './pageNav.css'

export default function PageNav({page,max,change}:{page:number;max:number;change:(n:number)=>void}){
 if(max<=1)return null
 const pages=[...new Set([1,page-1,page,page+1,max].filter(n=>n>=1&&n<=max))]
 return <nav className="pageNav" aria-label="Phân trang">
   <button aria-label="Trang trước" disabled={page<=1} onClick={()=>change(page-1)}>‹</button>
   {pages.map((n,i)=><span key={n}>
     {i>0&&n-pages[i-1]>1&&'…'}
     <button aria-label={'Trang '+n} aria-current={n===page?'page':undefined} onClick={()=>change(n)}>{n}</button>
   </span>)}
   <button aria-label="Trang sau" disabled={page>=max} onClick={()=>change(page+1)}>›</button>
 </nav>
}
