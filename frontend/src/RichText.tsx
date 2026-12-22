import {memo,type ReactNode} from 'react'
import 'katex/dist/katex.min.css'
import {mathHtml,unpack,type Part} from './content'

function equation(code:string,index:number,block=false){
  try{
    return <span key={index} className={block?'equation':'inlineMath'}
      dangerouslySetInnerHTML={{__html:mathHtml(code,block)}}/>
  }catch{return code}
}

function textRun(text:string,mask:number){
  let body:ReactNode=text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g).map((part,i)=>{
    if(i%2===0||part.length>1004||i>99)return part
    const block=part.startsWith('$$')
    return equation(part.slice(block?2:1,block?-2:-1),i,block)
  })
  if(mask&1)body=<strong>{body}</strong>
  if(mask&2)body=<em>{body}</em>
  if(mask&4)body=<u>{body}</u>
  if(mask&8)body=<s>{body}</s>
  return body
}

export default memo(function RichText({text,images=[],zoom}:{
  text:string;images?:string[];zoom?:(src:string)=>void
}){
  const parts:Part[]=unpack(text)??[['t',text,0]]
  const used=new Set<number>()
  function photo(n:number,percent=100){
    const src=images[n]
    if(!src||used.has(n))return null
    used.add(n)
    return <button key={'photo'+n} className="postPhoto" style={{width:percent+"%"}} type="button" onClick={()=>zoom?.(src)}>
      <img loading="lazy" src={src} alt={'Ảnh đính kèm '+(n+1)}/>
    </button>
  }
  return <div className="rich">{parts.map((part,i)=>{
    if(part[0]==='i')return photo(part[1],part[2])
    if(part[0]==='m')return equation(part[1],i)
    return <span key={i}>{textRun(part[1],part[2])}</span>
  })}{images.map((_,i)=>photo(i))}</div>
})
