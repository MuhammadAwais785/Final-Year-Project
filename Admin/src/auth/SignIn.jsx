import React, { useEffect, useRef, useState } from 'react'
import welcome from '@welcome/talk.png'
import { request } from './api.js'

function PasswordField({ label, name, t, value, change, error, creating }) {
  const [visible, setVisible] = useState(false)
  return <div className="field">
    <label htmlFor={name}>{label}</label>
    <div className="password-box">
      <input required dir="ltr" id={name} name={name} value={value} onChange={change}
        type={visible ? 'text' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'}
        aria-invalid={!!error} aria-describedby={error ? name + '-error' : undefined} />
      <button type="button" onClick={() => setVisible(!visible)}
        aria-label={(visible ? t.hide : t.show) + ' ' + label}>{visible ? t.hide : t.show}</button>
    </div>
    {error && <p role="alert" id={name + '-error'}>{error}</p>}
  </div>
}

const empty = { email: '', password: '', confirm: '', code: '' }
const action = { login: 'signIn', request: 'sendCode', reset: 'savePassword' }

function codeDigits(value) {
  return value.replace(/[۰-۹]/g, digit => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
    .replace(/[٠-٩]/g, digit => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
}

function validate(step, { email, password, code, confirm }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return ['email', 'invalidEmail']
  if (step === 'login' && !password) return ['password', 'requiredPassword']
  if (step !== 'reset') return null
  if (!/^\d{6}$/.test(code)) return ['code', 'sixDigits']
  if ([...password].length < 12 || new TextEncoder().encode(password).length > 72 || !password.trim() || password.includes('\0')) {
    return ['password', 'invalidPassword']
  }
  if (confirm !== password) return ['confirm', 'mismatch']
  return null
}

export default function SignIn({ language, t, session }) {
  const [step, setStep] = useState('login')
  const [fields, setFields] = useState(empty)
  const [notice, setNotice] = useState(session.notice)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const pending = useRef(null)
  const heading = useRef(null)
  const login = step === 'login'
  const reset = step === 'reset'

  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => { heading.current?.focus() }, [step])

  function change(event) {
    const { name, value } = event.target
    setFields(previous => ({ ...previous, [name]: name === 'code' ? codeDigits(value) : value }))
    setError(null)
    setNotice(null)
  }

  function navigate(next, message) {
    setStep(next)
    setError(null)
    setNotice(message)
    setFields({ ...empty, email: fields.email.trim() })
  }

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    const resend = event.nativeEvent.submitter?.name === 'resend'
    const current = resend ? 'request' : step
    const issue = validate(current, fields)
    if (issue) {
      setError(issue)
      event.currentTarget.elements.namedItem(issue[0])?.focus()
      return
    }
    const task = new AbortController()
    pending.current = task
    setBusy(true)
    setError(null)
    setNotice(null)
    const email = fields.email.trim()
    const { password, code } = fields
    const post = (path, body) => request(path, { body, signal: task.signal })
    try {
      if (current === 'login') {
        const user = await post('login', { email, password })
        if (!task.signal.aborted) session.signIn(user)
      } else if (current === 'request') {
        await post('forgot-password', { email, language })
        if (task.signal.aborted) return
        if (resend) {
          setFields(previous => ({ ...previous, code: '' }))
          setNotice('resent')
        } else {
          navigate('reset')
        }
      } else {
        await post('reset-password', { email, code, password })
        if (!task.signal.aborted) {
          session.notifyTabs()
          navigate('login', 'passwordSaved')
        }
      }
    } catch (err) {
      const field = { invalidCode: 'code', invalidEmail: 'email', invalidPassword: 'password' }[err.message]
      if (!task.signal.aborted) setError([field || 'form', err.message])
    } finally {
      pending.current = null
      if (!task.signal.aborted) setBusy(false)
    }
  }

  function message(field) {
    return error?.[0] === field ? t[error[1]] || t.unavailable : null
  }

  return <main className="auth-layout wrap">
    <section className="auth-art" aria-hidden="true">
      <p>{t.workspace}</p>
      <h2>{t.headline}</h2>
      <p>{t.intro}</p>
      <img src={welcome} alt="" />
    </section>
    <form className="auth-form" onSubmit={submit} noValidate aria-busy={busy}>
      <h1 ref={heading} tabIndex={-1}>{login ? t.signIn : t.recovery}</h1>
      <p role="status">{login ? t.signInNote : reset ? t.codeNote : t.recoverNote}</p>
      {notice && <p className="notice" role="status">{t[notice]}</p>}
      <fieldset disabled={busy} key={step}>
        <div className="field">
          <label htmlFor="email">{t.email}</label>
          <input id="email" name="email" type="email" autoComplete="username" required dir="ltr"
            maxLength={254} value={fields.email} onChange={change} readOnly={reset}
            aria-invalid={!!message('email')} aria-describedby={message('email') ? 'email-error' : undefined} />
          {message('email') && <p role="alert" id="email-error">{message('email')}</p>}
        </div>
        {reset && <div className="field">
          <label htmlFor="code">{t.code}</label>
          <input name="code" id="code" autoComplete="one-time-code" inputMode="numeric" dir="ltr"
            value={fields.code} onChange={change} maxLength={6} required
            aria-invalid={!!message('code')} aria-describedby={message('code') ? 'code-error' : undefined} />
          {message('code') && <p role="alert" id="code-error">{message('code')}</p>}
        </div>}
        {(login || reset) && <PasswordField t={t} name="password" creating={reset}
          label={reset ? t.newPassword : t.password} value={fields.password}
          change={change} error={message('password')} />}
        {reset && <>
          {!message('password') && <small>{t.invalidPassword}</small>}
          <PasswordField t={t} name="confirm" creating label={t.confirm} value={fields.confirm}
            change={change} error={message('confirm')} />
        </>}
        {message('form') && <p role="alert">{message('form')}</p>}
        <button type="submit" className="primary">{busy ? t.working : t[action[step]]}</button>
        {reset && <div className="recovery-links">
          <button type="submit" className="link" name="resend">{t.resend}</button>
          <button type="button" className="link" onClick={() => navigate('request')}>{t.changeEmail}</button>
        </div>}
        <button type="button" className="link" onClick={() => navigate(login ? 'request' : 'login')}>
          {login ? t.recoverLink : t.back}
        </button>
      </fieldset>
    </form>
  </main>
}
