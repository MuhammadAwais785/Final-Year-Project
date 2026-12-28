import React, { useState } from 'react'
import { Dialog } from '../Workspace.jsx'
import { categories, levels } from './catalog.js'
import { ages, fieldsFor, fieldName, languages, wordFor } from './wordForm.js'
import { prepareAudio } from './audio.js'
import AudioPreview from './AudioPreview.jsx'

export default function WordEditor({ entry, close, saved, api, t }) {
  const [fields, setFields] = useState(() => fieldsFor(entry?.draft || entry?.published))
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  function update(name, value) {
    setFields(previous => ({ ...previous, [name]: value }))
    setErrors(previous => ({ ...previous, [name]: null, form: null }))
    setDirty(true)
  }
  function cancel() {
    if (!dirty || window.confirm(t.loseChanges)) close()
  }
  function field(name, label, options, dir) {
    const props = {
      id: name, value: fields[name], 'aria-invalid': !!errors[name],
      'aria-describedby': errors[name] ? name + '-error' : undefined,
      onChange: event => update(name, event.target.value),
    }
    return <div className="field">
      <label htmlFor={name}>{label}</label>
      {options ? <select {...props}>{options.map(([key, text]) =>
        <option key={key} value={key}>{text}</option>)}</select> :
        <input {...props} dir={dir} type={name === 'swatch' ? 'color' : 'text'} />}
      {errors[name] && <small role="alert" id={name + '-error'}>{t[errors[name]]}</small>}
    </div>
  }
  async function choose(name, event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busy) return
    setBusy(true)
    try { update(name, await prepareAudio(file)) }
    catch { setErrors(previous => ({ ...previous, [name]: 'invalidAudio' })) }
    finally { setBusy(false) }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const failedClip = languages.find(lang => errors[lang + 'Audio'])
    if (failedClip) {
      document.getElementById(failedClip + 'Audio')?.focus()
      return
    }
    setBusy(true)
    setErrors({})
    try {
      const result = await api('words/save', {
        id: entry?.id, revision: entry?.revision ?? 0, content: wordFor(fields),
      })
      await saved(result.id)
    } catch (error) {
      const issues = Object.fromEntries(Object.entries(error.fields || {}).map(([key, value]) => [fieldName(key), value]))
      setErrors({ ...issues, form: error.message })
      requestAnimationFrame(() => document.getElementById(Object.keys(issues)[0] || 'save-message')?.focus())
    } finally { setBusy(false) }
  }
  return <Dialog title={entry ? t.edit : t.add} close={cancel} busy={busy} t={t}>
    <form onSubmit={submit} className="editor">
      <p>{t.editHelp}</p>
      <p>{t.audioHelp}</p>
      <fieldset disabled={busy}>
        <div className="settings">
          {field('category', t.category, categories.map(key => [key, t[key]]))}
          {field('level', t.level, levels.map(key => [key, t.difficulties[key]]))}
          {field('minAge', t.age, ages.map(key => [key, t.years(key)]))}
          {fields.category === 'colours' && field('swatch', t.swatch)}
        </div>
        <div className="mappings">{languages.map(lang => {
          const dir = lang === 'en' ? 'ltr' : 'rtl'
          const sound = lang + 'Audio'
          return <section key={lang}>
            <h3>{t[lang]}</h3>
            {field(lang, t.base, null, dir)}
            {field(lang + 'Synonyms', t.synonyms, null, dir)}
            {lang === 'ur' && field('roman', t.roman, null, 'ltr')}
            {field(lang + 'Clue', t.clue, null, dir)}
            {field(lang + 'Variants', t.variants, null, dir)}
            {field(lang + 'Phonemes', t.phonemes, null, 'auto')}
            <div className="field">
              <label htmlFor={sound}>{t.audio}</label>
              <input id={sound} type="file" accept=".wav,.mp3" onChange={event => choose(sound, event)} />
              {errors[sound] && <small role="alert">{t[errors[sound]]}</small>}
              <AudioPreview t={t} api={api} value={fields[sound]} />
              {errors[sound] && <button type="button" className="link"
                onClick={() => setErrors(previous => ({ ...previous, [sound]: null }))}>{t.cancel}</button>}
              {fields[sound] && <button type="button" className="link" onClick={() => update(sound, '')}>{t.removeAudio}</button>}
            </div>
          </section>
        })}</div>
      </fieldset>
      <div className="dialog-foot">
        {errors.form && <p role="alert" id="save-message" tabIndex={-1}>{t[errors.form] || t.unavailable}</p>}
        <button type="button" className="button" onClick={cancel} disabled={busy}>{t.cancel}</button>
        <button className="primary" disabled={busy}>{busy ? t.working : t.saveDraft}</button>
      </div>
    </form>
  </Dialog>
}
