from pathlib import Path

p = Path("src/App.tsx")
s = p.read_text()

changes = [
    (
        "const [logged, setLogged] = useState(localStorage.getItem('nova_demo_login') === 'yes')",
        """const [logged, setLogged] = useState(localStorage.getItem('nova_demo_login') === 'yes')
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('nova_theme') === 'light' ? 'light' : 'dark'
  )
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    localStorage.setItem('nova_theme', next)
  }"""
    ),
    (
        '<main className="login-page">',
        '<main className="login-page" data-theme={theme}>'
    ),
    (
        '<div className="brand-name">NOVA<span> MESSENGER</span></div>',
        '''<div className="brand-name">NOVA<span> MESSENGER</span></div>
        <button type="button" className="theme-toggle" onClick={toggleTheme}>
          {theme === 'dark' ? '☀️ حالت روز' : '🌙 حالت شب'}
        </button>'''
    ),
    (
        '<main className="messenger">',
        '<main className="messenger" data-theme={theme}>'
    ),
    (
        '<button className="icon-button" title="پروفایل" onClick={() => alert',
        '<button className="theme-toggle mini-theme" onClick={toggleTheme}>{theme === "dark" ? "☀️" : "🌙"}</button>\n          <button className="icon-button" title="پروفایل" onClick={() => alert'
    )
]

for old, new in changes:
    if old not in s:
        raise SystemExit("خطا: بخش موردنظر پیدا نشد:\n" + old[:100])
    s = s.replace(old, new, 1)

p.write_text(s)
print("تم شب و روز به App.tsx اضافه شد.")
