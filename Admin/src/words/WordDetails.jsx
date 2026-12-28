import React, { useState } from 'react'
import { describeErrors, languages } from './wordForm.js'
import AudioPreview from './AudioPreview.jsx'

function Controls({ entry, api, t, changed, open, busy, setBusy }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(null)
  async function act(action) {
    if (busy || (action !== 'validate' && !window.confirm(t.confirmAction[action]))) return
    setBusy(true)
    setError(null)
    try {
      await api('words/' + action, { id: entry.id, revision: entry.revision })
      if (action === 'validate') setReady(true)
      else await changed(entry.id, action + 'Done')
    } catch (err) {
      setReady(false)
      setError(err)
    } finally { setBusy(false) }
  }
  return <div className="controls">
    {error && <p role="alert">{error.fields ? describeErrors(error.fields, t) : t[error.message] || t.unavailable}</p>}
    {ready && <p role="status">{t.valid}</p>}
    <fieldset className="actions" disabled={busy}>
      <button className="button" onClick={() => open('edit')}>{entry.published && !entry.active && !entry.draft ? t.reactivate : t.edit}</button>
      {entry.draft && <button className="primary" onClick={() => act(ready ? 'publish' : 'validate')}>
        {busy ? t.working : ready ? t.publish : t.validate}</button>}
      <button className="link" onClick={() => open('history')}>{t.history}</button>
      {entry.active && <button className="link danger" onClick={() => act('deactivate')}>{t.deactivate}</button>}
      {entry.draft && <button className="link danger" onClick={() => act('discard')}>{t.discard}</button>}
    </fieldset>
  </div>
}

export default function WordDetails({ entry, t, api, writable, changed, open, busy, setBusy }) {
  const [draft, setDraft] = useState(!!entry.draft)
  const word = draft ? entry.draft : entry.published
  return <>
    <div className="feature">
      <span>{t[word.category]} · {t.difficulties[word.level]} · {draft ? t.draft : entry.active ? t.active : t.inactive}</span>
      <h2 id="word-heading" lang="en" dir="ltr">
        {word.swatch && <i style={{ background: word.swatch }} />}{word.en.accepted[0]}
      </h2>
      <div lang="ur" dir="rtl">{word.ur.accepted[0]}</div>
    </div>
    <div className="detail">
      {entry.published && entry.draft && <div className="actions" inert={busy}>
        <button className="button" aria-pressed={draft} onClick={() => setDraft(true)}>{t.draft}</button>
        <button className="button" aria-pressed={!draft} onClick={() => setDraft(false)}>{t.published}</button>
      </div>}
      {writable && (draft || !entry.draft) && <Controls {...{ entry, api, t, changed, open, busy, setBusy }} />}
      <div className="age"><span>{t.age}</span><strong>{t.years(word.minAge)}</strong></div>
      <h3>{t.accepted}</h3>
      <dl>
        {['en', 'ur', 'roman'].map(key => {
          const values = key === 'roman' ? word.ur.roman : word[key].accepted
          const urdu = key === 'ur'
          return <div key={key}>
            <dt>{t[key]}</dt>
            <dd lang={urdu ? 'ur' : 'en'} dir={urdu ? 'rtl' : 'ltr'}>{values.join(urdu ? '، ' : ', ') || '—'}</dd>
          </div>
        })}
      </dl>
      <h3>{t.hints}</h3>
      <div className="clues">
        <p lang="en" dir="ltr">{word.en.clue}</p>
        <p lang="ur" dir="rtl">{word.ur.clue}</p>
      </div>
      <h3>{t.audio}</h3>
      {languages.map(lang => <div className="recording" key={lang}>
        <strong>{t[lang]}</strong>
        <AudioPreview value={word[lang].audio} api={api} t={t} />
        {['variants', 'phonemes'].map(key => word[lang][key].length > 0 &&
          <p key={key}>{t[key]} · <bdi>{word[lang][key].join(' / ')}</bdi></p>)}
      </div>)}
    </div>
  </>
}
