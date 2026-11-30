@echo off
rem Usuwa baze outpost.db - przy nastepnym uruchomieniu start.bat powstanie od nowa z danymi demonstracyjnymi.
cd /d "%~dp0"
if exist "outpost.db" del "outpost.db"
echo Baza usunieta. Uruchom start.bat.
pause
