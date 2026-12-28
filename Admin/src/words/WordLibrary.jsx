import React, { useMemo, useRef, useState } from 'react'
import jakartaLicense from '@licenses/OFL-PlusJakartaSans.txt?url'
import urduLicense from '@licenses/OFL-NotoNastaliqUrdu.txt?url'
import { Dialog, Icon, Setup } from '../Workspace.jsx'
import { categories, createCatalog, findWords, levels } from './catalog.js'
import History from './History.jsx'
import WordDetails from './WordDetails.jsx'
import WordEditor from './WordEditor.jsx'
import WordImport from './WordImport.jsx'

const initialFilters = { query: '', category: '', level: '', status: '' }

function Filters({ t, filters, update }) {
  function select(name, label, items, display) {
    return <select aria-label={t[name]} value={filters[name]} onChange={e => update(name, e.target.value)}>
      <option value="">{label}</option>
      {items.map(key => <option key={key} value={key}>{display(key)}</option>)}
    </select>
  }
  return <div className="filters" role="search">
    <label className="search">
      <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
      </svg>
      <input type="search" value={filters.query} aria-label={t.search} placeholder={t.search}
        onChange={e => update('query', e.target.value)} />
    </label>
    {select('category', t.all, categories, key => t[key])}
    {select('level', t.any, levels, key => t.difficulties[key])}
    {select('status', t.allStatuses, ['active', 'inactive', 'draft'], key => t[key])}
  </div>
}

export default function WordLibrary({ t, language, data, canManage, api, refresh }) {
  const { entries: rows, setup } = data
  const entries = useMemo(() => createCatalog(rows), [rows])
  const [filters, setFilters] = useState(initialFilters)
  const [selected, setSelected] = useState(null)
  const [modal, setModal] = useState(null)
  const [notice, setNotice] = useState('')
  const [changing, setChanging] = useState(false)
  const selectedRow = useRef(null)
  const list = useRef(null)
  const details = useRef(null)
  const words = findWords(entries, filters)
  const current = words.find(word => word.id === selected) || words[0]
  const writable = canManage && !setup
  const close = () => setModal(null)

  function filter(next) {
    setFilters(next)
    setSelected(null)
    setNotice('')
    list.current?.scrollTo(0, 0)
  }

  function select(word) {
    setSelected(word.id)
    setNotice('')
    if (window.matchMedia('(max-width: 800px)').matches) details.current?.focus()
  }

  async function changed(id, message = 'saved') {
    await refresh()
    close()
    setFilters(initialFilters)
    setSelected(id)
    setNotice(message)
    requestAnimationFrame(() => selectedRow.current?.scrollIntoView({ block: 'nearest' }))
  }

  return <main className="wrap">
    <div className="section-title" inert={changing}>
      <h1>{t.title}</h1>
      {writable ? <div className="actions">
        <button className="button" onClick={() => setModal('import')}><Icon name="upload" />{t.importWords}</button>
        <button className="primary" onClick={() => setModal('add')}><Icon name="add" />{t.add}</button>
      </div> : <span className="mode">{t.readOnly}</span>}
    </div>
    <p>{t.description}</p>
    <Setup {...{ api, refresh, canManage, setup, t }} />
    <div inert={changing}>
      <Filters t={t} filters={filters} update={(key, value) => filter({ ...filters, [key]: value })} />
    </div>
    <div className="results" inert={changing}>
      <span role="status">{t.count(words.length, entries.length)}</span>
      {Object.values(filters).some(Boolean) &&
        <button className="link" onClick={() => filter(initialFilters)}>{t.clear}</button>}
    </div>
    {notice && <p role="status" className="feedback">{t[notice]}</p>}
    {current ? <div className="workspace">
      <section className="panel list" aria-label={t.title} ref={list} inert={changing}>
        <div className="row columns">
          <span>{t.en}</span><span>{t.ur}</span><span>{t.category}</span><span>{t.status}</span>
        </div>
        {words.map(word =>
          <button key={word.id} className="row" ref={word === current ? selectedRow : null}
            aria-pressed={word === current} onClick={() => select(word)}>
            <span><strong lang="en">{word.swatch && <i style={{ background: word.swatch }} />}{word.en.accepted[0]}</strong>
              <small>{t.difficulties[word.level]}</small></span>
            <span lang="ur" dir="rtl">{word.ur.accepted[0]}</span>
            <span><span className={'tag ' + word.category}>{t[word.category]}</span></span>
            <span>{word.published && <small>{word.active ? t.active : t.inactive}</small>}
              {word.draft && <small className="draft-badge">{t.draft}</small>}</span>
          </button>)}
      </section>
      <article className="panel" tabIndex={-1} ref={details} aria-labelledby="word-heading">
        <WordDetails key={current.id + '/' + current.revision} entry={current} {...{ t, api, writable, changed }}
          open={setModal} busy={changing} setBusy={setChanging} />
        <button className="back link" onClick={() => selectedRow.current?.focus()}>{t.back}</button>
      </article>
    </div> : <div className="panel empty">{t.empty}</div>}
    {writable && (modal === 'add' || modal === 'edit') &&
      <WordEditor entry={modal === 'edit' ? current : null} {...{ t, api, close }} saved={changed} />}
    {writable && modal === 'import' && <WordImport {...{ t, api, refresh, close }} />}
    {writable && modal === 'history' && <Dialog title={t.history} {...{ t, close }}>
      <div className="editor"><History word={current.id} {...{ t, language, api }} /></div>
    </Dialog>}
    <footer>
      {t.license}
      <a href={jakartaLicense}>Plus Jakarta Sans</a>
      <a href={urduLicense}>Noto Nastaliq Urdu</a>
    </footer>
  </main>
}
