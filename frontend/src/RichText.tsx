import {lazy,Suspense,memo,type ReactNode} from 'react'
import {unpack,type Part} from './content'

const Equation=lazy(()=>import('./Equation'))
function equation(code:string,index:number,block=false){
  return <Suspense key={index} fallback={code}><Equation code={code} block={block}/></Suspense>
}

function textRun(text:string,mask:number){
  let body:ReactNode=text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g).map((part,i)=>{
    if(i%2===0)return part.split(/((?<![\p{L}\p{N}_@])@[a-zA-Z0-9_-]{1,50}(?![\p{L}\p{N}_-])|(?<![\p{L}\p{M}\p{N}_#])#[\p{L}\p{M}\p{N}_]{1,64}(?![\p{L}\p{M}\p{N}_]))/u)
      .map((word,j)=>j%2?<strong key={j} className={word.startsWith('#')?'postHashtag':'mention'}>{word}</strong>:word)
    if(part.length>1004||i>99)return part
    const block=part.startsWith('$$')
    return equation(part.slice(block?2:1,block?-2:-1),i,block)
  })
  if(mask&1)body=<strong>{body}</strong>
  if(mask&2)body=<em>{body}</em>
  if(mask&4)body=<u>{body}</u>
  if(mask&8)body=<s>{body}</s>
  return body
}

export default memo(function RichText({text}:{text:string}){
  const parts:Part[]=unpack(text)??[['t',text,0]]
  if(parts.every(p=>p[0]==='i'||(p[0]==='t'&&!p[1].trim())))return null
  return <div className="rich">{parts.map((part,i)=>{
    if(part[0]==='i')return ' '
    if(part[0]==='m')return equation(part[1],i)
    return <span key={i}>{textRun(part[1],part[2])}</span>
  })}</div>
})
