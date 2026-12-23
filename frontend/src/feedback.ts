import './feedback.css'

const flashKey='scholink:feedback'
const lifetime=3000
function show(text:string,failed:boolean){
 if(!text)return
 document.getElementById('actionFeedback')?.remove()
 const box=document.createElement('div')
 box.id='actionFeedback'
 box.className=failed?'feedbackError':'feedbackSuccess'
 box.setAttribute('role',failed?'alert':'status')
 const icon=document.createElement('span')
 icon.setAttribute('aria-hidden','true')
 icon.textContent=failed?'!':'✓'
 box.append(icon,document.createTextNode(text))
 const modal=document.querySelector('dialog[open]')
 if(typeof box.showPopover==='function'){
   box.setAttribute('popover','manual')
   document.body.append(box)
   box.showPopover()
 }else (modal??document.body).append(box)
 window.setTimeout(()=>box.remove(),lifetime)
}
export const successToast=(text:string)=>show(text,false)
export const errorToast=(text:string)=>show(text,true)

export function redirectWithSuccess(path:string,text:string){
 try{window.sessionStorage.setItem(flashKey,JSON.stringify({path,text,time:Date.now()}))}catch{/* Storage disabled */}
 window.location.assign(path)
}

export function restoreFeedback(){
 try{
   const raw=window.sessionStorage.getItem(flashKey)
   if(!raw)return
   window.sessionStorage.removeItem(flashKey)
   const flash=JSON.parse(raw)
   if(flash.path===location.pathname&&Date.now()-flash.time<30000)successToast(flash.text)
 }catch{/* Storage disabled */}
}
