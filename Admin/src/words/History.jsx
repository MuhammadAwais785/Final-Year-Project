import React, { useEffect, useState } from 'react'
import { Events } from '../Workspace.jsx'

export default function History({ word, api, t, language }) {
  const [offset, setOffset] = useState(0)
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let current = true
    setResult(null)
    const params = new URLSearchParams({ offset })
    if (word) params.set('word', word)
    api('words/history?' + params).then(data => {
      if (current) setResult(data)
    }).catch(err => {
      if (current) setResult({ error: err.message })
    })
    return () => { current = false }
  }, [word, api, offset, retry])
  if (!result) return <p role="status">{t.loading}</p>
  if (result.error) return <p role="alert">{t[result.error] || t.unavailable} <button className="link"
    onClick={() => setRetry(retry + 1)}>{t.retry}</button></p>
  return <>
    <Events events={result.events} language={language} t={t} api={api} />
    <div className="actions">
      {offset > 0 && <button className="button" onClick={() => setOffset(offset - 25)}>{t.previous}</button>}
      {result.more && <button className="button" onClick={() => setOffset(offset + 25)}>{t.next}</button>}
    </div>
  </>
}
