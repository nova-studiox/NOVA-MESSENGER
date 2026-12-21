import { useState } from 'react'
import './App.css'

const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

type Message = { text: string; mine: boolean; time: string }
type Chat = { id: number; name: string; avatar: string; messages: Message[] }
type Contact = { id: number; name: string; avatar: string; chatId: number }

const starter: Chat[] = [
  { id: 1, name: 'پشتیبانی NOVA', avatar: 'N', messages: [
    { text: 'به NOVA Messenger خوش اومدی! 👋', mine: false, time: '14:30' },
    { text: 'این یک گفت‌وگوی آزمایشی است.', mine: false, time: '14:31' }
  ]},
  { id: 2, name: 'گفتگوی شخصی', avatar: 'A', messages: [
    { text: 'اینجا می‌تونی پیام‌هات رو تست کنی.', mine: false, time: 'دیروز' }
  ]},
  { id: 3, name: 'گروه دوستان', avatar: 'G', messages: [
    { text: 'به گروه خوش اومدی!', mine: false, time: 'دیروز' }
  ]}
]

export default function App() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [logged, setLogged] = useState(localStorage.getItem('nova_demo_login') === 'yes')
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('nova_theme') === 'light' ? 'light' : 'dark'
  )

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    localStorage.setItem('nova_theme', next)
  }

  const [chats, setChats] = useState<Chat[]>(() => {
    try { return JSON.parse(localStorage.getItem('nova_demo_chats') || 'null') || starter }
    catch { return starter }
  })

  const [contacts, setContacts] = useState<Contact[]>(() => {
    try { return JSON.parse(localStorage.getItem('nova_contacts') || '[]') }
    catch { return [] }
  })

  const [selected, setSelected] = useState(1)
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [mobileChat, setMobileChat] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)

  const active = chats.find(c => c.id === selected) || chats[0]

  const saveChats = (next: Chat[]) => {
    setChats(next)
    localStorage.setItem('nova_demo_chats', JSON.stringify(next))
  }

  const saveContacts = (next: Contact[]) => {
    setContacts(next)
    localStorage.setItem('nova_contacts', JSON.stringify(next))
  }

  function createGroup() {
    const name = prompt('نام گروه جدید را وارد کن:')
    if (!name?.trim()) return

    const id = Date.now()
    const group: Chat = {
      id,
      name: name.trim(),
      avatar: 'G',
      messages: []
    }

    saveChats([...chats, group])
    setSelected(id)
    setMobileChat(true)
    setComposeOpen(false)
  }

  function addContact() {
    const name = prompt('نام مخاطب را وارد کن:')
    if (!name?.trim()) return

    if (contacts.some(c => c.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      alert('این مخاطب قبلاً اضافه شده است.')
      return
    }

    const id = Date.now()
    const chatId = id + 1

    const contact: Contact = {
      id,
      name: name.trim(),
      avatar: name.trim().charAt(0).toUpperCase(),
      chatId
    }

    saveContacts([...contacts, contact])
    saveChats([...chats, {
      id: chatId,
      name: contact.name,
      avatar: contact.avatar,
      messages: []
    }])

    setSelected(chatId)
    setMobileChat(true)
    setComposeOpen(false)
  }

  function openContact(contact: Contact) {
    setSelected(contact.chatId)
    setMobileChat(true)
  }

  function sendMessage() {
    if (!message.trim() || !active) return

    const next = chats.map(c => c.id === active.id
      ? {
          ...c,
          messages: [...c.messages, {
            text: message.trim(),
            mine: true,
            time: new Date().toLocaleTimeString('fa-IR', {
              hour: '2-digit',
              minute: '2-digit'
            })
          }]
        }
      : c
    )

    saveChats(next)
    setMessage('')
  }

  async function login() {
    const value = email.trim().toLowerCase()

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      setAuthError('ایمیل معتبر وارد کن.')
      return
    }

    setBusy(true)
    setAuthError('')

    try {
      const response = await fetch(`${API_BASE}/auth/request-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value })
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'ارسال کد ناموفق بود.')

      setEmail(value)
      setStep('code')
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'ارتباط با سرور برقرار نشد.')
    } finally {
      setBusy(false)
    }
  }

  async function verify() {
    if (!/^\d{6}$/.test(code)) {
      setAuthError('کد باید ۶ رقم باشد.')
      return
    }

    setBusy(true)
    setAuthError('')

    try {
      const response = await fetch(`${API_BASE}/auth/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code })
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'کد تأیید نشد.')

      localStorage.setItem('nova_demo_login', 'yes')
      localStorage.setItem('nova_demo_email', data.email)
      setLogged(true)
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'ارتباط با سرور برقرار نشد.')
    } finally {
      setBusy(false)
    }
  }

  if (!logged) return (
    <main className="login-page" data-theme={theme}>
      <div className="login-box">
        <div className="brand-logo">N</div>
        <div className="brand-name">NOVA<span> MESSENGER</span></div>

        <button type="button" className="theme-toggle" onClick={toggleTheme}>
          {theme === 'dark' ? '☀️ حالت روز' : '🌙 حالت شب'}
        </button>

        <h1>{step === 'email' ? 'به نوا خوش اومدی' : 'تأیید ایمیل'}</h1>
        <p>{step === 'email' ? 'برای ورود ایمیلت رو وارد کن.' : 'کد ۶ رقمی ارسال‌شده به ایمیلت رو وارد کن.'}</p>

        {step === 'email' ? (
          <input dir="ltr" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" type="email" />
        ) : (
          <input dir="ltr" value={code} onChange={e => setCode(e.target.value)} placeholder="کد ۶ رقمی" inputMode="numeric" maxLength={6} />
        )}

        <button className="gold-button" disabled={busy} onClick={step === 'email' ? login : verify}>
          {busy ? 'لطفاً صبر کن...' : step === 'email' ? 'دریافت کد ورود' : 'ورود به NOVA'}
        </button>

        {authError && <p className="auth-error">{authError}</p>}

        {step === 'code' && (
          <button className="back-button" onClick={() => {
            setStep('email')
            setCode('')
            setAuthError('')
          }}>بازگشت</button>
        )}

        <small>ورود امن با کد یک‌بارمصرف ایمیل</small>
      </div>
    </main>
  )

  return (
    <main className="messenger" data-theme={theme}>
      <aside className={`sidebar ${mobileChat ? 'hide-mobile' : ''}`}>
        <header className="side-header">
          <div className="brand-mini"><b>N</b> NOVA</div>

          <button className="theme-toggle mini-theme" onClick={toggleTheme}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>

          <button className="icon-button" title="پروفایل" onClick={() =>
            alert('ایمیل: ' + (localStorage.getItem('nova_demo_email') || ''))
          }>👤</button>
        </header>

        <div className="search-wrap">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="جست‌وجوی گفتگو و مخاطب..."
          />
        </div>

        <div className="chat-heading">
          <span>گفتگوها</span>
        </div>

        <div className="chat-list">
          {chats.filter(c => c.name.toLowerCase().includes(search.toLowerCase())).map(chat => {
            const last = chat.messages[chat.messages.length - 1]

            return (
              <button
                key={chat.id}
                className={`chat-item ${selected === chat.id ? 'selected' : ''}`}
                onClick={() => {
                  setSelected(chat.id)
                  setMobileChat(true)
                }}
              >
                <div className="avatar">{chat.avatar}</div>
                <div className="chat-info">
                  <strong>{chat.name}</strong>
                  <span>{last?.text || 'هنوز پیامی وجود ندارد'}</span>
                </div>
                <small>{last?.time || ''}</small>
              </button>
            )
          })}
        </div>

        <section className="contacts-section">
          <div className="contacts-heading">
            <span>مخاطبین من</span>
            <span>{contacts.length}</span>
          </div>

          <div className="contacts-list">
            {contacts.filter(c => c.name.toLowerCase().includes(search.toLowerCase())).map(contact => (
              <button
                key={contact.id}
                className="contact-item"
                onClick={() => openContact(contact)}
              >
                <div className="avatar contact-avatar">{contact.avatar}</div>
                <div className="chat-info">
                  <strong>{contact.name}</strong>
                  <span>شروع گفتگو</span>
                </div>
                <span className="contact-arrow">‹</span>
              </button>
            ))}

            {contacts.length === 0 && (
              <div className="no-contacts">هنوز مخاطبی اضافه نکردی.</div>
            )}
          </div>
        </section>

        <div className="compose-area">
          {composeOpen && (
            <div className="compose-menu">
              <button onClick={createGroup}>
                <span>👥</span>
                ساخت گروه جدید
              </button>
              <button onClick={addContact}>
                <span>👤</span>
                افزودن مخاطب
              </button>
            </div>
          )}

          <button
            className="compose-button"
            title="گفتگوی جدید"
            onClick={() => setComposeOpen(!composeOpen)}
          >
            {composeOpen ? '×' : '✎'}
          </button>
        </div>

        <footer className="side-footer">
          <span>✦ NOVA Messenger</span>
          <button onClick={() => {
            localStorage.removeItem('nova_demo_login')
            setLogged(false)
            setStep('email')
          }}>خروج</button>
        </footer>
      </aside>

      <section className={`conversation ${mobileChat ? 'show-mobile' : ''}`}>
        {active ? <>
          <header className="conversation-header">
            <button className="mobile-back" onClick={() => setMobileChat(false)}>→</button>
            <div className="avatar small-avatar">{active.avatar}</div>
            <div className="contact-info">
              <strong>{active.name}</strong>
              <span>گفتگوی آزمایشی</span>
            </div>
            <button className="icon-button" onClick={() =>
              alert('تماس در نسخه‌های بعدی اضافه می‌شود.')
            }>☎</button>
          </header>

          <div className="messages">
            <div className="date-label">امروز</div>
            {active.messages.map((m, i) => (
              <div key={i} className={`message-row ${m.mine ? 'mine' : ''}`}>
                <div className="bubble">
                  <div>{m.text}</div>
                  <small>{m.time} {m.mine ? '✓✓' : ''}</small>
                </div>
              </div>
            ))}
          </div>

          <form className="composer" onSubmit={e => {
            e.preventDefault()
            sendMessage()
          }}>
            <input
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="پیامت رو بنویس..."
            />
            <button type="submit" disabled={!message.trim()}>➤</button>
          </form>
        </> : <div className="empty-state">یک گفتگو انتخاب کن</div>}
      </section>
    </main>
  )
}
