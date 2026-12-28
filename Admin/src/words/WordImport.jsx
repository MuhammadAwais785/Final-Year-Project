import React, { useEffect, useRef, useState } from 'react'
import Papa from 'papaparse'
import { Dialog } from '../Workspace.jsx'
import { describeErrors, fieldsFor, wordFor } from './wordForm.js'
import { prepareAudio } from './audio.js'

const sample = {
  ...fieldsFor(), en: 'Pear', ur: 'ناشپاتی', roman: 'nashpati | naashpaati', category: 'naming_food',
  enClue: 'A fruit that is wider at the bottom.', urClue: 'ایک پھل جو نیچے سے چوڑا ہوتا ہے۔',
}
const template = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + Papa.unparse([sample]))

function validColumn([key, value]) {
  if (!Object.hasOwn(sample, key)) return false
  if (typeof value === 'string') return true
  if (key === 'minAge' || key === 'level') return Number.isInteger(value)
  return /Synonyms$|Variants$|Phonemes$|^roman$/.test(key) &&
    Array.isArray(value) && value.every(item => typeof item === 'string')
}

async function readFile(file) {
  if (!file || file.size > 512 * 1024) throw new Error('invalidFile')
  const text = (await file.text()).replace(/^\uFEFF/, '')
  let rows
  if (/\.csv$/i.test(file.name)) {
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: 'greedy', transformHeader: h => h.trim() })
    if (parsed.errors.length || Object.keys(parsed.meta.renamedHeaders || {}).length) throw new Error('invalidFile')
    rows = parsed.data
  } else if (/\.json$/i.test(file.name)) rows = JSON.parse(text)
  if (!Array.isArray(rows) || !rows.length || rows.length > 100 || rows.some(row =>
    !row || typeof row !== 'object' || Array.isArray(row) ||
    !Object.entries(row).every(validColumn))) throw new Error('invalidFile')
  return rows
}

export default function WordImport({ t, api, refresh, close }) {
  const [file, setFile] = useState(null)
  const [audio, setAudio] = useState([])
  const [rows, setRows] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const stopped = useRef(false)
  useEffect(() => {
    stopped.current = false
    return () => { stopped.current = true }
  }, [])
  const saved = rows.filter(row => row.saved).length
  const pending = rows.filter(row => !row.saved && !row.error)

  async function preview() {
    setBusy(true)
    setError(null)
    setRows([])
    try {
      const records = await readFile(file)
      const clips = new Map(audio.map(item => [item.name, item]))
      if (clips.size !== audio.length) throw new Error('invalidFile')
      const items = records.map(record => {
        const { enAudio, urAudio, ...fields } = record
        const files = { en: clips.get(enAudio), ur: clips.get(urAudio) }
        const missing = (enAudio && !files.en) || (urAudio && !files.ur)
        return { files, content: wordFor(fields), error: missing ? 'audioFileMissing' : null }
      })
      const { results } = await api('words/preview', { rows: items.map(row => row.error ? null : row.content) })
      setRows(items.map((item, index) => ({ ...item, errors: results[index],
        error: item.error || (Object.keys(results[index]).length ? 'invalidWord' : null) })))
    } catch (err) {
      setError(err instanceof SyntaxError ? 'invalidFile' : err.message)
    } finally { setBusy(false) }
  }

  function rowStatus(item) {
    if (item.saved) return t.saved
    if (item.error === 'invalidWord') return describeErrors(item.errors, t) || t.invalidWord
    if (item.error) return t[item.error]
    return item.files.en && item.files.ur ? t.readyDraft : t.audioPending
  }

  async function saveDrafts() {
    setBusy(true)
    setError(null)
    try {
      // One at a time keeps decoded recordings bounded and avoids duplicate
      // submissions of rows already confirmed after a partial failure.
      for (const row of pending) {
        if (stopped.current) break
        const content = { ...row.content }
        try {
          for (const lang of ['en', 'ur']) {
            const clip = row.files[lang]
            if (clip) content[lang] = { ...content[lang], audio: await prepareAudio(clip).catch(() => { throw new Error('invalidAudio') }) }
          }
          if (stopped.current) break
          await api('words/save', { revision: 0, content })
          setRows(prev => prev.map(item => item === row ? { ...item, saved: true } : item))
        } catch (err) {
          if (!['invalidAudio', 'duplicateWord', 'invalidWord'].includes(err.message)) throw err
          setRows(prev => prev.map(item => item === row
            ? { ...item, error: err.message, errors: err.fields || {} } : item))
        }
      }
    } catch (err) {
      setError(err.message)
    } finally {
      if (!stopped.current) await refresh()
      setBusy(false)
    }
  }
  function fileChanged(event, isAudio) {
    if (isAudio) setAudio(Array.from(event.target.files))
    else setFile(event.target.files[0])
    setRows([])
    setError(null)
  }
  return <Dialog title={t.importWords} {...{ busy, close, t }}>
    <div className="editor">
      <p>{t.importHelp}</p>
      <p>{t.audioHelp}</p>
      <a href={template} download="silent-screen-words.csv">{t.template}</a>
      <fieldset disabled={busy} className="mappings">
        <label className="field">{t.file}<input type="file" accept=".csv,.json" onChange={e => fileChanged(e, false)} /></label>
        <label className="field">{t.clips}<input type="file" multiple accept=".wav,.mp3" onChange={e => fileChanged(e, true)} /></label>
      </fieldset>
      {rows.length > 0 && <>
        <p role="status">{t.importSummary(rows.length, pending.length, saved)}</p>
        <ol className="review-list">{rows.map((item, i) => <li key={i}>
          <bdi>{item.content.en.accepted[0] || '—'}</bdi> · <bdi>{item.content.ur.accepted[0] || '—'}</bdi>
          <p className={item.error ? 'invalid' : ''}>{rowStatus(item)}</p>
        </li>)}</ol>
      </>}
      <div className="dialog-foot">
        {error && <p role="alert">{t[error] || t.unavailable}</p>}
        <button className="button" disabled={busy} onClick={close}>{t.close}</button>
        {!rows.length ? <button className="primary" disabled={!file || busy} onClick={preview}>{busy ? t.working : t.review}</button>
          : <button className="primary" disabled={!pending.length || busy} onClick={saveDrafts}>{busy ? t.working : t.importValid}</button>}
      </div>
    </div>
  </Dialog>
}
