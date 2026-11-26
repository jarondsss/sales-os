@echo off
setlocal
cd /d "%~dp0" || exit /b 1

echo Sales OS lokal: http://127.0.0.1:3000
echo Buka Cari bisnis untuk menjalankan scraper.
echo Tekan Ctrl+C atau tutup jendela ini untuk berhenti.
echo.
call npm run dev
if errorlevel 1 pause
