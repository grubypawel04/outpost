"""Uwierzytelnianie: hasła PBKDF2-SHA256 i tokeny JWT z tenant_id oraz rolami."""
import hashlib
import hmac
import logging
import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt

MIN_SECRET_BYTES = 32  # HS256 wymaga klucza co najmniej 256-bitowego (RFC 7518, p. 3.2)


def _load_secret() -> str:
    """Sekret z OUTPOST_SECRET; bez niej losowy sekret na czas działania procesu (BUG-04)."""
    secret = os.environ.get("OUTPOST_SECRET")
    if secret is None:
        logging.getLogger("outpost").warning("Brak OUTPOST_SECRET – wygenerowano losowy sekret JWT "
                                             "(tokeny stracą ważność po restarcie serwera).")
        return secrets.token_urlsafe(48)
    if len(secret.encode()) < MIN_SECRET_BYTES:
        raise RuntimeError(f"OUTPOST_SECRET musi mieć co najmniej {MIN_SECRET_BYTES} bajty")
    return secret


SECRET = _load_secret()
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
