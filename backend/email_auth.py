import os
import re
import time
import hmac
import hashlib
import secrets
import sqlite3
import smtplib
from pathlib import Path
from email.message import EmailMessage

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()
BASE = Path(__file__).resolve().parent
ENV_FILE = BASE / ".env"
DB_FILE = BASE / "nova.db"


def load_config():
    config = {}
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            config[key.strip()] = value.strip().strip('"').strip("'")
    return {
        "email": os.getenv("EMAIL_ADDRESS") or config.get("EMAIL_ADDRESS", ""),
        "password": os.getenv("EMAIL_APP_PASSWORD") or config.get("EMAIL_APP_PASSWORD", ""),
    }


def db():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn


with db() as conn:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS email_otps (
            email TEXT PRIMARY KEY,
            code_hash TEXT NOT NULL,
            expires_at REAL NOT NULL,
            sent_at REAL NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0
        )
    """)


class RequestCode(BaseModel):
    email: str


class VerifyCode(BaseModel):
    email: str
    code: str


def clean_email(value):
    email = value.strip().lower()
    if len(email) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(400, "ایمیل معتبر وارد کن.")
    return email


def code_digest(email, code):
    return hashlib.sha256(f"{email}:{code}".encode()).hexdigest()


@router.post("/auth/request-code")
def request_code(data: RequestCode):
    email = clean_email(data.email)
    now = time.time()

    with db() as conn:
        old = conn.execute(
            "SELECT sent_at FROM email_otps WHERE email = ?", (email,)
        ).fetchone()
        if old and now - old["sent_at"] < 60:
            raise HTTPException(429, "برای دریافت کد جدید ۶۰ ثانیه صبر کن.")

    config = load_config()
    if not config["email"] or not config["password"]:
        raise HTTPException(500, "تنظیمات ارسال ایمیل کامل نیست.")

    code = f"{secrets.randbelow(1000000):06d}"

    msg = EmailMessage()
    msg["Subject"] = "کد ورود به NOVA Messenger"
    msg["From"] = config["email"]
    msg["To"] = email
    msg.set_content(
        f"سلام!\\n\\nکد ورود شما: {code}\\n"
        "این کد تا ۵ دقیقه اعتبار دارد."
    )

    msg.add_alternative(f"""
    <!DOCTYPE html>
    <html lang="fa" dir="rtl">
    <body style="margin:0;padding:35px 12px;background:#090a0d;
    font-family:Tahoma,Arial,sans-serif;color:#fff;text-align:center;">
      <div style="max-width:440px;margin:auto;background:#111216;
      border:1px solid #80652e;border-radius:22px;overflow:hidden;">
        <div style="padding:30px 20px 20px;">
          <div style="font-size:30px;font-weight:bold;color:#e5bd65;">
            ♛ NOVA ♛
          </div>
          <div style="font-size:10px;letter-spacing:3px;color:#b99a58;margin-top:8px;">
            MESSENGER · PRIVATE &amp; SECURE
          </div>
          <div style="height:1px;background:#80652e;margin:24px 0;"></div>
          <h2 style="font-size:23px;color:#fff;">تأیید هویت شما</h2>
          <p style="font-size:13px;color:#a9a9ae;">
            به خانواده NOVA خوش آمدید.
          </p>
        </div>
        <div style="margin:0 20px;padding:24px 12px;
        background:#17171b;border:1px solid #b18b42;border-radius:16px;">
          <p style="font-size:12px;color:#d7b66b;">کد اختصاصی ورود شما</p>
          <div dir="ltr" style="font-size:38px;font-weight:bold;
          letter-spacing:10px;color:#f4d58b;padding:12px 0;">
            {code}
          </div>
        </div>
        <div style="padding:22px 18px;">
          <p style="font-size:13px;color:#d8b45b;">
            ◈ امنیت حساب شما اولویت ماست ◈
          </p>
          <p style="font-size:12px;line-height:2;color:#a9a9ae;">
            این کد تا ۵ دقیقه اعتبار دارد.<br>
            آن را در اختیار دیگران قرار ندهید.
          </p>
          <div style="height:1px;background:#39332a;margin:22px 0;"></div>
          <div style="font-size:17px;font-weight:bold;color:#d8b45b;">
            NOVA MESSENGER
          </div>
          <p style="font-size:10px;color:#77777d;">
            A smarter way to connect.
          </p>
        </div>
      </div>
    </body>
    </html>
    """, subtype="html")

    try:
        with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as server:
            server.starttls()
            server.login(config["email"], config["password"].replace(" ", ""))
            server.send_message(msg)
    except Exception as exc:
        print("EMAIL_SMTP_ERROR:", type(exc).__name__, flush=True)
        raise HTTPException(
            502, "ارسال ایمیل انجام نشد؛ تنظیمات Gmail را بررسی کن."
        )

    with db() as conn:
        conn.execute("""
            INSERT INTO email_otps (email, code_hash, expires_at, sent_at, attempts)
            VALUES (?, ?, ?, ?, 0)
            ON CONFLICT(email) DO UPDATE SET
                code_hash=excluded.code_hash,
                expires_at=excluded.expires_at,
                sent_at=excluded.sent_at,
                attempts=0
        """, (email, code_digest(email, code), now + 300, now))

    return {"success": True, "message": "کد ورود به ایمیل ارسال شد."}


@router.post("/auth/verify-code")
def verify_code(data: VerifyCode):
    email = clean_email(data.email)
    code = data.code.strip()

    if not re.fullmatch(r"\d{6}", code):
        raise HTTPException(400, "کد باید ۶ رقم باشد.")

    now = time.time()
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM email_otps WHERE email = ?", (email,)
        ).fetchone()

        if not row:
            raise HTTPException(400, "ابتدا کد ورود را دریافت کن.")
        if now > row["expires_at"]:
            conn.execute("DELETE FROM email_otps WHERE email = ?", (email,))
            conn.commit()
            raise HTTPException(400, "کد منقضی شده؛ کد جدید بگیر.")
        if row["attempts"] >= 5:
            conn.execute("DELETE FROM email_otps WHERE email = ?", (email,))
            conn.commit()
            raise HTTPException(429, "تعداد تلاش‌ها بیش از حد مجاز بود؛ کد جدید بگیر.")

        if not hmac.compare_digest(row["code_hash"], code_digest(email, code)):
            conn.execute(
                "UPDATE email_otps SET attempts = attempts + 1 WHERE email = ?",
                (email,)
            )
            conn.commit()
            raise HTTPException(400, "کد واردشده اشتباه است.")

        conn.execute("DELETE FROM email_otps WHERE email = ?", (email,))

    return {"success": True, "email": email}
