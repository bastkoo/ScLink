import {mathHtml} from './math'

export default function Equation({code,block}:{code:string;block:boolean}){
  let html:string
  try{html=mathHtml(code,block)}catch{return code}
  return <span className={block?'equation':'inlineMath'} dangerouslySetInnerHTML={{__html:html}}/>
}
