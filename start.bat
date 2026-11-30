@echo off
rem Outpost - uruchomienie aplikacji jednym kliknieciem (Windows)
setlocal
cd /d "%~dp0"
title Outpost

if not exist ".venv\Scripts\python.exe" (
    echo [1/4] Tworze srodowisko Pythona .venv ...
    py -3 -m venv .venv 2>nul || python -m venv .venv
    if errorlevel 1 (
        echo Nie znaleziono Pythona. Zainstaluj Python 3.12+ z python.org i uruchom ponownie.
        pause
        exit /b 1
    )
) else (
    echo [1/4] Srodowisko .venv juz istnieje.
)

echo [2/4] Instaluje zaleznosci ...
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
    echo [3/4] Baza outpost.db juz istnieje.
)

rem pierwszy wolny port od 8000 (inny program moze juz uzywac 8000)
for /f %%p in ('".venv\Scripts\python.exe" -m scripts.free_port') do set "PORT=%%p"
if not defined PORT set "PORT=8000"

echo [4/4] Start serwera: http://localhost:%PORT%   (dokumentacja API: http://localhost:%PORT%/docs)
echo.
echo Konta demonstracyjne (haslo dla wszystkich: Outpost2026!):
echo   wlasciciel@szybkikurier.pl  - wlasciciel + dyspozytor
echo   dyspozytor@szybkikurier.pl  - dyspozytor
echo   kurier@szybkikurier.pl      - kurier
echo   wlasciciel@expressnowa.pl   - wlasciciel innej firmy
echo.
echo Zatrzymanie serwera: Ctrl+C w tym oknie.
echo.
if not defined OUTPOST_NO_BROWSER start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:%PORT%"
".venv\Scripts\python.exe" -m uvicorn app.main:create_app --factory --port %PORT%
pause
