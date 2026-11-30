# Outpost

Platforma SaaS do zarządzania lokalną firmą kurierską (projekt z Inżynierii oprogramowania, zespół 26).

## Szybki start (Windows)

1. Zainstaluj **Python 3.12 lub nowszy** z https://www.python.org/downloads/ (zaznacz „Add python.exe to PATH”).
2. Kliknij dwukrotnie **`start.bat`**.

Skrypt utworzy środowisko `.venv`, zainstaluje zależności, przy pierwszym uruchomieniu założy bazę z danymi
demonstracyjnymi (2 firmy, 76 zamówień, 140 dni historii przesyłek), uruchomi serwer i otworzy przeglądarkę.
Na ekranie logowania wystarczy kliknąć jedno z kont demonstracyjnych (hasło: `Outpost2026!`).
`reset_bazy.bat` usuwa bazę, żeby zacząć od świeżych danych. Node.js nie jest potrzebny – klient jest już zbudowany.

## Co potrafi

* **Pulpit** – zamówienia i przychód z 30 dni, skuteczność doręczeń, trafność prognozy, wykres napływu przesyłek
  z prognozą i przedziałem niepewności, plan najbliższego dnia z porównaniem z zasobami firmy.
* **Zamówienia (F1)** – wyszukiwanie, filtry statusów, nowe zamówienie z wyceną na żywo, szczegóły z historią,
  zmiana statusu zgodnie z cyklem życia przesyłki, etykieta 100×150 mm z kodem kreskowym Code 128 do druku.
* **Planowanie zasobów (F11)** – prognoza Holta-Wintersa na 14 dni, minimalna i optymalna liczba kurierów, aut
  i m² magazynu, ostrzeżenia o brakach, symulacja „co jeśli” (np. Black Friday), krzywa kosztu obsady, import CSV.
* **Śledzenie przesyłki** – publiczna strona bez logowania i bez danych osobowych.
* **Ustawienia firmy** – cennik i zasoby (edycja tylko dla właściciela).
* Role (właściciel, dyspozytor, kurier…), izolacja danych firm, tryb jasny i ciemny, wersja na telefon.

## Struktura

| Katalog | Rola |
|---|---|
| `app/main.py` | Master – składa aplikację (`create_app`) |
| `app/server/` | Server – FastAPI: routery REST, kontrakty DTO, JWT i role |
| `app/services/`, `app/domain/` | logika: zamówienia, prognoza, model zasobów |
| `app/data/` | Data – SQLAlchemy, modele i repozytoria |
| `app/client/` | zbudowany klient web (wynik `npm run build`) |
| `frontend/` | źródła klienta: React 19 + TypeScript + Tailwind CSS 4 + Recharts |
| `tests/` | 82 testy pytest |

## Dla programistów

```powershell
.venv\Scripts\python -m pytest                    # testy backendu
.venv\Scripts\python -m uvicorn app.main:create_app --factory --port 8000 --reload
cd frontend; npm install; npm run dev              # klient z hot reload na http://localhost:5173
npm run build                                      # buduje klienta do app/client
```

W produkcji ustaw zmienną `OUTPOST_SECRET` (co najmniej 32 bajty).
