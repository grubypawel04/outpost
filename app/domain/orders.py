"""Reguły domeny zamówień: walidacja, wycena, cykl życia przesyłki, numer przesyłki."""
import re
import secrets
from dataclasses import dataclass
from enum import Enum


class Status(str, Enum):
    ACCEPTED = "ACCEPTED"
    IN_WAREHOUSE = "IN_WAREHOUSE"
    OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY"
    DELIVERED = "DELIVERED"
    FAILED = "FAILED"
    RETURNED = "RETURNED"


TRANSITIONS: dict[Status, set[Status]] = {
    Status.ACCEPTED: {Status.IN_WAREHOUSE},
    Status.IN_WAREHOUSE: {Status.OUT_FOR_DELIVERY},
    Status.OUT_FOR_DELIVERY: {Status.DELIVERED, Status.FAILED},
    Status.FAILED: {Status.OUT_FOR_DELIVERY, Status.RETURNED},
    Status.DELIVERED: set(),
    Status.RETURNED: set(),
}


class DomainError(Exception):
    """Błąd reguły biznesowej (mapowany na odpowiedź HTTP 4xx)."""


class ValidationError(DomainError):
    def __init__(self, field: str, message: str):
        super().__init__(f"{field}: {message}")
        self.field = field
        self.message = message


class InvalidTransition(DomainError):
    pass


class NotFound(DomainError):
    pass


class Conflict(DomainError):
    pass


def normalize_phone(raw: str) -> str:
    """Usuwa spacje, myślniki i nawiasy oraz prefiks +48/0048 (BUG-03)."""
    digits = re.sub(r"[\s\-()]", "", raw)
    for prefix in ("+48", "0048"):
        if digits.startswith(prefix) and len(digits) == len(prefix) + 9:
            digits = digits[len(prefix):]
    return digits


@dataclass(frozen=True)
class NewOrder:
    receiver: str
    phone: str
    zip: str
    size: str
    weight_kg: float
    cod_grosze: int = 0

    @classmethod
    def from_input(cls, receiver: str, phone: str, zip_code: str, size: str, weight_kg: float,
                   cod_grosze: int = 0) -> "NewOrder":
        """Tworzy zamówienie z danych wpisanych przez człowieka (normalizuje zapis)."""
        return cls(receiver.strip(), normalize_phone(phone), zip_code.strip(), size.strip().upper(),
                   weight_kg, cod_grosze)

    def validate(self) -> None:
        if not self.receiver.strip():
            raise ValidationError("receiver", "pole wymagane")
        if not re.fullmatch(r"[0-9]{9}", self.phone):
            raise ValidationError("phone", "wymagane 9 cyfr")
        if not re.fullmatch(r"[0-9]{2}-[0-9]{3}", self.zip):
            raise ValidationError("zip", "wymagany format NN-NNN")
        if self.size not in ("S", "M", "L"):
            raise ValidationError("size", "dozwolone: S, M, L")
        if not 0.1 <= self.weight_kg <= 30:  # zapis łańcuchowy odrzuca też NaN
            raise ValidationError("weight_kg", "dozwolone 0,1-30 kg")
        if self.cod_grosze < 0:
            raise ValidationError("cod_grosze", "kwota nie może być ujemna")


@dataclass(frozen=True)
class PriceList:
    """Cennik jednej firmy (grosze)."""
    base: dict[str, int]
    local_prefixes: tuple[str, ...]
    remote_surcharge: int
    cod_surcharge: int

    def quote(self, order: NewOrder) -> int:
        price = self.base[order.size]
        if not order.zip.startswith(self.local_prefixes):
            price += self.remote_surcharge
        if order.cod_grosze > 0:
            price += self.cod_surcharge
        return price


def tracking_number(year: int, order_id: int) -> str:
    """Numer przesyłki: część kolejna (unikalna na platformie) + część losowa (nie do zgadnięcia)."""
    suffix = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(4))
    return f"OP-{year}-{order_id:06d}-{suffix}"


def check_transition(current: str, new: str) -> Status:
    new_status = Status(new)
    if new_status not in TRANSITIONS[Status(current)]:
        raise InvalidTransition(f"{current} -> {new_status.value}")
    return new_status
