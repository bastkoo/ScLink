import 'katex/dist/katex.min.css'
import katex from 'katex'

export const mathOptions = {trust:false, maxExpand:150, maxSize:8, strict:'ignore' as const}
export function mathHtml(latex:string,displayMode=false){
  return katex.renderToString(latex,{...mathOptions,displayMode})
}
