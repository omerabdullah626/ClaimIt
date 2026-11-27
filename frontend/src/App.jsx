import { useEffect, useState } from 'react'

const CATEGORIES = ['Electronics', 'ID Cards', 'Keys', 'Bags', 'Books', 'Clothing', 'Other']

async function api(path, method, body) {
  const res = await fetch('/api/v1' + path, {
    method: method || 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  })
  let json = {}
  try { json = await res.json() } catch (e) { json = {} }
  return { status: res.status, ok: res.ok, data: json.data, error: json.error, details: json.details }
}

function errorText(r) {
  if (r.details && r.details.length) return r.details.map(d => d.field + ': ' + d.message).join('; ')
  return r.error || 'Something went wrong'
}

function Auth({ onDone }) {
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ username: '', email: '', password: '' })
  const [msg, setMsg] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    if (mode === 'register') {
      const reg = await api('/auth/register', 'POST', f)
      if (!reg.ok) return setMsg(errorText(reg))
    }
    const r = await api('/auth/login', 'POST', { username: f.username, password: f.password })
    if (!r.ok) return setMsg(r.status === 429 ? 'Too many attempts. Wait a minute.' : errorText(r))
    onDone()
  }

  return (
    <div className='wrap'>
      <h1>ClaimIt</h1>
      <p>Lost it? ClaimIt.</p>
      <form onSubmit={submit} className='card'>
        <h2>{mode === 'login' ? 'Log in' : 'Register'}</h2>
        <input placeholder='Username' value={f.username} onChange={set('username')} />
        {mode === 'register' && <input placeholder='Email' value={f.email} onChange={set('email')} />}
        <input type='password' placeholder='Password (8 or more characters)' value={f.password} onChange={set('password')} />
        <button type='submit'>{mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type='button' onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Need an account?' : 'Have an account?'}
        </button>
        <p className='err'>{msg}</p>
      </form>
    </div>
  )
}

function PostForm({ onPosted }) {
  const empty = {
    category: 'Electronics', title: '', description: '', location: '',
    date_occurred: new Date().toISOString().slice(0, 10), secret_detail: '', contact_phone: '',
  }
  const [f, setF] = useState(empty)
  const [msg, setMsg] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    const r = await api('/items', 'POST', f)
    if (!r.ok) return setMsg(errorText(r))
    setMsg('Posted')
    setF(empty)
    onPosted()
  }

  return (
    <form onSubmit={submit} className='card'>
      <h3>Post a found item</h3>
      <select value={f.category} onChange={set('category')}>
        {CATEGORIES.map(c => <option key={c}>{c}</option>)}
      </select>
      <input placeholder='Title' value={f.title} onChange={set('title')} />
      <textarea placeholder='Description (do NOT include the secret)' value={f.description} onChange={set('description')} />
      <input placeholder='Where did you find it?' value={f.location} onChange={set('location')} />
      <input type='date' value={f.date_occurred} onChange={set('date_occurred')} />
      <input placeholder='Secret detail: ONE specific word only the owner knows (e.g. dinosaur)' value={f.secret_detail} onChange={set('secret_detail')} />
      <input placeholder='Your phone (given only to the verified owner)' value={f.contact_phone} onChange={set('contact_phone')} />
      <button type='submit'>Post</button>
      <p className='err'>{msg}</p>
    </form>
  )
}

function ItemList({ items, onOpen, onDelete }) {
  if (!items.length) return <p>No items yet.</p>
  return items.map(i => (
    <div className='card' key={i.id}>
      <b>{i.title}</b> <small>[{i.category}] {i.status}</small>
      <div>{i.description}</div>
      <small>{i.location}, {i.date_occurred}</small>
      <div>
        {onOpen && !i.is_mine && i.status === 'open' && <button onClick={() => onOpen(i)}>This is mine</button>}
        {onDelete && <button onClick={() => onDelete(i)}>Delete</button>}
      </div>
    </div>
  ))
}

