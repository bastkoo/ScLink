import {written} from './queries'
export const types = ['', 'qa', 'chat', 'confession']
export interface Entry {
  club?:{id:number;name:string;logo:string|null}|null
  avatar:string|null
  birthdayToday:boolean
  id: number
  content: string
  profile_id:number|null
  role_label?:string|null
  author: string
  created_at: string
  likes: number
  can_like:boolean
  liked: boolean
}
export interface CommentItem extends Entry {
  can_manage?:boolean
  participant:string
  parent_id:number|null
  replies:number
}
export interface Post extends Entry {
  track_read?:boolean
  grade:number|null
  subject_code:string|null
  subject:string|null
  can_comment?:boolean
  can_manage:boolean
  roots:number
  preview:CommentItem[]
  type: string
  title: string | null
  images: string[]
  comments: number
}
export type Page<T> = { items: T[]; more: boolean }
export const actionError='Lỗi trong quá trình thực hiện, vui lòng thử lại sau!'
export function message(_error: unknown) {
  return actionError
}

let token=''
export function rememberToken(value:string){token=value}

export async function csrf(){
  if(!token)token=(await api<{csrf:string}>('auth/session')).csrf
  return token
}

export async function api<T>(path: string, method = 'GET', body?: FormData|Record<string,unknown>, signal?: AbortSignal, retried=false): Promise<T> {
  const headers: Record<string, string> = {Accept: 'application/json'}
  if (method !== 'GET') {
    headers['X-CSRF-TOKEN'] = await csrf()
  }
  const json=body&&!(body instanceof FormData)
  if(json)headers['Content-Type']='application/json'
  const response = await fetch('/api/v1/' + path, {method, body:json?JSON.stringify(body):body as FormData|undefined, signal, headers, cache: method==='GET'&&path==='curriculum'?'default':'no-store'})
  if(response.status===423&&!retried){
    const {confirmSession}=await import('./confirmSession')
    if(!await confirmSession())throw new Error('Đã hủy xác nhận.')
    return api<T>(path,method,body,signal,true)
  }
  if(response.ok&&method!=='GET')written(path)
  if (response.ok&&((method==='POST'&&/^posts(\/\d+\/comments)?$/.test(path))||(method==='PUT'&&path.endsWith('/like'))))window.dispatchEvent(new Event('daily-refresh'))
  if(response.status===401&&(path==='posts'||path==='confessions'||/^posts\/\d+\/comments$/.test(path))&&method==='POST')window.dispatchEvent(new Event('scholink-login'))
  if(response.status===419)token=''
  if(!response.ok)throw new Error(actionError)
  return response.json()
}
