export async function request(path, { body, signal } = {}) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (signal?.aborted) cancel()
  signal?.addEventListener('abort', cancel)
  const timer = setTimeout(cancel, 20000)
  try {
    const response = await fetch('/api/admin/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-Silent-Screen-Admin': '1',
        ...(body && { 'Content-Type': 'application/json' }),
      },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      body: body && JSON.stringify(body),
      signal: controller.signal,
    })
    if (response.status === 204) return null
    const result = await response.json().catch(() => null)
    if (!response.ok || !result) {
      const code = response.status === 429 ? 'slowDown' : result?.code || 'unavailable'
      throw Object.assign(new Error(code), { fields: result?.errors })
    }
    return result
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}
