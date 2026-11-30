# Testy systemowe (ręczne) – klient web + serwer, 30.11.2026

Środowisko: Windows 11, Python 3.15.2, FastAPI 0.165, SQLite, przeglądarka Chromium (1280×900),
dane z `python -m scripts.seed`, serwer `uvicorn app.main:create_app --factory`.

## Wersja 0.1

| # | Krok | Oczekiwane | Otrzymane | Błąd |
|---|------|------------|-----------|------|
| T1 | Logowanie jako właściciel firmy-a | panel zamówień | zgodnie z oczekiwaniem | – |
| T2 | Nowe zamówienie, telefon `600 100 200` | zamówienie przyjęte (typowy zapis numeru) | „phone: wymagane 9 cyfr” | BUG-03 |
| T3 | Nowe zamówienie, pobranie `45,50` zł | cena 23,00 + 3,00 zł dopłaty = 26,00 zł, pobranie 45,50 zł | pole puste, zamówienie zapisane **bez pobrania**, cena 23,00 zł | BUG-01 |
| T4 | Zmiana statusu na „w magazynie” | status zmieniony | zgodnie z oczekiwaniem | – |
| T5 | Śledzenie przesyłki (czas lokalny 19:08 CET) | godziny zdarzeń ok. 19:08 | wyświetlono 18:08 (przesunięcie o 1 h) | BUG-02 |
| T6 | Planowanie zasobów (właściciel) | tabela 14 dni z ostrzeżeniami | zgodnie z oczekiwaniem; MAPE 3,1% | – |
| T7 | Wyloguj, zaloguj jako kurier, kliknij „Planowanie zasobów” | brak dostępu i brak danych | komunikat 403, ale **nadal widoczny plan załadowany przez właściciela**; przycisk widoczny dla kuriera | BUG-06 |
| T8 | Konsola przeglądarki | brak błędów poza oczekiwanymi 4xx | tylko 422 z kroku T2 | – |

Dodatkowo podczas testów automatycznych (pytest) i przeglądu uruchomienia:
* `InsecureKeyLengthWarning`: klucz HMAC JWT ma 28 bajtów, poniżej 32 wymaganych dla HS256 – BUG-04;
* po uruchomieniu `pytest` w katalogu projektu pojawia się plik `outpost.db` (import `app.main` tworzy bazę) – BUG-05.

## Wersja 0.2 (po poprawkach)

| # | Krok | Wynik |
|---|------|-------|
| R1 | Telefon `+48 600 100 200`, waga `2,5`, pobranie `45,50` | zamówienie OP-2026-000002-…, cena **26,00 zł** – OK |
| R2 | Pobranie `45 zł` | komunikat „Pobranie: podaj liczbę, np. 45,50”, zamówienie nie powstaje – OK |
| R3 | Śledzenie (czas lokalny 19:11:54) | zdarzenie „19:11:44 – przyjęta” – OK |
| R4 | Właściciel otwiera planowanie, wylogowanie, logowanie kuriera | przycisk planowania ukryty, tabela planu pusta – OK |
| R5 | Jak R4, formularz zamówienia | **formularz zachował dane poprzedniej osoby, kurier widzi formularz bez uprawnień** – BUG-07 |
| R6 | Po poprawce BUG-07: wylogowanie | formularze i komunikaty wyczyszczone; kurier nie widzi formularza – OK |
