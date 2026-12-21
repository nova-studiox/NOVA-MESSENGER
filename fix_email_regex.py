from pathlib import Path

p = Path("src/App.tsx")
s = p.read_text()

s = s.replace(
    r'/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/',
    r'/^[^@\s]+@[^@\s]+\.[^@\s]+$/'
)
s = s.replace(r'/^\\d{6}$/', r'/^\d{6}$/')

p.write_text(s)
print("اعتبارسنجی ایمیل و کد اصلاح شد.")
