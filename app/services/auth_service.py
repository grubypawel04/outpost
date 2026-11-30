"""Uwierzytelnianie: hasła PBKDF2-SHA256 i tokeny JWT z tenant_id oraz rolami."""
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt

SECRET = os.environ.get("OUTPOST_SECRET", "dev-secret-zmien-w-produkcji")
ALGORITHM = "HS256"
TOKEN_HOURS = 8
ITERATIONS = 200_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ITERATIONS).hex()
    return f"pbkdf2${ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    _, iterations, salt, digest = stored.split("$")
    check = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations)).hex()
    return hmac.compare_digest(check, digest)


def issue_token(user_id: int, tenant_id: str, roles: set[str]) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "tenant": tenant_id, "roles": sorted(roles),
               "iat": now, "exp": now + timedelta(hours=TOKEN_HOURS)}
    return jwt.encode(payload, SECRET, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET, algorithms=[ALGORITHM])
