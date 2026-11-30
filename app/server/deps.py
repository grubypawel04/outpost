"""Zależności FastAPI: sesja bazy, bieżący użytkownik z tokenu JWT, kontrola ról."""
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.services.auth_service import decode_token

bearer = HTTPBearer(auto_error=False)


def get_session(request: Request):
    session: Session = request.app.state.session_factory()
    try:
        yield session
    finally:
        session.close()


@dataclass(frozen=True)
class CurrentUser:
    id: int
    tenant: str
    roles: frozenset[str]


def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> CurrentUser:
    if cred is None:
        raise HTTPException(401, "wymagane logowanie")
    try:
        data = decode_token(cred.credentials)
    except jwt.PyJWTError:
        raise HTTPException(401, "nieprawidłowy lub wygasły token")
    # tenant_id pochodzi wyłącznie z podpisanego tokenu, nigdy z parametrów żądania (WN-21)
    return CurrentUser(int(data["sub"]), data["tenant"], frozenset(data["roles"]))


def require_roles(*allowed: str):
    def check(user: CurrentUser = Depends(current_user)) -> CurrentUser:
        if not user.roles & set(allowed):
            raise HTTPException(403, f"brak uprawnień (wymagana rola: {', '.join(allowed)})")
        return user
    return check
