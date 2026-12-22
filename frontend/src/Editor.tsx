import {lazy,Suspense,useEffect,useRef,useState,type FormEvent} from 'react'
import {EditorContent,useEditor} from '@tiptap/react'
import {Node,type Editor as TipEditor} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import {Bold,Italic,Underline,Strikethrough,Undo2,Redo2,Camera,Sigma,Send,VenetianMask} from 'lucide-react'
import {types,message} from './feedApi'
import {sections} from './navigation'
import {mathHtml,pack} from './content'
import Loading from './Loading'
import './composer.css'

const Formula=lazy(()=>import('./Formula'))

const math=Node.create({
  name:'math',inline:true,group:'inline',atom:true,
  addAttributes(){return {latex:{default:''}}},
  renderHTML({node}){return ['span',{},'$'+node.attrs.latex+'$']},
  addNodeView(){return ({node})=>{
    const dom=document.createElement('span')
    dom.className='inlineMath'
    dom.title='Chọn để sửa công thức'
    try{dom.innerHTML=mathHtml(node.attrs.latex)}catch{dom.textContent=node.attrs.latex}
    return {dom}
  }}
})

const photo=Image.extend({
  addAttributes(){return {...this.parent?.(),percent:{default:100}}},
  parseHTML(){return []},
  addNodeView(){return ({node,editor,getPos})=>{
    const dom=document.createElement('span')
    dom.className='insertedPhoto'
    const img=document.createElement('img')
    img.src=node.attrs.src
    img.alt='Ảnh đính kèm'
    const remove=document.createElement('button')
    remove.type='button'
    remove.setAttribute('aria-label','Gỡ ảnh')
    remove.textContent='×'
    remove.onclick=()=>{
      const pos=getPos()
      if(editor.isEditable&&pos!==undefined)editor.chain().focus().deleteRange({from:pos,to:pos+node.nodeSize}).run()
    }
    const size=document.createElement('label')
    size.className='photoSize'
    size.contentEditable='false'
    const slider=document.createElement('input')
    slider.type='range'
    slider.setAttribute('aria-label','Chi?u r?ng ?nh theo ph?n tr?m')
    slider.min='20'
    slider.max='100'
    slider.step='5'
    const value=document.createElement('output')
    function resize(percent:number){
      slider.value=String(percent)
      img.style.width=percent+'%'
      value.textContent=percent+'%'
      slider.setAttribute('aria-valuetext',percent+'%')
    }
    resize(node.attrs.percent??100)
    slider.oninput=()=>resize(slider.valueAsNumber)
    slider.onchange=()=>{
      const pos=getPos()
      if(editor.isEditable&&pos!==undefined){
        const tr=editor.state.tr.setNodeAttribute(pos,'percent',slider.valueAsNumber)
        editor.view.dispatch(tr)
      }
    }
    size.append('K?ch th??c',slider,value)
    dom.append(img,remove,size)
    return {
      dom,
      stopEvent:event=>event.target===remove||size.contains(event.target as HTMLElement),
      ignoreMutation:()=>true,
      update:next=>{
        if(next.type!==node.type||next.attrs.src!==node.attrs.src)return false
        resize(next.attrs.percent??100)
        return true
      }
    }
  }}
}).configure({inline:true})

const marks=[
  ['bold','In đậm',Bold],['italic','In nghiêng',Italic],
  ['underline','Gạch dưới',Underline],['strike','Gạch ngang',Strikethrough]
] as const

type EditorProps={
  page?:number;comment?:boolean;onSend:(body:FormData)=>Promise<void>
}

export default function Editor(props:EditorProps){
 const [version,reset]=useState(0)
 return <Composer key={version} {...props} onSend={async data=>{
   await props.onSend(data)
   reset(v=>v+1)
 }}/>
}

