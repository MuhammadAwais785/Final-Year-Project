import React, { useEffect, useRef, useState } from 'react'
import jakartaLicense from '@licenses/OFL-PlusJakartaSans.txt?url'
import urduLicense from '@licenses/OFL-NotoNastaliqUrdu.txt?url'
import { categories, findWords, levels, total } from './catalog.js'
import { labels } from './labels.js'
import WordDetails from './WordDetails.jsx'

const initialFilters = { query: '', category: '', level: '' }

function Header({ language, t, change }) {
  return <header>
    <div className="wrap bar">
      <img src="/silent-screen.png" width="40" height="40" alt="" />
      <strong lang="en">Silent Screen</strong>
      <span className="admin">{t.admin}</span>
      <div className="languages">
        {['en', 'ur'].map(lang =>
          <button key={lang} lang={lang} aria-pressed={lang === language} onClick={() => change(lang)}>
            {lang === 'en' ? 'EN' : 'اردو'}
          </button>)}
      </div>
    </div>
  </header>
}

function Filters({ t, filters, update }) {
  return <div className="filters" role="search">
    <label className="search">
      <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
      </svg>
      <input type="search" value={filters.query} aria-label={t.search} placeholder={t.search}
        onChange={e => update('query', e.target.value)} />
    </label>
    <select aria-label={t.category} value={filters.category} onChange={e => update('category', e.target.value)}>
      <option value="">{t.all}</option>
      {categories.map(key => <option key={key} value={key}>{t[key]}</option>)}
    </select>
    <select aria-label={t.level} value={filters.level} onChange={e => update('level', e.target.value)}>
      <option value="">{t.any}</option>
      {levels.map(n => <option key={n} value={n}>{t.level} {n}</option>)}
    </select>
  </div>
}

export default function WordLibrary() {
  const [language, setLanguage] = useState('en')
  const [filters, setFilters] = useState(initialFilters)
  const [selected, setSelected] = useState(null)
  const selectedRow = useRef(null)
  const list = useRef(null)
  const details = useRef(null)
  const t = labels[language]
  const words = findWords(filters)
  const current = words.find(word => word.key === selected) || words[0]

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr'
    document.title = t.title + ' · Silent Screen Admin'
  }, [language, t])

  function filter(next) {
    setFilters(next)
    setSelected(null)
    list.current?.scrollTo(0, 0)
  }

  function select(word) {
    setSelected(word.key)
    if (window.matchMedia('(max-width: 800px)').matches) details.current?.focus()
  }

  return <>
    <Header language={language} t={t} change={setLanguage} />
    <main className="wrap">
      <div className="section-title">
        <h1>{t.title}</h1>
        <span className="mode">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" /><circle cx="12" cy="12" r="3" />
          </svg>
          {t.readOnly}
        </span>
      </div>
      <p>{t.description}</p>
      <Filters t={t} filters={filters} update={(key, value) => filter({ ...filters, [key]: value })} />
      <div className="results">
        <span role="status">{t.count(words.length, total)}</span>
        {Object.values(filters).some(Boolean) &&
          <button className="link" onClick={() => filter(initialFilters)}>{t.clear}</button>}
      </div>
      {current ? <div className="workspace">
        <section className="panel list" aria-label={t.title} ref={list}>
          <div className="row columns">
            <span>{t.en}</span><span>{t.ur}</span><span>{t.category}</span><span>{t.level}</span>
          </div>
          {words.map(word =>
            <button key={word.key} className="row" ref={word === current ? selectedRow : null}
              aria-pressed={word === current} onClick={() => select(word)}>
              <strong lang="en">{word.swatch && <i style={{ background: word.swatch }} />}{word.en.accepted[0]}</strong>
              <span lang="ur" dir="rtl">{word.ur.accepted[0]}</span>
              <span><span className={'tag ' + word.category}>{t[word.category]}</span></span>
              <span>{word.level}</span>
            </button>)}
        </section>
        <article className="panel" tabIndex={-1} ref={details} aria-labelledby="word-heading">
          <WordDetails word={current} t={t} />
          <button className="back link" onClick={() => selectedRow.current?.focus()}>
            {t.back}
          </button>
        </article>
      </div> : <div className="panel empty">{t.empty}</div>}
      <footer>
        {t.license}
        <a href={jakartaLicense}>Plus Jakarta Sans</a>
        <a href={urduLicense}>Noto Nastaliq Urdu</a>
      </footer>
    </main>
  </>
}
