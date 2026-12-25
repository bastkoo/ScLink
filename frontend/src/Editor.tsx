import {cachedRead,client} from './queries'
import {errorToast} from './feedback'
import MailHeart from './MailHeart'
import {lazy,Suspense,useEffect,useRef,useState,type FormEvent} from 'react'
import {EditorContent,useEditor} from '@tiptap/react'
import {Node,type Editor as TipEditor} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import {Bold,Italic,Underline,Strikethrough,Undo2,Redo2,Camera,Sigma,Send} from 'lucide-react'
import {api,types,message} from './feedApi'
import {sections} from './navigation'
import {pack,editableDocument} from './content'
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
    dom.textContent=node.attrs.latex
    void import('./math').then(({mathHtml})=>{
      dom.innerHTML=mathHtml(node.attrs.latex)
    }).catch(()=>{})
    return {dom}
  }}
})

const marks=[
  ['bold','In đậm',Bold],['italic','In nghiêng',Italic],
  ['underline','Gạch dưới',Underline],['strike','Gạch ngang',Strikethrough]
] as const

type Grade={grade:number;name:string;subjects:{code:string;name:string}[]}


type EditorProps={
  initial?:{content:string;images:string[];grade?:number|null;subject_code?:string|null}
  club?:boolean;loginRequired?:boolean;page?:number;comment?:boolean;onSend:(body:FormData)=>Promise<void>
}

export default function Editor(props:EditorProps){
 const [version,reset]=useState(0)
 return <Composer key={version} {...props} onSend={async data=>{
   await props.onSend(data)
   reset(v=>v+1)
 }}/>
}

function MentionList({editor}:{editor:TipEditor}){
 const {selection}=editor.state
 const left=selection.$from.parent.textBetween(0,selection.$from.parentOffset,' ',' ')
 const match=selection.empty?left.match(/(?:^|[^\p{L}\p{N}_@])@([\w-]{0,50})$/u):null
 const term=match?.[1]
 const [result,setResult]=useState<{term:string;names:string[]}>()
 useEffect(()=>{
   if(term===undefined)return
   const controller=new AbortController()
   const timer=setTimeout(()=>{
     api<string[]>('mentions?q='+encodeURIComponent(term),'GET',undefined,controller.signal)
       .then(names=>{if(!controller.signal.aborted)setResult({term,names})}).catch(()=>{})
   },160)
   return ()=>{clearTimeout(timer);controller.abort()}
 },[term])
 if(term===undefined||term!==result?.term||!result.names.length)return null
 return <div className="mentionList" aria-label="Gợi ý tên">
   {result.names.map(name=><button key={name} type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{
     editor.chain().focus().insertContentAt({from:selection.from-term.length-1,to:selection.from},'@'+name+' ').run()
   }}>@{name}</button>)}
 </div>
}

