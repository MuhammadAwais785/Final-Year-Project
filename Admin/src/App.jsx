import React, { useCallback, useEffect, useRef, useState } from 'react'
import { request } from './auth/api.js'
import { useSession } from './auth/useSession.js'
import { accessText } from './auth/labels.js'
import AccessHistory from './auth/AccessHistory.jsx'
import SignIn from './auth/SignIn.jsx'
import Dashboard from './Dashboard.jsx'
import WordLibrary from './words/WordLibrary.jsx'
import { labels } from './words/labels.js'
import { wordText } from './words/wordText.js'
import { Icon } from './Workspace.jsx'

const pages = [
  { hash: '#/dashboard', endpoint: 'words', permission: 'words.read', title: 'dashboard', View: Dashboard },
  { hash: '#/words', endpoint: 'words', permission: 'words.read', title: 'title', View: WordLibrary },
  { hash: '#/access', endpoint: 'access-events', permission: 'access.read', title: 'activity', View: AccessHistory },
]

function Status({ message, retry, action }) {
  return <main className="wrap panel auth-state">
    <p role={retry ? 'alert' : 'status'}>{message}</p>
    {retry && <button className="primary" onClick={retry}>{action}</button>}
  </main>
}

function ProtectedPage({ page, signedOut, language, t, canManage }) {
  const [result, setResult] = useState({})
  const task = useRef(null)
  const api = useCallback(async (path, body) => {
    const signal = task.current.signal
    try {
      const data = await request(path, { body, signal })
      signal.throwIfAborted()
      return data
    } catch (error) {
      if (!signal.aborted && error.message === 'sessionExpired') signedOut('sessionExpired')
      throw error
    }
  }, [signedOut])

  const refresh = useCallback(async () => {
    const signal = task.current.signal
    try {
      const data = await api(page.endpoint)
      if (page.endpoint === 'words' && !Array.isArray(data?.entries)) throw new Error('restartApi')
      setResult({ data })
    } catch (err) {
      if (!signal.aborted) setResult({ error: err.message })
    }
  }, [api, page])

  useEffect(() => {
    const controller = new AbortController()
    task.current = controller
    refresh()
    return () => controller.abort()
  }, [refresh])

  if (result.error) return <Status message={t[result.error] || t.unavailable}
    action={t.retry} retry={() => { setResult({}); refresh() }} />
  if (!result.data) return <Status message={t.loading} />
  return <page.View {...{ t, language, api, refresh, canManage }} data={result.data} />
}

export default function App() {
  const [language, changeLanguage] = useState('en')
  const [hash, setHash] = useState(window.location.hash)
  const session = useSession()
  const { user, phase } = session
  const t = user ? { ...accessText[language], ...labels[language], ...wordText[language] } : accessText[language]
  const page = pages.find(item => item.hash === hash) || pages[0]
  const allowed = item => user?.permissions.includes(item.permission)
  const title = user ? t[page.title] : t.signIn

  useEffect(() => {
    const handleRoute = () => setHash(window.location.hash)
    window.addEventListener('hashchange', handleRoute)
    return () => window.removeEventListener('hashchange', handleRoute)
  }, [])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr'
    document.title = title + ' · Silent Screen Admin'
  }, [language, title])

  function content() {
    if (phase === 'guest') return <SignIn t={t} language={language} session={session} />
    if (phase === 'logoutFailed') return <Status message={t.logoutFailed} retry={session.logout} action={t.retry} />
    if (phase === 'offline') return <Status message={t.unavailable} retry={() => session.check(true)} action={t.retry} />
    if (!user) return <Status message={t[phase]} />
    if (!allowed(page)) return <Status message={t.forbidden} />
    return <ProtectedPage key={[user.email, user.role, user.expiresAt, page.hash].join('|')}
      page={page} language={language} signedOut={session.signedOut} t={t}
      canManage={user.permissions.includes('words.manage')} />
  }

  return <>
    <header>
      <div className="wrap bar">
        <img src="/silent-screen.png" width="40" height="40" alt="" />
        <strong lang="en">Silent Screen</strong>
        <span className="admin">{t.portal}</span>
        <div className="languages">
          {['en', 'ur'].map(lang => <button key={lang} lang={lang} aria-pressed={lang === language}
            onClick={() => changeLanguage(lang)}>{lang === 'en' ? 'EN' : 'اردو'}</button>)}
        </div>
        {user && <button className="sign-out" onClick={session.logout}>{t.signOut}</button>}
      </div>
    </header>
    {user ? <div className="portal">
      <aside className="sidebar">
        <nav aria-label={t.portal}>
          {pages.filter(allowed).map(item => <a key={item.hash} href={item.hash}
            aria-current={item === page ? 'page' : undefined}><Icon name={item.title} />{t[item.title]}</a>)}
          {['games', 'models'].map(name => <span key={name} aria-disabled="true">
            <Icon name={name} />{t[name]} <small>{t.later}</small>
          </span>)}
        </nav>
        <div className="staff"><strong>{t[user.role]}</strong><bdi>{user.email}</bdi></div>
      </aside>
      {content()}
    </div> : content()}
  </>
}
