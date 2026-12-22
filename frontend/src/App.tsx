import { useEffect, useState } from 'react'
import { checkDatabase } from './features/health/api'

const labels = {
  loading: 'Đang kiểm tra…',
  ready: 'Đã kết nối PostgreSQL',
  offline: 'Laravel chưa kết nối được PostgreSQL',
  error: 'Không nhận được phản hồi hợp lệ từ API',
}

export default function App() {
  const [status, setStatus] = useState<keyof typeof labels>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    checkDatabase(AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
      .then(setStatus)
      .catch(() => { if (!controller.signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [attempt])

  return <main>
    <strong>ScLink</strong>
    <h1>Trạng thái kết nối</h1>
    <p role="status" className={status}>{labels[status]}</p>
    <button disabled={status === 'loading'} onClick={() => {
      setStatus('loading')
      setAttempt(attempt + 1)
    }}>Kiểm tra lại</button>
  </main>
}