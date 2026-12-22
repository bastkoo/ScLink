export async function checkDatabase(signal: AbortSignal) {
  const response = await fetch('/api/v1/health', { signal, cache: 'no-store' })
  const data = await response.json()
  if (response.ok && data.database === 'ok') return 'ready'
  if (response.status === 503 && data.database === 'unavailable') return 'offline'
  throw new Error('Unexpected health response')
}