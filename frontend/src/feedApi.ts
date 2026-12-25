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
export function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError || error instanceof SyntaxError)
    ? error.message : 'Không kết nối được máy chủ. Hãy thử lại.'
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
  if (response.status === 401) throw new Error('Hãy đăng nhập để xem nội dung này.')
  if (response.status === 413) throw new Error('Ảnh vượt quá dung lượng cho phép.')
  if (response.status === 429) throw new Error('Bạn thao tác quá nhanh. Hãy thử lại sau một phút.')
  if (response.status === 419) {token='';throw new Error('Phiên đã thay đổi. Hãy thử lại.')}
  if (response.status === 409) throw new Error('Dữ liệu đã thay đổi hoặc không còn ở trạng thái cho phép. Hãy làm mới danh sách.')
  if (response.status === 404) throw new Error('Nội dung không còn khả dụng.')
  if (response.status === 403) throw new Error('Tài khoản không có quyền thực hiện thao tác này.')
  if (!response.ok && (response.status >= 500 || !response.headers.get('content-type')?.includes('json'))) {
    const id = response.headers.get('x-request-id') ?? ''
    const reference = /^[a-f0-9]{12}$/.test(id) ? ' · Mã ' + id : ''
    throw new Error('Máy chủ báo lỗi HTTP ' + response.status + reference)
  }
  const data = await response.json()
  if (!response.ok) throw new Error(data.errors ? String(Object.values(data.errors)[0]) : 'Không thể xử lý yêu cầu (HTTP ' + response.status + ').')
  return data
}