function Items({ path, deletePath, onOpen }) {
  const [items, setItems] = useState([])
  const [msg, setMsg] = useState('')

  async function load() {
    const r = await api(path)
    if (r.ok) setItems(r.data)
  }
  useEffect(() => { load() }, [path])

  async function remove(i) {
    const r = await api(deletePath + i.id, 'DELETE')
    setMsg(r.ok ? 'Deleted' : errorText(r))
    load()
  }

  return (
    <div>
      <p>{msg}</p>
      <ItemList items={items} onOpen={onOpen} onDelete={deletePath ? remove : null} />
    </div>
  )
}

function Claim({ item, onBack }) {
  const [answer, setAnswer] = useState('')
  const [msg, setMsg] = useState('')
  const [phone, setPhone] = useState('')

  async function submit(e) {
    e.preventDefault()
    const r = await api('/items/' + item.id + '/claim', 'POST', { answer })
    if (r.status === 429) return setMsg('No attempts left for this item. Ask the admin.')
    if (!r.ok) return setMsg(errorText(r))
    if (r.data.correct) {
      setPhone(r.data.phone)
      setMsg('Correct!')
    } else {
      setMsg('Wrong answer. Attempts left: ' + r.data.attempts_left)
    }
  }

  return (
    <div className='card'>
      <button onClick={onBack}>Back</button>
      <h3>{item.title}</h3>
      <p>{item.description}</p>
      <form onSubmit={submit}>
        <label>Describe something only the owner would know:</label>
        <input value={answer} onChange={(e) => setAnswer(e.target.value)} />
        <button type='submit'>Submit answer</button>
      </form>
      <p>{msg}</p>
      {phone && <p className='good'>Finder phone: <b>{phone}</b></p>}
    </div>
  )
}

function Password() {
  const [oldp, setOld] = useState('')
  const [newp, setNew] = useState('')
  const [msg, setMsg] = useState('')

  async function submit(e) {
    e.preventDefault()
    const r = await api('/auth/password', 'PATCH', { old_password: oldp, new_password: newp })
    setMsg(r.ok ? 'Password changed' : errorText(r))
  }

  return (
    <form onSubmit={submit} className='card'>
      <h3>Change password</h3>
      <input type='password' placeholder='Old password' value={oldp} onChange={(e) => setOld(e.target.value)} />
      <input type='password' placeholder='New password (8 or more characters)' value={newp} onChange={(e) => setNew(e.target.value)} />
      <button type='submit'>Change</button>
      <p>{msg}</p>
    </form>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState('browse')
  const [claiming, setClaiming] = useState(null)
  const [tick, setTick] = useState(0)

  async function loadMe() {
    const r = await api('/auth/me')
    setUser(r.ok ? r.data : null)
    setLoading(false)
  }
  useEffect(() => { loadMe() }, [])

  async function logout() {
    await api('/auth/logout', 'POST')
    setUser(null)
  }

  if (loading) return <p>Loading...</p>
  if (!user) return <Auth onDone={loadMe} />

  return (
    <div className='wrap'>
      <h1>ClaimIt</h1>
      <nav>
        <button onClick={() => { setPage('browse'); setClaiming(null) }}>Browse</button>
        <button onClick={() => setPage('mine')}>My posts</button>
        <button onClick={() => setPage('password')}>Change password</button>
        {user.role === 'admin' && <button onClick={() => setPage('admin')}>Admin</button>}
        <button onClick={logout}>Log out ({user.username})</button>
      </nav>
      {page === 'browse' && (claiming
        ? <Claim item={claiming} onBack={() => setClaiming(null)} />
        : <div>
            <PostForm onPosted={() => setTick(tick + 1)} />
            <h3>Found items</h3>
            <Items key={tick} path='/items' onOpen={setClaiming} />
          </div>)}
      {page === 'mine' && <Items path='/items/mine' deletePath='/items/' />}
      {page === 'password' && <Password />}
      {page === 'admin' && <Items path='/admin/items' deletePath='/admin/items/' />}
    </div>
  )
}
