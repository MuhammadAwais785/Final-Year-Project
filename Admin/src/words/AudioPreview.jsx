import React, { useState } from 'react'

export default function AudioPreview({ value, api, t }) {
  const [clip, setClip] = useState({})
  if (!value) return <small>{t.missingAudio}</small>
  const url = value.startsWith('data:') ? value : clip.id === value && clip.url
  if (url) return <audio controls preload="none" src={url} aria-label={t.audio} />
  async function listen() {
    setClip({ busy: true })
    try {
      const result = await api('words/audio/' + value)
      setClip({ id: value, url: result.url })
    } catch {
      setClip({ error: true })
    }
  }
  return <button type="button" className="link" disabled={clip.busy} onClick={listen}>
    {clip.busy ? t.loading : clip.error ? t.retry : t.listen}
  </button>
}
