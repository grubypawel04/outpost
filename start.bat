@echo off
rem Outpost - uruchomienie aplikacji jednym kliknieciem (Windows). Wymaga Pythona 3.12 lub nowszego.
setlocal
cd /d "%~dp0"
title Outpost

if not exist ".venv\Scripts\python.exe" (
    echo [1/4] Tworze srodowisko Pythona .venv ...
    py -3 -m venv .venv 2>nul || python -m venv .venv 2>nul
    if not exist ".venv\Scripts\python.exe" (
        echo.
        echo Nie znaleziono Pythona. Zainstaluj Python 3.12+ z https://www.python.org/downloads/
        echo ^(w instalatorze zaznacz "Add python.exe to PATH"^) i uruchom ten plik ponownie.
        pause
        exit /b 1
    )
) else (
    echo [1/4] Srodowisko .venv juz istnieje.
)

".venv\Scripts\python.exe" -c "import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)"
if errorlevel 1 (
    echo.
    echo Masz za stara wersje Pythona - potrzebny jest Python 3.12 lub nowszy.
    echo Zainstaluj go z https://www.python.org/downloads/ , usun folder .venv i uruchom ponownie.
    pause
    exit /b 1
)

echo [2/4] Instaluje zaleznosci (pierwsze uruchomienie trwa ok. 1 minuty) ...
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r requirements.txt
if errorlevel 1 (
    echo Instalacja zaleznosci nie powiodla sie - sprawdz polaczenie z internetem.
    pause
    exit /b 1
)

if not exist "outpost.db" (
    echo [3/4] Tworze baze z danymi demonstracyjnymi ...
    ".venv\Scripts\python.exe" -m scripts.seed
) else (
    echo [3/4] Baza outpost.db juz istnieje ^(reset_bazy.bat tworzy ja od nowa^).
)

rem pierwszy wolny port od 8000 (inny program moze juz uzywac 8000)
for /f %%p in ('".venv\Scripts\python.exe" -m scripts.free_port') do set "PORT=%%p"
if not defined PORT set "PORT=8000"

echo [4/4] Start serwera: http://localhost:%PORT%   (dokumentacja API: http://localhost:%PORT%/docs)
echo.
echo   Na ekranie logowania kliknij konto demonstracyjne albo wpisz:
echo     wlasciciel@szybkikurier.pl  - wlasciciel + dyspozytor (pelny dostep)
echo     dyspozytor@szybkikurier.pl  - dyspozytor
echo     kurier@szybkikurier.pl      - kurier
echo     wlasciciel@expressnowa.pl   - wlasciciel innej firmy
echo   Haslo dla wszystkich kont: Outpost2026!
echo.
echo Zatrzymanie serwera: Ctrl+C w tym oknie albo zamkniecie okna.
echo.
if not defined OUTPOST_NO_BROWSER start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:%PORT%"
".venv\Scripts\python.exe" -m uvicorn app.main:create_app --factory --port %PORT% --log-level warning
pause
