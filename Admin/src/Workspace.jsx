import React, { useEffect, useRef, useState } from 'react'
import AudioPreview from './words/AudioPreview.jsx'

const paths = {
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  title: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  games: 'M8 6h8q4 0 5 6l1 5q0 4-4 2l-3-3H9l-3 3q-4 2-4-2l1-5q1-6 5-6M6 11h4M8 9v4M15 12h.5M18 10h.5',
  models: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  add: 'M12 4v16M4 12h16',
  upload: 'M12 16V3m-6 6 6-6 6 6M3 15v6h18v-6',
  close: 'M6 6l12 12M6 18 18 6',
}
export function Icon({ name }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <path d={paths[name]} strokeLinejoin="round" />
  </svg>
}

export function Setup({ t, api, refresh, canManage, setup }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (!setup) return null
  async function seed() {
    setBusy(true)
    try {
      await api('words/seed', {})
      await refresh()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return <section className="callout">
    <strong>{t.preview}</strong>
    <p>{canManage ? t[setup + 'Help'] : t.awaitAdmin}</p>
    {error && <p role="alert">{t[error] || t.unavailable}</p>}
    {canManage && setup === 'seed' && <button className="primary" disabled={busy} onClick={seed}>
      {busy ? t.working : t.seed}
    </button>}
  </section>
}

export function Dialog({ title, close, children, busy, t }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <div className="dialog-top">
      <h2 id="dialog-title">{title}</h2>
      <button aria-label={t.close} disabled={busy} onClick={close}><Icon name="close" /></button>
    </div>
    {children}
  </dialog>
}

export function Events({ events, language, t, api }) {
  const date = new Intl.DateTimeFormat(language === 'ur' ? 'ur-PK' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short',
  })
  if (!events.length) return <p className="empty">{t.noChanges}</p>
  return <ol className="events">{events.map(event => {
    const { snapshot: word, action, actor, revision } = event
    const line = <span className="event-line">
      <span><strong>{word[language].accepted[0]}</strong> · {t.actions[action]} · v{revision}
        <small><bdi>{actor?.email || t.removed}</bdi></small>
      </span>
      <time dateTime={event.created_at}>{date.format(new Date(event.created_at))}</time>
    </span>
    return <li key={event.id}>{api ? <details>
      <summary>{line}</summary>
      <div className="snapshot">
        <p>{t[word.category]} · {t.difficulties[word.level]} · {t.years(word.minAge)} {word.swatch}</p>
        {['en', 'ur'].map(lang => <section key={lang}>
          <h3>{t[lang]}</h3>
          {['accepted', 'variants', 'phonemes', 'roman'].map(key => word[lang][key]?.length > 0 &&
            <p key={key}>{t[key]} · <bdi>{word[lang][key].join(' / ')}</bdi></p>)}
          <p>{t.clue} · <bdi>{word[lang].clue}</bdi></p>
          <AudioPreview t={t} api={api} value={word[lang].audio} />
        </section>)}
      </div>
    </details> : line}</li>
  })}</ol>
}
