import {api} from './feedApi'

export function confirmSession(){
  return new Promise<boolean>(resolve=>{
    const dialog=document.createElement('dialog')
    dialog.className='sessionConfirm'
    dialog.setAttribute('aria-labelledby','sessionConfirmTitle')
    dialog.innerHTML='<form><h2 id="sessionConfirmTitle">Xác nhận danh tính</h2><label>Mật khẩu hiện tại<input autofocus required type="password" autocomplete="current-password"></label><p role="alert"></p><div><button type="button">Hủy</button><button type="submit">Xác nhận</button></div></form>'
    const form=dialog.querySelector('form')!
    const input=form.querySelector('input')!
    const submit=form.querySelector<HTMLButtonElement>('[type=submit]')!
    form.querySelector('button')!.onclick=()=>dialog.close()
    dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='ok')}
    form.onsubmit=async event=>{
      event.preventDefault()
      submit.disabled=true
      try{
        await api('auth/confirm','POST',{current_password:input.value})
        dialog.close('ok')
      }catch(error){
        form.querySelector('p')!.textContent=error instanceof Error?error.message:'Hãy thử lại.'
        input.select()
      }finally{submit.disabled=false}
    }
    document.body.append(dialog)
    dialog.showModal()
  })
}
