export const types = ['', 'qa', 'chat', 'confession']
export interface Entry {
  id: number
  content: string
  author: string
  created_at: string
  likes: number
  liked: boolean
}
export interface CommentItem extends Entry {
  parent_id:number|null
  replies:number
}
export interface Post extends Entry {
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

export async function api<T>(path: string, method = 'GET', body?: FormData, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {Accept: 'application/json'}
  if (method !== 'GET') {
    const session = await api<{csrf: string}>('auth/session')
    headers['X-CSRF-TOKEN'] = session.csrf
  }
  const response = await fetch('/api/v1/' + path, {method, body, signal, headers, cache: 'no-store'})
  if (response.status === 413) throw new Error('Ảnh vượt quá dung lượng cho phép.')
  if (response.status === 429) throw new Error('Bạn thao tác quá nhanh. Hãy thử lại sau một phút.')
  if (response.status === 419) throw new Error('Phiên đã thay đổi. Hãy thử lại.')
  if (response.status === 404) throw new Error('Nội dung không còn khả dụng.')
  if (response.status === 403) throw new Error('Tài khoản không có quyền thực hiện thao tác này.')
  const data = await response.json()
  if (!response.ok) throw new Error(data.errors ? String(Object.values(data.errors)[0]) : 'Không thể xử lý yêu cầu. Hãy thử lại.')
  return data
}
