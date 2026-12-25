import {useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,X} from 'lucide-react'

export default function Attachments({images}:{images:string[]}){
  const viewer=useRef<HTMLDialogElement>(null)
  const [index,setIndex]=useState<number|null>(null)
  function change(step:number){
    setIndex(n=>((n??0)+images.length+step)%images.length)
  }
  if(!images.length)return null
  return <>
    <ul className="attachments" aria-label="Ảnh đính kèm">
      {images.map((src,i)=><li key={src}>
        <button type="button" aria-label={'Phóng to ảnh '+(i+1)} onClick={()=>{
          setIndex(i)
          viewer.current?.showModal()
        }}>
          <img src={src.startsWith('/api/v1/media/cloud/')?src+'?thumb=1':src}
            onError={e=>{if(e.currentTarget.getAttribute('src')!==src)e.currentTarget.src=src}}
            loading="lazy" decoding="async" alt={'Ảnh đính kèm '+(i+1)} width={96} height={96}/>
        </button>
      </li>)}
    </ul>
    <dialog className="photoDialog" aria-label="Xem ảnh đính kèm" ref={viewer}
      onClose={()=>setIndex(null)} onKeyDown={e=>{
        if(e.key==='ArrowRight')change(1)
        if(e.key==='ArrowLeft')change(-1)
      }} onClick={e=>{if(e.target===e.currentTarget)viewer.current?.close()}}>
      <div>
        {images.length>1&&<button aria-label="Ảnh trước" onClick={()=>change(-1)}><ChevronLeft/></button>}
        <span aria-live="polite">{(index??0)+1} / {images.length}</span>
        {images.length>1&&<button aria-label="Ảnh sau" onClick={()=>change(1)}><ChevronRight/></button>}
        <button aria-label="Đóng ảnh" onClick={()=>viewer.current?.close()}><X/></button>
      </div>
      {index!==null&&<img key={index} src={images[index]} alt={'Ảnh phóng to '+(index+1)}/>}
    </dialog>
  </>
}