function Composer({club=false,loginRequired=false,page=0,comment=false,initial,onSend}:EditorProps){
 const kind=page||1
 const question=!comment&&kind===1

 const [grade,setGrade]=useState(String(initial?.grade??''))
 const [subject,setSubject]=useState(initial?.subject_code??'')
 const [grades,setGrades]=useState(()=>client.getQueryData<Grade[]>(['curriculum','curriculum']))
 const [loadError,setLoadError]=useState(false)
 const [revision,retry]=useState(0)
 function retryGrades(){setLoadError(false);retry(v=>v+1)}
 useEffect(()=>{
   if(!question)return
   let active=true
   cachedRead('curriculum','curriculum',86400000,async signal=>{
     const rows=await api<Grade[]>('curriculum','GET',undefined,signal)
     if(!rows.length)throw new Error()
     return rows
   }).then(rows=>{if(active)setGrades(rows)}).catch(()=>{if(active)setLoadError(true)})
   return ()=>{active=false}
 },[question,revision])
 const subjects=grades?.find(row=>row.grade===Number(grade))?.subjects??[]
 const missing=question&&!subjects.some(item=>item.code===subject)
 const [pending,setPending]=useState(false)
 const [formula,setFormula]=useState<{from:number;to:number;initial:string}|null>(null)
 const picker=useRef<HTMLInputElement>(null)
 const uploads=useRef(new Map<string,File>())
 const [images,setImages]=useState<string[]>(initial?.images??[])
 const max=comment?3000:10000
 const editor=useEditor({
   content:initial?editableDocument(initial.content):undefined,
   extensions:[StarterKit.configure({heading:false,link:false,blockquote:false,codeBlock:false,bulletList:false,orderedList:false,listItem:false,listKeymap:false,horizontalRule:false,code:false}),math],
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
   if(comment){errorToast('Chỉ có thể chèn ảnh trong bài viết.');return}
   if(images.length+files.length>4||files.some(f=>f.size>2097152||!['image/png','image/jpeg','image/webp'].includes(f.type))){
     errorToast('Chọn tối đa 4 ảnh JPG, PNG hoặc WebP, mỗi ảnh không quá 2 MB.');return
   }

   const added=files.map(file=>{
     const src=URL.createObjectURL(file)
     uploads.current.set(src,file)
     return src

   })
   setImages(old=>[...old,...added])
 }
 if(!editor)return <Loading/>
 function close(){
   setFormula(null);editor?.commands.focus()
 }
 async function submit(event:FormEvent){
   event.preventDefault()
   if(loginRequired){window.dispatchEvent(new Event('scholink-login'));return}
   if(!editor||pending||formula||missing)return
   const {content,empty}=pack(editor.getJSON())
   if((empty&&!images.length)||content.length>max){errorToast('Nhập nội dung hợp lệ, tối đa '+max+' ký tự tính cả định dạng.');return}
   const data=new FormData()
   data.set('content',empty?'SL1:[]':content)
   if(!comment)data.set('type',types[kind])
   if(question){
     data.set('grade',grade)
     data.set('subject_code',subject)
   }
   if(initial){
     data.set('_method','PATCH')
     for(const src of initial.images)if(!images.includes(src))data.append('remove[]',src)
   }
   for(const src of images){
     if(initial?.images.includes(src))continue
     const file=uploads.current.get(src)
     if(!file||images.length>4){errorToast('Hãy chọn lại ảnh từ thiết bị, tối đa 4 ảnh.');return}
     data.append('images[]',file)
   }
   setPending(true);editor.setEditable(false)
   try{
     await onSend(data)

   }catch(e){errorToast(message(e))}
   finally{setPending(false);if(!editor.isDestroyed)editor.setEditable(true)}
 }
 const placeholder=comment?'Viết bình luận…':kind===1?'Bạn đang thắc mắc điều gì?':kind===2?'Bạn muốn chia sẻ điều gì?':'Điều bạn muốn thổ lộ…'
 return <form noValidate={loginRequired} className={comment?'editor reply':'editor panel'} onSubmit={submit}>
   <fieldset disabled={pending}>
     {!comment&&<>
       <div className="composerHead"><h2>{club?'Bài viết của Ban chủ nhiệm':initial?'Chỉnh sửa bài viết':kind===1?'Đặt câu hỏi':kind===2?'Tạo bài viết':'Gửi Confession'}</h2>
         {!club&&<span className={'badge b'+kind}>{sections[kind]}</span>}
       </div>
       {question&&<div className="questionFields">
         <label>Lớp<select name="grade" required disabled={!grades} value={grade} onChange={e=>{
           setGrade(e.target.value);setSubject('')
         }}>
           <option value="">{grades||loadError?'Chọn lớp':'Đang tải…'}</option>
           {grades?.map(row=><option key={row.grade} value={row.grade}>{row.name}</option>)}
         </select></label>
         <label>Môn học<select name="subject_code" required disabled={!subjects.length} value={subject} onChange={e=>setSubject(e.target.value)}>
           <option value="">{grade?'Chọn môn học':'Chọn lớp trước'}</option>
           {subjects.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}
         </select></label>
         {loadError&&<div role="alert">Chưa tải được danh sách lớp và môn. <button type="button" onClick={()=>void retryGrades()}>Thử lại</button></div>}
       </div>}
       {kind===3&&<div className="privacy"><MailHeart size={18}/>Sau khi duyệt, bài sẽ hiển thị dưới tên SchoLink CONFESSTIONS. Hãy giữ kín thông tin cá nhân.</div>}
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
         <MentionList editor={editor}/>
       </div>
     </div>
     {images.length>0&&<div className="draftPhotos" aria-label="Ảnh đính kèm">
       {images.map((src,i)=><div key={src}><img src={src} alt={'Ảnh '+(i+1)}/>
         <button type="button" aria-label={'Gỡ ảnh '+(i+1)} onClick={()=>{
           if(uploads.current.delete(src))URL.revokeObjectURL(src)
           setImages(old=>old.filter(url=>url!==src))
         }}>×</button></div>)}
     </div>}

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
       <button className="primary" disabled={pending||(!loginRequired&&(missing||(editor.isEmpty&&!images.length)))||!!formula}>{pending?<Loading label="Đang gửi"/>:<><Send size={16}/>{initial?'Lưu thay đổi':comment?'Gửi':kind===1?'Đăng câu hỏi':kind===3?'Gửi Confession':'Đăng bài'}</>}</button>
     </div>
   </fieldset>
   {formula&&<Suspense fallback={<Loading label="Đang mở trình soạn toán"/>}>
     <Formula initial={formula.initial} close={close} insert={latex=>{
       editor.chain().focus().insertContentAt({from:formula.from,to:formula.to},{type:'math',attrs:{latex}}).run()
       setFormula(null)
     }}/>
   </Suspense>}
 </form>
}
