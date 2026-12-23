import Toolbar from './Toolbar'
import './account.css'
import Loading from './Loading'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Eye, EyeOff, X } from 'lucide-react'
import {csrf,rememberToken} from './feedApi'

export type User = {birthdayToday?:boolean;rights?:string[];username:string; avatar?:string|null; name?:string|null; school?:string|null; className?:string|null;
  title?:string|null; sch?:number; hearts?:number}
export type AccountProps = {onUser?:(user:User|null)=>void}
type Mode = 'login'|'register'
async function request(action:string, body?:FormData) {
  const response = await fetch('/api/v1/auth/'+action, {
    method: body ? 'POST' : 'GET', body, headers:{Accept:'application/json'},cache:'no-store',
  })
  const data = await response.json()
  if(response.status===419)rememberToken('')
  if(!response.ok) throw new Error(response.status===429 ? 'Thử quá nhiều lần. Hãy đợi một phút.' :
    response.status===419 || response.status===409 ? 'Phiên đã thay đổi. Hãy tải lại trang.' :
    data.errors ? String(Object.values(data.errors)[0]) : 'Không thể kết nối máy chủ.')
  rememberToken(data.csrf)
  return data
}
async function celebrate(){
  const {default:confetti}=await import('canvas-confetti')
  for (const side of [0,1]) confetti({particleCount:135,angle:side?125:55,spread:78,
    startVelocity:58,origin:{x:side,y:.72},disableForReducedMotion:true,
    colors:['#078777','#fac248','#ff765e','#699bff','#cf78de']})
}

export default function Account({onUser}:AccountProps){
 const dialog=useRef<HTMLDialogElement>(null)
 const [user,setUser]=useState<User|null>(null)
 const [mode,setMode]=useState<Mode>('login')
 const [pending,setPending]=useState(false)
 const [visible,setVisible]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const register=mode==='register'
 useEffect(()=>{
   const controller=new AbortController()
   const timer=setTimeout(()=>{
   request(onUser?'session?home=1':'session').then(data=>{if(!controller.signal.aborted){setUser(data.user);onUser?.(data.user)}})
    .catch(()=>{if(!controller.signal.aborted){onUser?.(null);setNotice('Chưa kết nối được máy chủ. Hãy tải lại trang.')}})
   },0)
   return ()=>{clearTimeout(timer);controller.abort()}
 },[onUser])
 useEffect(()=>{
   if(!notice)return
   const timer=setTimeout(()=>setNotice(''),5000)
   return ()=>clearTimeout(timer)
 },[notice])
 function open(next:Mode){
   setMode(next);setError('');setVisible(false)
   if(!dialog.current?.open)dialog.current?.showModal()
   requestAnimationFrame(()=>dialog.current?.querySelector('input')?.focus())
 }
 useEffect(()=>{
   function login(){open('login')}
   window.addEventListener('scholink-login',login)
   return ()=>window.removeEventListener('scholink-login',login)
 },[])
 async function submit(event?:FormEvent<HTMLFormElement>){
   event?.preventDefault()
   if(pending)return
   const body=new FormData(event?.currentTarget)
   setPending(true);setError('')
   try{
     body.set('_token',await csrf())
     const data=await request((event?mode:'logout')+(onUser?'?home=1':''),body)
     setUser(data.user)
     onUser?.(data.user)
     window.dispatchEvent(new Event('account-change'))
     dialog.current?.close()
     setNotice(!event?'Đã đăng xuất.':register?'Đăng ký thành công! Chào mừng bạn đến SchoLink.':'Đăng nhập thành công!')
     if(event&&register)void celebrate().catch(()=>{})
   }catch(e){
     const message=e instanceof Error&&!(e instanceof SyntaxError||e instanceof TypeError)?e.message:'Không kết nối được với máy chủ. Hãy thử lại.'
     if(event)setError(message);else setNotice(message)
   }finally{setPending(false)}
 }
 return <div className="account">
 {user?<Toolbar key={user.username} user={user} pending={pending} logout={()=>submit()}/>: 
 <><button onClick={()=>open('login')}>Đăng nhập</button><button className="primary" onClick={()=>open('register')}>Đăng ký</button></>}
 {notice&&<div role="status" className="toast">{notice}</div>}
 <dialog ref={dialog} aria-labelledby="auth-title" onCancel={e=>{if(pending)e.preventDefault()}} onClose={()=>dialog.current?.querySelector('form')?.reset()}>
 <button className="close" disabled={pending} aria-label="Đóng" onClick={()=>dialog.current?.close()}><X/></button>
 <h2 id="auth-title">{register?'Tạo tài khoản':'Đăng nhập'}</h2>
 <form key={mode} onSubmit={submit}>
 {register&&<label>Tên đăng nhập<input autoComplete="username" required minLength={3} maxLength={50} name="username" placeholder="minhanh_12"/></label>}
 {register?<label>Email<input autoComplete="email" type="email" required maxLength={255} name="email" placeholder="ban@example.com"/></label>:<label>Tên đăng nhập hoặc email<input autoComplete="username" autoCapitalize="none" required maxLength={255} name="login" placeholder="Tên đăng nhập hoặc email"/></label>}
 <label>Mật khẩu<span className="pass"><input type={visible?'text':'password'} autoComplete={register?'new-password':'current-password'} required minLength={register?8:1} name="password" placeholder={register?'Tối thiểu 8 ký tự':'Nhập mật khẩu'}/><button type="button" aria-label={visible?'Ẩn mật khẩu':'Hiện mật khẩu'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff/>:<Eye/>}</button></span></label>
 {register&&<label>Xác nhận mật khẩu<input type={visible?'text':'password'} autoComplete="new-password" required name="password_confirmation" placeholder="Nhập lại mật khẩu"/></label>}
 {error&&<p role="alert">{error}</p>}
 <button className="primary" disabled={pending}>{pending?<Loading label="Đang xử lý"/>:register?'Đăng ký':'Đăng nhập'}</button>
 </form>
 <button className="switch" disabled={pending} onClick={()=>open(register?'login':'register')}>{register?'Đã có tài khoản? Đăng nhập':'Chưa có tài khoản? Đăng ký'}</button>
 </dialog></div>
}