function Composer({page=0,comment=false,onSend}:EditorProps){
 const [kind,setKind]=useState(page||1)
 const [error,setError]=useState('')
 const [pending,setPending]=useState(false)
 const [formula,setFormula]=useState<{from:number;to:number;initial:string}|null>(null)
 const picker=useRef<HTMLInputElement>(null)
 const uploads=useRef(new Map<string,File>())
 const max=comment?3000:10000
 const editor=useEditor({
   extensions:[StarterKit.configure({heading:false,link:false,blockquote:false,codeBlock:false,bulletList:false,orderedList:false,listItem:false,listKeymap:false,horizontalRule:false,code:false}),math,...(comment?[]:[photo])],
   shouldRerenderOnTransaction:true,
   editorProps:{
     attributes:{role:'textbox','aria-multiline':'true','aria-label':comment?'Bình luận':'Nội dung bài viết'},
     handleClickOn(_view,_pos,node,pos){
       if(node.type.name!=='math')return false
       setFormula({from:pos,to:pos+node.nodeSize,initial:node.attrs.latex})
       return true
     },
     handlePaste(_view,event){
       const files=event.clipboardData?.files
       if(!files?.length)return false
       attach(editor,Array.from(files));return true
     },
     handleDrop(view,event,_slice,moved){
       if(moved)return false
       const files=event.dataTransfer?.files
       if(!files?.length)return false
       const pos=view.posAtCoords({left:event.clientX,top:event.clientY})
       if(pos)editor?.commands.setTextSelection(pos.pos)
       attach(editor,Array.from(files));return true
     }
   }
 })
 function release(){
   uploads.current.forEach((_,src)=>URL.revokeObjectURL(src))
   uploads.current.clear()
 }
 useEffect(()=>()=>release(),[])
 function attach(target:TipEditor|null,files:File[]){
   if(!target?.isEditable||!files.length)return
   if(comment){setError('Chỉ có thể chèn ảnh trong bài viết.');return}
   if(pack(target.getJSON()).photos.length+files.length>4||files.some(f=>f.size>2097152||!['image/png','image/jpeg','image/webp'].includes(f.type))){
     setError('Chọn tối đa 4 ảnh JPG, PNG hoặc WebP, mỗi ảnh không quá 2 MB.');return
   }
   setError('')
   const nodes=files.map(file=>{
     const src=URL.createObjectURL(file)
     uploads.current.set(src,file)
     return {type:'image',attrs:{src}}
   })
   target.chain().focus().insertContent(nodes).run()
 }
 if(!editor)return <Loading/>
 function close(){
   setFormula(null);editor?.commands.focus()
 }
 async function submit(event:FormEvent){
   event.preventDefault()
   if(!editor||pending||formula)return
   const {content,empty,photos}=pack(editor.getJSON())
   if(empty||content.length>max){setError('Nhập nội dung hợp lệ, tối đa '+max+' ký tự tính cả định dạng.');return}
   const data=new FormData()
   data.set('content',content)
   if(!comment)data.set('type',types[kind])
   for(const src of photos){
     const file=uploads.current.get(src)
     if(!file||photos.length>4){setError('Hãy chọn lại ảnh từ thiết bị, tối đa 4 ảnh.');return}
     data.append('images[]',file)
   }
   setPending(true);setError('');editor.setEditable(false)
   try{
     await onSend(data)

   }catch(e){setError(message(e))}
   finally{setPending(false);if(!editor.isDestroyed)editor.setEditable(true)}
 }
 const placeholder=comment?'Viết bình luận…':kind===1?'Bạn đang thắc mắc điều gì?':kind===2?'Có chuyện gì vui hôm nay?':'Điều bạn muốn thổ lộ…'
 return <form className={comment?'editor reply':'editor panel'} onSubmit={submit}>
   <fieldset disabled={pending}>
     {!comment&&<>
       <div className="composerHead"><h2>Đăng bài</h2>
         <select aria-label="Loại bài viết" value={kind} onChange={e=>setKind(Number(e.target.value))}>
           {sections.slice(1,4).map((name,i)=><option key={name} value={i+1}>{name}</option>)}
         </select>
       </div>
       {kind===3&&<div className="privacy"><VenetianMask size={18}/>Tên bạn sẽ được ẩn. Tránh để lộ danh tính trong ảnh và nội dung.</div>}
     </>}
     <div className="paper">
       <div className="formatBar" role="group" aria-label="Định dạng văn bản" onMouseDown={e=>e.preventDefault()}>
         {marks.map(([mark,label,Icon])=><button type="button" key={mark} aria-label={label} title={label}
           aria-pressed={editor.isActive(mark)} onClick={()=>editor.chain().focus().toggleMark(mark).run()}><Icon size={17}/></button>)}
         <button type="button" aria-label="Hoàn tác" title="Hoàn tác" disabled={!editor.can().undo()} onClick={()=>editor.chain().focus().undo().run()}><Undo2 size={17}/></button>
         <button type="button" aria-label="Làm lại" title="Làm lại" disabled={!editor.can().redo()} onClick={()=>editor.chain().focus().redo().run()}><Redo2 size={17}/></button>
       </div>
       <div className="writing">
         {editor.isEmpty&&<span>{placeholder}</span>}
         <EditorContent editor={editor}/>
       </div>
     </div>
     {error&&<p role="alert">{error}</p>}
     <div className="tools">
       {!comment&&<>
         <input ref={picker} hidden type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>{
           attach(editor,Array.from(e.target.files??[]));e.target.value=''
         }}/>
         <button type="button" title="Tối đa 4 ảnh, 2 MB mỗi ảnh" onClick={()=>picker.current?.click()}><Camera size={19}/>Ảnh</button>
       </>}
       <button type="button" aria-haspopup="dialog" onClick={()=>{
         const {from,to}=editor.state.selection
         setFormula({from,to,initial:''})
       }}><Sigma size={19}/>LaTeX</button>
       <button className="primary" disabled={pending||editor.isEmpty||!!formula}>{pending?<Loading label="Đang gửi"/>:<><Send size={16}/>{comment?'Gửi':'Đăng bài'}</>}</button>
     </div>
   </fieldset>
   {formula&&<Suspense fallback={<Loading label="Đang mở trình soạn toán"/>}>
     <Formula initial={formula.initial} close={close} insert={latex=>{
       editor.chain().focus().insertContentAt({from:formula.from,to:formula.to},{type:'math',attrs:{latex}}).run()
       setFormula(null);setError('')
     }}/>
   </Suspense>}
 </form>
}
