import { useCallback, useEffect, useRef, useState } from 'react'
import { request } from './api.js'

const channelName = 'silent-screen-admin-access'
const refreshInterval = 60_000

export function useSession() {
  const [state, setState] = useState({ phase: 'checking' })
  const pending = useRef(null)
  const channel = useRef(null)

  const notifyTabs = useCallback(() => channel.current?.postMessage('changed'), [])

  const signedOut = useCallback(notice => {
    pending.current?.abort()
    setState({ phase: 'guest', notice })
  }, [])

  const signIn = useCallback(user => {
    pending.current?.abort()
    setState({ phase: 'active', user })
    notifyTabs()
  }, [notifyTabs])

  const check = useCallback(async (existing = false) => {
    pending.current?.abort()
    const task = new AbortController()
    pending.current = task
    try {
      const user = await request('session', { signal: task.signal })
      if (!task.signal.aborted) setState({ phase: 'active', user })
    } catch (error) {
      if (task.signal.aborted) return
      if (error.message === 'sessionExpired') signedOut(existing ? 'sessionExpired' : null)
      else if (existing) setState({ phase: 'offline' })
      else signedOut('unavailable')
    }
  }, [signedOut])

  const logout = useCallback(async () => {
    pending.current?.abort()
    setState({ phase: 'leaving' })
    try {
      await request('logout', { body: {} })
      signedOut('signedOut')
      notifyTabs()
    } catch {
      // Never show protected data or claim revocation until the API confirms it.
      setState({ phase: 'logoutFailed' })
    }
  }, [signedOut, notifyTabs])

  useEffect(() => {
    // Keep the channel open until the logout request has finished.
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel(channelName)
    }
    check()
    return () => {
      pending.current?.abort()
      channel.current?.close()
      channel.current = null
    }
  }, [check])

  useEffect(() => {
    if (state.phase === 'leaving' || state.phase === 'logoutFailed') return
    const active = state.phase === 'active'
    const refresh = () => check(active || state.phase === 'offline')
    const visible = () => { if (!document.hidden && active) refresh() }
    const restore = event => { if (event.persisted) refresh() }
    const changed = () => {
      if (active) setState({ phase: 'checking' })
      refresh()
    }
    const events = channel.current
    events?.addEventListener('message', changed)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pageshow', restore)
    // A server-side role change can revoke an idle tab without a browser event.
    const interval = active ? window.setInterval(visible, refreshInterval) : null
    return () => {
      window.clearInterval(interval)
      events?.removeEventListener('message', changed)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('pageshow', restore)
    }
  }, [state.phase, check])

  const user = state.user
  useEffect(() => {
    if (!user) return
    // Use the server's remaining time even when the computer clock is wrong.
    const timer = setTimeout(() => signedOut('sessionExpired'), user.expiresInMs)
    return () => clearTimeout(timer)
  }, [user, signedOut])

  return { ...state, signIn, logout, check, signedOut, notifyTabs }
}
