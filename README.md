# Outpost

Platforma SaaS dla lokalnych firm kurierskich. Aplikacja obejmuje dwie funkcje główne:
**F1 – obsługa zamówień** (wycena, statusy, śledzenie) oraz **F11 – prognoza napływu przesyłek
i minimalna/optymalna liczba kurierów, aut i powierzchni magazynu**.

## Struktura

| Katalog | Rola (mapowanie z dokumentu IP) |
|---|---|
| `app/main.py` | Master – składa aplikację (`create_app`) |
| `app/server/` | Server – FastAPI: routery REST, zależności (JWT, role) |
| `app/server/contracts.py` | Server.Contracts – obiekty DTO (Pydantic) |
| `app/services/` | logika przypadków użycia (zamówienia, planowanie, logowanie) |
| `app/domain/` | reguły domeny: walidacja, cennik, statusy, Holt-Winters, model zasobów |
| `app/data/` | Data – baza (SQLAlchemy), `models.py` = Data.Models, repozytoria |
| `app/client/` | Client – klient web (HTML + JS, wzorzec MVVM) |
| `tests/` | testy pytest (domena, API, regresja) |
| `wyniki_testow/` | wyniki testów v0.1 i v0.2, protokół testów ręcznych, różnice w kodzie |

## Szybki start (Windows)

Wymagany zainstalowany Python 3.12+. Kliknij dwukrotnie **`start.bat`** – skrypt utworzy środowisko `.venv`,
zainstaluje zależności, przy pierwszym uruchomieniu założy bazę z danymi demonstracyjnymi, uruchomi
serwer i otworzy przeglądarkę na http://localhost:8000. Konta demonstracyjne wypisuje w oknie
(hasło dla wszystkich: `Outpost2026!`). `reset_bazy.bat` usuwa bazę, żeby zacząć od nowa.

## Uruchomienie ręczne (Windows, Python 3.12+)

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m scripts.seed
.venv\Scripts\python -m uvicorn app.main:create_app --factory --port 8000
```

Panel: http://localhost:8000 · dokumentacja API: http://localhost:8000/docs
Konta demonstracyjne są opisane w `scripts/seed.py`.

Testy: `.venv\Scripts\python -m pytest`

W produkcji ustaw zmienną `OUTPOST_SECRET` (co najmniej 32 bajty) – bez niej serwer generuje
losowy sekret JWT przy każdym starcie.
