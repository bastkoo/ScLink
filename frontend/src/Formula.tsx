import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {MathfieldElement} from 'mathlive'
import 'mathlive/fonts.css'
import {Check,Keyboard,X,Sigma} from 'lucide-react'
import {mathHtml} from './content'

MathfieldElement.fontsDirectory=null
MathfieldElement.soundsDirectory=null

const groups:Record<string,string[][]>={
 'Cơ bản':[['a/b','\\frac{#0}{#?}'],['√x','\\sqrt{#0}'],['ⁿ√x','\\sqrt[#?]{#0}'],['x²','#0^{2}'],['xⁿ','#0^{#?}'],['xₙ','#0_{#?}'],['|x|','\\left|#0\\right|'],['±','\\pm'],['×','\\times'],['÷','\\div'],['∞','\\infty'],['π','\\pi'],['≤','\\leq'],['≥','\\geq'],['≠','\\ne'],['≈','\\approx']],
 'Đại số':[['ax² + bx + c','ax^2+bx+c=0'],['Δ','\\Delta=b^2-4ac'],['Nghiệm bậc hai','x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}'],['logₐ x','\\log_{#?}(#0)'],['ln x','\\ln(#0)'],['eˣ','e^{#0}'],['Hệ phương trình','\\begin{cases}#?\\\\#?\\end{cases}'],['Ma trận','\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}'],['Định thức','\\begin{vmatrix}#?&#?\\\\#?&#?\\end{vmatrix}']],
 'Giải tích':[['lim','\\lim_{x\\to #?}#0'],['f′','f^{\\prime}(x)'],['dy/dx','\\frac{dy}{dx}'],['∂','\\frac{\\partial #0}{\\partial x}'],['∫','\\int #0\\,dx'],['∫ₐᵇ','\\int_{#?}^{#?}#0\\,dx'],['∬','\\iint #0\\,dx\\,dy'],['∑','\\sum_{i=1}^{#?}#0'],['∏','\\prod_{i=1}^{#?}#0']],
 'Hình học':[['sin','\\sin(#0)'],['cos','\\cos(#0)'],['tan','\\tan(#0)'],['cot','\\cot(#0)'],['∠','\\angle '],['△','\\triangle '],['°','^{\\circ}'],['⊥','\\perp'],['∥','\\parallel'],['Vectơ','\\overrightarrow{#0}'],['Đoạn thẳng','\\overline{#0}'],['Pythagore','a^2+b^2=c^2']],
 'Tập hợp & xác suất':[['ℕ','\\mathbb{N}'],['ℤ','\\mathbb{Z}'],['ℚ','\\mathbb{Q}'],['ℝ','\\mathbb{R}'],['ℂ','\\mathbb{C}'],['∈','\\in'],['∉','\\notin'],['⊂','\\subset'],['∪','\\cup'],['∩','\\cap'],['∅','\\emptyset'],['∀','\\forall'],['∃','\\exists'],['⇒','\\Rightarrow'],['⇔','\\Leftrightarrow'],['Tổ hợp','\\binom{#?}{#?}'],['P(A|B)','P(A\\mid B)=\\frac{P(A\\cap B)}{P(B)}']],
 'Chữ Hy Lạp': 'alpha beta gamma delta epsilon theta lambda mu nu xi pi rho sigma tau phi psi omega Gamma Delta Theta Lambda Sigma Phi Omega'.split(' ').map((name,i)=>['αβγδεθλμνξπρστφψωΓΔΘΛΣΦΩ'[i],'\\'+name])
}

export default function Formula({initial,insert,close}:{initial:string;insert:(code:string)=>void;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const host=useRef<HTMLDivElement>(null)
 const keys=useRef<HTMLDivElement>(null)
 const field=useRef<MathfieldElement|null>(null)
 const [latex,setLatex]=useState(initial)
 const [group,setGroup]=useState('Cơ bản')
 const [error,setError]=useState('')
 useEffect(()=>{
   const modal=dialog.current!
   modal.showModal()
   const keyboard=window.mathVirtualKeyboard
   const local=window.self===window.top
   const area=keys.current!
   const resize=()=>{
     area.style.height=keyboard.visible?keyboard.boundingRect.height+'px':'0px'
     if(keyboard.visible)area.scrollIntoView({block:'nearest'})
   }
   if(local){
     keyboard.container=area
     keyboard.addEventListener('geometrychange',resize)
   }
   const mf=new MathfieldElement()
   field.current=mf
   mf.mathVirtualKeyboardPolicy='manual'
   mf.setAttribute('aria-label','Nhập công thức trực quan')
   mf.setValue(initial)
   mf.addEventListener('input',()=>{setLatex(mf.value);setError('')})
   host.current!.append(mf)
   mf.focus()
   return ()=>{
     if(local){
       keyboard.removeEventListener('geometrychange',resize)
       keyboard.hide()
       keyboard.container=document.body
     }
     mf.remove()
     modal.close()
   }
 },[initial])
 function apply(){
   const value=latex.trim()
   if(!value||value.length>1000||value.includes('\\placeholder')){
     setError('Điền đủ các ô trong công thức, tối đa 1.000 ký tự.');return
   }
   try{mathHtml(value)}catch{setError('Kiểm tra cú pháp LaTeX. Nhập công thức không kèm dấu $.');return}
   insert(value)
 }
 return createPortal(<dialog className="mathDialog" ref={dialog} aria-label="Soạn công thức LaTeX" onCancel={close}>
   <div className="composerHead"><h2><Sigma/>Soạn công thức</h2><button type="button" aria-label="Đóng" onClick={close}><X/></button></div>
   <div className="groupTabs">{Object.keys(groups).map(name=><button type="button" key={name} aria-pressed={group===name} onClick={()=>setGroup(name)}>{name}</button>)}</div>
   <div className="symbols">{groups[group].map(([name,code])=><button key={name} type="button" title={code}
     onMouseDown={e=>e.preventDefault()} onClick={()=>{
       const mf=field.current!
       mf.focus();mf.insert(code);setLatex(mf.value);setError('')
     }}>{name}</button>)}</div>
   <div ref={host}/>
   <label>Mã LaTeX<textarea rows={2} maxLength={1000} spellCheck={false} value={latex} placeholder="\frac{a}{b}" onChange={e=>{
     setLatex(e.target.value);setError('')
     field.current?.setValue(e.target.value,{silenceNotifications:true})
   }}/></label>
   {error&&<p role="alert">{error}</p>}
   <div className="tools">
     <button type="button" onClick={()=>{
       const kb=window.mathVirtualKeyboard
       if(kb.visible)kb.hide()
       else{field.current?.focus();kb.show()}
     }}><Keyboard size={19}/>Bàn phím</button>
     <button type="button" className="primary" onClick={apply}><Check size={17}/>{initial?'Cập nhật':'Chèn công thức'}</button>
   </div>
   <div ref={keys} className="mathKeys"/>
 </dialog>,document.body)
}
