import { useCallback, useEffect, useState } from 'react'
import { api, formatError } from './api'
import AdminView from './components/AdminView'
import AuthView from './components/AuthView'
import BrowseView from './components/BrowseView'
import ClaimView from './components/ClaimView'
import Heartbeat from './components/Heartbeat'
import { TagMarkIcon } from './components/Icons'
import MyPostsView from './components/MyPostsView'
import PasswordView from './components/PasswordView'
import PostItemView from './components/PostItemView'

export default function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authNotice, setAuthNotice] = useState('')

  const [page, setPage] = useState('browse')
  const [claimingItem, setClaimingItem] = useState(null)

  const [items, setItems] = useState([])
  const [itemsLoading, setItemsLoading] = useState(false)
  const [itemsError, setItemsError] = useState('')

  const handleUnauthorized = useCallback(() => {
    setUser(null)
    setItems([])
    setClaimingItem(null)
    setPage('browse')
    setAuthNotice('Your session ended. Log in again to continue.')
  }, [])

  const loadItems = useCallback(async (showSpinner = true) => {
    if (showSpinner) setItemsLoading(true)
    setItemsError('')
    const res = await api('/items')
    if (res.status === 401) {
      handleUnauthorized()
      setItemsLoading(false)
      return
    }
    if (!res.ok) {
      setItemsError(formatError(res, 'Could not load found items.'))
    } else {
      setItems(Array.isArray(res.data) ? res.data : [])
    }
    setItemsLoading(false)
  }, [handleUnauthorized])

  const loadMe = useCallback(async () => {
    const res = await api('/auth/me')
    if (res.ok && res.data) {
      setUser(res.data)
      setAuthNotice('')
      setPage('browse')
      setClaimingItem(null)
      await loadItems(false)
    } else {
      setUser(null)
    }
    setAuthLoading(false)
  }, [loadItems])

  useEffect(() => {
    let active = true
    ;(async () => {
      const res = await api('/auth/me')
      if (!active) return
      if (res.ok && res.data) {
        setUser(res.data)
        setAuthNotice('')
        const itemsRes = await api('/items')
        if (!active) return
        if (itemsRes.ok) {
          setItems(Array.isArray(itemsRes.data) ? itemsRes.data : [])
        } else if (itemsRes.status !== 401) {
          setItemsError(formatError(itemsRes, 'Could not load found items.'))
        }
      } else {
        setUser(null)
      }
      setAuthLoading(false)
    })()
    return () => {
      active = false
    }
  }, [])

  async function logout() {
    await api('/auth/logout', 'POST')
    setUser(null)
    setItems([])
    setClaimingItem(null)
    setPage('browse')
    setAuthNotice('')
  }

  function navigate(nextPage) {
    setPage(nextPage)
    setClaimingItem(null)
  }

  if (authLoading) {
    return (
      <div className="page-shell">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="brand-group">
              <span className="brand-mark">
                <TagMarkIcon size={20} />
                <span className="brand-name">ClaimIt</span>
              </span>
              <span className="brand-tagline">Lost it? ClaimIt.</span>
            </div>
            <Heartbeat />
          </div>
        </header>
        <main className="container">
          <div className="loading-panel" role="status">Checking session…</div>
        </main>
      </div>
    )
  }

  if (!user) {
    return <AuthView onDone={loadMe} notice={authNotice} />
  }

  const navItems = [
    { id: 'browse', label: 'Browse' },
    { id: 'post', label: 'Post item' },
    { id: 'mine', label: 'My posts' },
    { id: 'password', label: 'Password' },
    ...(user.role === 'admin' ? [{ id: 'admin', label: 'Admin' }] : []),
  ]

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => navigate('browse')}
          >
            <span className="brand-mark">
              <TagMarkIcon size={20} />
              <span className="brand-name">ClaimIt</span>
            </span>
            <span className="brand-tagline">Lost it? ClaimIt.</span>
          </button>

          <div className="header-right">
            <Heartbeat />
            <div className="user-chip">
              <span className="user-name">{user.username}</span>
              <button type="button" className="btn-link" onClick={logout}>
                Log out
              </button>
            </div>
          </div>
        </div>

        <nav className="subnav" aria-label="Primary navigation">
          <div className="subnav-inner">
            <div className="nav-tabs-list">
              {navItems.map((nav) => {
                const active = page === nav.id
                return (
                  <button
                    key={nav.id}
                    type="button"
                    className={`nav-tab ${active ? 'nav-tab-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(nav.id)}
                  >
                    {nav.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="subnav-user-mobile">
            <span className="user-mobile-label">
              Signed in as <strong className="user-name">{user.username}</strong>
            </span>
            <button type="button" className="btn-link" onClick={logout}>
              Log out
            </button>
          </div>
        </nav>
      </header>

      <main className="container">
        {page === 'browse' && (
          claimingItem ? (
            <ClaimView
              item={claimingItem}
              onBack={() => setClaimingItem(null)}
              onClaimed={loadItems}
              onUnauthorized={handleUnauthorized}
            />
          ) : (
            <BrowseView
              items={items}
              loading={itemsLoading}
              error={itemsError}
              onRetry={() => loadItems(true)}
              onClaim={setClaimingItem}
              onGoPost={() => navigate('post')}
            />
          )
        )}

        {page === 'post' && (
          <PostItemView
            onPosted={loadItems}
            onBack={() => navigate('browse')}
            onUnauthorized={handleUnauthorized}
          />
        )}

        {page === 'mine' && (
          <MyPostsView
            onGoPost={() => navigate('post')}
            onMutated={loadItems}
            onUnauthorized={handleUnauthorized}
          />
        )}

        {page === 'password' && (
          <PasswordView onUnauthorized={handleUnauthorized} />
        )}

        {page === 'admin' && user.role === 'admin' && (
          <AdminView
            onMutated={loadItems}
            onUnauthorized={handleUnauthorized}
          />
        )}
      </main>
    </div>
  )
}
