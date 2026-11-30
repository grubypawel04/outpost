"""Logowanie i dane bieżącego użytkownika."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.data.repositories import UserRepository
from app.server.contracts import LoginRequest, MeResponse, TokenResponse
from app.server.deps import CurrentUser, current_user, get_session
from app.services.auth_service import issue_token, verify_password

router = APIRouter(prefix="/api", tags=["logowanie"])


@router.post("/auth/login", response_model=TokenResponse)
def login(body: LoginRequest, s: Session = Depends(get_session)):
    user = UserRepository(s).by_email(body.email.strip().lower())
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "nieprawidłowy e-mail lub hasło")
    roles = user.role_set()
    return TokenResponse(access_token=issue_token(user.id, user.tenant_id, roles), tenant=user.tenant_id, roles=sorted(roles))


@router.get("/me", response_model=MeResponse)
def me(user: CurrentUser = Depends(current_user), s: Session = Depends(get_session)):
    u = UserRepository(s).get(user.id)
    return MeResponse(email=u.email, tenant=u.tenant_id, tenant_name=u.tenant.name, roles=sorted(user.roles))
