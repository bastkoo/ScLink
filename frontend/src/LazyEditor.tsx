import {lazy,Suspense,type ComponentProps} from 'react'
import Loading from './Loading'

const Editor=lazy(()=>import('./Editor'))

export default function LazyEditor(props:ComponentProps<typeof Editor>){
  return <Suspense fallback={<div className="editor panel" style={{minHeight:props.comment?120:245}}><Loading label="Đang mở ô soạn"/></div>}>
    <Editor {...props}/>
  </Suspense>
}
